import { createId } from "../lib/id";
import { LIST_COLOR_PALETTE } from "../lib/seedData";
import {
  formatUpcomingGroupTitle,
  isDueToday,
  isOverdue,
} from "../lib/dateUtils";
import {
  INBOX_LIST_ID,
  MAX_TITLE_LENGTH,
  type DueFilter,
  type Task,
  type TaskList,
  type TaskSnapshot,
  type TaskState,
  type ViewSelection,
} from "../types/task";

const MAX_HISTORY = 50;

export type TaskAction =
  | {
      type: "ADD_TASK";
      payload: {
        title: string;
        dueDate: string | null;
        dueTime: string | null;
        listId: string;
      };
    }
  | {
      type: "UPDATE_TASK";
      payload: {
        id: string;
        patch: Partial<
          Pick<Task, "title" | "notes" | "dueDate" | "dueTime" | "listId">
        >;
      };
    }
  | {
      type: "TOGGLE_TASK";
      payload: { id: string; now?: number };
    }
  | {
      type: "DELETE_TASK";
      payload: { id: string };
    }
  | {
      type: "REORDER_TASK";
      payload: {
        draggedId: string;
        targetId: string;
        position: "before" | "after";
        visibleOrderIds: string[];
      };
    }
  | {
      type: "MOVE_TASK_BY";
      payload: {
        id: string;
        delta: -1 | 1;
        visibleOrderIds: string[];
      };
    }
  | {
      type: "ADD_SUBTASK";
      payload: { taskId: string; title: string };
    }
  | {
      type: "TOGGLE_SUBTASK";
      payload: { taskId: string; subtaskId: string };
    }
  | {
      type: "DELETE_SUBTASK";
      payload: { taskId: string; subtaskId: string };
    }
  | {
      type: "CLEAR_COMPLETED";
    }
  | {
      type: "ADD_LIST";
      payload: { name: string };
    }
  | {
      type: "DELETE_LIST";
      payload: { id: string };
    }
  | {
      type: "REPLACE_ALL";
      payload: { tasks: Task[]; lists: TaskList[]; label: string };
    }
  | {
      type: "UNDO";
    }
  | {
      type: "REDO";
    };

function truncate(str: string, max = 38): string {
  if (str.length <= max) return str;
  return `${str.slice(0, max - 1).trimEnd()}…`;
}

function pushUndo(state: TaskState, label: string): TaskSnapshot[] {
  const next: TaskSnapshot[] = [
    ...state.past,
    { tasks: state.tasks, lists: state.lists, label },
  ];
  return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
}

export function createInitialTaskState(tasks: Task[], lists: TaskList[]): TaskState {
  return {
    tasks,
    lists,
    past: [],
    future: [],
    lastChangeLabel: null,
  };
}

function applyVisibleReordering(
  tasks: Task[],
  orderedVisibleIds: string[]
): Task[] {
  const taskMap = new Map<string, Task>();
  for (const t of tasks) {
    taskMap.set(t.id, t);
  }

  // Extract existing order slots occupied by visible tasks, sorted ascending,
  // and assign them to the newly ordered IDs so non-visible tasks keep relative positions.
  const existingOrders = orderedVisibleIds
    .map((id) => taskMap.get(id)?.order)
    .filter((o): o is number => o !== undefined)
    .sort((a, b) => a - b);

  const uniqueOrders: number[] = [];
  for (let i = 0; i < existingOrders.length; i++) {
    const val = existingOrders[i] ?? (i + 1) * 1000;
    const prev = uniqueOrders[i - 1];
    uniqueOrders.push(prev !== undefined && val <= prev ? prev + 1 : val);
  }

  const nextOrderById = new Map<string, number>();
  orderedVisibleIds.forEach((id, index) => {
    nextOrderById.set(id, uniqueOrders[index] ?? (index + 1) * 1000);
  });

  const now = Date.now();
  return tasks.map((task) => {
    const nextOrder = nextOrderById.get(task.id);
    if (nextOrder === undefined || nextOrder === task.order) return task;
    return { ...task, order: nextOrder, updatedAt: now };
  });
}

