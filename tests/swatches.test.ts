import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_SWATCHES } from "../src/lib/palette.ts";
import {
  contrastRatio,
  hexToHsv,
  hsvToHex,
  MAX_SWATCHES,
  normalizeSwatch,
  PANEL_DARK,
  withSwatch,
} from "../src/lib/swatches.ts";

test("the shared set starts as the ten defaults and holds twenty", () => {
  let swatches = [...DEFAULT_SWATCHES];
  assert.equal(swatches.length, 10);
  for (let index = 0; index < 15; index++) {
    swatches = withSwatch(
      swatches,
      `#00${index.toString(16).padStart(2, "0")}ff`,
    );
  }
  assert.equal(swatches.length, MAX_SWATCHES);
  assert.equal(swatches[0], "#9aa6b4");
  assert.equal(swatches[4], DEFAULT_SWATCHES[9]);
  assert.equal(swatches.at(-1), "#000eff");
});

test("adding the same colour twice keeps one swatch", () => {
  const once = withSwatch(DEFAULT_SWATCHES, "#3b82f6");
  assert.equal(once.length, 11);
  assert.deepEqual(withSwatch(once, "#3B82F6"), once);
  assert.deepEqual(withSwatch(once, "nope"), once);
  assert.equal(normalizeSwatch(" 3b82f6 "), "#3b82f6");
  assert.equal(normalizeSwatch("#3B82F6"), "#3B82F6");
  assert.equal(normalizeSwatch("#3b82f"), null);
});

test("hsv and hex round trip", () => {
  const hsv = { h: 217, s: 0.7, v: 0.9 };
  assert.equal(hsvToHex(hsv), "#4582e6");
  const back = hexToHsv("#4582e6", { h: 0, s: 0, v: 0 });
  assert.ok(Math.abs(back.h - hsv.h) < 1);
  assert.ok(Math.abs(back.s - hsv.s) < 0.01);
  assert.ok(Math.abs(back.v - hsv.v) < 0.01);
});

test("contrast readout matches the documented default range", () => {
  assert.equal(Number(contrastRatio("#ffffff", "#000000").toFixed(0)), 21);
  for (const swatch of DEFAULT_SWATCHES) {
    const light = contrastRatio(swatch, PANEL_DARK);
    assert.ok(light >= 4.09 && light <= 6.92, `${swatch} is ${light}`);
  }
});
