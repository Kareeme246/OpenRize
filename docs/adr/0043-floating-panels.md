# Pulse and the reminder are non-activating floating panels

Status: Accepted

Date: 2026-11-30

## Context

Two small windows float over whatever the user is doing: Pulse, opened from the tray icon, and the break reminder. A reminder that took focus would interrupt typing in another app; a Pulse window that became the main window would be tiled by tiling window managers. Tauri windows are ordinary windows, so macOS needs them turned into `NSPanel`s, and AppKit and Windows each have quirks: the non-activating style bit is only honoured when a window is created with it, panels hide when the app deactivates, and a topmost window can drop below another topmost window while hidden. Showing, hiding or focusing a window can deliver focus events synchronously, and the Pulse blur handler takes the same lock that placement uses.

## Decision

- `src-tauri/src/panel.rs` turns a Tauri window into a floating panel for both. macOS swaps the window to an `NSPanel` subclass (`panel/macos.rs`); on Windows the builder's flags do the work and only the reminder needs a touch after each show.
- The reminder never takes focus: on macOS a non-activating panel on every Space (`ReminderPanel` cannot become key or main); on Windows it is built `focused(false)` and `focusable(false)`. Pulse takes key focus but never main, so tiling window managers leave it alone, and opens on the current Space, including a full-screen app's.
- `setHidesOnDeactivate(false)` on Pulse: the blur handler (`pulse::on_blur`) already hides it, and two paths racing to hide it confuse the toggle.
- `panel::prevent_activation` runs after every reminder show. On macOS the window server learns the non-activating tag only once the window is on screen, so it is stated again, and AppKit's private `_setPreventsActivation:` is called only when the panel responds to it. On Windows it puts the window back at the top of the topmost band with `SWP_NOACTIVATE`, since `always_on_top(true)` only applies once.
- The reminder (`breaks/surface.rs`) is a borderless window anchored in the work area of the display under the cursor, created on first need, hidden between uses and sized by its page. It is built with `content_protected(!cfg!(debug_assertions))`: best effort to keep it out of screen shares, while dev builds stay capturable so `pnpm dev:drive` can screenshot it.
- Pulse (`pulse.rs`) is anchored to the tray icon: created on first click, hidden between opens, destroyed when the icon is turned off. The page measures itself and calls `resize_pulse_panel`; the first open waits for that size.
- `surface::sync` and `pulse::toggle` make no window call while the placement lock is held.
- On Windows, `placement::flyout_origin` places Pulse like native Windows 11 flyouts: the work-area corner nearest the notification area, `margin` from both edges. The icon's centre only picks the corner along the taskbar, never the distance from the edge.
- `placement::set_bounds`: on mixed-DPI Windows it moves first so `WM_DPICHANGED` happens before sizing, then moves again to undo the rectangle Windows suggests. Elsewhere it resizes then moves, as macOS keeps the bottom-left fixed on resize.
- Pulse shows live state only (`src/Pulse.tsx`); anything historical, list-shaped or editable stays in the main window.

## Consequences

- Calling a window method while holding `SurfaceState` or `PulseState` can deadlock with the blur handler.
- Dropping the `prevent_activation` call after show lets a click on the reminder activate the app on macOS, or leaves it under another topmost window on Windows.
- The private AppKit selector is optional; if a macOS release removes it, the panel still works without it.
- Reordering the move and resize in `set_bounds` breaks placement on mixed-DPI Windows or on macOS.

## Source

- `src-tauri/src/breaks/surface.rs` - module docs
- `src-tauri/src/breaks/surface.rs` - `sync`
- `src-tauri/src/breaks/surface.rs` - `resize`
- `src-tauri/src/breaks/surface.rs` - `create`
- `src-tauri/src/panel.rs` - module docs
- `src-tauri/src/panel/macos.rs` - `make_panel`
- `src-tauri/src/panel/macos.rs` - `make_panel` (`setHidesOnDeactivate`)
- `src-tauri/src/panel/macos.rs` - `prevent_activation`
- `src-tauri/src/panel/windows.rs` - `prevent_activation`
- `src-tauri/src/pulse.rs` - module docs
- `src-tauri/src/pulse.rs` - `toggle`
- `src-tauri/src/pulse/placement.rs` - `flyout_origin`
- `src-tauri/src/pulse/placement.rs` - `set_bounds`
- `src/Pulse.tsx` - `Pulse`
