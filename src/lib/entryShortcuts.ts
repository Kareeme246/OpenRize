import { hasPrimaryModifier } from "./platform.ts";

export type EntryShortcut = "accept" | "reject" | "split" | "close";

export interface ShortcutKey {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
}

export function entryShortcut(event: ShortcutKey): EntryShortcut | undefined {
  const command = hasPrimaryModifier(event);
  if (event.key === "Escape") return "close";
  if (command && event.key === "Enter") return "accept";
  if (command && event.key === "Backspace") return "reject";
  if (
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey &&
    event.key.toLowerCase() === "s"
  ) {
    return "split";
  }
  return undefined;
}
