import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  BUTTON_PRIMARY,
  BUTTON_SECONDARY,
  Dot,
  FIELD,
} from "../../components/Page";
import { Picker } from "../../components/Picker";
import { Spinner } from "../../components/Spinner";
import { Tooltip } from "../../components/Tooltip";
import type { Catalog } from "../../hooks/useCatalog";
import type { CardPhase } from "../../hooks/useChatThread";
import { useTauriEvent } from "../../hooks/useTauriEvent";
import * as api from "../../lib/api";
import {
  ACTION_BUSY,
  ACTION_TITLE,
  ACTION_VERB,
  type ChatCard,
  type ChatChoice,
  type ChatDraft,
  type ChatFact,
  type ChatSlot,
  clock,
  dayLabel,
  patched,
} from "../../lib/chat";
import {
  localDateString,
  parseLocalDate,
  parseLocalDateTime,
} from "../../lib/dates";
import { formatDuration } from "../../lib/format";
import type { Timer } from "../../lib/timers";

interface ActionCardProps {
  card: ChatCard;
  phase: CardPhase;
  checking: boolean;
  error: string | null;
  catalog: Catalog;
  fresh: boolean;
  onEdit: (card: ChatCard) => void;
  onApply: () => void;
  onDismiss: () => void;
  onAddTime: () => void;
}

const ICON_BUTTON =
  "grid size-6 place-items-center rounded-md text-fg-faint transition-colors hover:bg-surface-strong hover:text-fg disabled:cursor-not-allowed disabled:opacity-40 aria-pressed:bg-accent-soft aria-pressed:text-accent";

const TIME_FIELD = `${FIELD} tabular-nums invalid:text-fg-faint`;

function Row({
  label,
  fact,
  missing = false,
  onChoose,
  disabled,
  children,
}: {
  label: string;
  fact?: ChatFact | undefined;
  missing?: boolean;
  onChoose: (choice: ChatChoice) => void;
  disabled: boolean;
  children: ReactNode;
}) {
  const needs = fact?.needs === true || missing;
  const note = fact?.note ?? "";
  return (
    <>
      <dt
        className={`pt-1.5 font-medium ${needs ? "text-review" : "text-fg-soft"}`}
      >
        {label}
      </dt>
      <dd className="min-w-0">
        <div className="flex min-h-7 flex-wrap items-center gap-x-2 gap-y-1 text-fg-strong">
          {children}
        </div>
        {(note !== "" || needs) && (
          <p
            className={`mt-0.5 text-[11.5px] text-pretty ${needs ? "text-review" : "text-fg-faint"}`}
          >
            {needs && <span className="font-semibold">Needs you</span>}
            {needs && note !== "" && " · "}
            {note}
          </p>
        )}
        {fact && fact.options.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {fact.options.map((choice) => (
              <button
                key={choice.label}
                type="button"
                disabled={disabled}
                onClick={() => onChoose(choice)}
                className="rounded-full border border-review/40 bg-review/10 px-2.5 py-0.5 font-medium text-[11.5px] text-fg tabular-nums transition-colors hover:bg-review/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {choice.label}
              </button>
            ))}
          </div>
        )}
      </dd>
    </>
  );
}

function timeOf(ms: number | null | undefined): string {
  return ms === null || ms === undefined ? "" : clock(ms);
}

function ClockInput({
  type,
  label,
  value,
  disabled,
  onCommit,
}: {
  type: "date" | "time";
  label: string;
  value: string;
  disabled: boolean;
  onCommit: (value: string) => void;
}) {
  const ref = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    const input = ref.current;
    if (input && input.value !== value && document.activeElement !== input) {
      input.value = value;
    }
  }, [value]);
  return (
    <input
      ref={ref}
      type={type}
      aria-label={label}
      required
      defaultValue={value}
      disabled={disabled}
      onChange={(event) => {
        if (event.target.value !== "" && event.target.value !== value) {
          onCommit(event.target.value);
        }
      }}
      className={TIME_FIELD}
    />
  );
}

