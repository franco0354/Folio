import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  Calendar,
  CalendarRange,
  CheckCircle2,
  Download,
  Keyboard,
  Layers,
  Monitor,
  Moon,
  Plus,
  Sun,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { ViewCounts } from "../state/taskReducer";
import {
  INBOX_LIST_ID,
  type BuiltInView,
  type TaskList,
  type ThemePreference,
  type ViewSelection,
} from "../types/task";

interface SidebarProps {
  lists: TaskList[];
  counts: ViewCounts;
  selection: ViewSelection;
  theme: ThemePreference;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  onSelect: (selection: ViewSelection) => void;
  onAddList: (name: string) => void;
  onDeleteList: (id: string, name: string) => void;
  onCycleTheme: () => void;
  onOpenShortcuts: () => void;
  onExportJson: () => void;
  onImportJson: (raw: string) => boolean;
}

const BUILTIN_VIEWS: Array<{
  id: BuiltInView;
  label: string;
  shortcut: string;
  icon: typeof Calendar;
}> = [
  { id: "today", label: "Today", shortcut: "1", icon: Calendar },
  { id: "upcoming", label: "Upcoming", shortcut: "2", icon: CalendarRange },
  { id: "all", label: "All tasks", shortcut: "3", icon: Layers },
  { id: "done", label: "Done", shortcut: "4", icon: CheckCircle2 },
];

export function Sidebar({
  lists,
  counts,
  selection,
  theme,
  isOpenMobile,
  onCloseMobile,
  onSelect,
  onAddList,
  onDeleteList,
  onCycleTheme,
  onOpenShortcuts,
  onExportJson,
  onImportJson,
}: SidebarProps) {
  const [addingList, setAddingList] = useState(false);
  const [newListName, setNewListName] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSelect = (next: ViewSelection) => {
    onSelect(next);
    onCloseMobile();
  };

  const handleCreateList = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newListName.trim();
    if (!trimmed) {
      setAddingList(false);
      return;
    }
    onAddList(trimmed);
    setNewListName("");
    setAddingList(false);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onImportJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const themeLabel =
    theme === "system" ? "Auto" : theme === "dark" ? "Dark" : "Light";
  const ThemeIcon = theme === "system" ? Monitor : theme === "dark" ? Moon : Sun;

  return (
    <>
      {isOpenMobile ? (
        <div
          className="sidebar-scrim"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      ) : null}

      <aside
        className={`sidebar${isOpenMobile ? " is-open" : ""}`}
        aria-label="Lists and views"
      >
        <div className="sidebar-brand">
          <div className="brand-mark">
            <span className="brand-dot" aria-hidden="true" />
            <span>Folio</span>
          </div>
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={onCloseMobile}
            aria-label="Close navigation"
          >
            <X size={18} strokeWidth={1.6} />
          </button>
        </div>

        <nav aria-label="Primary views" className="nav-section">
          {BUILTIN_VIEWS.map((item) => {
            const Icon = item.icon;
            const isCurrent =
              selection.kind === "view" && selection.view === item.id;
            const count = counts[item.id];
            const showOverdue = item.id === "today" && counts.todayOverdue > 0;

            return (
              <button
                key={item.id}
                type="button"
                className="nav-item"
                aria-current={isCurrent ? "page" : undefined}
                onClick={() => handleSelect({ kind: "view", view: item.id })}
              >
                <Icon
                  size={15}
                  strokeWidth={1.6}
                  className="nav-item-icon"
                  aria-hidden="true"
                />
                <span className="nav-item-label">{item.label}</span>
                {count > 0 ? (
                  <span
                    className={`nav-item-count${showOverdue ? " is-overdue" : ""}`}
                  >
                    {count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="nav-divider" role="separator" />

        <div className="nav-section-header">
          <span className="nav-section-label">Lists</span>
          <button
            type="button"
            className="nav-icon-btn"
            onClick={() => setAddingList((v) => !v)}
            aria-label="New list"
            title="New list"
          >
            <Plus size={14} strokeWidth={1.6} />
          </button>
        </div>

        <nav aria-label="Task lists" className="nav-section">
          {lists.map((list) => {
            const isCurrent =
              selection.kind === "list" && selection.listId === list.id;
            const count = counts.byList[list.id] ?? 0;
            const canDelete = list.id !== INBOX_LIST_ID;

            return (
              <div key={list.id} className="nav-item-wrap">
                <button
                  type="button"
                  className={`nav-item${canDelete ? " has-delete" : ""}`}
                  aria-current={isCurrent ? "page" : undefined}
                  onClick={() => handleSelect({ kind: "list", listId: list.id })}
                >
                  <span
                    className="list-dot"
                    style={{ backgroundColor: list.color }}
                    aria-hidden="true"
                  />
                  <span className="nav-item-label">{list.name}</span>
                  {count > 0 ? (
                    <span className="nav-item-count">{count}</span>
                  ) : null}
                </button>
                {canDelete ? (
                  <button
                    type="button"
                    className="nav-item-delete"
                    onClick={() => onDeleteList(list.id, list.name)}
                    aria-label={`Delete list “${list.name}”`}
                    title="Delete list"
                  >
                    <Trash2 size={13} strokeWidth={1.6} />
                  </button>
                ) : null}
              </div>
            );
          })}

          {addingList ? (
            <form className="new-list-form" onSubmit={handleCreateList}>
              <input
                type="text"
                className="new-list-input"
                value={newListName}
                maxLength={60}
                autoFocus
                placeholder="List name"
                aria-label="New list name"
                onChange={(e) => setNewListName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setAddingList(false);
                    setNewListName("");
                  }
                }}
              />
              <button
                type="submit"
                className="quiet-btn"
                disabled={newListName.trim().length === 0}
              >
                Add
              </button>
            </form>
          ) : null}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="footer-btn"
            onClick={onCycleTheme}
            aria-label={`Theme: ${themeLabel}. Switch theme`}
            title={`Theme: ${themeLabel} (click to switch)`}
          >
            <ThemeIcon size={14} strokeWidth={1.6} aria-hidden="true" />
            <span>{themeLabel}</span>
          </button>

          <div className="sidebar-footer-group">
            <button
              type="button"
              className="footer-btn"
              onClick={onExportJson}
              aria-label="Export JSON backup"
              title="Export JSON backup"
            >
              <Download size={14} strokeWidth={1.6} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="footer-btn"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Import JSON backup"
              title="Import JSON backup"
            >
              <Upload size={14} strokeWidth={1.6} aria-hidden="true" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={handleFileChange}
              aria-hidden="true"
              tabIndex={-1}
            />
            <button
              type="button"
              className="footer-btn"
              onClick={onOpenShortcuts}
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (?)"
            >
              <Keyboard size={14} strokeWidth={1.6} aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