export function taskReducer(state: TaskState, action: TaskAction): TaskState {
  switch (action.type) {
    case "ADD_TASK": {
      const cleanTitle = action.payload.title.trim().slice(0, MAX_TITLE_LENGTH);
      if (!cleanTitle) return state;

      const now = Date.now();
      let minOrder = 1000;
      for (const t of state.tasks) {
        if (t.order < minOrder) minOrder = t.order;
      }

      const validList = state.lists.some((l) => l.id === action.payload.listId)
        ? action.payload.listId
        : INBOX_LIST_ID;

      const newTask: Task = {
        id: createId("task"),
        title: cleanTitle,
        notes: "",
        completed: false,
        completedAt: null,
        dueDate: action.payload.dueDate,
        dueTime: action.payload.dueTime,
        listId: validList,
        order: minOrder - 1000,
        subtasks: [],
        createdAt: now,
        updatedAt: now,
      };

      const label = `Added “${truncate(cleanTitle)}”`;
      return {
        tasks: [newTask, ...state.tasks],
        lists: state.lists,
        past: pushUndo(state, label),
        future: [],
        lastChangeLabel: label,
      };
    }

    case "UPDATE_TASK": {
      const target = state.tasks.find((t) => t.id === action.payload.id);
      if (!target) return state;

      const patch = { ...action.payload.patch };
      if (patch.title !== undefined) {
        const trimmed = patch.title.trim().slice(0, MAX_TITLE_LENGTH);
        if (!trimmed) {
          delete patch.title;
        } else {
          patch.title = trimmed;
        }
      }

      const changed =
        (patch.title !== undefined && patch.title !== target.title) ||
        (patch.notes !== undefined && patch.notes !== target.notes) ||
        (patch.dueDate !== undefined && patch.dueDate !== target.dueDate) ||
        (patch.dueTime !== undefined && patch.dueTime !== target.dueTime) ||
        (patch.listId !== undefined && patch.listId !== target.listId);

      if (!changed) return state;

      const now = Date.now();
      const label = `Updated “${truncate(patch.title ?? target.title)}”`;
      return {
        tasks: state.tasks.map((t) =>
          t.id === target.id ? { ...t, ...patch, updatedAt: now } : t
        ),
        lists: state.lists,
        past: pushUndo(state, label),
        future: [],
        lastChangeLabel: label,
      };
    }

    case "TOGGLE_TASK": {
      const target = state.tasks.find((t) => t.id === action.payload.id);
      if (!target) return state;

      const now = action.payload.now ?? Date.now();
      const nextCompleted = !target.completed;
      const label = nextCompleted
        ? `Completed “${truncate(target.title)}”`
        : `Reopened “${truncate(target.title)}”`;

      return {
        tasks: state.tasks.map((t) =>
          t.id === target.id
            ? {
                ...t,
                completed: nextCompleted,
                completedAt: nextCompleted ? now : null,
                updatedAt: now,
              }
            : t
        ),
        lists: state.lists,
        past: pushUndo(state, label),
        future: [],
        lastChangeLabel: label,
      };
    }

    case "DELETE_TASK": {
      const target = state.tasks.find((t) => t.id === action.payload.id);
      if (!target) return state;

      const label = `Deleted “${truncate(target.title)}”`;
      return {
        tasks: state.tasks.filter((t) => t.id !== target.id),
        lists: state.lists,
        past: pushUndo(state, label),
        future: [],
        lastChangeLabel: label,
      };
    }

    case "REORDER_TASK": {
      const { draggedId, targetId, position, visibleOrderIds } = action.payload;
      if (draggedId === targetId) return state;

      const withoutDragged = visibleOrderIds.filter((id) => id !== draggedId);
      const targetIdx = withoutDragged.indexOf(targetId);
      if (targetIdx === -1) return state;

      const insertIdx = position === "before" ? targetIdx : targetIdx + 1;
      const nextVisibleIds = [
        ...withoutDragged.slice(0, insertIdx),
        draggedId,
        ...withoutDragged.slice(insertIdx),
      ];

      if (nextVisibleIds.every((id, i) => id === visibleOrderIds[i])) {
        return state;
      }

      const label = "Reordered tasks";
      return {
        tasks: applyVisibleReordering(state.tasks, nextVisibleIds),
        lists: state.lists,
        past: pushUndo(state, label),
        future: [],
        lastChangeLabel: label,
      };
    }

    case "MOVE_TASK_BY": {
      const { id, delta, visibleOrderIds } = action.payload;
      const idx = visibleOrderIds.indexOf(id);
      if (idx === -1) return state;
      const targetIdx = idx + delta;
      if (targetIdx < 0 || targetIdx >= visibleOrderIds.length) return state;

      const nextVisibleIds = [...visibleOrderIds];
      const moved = nextVisibleIds[idx];
      const swap = nextVisibleIds[targetIdx];
      if (!moved || !swap) return state;
      nextVisibleIds[idx] = swap;
      nextVisibleIds[targetIdx] = moved;

      const label = delta < 0 ? "Moved task up" : "Moved task down";
      return {
        tasks: applyVisibleReordering(state.tasks, nextVisibleIds),
        lists: state.lists,
        past: pushUndo(state, label),
        future: [],
        lastChangeLabel: label,
      };
    }

    case "ADD_SUBTASK": {
      const clean = action.payload.title.trim().slice(0, MAX_TITLE_LENGTH);
      if (!clean) return state;
      const target = state.tasks.find((t) => t.id === action.payload.taskId);
      if (!target) return state;

      const now = Date.now();
      const label = "Added subtask";
      return {
        tasks: state.tasks.map((t) =>
          t.id === target.id
            ? {
                ...t,
                subtasks: [
                  ...t.subtasks,
                  { id: createId("sub"), title: clean, completed: false },
                ],
                updatedAt: now,
              }
            : t
        ),
        lists: state.lists,
        past: pushUndo(state, label),
        future: [],
        lastChangeLabel: label,
      };
    }

    case "TOGGLE_SUBTASK": {
      const target = state.tasks.find((t) => t.id === action.payload.taskId);
      if (!target) return state;
      const now = Date.now();
      return {
        tasks: state.tasks.map((t) =>
          t.id === target.id
            ? {
                ...t,
                subtasks: t.subtasks.map((s) =>
                  s.id === action.payload.subtaskId
                    ? { ...s, completed: !s.completed }
                    : s
                ),
                updatedAt: now,
              }
            : t
        ),
        lists: state.lists,
        past: pushUndo(state, "Updated subtask"),
        future: [],
        lastChangeLabel: "Updated subtask",
      };
    }

    case "DELETE_SUBTASK": {
      const target = state.tasks.find((t) => t.id === action.payload.taskId);
      if (!target) return state;
      const now = Date.now();
      return {
        tasks: state.tasks.map((t) =>
          t.id === target.id
            ? {
                ...t,
                subtasks: t.subtasks.filter(
                  (s) => s.id !== action.payload.subtaskId
                ),
                updatedAt: now,
              }
            : t
        ),
        lists: state.lists,
        past: pushUndo(state, "Removed subtask"),
        future: [],
        lastChangeLabel: "Removed subtask",
      };
    }

    case "CLEAR_COMPLETED": {
      const completedCount = state.tasks.filter((t) => t.completed).length;
      if (completedCount === 0) return state;
      const label =
        completedCount === 1
          ? "Cleared 1 completed task"
          : `Cleared ${completedCount} completed tasks`;
      return {
        tasks: state.tasks.filter((t) => !t.completed),
        lists: state.lists,
        past: pushUndo(state, label),
        future: [],
        lastChangeLabel: label,
      };
    }

    case "ADD_LIST": {
      const cleanName = action.payload.name.trim().slice(0, 60);
      if (!cleanName) return state;
      const color =
        LIST_COLOR_PALETTE[state.lists.length % LIST_COLOR_PALETTE.length] ??
        "#877f73";
      const newList: TaskList = {
        id: createId("list"),
        name: cleanName,
        color,
      };
      const label = `Created list “${truncate(cleanName, 26)}”`;
      return {
        tasks: state.tasks,
        lists: [...state.lists, newList],
        past: pushUndo(state, label),
        future: [],
        lastChangeLabel: label,
      };
    }

    case "DELETE_LIST": {
      if (action.payload.id === INBOX_LIST_ID) return state;
      const target = state.lists.find((l) => l.id === action.payload.id);
      if (!target) return state;
      const label = `Deleted list “${truncate(target.name, 26)}”`;
      return {
        tasks: state.tasks.map((t) =>
          t.listId === target.id ? { ...t, listId: INBOX_LIST_ID } : t
        ),
        lists: state.lists.filter((l) => l.id !== target.id),
        past: pushUndo(state, label),
        future: [],
        lastChangeLabel: label,
      };
    }

    case "REPLACE_ALL": {
      return {
        tasks: action.payload.tasks,
        lists: action.payload.lists,
        past: pushUndo(state, action.payload.label),
        future: [],
        lastChangeLabel: action.payload.label,
      };
    }

    case "UNDO": {
      const previous = state.past[state.past.length - 1];
      if (!previous) return state;
      const nextFuture: TaskSnapshot[] = [
        ...state.future,
        {
          tasks: state.tasks,
          lists: state.lists,
          label: previous.label,
        },
      ];
      return {
        tasks: previous.tasks,
        lists: previous.lists,
        past: state.past.slice(0, -1),
        future: nextFuture.slice(-MAX_HISTORY),
        lastChangeLabel: `Undid: ${previous.label}`,
      };
    }

    case "REDO": {
      const next = state.future[state.future.length - 1];
      if (!next) return state;
      return {
        tasks: next.tasks,
        lists: next.lists,
        past: pushUndo(state, next.label),
        future: state.future.slice(0, -1),
        lastChangeLabel: `Redid: ${next.label}`,
      };
    }

    default:
      return state;
  }
}

