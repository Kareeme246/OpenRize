# UI identity is never colour alone and controls are native elements

Status: Accepted

Date: 2026-11-30

## Context

Charts and controls carry meaning that some users cannot get from colour or from a pointer: colours can be hard to tell apart, adjacent marks of similar colours blur together, and custom-built widgets tend to lose keyboard behaviour, focus handling and screen-reader semantics that the browser's own elements provide for free.

## Decision

- The small SVG charts in `src/components/Charts.tsx` never use colour alone for identity. Charts ship a named legend (on by default), a surface gap between touching marks (`GAP_PX`), and a hover tooltip with the name and value; views also offer the numbers as a table.
- `ConfirmDialog` is a real `<dialog>` opened with `showModal()`, which gives the top layer, a focus trap and Escape-to-cancel for free.
- `SegmentedControl` is a radio group styled as one pill, built on real `<input type="radio">` elements (visually hidden), so arrow keys and screen readers work.

## Consequences

- A new chart needs a text route to every value (legend, tooltip, and a table in its view), not just colours.
- Do not replace `<dialog>` or native radios with div-based widgets; the focus trap, Escape handling and keyboard navigation would have to be rebuilt by hand.

## Source

- `src/components/Charts.tsx` - module docs (`Slice`)
- `src/components/ConfirmDialog.tsx` - `ConfirmDialog`
- `src/components/SegmentedControl.tsx` - `SegmentedControl`
