use tauri::image::Image;
use tauri::tray::MouseButtonState;

pub const MENU_BUTTON_STATE: MouseButtonState = MouseButtonState::Up;

pub fn tint(template: Image<'static>) -> Image<'static> {
    if taskbar_is_light() {
        return template;
    }
    let mut rgba = template.rgba().to_vec();
    for pixel in rgba.as_chunks_mut::<4>().0 {
        pixel[..3].fill(u8::MAX);
    }
    Image::new_owned(rgba, template.width(), template.height())
}

fn taskbar_is_light() -> bool {
    windows_registry::CURRENT_USER
        .open(r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize")
        .and_then(|key| key.get_u32("SystemUsesLightTheme"))
        .is_ok_and(|light| light == 1)
}
