import { useSyncExternalStore } from "react";
import type { ChatCard, ChatLink, ChatReceipt } from "../lib/chat";

export type CardPhase = "open" | "applying" | "dismissed" | "handedOff";

export type UndoPhase =
  | { state: "idle" }
  | { state: "undoing" }
  | { state: "undone"; message: string }
  | { state: "failed"; message: string };

export type Turn =
  | { id: number; kind: "you"; text: string }
  | { id: number; kind: "reading"; text: string }
  | { id: number; kind: "reply"; message: string; link: ChatLink | null }
  | { id: number; kind: "failed"; message: string; text: string }
  | {
      id: number;
      kind: "card";
      card: ChatCard;
      phase: CardPhase;
      revision: number;
      checking: boolean;
      error: string | null;
    }
  | { id: number; kind: "receipt"; receipt: ChatReceipt; undo: UndoPhase };

let turns: Turn[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function snapshot(): Turn[] {
  return turns;
}

export function newTurnId(): number {
  return nextId++;
}

export function updateThread(change: (current: Turn[]) => Turn[]): void {
  turns = change(turns);
  for (const listener of listeners) listener();
}

export function updateTurn(
  id: number,
  change: (turn: Turn) => Turn | null,
): void {
  updateThread((current) =>
    current.flatMap((turn) => {
      if (turn.id !== id) return [turn];
      const next = change(turn);
      return next === null ? [] : [next];
    }),
  );
}

export function useChatThread(): Turn[] {
  return useSyncExternalStore(subscribe, snapshot);
}