function NoteInput({
  value,
  disabled,
  onCommit,
}: {
  value: string;
  disabled: boolean;
  onCommit: (text: string) => void;
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const commit = (): void => {
    if (text.trim() !== value.trim()) onCommit(text);
  };
  return (
    <input
      aria-label="Note"
      value={text}
      disabled={disabled}
      placeholder="What did you work on?"
      onChange={(event) => setText(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        if (event.nativeEvent.isComposing || event.keyCode === 229) return;
        commit();
      }}
      className={FIELD}
    />
  );
}

function useTimerList(enabled: boolean): Timer[] {
  const [timers, setTimers] = useState<Timer[]>([]);
  useEffect(() => {
    if (!enabled) return;
    api
      .listTimers()
      .then(setTimers)
      .catch((cause: unknown) =>
        console.error("Failed to load stopwatches", api.describeError(cause)),
      );
  }, [enabled]);
  useTauriEvent<Timer[]>(api.TIMERS_CHANGED, (next) => {
    if (enabled) setTimers(next);
  });
  return timers;
}

function dryRunLine(card: ChatCard): { text: string; tone: string } | null {
  const run = card.dryRun;
  if (run === null) return null;
  if (run.refused !== null) return { text: run.refused, tone: "text-danger" };
  if (card.action === "entriesAdd") {
    if (run.taken.length === 0) {
      return { text: "Takes no time from other entries", tone: "text-fg-soft" };
    }
    const parts = run.taken.map(
      (taken) =>
        `${formatDuration(taken.ms)} from “${taken.description || "Untitled"}”`,
    );
    return { text: `Takes ${parts.join(", ")}`, tone: "text-fg-soft" };
  }
  const starting = card.action === "timersStart";
  const changing = run.timers.filter((timer) => timer.changes);
  if (changing.length === 0) {
    const label = run.timers[0]?.label ?? "That stopwatch";
    return {
      text: `${label} is already ${starting ? "running" : "paused"}, so nothing would change`,
      tone: "text-fg-soft",
    };
  }
  const names = changing.map((timer) => timer.label);
  const list =
    names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return {
    text: `${starting ? "Starts" : "Pauses"} ${list}${names.length > 1 ? ", which share a tag" : ""}`,
    tone: "text-fg-soft",
  };
}

export function ActionCard({
  card,
  phase,
  checking,
  error,
  catalog,
  fresh,
  onEdit,
  onApply,
  onDismiss,
  onAddTime,
}: ActionCardProps) {
  const [editing, setEditing] = useState(false);
  const rootRef = useRef<HTMLElement | null>(null);
  const applyRef = useRef<HTMLButtonElement | null>(null);
  const applying = phase === "applying";
  const locked = applying;
  const timers = useTimerList(card.action !== "entriesAdd");
  const draft = card.draft;
  const facts = card.facts;

  // biome-ignore lint/correctness/useExhaustiveDependencies: focus only when the card first appears.
  useEffect(() => {
    if (!fresh) return;
    if (card.ready) {
      applyRef.current?.focus();
      return;
    }
    const first = rootRef.current?.querySelector<HTMLElement>(
      "[data-needs] input, [data-needs] button",
    );
    first?.focus();
  }, []);

  const edit = (slot: ChatSlot, patch: ChatDraft): void =>
    onEdit(patched(card, slot, patch));

  const choose = (slot: ChatSlot) => (choice: ChatChoice) =>
    edit(slot, choice.patch);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key !== "Escape" || event.defaultPrevented || applying) return;
    event.preventDefault();
    onDismiss();
  };

  const line = dryRunLine(card);
  const canApply = card.ready && !checking && !applying;

  let rows: ReactNode;
  if (card.action === "entriesAdd") {
    const project = draft.projectId
      ? catalog.projectById.get(draft.projectId)
      : undefined;
    const category = draft.categoryId
      ? catalog.categoryById.get(draft.categoryId)
      : undefined;
    const start = draft.startedAt ?? null;
    const end = draft.endedAt ?? null;
    const length = draft.lengthMs ?? null;
    const day =
      draft.day ?? (start !== null ? localDateString(new Date(start)) : null);
    const whenMissing = start === null || end === null;
    const editWhen = editing || whenMissing || facts.when?.needs === true;
    const descriptionMissing = !draft.description;
    const categoryMissing = !draft.categoryId;

    const setDay = (value: string): void => {
      if (value === "") return;
      const shift = (ms: number | null): number | null =>
        ms === null
          ? null
          : (parseLocalDateTime(`${value}T${clock(ms)}`) ?? null);
      edit("when", {
        day: value,
        startedAt: shift(start),
        endedAt: shift(end),
      });
    };
    const setStart = (value: string): void => {
      const base = day ?? localDateString(new Date());
      const next = value === "" ? null : parseLocalDateTime(`${base}T${value}`);
      if (next === null) return;
      edit(
        "when",
        length !== null && end !== null
          ? { startedAt: next, endedAt: null, lengthMs: length }
          : { startedAt: next },
      );
    };
    const setEnd = (value: string): void => {
      const base = day ?? localDateString(new Date());
      const next = value === "" ? null : parseLocalDateTime(`${base}T${value}`);
      if (next === null) return;
      edit(
        "when",
        start === null ? { endedAt: next } : { endedAt: next, lengthMs: null },
      );
    };

    rows = (
      <>
        <Row
          label="Project"
          fact={facts.project}
          onChoose={choose("project")}
          disabled={locked}
        >
          {editing || facts.project?.needs ? (
            <div data-needs={facts.project?.needs ? "" : undefined}>
              <Picker
                ariaLabel="Project"
                value={draft.projectId ?? ""}
                disabled={locked}
                onChange={(id) =>
                  edit("project", {
                    projectId: id || null,
                    billable:
                      catalog.projectById.get(id)?.billableDefault ?? false,
                  })
                }
                options={[
                  { value: "", label: "No project" },
                  ...catalog.projects
                    .filter((candidate) => candidate.status === "active")
                    .map((candidate) => ({
                      value: candidate.id,
                      label: candidate.name,
                      color: candidate.color,
                    })),
                ]}
                variant="field"
              />
            </div>
          ) : project ? (
            <span className="flex min-w-0 items-center gap-1.5 font-medium">
              <Dot color={project.color} />
              <span className="truncate">{project.name}</span>
              {draft.billable && (
                <span className="rounded-full bg-surface-strong px-1.5 font-medium text-[10.5px] text-fg-soft">
                  Billable
                </span>
              )}
            </span>
          ) : (
            <span className="text-fg-faint">No project</span>
          )}
        </Row>
        <Row
          label="When"
          fact={facts.when}
          missing={whenMissing}
          onChoose={choose("when")}
          disabled={locked}
        >
          {editWhen ? (
            <div
              className="flex flex-wrap items-center gap-1.5"
              data-needs={whenMissing ? "" : undefined}
            >
              <div className="w-[8.5rem]">
                <ClockInput
                  type="date"
                  label="Day"
                  value={day ?? ""}
                  disabled={locked}
                  onCommit={setDay}
                />
              </div>
              <div className="w-[6.75rem]">
                <ClockInput
                  type="time"
                  label="Start"
                  value={timeOf(start)}
                  disabled={locked}
                  onCommit={setStart}
                />
              </div>
              <span className="text-fg-faint">–</span>
              <div className="w-[6.75rem]">
                <ClockInput
                  type="time"
                  label="End"
                  value={timeOf(end)}
                  disabled={locked}
                  onCommit={setEnd}
                />
              </div>
              {length !== null && (
                <span className="text-fg-soft tabular-nums">
                  {formatDuration(length)}
                </span>
              )}
            </div>
          ) : (
            <span className="font-medium tabular-nums">
              {start !== null && `${dayLabel(start)} · `}
              {timeOf(start)} – {timeOf(end)}
              {length !== null && (
                <span className="font-normal text-fg-soft">
                  {" "}
                  · {formatDuration(length)}
                </span>
              )}
            </span>
          )}
        </Row>
        <Row
          label="Category"
          fact={facts.category}
          missing={categoryMissing}
          onChoose={choose("category")}
          disabled={locked}
        >
          {editing || categoryMissing || facts.category?.needs ? (
            <div data-needs={categoryMissing ? "" : undefined}>
              <Picker
                ariaLabel="Category"
                value={draft.categoryId ?? ""}
                disabled={locked}
                placeholder="Choose…"
                onChange={(id) => edit("category", { categoryId: id || null })}
                options={[
                  { value: "", label: "Choose…", disabled: true },
                  ...catalog.categories
                    .filter((candidate) => !candidate.archived)
                    .map((candidate) => ({
                      value: candidate.id,
                      label: candidate.name,
                      color: candidate.color,
                    })),
                ]}
                variant="field"
              />
            </div>
          ) : (
            <span className="flex min-w-0 items-center gap-1.5 font-medium">
              {category && <Dot color={category.color} />}
              <span className="truncate">{category?.name}</span>
            </span>
          )}
        </Row>
        <Row
          label="Note"
          fact={facts.description}
          missing={descriptionMissing}
          onChoose={choose("description")}
          disabled={locked}
        >
          {editing || descriptionMissing || facts.description?.needs ? (
            <div
              className="w-full"
              data-needs={descriptionMissing ? "" : undefined}
            >
              <NoteInput
                value={draft.description ?? ""}
                disabled={locked}
                onCommit={(text) =>
                  edit("description", { description: text.trim() || null })
                }
              />
            </div>
          ) : (
            <span className="min-w-0 font-medium [overflow-wrap:anywhere]">
              {draft.description}
            </span>
          )}
        </Row>
        {editing && (
          <>
            <dt className="pt-1.5 font-medium text-fg-soft">Billable</dt>
            <dd className="flex min-h-7 items-center">
              <input
                type="checkbox"
                aria-label="Billable"
                checked={draft.billable === true}
                disabled={locked}
                onChange={(event) =>
                  onEdit({
                    ...card,
                    draft: { ...draft, billable: event.target.checked },
                  })
                }
                className="accent-(--accent)"
              />
            </dd>
          </>
        )}
      </>
    );
  } else {
    const timer = timers.find((candidate) => candidate.id === draft.timerId);
    const missing = !draft.timerId;
    const fromCard = card.dryRun?.timers.find(
      (candidate) => candidate.id === draft.timerId,
    );
    const label = timer?.label ?? fromCard?.label;
    const running = timer ? timer.startedAt !== null : fromCard?.running;
    rows = (
      <Row
        label="Stopwatch"
        fact={facts.timer}
        missing={missing}
        onChoose={choose("timer")}
        disabled={locked}
      >
        {editing || missing || facts.timer?.needs ? (
          <div data-needs={missing ? "" : undefined}>
            <Picker
              ariaLabel="Stopwatch"
              value={draft.timerId ?? ""}
              disabled={locked}
              placeholder="Choose…"
              onChange={(id) => edit("timer", { timerId: id || null })}
              options={[
                { value: "", label: "Choose…", disabled: true },
                ...timers.map((candidate) => ({
                  value: candidate.id,
                  label: candidate.label,
                })),
              ]}
              variant="field"
            />
          </div>
        ) : (
          <span className="flex items-center gap-1.5 font-medium">
            {label}
            {running !== undefined && (
              <span className="font-normal text-fg-soft">
                · {running ? "running" : "paused"}
              </span>
            )}
          </span>
        )}
      </Row>
    );
  }

  return (
    <article
      ref={rootRef}
      aria-label={ACTION_TITLE[card.action]}
      aria-busy={checking || applying}
      onKeyDown={onKeyDown}
      className="w-full overflow-hidden rounded-xl border border-line bg-panel text-[12.5px] shadow-black/5 shadow-sm sharper:rounded-md"
    >
      <header className="flex items-center gap-2 border-line border-b py-2 pr-2 pl-3.5">
        <h2 className="font-semibold text-[12.5px] text-fg-strong">
          {ACTION_TITLE[card.action]}
        </h2>
        {checking && (
          <span className="flex items-center gap-1.5 text-[11px] text-fg-faint">
            <Spinner size="sm" tone="muted" />
            Checking…
          </span>
        )}
        <div className="ml-auto flex items-center gap-0.5">
          <Tooltip content={editing ? "Done editing" : "Edit every field"}>
            <button
              type="button"
              aria-label={editing ? "Done editing" : "Edit every field"}
              aria-pressed={editing}
              disabled={locked}
              onClick={() => setEditing((value) => !value)}
              className={ICON_BUTTON}
            >
              <svg
                viewBox="0 0 24 24"
                className="size-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" />
              </svg>
            </button>
          </Tooltip>
          <Tooltip content="Dismiss (Esc)">
            <button
              type="button"
              aria-label="Dismiss"
              disabled={locked}
              onClick={onDismiss}
              className={ICON_BUTTON}
            >
              <svg
                viewBox="0 0 24 24"
                className="size-3"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.4}
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M7 7l10 10M17 7L7 17" />
              </svg>
            </button>
          </Tooltip>
        </div>
      </header>
      <dl className="grid grid-cols-[5rem_minmax(0,1fr)] gap-x-3 gap-y-2.5 px-3.5 py-3">
        {rows}
      </dl>
      <div className="flex flex-col gap-1 border-line border-t bg-surface/50 px-3.5 py-2.5 text-[11.5px]">
        {line && <p className={`${line.tone} text-pretty`}>{line.text}</p>}
        {card.action === "entriesAdd" && (
          <p className="text-fg-soft">Saved as pending, in your review queue</p>
        )}
        {card.command && (
          <p className="font-mono text-[10.5px] text-fg-faint [overflow-wrap:anywhere]">
            {card.command}
          </p>
        )}
      </div>
      <footer className="flex flex-wrap items-center justify-end gap-2 px-3.5 py-2.5">
        {error && (
          <p role="alert" className="mr-auto min-w-0 text-[11.5px] text-danger">
            {error}
          </p>
        )}
        {card.action === "entriesAdd" && (
          <button
            type="button"
            disabled={locked}
            onClick={onAddTime}
            className={BUTTON_SECONDARY}
          >
            Edit in Add time
          </button>
        )}
        <button
          ref={applyRef}
          type="button"
          disabled={!canApply}
          onClick={onApply}
          className={`${BUTTON_PRIMARY} flex items-center gap-1.5`}
        >
          {applying && <Spinner size="sm" tone="onAccent" />}
          {applying ? ACTION_BUSY[card.action] : ACTION_VERB[card.action]}
          {!applying && (
            <span aria-hidden="true" className="opacity-70">
              ↵
            </span>
          )}
        </button>
      </footer>
    </article>
  );
}

export function initialDay(card: ChatCard): Date {
  const start = card.draft.startedAt;
  if (start !== null && start !== undefined) return new Date(start);
  return parseLocalDate(card.draft.day ?? undefined);
}
