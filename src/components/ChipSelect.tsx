import { BAND_TONE, percent } from "../lib/confidence";
import type { Band } from "../lib/types";
import { Picker, type PickerOption } from "./Picker";

function Confidence({
  value,
  band,
}: {
  value?: number | undefined;
  band?: Band | undefined;
}) {
  if (value === undefined || band === undefined) return null;
  return (
    <span
      className={`shrink-0 font-mono text-[10.5px] tabular-nums ${BAND_TONE[band]}`}
    >
      {percent(value)}
    </span>
  );
}

export function ChipSelect({
  label,
  value,
  color,
  placeholder,
  confidence,
  band,
  disabled,
  options,
  onChange,
}: {
  label: string;
  value: string;
  color?: string | undefined;
  placeholder: string;
  confidence?: number | undefined;
  band?: Band | undefined;
  disabled?: boolean;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const allOptions: PickerOption<string>[] =
    value === ""
      ? [{ value: "", label: placeholder, disabled: true }, ...options]
      : options;

  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <Picker<string>
        ariaLabel={label}
        value={value}
        disabled={disabled}
        onChange={(next) => onChange(next === value ? "" : next)}
        placeholder={placeholder}
        displayColor={color}
        options={allOptions}
        variant="inline"
      />
      <Confidence value={confidence} band={band} />
    </span>
  );
}
