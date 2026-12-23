import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { TaskGroup } from "../state/taskReducer";
import type { Task, TaskList } from "../types/task";
import { TaskRow } from "./TaskRow";

const VIRTUALIZE_THRESHOLD = 80;
const ESTIMATED_ROW_HEIGHT = 50;
const OVERSCAN = 10;

interface DragState {
  draggedId: string;
  targetId: string | null;
  position: "before" | "after";
}

interface TaskListProps {
  groups: TaskGroup[];
  completedTasks: Task[];
  flatActiveIds: string[];
  lists: TaskList[];
  todayKey: string;
  showListBadge: boolean;
  allowManualReorder: boolean;
  selectedId: string | null;
  editingId: string | null;
  expandedIds: Set<string>;
  settlingIds: Set<string>;
  emptyCopy: { text: string; shortcut?: string; suffix?: string };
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
  onReorder: (
    draggedId: string,
    targetId: string,
    position: "before" | "after",
    visibleOrderIds: string[]
  ) => void;
  onMoveBy: (id: string, delta: -1 | 1, visibleOrderIds: string[]) => void;
}

interface VirtualizedGroupProps {
  tasks: Task[];
  selectedId: string | null;
  renderRow: (
    task: Task,
    index: number,
    rowRef: (node: HTMLLIElement | null) => void
  ) => React.ReactNode;
}

function VirtualizedGroup({
  tasks,
  selectedId,
  renderRow,
}: VirtualizedGroupProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(560);
  const heightsRef = useRef<Map<string, number>>(new Map());
  const [measureTick, setMeasureTick] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateHeight = () => {
      setViewportHeight(el.clientHeight || 560);
    };
    updateHeight();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(updateHeight);
      observer.observe(el);
      return () => observer.disconnect();
    }
    return undefined;
  }, []);

  const offsets = useMemo(() => {
    void measureTick;
    const list: number[] = new Array(tasks.length + 1);
    list[0] = 0;
    for (let i = 0; i < tasks.length; i++) {
      const t = tasks[i];
      const h = (t ? heightsRef.current.get(t.id) : undefined) ?? ESTIMATED_ROW_HEIGHT;
      list[i + 1] = (list[i] ?? 0) + h;
    }
    return list;
  }, [tasks, measureTick]);

  const totalHeight = offsets[tasks.length] ?? 0;

  // Binary search first visible row
  const startIndex = useMemo(() => {
    let low = 0;
    let high = tasks.length - 1;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if ((offsets[mid + 1] ?? 0) <= scrollTop) {
        low = mid + 1;
      } else {
        high = mid;
      }
    }
    return Math.max(0, low - OVERSCAN);
  }, [offsets, scrollTop, tasks.length]);

  const endIndex = useMemo(() => {
    const limit = scrollTop + viewportHeight;
    let idx = startIndex;
    while (idx < tasks.length && (offsets[idx] ?? 0) < limit) {
      idx += 1;
    }
    return Math.min(tasks.length, idx + OVERSCAN);
  }, [offsets, scrollTop, viewportHeight, startIndex, tasks.length]);

  // Keep keyboard-selected row scrolled into view inside virtual viewport
  useEffect(() => {
    if (!selectedId || !containerRef.current) return;
    const idx = tasks.findIndex((t) => t.id === selectedId);
    if (idx === -1) return;
    const top = offsets[idx] ?? 0;
    const bottom = offsets[idx + 1] ?? top + ESTIMATED_ROW_HEIGHT;
    const el = containerRef.current;
    if (top < el.scrollTop) {
      el.scrollTop = top;
    } else if (bottom > el.scrollTop + el.clientHeight) {
      el.scrollTop = bottom - el.clientHeight;
    }
  }, [selectedId, tasks, offsets]);

  const measureNode = useCallback((id: string, node: HTMLLIElement | null) => {
    if (!node) return;
    const rectHeight = Math.round(node.getBoundingClientRect().height);
    const prevHeight = heightsRef.current.get(id);
    if (rectHeight > 0 && (prevHeight === undefined || Math.abs(prevHeight - rectHeight) >= 1)) {
      heightsRef.current.set(id, rectHeight);
      setMeasureTick((n) => n + 1);
    }
  }, []);

  const visibleSlice = tasks.slice(startIndex, endIndex);
  const topOffset = offsets[startIndex] ?? 0;

  return (
    <div
      ref={containerRef}
      className="virtual-scroll-container"
      onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
    >
      <div className="virtual-scroll-spacer" style={{ height: `${totalHeight}px` }}>
        <ul
          className="task-list"
          style={{ transform: `translateY(${topOffset}px)` }}
        >
          {visibleSlice.map((task, offsetIdx) => {
            const actualIndex = startIndex + offsetIdx;
            return renderRow(task, actualIndex, (node) =>
              measureNode(task.id, node)
            );
          })}
        </ul>
      </div>
    </div>
  );
}

