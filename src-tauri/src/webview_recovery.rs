use std::io::Write;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::OnceLock;
use std::time::{Duration, Instant};

use tauri::plugin::{Builder, TauriPlugin};
use tauri::{AppHandle, Manager, Webview, Wry};
use tauri_plugin_dialog::{DialogExt, MessageDialogKind};
use webview2_com::Microsoft::Web::WebView2::Win32::{
    ICoreWebView2Controller, COREWEBVIEW2_PROCESS_FAILED_KIND,
    COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED,
    COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED,
    COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_UNRESPONSIVE,
};
use webview2_com::ProcessFailedEventHandler;

const STEADY_AFTER: Duration = Duration::from_secs(60);

const GAVE_UP: &str = "OpenRize's window stopped working because its WebView2 process \
     crashed right after launch. Tracking continues in the background. Quit and reopen \
     OpenRize to get the window back. If this keeps happening, turn off screen overlay \
     software such as RivaTuner Statistics Server for OpenRize.";

macro_rules! report {
    ($($arg:tt)*) => {
        let _ = writeln!(std::io::stderr(), $($arg)*);
    };
}

static LAUNCHED: OnceLock<Instant> = OnceLock::new();
static RESTARTING: AtomicBool = AtomicBool::new(false);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Failure {
    Browser,
    Renderer,
    Other,
}

pub fn init() -> TauriPlugin<Wry> {
    LAUNCHED.get_or_init(Instant::now);
    Builder::new("webview-recovery")
        .on_webview_ready(watch)
        .build()
}

fn watch(webview: Webview) {
    let target = webview.clone();
    let watched = webview.with_webview(move |platform| {
        if let Err(error) = subscribe(&platform.controller(), target) {
            report!("could not watch the WebView2 processes: {error}");
        }
    });
    if let Err(error) = watched {
        report!("could not reach the WebView2 controller: {error}");
    }
}

fn subscribe(controller: &ICoreWebView2Controller, webview: Webview) -> windows::core::Result<()> {
    let core = unsafe { controller.CoreWebView2()? };
    let handler = ProcessFailedEventHandler::create(Box::new(move |_, args| {
        if let Some(args) = args {
            let mut kind = COREWEBVIEW2_PROCESS_FAILED_KIND::default();
            unsafe { args.ProcessFailedKind(&mut kind)? };
            recover(&webview, failure(kind));
        }
        Ok(())
    }));
    let mut token = 0;
    unsafe { core.add_ProcessFailed(&handler, &mut token) }
}

fn failure(kind: COREWEBVIEW2_PROCESS_FAILED_KIND) -> Failure {
    match kind {
        COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED => Failure::Browser,
        COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED
        | COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_UNRESPONSIVE => Failure::Renderer,
        _ => Failure::Other,
    }
}

fn recover(webview: &Webview, failure: Failure) {
    match failure {
        Failure::Browser => restart(webview.app_handle()),
        Failure::Renderer => {
            report!(
                "the {} webview's renderer failed; reloading it",
                webview.label()
            );
            if let Err(error) = webview.reload() {
                report!("could not reload the {} webview: {error}", webview.label());
            }
        }
        Failure::Other => {}
    }
}

fn restart(app: &AppHandle) {
    if RESTARTING.swap(true, Ordering::SeqCst) {
        return;
    }
    let steady = LAUNCHED
        .get()
        .is_some_and(|launched| launched.elapsed() >= STEADY_AFTER);
    if !steady {
        report!("the WebView2 browser process exited right after launch; not restarting");
        app.dialog()
            .message(GAVE_UP)
            .title("OpenRize")
            .kind(MessageDialogKind::Error)
            .show(|_| {});
        return;
    }
    report!("the WebView2 browser process exited; restarting OpenRize");
    if let Err(error) = crate::accounts::keep_window_across_restart(app) {
        report!("could not keep the window across the restart: {error}");
    }
    app.request_restart();
}

#[cfg(test)]
mod tests {
    use super::*;
    use webview2_com::Microsoft::Web::WebView2::Win32::COREWEBVIEW2_PROCESS_FAILED_KIND_GPU_PROCESS_EXITED;

    #[test]
    fn only_a_dead_browser_restarts_and_only_a_dead_renderer_reloads() {
        assert_eq!(
            failure(COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED),
            Failure::Browser
        );
        assert_eq!(
            failure(COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED),
            Failure::Renderer
        );
        assert_eq!(
            failure(COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_UNRESPONSIVE),
            Failure::Renderer
        );
        assert_eq!(
            failure(COREWEBVIEW2_PROCESS_FAILED_KIND_GPU_PROCESS_EXITED),
            Failure::Other
        );
    }
}