/* ---------- Selectors ---------- */

export interface ViewCounts {
  today: number;
  todayOverdue: number;
  upcoming: number;
  all: number;
  done: number;
  byList: Record<string, number>;
}

export function computeViewCounts(tasks: Task[], todayKey: string): ViewCounts {
  let today = 0;
  let todayOverdue = 0;
  let upcoming = 0;
  let all = 0;
  let done = 0;
  const byList: Record<string, number> = {};

  for (const task of tasks) {
    if (task.completed) {
      done += 1;
      continue;
    }
    all += 1;
    byList[task.listId] = (byList[task.listId] ?? 0) + 1;

    if (task.dueDate) {
      if (isOverdue(task.dueDate, todayKey)) {
        today += 1;
        todayOverdue += 1;
      } else if (isDueToday(task.dueDate, todayKey)) {
        today += 1;
      } else if (task.dueDate > todayKey) {
        upcoming += 1;
      }
    }
  }

  return { today, todayOverdue, upcoming, all, done, byList };
}

export interface TaskGroup {
  id: string;
  title: string;
  isOverdue?: boolean;
  tasks: Task[];
}

export interface SelectedViewResult {
  groups: TaskGroup[];
  completedTasks: Task[];
  flatActiveIds: string[];
  allowManualReorder: boolean;
}

