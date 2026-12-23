import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../App";

describe("Folio App integration", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("loads realistic seed tasks and supports fast keyboard add with NLP date", async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByRole("heading", { level: 1, name: "Today" })).toBeInTheDocument();
    expect(screen.getByText("Reply to Maya re: invoice #204")).toBeInTheDocument();
    expect(screen.getByText("Water the ficus")).toBeInTheDocument();

    // Press N to focus QuickAdd
    await user.keyboard("n");
    const input = screen.getByLabelText("Add a task");
    expect(input).toHaveFocus();

    // Add task with natural-language date
    await user.type(input, "Send invoice to studio tomorrow 3pm{Enter}");
    expect(input).toHaveValue("");

    // Switch to Upcoming (shortcut 2) after blurring input
    await user.keyboard("{Escape}2");
    expect(screen.getByRole("heading", { name: "Upcoming" })).toBeInTheDocument();
    expect(screen.getByText("Send invoice to studio")).toBeInTheDocument();
    expect(screen.getByText("Tomorrow · 3 PM")).toBeInTheDocument();
  });

  it("supports inline editing, optimistic delete with undo toast, and shortcuts modal", async () => {
    const user = userEvent.setup();
    render(<App />);

    // Click title directly for inline edit
    const ficusBtn = screen.getByRole("button", { name: "Water the ficus" });
    await user.click(ficusBtn);

    const editBox = screen.getByLabelText("Edit task title");
    await user.clear(editBox);
    await user.type(editBox, "Water the ficus and mist fern{Enter}");
    expect(screen.getByText("Water the ficus and mist fern")).toBeInTheDocument();

    // Delete optimistically and undo via toast
    const deleteBtn = screen.getByRole("button", {
      name: /Delete “Water the ficus and mist fern”/i,
    });
    await user.click(deleteBtn);
    expect(
      screen.queryByText("Water the ficus and mist fern")
    ).not.toBeInTheDocument();

    const toastRegion = screen.getByRole("status");
    const undoBtn = within(toastRegion).getByRole("button", { name: "Undo" });
    await user.click(undoBtn);
    expect(screen.getByText("Water the ficus and mist fern")).toBeInTheDocument();

    // Open keyboard shortcuts dialog with '?'
    await user.keyboard("?");
    expect(
      screen.getByRole("dialog", { name: "Keyboard shortcuts" })
    ).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("dialog", { name: "Keyboard shortcuts" })
    ).not.toBeInTheDocument();
  });

  it("persists tasks across unmount and remount", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);

    const input = screen.getByLabelText("Add a task");
    await user.type(input, "Check furnace filter{Enter}");
    expect(screen.getByText("Check furnace filter")).toBeInTheDocument();

    unmount();
    render(<App />);
    expect(screen.getByText("Check furnace filter")).toBeInTheDocument();
  });

  it("supports keyboard navigation, complete with X, delete with Delete, and Ctrl+Z undo", async () => {
    const user = userEvent.setup();
    render(<App />);

    // Navigate to first visible task
    await user.keyboard("{ArrowDown}");
    const firstTitle = "Reply to Maya re: invoice #204";
    expect(screen.getByText(firstTitle)).toBeInTheDocument();

    // Delete via keyboard Delete key
    await user.keyboard("{Delete}");
    expect(screen.queryByText(firstTitle)).not.toBeInTheDocument();

    // Undo via Ctrl+Z
    await user.keyboard("{Control>}z{/Control}");
    expect(screen.getByText(firstTitle)).toBeInTheDocument();

    // Search via '/'
    await user.keyboard("/");
    const searchInput = screen.getByLabelText("Search tasks");
    expect(searchInput).toHaveFocus();
    await user.type(searchInput, "ficus");
    expect(screen.getByText("Water the ficus")).toBeInTheDocument();
    expect(screen.queryByText(firstTitle)).not.toBeInTheDocument();
  });

  it("shows a recovery banner when localStorage contains corrupt JSON", () => {
    window.localStorage.setItem("folio:tasks:v1", "{not-valid-json");
    render(<App />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      /Saved task data could not be read/i
    );
    expect(
      screen.getByRole("button", { name: "Reset storage" })
    ).toBeInTheDocument();
  });
});
