# Invoices are integer-cent drafts finalized into immutable, numbered PDFs

Status: Accepted

Date: 2026-11-30

## Context

Invoices are legal documents: once sent, the number, the issuer details and the printed figures must not change, and a number must never be issued twice. Before that, the user needs a draft they can freely edit, built from approved billable time, retainer fees and manual items. Floating-point arithmetic can make a printed quantity times rate differ from the printed amount by a cent. The PDF has to look the same everywhere it is shown.

## Decision

- Lifecycle (`invoices/mod.rs`): `draft` -> `open` -> `paid`. Only drafts can be edited. `finalize` turns a draft into an `open` invoice with a number, an issuer snapshot and its PDF bytes, frozen from then on. `void` applies only to an `open` invoice: it releases its time entries but keeps its number and PDF.
- The From block (`from_name`, `from_address`, `from_email`, `from_phone`) is the invoice's own copy, defaulted from Invoice settings when the draft is created (`fromProfile` in `src/lib/invoices.ts`) and frozen at finalize.
- All invoice arithmetic is in `invoices/money.rs`: every amount is integer USD cents and quantities are integer hundredths (150 = 1.50 hours). Nothing there uses floating point, so a document's printed quantity x rate always equals its printed amount.
- `hours_hundredths` turns a tracked duration into billable hundredths of an hour, rounded to nearest (36 s granularity), with a floor of one hundredth so no entry bills zero.
- `invoices/pdf.rs` is the only renderer: one US Letter document per invoice via `printpdf` with embedded Noto Sans (OFL, `src-tauri/assets/fonts/OFL.txt`). Coordinates are points from the top-left. There is no kerning or complex-script shaping, so CJK text shows as missing glyphs.
- `profile::set_next_number` may only move a year's counter forward past every number already issued that year, so a number is never reused.
- `place_logo` draws the logo at `dpi = 72.0 * w / width`: at 72 dpi one pixel is one point, so this dpi makes a `w`-pixel-wide image `width` points wide.
- Uploaded logos are scaled to fit `LOGO_BOX` (720 x 224 px), four times the paper's 180 x 56 pt logo slot, so they stay sharp when zoomed or printed without making every archived PDF large.

## Consequences

- Totals are never computed in TypeScript and there is no second renderer; the editor shows the same PDF bytes.
- Changing settings after finalize does not change an issued invoice, and changing them while a draft exists does not silently rewrite its From block.
- Introducing floating point into money paths would break the quantity x rate = amount guarantee.
- Text needing shaping or CJK glyphs is a known limitation of the renderer.

## Source

- `src-tauri/src/invoices/mod.rs` - module docs
- `src-tauri/src/invoices/mod.rs` - `Invoice::from_name`
- `src-tauri/src/invoices/money.rs` - module docs
- `src-tauri/src/invoices/money.rs` - `hours_hundredths`
- `src-tauri/src/invoices/pdf.rs` - module docs
- `src-tauri/src/invoices/profile.rs` - `set_next_number`
- `src-tauri/src/invoices/pdf.rs` - `place_logo`
- `src-tauri/src/invoices/profile.rs` - `LOGO_BOX`
