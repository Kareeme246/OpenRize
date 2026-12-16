import type { MergeCandidates, TimeEntry } from "./types";

export type MergeBlock = "none" | "locked";

export function mergeBlocks(
  candidates: MergeCandidates | undefined,
  isLocked: (entry: TimeEntry) => boolean,
): { prev?: MergeBlock | undefined; next?: MergeBlock | undefined } {
  const block = (entry: TimeEntry | undefined): MergeBlock | undefined =>
    !entry ? "none" : isLocked(entry) ? "locked" : undefined;
  return { prev: block(candidates?.prev), next: block(candidates?.next) };
}
