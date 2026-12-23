import {
  memo,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
  type Ref,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  FileText,
  GripVertical,
  ListChecks,
  Trash2,
  X,
} from "lucide-react";
import { formatDueLabel, isDueToday, isOverdue } from "../lib/dateUtils";
import {
  INBOX_LIST_ID,
  MAX_TITLE_LENGTH,
  type Task,
  type TaskList,
} from "../types/task";
import { InkCheckbox } from "./InkCheckbox";

export interface TaskRowProps {
  rowRef?: Ref<HTMLLIElement>;
  task: Task;
  listName: string | null;
  listColor: string | null;
  lists: TaskList[];
  todayKey: string;
  showListBadge: boolean;
  isSelected: boolean;
  isEditing: boolean;
  isExpanded: boolean;
  isSettling: boolean;
  isDragging: boolean;
  dropIndicator: "before" | "after" | null;
  canReorder: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onSelect: (id: string) => void;
  onToggle: (task: Task) => void;
  onStartEdit: (id: string) => void;
  onEndEdit: () => void;
  onUpdate: (
    id: string,
    patch: Partial<Pick<Task, "title" | "notes" | "dueDate" | "dueTime" | "listId">>
  ) => void;
  onDelete: (task: Task) => void;
  onToggleExpand: (id: string) => void;
  onAddSubtask: (taskId: string, title: string) => void;
  onToggleSubtask: (taskId: string, subtaskId: string) => void;
  onDeleteSubtask: (taskId: string, subtaskId: string) => void;
  onMoveBy: (id: string, delta: -1 | 1) => void;
  onDragHandlePointerDown: (e: PointerEvent<HTMLButtonElement>, id: string) => void;
}

