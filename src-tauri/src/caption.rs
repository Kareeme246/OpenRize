use serde::{Deserialize, Serialize};
use tauri::WebviewWindow;

#[cfg_attr(target_os = "macos", path = "caption/macos.rs")]
#[cfg_attr(windows, path = "caption/windows.rs")]
#[cfg_attr(
    not(any(target_os = "macos", windows)),
    path = "caption/unsupported.rs"
)]
mod platform;

#[cfg_attr(not(windows), allow(dead_code))]
pub const EVENT_MAXIMIZE_BUTTON: &str = "caption-maximize-button";

#[cfg_attr(not(windows), allow(dead_code))]
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MaximizeButtonState {
    pub hovered: bool,
    pub pressed: bool,
}

#[cfg_attr(not(windows), allow(dead_code))]
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ButtonRect {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

pub fn prepare(window: &WebviewWindow) {
    platform::prepare(window);
}

#[tauri::command]
pub fn set_maximize_button(window: WebviewWindow, rect: Option<ButtonRect>) {
    platform::place_maximize_button(&window, rect);
}

#[tauri::command]
pub fn show_system_menu(window: WebviewWindow) {
    platform::show_system_menu(&window);
}
