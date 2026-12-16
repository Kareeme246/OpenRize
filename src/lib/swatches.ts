export const MAX_SWATCHES = 20;

export const PANEL_DARK = "#252827";
export const PANEL_LIGHT = "#fbfaf7";

const HEX = /^#?([0-9a-f]{6})$/i;

export interface Hsv {
  h: number;
  s: number;
  v: number;
}

export function normalizeSwatch(value: string): string | null {
  const match = HEX.exec(value.trim());
  return match?.[1] === undefined ? null : `#${match[1]}`;
}

export function sameSwatch(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

export function withSwatch(
  swatches: readonly string[],
  value: string,
): string[] {
  const hex = normalizeSwatch(value);
  if (hex === null || swatches.some((swatch) => sameSwatch(swatch, hex))) {
    return [...swatches];
  }
  return [...swatches, hex].slice(-MAX_SWATCHES);
}

function rgbOf(hex: string): [number, number, number] | null {
  const match = HEX.exec(hex.trim());
  if (match?.[1] === undefined) return null;
  const value = Number.parseInt(match[1], 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function channel(value: number): string {
  return Math.round(value).toString(16).padStart(2, "0");
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const tone = (n: number): number => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return `#${channel(tone(5) * 255)}${channel(tone(3) * 255)}${channel(tone(1) * 255)}`;
}

export function hexToHsv(hex: string, fallback: Hsv): Hsv {
  const rgb = rgbOf(hex);
  if (rgb === null) return fallback;
  const [r, g, b] = [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255];
  const max = Math.max(r, g, b);
  const delta = max - Math.min(r, g, b);
  let h = 0;
  if (delta > 0) {
    if (max === r) h = ((g - b) / delta) % 6;
    else if (max === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : delta / max, v: max };
}

function luminance(hex: string): number {
  const [r, g, b] = rgbOf(hex) ?? [0, 0, 0];
  const linear = (value: number): number => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

export function contrastRatio(a: string, b: string): number {
  const [first, second] = [luminance(a), luminance(b)];
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}
