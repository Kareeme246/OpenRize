import palette from "./palette.json" with { type: "json" };

export const PALETTE: readonly string[] = palette;

export const DEFAULT_SWATCHES: readonly string[] = [...PALETTE];

function slotFor(key: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % PALETTE.length;
}

export function assignColors(keys: Iterable<string>): Map<string, string> {
  const colors = new Map<string, string>();
  const taken = new Set<number>();
  for (const key of [...new Set(keys)].sort()) {
    let slot = slotFor(key);
    for (let step = 0; step < PALETTE.length && taken.has(slot); step++) {
      slot = (slot + 1) % PALETTE.length;
    }
    taken.add(slot);
    const color = PALETTE[slot];
    if (color !== undefined) colors.set(key, color);
  }
  return colors;
}
