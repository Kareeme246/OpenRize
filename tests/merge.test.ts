import assert from "node:assert/strict";
import { test } from "node:test";
import { entryShortcut } from "../src/lib/entryShortcuts.ts";
import { mergeBlocks } from "../src/lib/merge.ts";
import { PLATFORM } from "../src/lib/platform.ts";
import type { MergeCandidates, TimeEntry } from "../src/lib/types";

const MINUTE = 60_000;

const entry = (id: string, status = "pending"): TimeEntry => ({
  id,
  startedAt: 0,
  endedAt: MINUTE,
  description: id,
  status,
  source: "auto",
  billable: false,
  createdAt: 0,
  updatedAt: 0,
  descriptionOrigin: "template",
});

const candidates = (
  sides: Partial<Omit<MergeCandidates, "maxGapMs">>,
): MergeCandidates => ({ maxGapMs: 5 * MINUTE, ...sides });

const approved = (e: TimeEntry): boolean => e.status === "approved";

test("a lone session has both merge sides present and unavailable", () => {
  assert.deepEqual(mergeBlocks(candidates({}), approved), {
    prev: "none",
    next: "none",
  });
  assert.deepEqual(mergeBlocks(undefined, approved), {
    prev: "none",
    next: "none",
  });
});

test("each side with a neighbour is enabled", () => {
  const before = entry("before");
  const after = entry("after");
  assert.deepEqual(
    mergeBlocks(candidates({ next: after, nextGapMs: 0 }), approved),
    { prev: "none", next: undefined },
  );
  assert.deepEqual(
    mergeBlocks(
      candidates({ prev: before, prevGapMs: 0, next: after, nextGapMs: 0 }),
      approved,
    ),
    { prev: undefined, next: undefined },
  );
});

test("an approved neighbour is blocked, not absent", () => {
  const before = entry("before", "approved");
  const after = entry("after");
  assert.deepEqual(
    mergeBlocks(
      candidates({ prev: before, prevGapMs: 0, next: after, nextGapMs: 0 }),
      approved,
    ),
    { prev: "locked", next: undefined },
  );
});

test("no merge shortcut fires", () => {
  const key = (
    name: string,
    modifiers: { metaKey?: boolean; ctrlKey?: boolean; altKey?: boolean } = {},
  ) =>
    entryShortcut({
      key: name,
      metaKey: false,
      ctrlKey: false,
      altKey: false,
      ...modifiers,
    });
  for (const name of ["m", "M"]) {
    assert.equal(key(name), undefined);
    assert.equal(key(name, { altKey: true }), undefined);
    assert.equal(key(name, { metaKey: true }), undefined);
    assert.equal(key(name, { ctrlKey: true }), undefined);
  }
});

test("the other entry shortcuts are unchanged", () => {
  const key = (
    name: string,
    modifiers: { metaKey?: boolean; ctrlKey?: boolean; altKey?: boolean } = {},
  ) =>
    entryShortcut({
      key: name,
      metaKey: false,
      ctrlKey: false,
      altKey: false,
      ...modifiers,
    });
  assert.equal(key("s"), "split");
  assert.equal(key("S"), "split");
  assert.equal(key("s", { metaKey: true }), undefined);
  assert.equal(key("s", { altKey: true }), undefined);
  assert.equal(key("Escape"), "close");
  const primary = PLATFORM === "macos" ? { metaKey: true } : { ctrlKey: true };
  const other = PLATFORM === "macos" ? { ctrlKey: true } : { metaKey: true };
  assert.equal(key("Enter", primary), "accept");
  assert.equal(key("Enter", other), undefined);
  assert.equal(key("Enter"), undefined);
  assert.equal(key("Backspace", primary), "reject");
  assert.equal(key("Backspace", other), undefined);
  assert.equal(key("Backspace"), undefined);
});
