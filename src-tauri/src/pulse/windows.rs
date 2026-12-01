use tauri::{AppHandle, Rect, WebviewWindow};

use super::{anchor, placement, WIDTH};

const FLYOUT_MARGIN: f64 = 12.0;

pub fn place(app: &AppHandle, window: &WebviewWindow, icon: Rect, height: f64) {
    let anchor = anchor(app, icon);
    let centre = (anchor.x, (anchor.top + anchor.bottom) / 2.0);
    let monitor = app
        .monitor_from_point(centre.0, centre.1)
        .ok()
        .flatten()
        .or_else(|| {
            let cursor = app.cursor_position().ok()?;
            app.monitor_from_point(cursor.x, cursor.y).ok().flatten()
        })
        .or_else(|| app.primary_monitor().ok().flatten());
    let Some(monitor) = monitor else {
        return;
    };
    let scale = monitor.scale_factor();
    let work = monitor.work_area();
    let (x, y) = placement::flyout_origin(
        placement::PixelRect::new(*monitor.position(), *monitor.size()),
        placement::PixelRect::new(work.position, work.size),
        centre,
        placement::physical_size((WIDTH, height), scale),
        FLYOUT_MARGIN * scale,
    );
    placement::set_bounds(window, scale, (x.round(), y.round()), (WIDTH, height));
}
