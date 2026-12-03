# Invoices

Lifecycle: `docs/adr/0050-invoices.md`. Rust owns all money (integer USD cents, `money.rs`) and the only paper renderer (`pdf.rs`, `printpdf` + bundled Noto Sans); the frontend only displays those bytes.
Regenerate specimen PDFs for a visual check with `OPENRIZE_INVOICE_SAMPLES=<dir> cargo test --lib invoices::tests::renders`.
