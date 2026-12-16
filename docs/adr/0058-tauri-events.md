# Tauri events are subscribed through useTauriEvent

Status: Accepted

Date: 2026-11-30

## Context

The frontend listens to many events emitted from Rust. A raw `listen` in an effect has two failure modes. Its handler closes over the state of the render that created it, so a stale listener can overwrite fresher state. And `listen` resolves its unlisten function asynchronously: unlistening before the webview-side registration has landed throws before the backend is told, which leaves the listener registered for good.

## Decision

- Components subscribe to Tauri events only through `useTauriEvent` (`src/hooks/useTauriEvent.ts`), not a raw `listen` in an effect.
- `useTauriEvent` subscribes for the component's lifetime (re-subscribing only when the event name changes) and always calls the latest `handler` through a ref.
- A listener that resolves after the component has unmounted is released at once, and events arriving after unmount are ignored.
- `release` unlistens and, if that throws because Tauri has not finished wiring the listener up, retries up to `RELEASE_ATTEMPTS` (20) times, `RELEASE_RETRY_MS` (50 ms) apart.

## Consequences

- A raw `listen` elsewhere brings back both the stale-handler and the leaked-listener bugs, so Biome's `noRestrictedImports` refuses `@tauri-apps/api/event` in any file but `src/hooks/useTauriEvent.ts`.
- Handlers passed to the hook do not need to be memoized.

## Source

- `src/hooks/useTauriEvent.ts` - `release`
- `src/hooks/useTauriEvent.ts` - `useTauriEvent`