function matchesSearch(
  task: Task,
  normalizedQuery: string,
  listMap: Map<string, TaskList>
): boolean {
  if (!normalizedQuery) return true;
  if (task.title.toLowerCase().includes(normalizedQuery)) return true;
  if (task.notes && task.notes.toLowerCase().includes(normalizedQuery)) return true;
  const list = listMap.get(task.listId);
  if (list && list.name.toLowerCase().includes(normalizedQuery)) return true;
  for (const sub of task.subtasks) {
    if (sub.title.toLowerCase().includes(normalizedQuery)) return true;
  }
  return false;
}

function matchesDueFilter(
  task: Task,
  dueFilter: DueFilter,
  todayKey: string
): boolean {
  switch (dueFilter) {
    case "all":
      return true;
    case "overdue":
      return !task.completed && isOverdue(task.dueDate, todayKey);
    case "today":
      return isDueToday(task.dueDate, todayKey);
    case "scheduled":
      return task.dueDate !== null;
    case "unscheduled":
      return task.dueDate === null;
  }
}

function sortByOrder(a: Task, b: Task): number {
  if (a.order !== b.order) return a.order - b.order;
  return b.createdAt - a.createdAt;
}

function sortByCompletedDesc(a: Task, b: Task): number {
  return (b.completedAt ?? b.updatedAt) - (a.completedAt ?? a.updatedAt);
}

