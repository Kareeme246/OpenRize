#[cfg_attr(target_os = "macos", path = "cli_install/macos.rs")]
#[cfg_attr(windows, path = "cli_install/windows.rs")]
#[cfg_attr(
    not(any(target_os = "macos", windows)),
    path = "cli_install/unsupported.rs"
)]
mod imp;

pub fn install_bundled_cli() {
    imp::install_bundled_cli();
}
