import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Menu, RotateCcw, Trash2 } from "lucide-react";
import { formatHeaderDate, getTodayKey } from "./lib/dateUtils";
import { loadThemePreference, saveThemePreference } from "./lib/storage";
import { computeViewCounts, selectViewTasks } from "./state/taskReducer";
import { useTaskStore } from "./state/useTaskStore";
import type {
  DueFilter,
  ThemePreference,
  ViewSelection,
} from "./types/task";
import { QuickAdd } from "./components/QuickAdd";
import { SearchFilterBar } from "./components/SearchFilterBar";
import { ShortcutsDialog } from "./components/ShortcutsDialog";
import { Sidebar } from "./components/Sidebar";
import { StorageBanner } from "./components/StorageBanner";
import { TaskList } from "./components/TaskList";
import { ToastRegion } from "./components/ToastRegion";

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return target.isContentEditable;
}

export function App() {
  const store = useTaskStore();
  const [todayKey, setTodayKey] = useState<string>(() => getTodayKey());
  const [selection, setSelection] = useState<ViewSelection>({
    kind: "view",
    view: "today",
  });
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [dueFilter, setDueFilter] = useState<DueFilter>("all");
  const [showFilters, setShowFilters] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [theme, setTheme] = useState<ThemePreference>(() => loadThemePreference());

  const quickAddRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // Refresh local date key if app stays open across midnight
  useEffect(() => {
    const syncDate = () => {
      const next = getTodayKey();
      setTodayKey((prev) => (prev === next ? prev : next));
    };
    const interval = window.setInterval(syncDate, 60_000);
    document.addEventListener("visibilitychange", syncDate);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", syncDate);
    };
  }, []);

  // If the currently viewed custom list gets deleted, return cleanly to Today
  useEffect(() => {
    if (
      selection.kind === "list" &&
      !store.lists.some((l) => l.id === selection.listId)
    ) {
      setSelection({ kind: "view", view: "today" });
    }
  }, [selection, store.lists]);

  const counts = useMemo(
    () => computeViewCounts(store.tasks, todayKey),
    [store.tasks, todayKey]
  );

  const viewData = useMemo(
    () =>
      selectViewTasks({
        tasks: store.tasks,
        lists: store.lists,
        selection,
        searchQuery: deferredSearchQuery,
        dueFilter,
        todayKey,
        settlingIds: store.settlingIds,
      }),
    [
      store.tasks,
      store.lists,
      selection,
      deferredSearchQuery,
      dueFilter,
      todayKey,
      store.settlingIds,
    ]
  );

  const taskById = useMemo(() => {
    const map = new Map(store.tasks.map((t) => [t.id, t]));
    return map;
  }, [store.tasks]);

  // Keep selectedId valid when view or filters change
  useEffect(() => {
    if (selectedId && !viewData.flatActiveIds.includes(selectedId)) {
      setSelectedId(null);
    }
  }, [selectedId, viewData.flatActiveIds]);

  const handleToggleExpand = useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleCycleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemePreference =
        prev === "system" ? "light" : prev === "light" ? "dark" : "system";
      saveThemePreference(next);
      return next;
    });
  }, []);

  const handleAddSubtask = useCallback(
    (taskId: string, title: string) => {
      store.dispatch({ type: "ADD_SUBTASK", payload: { taskId, title } });
    },
    [store]
  );

  const handleToggleSubtask = useCallback(
    (taskId: string, subtaskId: string) => {
      store.dispatch({ type: "TOGGLE_SUBTASK", payload: { taskId, subtaskId } });
    },
    [store]
  );

  const handleDeleteSubtask = useCallback(
    (taskId: string, subtaskId: string) => {
      store.dispatch({ type: "DELETE_SUBTASK", payload: { taskId, subtaskId } });
    },
    [store]
  );

  // Global keyboard-first controller
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const inEditable = isEditableElement(e.target);

      // Cmd/Ctrl+Z and Cmd/Ctrl+Shift+Z work outside text fields
      if (mod && !inEditable && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) store.redo();
        else store.undo();
        return;
      }

      if (mod && !inEditable && e.key.toLowerCase() === "y") {
        e.preventDefault();
        store.redo();
        return;
      }

      if (inEditable) return;

      if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }

      if (shortcutsOpen) return;

      if (e.key === "Escape") {
        if (mobileNavOpen) {
          setMobileNavOpen(false);
        } else if (editingId) {
          setEditingId(null);
        } else if (searchQuery || dueFilter !== "all") {
          setSearchQuery("");
          setDueFilter("all");
        } else if (selectedId) {
          setSelectedId(null);
        }
        return;
      }

      if (!mod && !e.altKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        e.stopPropagation();
        const focusQuickAdd = () => {
          const el = quickAddRef.current;
          if (!el) return;
          el.focus();
          const guardBeforeInput = (bi: InputEvent) => {
            if (bi.data && bi.data.toLowerCase() === "n") {
              bi.preventDefault();
            }
            cleanup();
          };
          const handleKeyUp = (ku: KeyboardEvent) => {
            if (ku.key.toLowerCase() === "n") cleanup();
          };
          const cleanup = () => {
            el.removeEventListener("beforeinput", guardBeforeInput as EventListener);
            window.removeEventListener("keyup", handleKeyUp);
            window.clearTimeout(timer);
          };
          el.addEventListener("beforeinput", guardBeforeInput as EventListener, {
            once: true,
          });
          window.addEventListener("keyup", handleKeyUp);
          const timer = window.setTimeout(cleanup, 60);
        };

        if (selection.kind === "view" && selection.view === "done") {
          setSelection({ kind: "view", view: "today" });
          window.requestAnimationFrame(focusQuickAdd);
        } else {
          focusQuickAdd();
        }
        return;
      }

      if (!mod && !e.altKey && e.key === "/") {
        e.preventDefault();
        e.stopPropagation();
        const el = searchRef.current;
        if (el) {
          el.focus();
          const guardBeforeInput = (bi: InputEvent) => {
            if (bi.data === "/") {
              bi.preventDefault();
            }
            cleanup();
          };
          const handleKeyUp = (ku: KeyboardEvent) => {
            if (ku.key === "/") cleanup();
          };
          const cleanup = () => {
            el.removeEventListener("beforeinput", guardBeforeInput as EventListener);
            window.removeEventListener("keyup", handleKeyUp);
            window.clearTimeout(timer);
          };
          el.addEventListener("beforeinput", guardBeforeInput as EventListener, {
            once: true,
          });
          window.addEventListener("keyup", handleKeyUp);
          const timer = window.setTimeout(cleanup, 60);
        }
        return;
      }

      // View switching 1-4
      if (!mod && !e.altKey) {
        if (e.key === "1") {
          setSelection({ kind: "view", view: "today" });
          return;
        }
        if (e.key === "2") {
          setSelection({ kind: "view", view: "upcoming" });
          return;
        }
        if (e.key === "3") {
          setSelection({ kind: "view", view: "all" });
          return;
        }
        if (e.key === "4") {
          setSelection({ kind: "view", view: "done" });
          return;
        }
      }

      const ids = viewData.flatActiveIds;
      if (ids.length === 0) return;

      // Keyboard reorder Alt+ArrowUp / Alt+ArrowDown
      if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        if (selectedId && viewData.allowManualReorder) {
          e.preventDefault();
          store.moveTaskBy(selectedId, e.key === "ArrowUp" ? -1 : 1, ids);
        }
        return;
      }

      // Vertical navigation: ArrowUp / ArrowDown (and J / K)
      if (e.key === "ArrowDown" || (!mod && !e.altKey && e.key.toLowerCase() === "j")) {
        e.preventDefault();
        const curIdx = selectedId ? ids.indexOf(selectedId) : -1;
        const nextId = ids[Math.min(ids.length - 1, curIdx + 1)] ?? ids[0] ?? null;
        setSelectedId(nextId);
        if (nextId) {
          const rowEl = document.querySelector<HTMLElement>(
            `[data-task-id="${nextId}"]`
          );
          rowEl?.focus({ preventScroll: true });
          rowEl?.scrollIntoView({ block: "nearest" });
        }
        return;
      }

      if (e.key === "ArrowUp" || (!mod && !e.altKey && e.key.toLowerCase() === "k")) {
        e.preventDefault();
        const curIdx = selectedId ? ids.indexOf(selectedId) : ids.length;
        const prevId = ids[Math.max(0, curIdx - 1)] ?? ids[0] ?? null;
        setSelectedId(prevId);
        if (prevId) {
          const rowEl = document.querySelector<HTMLElement>(
            `[data-task-id="${prevId}"]`
          );
          rowEl?.focus({ preventScroll: true });
          rowEl?.scrollIntoView({ block: "nearest" });
        }
        return;
      }

      if (!selectedId) return;
      const selectedTask = taskById.get(selectedId);
      if (!selectedTask) return;

      // Complete / reopen with Space or X
      if (e.key === " " || (!mod && !e.altKey && e.key.toLowerCase() === "x")) {
        // Let focused buttons handle Space natively
        if (e.key === " " && e.target instanceof HTMLButtonElement) return;
        e.preventDefault();
        store.toggleTask(selectedTask);
        return;
      }

      // Edit inline with E
      if (!mod && !e.altKey && e.key.toLowerCase() === "e") {
        e.preventDefault();
        setEditingId(selectedTask.id);
        return;
      }

      // Delete with Delete or Backspace
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        const idx = ids.indexOf(selectedTask.id);
        const fallbackId = ids[idx + 1] ?? ids[idx - 1] ?? null;
        store.deleteTask(selectedTask);
        setSelectedId(fallbackId);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    store,
    shortcutsOpen,
    mobileNavOpen,
    editingId,
    searchQuery,
    dueFilter,
    selectedId,
    selection,
    viewData.flatActiveIds,
    viewData.allowManualReorder,
    taskById,
  ]);

  const headerInfo = useMemo(() => {
    if (selection.kind === "list") {
      const list = store.lists.find((l) => l.id === selection.listId);
      const openCount = counts.byList[selection.listId] ?? 0;
      return {
        title: list?.name ?? "List",
        subtitle: openCount === 1 ? "1 open" : `${openCount} open`,
      };
    }
    switch (selection.view) {
      case "today":
        return {
          title: "Today",
          subtitle: formatHeaderDate(todayKey),
        };
      case "upcoming":
        return {
          title: "Upcoming",
          subtitle: counts.upcoming === 1 ? "1 scheduled" : `${counts.upcoming} scheduled`,
        };
      case "all":
        return {
          title: "All tasks",
          subtitle: counts.all === 1 ? "1 open" : `${counts.all} open`,
        };
      case "done":
        return {
          title: "Done",
          subtitle: counts.done === 1 ? "1 completed" : `${counts.done} completed`,
        };
    }
  }, [selection, store.lists, counts, todayKey]);

  const emptyCopy = useMemo(() => {
    if (searchQuery.trim() || dueFilter !== "all") {
      return {
        text: "No tasks match your filter. Press",
        shortcut: "Esc",
        suffix: "to clear.",
      };
    }
    if (selection.kind === "view") {
      if (selection.view === "today") {
        return {
          text: "Nothing due today. Press",
          shortcut: "N",
          suffix: "to add something.",
        };
      }
      if (selection.view === "upcoming") {
        return {
          text: "Nothing scheduled ahead. Press",
          shortcut: "N",
          suffix: "and include a date like “fri 3pm”.",
        };
      }
      if (selection.view === "done") {
        return {
          text: "No completed tasks yet. Check off an item with",
          shortcut: "Space",
          suffix: "or a click.",
        };
      }
    }
    return {
      text: "This list is clear. Press",
      shortcut: "N",
      suffix: "to add a task.",
    };
  }, [searchQuery, dueFilter, selection]);

  const isDoneView = selection.kind === "view" && selection.view === "done";
  const showListBadge = selection.kind === "view";

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to tasks
      </a>

      <Sidebar
        lists={store.lists}
        counts={counts}
        selection={selection}
        theme={theme}
        isOpenMobile={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        onSelect={(next) => {
          setSelection(next);
          setSelectedId(null);
          setEditingId(null);
        }}
        onAddList={store.addList}
        onDeleteList={store.deleteList}
        onCycleTheme={handleCycleTheme}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onExportJson={store.exportJson}
        onImportJson={store.importJson}
      />

      <main id="main-content" className="main-pane">
        <div className="list-column">
          <header className="view-header">
            <div className="view-header-left">
              <button
                type="button"
                className="mobile-menu-btn"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation"
              >
                <Menu size={20} strokeWidth={1.6} />
              </button>

              <div className="view-title-group">
                <h1 className="view-title">{headerInfo.title}</h1>
                <span className="view-subtitle">{headerInfo.subtitle}</span>
              </div>
            </div>

            <div className="view-header-actions">
              {store.canUndo ? (
                <button
                  type="button"
                  className="quiet-btn"
                  onClick={store.undo}
                  title="Undo (Ctrl/⌘+Z)"
                >
                  <RotateCcw size={13} strokeWidth={1.6} aria-hidden="true" />
                  <span>Undo</span>
                </button>
              ) : null}

              {isDoneView && counts.done > 0 ? (
                <button
                  type="button"
                  className="quiet-btn is-danger"
                  onClick={store.clearCompleted}
                >
                  <Trash2 size={13} strokeWidth={1.6} aria-hidden="true" />
                  <span>Clear completed</span>
                </button>
              ) : null}
            </div>
          </header>

          <StorageBanner
            issue={store.storageIssue}
            onExport={store.exportJson}
            onRetry={store.retrySave}
            onReset={store.resetStorage}
          />

          <SearchFilterBar
            inputRef={searchRef}
            query={searchQuery}
            dueFilter={dueFilter}
            showFilters={showFilters}
            onQueryChange={setSearchQuery}
            onDueFilterChange={setDueFilter}
            onToggleFilters={() => setShowFilters((v) => !v)}
          />

          {!isDoneView ? (
            <QuickAdd
              inputRef={quickAddRef}
              lists={store.lists}
              selection={selection}
              todayKey={todayKey}
              onAddTask={store.addTask}
            />
          ) : null}

          <TaskList
            groups={viewData.groups}
            completedTasks={viewData.completedTasks}
            flatActiveIds={viewData.flatActiveIds}
            lists={store.lists}
            todayKey={todayKey}
            showListBadge={showListBadge}
            allowManualReorder={viewData.allowManualReorder}
            selectedId={selectedId}
            editingId={editingId}
            expandedIds={expandedIds}
            settlingIds={store.settlingIds}
            emptyCopy={emptyCopy}
            onSelect={setSelectedId}
            onToggle={store.toggleTask}
            onStartEdit={setEditingId}
            onEndEdit={() => setEditingId(null)}
            onUpdate={store.updateTask}
            onDelete={store.deleteTask}
            onToggleExpand={handleToggleExpand}
            onAddSubtask={handleAddSubtask}
            onToggleSubtask={handleToggleSubtask}
            onDeleteSubtask={handleDeleteSubtask}
            onReorder={store.reorderTask}
            onMoveBy={store.moveTaskBy}
          />

          <footer className="list-footer-hint" aria-hidden="true">
            <span className="hint-group">
              <kbd>N</kbd> New task · <kbd>↑</kbd> <kbd>↓</kbd> Navigate ·{" "}
              <kbd>Space</kbd> Complete · <kbd>E</kbd> Edit
            </span>
            <button
              type="button"
              className="quiet-btn"
              tabIndex={-1}
              onClick={() => setShortcutsOpen(true)}
            >
              <kbd>?</kbd> Shortcuts
            </button>
          </footer>
        </div>
      </main>

      <ToastRegion
        toasts={store.toasts}
        onUndo={store.undo}
        onDismiss={store.dismissToast}
      />

      <ShortcutsDialog
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {store.liveAnnouncement}
      </div>
    </div>
  );
}

export default App;
