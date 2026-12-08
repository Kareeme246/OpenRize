import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { AddTimeSheet } from "../components/AddTimeSheet";
import { BUTTON_SECONDARY, InlineError, PageHeader } from "../components/Page";
import { Spinner } from "../components/Spinner";
import { Tooltip } from "../components/Tooltip";
import { llmUnavailableReason, useAiStatus } from "../hooks/useAiStatus";
import { useCatalog } from "../hooks/useCatalog";
import {
  newTurnId,
  type Turn,
  updateThread,
  updateTurn,
  useChatThread,
} from "../hooks/useChatThread";
import * as api from "../lib/api";
import { describeError } from "../lib/api";
import type { ChatCard, ChatLink, ChatReceipt } from "../lib/chat";
import { localDateString } from "../lib/dates";
import type { Route } from "../lib/types";
import { ActionCard, initialDay } from "./ai/ActionCard";

const LINKS: Record<ChatLink, { label: string; route: Route }> = {
  entries: { label: "Open Time Entries", route: { name: "entries" } },
  timesheets: { label: "Open Timesheets", route: { name: "timesheets" } },
};

const MAX_CHARS = 500;

interface AddTimeSeed {
  turnId: number;
  card: ChatCard;
}

function Bubble({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[85%] rounded-2xl rounded-br-md bg-accent-soft px-3.5 py-2 text-[13px] text-fg-strong whitespace-pre-wrap [overflow-wrap:anywhere] sharper:rounded-md">
        {text}
      </p>
    </div>
  );
}

function AssistantLine({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 text-[13px] text-fg">
      <span
        aria-hidden="true"
        className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-accent-soft text-accent"
      >
        <SparkIcon className="size-3" />
      </span>
      <div className="min-w-0 flex-1 pt-px">{children}</div>
    </div>
  );
}

export function SparkIcon({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 2.5l2.3 6.6 6.7 2.4-6.7 2.4L12 20.5l-2.3-6.6L3 11.5l6.7-2.4z"
      />
    </svg>
  );
}

function Receipt({
  receipt,
  turn,
  onUndo,
  onShow,
}: {
  receipt: ChatReceipt;
  turn: Extract<Turn, { kind: "receipt" }>;
  onUndo: () => void;
  onShow: () => void;
}) {
  const undo = turn.undo;
  return (
    <AssistantLine>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span
          className={`font-medium ${undo.state === "undone" ? "text-fg-soft line-through" : "text-fg-strong"}`}
        >
          <span className="text-success" aria-hidden="true">
            ✓{" "}
          </span>
          {receipt.message}
        </span>
        {receipt.undo && undo.state === "idle" && (
          <span aria-hidden="true" className="text-fg-faint">
            ·
          </span>
        )}
        {receipt.undo && undo.state === "idle" && (
          <button
            type="button"
            onClick={onUndo}
            className="font-medium text-accent hover:underline"
          >
            Undo
          </button>
        )}
        {undo.state === "undoing" && (
          <span className="flex items-center gap-1.5 text-fg-soft">
            <Spinner size="sm" tone="muted" />
            Undoing…
          </span>
        )}
        {receipt.entry && undo.state !== "undone" && (
          <span aria-hidden="true" className="text-fg-faint">
            ·
          </span>
        )}
        {receipt.entry && undo.state !== "undone" && (
          <button
            type="button"
            onClick={onShow}
            className="font-medium text-accent hover:underline"
          >
            Show entry
          </button>
        )}
      </p>
      {undo.state === "undone" && (
        <p className="mt-0.5 text-[12px] text-fg-soft">{undo.message}</p>
      )}
      {undo.state === "failed" && (
        <p role="alert" className="mt-0.5 text-[12px] text-danger">
          {undo.message}
        </p>
      )}
    </AssistantLine>
  );
}

