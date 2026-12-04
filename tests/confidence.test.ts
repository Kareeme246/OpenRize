import assert from "node:assert/strict";
import { test } from "node:test";
import { weakestBand } from "../src/lib/confidence.ts";
import { bandOf, blockState } from "../src/lib/entries.ts";
import type { EntryAi, TimeEntry } from "../src/lib/types";

const entry = (ai: EntryAi): TimeEntry => ({
  id: "e1",
  startedAt: 0,
  endedAt: 60_000,
  description: "Wrote the release notes",
  categoryId: "writing",
  status: "pending",
  source: "auto",
  billable: false,
  createdAt: 0,
  updatedAt: 0,
  descriptionOrigin: "ai",
  ai,
});

test("an entry needs you only when Rust bands a confidence low", () => {
  assert.equal(
    blockState(entry({ categoryConfidence: 0.59, categoryBand: "medium" })),
    "pending",
  );
  assert.equal(
    blockState(entry({ categoryConfidence: 0.7, categoryBand: "low" })),
    "needsYou",
  );
  assert.equal(
    blockState(
      entry({
        categoryConfidence: 0.9,
        categoryBand: "high",
        projectConfidence: 0.3,
        projectBand: "low",
      }),
    ),
    "needsYou",
  );
  assert.equal(blockState(entry({})), "pending");
});

test("an entry's band is its weakest field's band", () => {
  assert.equal(
    bandOf(entry({ categoryBand: "high", projectBand: "medium" })),
    "medium",
  );
  assert.equal(bandOf(entry({ categoryBand: "high" })), "high");
  assert.equal(bandOf(entry({})), undefined);
  assert.equal(weakestBand(undefined, "high", "low"), "low");
});
