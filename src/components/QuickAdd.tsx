import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { Calendar, Plus, X } from "lucide-react";
import { parseNaturalDate } from "../lib/dateParser";
import { addDaysToKey, formatDueLabel } from "../lib/dateUtils";
import {
  INBOX_LIST_ID,
  MAX_TITLE_LENGTH,
  type TaskList,
  type ViewSelection,
} from "../types/task";

interface QuickAddProps {
  inputRef: RefObject<HTMLInputElement | null>;
  lists: TaskList[];
  selection: ViewSelection;
  todayKey: string;
  onAddTask: (payload: {
    title: string;
    dueDate: string | null;
    dueTime: string | null;
    listId: string;
  }) => void;
}

const CHAR_WARN_THRESHOLD = 400;

function extractInlineList(
  raw: string,
  lists: TaskList[]
): { listId: string; cleanText: string } | null {
  const hashRe = /(?:^|\s)#([a-z0-9][a-z0-9-_]*)\b/gi;
  let match: RegExpExecArray | null;
  while ((match = hashRe.exec(raw)) !== null) {
    const token = match[1]?.toLowerCase();
    if (!token) continue;
    const found = lists.find((list) => {
      const normalized = list.name.toLowerCase().replace(/\s+/g, "-");
      const compact = list.name.toLowerCase().replace(/\s+/g, "");
      return normalized === token || compact === token || list.id === token;
    });
    if (found) {
      const start = match.index;
      const end = match.index + match[0].length;
      const cleaned = `${raw.slice(0, start)} ${raw.slice(end)}`
        .replace(/\s{2,}/g, " ")
        .trim();
      if (cleaned.length > 0) {
        return { listId: found.id, cleanText: cleaned };
      }
    }
  }
  return null;
}

