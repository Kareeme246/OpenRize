import type { TimeEntry } from "./types";

export type ChatAction = "entriesAdd" | "timersStart" | "timersPause";

export type ChatSlot =
  | "timer"
  | "project"
  | "when"
  | "category"
  | "description";

export interface ChatDraft {
  day?: string | null;
  startedAt?: number | null;
  endedAt?: number | null;
  lengthMs?: number | null;
  projectId?: string | null;
  categoryId?: string | null;
  description?: string | null;
  billable?: boolean | null;
  timerId?: string | null;
}

export interface ChatChoice {
  label: string;
  patch: ChatDraft;
}

export interface ChatFact {
  words: string | null;
  note: string;
  needs: boolean;
  options: ChatChoice[];
}

export interface ChatTaken {
  id: string;
  description: string;
  status: string;
  ms: number;
}

export interface ChatTimerChange {
  id: string;
  label: string;
  running: boolean;
  changes: boolean;
}

export interface ChatDryRun {
  refused: string | null;
  taken: ChatTaken[];
  timers: ChatTimerChange[];
}

export interface ChatCard {
  action: ChatAction;
  draft: ChatDraft;
  facts: Partial<Record<ChatSlot, ChatFact>>;
  ready: boolean;
  command: string | null;
  dryRun: ChatDryRun | null;
}

export type ChatLink = "entries" | "timesheets";

export type ChatPlan =
  | { kind: "card"; card: ChatCard }
  | { kind: "reply"; message: string; link: ChatLink | null };

export type ChatUndo =
  | { kind: "entry"; id: string }
  | { kind: "started"; runs: { timerId: string; startedAt: number }[] }
  | { kind: "paused"; runs: { timerId: string; segmentId: number }[] };

export interface ChatReceipt {
  message: string;
  undo: ChatUndo | null;
  entry: TimeEntry | null;
}

export const ACTION_TITLE: Record<ChatAction, string> = {
  entriesAdd: "Log time",
  timersStart: "Start stopwatch",
  timersPause: "Pause stopwatch",
};

export const ACTION_VERB: Record<ChatAction, string> = {
  entriesAdd: "Log",
  timersStart: "Start",
  timersPause: "Pause",
};

export const ACTION_BUSY: Record<ChatAction, string> = {
  entriesAdd: "Logging…",
  timersStart: "Starting…",
  timersPause: "Pausing…",
};

export function chosenBy(card: ChatCard, slot: ChatSlot): ChatCard {
  return {
    ...card,
    facts: {
      ...card.facts,
      [slot]: { words: null, note: "set by you", needs: false, options: [] },
    },
  };
}

export function patched(
  card: ChatCard,
  slot: ChatSlot,
  patch: ChatDraft,
): ChatCard {
  return chosenBy({ ...card, draft: { ...card.draft, ...patch } }, slot);
}

export function clock(ms: number): string {
  const date = new Date(ms);
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function dayLabel(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}
