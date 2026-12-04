import type { Band } from "./types";

export const METER_SEGMENTS = 5;

const WEAKEST_FIRST: readonly Band[] = ["low", "medium", "high"];

export function weakestBand(...bands: (Band | undefined)[]): Band | undefined {
  return WEAKEST_FIRST.find((band) => bands.includes(band));
}

export const BAND_LABEL: Record<Band, string> = {
  high: "High",
  medium: "Medium",
  low: "Needs you",
};

export const BAND_TONE: Record<Band, string> = {
  high: "text-accent",
  medium: "text-fg-muted",
  low: "text-fg-soft",
};

export const BAND_FILL: Record<Band, string> = {
  high: "bg-accent",
  medium: "bg-fg-soft",
  low: "bg-fg-ghost",
};

export function percent(confidence: number): string {
  return `${Math.round(confidence * 100)}%`;
}

export function entryConfidence(
  category?: number,
  project?: number,
): number | undefined {
  const known = [category, project].filter(
    (value): value is number => value !== undefined,
  );
  return known.length === 0 ? undefined : Math.min(...known);
}
