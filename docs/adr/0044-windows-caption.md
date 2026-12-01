# Windows draws its own caption with a native overlay for Snap Layouts

Status: Accepted

Date: 2026-11-30

## Context

The main window draws its own caption so the top bar can carry the app's controls. On macOS the title bar is overlaid on the webview (`titleBarStyle: "Overlay"` in `tauri.conf.json`) and the system keeps its own buttons. On Windows the native caption has to go, but users still expect the window shadow, rounded corners, snapping and Snap Layouts, the flyout that appears over the Maximize button. Snap Layouts only appears for a window that answers a hit test with `HTMAXBUTTON`; a DOM button cannot do that, and WebView2's child windows hide the top-level window procedure from the system. WebView2's own caption menu also shows stale Maximize/Restore states, offering Restore on a window that is not maximized.

## Decision

- On Windows, `caption::prepare` (`caption/windows.rs`) removes the native caption and keeps the shadow and rounded corners (`set_shadow(true)`, `DWMWCP_ROUND`). The top bar carries the window buttons, `CaptionButtons.tsx`.
- `CaptionButtons` reports the page's Maximize button rectangle through `set_maximize_button`. `place_maximize_button` puts a small native child window (`OPENRIZE_MAXIMIZE_BUTTON`) over it, at the top of its siblings so the webview never covers it.
- That overlay answers `WM_NCHITTEST` with `HTMAXBUTTON`, handles the press itself, and reports hover and press to the page as `EVENT_MAXIMIZE_BUTTON` (`caption-maximize-button`) so the DOM button can draw those states.
- Right-clicking the bar (`useWindowMenu`) calls `show_system_menu`, which opens the system window menu at the pointer from Rust, enables its items from the real window state (`IsZoomed`, `IsIconic`, resizable, maximizable), and runs what is chosen.
- On macOS these commands do nothing.

## Consequences

- Moving or resizing the DOM Maximize button must keep reporting its rectangle, or the overlay sits in the wrong place and Snap Layouts stops working there.
- Replacing the overlay with a DOM-only button loses Snap Layouts; using WebView2's caption menu brings back the wrong Restore/Maximize states.
- The overlay and the page share the button's look: Rust owns hit testing and the click, the page owns drawing.

## Source

- `src-tauri/src/caption.rs` - module docs
- `src-tauri/src/caption/windows.rs` - module docs
- `src-tauri/src/caption/windows.rs` - `show_system_menu`
- `src/components/CaptionButtons.tsx` - `useWindowMenu`
- `src/components/CaptionButtons.tsx` - `CaptionButtons`
