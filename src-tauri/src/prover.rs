use std::borrow::Cow;
use std::collections::HashMap;
use std::io;
use std::process::Stdio;
use std::str::FromStr;

use futures::io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt};
use futures::{select, FutureExt};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{Emitter, State};
use tokio::sync::{mpsc, oneshot};

// ── Connection config ──────────────────────────────────────────────────────

/// How the frontend connects to the KeY server.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "kebab-case")]
pub enum ConnectionConfig {
    /// Spawn a local Java process and communicate via stdin/stdout (`--std` flag).
    LocalStdin,
    /// Spawn a local Java process with `--server PORT`, then connect via TCP.
    LocalTcp { port: u16 },
    /// Connect to an already-running server over TCP.
    Tcp { host: String, port: u16 },
}

// ── Kill-on-drop child guard ───────────────────────────────────────────────

/// Wraps a child process and kills it when dropped.
/// Works on all platforms: `Child::kill()` sends SIGKILL on Unix and calls
/// `TerminateProcess` on Windows.
struct KillOnDrop(async_process::Child);

impl Drop for KillOnDrop {
    fn drop(&mut self) {
        // Errors are ignored — the process may have already exited.
        let _ = self.0.kill();
    }
}

// ── Prover state ───────────────────────────────────────────────────────────

type Msg = (String, Value, oneshot::Sender<Value>);

/// Holds the active connection.  `None` means no server is running / reachable.
pub struct ProverState {
    /// Outgoing channel to the background I/O worker. `None` = disconnected.
    sender: Option<mpsc::UnboundedSender<Msg>>,
    /// Kept alive so the child process is killed when replaced or on app exit.
    _child: Option<KillOnDrop>,
}

impl ProverState {
    pub fn disconnected() -> Self {
        Self { sender: None, _child: None }
    }
}

// ── Tauri commands ────────────────────────────────────────────────────────

#[tauri::command]
pub async fn send_msg(
    state: State<'_, crate::State>,
    method: String,
    params: Value,
) -> tauri::Result<Value> {
    // Clone the sender out of the lock so we don't hold it across awaits.
    let tx = state.prover.lock().unwrap().sender.clone();

    let Some(tx) = tx else {
        return Ok(rpc_error(-32000, "Server not connected"));
    };

    let (resp_tx, resp_rx) = oneshot::channel();

    if tx.send((method, params, resp_tx)).is_err() {
        // Worker has exited — clear the dead sender so future calls get
        // "not connected" rather than another "connection lost".
        state.prover.lock().unwrap().sender = None;
        return Ok(rpc_error(-32001, "Server connection lost"));
    }

    match resp_rx.await {
        Ok(resp) => Ok(resp),
        Err(_) => Ok(rpc_error(-32001, "Server disconnected while waiting for response")),
    }
}

/// Probe whether a TCP port is accepting connections (300 ms timeout).
/// Used by the frontend to detect an already-running server before spawning a local JAR.
#[tauri::command]
pub async fn probe_tcp(host: String, port: u16) -> bool {
    use async_io::Async;
    use std::net::{TcpStream as StdTcpStream, ToSocketAddrs};
    use tokio::time::{timeout, Duration};

    let addr = match (host.as_str(), port).to_socket_addrs() {
        Ok(mut it) => match it.next() { Some(a) => a, None => return false },
        Err(_) => return false,
    };
    timeout(Duration::from_millis(300), Async::<StdTcpStream>::connect(addr))
        .await
        .map_or(false, |r| r.is_ok())
}

/// Build a JSON-RPC error response that the frontend Client will throw as ApiError.
fn rpc_error(code: i64, msg: &str) -> Value {
    json!({
        "jsonrpc": "2.0",
        "id": null,
        "error": { "code": code, "message": msg }
    })
}