export const TaskRow = memo(function TaskRow({
  rowRef,
  task,
  listName,
  listColor,
  lists,
  todayKey,
  showListBadge,
  isSelected,
  isEditing,
  isExpanded,
  isSettling,
  isDragging,
  dropIndicator,
  canReorder,
  canMoveUp,
  canMoveDown,
  onSelect,
  onToggle,
  onStartEdit,
  onEndEdit,
  onUpdate,
  onDelete,
  onToggleExpand,
  onAddSubtask,
  onToggleSubtask,
  onDeleteSubtask,
  onMoveBy,
  onDragHandlePointerDown,
}: TaskRowProps) {
  const [draftTitle, setDraftTitle] = useState(task.title);
  const [draftNotes, setDraftNotes] = useState(task.notes);
  const [newSubtask, setNewSubtask] = useState("");
  const editInputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setDraftTitle(task.title);
  }, [task.title]);

  useEffect(() => {
    setDraftNotes(task.notes);
  }, [task.notes]);

  useEffect(() => {
    if (isEditing && editInputRef.current) {
      const el = editInputRef.current;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    }
  }, [isEditing]);

  const commitTitle = () => {
    const trimmed = draftTitle.trim().slice(0, MAX_TITLE_LENGTH);
    if (trimmed && trimmed !== task.title) {
      onUpdate(task.id, { title: trimmed });
    } else {
      setDraftTitle(task.title);
    }
    onEndEdit();
  };

  const handleEditKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      commitTitle();
    } else if (e.key === "Escape") {
      e.preventDefault();
      setDraftTitle(task.title);
      onEndEdit();
    }
  };

  const handleSubtaskSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = newSubtask.trim();
    if (!clean) return;
    onAddSubtask(task.id, clean);
    setNewSubtask("");
  };

  const overdue = !task.completed && isOverdue(task.dueDate, todayKey);
  const dueToday = !task.completed && isDueToday(task.dueDate, todayKey);
  const dueLabel = formatDueLabel(task.dueDate, task.dueTime, todayKey);

  const completedSubtasks = task.subtasks.filter((s) => s.completed).length;
  const hasNotes = task.notes.trim().length > 0;
  const hasSubtasks = task.subtasks.length > 0;
  const displayListChip = showListBadge && listName && task.listId !== INBOX_LIST_ID;
  const hasMetaRow = hasNotes || hasSubtasks || displayListChip;

  const rowClasses = [
    "task-row",
    isSelected ? "is-selected" : "",
    isSettling ? "is-settling" : "",
    isDragging ? "is-dragging" : "",
    dropIndicator === "before" ? "drop-before" : "",
    dropIndicator === "after" ? "drop-after" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <li
      ref={rowRef}
      tabIndex={-1}
      className={rowClasses}
      data-task-id={task.id}
      onClick={() => onSelect(task.id)}
    >
      <div className="task-row-main">
        {canReorder ? (
          <button
            type="button"
            className="drag-handle"
            aria-label={`Reorder “${task.title}”. Drag or press Alt+Up / Alt+Down`}
            title="Drag to reorder (or Alt+↑ / Alt+↓)"
            onPointerDown={(e) => onDragHandlePointerDown(e, task.id)}
            onKeyDown={(e) => {
              if (e.key === "ArrowUp") {
                e.preventDefault();
                onMoveBy(task.id, -1);
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                onMoveBy(task.id, 1);
              }
            }}
          >
            <GripVertical size={14} strokeWidth={1.6} aria-hidden="true" />
          </button>
        ) : null}

        <InkCheckbox
          checked={task.completed}
          label={
            task.completed
              ? `Mark “${task.title}” incomplete`
              : `Complete “${task.title}”`
          }
          onChange={() => onToggle(task)}
        />

        <div className="task-body">
          {isEditing ? (
            <textarea
              ref={editInputRef}
              rows={1}
              className="inline-edit-input"
              value={draftTitle}
              maxLength={MAX_TITLE_LENGTH}
              aria-label="Edit task title"
              onChange={(e) => {
                setDraftTitle(e.target.value);
                e.target.style.height = "auto";
                e.target.style.height = `${e.target.scrollHeight}px`;
              }}
              onKeyDown={handleEditKeyDown}
              onBlur={commitTitle}
            />
          ) : (
            <button
              type="button"
              className={`task-title-btn${task.completed ? " is-completed" : ""}`}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(task.id);
                onStartEdit(task.id);
              }}
              title="Click to rename (or press E)"
            >
              {task.title}
            </button>
          )}

          {hasMetaRow ? (
            <div className="task-meta-line">
              {displayListChip ? (
                <span className="task-meta-item">
                  <span
                    className="list-dot"
                    style={{ backgroundColor: listColor ?? "var(--text-muted)" }}
                    aria-hidden="true"
                  />
                  <span>{listName}</span>
                </span>
              ) : null}
              {hasSubtasks ? (
                <span className="task-meta-item mono">
                  <ListChecks size={12} strokeWidth={1.6} aria-hidden="true" />
                  <span>
                    {completedSubtasks}/{task.subtasks.length}
                  </span>
                </span>
              ) : null}
              {hasNotes ? (
                <span className="task-meta-item" title="Has notes">
                  <FileText size={12} strokeWidth={1.6} aria-hidden="true" />
                  <span>Note</span>
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="task-row-right">
          {dueLabel ? (
            <span
              className={`task-due${overdue ? " is-overdue" : dueToday ? " is-today" : ""}`}
            >
              {dueLabel}
            </span>
          ) : null}

          <div className="task-row-right-actions">
            {canReorder ? (
              <button
                type="button"
                className="drag-handle mobile-drag-handle"
                aria-label={`Reorder “${task.title}”`}
                title="Drag to reorder"
                onPointerDown={(e) => onDragHandlePointerDown(e, task.id)}
              >
                <GripVertical size={15} strokeWidth={1.6} aria-hidden="true" />
              </button>
            ) : null}

            <button
              type="button"
              className={`row-action-btn${isExpanded ? " is-expanded" : ""}`}
              aria-expanded={isExpanded}
              aria-label={isExpanded ? "Hide task details" : "Show task details"}
              title={isExpanded ? "Hide details" : "Details, notes, subtasks"}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(task.id);
                onToggleExpand(task.id);
              }}
            >
              {isExpanded ? (
                <ChevronUp size={15} strokeWidth={1.6} aria-hidden="true" />
              ) : (
                <ChevronDown size={15} strokeWidth={1.6} aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              className="row-action-btn is-danger"
              aria-label={`Delete “${task.title}”`}
              title="Delete task (Del)"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(task);
              }}
            >
              <Trash2 size={14} strokeWidth={1.6} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {isExpanded ? (
        <div
          className="task-details"
          onClick={(e) => e.stopPropagation()}
        >
          <textarea
            className="task-notes-input"
            value={draftNotes}
            placeholder="Add notes…"
            aria-label="Task notes"
            rows={2}
            onChange={(e) => setDraftNotes(e.target.value)}
            onBlur={() => {
              if (draftNotes !== task.notes) {
                onUpdate(task.id, { notes: draftNotes });
              }
            }}
          />

          <div className="subtask-list">
            {task.subtasks.map((sub) => (
              <div key={sub.id} className="subtask-item">
                <input
                  type="checkbox"
                  className="subtask-checkbox"
                  checked={sub.completed}
                  onChange={() => onToggleSubtask(task.id, sub.id)}
                  aria-label={sub.title}
                />
                <span
                  className={`subtask-title${sub.completed ? " is-completed" : ""}`}
                >
                  {sub.title}
                </span>
                <button
                  type="button"
                  className="subtask-remove-btn"
                  onClick={() => onDeleteSubtask(task.id, sub.id)}
                  aria-label={`Remove subtask “${sub.title}”`}
                >
                  <X size={13} strokeWidth={1.6} />
                </button>
              </div>
            ))}

            <form className="subtask-add-form" onSubmit={handleSubtaskSubmit}>
              <input
                type="text"
                className="subtask-add-input"
                value={newSubtask}
                maxLength={MAX_TITLE_LENGTH}
                onChange={(e) => setNewSubtask(e.target.value)}
                placeholder="Add a subtask…"
                aria-label="Add a subtask"
              />
              <button
                type="submit"
                className="quiet-btn"
                disabled={newSubtask.trim().length === 0}
              >
                Add
              </button>
            </form>
          </div>

          <div className="task-detail-controls">
            <div className="task-detail-fields">
              <label className="task-meta-item">
                <span className="sr-only">Due date</span>
                <input
                  type="date"
                  className="inline-date-input"
                  value={task.dueDate ?? ""}
                  onChange={(e) =>
                    onUpdate(task.id, {
                      dueDate: e.target.value || null,
                      dueTime: e.target.value ? task.dueTime : null,
                    })
                  }
                  aria-label="Due date"
                />
              </label>

              {task.dueDate ? (
                <label className="task-meta-item">
                  <span className="sr-only">Due time</span>
                  <input
                    type="time"
                    className="inline-date-input"
                    value={task.dueTime ?? ""}
                    onChange={(e) =>
                      onUpdate(task.id, { dueTime: e.target.value || null })
                    }
                    aria-label="Due time"
                  />
                </label>
              ) : null}

              <label className="task-meta-item">
                <span className="sr-only">List</span>
                <select
                  className="inline-select"
                  value={task.listId}
                  onChange={(e) => onUpdate(task.id, { listId: e.target.value })}
                  aria-label="Move to list"
                >
                  {lists.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {canReorder ? (
              <div className="task-detail-reorder">
                <button
                  type="button"
                  className="quiet-btn"
                  disabled={!canMoveUp}
                  onClick={() => onMoveBy(task.id, -1)}
                  aria-label="Move task up"
                  title="Move up (Alt+↑)"
                >
                  <ArrowUp size={13} strokeWidth={1.6} aria-hidden="true" />
                  <span>Up</span>
                </button>
                <button
                  type="button"
                  className="quiet-btn"
                  disabled={!canMoveDown}
                  onClick={() => onMoveBy(task.id, 1)}
                  aria-label="Move task down"
                  title="Move down (Alt+↓)"
                >
                  <ArrowDown size={13} strokeWidth={1.6} aria-hidden="true" />
                  <span>Down</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </li>
  );
});
