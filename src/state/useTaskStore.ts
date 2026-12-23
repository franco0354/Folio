import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { createId } from "../lib/id";
import { createSeedData } from "../lib/seedData";
import {
  loadPersistedData,
  parsePayload,
  savePersistedData,
} from "../lib/storage";
import {
  type StorageIssue,
  type Task,
  type ToastItem,
} from "../types/task";
import {
  createInitialTaskState,
  taskReducer,
  type TaskAction,
} from "./taskReducer";

const SETTLING_MS = 650;
const TOAST_MS = 4500;

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function useTaskStore() {
  const initialLoadRef = useRef<ReturnType<typeof loadPersistedData> | null>(null);
  if (initialLoadRef.current === null) {
    initialLoadRef.current = loadPersistedData();
  }

  const [state, rawDispatch] = useReducer(
    taskReducer,
    initialLoadRef.current,
    (loaded) => createInitialTaskState(loaded.tasks, loaded.lists)
  );

  const [storageIssue, setStorageIssue] = useState<StorageIssue | null>(
    initialLoadRef.current.issue
  );
  const [settlingIds, setSettlingIds] = useState<Set<string>>(() => new Set());
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const settlingTimersRef = useRef<Map<string, number>>(new Map());
  const toastTimersRef = useRef<Map<string, number>>(new Map());
  const didMountRef = useRef(false);

  // Persist tasks and lists whenever they change
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    const issue = savePersistedData(state.tasks, state.lists);
    setStorageIssue(issue);
  }, [state.tasks, state.lists]);

  // Cleanup timers on unmount
  useEffect(() => {
    const sTimers = settlingTimersRef.current;
    const tTimers = toastTimersRef.current;
    return () => {
      sTimers.forEach((id) => window.clearTimeout(id));
      tTimers.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (message: string, canUndo: boolean) => {
      const id = createId("toast");
      setToasts((prev) => [...prev.slice(-2), { id, message, canUndo }]);
      setLiveAnnouncement(message);
      const timer = window.setTimeout(() => {
        toastTimersRef.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, TOAST_MS);
      toastTimersRef.current.set(id, timer);
    },
    []
  );

  const dispatch = useCallback((action: TaskAction) => {
    rawDispatch(action);
  }, []);

  const addTask = useCallback(
    (payload: {
      title: string;
      dueDate: string | null;
      dueTime: string | null;
      listId: string;
    }) => {
      rawDispatch({ type: "ADD_TASK", payload });
      setLiveAnnouncement(`Added ${payload.title.trim()}`);
    },
    []
  );

  const updateTask = useCallback(
    (
      id: string,
      patch: Partial<Pick<Task, "title" | "notes" | "dueDate" | "dueTime" | "listId">>
    ) => {
      rawDispatch({ type: "UPDATE_TASK", payload: { id, patch } });
    },
    []
  );

  const toggleTask = useCallback(
    (task: Task) => {
      const willComplete = !task.completed;
      rawDispatch({ type: "TOGGLE_TASK", payload: { id: task.id } });

      const existingTimer = settlingTimersRef.current.get(task.id);
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer);
        settlingTimersRef.current.delete(task.id);
      }

      if (willComplete && !prefersReducedMotion()) {
        setSettlingIds((prev) => {
          const next = new Set(prev);
          next.add(task.id);
          return next;
        });
        const timer = window.setTimeout(() => {
          settlingTimersRef.current.delete(task.id);
          setSettlingIds((prev) => {
            if (!prev.has(task.id)) return prev;
            const next = new Set(prev);
            next.delete(task.id);
            return next;
          });
        }, SETTLING_MS);
        settlingTimersRef.current.set(task.id, timer);
      } else {
        setSettlingIds((prev) => {
          if (!prev.has(task.id)) return prev;
          const next = new Set(prev);
          next.delete(task.id);
          return next;
        });
      }

      const shortTitle =
        task.title.length > 36 ? `${task.title.slice(0, 35).trimEnd()}…` : task.title;
      pushToast(
        willComplete ? `Completed “${shortTitle}”` : `Reopened “${shortTitle}”`,
        true
      );
    },
    [pushToast]
  );

  const deleteTask = useCallback(
    (task: Task) => {
      rawDispatch({ type: "DELETE_TASK", payload: { id: task.id } });
      const shortTitle =
        task.title.length > 36 ? `${task.title.slice(0, 35).trimEnd()}…` : task.title;
      pushToast(`Deleted “${shortTitle}”`, true);
    },
    [pushToast]
  );

  const reorderTask = useCallback(
    (
      draggedId: string,
      targetId: string,
      position: "before" | "after",
      visibleOrderIds: string[]
    ) => {
      rawDispatch({
        type: "REORDER_TASK",
        payload: { draggedId, targetId, position, visibleOrderIds },
      });
      setLiveAnnouncement("Reordered task");
    },
    []
  );

  const moveTaskBy = useCallback(
    (id: string, delta: -1 | 1, visibleOrderIds: string[]) => {
      const idx = visibleOrderIds.indexOf(id);
      const nextIdx = idx + delta;
      if (idx === -1 || nextIdx < 0 || nextIdx >= visibleOrderIds.length) return;
      rawDispatch({
        type: "MOVE_TASK_BY",
        payload: { id, delta, visibleOrderIds },
      });
      setLiveAnnouncement(
        `Moved task ${delta < 0 ? "up" : "down"} to position ${nextIdx + 1} of ${visibleOrderIds.length}`
      );
    },
    []
  );

  const clearCompleted = useCallback(() => {
    const count = state.tasks.filter((t) => t.completed).length;
    if (count === 0) return;
    rawDispatch({ type: "CLEAR_COMPLETED" });
    pushToast(
      count === 1 ? "Cleared 1 completed task" : `Cleared ${count} completed tasks`,
      true
    );
  }, [state.tasks, pushToast]);

  const addList = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      rawDispatch({ type: "ADD_LIST", payload: { name: trimmed } });
      setLiveAnnouncement(`Created list ${trimmed}`);
    },
    []
  );

  const deleteList = useCallback(
    (id: string, name: string) => {
      rawDispatch({ type: "DELETE_LIST", payload: { id } });
      pushToast(`Deleted list “${name}”`, true);
    },
    [pushToast]
  );

  const undo = useCallback(() => {
    if (state.past.length === 0) return;
    const last = state.past[state.past.length - 1];
    rawDispatch({ type: "UNDO" });
    if (last) {
      pushToast(`Undid: ${last.label}`, false);
    }
  }, [state.past, pushToast]);

  const redo = useCallback(() => {
    if (state.future.length === 0) return;
    const next = state.future[state.future.length - 1];
    rawDispatch({ type: "REDO" });
    if (next) {
      pushToast(`Redid: ${next.label}`, false);
    }
  }, [state.future, pushToast]);

  const exportJson = useCallback(() => {
    const payload = JSON.stringify(
      { version: 1, lists: state.lists, tasks: state.tasks },
      null,
      2
    );
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `folio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast("Exported backup JSON", false);
  }, [state.lists, state.tasks, pushToast]);

  const importJson = useCallback(
    (rawText: string) => {
      const parsed = parsePayload(rawText);
      if (!parsed) {
        pushToast("Backup file is invalid JSON or missing tasks", false);
        return false;
      }
      rawDispatch({
        type: "REPLACE_ALL",
        payload: {
          tasks: parsed.tasks,
          lists: parsed.lists,
          label: `Imported ${parsed.tasks.length} tasks`,
        },
      });
      pushToast(`Imported ${parsed.tasks.length} tasks`, true);
      return true;
    },
    [pushToast]
  );

  const resetStorage = useCallback(() => {
    const seed = createSeedData();
    rawDispatch({
      type: "REPLACE_ALL",
      payload: {
        tasks: seed.tasks,
        lists: seed.lists,
        label: "Reset workspace to defaults",
      },
    });
    const issue = savePersistedData(seed.tasks, seed.lists);
    setStorageIssue(issue);
    pushToast("Restored clean workspace", true);
  }, [pushToast]);

  const retrySave = useCallback(() => {
    const issue = savePersistedData(state.tasks, state.lists);
    setStorageIssue(issue);
    if (!issue) {
      pushToast("Saved to browser storage", false);
    }
  }, [state.tasks, state.lists, pushToast]);

  return {
    tasks: state.tasks,
    lists: state.lists,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    settlingIds,
    toasts,
    storageIssue,
    liveAnnouncement,
    dispatch,
    addTask,
    updateTask,
    toggleTask,
    deleteTask,
    reorderTask,
    moveTaskBy,
    clearCompleted,
    addList,
    deleteList,
    undo,
    redo,
    dismissToast,
    exportJson,
    importJson,
    resetStorage,
    retrySave,
  };
}