export function QuickAdd({
  inputRef,
  lists,
  selection,
  todayKey,
  onAddTask,
}: QuickAddProps) {
  const [value, setValue] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const [manualDueDate, setManualDueDate] = useState("");
  const [manualListId, setManualListId] = useState<string | null>(null);
  const [dismissedDateToken, setDismissedDateToken] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const containerRef = useRef<HTMLFormElement>(null);

  const defaultListId =
    selection.kind === "list" ? selection.listId : INBOX_LIST_ID;

  const defaultDueDate = useMemo(() => {
    if (selection.kind === "view" && selection.view === "today") return todayKey;
    if (selection.kind === "view" && selection.view === "upcoming") {
      return addDaysToKey(todayKey, 1);
    }
    return null;
  }, [selection, todayKey]);

  const inlineListMatch = useMemo(
    () => extractInlineList(value, lists),
    [value, lists]
  );

  const parsedDate = useMemo(() => {
    if (manualDueDate) return null;
    const candidate = inlineListMatch ? inlineListMatch.cleanText : value;
    const result = parseNaturalDate(candidate);
    if (!result) return null;
    if (dismissedDateToken && result.matchedText === dismissedDateToken) {
      return null;
    }
    return result;
  }, [value, manualDueDate, inlineListMatch, dismissedDateToken]);

  const effectiveListId =
    manualListId ?? inlineListMatch?.listId ?? defaultListId;

  const showMetaBar =
    isFocused || value.length > 0 || manualDueDate.length > 0 || manualListId !== null;

  const submitCurrent = useCallback(
    (showEmptyHint: boolean) => {
      const trimmed = value.trim();
      if (!trimmed) {
        if (showEmptyHint && value.length > 0) {
          setFeedback("Task title can’t be blank.");
        }
        return;
      }

      let finalTitle = inlineListMatch ? inlineListMatch.cleanText : trimmed;
      let finalDueDate: string | null = manualDueDate || defaultDueDate;
      let finalDueTime: string | null = null;

      if (!manualDueDate && parsedDate) {
        finalDueDate = parsedDate.dueDate;
        finalDueTime = parsedDate.dueTime;
        finalTitle = parsedDate.cleanTitle;
      }

      onAddTask({
        title: finalTitle.slice(0, MAX_TITLE_LENGTH),
        dueDate: finalDueDate,
        dueTime: finalDueTime,
        listId: effectiveListId,
      });

      setValue("");
      setManualDueDate("");
      setManualListId(null);
      setDismissedDateToken(null);
      setFeedback(null);
      inputRef.current?.focus();
    },
    [
      value,
      inlineListMatch,
      manualDueDate,
      defaultDueDate,
      parsedDate,
      effectiveListId,
      onAddTask,
      inputRef,
    ]
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitCurrent(true);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setValue("");
      setFeedback(null);
      setDismissedDateToken(null);
      inputRef.current?.blur();
    } else if (e.altKey && e.key.toLowerCase() === "d" && parsedDate) {
      e.preventDefault();
      setDismissedDateToken(parsedDate.matchedText);
    }
  };

  const handleBlur = () => {
    window.requestAnimationFrame(() => {
      if (
        containerRef.current &&
        !containerRef.current.contains(document.activeElement)
      ) {
        setIsFocused(false);
        setFeedback(null);
      }
    });
  };

  const placeholder =
    selection.kind === "view" && selection.view === "today"
      ? "Add a task for today…"
      : "Add a task…";

  return (
    <form
      ref={containerRef}
      className="quick-add"
      onSubmit={handleSubmit}
      onFocus={() => setIsFocused(true)}
      onBlur={handleBlur}
      noValidate
    >
      <div className="quick-add-box">
        <div className="quick-add-row">
          <Plus size={16} strokeWidth={1.6} className="quick-add-icon" aria-hidden="true" />
          <label htmlFor="quick-add-input" className="sr-only">
            Add a task
          </label>
          <input
            ref={inputRef}
            id="quick-add-input"
            type="text"
            className="quick-add-input"
            value={value}
            maxLength={MAX_TITLE_LENGTH}
            onChange={(e) => {
              setValue(e.target.value);
              if (feedback) setFeedback(null);
              if (dismissedDateToken && !e.target.value.includes(dismissedDateToken)) {
                setDismissedDateToken(null);
              }
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            autoComplete="off"
            aria-describedby={feedback ? "quick-add-error" : undefined}
          />
          <button
            type="submit"
            className="quick-add-submit"
            disabled={value.trim().length === 0}
          >
            Add task
          </button>
        </div>

        {showMetaBar ? (
          <div className="quick-add-meta">
            <div className="quick-add-controls">
              {parsedDate ? (
                <span className="parsed-date-chip">
                  <Calendar size={12} strokeWidth={1.6} aria-hidden="true" />
                  <span>
                    {formatDueLabel(parsedDate.dueDate, parsedDate.dueTime, todayKey)}
                  </span>
                  <button
                    type="button"
                    className="parsed-date-dismiss"
                    onClick={() => setDismissedDateToken(parsedDate.matchedText)}
                    aria-label={`Keep “${parsedDate.matchedText}” as plain text`}
                    title="Keep as plain text (Alt+D)"
                  >
                    <X size={11} strokeWidth={1.8} />
                  </button>
                </span>
              ) : (
                <label className="task-meta-item">
                  <span className="sr-only">Due date</span>
                  <input
                    type="date"
                    className="inline-date-input"
                    value={manualDueDate}
                    onChange={(e) => setManualDueDate(e.target.value)}
                    aria-label="Due date"
                  />
                </label>
              )}

              <label className="task-meta-item">
                <span className="sr-only">List</span>
                <select
                  className="inline-select"
                  value={effectiveListId}
                  onChange={(e) => setManualListId(e.target.value)}
                  aria-label="Task list"
                >
                  {lists.map((list) => (
                    <option key={list.id} value={list.id}>
                      {list.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {value.length >= CHAR_WARN_THRESHOLD ? (
              <span
                className={`char-count${
                  value.length >= MAX_TITLE_LENGTH ? " is-limit" : ""
                }`}
                aria-live="polite"
              >
                {value.length}/{MAX_TITLE_LENGTH}
              </span>
            ) : (
              <span>Try “fri 3pm” · Enter to add</span>
            )}
          </div>
        ) : null}
      </div>

      {feedback ? (
        <p id="quick-add-error" className="quick-add-feedback" role="alert">
          {feedback}
        </p>
      ) : null}
    </form>
  );
}
