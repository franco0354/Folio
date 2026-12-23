import { describe, expect, it } from "vitest";
import { DEFAULT_LISTS } from "../lib/seedData";
import {
  computeViewCounts,
  createInitialTaskState,
  selectViewTasks,
  taskReducer,
} from "../state/taskReducer";
import { INBOX_LIST_ID, MAX_TITLE_LENGTH, type Task } from "../types/task";

describe("taskReducer", () => {
  it("adds, updates, completes, deletes, and undoes tasks cleanly", () => {
    let state = createInitialTaskState([], DEFAULT_LISTS);

    state = taskReducer(state, {
      type: "ADD_TASK",
      payload: {
        title: "  Call electrician  ",
        dueDate: "2026-12-23",
        dueTime: "15:00",
        listId: INBOX_LIST_ID,
      },
    });
    expect(state.tasks).toHaveLength(1);
    const added = state.tasks[0]!;
    expect(added.title).toBe("Call electrician");

    // Whitespace-only edit is ignored
    state = taskReducer(state, {
      type: "UPDATE_TASK",
      payload: { id: added.id, patch: { title: "    " } },
    });
    expect(state.tasks[0]?.title).toBe("Call electrician");

    // Toggle complete
    state = taskReducer(state, {
      type: "TOGGLE_TASK",
      payload: { id: added.id, now: 1_700_000_000_000 },
    });
    expect(state.tasks[0]?.completed).toBe(true);

    // Delete
    state = taskReducer(state, {
      type: "DELETE_TASK",
      payload: { id: added.id },
    });
    expect(state.tasks).toHaveLength(0);

    // Undo restores deleted task
    state = taskReducer(state, { type: "UNDO" });
    expect(state.tasks).toHaveLength(1);
    expect(state.tasks[0]?.completed).toBe(true);

    // Redo deletes it again
    state = taskReducer(state, { type: "REDO" });
    expect(state.tasks).toHaveLength(0);
  });

  it("ignores empty or whitespace-only adds and clamps 500+ char titles", () => {
    let state = createInitialTaskState([], DEFAULT_LISTS);
    state = taskReducer(state, {
      type: "ADD_TASK",
      payload: { title: "   ", dueDate: null, dueTime: null, listId: INBOX_LIST_ID },
    });
    expect(state.tasks).toHaveLength(0);

    const longTitle = "a".repeat(650);
    state = taskReducer(state, {
      type: "ADD_TASK",
      payload: { title: longTitle, dueDate: null, dueTime: null, listId: INBOX_LIST_ID },
    });
    expect(state.tasks).toHaveLength(1);
    expect(state.tasks[0]?.title.length).toBe(MAX_TITLE_LENGTH);
  });

  it("reorders tasks cleanly with drag-and-drop and keyboard move", () => {
    let state = createInitialTaskState([], DEFAULT_LISTS);
    for (const title of ["Third", "Second", "First"]) {
      state = taskReducer(state, {
        type: "ADD_TASK",
        payload: { title, dueDate: null, dueTime: null, listId: INBOX_LIST_ID },
      });
    }

    const sorted = [...state.tasks].sort((a, b) => a.order - b.order);
    const ids = sorted.map((t) => t.id);
    expect(sorted.map((t) => t.title)).toEqual(["First", "Second", "Third"]);

    // Move "Third" before "First"
    state = taskReducer(state, {
      type: "REORDER_TASK",
      payload: {
        draggedId: ids[2]!,
        targetId: ids[0]!,
        position: "before",
        visibleOrderIds: ids,
      },
    });
    const afterDrag = [...state.tasks].sort((a, b) => a.order - b.order);
    expect(afterDrag.map((t) => t.title)).toEqual(["Third", "First", "Second"]);

    // Keyboard move "Third" down by 1
    state = taskReducer(state, {
      type: "MOVE_TASK_BY",
      payload: {
        id: afterDrag[0]!.id,
        delta: 1,
        visibleOrderIds: afterDrag.map((t) => t.id),
      },
    });
    const afterMove = [...state.tasks].sort((a, b) => a.order - b.order);
    expect(afterMove.map((t) => t.title)).toEqual(["First", "Third", "Second"]);
  });

  it("handles 1,500 tasks cleanly in selectors and counts", () => {
    const bulk: Task[] = Array.from({ length: 1500 }, (_, i) => ({
      id: `bulk_${i}`,
      title: `Task item #${i + 1}`,
      notes: i % 7 === 0 ? "Quarterly audit" : "",
      completed: i % 5 === 0,
      completedAt: i % 5 === 0 ? 1_700_000_000_000 + i : null,
      dueDate: i % 3 === 0 ? "2026-12-23" : i % 3 === 1 ? "2026-12-26" : null,
      dueTime: null,
      listId: INBOX_LIST_ID,
      order: i * 1000,
      subtasks: [],
      createdAt: 1_700_000_000_000,
      updatedAt: 1_700_000_000_000,
    }));

    const counts = computeViewCounts(bulk, "2026-12-23");
    expect(counts.done).toBe(300);
    expect(counts.all).toBe(1200);

    const selected = selectViewTasks({
      tasks: bulk,
      lists: DEFAULT_LISTS,
      selection: { kind: "view", view: "all" },
      searchQuery: "audit",
      dueFilter: "all",
      todayKey: "2026-12-23",
      settlingIds: new Set(),
    });
    expect(selected.flatActiveIds.length).toBeGreaterThan(0);
    expect(selected.allowManualReorder).toBe(false);
  });
});