/// Replace the active prover connection.
/// Spawns the server, then blocks (asynchronously) until the server responds
/// to a `meta/version` ping — so by the time this command returns the server
/// is actually ready to handle requests.
///
/// `jar_path` is only used for `Local` connections; it is ignored for TCP.
/// When `None` for a local connection the command returns an error.
#[tauri::command]
pub async fn connect(
    app: tauri::AppHandle,
    state: State<'_, crate::State>,
    config: ConnectionConfig,
    jar_path: Option<String>,
) -> Result<(), String> {
    log::info!("Connecting: {:?}", config);
    let (sender, child) = start_prover(config, jar_path, app.clone()).map_err(|e| e.to_string())?;

    // Wait until the server actually processes a ping.
    // This is critical for local mode: the JVM can take several seconds to
    // start up, and sending a real request before it's ready causes a race.
    wait_for_server(&sender).await.map_err(|e| e.to_string())?;

    app.emit("prover:status", json!({ "connected": true })).ok();

    let mut guard = state.prover.lock().unwrap();
    guard.sender = Some(sender);
    guard._child = child; // old KillOnDrop is dropped here, killing any previous process
    Ok(())
}

/// Send `meta/version` pings until the server responds (or we give up).
/// This guards against the JVM startup race: the process is alive but the
/// JSON-RPC layer isn't listening yet.
async fn wait_for_server(
    tx: &mpsc::UnboundedSender<Msg>,
) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    use tokio::time::{sleep, timeout, Duration};

    const MAX_ATTEMPTS: u32 = 60;   // 30 seconds total
    const PING_TIMEOUT: Duration = Duration::from_millis(2_000);
    const RETRY_DELAY: Duration  = Duration::from_millis(500);

    for attempt in 0..MAX_ATTEMPTS {
        if attempt > 0 {
            sleep(RETRY_DELAY).await;
        }

        let (resp_tx, resp_rx) = oneshot::channel::<Value>();
        if tx.send(("meta/version".to_string(), Value::Null, resp_tx)).is_err() {
            return Err("Server process exited during startup".into());
        }

        match timeout(PING_TIMEOUT, resp_rx).await {
            // Got a valid JSON-RPC envelope (result or error both count as "alive")
            Ok(Ok(resp)) if resp.get("result").is_some() || resp.get("error").is_some() => {
                log::info!("Server ready (attempt {})", attempt + 1);
                return Ok(());
            }
            // Worker dropped the oneshot — process has already exited
            Ok(Err(_)) => {
                return Err("Server process exited during startup".into());
            }
            // Timeout or unexpected response shape — retry
            _ => {
                log::debug!("Waiting for server… attempt {}", attempt + 1);
            }
        }
    }

    Err(format!("Server did not become ready within {} seconds", MAX_ATTEMPTS / 2).into())
}

// ── Prover startup ─────────────────────────────────────────────────────────

