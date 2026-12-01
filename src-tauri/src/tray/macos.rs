use tauri::image::Image;
use tauri::tray::MouseButtonState;

pub const MENU_BUTTON_STATE: MouseButtonState = MouseButtonState::Down;

pub fn tint(template: Image<'static>) -> Image<'static> {
    template
}
