pub mod commands;
pub mod hardware;
pub mod models;
pub mod monitor;
pub mod window_state;

use commands::MonitorState;
use tauri::{Manager, RunEvent};
use window_state::WindowStateManager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .manage(MonitorState::new())
        .manage(WindowStateManager::new())
        .setup(|app| {
            if let Some(main_window) = app.get_webview_window("main") {
                app.state::<WindowStateManager>()
                    .restore_and_show(&main_window);
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let Some(webview) = window.app_handle().get_webview_window("main") {
                    window
                        .app_handle()
                        .state::<WindowStateManager>()
                        .handle_window_event(&webview, event);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::start_monitoring,
            commands::stop_monitoring,
            commands::kill_process
        ])
        .build(tauri::generate_context!())
        .expect("error while building Task Commander");

    app.run(|app_handle, event| {
        if let RunEvent::ExitRequested { .. } | RunEvent::Exit = event {
            app_handle.state::<WindowStateManager>().flush_now(app_handle);
        }
    });
}
