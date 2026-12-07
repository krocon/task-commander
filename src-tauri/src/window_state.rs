use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, LogicalSize, Manager, PhysicalPosition, WebviewWindow, WindowEvent};

const STATE_FILE_NAME: &str = "window-state.json";
const MIN_WIDTH: f64 = 520.0;
const MIN_HEIGHT: f64 = 440.0;
const SAVE_DEBOUNCE_MS: u64 = 350;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SavedWindowState {
    pub width: f64,
    pub height: f64,
    #[serde(default)]
    pub x: Option<i32>,
    #[serde(default)]
    pub y: Option<i32>,
    #[serde(default)]
    pub maximized: bool,
}

#[derive(Default)]
struct PersistenceInner {
    pending: Mutex<Option<SavedWindowState>>,
    generation: AtomicU64,
    restoring: AtomicBool,
}

pub struct WindowStateManager {
    inner: Arc<PersistenceInner>,
}

impl WindowStateManager {
    pub fn new() -> Self {
        Self {
            inner: Arc::new(PersistenceInner::default()),
        }
    }

    pub fn restore_and_show(&self, window: &WebviewWindow) {
        self.inner.restoring.store(true, Ordering::SeqCst);
        if let Some(saved) = load_state(window.app_handle()) {
            apply_state(window, &saved);
            if let Ok(mut guard) = self.inner.pending.lock() {
                *guard = Some(saved);
            }
        }
        let _ = window.show();
        self.inner.restoring.store(false, Ordering::SeqCst);
    }

    pub fn handle_window_event(&self, window: &WebviewWindow, event: &WindowEvent) {
        match event {
            WindowEvent::Resized(_) | WindowEvent::Moved(_) => {
                if self.inner.restoring.load(Ordering::SeqCst) {
                    return;
                }
                if let Some(snapshot) = capture_state(window, &self.inner) {
                    if let Ok(mut guard) = self.inner.pending.lock() {
                        *guard = Some(snapshot);
                    }
                    self.schedule_debounced_save(window.app_handle().clone());
                }
            }
            WindowEvent::CloseRequested { .. } | WindowEvent::Destroyed => {
                if let Some(snapshot) = capture_state(window, &self.inner) {
                    if let Ok(mut guard) = self.inner.pending.lock() {
                        *guard = Some(snapshot);
                    }
                }
                self.flush_now(window.app_handle());
            }
            _ => {}
        }
    }

    pub fn flush_now(&self, app: &AppHandle) {
        let snapshot = self.inner.pending.lock().ok().and_then(|g| g.clone());
        if let Some(state) = snapshot {
            save_state(app, &state);
        }
    }

    fn schedule_debounced_save(&self, app: AppHandle) {
        let ticket = self.inner.generation.fetch_add(1, Ordering::SeqCst) + 1;
        let inner = Arc::clone(&self.inner);
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(Duration::from_millis(SAVE_DEBOUNCE_MS)).await;
            if inner.generation.load(Ordering::SeqCst) != ticket {
                return;
            }
            let snapshot = inner.pending.lock().ok().and_then(|g| g.clone());
            if let Some(state) = snapshot {
                save_state(&app, &state);
            }
        });
    }
}

fn state_file_path(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_config_dir()
        .ok()
        .map(|dir| dir.join(STATE_FILE_NAME))
}

fn load_state(app: &AppHandle) -> Option<SavedWindowState> {
    let path = state_file_path(app)?;
    let raw = fs::read_to_string(path).ok()?;
    let state: SavedWindowState = serde_json::from_str(&raw).ok()?;
    if !state.width.is_finite() || !state.height.is_finite() {
        return None;
    }
    Some(state)
}

fn save_state(app: &AppHandle, state: &SavedWindowState) {
    let Some(path) = state_file_path(app) else {
        return;
    };
    if let Some(parent) = path.parent() {
        if fs::create_dir_all(parent).is_err() {
            return;
        }
    }
    if let Ok(json) = serde_json::to_string_pretty(state) {
        let _ = fs::write(path, json);
    }
}

fn capture_state(window: &WebviewWindow, inner: &PersistenceInner) -> Option<SavedWindowState> {
    if window.is_minimized().unwrap_or(false) {
        return None;
    }

    let maximized = window.is_maximized().unwrap_or(false);
    if maximized {
        // Preserve the last un-maximized geometry while recording maximized = true
        let mut prev = inner
            .pending
            .lock()
            .ok()
            .and_then(|g| g.clone())
            .unwrap_or(SavedWindowState {
                width: 650.0,
                height: 770.0,
                x: None,
                y: None,
                maximized: true,
            });
        prev.maximized = true;
        return Some(prev);
    }

    let scale = window.scale_factor().unwrap_or(1.0).max(0.5);
    let inner_size = window.inner_size().ok()?;
    let width = (inner_size.width as f64 / scale).round();
    let height = (inner_size.height as f64 / scale).round();

    if width < MIN_WIDTH || height < MIN_HEIGHT {
        return None;
    }

    let pos = window.outer_position().ok();
    Some(SavedWindowState {
        width,
        height,
        x: pos.map(|p| p.x),
        y: pos.map(|p| p.y),
        maximized: false,
    })
}

fn apply_state(window: &WebviewWindow, saved: &SavedWindowState) {
    let monitors = window.available_monitors().unwrap_or_default();

    // Clamp saved size to sensible bounds
    let max_w = monitors
        .iter()
        .map(|m| m.size().width as f64 / m.scale_factor().max(0.5))
        .fold(1440.0_f64, f64::max);
    let max_h = monitors
        .iter()
        .map(|m| m.size().height as f64 / m.scale_factor().max(0.5))
        .fold(900.0_f64, f64::max);

    let width = saved.width.clamp(MIN_WIDTH, max_w);
    let height = saved.height.clamp(MIN_HEIGHT, max_h);
    let _ = window.set_size(LogicalSize::new(width, height));

    // Only restore position if the window remains visible on an active monitor
    if let (Some(x), Some(y)) = (saved.x, saved.y) {
        let scale = window.scale_factor().unwrap_or(1.0).max(0.5);
        let phys_w = (width * scale) as i32;
        let phys_h = (height * scale) as i32;

        let visible_on_any_monitor = monitors.is_empty()
            || monitors.iter().any(|m| {
                let mp = m.position();
                let ms = m.size();
                let m_right = mp.x + ms.width as i32;
                let m_bottom = mp.y + ms.height as i32;
                let overlap_x = (x + phys_w).min(m_right) - x.max(mp.x);
                let overlap_y = (y + phys_h).min(m_bottom) - y.max(mp.y);
                overlap_x >= 120 && overlap_y >= 80
            });

        if visible_on_any_monitor {
            let _ = window.set_position(PhysicalPosition::new(x, y));
        }
    }

    if saved.maximized {
        let _ = window.maximize();
    }
}
