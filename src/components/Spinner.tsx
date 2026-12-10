const SIZE = {
  sm: "size-3",
  md: "size-4",
} as const;

const TONE = {
  muted: "border-fg-ghost border-t-fg-soft",
  accent: "border-line-strong border-t-accent",
  onAccent: "border-accent-fg/35 border-t-accent-fg",
} as const;

export function Spinner({
  size = "md",
  tone = "accent",
}: {
  size?: keyof typeof SIZE;
  tone?: keyof typeof TONE;
}) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 animate-spin rounded-full border-2 motion-reduce:[animation-duration:2.4s] ${SIZE[size]} ${TONE[tone]}`}
    />
  );
}
