import {
  INBOX_LIST_ID,
  MAX_TITLE_LENGTH,
  type PersistedPayload,
  type StorageIssue,
  type Subtask,
  type Task,
  type TaskList,
  type ThemePreference,
} from "../types/task";
import { createSeedData, DEFAULT_LISTS } from "./seedData";

export const STORAGE_KEY = "folio:tasks:v1";
export const THEME_STORAGE_KEY = "folio:theme:v1";

function sanitizeSubtask(raw: unknown): Subtask | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== "string" || typeof obj.title !== "string") return null;
  const title = obj.title.trim().slice(0, MAX_TITLE_LENGTH);
  if (!title) return null;
  return {
    id: obj.id,
    title,
    completed: Boolean(obj.completed),
  };
}

function sanitizeList(raw: unknown): TaskList | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== "string" || typeof obj.name !== "string") return null;
  const name = obj.name.trim().slice(0, 60);
  if (!name) return null;
  return {
    id: obj.id,
    name,
    color: typeof obj.color === "string" && obj.color ? obj.color : "#877f73",
  };
}

function sanitizeTask(raw: unknown, validListIds: Set<string>, index: number): Task | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== "string" || typeof obj.title !== "string") return null;
  const title = obj.title.trim().slice(0, MAX_TITLE_LENGTH);
  if (!title) return null;

  const listId =
    typeof obj.listId === "string" && validListIds.has(obj.listId)
      ? obj.listId
      : INBOX_LIST_ID;

  const subtasks = Array.isArray(obj.subtasks)
    ? obj.subtasks
        .map(sanitizeSubtask)
        .filter((s): s is Subtask => s !== null)
    : [];

  return {
    id: obj.id,
    title,
    notes: typeof obj.notes === "string" ? obj.notes.slice(0, 4000) : "",
    completed: Boolean(obj.completed),
    completedAt: typeof obj.completedAt === "number" ? obj.completedAt : null,
    dueDate:
      typeof obj.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(obj.dueDate)
        ? obj.dueDate
        : null,
    dueTime:
      typeof obj.dueTime === "string" && /^\d{2}:\d{2}$/.test(obj.dueTime)
        ? obj.dueTime
        : null,
    listId,
    order: typeof obj.order === "number" && Number.isFinite(obj.order) ? obj.order : (index + 1) * 1000,
    subtasks,
    createdAt: typeof obj.createdAt === "number" ? obj.createdAt : Date.now(),
    updatedAt: typeof obj.updatedAt === "number" ? obj.updatedAt : Date.now(),
  };
}

export function parsePayload(raw: string): PersistedPayload | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.tasks)) {
      return null;
    }

    const rawLists = Array.isArray(parsed.lists)
      ? parsed.lists.map(sanitizeList).filter((l): l is TaskList => l !== null)
      : [];

    const hasInbox = rawLists.some((l) => l.id === INBOX_LIST_ID);
    const lists: TaskList[] = hasInbox
      ? rawLists
      : [{ id: INBOX_LIST_ID, name: "Inbox", color: "#877f73" }, ...rawLists];

    const validListIds = new Set(lists.map((l) => l.id));
    const tasks = parsed.tasks
      .map((item, i) => sanitizeTask(item, validListIds, i))
      .filter((t): t is Task => t !== null);

    return {
      version: 1,
      lists,
      tasks,
    };
  } catch {
    return null;
  }
}

export interface LoadResult {
  tasks: Task[];
  lists: TaskList[];
  issue: StorageIssue | null;
}

export function loadPersistedData(): LoadResult {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      const seed = createSeedData();
      savePersistedData(seed.tasks, seed.lists);
      return { tasks: seed.tasks, lists: seed.lists, issue: null };
    }

    const parsed = parsePayload(raw);
    if (!parsed) {
      return {
        tasks: [],
        lists: DEFAULT_LISTS.map((l) => ({ ...l })),
        issue: {
          kind: "read-corrupt",
          message:
            "Saved task data could not be read. Export a backup or reset local storage to restore a clean workspace.",
        },
      };
    }

    return {
      tasks: parsed.tasks,
      lists: parsed.lists,
      issue: null,
    };
  } catch {
    const seed = createSeedData();
    return {
      tasks: seed.tasks,
      lists: seed.lists,
      issue: {
        kind: "unavailable",
        message:
          "Browser storage is unavailable in this session. You can keep working, but changes won't survive a reload unless you export them.",
      },
    };
  }
}

export function savePersistedData(tasks: Task[], lists: TaskList[]): StorageIssue | null {
  const payload: PersistedPayload = {
    version: 1,
    lists,
    tasks,
  };

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return null;
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === "QuotaExceededError" || err.code === 22);
    return {
      kind: isQuota ? "write-quota" : "unavailable",
      message: isQuota
        ? "Local storage is full, so recent changes could not be saved. Clear completed tasks or export a JSON backup."
        : "Could not write to browser storage. Export a JSON backup before closing this tab.",
    };
  }
}

export function loadThemePreference(): ThemePreference {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark" || saved === "system") {
      return saved;
    }
  } catch {
    // Ignore storage errors for theme preference
  }
  return "system";
}

export function saveThemePreference(pref: ThemePreference): void {
  try {
    if (pref === "system") {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
      document.documentElement.removeAttribute("data-theme");
    } else {
      window.localStorage.setItem(THEME_STORAGE_KEY, pref);
      document.documentElement.setAttribute("data-theme", pref);
    }
  } catch {
    if (pref === "system") {
      document.documentElement.removeAttribute("data-theme");
    } else {
      document.documentElement.setAttribute("data-theme", pref);
    }
  }
}
