/**
 * JSON-RPC over WebSocket — the browser-side counterpart of the Rust TCP
 * transport. The server's `--websocket` mode (lsp4j) sends one JSON-RPC
 * message per WebSocket frame, without Content-Length framing.
 *
 * `sendMsg` resolves with the full JSON-RPC envelope (`{ result }` or
 * `{ error }`), matching what the Rust `send_msg` command returns, so the
 * Client's response handling is shared between both transports.
 */

function rpcError(code: number, message: string) {
    return { jsonrpc: "2.0", id: null, error: { code, message } };
}

export class WebSocketTransport {
    private ws: WebSocket | null = null;
    private nextId = 0;
    private inflight = new Map<number, (envelope: any) => void>();

    /** Called when an established connection closes (not on a failed connect). */
    public onClose: (() => void) | null = null;

    /** Open the connection; resolves once the socket is connected. */
    connect(url: string): Promise<void> {
        return new Promise((resolve, reject) => {
            let opened = false;
            const ws = new WebSocket(url);

            ws.onopen = () => {
                opened = true;
                resolve();
            };

            ws.onclose = () => {
                // Fail all in-flight requests like a lost TCP connection would.
                for (const respond of this.inflight.values()) {
                    respond(rpcError(-32001, "Server connection lost"));
                }
                this.inflight.clear();
                if (opened) {
                    this.onClose?.();
                } else {
                    reject(new Error(`Could not connect to ${url}`));
                }
            };

            ws.onmessage = (event) => {
                let msg: any;
                try {
                    msg = JSON.parse(event.data);
                } catch {
                    return;
                }
                if (msg && typeof msg.id === "number") {
                    const respond = this.inflight.get(msg.id);
                    if (respond) {
                        this.inflight.delete(msg.id);
                        respond(msg);
                    }
                }
                // Server→client requests/notifications are ignored — parity
                // with the desktop transport.
            };

            this.ws = ws;
        });
    }

    /** Send a request; resolves with the JSON-RPC response envelope. */
    sendMsg(method: string, params: any): Promise<any> {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
            return Promise.resolve(rpcError(-32000, "Server not connected"));
        }
        const id = this.nextId++;
        return new Promise((resolve) => {
            this.inflight.set(id, resolve);
            this.ws!.send(JSON.stringify({ jsonrpc: "2.0", id, method, params }));
        });
    }

    /** Close without firing onClose (used when replacing the connection). */
    close() {
        this.onClose = null;
        this.ws?.close();
        this.ws = null;
    }
}
