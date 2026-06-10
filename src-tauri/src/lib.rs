use std::sync::Mutex;

use tauri::Manager;

mod prover;

use prover::ProverState;

pub struct State {
    /// The active prover connection (or disconnected state).
    /// Wrapped in a Mutex so `connect` can swap it at runtime.
    pub prover: Mutex<ProverState>,
}

/// Quit the application. Dropping the managed State kills a spawned server
/// process via KillOnDrop.
#[tauri::command]
fn quit(app: tauri::AppHandle) {
    app.exit(0);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_devtools::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .invoke_handler(tauri::generate_handler![prover::send_msg, prover::connect, prover::probe_tcp, quit])
        .setup(|app| {
            // Start disconnected — the frontend calls `connect` explicitly:
            //   • TCP  : on startup via onMount in +page.svelte
            //   • Local: lazily when the first proof file is loaded
            app.manage(State {
                prover: Mutex::new(ProverState::disconnected()),
            });
            let _window = app.get_webview_window("main").unwrap();
            #[cfg(debug_assertions)]
            _window.open_devtools();
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
    // When the app exits, the managed State is dropped.
    // ProverState::drop → KillOnDrop::drop → Child::kill() shuts the server down.
}
