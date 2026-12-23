export type BuiltInView = "today" | "upcoming" | "all" | "done";

export type ViewSelection =
  | { kind: "view"; view: BuiltInView }
  | { kind: "list"; listId: string };

export type DueFilter = "all" | "overdue" | "today" | "scheduled" | "unscheduled";

export type ThemePreference = "system" | "light" | "dark";

export interface Subtask {
  id: string;
  title: string;
  completed: boolean;
}

export interface TaskList {
  id: string;
  name: string;
  color: string;
}

export interface Task {
  id: string;
  title: string;
  notes: string;
  completed: boolean;
  completedAt: number | null;
  dueDate: string | null; // YYYY-MM-DD in local time
  dueTime: string | null; // HH:mm in 24-hour local time
  listId: string;
  order: number;
  subtasks: Subtask[];
  createdAt: number;
  updatedAt: number;
}

export interface PersistedPayload {
  version: 1;
  tasks: Task[];
  lists: TaskList[];
}

export interface StorageIssue {
  kind: "read-corrupt" | "write-quota" | "unavailable";
  message: string;
}

export interface ToastItem {
  id: string;
  message: string;
  canUndo: boolean;
}

export interface TaskSnapshot {
  tasks: Task[];
  lists: TaskList[];
  label: string;
}

export interface TaskState {
  tasks: Task[];
  lists: TaskList[];
  past: TaskSnapshot[];
  future: TaskSnapshot[];
  lastChangeLabel: string | null;
}

export const MAX_TITLE_LENGTH = 500;
export const INBOX_LIST_ID = "inbox";
