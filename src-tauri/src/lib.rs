pub mod commands;
pub mod hardware;
pub mod models;
pub mod monitor;

use commands::MonitorState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(MonitorState::new())
        .invoke_handler(tauri::generate_handler![
            commands::start_monitoring,
            commands::stop_monitoring,
            commands::kill_process
        ])
        .run(tauri::generate_context!())
        .expect("error while running Task Commander");
}
