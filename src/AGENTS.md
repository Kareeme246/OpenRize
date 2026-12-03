# Frontend (`src/`)

- Type everything properly; never use `any` to silence a lint.
- Subscribe to Tauri events with `useTauriEvent` (`src/hooks/useTauriEvent.ts`), not a raw `listen` in an effect (`docs/adr/0058-tauri-events.md`).
- Read platform conventions from `src/lib/platform.ts` (a `Record<Platform, T>` per value), never a bare "is Mac" boolean.
- Invoices: Rust owns money and the PDF. Show its bytes through `src/components/PdfViewer.tsx`; never compute totals or build an HTML imitation of the paper in TypeScript.
