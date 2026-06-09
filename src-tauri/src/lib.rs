use std::sync::Mutex;

use serde_json::Value;
use tauri::Manager;
use tokio::sync::{mpsc, oneshot};

mod prover;

#[derive(Debug)]
pub struct State {
    /// Wrapped in a Mutex so the `connect` command can swap in a new sender
    /// at runtime without restarting the application.
    pub channel: Mutex<mpsc::UnboundedSender<(String, Value, oneshot::Sender<Value>)>>,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Start in local mode by default (spawns api.jar via stdio).
    let tx = prover::start_prover(prover::ConnectionConfig::Local);

    tauri::Builder::default()
        .plugin(tauri_plugin_devtools::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![prover::send_msg, prover::connect])
        .setup(|app| {
            app.manage(State { channel: Mutex::new(tx) });
            let window = app.get_webview_window("main").unwrap();
            #[cfg(debug_assertions)]
            window.open_devtools();
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