export function selectViewTasks(params: {
  tasks: Task[];
  lists: TaskList[];
  selection: ViewSelection;
  searchQuery: string;
  dueFilter: DueFilter;
  todayKey: string;
  settlingIds: Set<string>;
}): SelectedViewResult {
  const {
    tasks,
    lists,
    selection,
    searchQuery,
    dueFilter,
    todayKey,
    settlingIds,
  } = params;

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const isFiltering = normalizedQuery.length > 0 || dueFilter !== "all";
  const listMap = new Map<string, TaskList>();
  for (const l of lists) {
    listMap.set(l.id, l);
  }

  // Done view: completed tasks sorted newest-completed first
  if (selection.kind === "view" && selection.view === "done") {
    const doneTasks = tasks
      .filter(
        (t) =>
          t.completed &&
          matchesSearch(t, normalizedQuery, listMap) &&
          matchesDueFilter(t, dueFilter, todayKey)
      )
      .sort(sortByCompletedDesc);

    return {
      groups: doneTasks.length > 0 ? [{ id: "done", title: "", tasks: doneTasks }] : [],
      completedTasks: [],
      flatActiveIds: doneTasks.map((t) => t.id),
      allowManualReorder: false,
    };
  }

  // Scope tasks to the active view or list
  const scopedActive: Task[] = [];
  const scopedCompleted: Task[] = [];

  for (const task of tasks) {
    if (!matchesSearch(task, normalizedQuery, listMap)) continue;
    if (!matchesDueFilter(task, dueFilter, todayKey)) continue;

    const isSettling = settlingIds.has(task.id);
    const treatAsActive = !task.completed || isSettling;

    if (selection.kind === "list") {
      if (task.listId !== selection.listId) continue;
      if (treatAsActive) scopedActive.push(task);
      else scopedCompleted.push(task);
      continue;
    }

    if (selection.view === "today") {
      const inToday =
        task.dueDate !== null &&
        (isOverdue(task.dueDate, todayKey) || isDueToday(task.dueDate, todayKey));
      if (!inToday) continue;
      if (treatAsActive) scopedActive.push(task);
      else scopedCompleted.push(task);
      continue;
    }

    if (selection.view === "upcoming") {
      const inUpcoming = task.dueDate !== null && task.dueDate > todayKey;
      if (!inUpcoming) continue;
      if (treatAsActive) scopedActive.push(task);
      else scopedCompleted.push(task);
      continue;
    }

    // "all"
    if (treatAsActive) scopedActive.push(task);
    else scopedCompleted.push(task);
  }

  scopedActive.sort(sortByOrder);
  scopedCompleted.sort(sortByCompletedDesc);

  const groups: TaskGroup[] = [];

  if (selection.kind === "view" && selection.view === "today") {
    const overdueList: Task[] = [];
    const todayList: Task[] = [];
    for (const task of scopedActive) {
      if (isOverdue(task.dueDate, todayKey)) {
        overdueList.push(task);
      } else {
        todayList.push(task);
      }
    }
    if (overdueList.length > 0) {
      groups.push({
        id: "overdue",
        title: "Overdue",
        isOverdue: true,
        tasks: overdueList,
      });
    }
    if (todayList.length > 0) {
      groups.push({
        id: "today",
        title: overdueList.length > 0 ? "Today" : "",
        tasks: todayList,
      });
    }
  } else if (selection.kind === "view" && selection.view === "upcoming") {
    const byDate = new Map<string, Task[]>();
    for (const task of scopedActive) {
      const key = task.dueDate ?? "later";
      const bucket = byDate.get(key);
      if (bucket) bucket.push(task);
      else byDate.set(key, [task]);
    }
    const sortedDates = Array.from(byDate.keys()).sort();
    for (const dateKey of sortedDates) {
      const dateTasks = byDate.get(dateKey) ?? [];
      groups.push({
        id: `date_${dateKey}`,
        title: formatUpcomingGroupTitle(dateKey, todayKey),
        tasks: dateTasks,
      });
    }
  } else {
    if (scopedActive.length > 0) {
      groups.push({
        id: "active",
        title: "",
        tasks: scopedActive,
      });
    }
  }

  const flatActiveIds: string[] = [];
  for (const g of groups) {
    for (const t of g.tasks) {
      flatActiveIds.push(t.id);
    }
  }

  return {
    groups,
    completedTasks: scopedCompleted,
    flatActiveIds,
    allowManualReorder: !isFiltering,
  };
}
