import { describe, expect, it } from "vitest";
import { parseNaturalDate } from "../lib/dateParser";

// Fixed reference date: Wednesday, December 23, 2026
const REF_NOW = new Date(2026, 11, 23, 10, 0, 0);

describe("parseNaturalDate", () => {
  it("parses 'today' and strips it from title", () => {
    const res = parseNaturalDate("Water the ficus today", REF_NOW);
    expect(res).not.toBeNull();
    expect(res?.dueDate).toBe("2026-12-23");
    expect(res?.dueTime).toBeNull();
    expect(res?.cleanTitle).toBe("Water the ficus");
  });

  it("parses 'tomorrow' with a time", () => {
    const res = parseNaturalDate("Reply to Maya tomorrow 2:30pm", REF_NOW);
    expect(res).not.toBeNull();
    expect(res?.dueDate).toBe("2026-12-24");
    expect(res?.dueTime).toBe("14:30");
    expect(res?.cleanTitle).toBe("Reply to Maya");
  });

  it("parses weekday + time ('fri 3pm')", () => {
    const res = parseNaturalDate("Send contract fri 3pm", REF_NOW);
    expect(res).not.toBeNull();
    expect(res?.dueDate).toBe("2026-12-25");
    expect(res?.dueTime).toBe("15:00");
    expect(res?.cleanTitle).toBe("Send contract");
  });

  it("parses 'in 3 days' and strips connector", () => {
    const res = parseNaturalDate("Follow up on retainer in 3 days", REF_NOW);
    expect(res).not.toBeNull();
    expect(res?.dueDate).toBe("2026-12-26");
    expect(res?.cleanTitle).toBe("Follow up on retainer");
  });

  it("parses month + day rolling into next year if in the past", () => {
    const res = parseNaturalDate("Submit Q1 estimate jan 5 9am", REF_NOW);
    expect(res).not.toBeNull();
    expect(res?.dueDate).toBe("2027-01-05");
    expect(res?.dueTime).toBe("09:00");
    expect(res?.cleanTitle).toBe("Submit Q1 estimate");
  });

  it("parses ISO date and keeps original text if date is the entire title", () => {
    const res = parseNaturalDate("2026-12-31", REF_NOW);
    expect(res).not.toBeNull();
    expect(res?.dueDate).toBe("2026-12-31");
    expect(res?.cleanTitle).toBe("2026-12-31");
  });

  it("returns null for ordinary task titles with numbers like invoice #204", () => {
    const res = parseNaturalDate("Reply to Maya re: invoice #204", REF_NOW);
    expect(res).toBeNull();
  });
});
