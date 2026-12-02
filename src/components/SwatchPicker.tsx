import { useCallback, useEffect, useRef, useState } from "react";
import { useDismiss } from "../hooks/useDismiss";
import { useSettings } from "../hooks/useSettings";
import { DEFAULT_SWATCHES } from "../lib/palette";
import {
  contrastRatio,
  type Hsv,
  hexToHsv,
  hsvToHex,
  normalizeSwatch,
  PANEL_DARK,
  PANEL_LIGHT,
  sameSwatch,
  withSwatch,
} from "../lib/swatches";
import { FIELD } from "./Page";

interface SwatchPickerProps {
  name: string;
  value: string;
  onChange: (hex: string) => void;
}

const FALLBACK: Hsv = { h: 217, s: 0.7, v: 0.9 };

function readout(hex: string, panel: string): string {
  const ratio = contrastRatio(hex, panel);
  return ratio < 4.5 ? `${ratio.toFixed(1)}:1 low` : `${ratio.toFixed(1)}:1`;
}

export function SwatchPicker({ name, value, onChange }: SwatchPickerProps) {
  const { settings, update } = useSettings();
  const [adding, setAdding] = useState(false);
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(value, FALLBACK));
  const [draft, setDraft] = useState(value);
  const root = useRef<HTMLDivElement>(null);
  const hexInput = useRef<HTMLInputElement>(null);
  const close = useCallback(() => setAdding(false), []);
  useDismiss(adding, root, close);

  useEffect(() => {
    if (adding) hexInput.current?.focus();
  }, [adding]);

  const swatches = settings.swatches;
  const shown = swatches.some((swatch) => sameSwatch(swatch, value))
    ? swatches
    : [...swatches, value];

  const paint = (next: Hsv): void => {
    setHsv(next);
    setDraft(hsvToHex(next));
  };

  const add = (): void => {
    update({ swatches: withSwatch(swatches, draft) });
    const hex = normalizeSwatch(draft);
    if (hex !== null) onChange(hex);
    setAdding(false);
  };

  const hex = normalizeSwatch(draft);
  const preview = hex ?? hsvToHex(hsv);

  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="font-medium text-[11.5px] text-fg-soft">Colour</span>
        <button
          type="button"
          onClick={() => update({ swatches: [...DEFAULT_SWATCHES] })}
          className="text-[11px] text-fg-faint hover:text-fg"
        >
          Reset
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {shown.map((swatch) => (
          <label
            key={swatch}
            className={`size-5 cursor-pointer rounded-full transition-transform has-focus-visible:ring-2 has-focus-visible:ring-accent ${
              sameSwatch(value, swatch)
                ? "scale-110 ring-2 ring-fg-strong ring-offset-2 ring-offset-panel"
                : "hover:scale-110"
            }`}
            style={{ backgroundColor: swatch }}
          >
            <input
              type="radio"
              name={name}
              value={swatch}
              checked={sameSwatch(value, swatch)}
              onChange={() => onChange(swatch)}
              aria-label={`Colour ${swatch}`}
              className="sr-only"
            />
          </label>
        ))}
        <div ref={root} className="relative">
          <button
            type="button"
            aria-expanded={adding}
            onClick={() => {
              setHsv(hexToHsv(value, FALLBACK));
              setDraft(value);
              setAdding((open) => !open);
            }}
            className="rounded-md border border-line px-2 py-0.5 text-[11px] text-fg-soft hover:text-fg"
          >
            + Add colour
          </button>
          {adding && (
            <div
              role="dialog"
              aria-label="Add colour"
              onKeyDown={(event) => {
                if (event.key !== "Escape") return;
                event.preventDefault();
                event.stopPropagation();
                close();
              }}
              className="absolute top-full left-0 z-30 mt-1 w-64 space-y-2.5 rounded-lg border border-line bg-panel p-3 shadow-black/40 shadow-xl"
            >
              <div
                aria-hidden="true"
                onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  event.currentTarget.dataset.drag = "1";
                  point(
                    event.currentTarget,
                    event.clientX,
                    event.clientY,
                    hsv.h,
                    paint,
                  );
                }}
                onPointerMove={(event) => {
                  if (event.currentTarget.dataset.drag !== "1") return;
                  point(
                    event.currentTarget,
                    event.clientX,
                    event.clientY,
                    hsv.h,
                    paint,
                  );
                }}
                onPointerUp={(event) => {
                  event.currentTarget.dataset.drag = "";
                }}
                className="relative h-24 w-full cursor-crosshair rounded-md"
                style={{
                  background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${hsvToHex({ h: hsv.h, s: 1, v: 1 })})`,
                }}
              >
                <span
                  className="pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
                  style={{
                    left: `${hsv.s * 100}%`,
                    top: `${(1 - hsv.v) * 100}%`,
                    backgroundColor: preview,
                  }}
                />
              </div>
              <input
                type="range"
                min="0"
                max="359"
                value={Math.round(hsv.h)}
                onChange={(event) =>
                  paint({ ...hsv, h: Number(event.target.value) })
                }
                aria-label="Hue"
                className="hue-slider h-1.5 w-full cursor-pointer appearance-none rounded-full"
              />
              <div className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-2">
                <input
                  ref={hexInput}
                  value={draft}
                  onChange={(event) => {
                    setDraft(event.target.value);
                    const next = normalizeSwatch(event.target.value);
                    if (next !== null) setHsv(hexToHsv(next, hsv));
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && hex !== null) add();
                  }}
                  aria-label="Hex"
                  spellCheck={false}
                  className={`${FIELD} font-mono`}
                />
                <span
                  aria-hidden="true"
                  className="size-8 rounded-md border border-line"
                  style={{ backgroundColor: preview }}
                />
              </div>
              <div className="grid grid-cols-2 gap-2 rounded-md bg-inset-soft px-2.5 py-1.5 text-[11px]">
                <div>
                  <div className="text-fg-soft">Dark</div>
                  <div className="font-mono tabular-nums text-fg">
                    {readout(preview, PANEL_DARK)}
                  </div>
                </div>
                <div>
                  <div className="text-fg-soft">Light</div>
                  <div className="font-mono tabular-nums text-fg">
                    {readout(preview, PANEL_LIGHT)}
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={close}
                  className="text-[11px] text-fg-soft hover:text-fg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={hex === null}
                  onClick={add}
                  className="rounded-md bg-accent px-2.5 py-1 font-medium text-[11px] text-accent-fg disabled:opacity-40"
                >
                  Add colour
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function point(
  pad: HTMLElement,
  x: number,
  y: number,
  hue: number,
  paint: (next: Hsv) => void,
): void {
  const bounds = pad.getBoundingClientRect();
  const saturation = (x - bounds.left) / bounds.width;
  const value = 1 - (y - bounds.top) / bounds.height;
  paint({
    h: hue,
    s: Math.min(1, Math.max(0, saturation)),
    v: Math.min(1, Math.max(0, value)),
  });
}
