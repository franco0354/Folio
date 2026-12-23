import { X } from "lucide-react";
import type { ToastItem } from "../types/task";

interface ToastRegionProps {
  toasts: ToastItem[];
  onUndo: () => void;
  onDismiss: (id: string) => void;
}

export function ToastRegion({ toasts, onUndo, onDismiss }: ToastRegionProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="toast-region"
      role="status"
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((toast) => (
        <div key={toast.id} className="toast-item">
          <span className="toast-message">{toast.message}</span>
          <div className="toast-actions">
            {toast.canUndo ? (
              <button
                type="button"
                className="toast-undo-btn"
                onClick={() => {
                  onUndo();
                  onDismiss(toast.id);
                }}
              >
                Undo
              </button>
            ) : null}
            <button
              type="button"
              className="toast-dismiss-btn"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
            >
              <X size={14} strokeWidth={1.6} />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