fn start_prover(
    config: ConnectionConfig,
    jar_path: Option<String>,
    app: tauri::AppHandle,
) -> Result<(mpsc::UnboundedSender<Msg>, Option<KillOnDrop>), Box<dyn std::error::Error>> {
    let (tx, rx) = mpsc::unbounded_channel::<Msg>();

    match config {
        // ── stdin/stdout local mode ────────────────────────────────────────
        ConnectionConfig::LocalStdin => {
            let jar_path = require_jar(jar_path)?;

            let mut child = async_process::Command::new("java")
                .arg("-jar").arg(&jar_path)
                .arg("--std")
                .stdin(Stdio::piped())
                .stdout(Stdio::piped())
                .spawn()?;

            let stdin  = child.stdin.take().expect("piped stdin");
            let stdout = child.stdout.take().expect("piped stdout");
            let guard  = KillOnDrop(child);

            std::thread::spawn(move || {
                async_io::block_on(async move {
                    let writer = Writer::new(stdin);
                    let reader = Reader::new(stdout);
                    if let Err(e) = run_loop(reader, writer, rx).await {
                        log::warn!("Local stdin prover worker exited: {}", e);
                    }
                    app.emit("prover:status", json!({
                        "connected": false,
                        "reason": "Server process has stopped"
                    })).ok();
                });
            });

            Ok((tx, Some(guard)))
        }

        // ── local-TCP mode: spawn jar with --server PORT, connect via TCP ──
        ConnectionConfig::LocalTcp { port } => {
            let jar_path = require_jar(jar_path)?;

            let child = async_process::Command::new("java")
                .arg("-jar").arg(&jar_path)
                .arg("--server").arg(port.to_string())
                .spawn()?;

            let guard = KillOnDrop(child);

            std::thread::spawn(move || {
                async_io::block_on(async move {
                    // Retry TCP connection until the freshly-started JAR is ready.
                    if let Err(e) = run_tcp("localhost", port, true, rx).await {
                        log::warn!("Local TCP prover worker exited: {}", e);
                    }
                    app.emit("prover:status", json!({
                        "connected": false,
                        "reason": "Local server process has stopped"
                    })).ok();
                });
            });

            Ok((tx, Some(guard)))
        }

        // ── external TCP mode ──────────────────────────────────────────────
        ConnectionConfig::Tcp { host, port } => {
            std::thread::spawn(move || {
                async_io::block_on(async move {
                    if let Err(e) = run_tcp(&host, port, false, rx).await {
                        log::warn!("TCP prover worker exited: {}", e);
                        app.emit("prover:status", json!({
                            "connected": false,
                            "reason": format!("TCP connection closed: {}", e)
                        })).ok();
                    } else {
                        app.emit("prover:status", json!({
                            "connected": false,
                            "reason": "TCP connection closed"
                        })).ok();
                    }
                });
            });

            Ok((tx, None))
        }
    }
}

/// Helper: extract and validate jar_path, returning a clear error if missing.
fn require_jar(jar_path: Option<String>) -> Result<String, Box<dyn std::error::Error>> {
    jar_path
        .filter(|p| !p.is_empty())
        .ok_or_else(|| "No JAR path configured for local connection".into())
}

// ── Transport: TCP ─────────────────────────────────────────────────────────

// When `retry_connect` is true (local-TCP mode) the function retries the TCP
// connection until the freshly-spawned JAR starts accepting; when false
// (external TCP) it fails immediately on the first error.
async fn run_tcp(
    host: &str,
    port: u16,
    retry_connect: bool,
    channel: mpsc::UnboundedReceiver<Msg>,
) -> Result<(), Box<dyn std::error::Error>> {
    use async_io::Async;
    use std::net::{TcpStream as StdTcpStream, ToSocketAddrs};
    use std::time::Duration;

    let addr = (host, port)
        .to_socket_addrs()?
        .next()
        .ok_or_else(|| io::Error::new(io::ErrorKind::Other, "DNS resolution returned no addresses"))?;

    log::info!("Connecting to TCP server at {}", addr);

    // For local-TCP, retry until the JAR binds the port (up to 30 s).
    // The outer wait_for_server ping-loop will also be retrying concurrently;
    // messages queue in the mpsc channel until the TCP link is established.
    let stream = if retry_connect {
        const MAX: u32 = 60;
        let mut last_err: Box<dyn std::error::Error> =
            "TCP connect timeout".into();
        let mut connected = None;
        for attempt in 0..MAX {
            // Use async_io::Timer — this worker runs inside async_io::block_on,
            // not a Tokio runtime, so tokio::time::sleep would panic here.
            if attempt > 0 { async_io::Timer::after(Duration::from_millis(500)).await; }
            match Async::<StdTcpStream>::connect(addr).await {
                Ok(s) => { connected = Some(s); break; }
                Err(e) => {
                    log::debug!("TCP connect attempt {}: {}", attempt + 1, e);
                    last_err = e.into();
                }
            }
        }
        connected.ok_or(last_err)?
    } else {
        Async::<StdTcpStream>::connect(addr).await?
    };

    log::info!("Connected to TCP server at {}", addr);

    let read_half = Async::new(stream.get_ref().try_clone()?)?;
    let reader = Reader::new(read_half);
    let writer = Writer::new(stream);

    run_loop(reader, writer, channel).await
}

