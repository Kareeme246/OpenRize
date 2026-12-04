# Invoices

Lifecycle: `docs/adr/0050-invoices.md`. Rust owns all money (integer USD cents, `src-tauri/src/invoices/money.rs`) and the only paper renderer (`src-tauri/src/invoices/pdf.rs`, `printpdf` + bundled Noto Sans); the frontend only displays those bytes through `src/components/PdfViewer.tsx` (pdf.js). Never compute totals or build an HTML imitation of the paper in TypeScript.
Regenerate specimen PDFs for a visual check with `OPENRIZE_INVOICE_SAMPLES=<dir> cargo test --manifest-path src-tauri/Cargo.toml --lib invoices::tests::renders`.
