# Frontend (`src/`)

- Type everything properly; never use `any` to silence a lint.
- Read platform conventions from `src/lib/platform.ts` (a `Record<Platform, T>` per value), never a bare "is Mac" boolean.
- Invoices: Rust owns money and the PDF; see [invoices.md](invoices.md).