// ── Common message loop ────────────────────────────────────────────────────

async fn run_loop<R, W>(
    mut reader: Reader<R>,
    mut writer: Writer<W>,
    mut channel: mpsc::UnboundedReceiver<Msg>,
) -> Result<(), Box<dyn std::error::Error>>
where
    R: AsyncRead + Unpin,
    W: AsyncWrite + Unpin,
{
    let mut next_id: u64 = 0;
    let mut inflight: HashMap<u64, oneshot::Sender<Value>> = HashMap::new();

    loop {
        select! {
            res = channel.recv().fuse() => {
                let Some((method, params, resp_tx)) = res else {
                    // Frontend closed the channel — clean shutdown.
                    return Ok(());
                };
                let id = next_id;
                next_id += 1;
                writer.send(&method, params, id).await?;
                inflight.insert(id, resp_tx);
            }
            msg = reader.recv().fuse() => {
                let msg = msg?;
                match msg {
                    Message::Response { id, msg } => {
                        let Some(id) = id else { continue; };
                        let Some(resp_tx) = inflight.remove(&id) else { continue; };
                        resp_tx.send(msg).ok();
                    }
                }
            }
        }
    }
    // When this function returns (with Err), `inflight` is dropped.
    // Each dropped oneshot::Sender causes the matching resp_rx.await in
    // send_msg to return Err(_), which we already handle gracefully.
}

// ── Wire protocol ──────────────────────────────────────────────────────────

#[derive(Debug)]
struct Writer<W> {
    writer: W,
}

impl<W> Writer<W> {
    pub fn new(writer: W) -> Self {
        Self { writer }
    }

    pub async fn send<T>(&mut self, method: &str, req: T, id: u64) -> Result<(), io::Error>
    where
        T: Serialize,
        W: AsyncWrite + Unpin,
    {
        let req = Request {
            jsonrpc: Cow::Borrowed("2.0"),
            method: Cow::Borrowed(method),
            id: Some(id),
            params: Some(req),
        };

        let buf = serde_json::to_string(&req).unwrap();
        log::debug!("sending {:?}", serde_json::from_str::<Value>(&buf).unwrap());

        let framed = format!("Content-Length: {}\r\n\r\n{}", buf.len(), buf);
        self.writer.write_all(framed.as_bytes()).await?;
        Ok(())
    }
}

#[derive(Debug)]
struct Reader<R> {
    reader: R,
    buf: Vec<u8>,
    bytes_init: usize,
}

impl<R> Reader<R> {
    pub fn new(reader: R) -> Self {
        Self { reader, buf: vec![0; 256], bytes_init: 0 }
    }

    pub async fn recv(&mut self) -> Result<Message, ReadError>
    where
        R: AsyncRead + Unpin,
    {
        loop {
            match parse_message(&self.buf[..self.bytes_init]) {
                Ok((msg, bytes_consumed)) => {
                    let resp =
                        serde_json::from_slice::<Message>(msg).map_err(ReadError::InvalidJson)?;
                    log::debug!("received {:?}", resp);
                    debug_assert!(self.bytes_init >= bytes_consumed);
                    self.buf.copy_within(bytes_consumed.., 0);
                    self.bytes_init -= bytes_consumed;
                    return Ok(resp);
                }
                Err(ParseError::NeedMoreData) => {}
                Err(err) => return Err(ReadError::Parse(err)),
            }

            if self.buf.len() - self.bytes_init < 256 {
                self.buf.resize(self.buf.len() * 2, 0);
            }

            let bytes_read = match self.reader.read(&mut self.buf[self.bytes_init..]).await {
                Ok(0) => return Err(ReadError::Io(io::ErrorKind::UnexpectedEof.into())),
                Ok(n) => n,
                Err(err) => return Err(ReadError::Io(err)),
            };

            self.bytes_init += bytes_read;
        }
    }
}

