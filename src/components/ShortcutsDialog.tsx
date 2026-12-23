import { useEffect, useRef } from "react";
import { X } from "lucide-react";

interface ShortcutsDialogProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS: Array<{ label: string; keys: string[] }> = [
  { label: "New task", keys: ["N"] },
  { label: "Search tasks", keys: ["/"] },
  { label: "Move selection", keys: ["↑", "↓"] },
  { label: "Complete or reopen task", keys: ["Space", "X"] },
  { label: "Edit selected task inline", keys: ["E"] },
  { label: "Delete selected task", keys: ["Del"] },
  { label: "Reorder selected task", keys: ["Alt", "↑ / ↓"] },
  { label: "Undo / Redo", keys: ["Ctrl/⌘", "Z"] },
  { label: "Switch views (Today / Upcoming / All / Done)", keys: ["1–4"] },
  { label: "Show or hide shortcuts", keys: ["?"] },
];

export function ShortcutsDialog({ open, onClose }: ShortcutsDialogProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="dialog-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="shortcuts-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-dialog-title"
      >
        <div className="dialog-header">
          <h2 id="shortcuts-dialog-title" className="dialog-title">
            Keyboard shortcuts
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            className="nav-icon-btn"
            onClick={onClose}
            aria-label="Close shortcuts"
          >
            <X size={16} strokeWidth={1.6} />
          </button>
        </div>

        <ul className="shortcuts-list">
          {SHORTCUTS.map((item) => (
            <li key={item.label} className="shortcut-row">
              <span>{item.label}</span>
              <span className="shortcut-keys">
                {item.keys.map((k) => (
                  <kbd key={k}>{k}</kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
