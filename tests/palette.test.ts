import assert from "node:assert/strict";
import { test } from "node:test";
import shared from "../src/lib/palette.json" with { type: "json" };
import { assignColors, DEFAULT_SWATCHES, PALETTE } from "../src/lib/palette.ts";

test("the palette is the shared file that the backend and rize also read", () => {
  assert.deepEqual(PALETTE, shared);
  assert.deepEqual(DEFAULT_SWATCHES, shared);
});

test("chart colours come from the shared palette, one slot per key", () => {
  const keys = shared.map((_, index) => `app ${index}`);
  const colors = assignColors(keys);
  assert.deepEqual(new Set(colors.values()), new Set(shared));
});
