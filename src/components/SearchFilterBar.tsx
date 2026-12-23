import type { RefObject } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import type { DueFilter } from "../types/task";

interface SearchFilterBarProps {
  inputRef: RefObject<HTMLInputElement | null>;
  query: string;
  dueFilter: DueFilter;
  showFilters: boolean;
  onQueryChange: (next: string) => void;
  onDueFilterChange: (next: DueFilter) => void;
  onToggleFilters: () => void;
}

const FILTER_OPTIONS: Array<{ value: DueFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "overdue", label: "Overdue" },
  { value: "today", label: "Due today" },
  { value: "scheduled", label: "Scheduled" },
  { value: "unscheduled", label: "No date" },
];

export function SearchFilterBar({
  inputRef,
  query,
  dueFilter,
  showFilters,
  onQueryChange,
  onDueFilterChange,
  onToggleFilters,
}: SearchFilterBarProps) {
  const filtersVisible = showFilters || dueFilter !== "all";

  return (
    <div className="search-strip">
      <div className="search-bar">
        <Search size={14} strokeWidth={1.6} className="search-icon" aria-hidden="true" />
        <label htmlFor="search-tasks-input" className="sr-only">
          Search tasks
        </label>
        <input
          ref={inputRef}
          id="search-tasks-input"
          type="search"
          className="search-input"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              onQueryChange("");
              inputRef.current?.blur();
            }
          }}
          placeholder="Search tasks…"
          autoComplete="off"
        />
        {query ? (
          <button
            type="button"
            className="nav-icon-btn"
            onClick={() => {
              onQueryChange("");
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
          >
            <X size={13} strokeWidth={1.6} />
          </button>
        ) : (
          <kbd aria-hidden="true">/</kbd>
        )}
        <button
          type="button"
          className={`quiet-btn${filtersVisible ? " is-active" : ""}`}
          aria-pressed={filtersVisible}
          aria-label="Filter by due date"
          title="Filter by due date"
          onClick={onToggleFilters}
        >
          <SlidersHorizontal size={13} strokeWidth={1.6} aria-hidden="true" />
          <span>Filter</span>
        </button>
      </div>

      {filtersVisible ? (
        <div className="filter-row" role="group" aria-label="Due date filter">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className="filter-chip"
              aria-pressed={dueFilter === opt.value}
              onClick={() => onDueFilterChange(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
