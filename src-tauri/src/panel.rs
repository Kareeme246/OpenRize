use tauri::WebviewWindow;

#[derive(Clone, Copy)]
pub enum Kind {
    Reminder,
    Pulse,
}

#[cfg_attr(target_os = "macos", path = "panel/macos.rs")]
#[cfg_attr(windows, path = "panel/windows.rs")]
#[cfg_attr(not(any(target_os = "macos", windows)), path = "panel/unsupported.rs")]
mod platform;

pub fn make_panel(window: &WebviewWindow, kind: Kind) {
    platform::make_panel(window, kind);
}

pub fn prevent_activation(window: &WebviewWindow) {
    platform::prevent_activation(window);
}
