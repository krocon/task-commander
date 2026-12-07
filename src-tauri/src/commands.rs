use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use std::time::Duration;

use tauri::ipc::Channel;
use tauri::State;

use crate::models::SystemStats;
use crate::monitor::SystemMonitor;

/// Shared Tauri application state managing the single `SystemMonitor` instance and stream lifecycle.
pub struct MonitorState {
    pub monitor: Arc<Mutex<SystemMonitor>>,
    active_stream: Mutex<Option<Arc<AtomicBool>>>,
}

impl MonitorState {
    pub fn new() -> Self {
        Self {
            monitor: Arc::new(Mutex::new(SystemMonitor::new())),
            active_stream: Mutex::new(None),
        }
    }

    /// Cancels any previously running stream task and registers a fresh cancellation token.
    fn replace_stream_token(&self) -> Arc<AtomicBool> {
        let mut guard = self.active_stream.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(prev) = guard.take() {
            prev.store(false, Ordering::SeqCst);
        }
        let next = Arc::new(AtomicBool::new(true));
        *guard = Some(Arc::clone(&next));
        next
    }

    pub fn stop_stream(&self) {
        let mut guard = self.active_stream.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(prev) = guard.take() {
            prev.store(false, Ordering::SeqCst);
        }
    }
}

impl Default for MonitorState {
    fn default() -> Self {
        Self::new()
    }
}

/// Starts streaming `SystemStats` snapshots over a Tauri v2 `Channel` in a background Tokio task.
///
/// The frontend invokes this once and passes a `Channel<SystemStats>`. Every `interval_ms`
/// (clamped to 250ms..=10_000ms), the backend pushes an updated snapshot without frontend polling.
#[tauri::command]
pub async fn start_monitoring(
    interval_ms: Option<u64>,
    on_stats: Channel<SystemStats>,
    state: State<'_, MonitorState>,
) -> Result<(), String> {
    let clamped_ms = interval_ms.unwrap_or(1000).clamp(250, 10_000);
    let running = state.replace_stream_token();
    let monitor = Arc::clone(&state.monitor);

    tauri::async_runtime::spawn(async move {
        let mut ticker = tokio::time::interval(Duration::from_millis(clamped_ms));
        ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);

        while running.load(Ordering::SeqCst) {
            ticker.tick().await;
            if !running.load(Ordering::SeqCst) {
                break;
            }

            let monitor_ref = Arc::clone(&monitor);
            let snapshot = tokio::task::spawn_blocking(move || {
                let mut guard = monitor_ref.lock().unwrap_or_else(|e| e.into_inner());
                guard.collect()
            })
            .await;

            match snapshot {
                Ok(stats) => {
                    // If the frontend channel closed (window reload/unload), stop the loop cleanly.
                    if on_stats.send(stats).is_err() {
                        running.store(false, Ordering::SeqCst);
                        break;
                    }
                }
                Err(err) => {
                    log::error!("SystemMonitor blocking task panicked: {err}");
                    break;
                }
            }
        }
    });

    Ok(())
}

/// Stops the active telemetry background stream.
#[tauri::command]
pub fn stop_monitoring(state: State<'_, MonitorState>) {
    state.stop_stream();
}

/// Terminates a running OS process by PID (`force = true` sends SIGKILL / TerminateProcess).
#[tauri::command]
pub async fn kill_process(
    pid: u32,
    force: Option<bool>,
    state: State<'_, MonitorState>,
) -> Result<(), String> {
    if pid == 0 {
        return Err("Refusing to terminate system idle / PID 0.".to_string());
    }

    let monitor = Arc::clone(&state.monitor);
    let force_kill = force.unwrap_or(false);

    tokio::task::spawn_blocking(move || {
        let mut guard = monitor.lock().unwrap_or_else(|e| e.into_inner());
        guard.kill_process(pid, force_kill)
    })
    .await
    .map_err(|err| format!("Failed to execute kill task: {err}"))?
}