export function Ai({ navigate }: { navigate: (route: Route) => void }) {
  const turns = useChatThread();
  const status = useAiStatus();
  const catalog = useCatalog();
  const [text, setText] = useState("");
  const [seed, setSeed] = useState<AddTimeSeed | null>(null);
  const [plainAddTime, setPlainAddTime] = useState(false);
  const [freshId, setFreshId] = useState<number | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const reading = turns.some((turn) => turn.kind === "reading");
  const unavailable =
    status?.llm === "unavailable" ? llmUnavailableReason(status) : null;
  const loadingModel = status?.llm === "loading";
  const empty = turns.length === 0;

  const last = turns[turns.length - 1];
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll when the newest turn is added or changes.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [last]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const read = (id: number, message: string): void => {
    api
      .aiChatSend(message)
      .then((plan) => {
        if (plan.kind === "card") setFreshId(id);
        updateTurn(id, () =>
          plan.kind === "card"
            ? {
                id,
                kind: "card",
                card: plan.card,
                phase: "open",
                revision: 0,
                checking: false,
                error: null,
              }
            : { id, kind: "reply", message: plan.message, link: plan.link },
        );
      })
      .catch((cause: unknown) =>
        updateTurn(id, () => ({
          id,
          kind: "failed",
          message: describeError(cause),
          text: message,
        })),
      );
  };

  const send = (event?: FormEvent): void => {
    event?.preventDefault();
    const message = text.trim();
    if (message === "" || reading || unavailable !== null) return;
    const id = newTurnId();
    updateThread((current) => [
      ...current,
      { id: newTurnId(), kind: "you", text: message },
      { id, kind: "reading", text: message },
    ]);
    setText("");
    read(id, message);
  };

  const retry = (id: number, message: string): void => {
    if (reading) return;
    updateTurn(id, () => ({ id, kind: "reading", text: message }));
    read(id, message);
  };

  const editCard = (id: number, next: ChatCard): void => {
    let revision = 0;
    updateTurn(id, (turn) => {
      if (turn.kind !== "card") return turn;
      revision = turn.revision + 1;
      return {
        ...turn,
        card: { ...next, ready: false },
        revision,
        checking: true,
        error: null,
      };
    });
    api
      .aiChatCheck(next)
      .then((checked) =>
        updateTurn(id, (turn) =>
          turn.kind === "card" && turn.revision === revision
            ? { ...turn, card: checked, checking: false }
            : turn,
        ),
      )
      .catch((cause: unknown) =>
        updateTurn(id, (turn) =>
          turn.kind === "card" && turn.revision === revision
            ? { ...turn, checking: false, error: describeError(cause) }
            : turn,
        ),
      );
  };

  const applyCard = (id: number, card: ChatCard): void => {
    updateTurn(id, (turn) =>
      turn.kind === "card" ? { ...turn, phase: "applying", error: null } : turn,
    );
    api
      .aiChatApply(card)
      .then((receipt) => {
        updateTurn(id, () => ({
          id,
          kind: "receipt",
          receipt,
          undo: { state: "idle" },
        }));
        inputRef.current?.focus();
      })
      .catch((cause: unknown) =>
        updateTurn(id, (turn) =>
          turn.kind === "card"
            ? { ...turn, phase: "open", error: describeError(cause) }
            : turn,
        ),
      );
  };

  const setCardPhase = (id: number, phase: "dismissed" | "handedOff"): void => {
    updateTurn(id, (turn) =>
      turn.kind === "card" ? { ...turn, phase } : turn,
    );
    inputRef.current?.focus();
  };

  const undo = (id: number, receipt: ChatReceipt): void => {
    if (receipt.undo === null) return;
    updateTurn(id, (turn) =>
      turn.kind === "receipt" ? { ...turn, undo: { state: "undoing" } } : turn,
    );
    api
      .aiChatUndo(receipt.undo)
      .then((message) =>
        updateTurn(id, (turn) =>
          turn.kind === "receipt"
            ? { ...turn, undo: { state: "undone", message } }
            : turn,
        ),
      )
      .catch((cause: unknown) =>
        updateTurn(id, (turn) =>
          turn.kind === "receipt"
            ? {
                ...turn,
                undo: { state: "failed", message: describeError(cause) },
              }
            : turn,
        ),
      );
  };

  const renderTurn = (turn: Turn) => {
    switch (turn.kind) {
      case "you":
        return <Bubble text={turn.text} />;
      case "reading":
        return (
          <AssistantLine>
            <p role="status" className="flex items-center gap-2 text-fg-soft">
              <Spinner size="sm" tone="muted" />
              Reading your message…
            </p>
          </AssistantLine>
        );
      case "reply":
        return (
          <AssistantLine>
            <p className="text-pretty">{turn.message}</p>
            {turn.link && (
              <button
                type="button"
                onClick={() => turn.link && navigate(LINKS[turn.link].route)}
                className="mt-1 font-medium text-[12.5px] text-accent hover:underline"
              >
                {LINKS[turn.link].label} →
              </button>
            )}
          </AssistantLine>
        );
      case "failed":
        return (
          <AssistantLine>
            <InlineError
              message={turn.message}
              onRetry={reading ? undefined : () => retry(turn.id, turn.text)}
            />
          </AssistantLine>
        );
      case "card":
        if (turn.phase === "dismissed" || turn.phase === "handedOff") {
          return (
            <AssistantLine>
              <p className="text-fg-soft">
                {turn.phase === "dismissed"
                  ? "Dismissed. Nothing was changed."
                  : "Handed to Add time."}
              </p>
            </AssistantLine>
          );
        }
        return (
          <div className="pl-7.5">
            <ActionCard
              card={turn.card}
              phase={turn.phase}
              checking={turn.checking}
              error={turn.error}
              catalog={catalog}
              fresh={turn.id === freshId}
              onEdit={(next) => editCard(turn.id, next)}
              onApply={() => applyCard(turn.id, turn.card)}
              onDismiss={() => setCardPhase(turn.id, "dismissed")}
              onAddTime={() => setSeed({ turnId: turn.id, card: turn.card })}
            />
          </div>
        );
      case "receipt":
        return (
          <Receipt
            receipt={turn.receipt}
            turn={turn}
            onUndo={() => undo(turn.id, turn.receipt)}
            onShow={() => {
              const entry = turn.receipt.entry;
              if (!entry) return;
              navigate({
                name: "calendar",
                scale: "day",
                date: localDateString(new Date(entry.startedAt)),
                entryId: entry.id,
              });
            }}
          />
        );
    }
  };

  const composer = (
    <div className="flex flex-col gap-2">
      {(unavailable !== null || loadingModel) && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[12px]"
        >
          <span className="size-1.5 shrink-0 rounded-full bg-review" />
          <span className="min-w-0 flex-1 text-fg-muted">
            <span className="font-semibold text-fg">
              {unavailable ?? "The local model is loading"}.
            </span>{" "}
            {unavailable !== null
              ? "The AI page reads your message with a language model on this device, and there is no cloud fallback."
              : "Your first message may take a little longer."}
          </span>
          {unavailable !== null && (
            <button
              type="button"
              onClick={() => setPlainAddTime(true)}
              className={BUTTON_SECONDARY}
            >
              Add time
            </button>
          )}
        </div>
      )}
      <form
        ref={formRef}
        onSubmit={send}
        className="flex items-end gap-2 rounded-2xl border border-line-strong bg-panel py-2 pr-2 pl-3.5 shadow-black/5 shadow-sm transition-colors focus-within:border-accent sharper:rounded-md"
      >
        <label htmlFor="ai-composer" className="sr-only">
          Message
        </label>
        <textarea
          id="ai-composer"
          ref={inputRef}
          rows={1}
          value={text}
          maxLength={MAX_CHARS}
          disabled={unavailable !== null}
          placeholder="Log 40 minutes on a project yesterday afternoon, or start a stopwatch"
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey) return;
            event.preventDefault();
            if (event.nativeEvent.isComposing || event.keyCode === 229) return;
            formRef.current?.requestSubmit();
          }}
          className="max-h-[8lh] min-h-[1lh] w-full flex-1 resize-none self-center bg-transparent py-1 text-[13.5px] text-fg leading-normal outline-hidden [field-sizing:content] placeholder:text-fg-faint disabled:cursor-not-allowed"
        />
        <Tooltip content={reading ? "Reading your message…" : "Send (↵)"}>
          <button
            type="submit"
            aria-label="Send"
            disabled={text.trim() === "" || reading || unavailable !== null}
            className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-accent-fg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-35 sharper:rounded-md"
          >
            {reading ? (
              <Spinner size="sm" tone="onAccent" />
            ) : (
              <svg
                viewBox="0 0 24 24"
                className="size-4"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 19V5M6 11l6-6 6 6" />
              </svg>
            )}
          </button>
        </Tooltip>
      </form>
      <p className="text-center text-[11px] text-fg-faint">
        Runs on this Mac. One action per message. You confirm every change.
      </p>
    </div>
  );

  const seedCard = seed?.card;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader title="AI" />
      {empty ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-5 pb-[12vh]">
          <div className="flex w-full max-w-[42rem] flex-col gap-5">
            <div className="flex flex-col items-center gap-2 text-center">
              <span className="grid size-9 place-items-center rounded-full bg-accent-soft text-accent">
                <SparkIcon className="size-4.5" />
              </span>
              <h2 className="font-semibold text-[20px] text-fg-strong text-balance">
                What did you work on?
              </h2>
              <p className="max-w-md text-[12.5px] text-fg-soft text-pretty">
                Log a session, or start or pause one of your stopwatches. Every
                time comes from the words you type, and you confirm it first.
              </p>
            </div>
            {composer}
          </div>
        </div>
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto px-5">
            <ol
              aria-label="Conversation"
              className="mx-auto flex w-full max-w-[42rem] flex-col gap-4 py-6"
            >
              {turns.map((turn) => (
                <li key={turn.id}>{renderTurn(turn)}</li>
              ))}
            </ol>
            <div ref={endRef} />
          </div>
          <div className="shrink-0 px-5 pt-2 pb-4">
            <div className="mx-auto w-full max-w-[42rem]">{composer}</div>
          </div>
        </>
      )}
      {seed && seedCard && (
        <AddTimeSheet
          date={initialDay(seedCard)}
          initialStartMs={seedCard.draft.startedAt ?? undefined}
          initialEndMs={seedCard.draft.endedAt ?? undefined}
          initialDescription={seedCard.draft.description ?? ""}
          initialProjectId={seedCard.draft.projectId ?? undefined}
          initialCategoryId={seedCard.draft.categoryId ?? undefined}
          initialBillable={seedCard.draft.billable ?? undefined}
          categories={catalog.categories}
          projects={catalog.projects}
          onClose={() => setSeed(null)}
          onCreated={() => setCardPhase(seed.turnId, "handedOff")}
        />
      )}
      {plainAddTime && (
        <AddTimeSheet
          date={new Date()}
          categories={catalog.categories}
          projects={catalog.projects}
          onClose={() => setPlainAddTime(false)}
          onCreated={() => undefined}
        />
      )}
    </div>
  );
}
