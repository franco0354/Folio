import { AlertCircle } from "lucide-react";
import type { StorageIssue } from "../types/task";

interface StorageBannerProps {
  issue: StorageIssue | null;
  onExport: () => void;
  onRetry: () => void;
  onReset: () => void;
}

export function StorageBanner({
  issue,
  onExport,
  onRetry,
  onReset,
}: StorageBannerProps) {
  if (!issue) return null;

  return (
    <div className="storage-banner" role="alert">
      <div className="storage-banner-copy">
        <AlertCircle
          size={16}
          strokeWidth={1.6}
          className="storage-banner-icon"
          aria-hidden="true"
        />
        <span>{issue.message}</span>
      </div>

      <div className="storage-banner-actions">
        <button type="button" className="banner-action-btn" onClick={onExport}>
          Export JSON
        </button>
        {issue.kind === "read-corrupt" ? (
          <button type="button" className="banner-action-btn" onClick={onReset}>
            Reset storage
          </button>
        ) : (
          <button type="button" className="banner-action-btn" onClick={onRetry}>
            Retry save
          </button>
        )}
      </div>
    </div>
  );
}