#[derive(Clone, Debug, Deserialize)]
#[serde(untagged)]
pub enum Message {
    Response {
        id: Option<u64>,
        #[serde(flatten)]
        msg: Value,
    },
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct Request<'a, T> {
    jsonrpc: Cow<'static, str>,
    method: Cow<'a, str>,
    id: Option<u64>,
    params: Option<T>,
}

#[derive(Debug)]
enum ReadError {
    Io(io::Error),
    Parse(ParseError),
    InvalidJson(serde_json::Error),
}

impl std::fmt::Display for ReadError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            ReadError::Io(e) => e.fmt(f),
            ReadError::Parse(e) => e.fmt(f),
            ReadError::InvalidJson(e) => write!(f, "invalid json payload: {e}"),
        }
    }
}

impl std::error::Error for ReadError {}

#[derive(Debug)]
enum ParseError {
    NeedMoreData,
    UnexpectedToken { expected: String, found: String },
    InvalidString(std::str::Utf8Error),
    InvalidInt(std::num::ParseIntError),
}

impl std::fmt::Display for ParseError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            ParseError::NeedMoreData => write!(f, "need more data"),
            ParseError::UnexpectedToken { expected, found } => {
                write!(f, "unexpected token {found:?}, expected {expected:?}")
            }
            ParseError::InvalidString(e) => write!(f, "invalid string: {e}"),
            ParseError::InvalidInt(e) => write!(f, "invalid integer: {e}"),
        }
    }
}

impl std::error::Error for ParseError {}

fn parse_message(data: &[u8]) -> Result<(&[u8], usize), ParseError> {
    let mut parser = Parser { data, bytes_read: 0 };

    if !parser.data.windows(4).any(|w| w == b"\r\n\r\n") {
        return Err(ParseError::NeedMoreData);
    }

    parser.consume_lit(b"Content-Length: ")?;
    let payload_len = parser.consume_number::<usize>()?;
    parser.consume_lit(b"\r\n\r\n")?;

    if parser.data.len() < payload_len {
        return Err(ParseError::NeedMoreData);
    }

    let payload = parser.advance(payload_len);
    Ok((payload, parser.bytes_read))
}

#[derive(Clone, Debug)]
struct Parser<'a> {
    data: &'a [u8],
    bytes_read: usize,
}

impl<'a> Parser<'a> {
    fn advance(&mut self, count: usize) -> &'a [u8] {
        let (data, rem) = self.data.split_at(count);
        self.data = rem;
        self.bytes_read += count;
        data
    }

    fn consume_lit(&mut self, lit: &[u8]) -> Result<(), ParseError> {
        let rem = self.data.strip_prefix(lit).ok_or_else(|| ParseError::UnexpectedToken {
            expected: String::from_utf8_lossy(lit).into_owned(),
            // Only the start of the buffer is useful in the message.
            found: String::from_utf8_lossy(&self.data[..self.data.len().min(40)]).into_owned(),
        })?;
        self.data = rem;
        self.bytes_read += lit.len();
        Ok(())
    }

    fn consume_number<T>(&mut self) -> Result<T, ParseError>
    where
        T: FromStr<Err = std::num::ParseIntError>,
    {
        let end = self
            .data
            .iter()
            .position(|b| !matches!(b, b'0'..=b'9'))
            .unwrap_or(self.data.len());
        let num_str =
            std::str::from_utf8(&self.data[..end]).map_err(ParseError::InvalidString)?;
        let num = num_str.parse::<T>().map_err(ParseError::InvalidInt)?;
        self.data = &self.data[end..];
        self.bytes_read += end;
        Ok(num)
    }
}