export function TaskList({
  groups,
  completedTasks,
  flatActiveIds,
  lists,
  todayKey,
  showListBadge,
  allowManualReorder,
  selectedId,
  editingId,
  expandedIds,
  settlingIds,
  emptyCopy,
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
  onReorder,
  onMoveBy,
}: TaskListProps) {
  const [showCompletedSection, setShowCompletedSection] = useState(false);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const visibleOrderRef = useRef<string[]>(flatActiveIds);
  visibleOrderRef.current = flatActiveIds;

  const listMap = useMemo(() => {
    const map = new Map<string, TaskList>();
    for (const l of lists) {
      map.set(l.id, l);
    }
    return map;
  }, [lists]);

  const activeIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    flatActiveIds.forEach((id, i) => map.set(id, i));
    return map;
  }, [flatActiveIds]);

  const handleMoveBy = useCallback(
    (id: string, delta: -1 | 1) => {
      onMoveBy(id, delta, visibleOrderRef.current);
    },
    [onMoveBy]
  );

  const handleDragHandlePointerDown = useCallback(
    (e: PointerEvent<HTMLButtonElement>, id: string) => {
      if (!allowManualReorder || e.button !== 0) return;
      e.preventDefault();
      const initial: DragState = { draggedId: id, targetId: null, position: "before" };
      dragRef.current = initial;
      setDragState(initial);

      const handlePointerMove = (moveEvent: globalThis.PointerEvent) => {
        const current = dragRef.current;
        if (!current) return;
        const el = document.elementFromPoint(moveEvent.clientX, moveEvent.clientY);
        const rowEl = el?.closest<HTMLElement>("[data-task-id]");
        const targetId = rowEl?.dataset.taskId ?? null;

        if (!rowEl || !targetId || targetId === current.draggedId) {
          if (current.targetId !== null) {
            const cleared = { ...current, targetId: null };
            dragRef.current = cleared;
            setDragState(cleared);
          }
          return;
        }

        const rect = rowEl.getBoundingClientRect();
        const position: "before" | "after" =
          moveEvent.clientY < rect.top + rect.height / 2 ? "before" : "after";

        if (current.targetId !== targetId || current.position !== position) {
          const next: DragState = {
            draggedId: current.draggedId,
            targetId,
            position,
          };
          dragRef.current = next;
          setDragState(next);
        }
      };

      const finish = (commit: boolean) => {
        window.removeEventListener("pointermove", handlePointerMove);
        window.removeEventListener("pointerup", handlePointerUp);
        window.removeEventListener("pointercancel", handlePointerCancel);
        window.removeEventListener("keydown", handleDragKeyDown);

        const finalState = dragRef.current;
        dragRef.current = null;
        setDragState(null);

        if (commit && finalState && finalState.targetId) {
          onReorder(
            finalState.draggedId,
            finalState.targetId,
            finalState.position,
            visibleOrderRef.current
          );
        }
      };

      const handlePointerUp = () => finish(true);
      const handlePointerCancel = () => finish(false);
      const handleDragKeyDown = (keyEvent: globalThis.KeyboardEvent) => {
        if (keyEvent.key === "Escape") {
          finish(false);
        }
      };

      window.addEventListener("pointermove", handlePointerMove);
      window.addEventListener("pointerup", handlePointerUp);
      window.addEventListener("pointercancel", handlePointerCancel);
      window.addEventListener("keydown", handleDragKeyDown);
    },
    [allowManualReorder, onReorder]
  );

  const renderTaskRow = useCallback(
    (
      task: Task,
      allowRowReorder: boolean,
      rowRef?: (node: HTMLLIElement | null) => void
    ) => {
      const list = listMap.get(task.listId);
      const flatIdx = activeIndexMap.get(task.id);
      const canMoveUp = allowRowReorder && flatIdx !== undefined && flatIdx > 0;
      const canMoveDown =
        allowRowReorder &&
        flatIdx !== undefined &&
        flatIdx < flatActiveIds.length - 1;

      const dropIndicator =
        dragState && dragState.targetId === task.id ? dragState.position : null;

      return (
        <TaskRow
          key={task.id}
          rowRef={rowRef}
          task={task}
          listName={list?.name ?? null}
          listColor={list?.color ?? null}
          lists={lists}
          todayKey={todayKey}
          showListBadge={showListBadge}
          isSelected={selectedId === task.id}
          isEditing={editingId === task.id}
          isExpanded={expandedIds.has(task.id)}
          isSettling={settlingIds.has(task.id)}
          isDragging={dragState?.draggedId === task.id}
          dropIndicator={dropIndicator}
          canReorder={allowRowReorder}
          canMoveUp={canMoveUp}
          canMoveDown={canMoveDown}
          onSelect={onSelect}
          onToggle={onToggle}
          onStartEdit={onStartEdit}
          onEndEdit={onEndEdit}
          onUpdate={onUpdate}
          onDelete={onDelete}
          onToggleExpand={onToggleExpand}
          onAddSubtask={onAddSubtask}
          onToggleSubtask={onToggleSubtask}
          onDeleteSubtask={onDeleteSubtask}
          onMoveBy={handleMoveBy}
          onDragHandlePointerDown={handleDragHandlePointerDown}
        />
      );
    },
    [
      listMap,
      activeIndexMap,
      flatActiveIds.length,
      dragState,
      lists,
      todayKey,
      showListBadge,
      selectedId,
      editingId,
      expandedIds,
      settlingIds,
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
      handleMoveBy,
      handleDragHandlePointerDown,
    ]
  );

  const hasActiveTasks = groups.some((g) => g.tasks.length > 0);

  return (
    <div>
      {!hasActiveTasks ? (
        <div className="empty-state">
          <span>{emptyCopy.text}</span>
          {emptyCopy.shortcut ? <kbd>{emptyCopy.shortcut}</kbd> : null}
          {emptyCopy.suffix ? <span>{emptyCopy.suffix}</span> : null}
        </div>
      ) : (
        groups.map((group) => {
          const shouldVirtualize = group.tasks.length > VIRTUALIZE_THRESHOLD;
          return (
            <section
              key={group.id}
              className="task-group"
              aria-label={group.title || "Tasks"}
            >
              {group.title ? (
                <div className="task-group-header">
                  <h2
                    className={`task-group-title${
                      group.isOverdue ? " is-overdue" : ""
                    }`}
                  >
                    {group.title}
                  </h2>
                  <span className="task-group-count">{group.tasks.length}</span>
                </div>
              ) : null}

              {shouldVirtualize ? (
                <VirtualizedGroup
                  tasks={group.tasks}
                  selectedId={selectedId}
                  renderRow={(task, _idx, rowRef) =>
                    renderTaskRow(task, allowManualReorder, rowRef)
                  }
                />
              ) : (
                <ul className="task-list">
                  {group.tasks.map((task) =>
                    renderTaskRow(task, allowManualReorder)
                  )}
                </ul>
              )}
            </section>
          );
        })
      )}

      {completedTasks.length > 0 ? (
        <section className="task-group" aria-label="Completed tasks">
          <button
            type="button"
            className="completed-toggle"
            aria-expanded={showCompletedSection}
            onClick={() => setShowCompletedSection((v) => !v)}
          >
            <span className="completed-toggle-left">
              {showCompletedSection ? (
                <ChevronDown size={14} strokeWidth={1.6} aria-hidden="true" />
              ) : (
                <ChevronRight size={14} strokeWidth={1.6} aria-hidden="true" />
              )}
              <span>Completed</span>
            </span>
            <span className="task-group-count">{completedTasks.length}</span>
          </button>

          {showCompletedSection ? (
            <ul className="task-list">
              {completedTasks.map((task) => renderTaskRow(task, false))}
            </ul>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
