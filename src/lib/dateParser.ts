import { toLocalDateKey } from "./dateUtils";

export interface ParsedDateResult {
  dueDate: string; // YYYY-MM-DD
  dueTime: string | null; // HH:mm
  matchedText: string;
  cleanTitle: string;
}

const WEEKDAY_MAP: Record<string, number> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
};

const MONTH_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

const TIME_PATTERN =
  /(?:(?:\bat\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b|(?:\bat\s+)(\d{1,2}):(\d{2})\b|\b(\d{1,2}):(\d{2})\b|\b(?:at\s+)?(noon|midnight|eod)\b)/i;

const ISO_DATE_RE = /\b(\d{4})-(\d{2})-(\d{2})\b/i;
const SLASH_DATE_RE = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/i;
const MONTH_DAY_RE =
  /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b/i;
const DAY_MONTH_RE =
  /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:,?\s+(\d{4}))?\b/i;
const IN_DURATION_RE = /\bin\s+(\d{1,3})\s+(day|days|week|weeks|month|months)\b/i;
const NEXT_WEEK_RE = /\bnext\s+week\b/i;
const RELATIVE_DAY_RE = /\b(today|tod|tomorrow|tmr|tmrw|yesterday)\b/i;
const WEEKDAY_RE =
  /\b(?:(next|this)\s+)?(sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs?(?:day)?)?|fri(?:day)?|sat(?:urday)?)\b/i;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function parseTimeToken(match: RegExpExecArray): string | null {
  if (match[1] !== undefined && match[3] !== undefined) {
    let hour = Number(match[1]);
    const minute = match[2] ? Number(match[2]) : 0;
    const period = match[3].toLowerCase();
    if (hour < 1 || hour > 12 || minute > 59) return null;
    if (period === "pm" && hour !== 12) hour += 12;
    if (period === "am" && hour === 12) hour = 0;
    return `${pad2(hour)}:${pad2(minute)}`;
  }

  const h24Str = match[4] ?? match[6];
  const m24Str = match[5] ?? match[7];
  if (h24Str !== undefined && m24Str !== undefined) {
    const hour = Number(h24Str);
    const minute = Number(m24Str);
    if (hour < 0 || hour > 23 || minute > 59) return null;
    return `${pad2(hour)}:${pad2(minute)}`;
  }

  const keyword = match[8]?.toLowerCase();
  if (keyword === "noon") return "12:00";
  if (keyword === "midnight") return "00:00";
  if (keyword === "eod") return "17:00";

  return null;
}

function makeCleanTitle(input: string, spans: Array<[number, number]>): string {
  const sorted = [...spans].sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const [start, end] of sorted) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) {
      last[1] = Math.max(last[1], end);
    } else {
      merged.push([start, end]);
    }
  }

  let result = "";
  let cursor = 0;
  for (const [start, end] of merged) {
    result += input.slice(cursor, start);
    cursor = end;
  }
  result += input.slice(cursor);

  const cleaned = result
    .replace(/\s+(?:on|by|at|for)\s*$/i, "")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s,–—-]+|[\s,–—-]+$/g, "")
    .trim();

  return cleaned || input.trim();
}

function buildValidDate(year: number, monthIndex: number, day: number): Date | null {
  const d = new Date(year, monthIndex, day);
  if (d.getFullYear() !== year || d.getMonth() !== monthIndex || d.getDate() !== day) {
    return null;
  }
  return d;
}

function resolveFutureDate(now: Date, monthIndex: number, day: number, explicitYear?: number): Date | null {
  const baseYear = explicitYear ?? now.getFullYear();
  const candidate = buildValidDate(baseYear, monthIndex, day);
  if (!candidate) return null;
  if (explicitYear !== undefined) return candidate;

  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (candidate < todayMidnight) {
    return buildValidDate(baseYear + 1, monthIndex, day);
  }
  return candidate;
}

/**
 * Extracts a natural-language due date (and optional time) from a task input string.
 * Supports: "today", "tomorrow", "fri 3pm", "next monday 9:30am", "in 3 days",
 * "dec 28", "12/28", "2026-12-31", "next week", or standalone times like "4pm".
 */
export function parseNaturalDate(
  input: string,
  now: Date = new Date()
): ParsedDateResult | null {
  if (!input || input.trim().length < 2) return null;

  let resolvedDate: Date | null = null;
  let dueTime: string | null = null;
  const spans: Array<[number, number]> = [];
  const matchedParts: string[] = [];

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const isoMatch = ISO_DATE_RE.exec(input);
  if (isoMatch) {
    const d = buildValidDate(
      Number(isoMatch[1]),
      Number(isoMatch[2]) - 1,
      Number(isoMatch[3])
    );
    if (d) {
      resolvedDate = d;
      spans.push([isoMatch.index, isoMatch.index + isoMatch[0].length]);
      matchedParts.push(isoMatch[0]);
    }
  }

  if (!resolvedDate) {
    const monthDayMatch = MONTH_DAY_RE.exec(input);
    if (monthDayMatch && monthDayMatch[1] && monthDayMatch[2]) {
      const mIdx = MONTH_MAP[monthDayMatch[1].toLowerCase()];
      const dayNum = Number(monthDayMatch[2]);
      const yearNum = monthDayMatch[3] ? Number(monthDayMatch[3]) : undefined;
      if (mIdx !== undefined) {
        const d = resolveFutureDate(today, mIdx, dayNum, yearNum);
        if (d) {
          resolvedDate = d;
          spans.push([monthDayMatch.index, monthDayMatch.index + monthDayMatch[0].length]);
          matchedParts.push(monthDayMatch[0]);
        }
      }
    }
  }

  if (!resolvedDate) {
    const dayMonthMatch = DAY_MONTH_RE.exec(input);
    if (dayMonthMatch && dayMonthMatch[1] && dayMonthMatch[2]) {
      const dayNum = Number(dayMonthMatch[1]);
      const mIdx = MONTH_MAP[dayMonthMatch[2].toLowerCase()];
      const yearNum = dayMonthMatch[3] ? Number(dayMonthMatch[3]) : undefined;
      if (mIdx !== undefined) {
        const d = resolveFutureDate(today, mIdx, dayNum, yearNum);
        if (d) {
          resolvedDate = d;
          spans.push([dayMonthMatch.index, dayMonthMatch.index + dayMonthMatch[0].length]);
          matchedParts.push(dayMonthMatch[0]);
        }
      }
    }
  }

  if (!resolvedDate) {
    const slashMatch = SLASH_DATE_RE.exec(input);
    if (slashMatch && slashMatch[1] && slashMatch[2]) {
      const monthNum = Number(slashMatch[1]);
      const dayNum = Number(slashMatch[2]);
      let yearNum: number | undefined;
      if (slashMatch[3]) {
        const rawYear = Number(slashMatch[3]);
        yearNum = rawYear < 100 ? 2000 + rawYear : rawYear;
      }
      if (monthNum >= 1 && monthNum <= 12 && dayNum >= 1 && dayNum <= 31) {
        const d = resolveFutureDate(today, monthNum - 1, dayNum, yearNum);
        if (d) {
          resolvedDate = d;
          spans.push([slashMatch.index, slashMatch.index + slashMatch[0].length]);
          matchedParts.push(slashMatch[0]);
        }
      }
    }
  }

  if (!resolvedDate) {
    const inMatch = IN_DURATION_RE.exec(input);
    if (inMatch && inMatch[1] && inMatch[2]) {
      const amount = Number(inMatch[1]);
      const unit = inMatch[2].toLowerCase();
      const d = new Date(today);
      if (unit.startsWith("day")) {
        d.setDate(d.getDate() + amount);
      } else if (unit.startsWith("week")) {
        d.setDate(d.getDate() + amount * 7);
      } else if (unit.startsWith("month")) {
        d.setMonth(d.getMonth() + amount);
      }
      resolvedDate = d;
      spans.push([inMatch.index, inMatch.index + inMatch[0].length]);
      matchedParts.push(inMatch[0]);
    }
  }

  if (!resolvedDate) {
    const nextWeekMatch = NEXT_WEEK_RE.exec(input);
    if (nextWeekMatch) {
      const d = new Date(today);
      const dayOfWeek = d.getDay();
      // Next Monday
      const daysUntilMonday = ((8 - dayOfWeek) % 7) || 7;
      d.setDate(d.getDate() + daysUntilMonday);
      resolvedDate = d;
      spans.push([nextWeekMatch.index, nextWeekMatch.index + nextWeekMatch[0].length]);
      matchedParts.push(nextWeekMatch[0]);
    }
  }

  if (!resolvedDate) {
    const relMatch = RELATIVE_DAY_RE.exec(input);
    if (relMatch && relMatch[1]) {
      const token = relMatch[1].toLowerCase();
      const d = new Date(today);
      if (token === "tomorrow" || token === "tmr" || token === "tmrw") {
        d.setDate(d.getDate() + 1);
      } else if (token === "yesterday") {
        d.setDate(d.getDate() - 1);
      }
      resolvedDate = d;
      spans.push([relMatch.index, relMatch.index + relMatch[0].length]);
      matchedParts.push(relMatch[0]);
    }
  }

  if (!resolvedDate) {
    const wdMatch = WEEKDAY_RE.exec(input);
    if (wdMatch && wdMatch[2]) {
      const modifier = wdMatch[1]?.toLowerCase();
      const targetDay = WEEKDAY_MAP[wdMatch[2].toLowerCase()];
      if (targetDay !== undefined) {
        const d = new Date(today);
        let delta = (targetDay - d.getDay() + 7) % 7;
        if (modifier === "next") {
          delta = delta === 0 ? 7 : delta + 7;
        } else if (delta === 0) {
          delta = 7;
        }
        d.setDate(d.getDate() + delta);
        resolvedDate = d;
        spans.push([wdMatch.index, wdMatch.index + wdMatch[0].length]);
        matchedParts.push(wdMatch[0]);
      }
    }
  }

  // Match optional time token (avoid matching inside already-matched date span)
  const timeMatch = TIME_PATTERN.exec(input);
  if (timeMatch) {
    const tStart = timeMatch.index;
    const tEnd = tStart + timeMatch[0].length;
    const overlapsDate = spans.some(([s, e]) => tStart < e && tEnd > s);
    if (!overlapsDate) {
      const parsedTime = parseTimeToken(timeMatch);
      if (parsedTime) {
        dueTime = parsedTime;
        spans.push([tStart, tEnd]);
        matchedParts.push(timeMatch[0]);
        if (!resolvedDate) {
          resolvedDate = new Date(today);
        }
      }
    }
  }

  if (!resolvedDate) return null;

  // Also absorb a preceding connector ("on ", "by ", "due ") directly before the earliest span
  const earliest = Math.min(...spans.map((s) => s[0]));
  const prefixSlice = input.slice(0, earliest);
  const prepMatch = /(?:^|\s)(on|by|due)\s+$/i.exec(prefixSlice);
  if (prepMatch) {
    const prepWord = prepMatch[1];
    if (prepWord) {
      const prepStart = earliest - prepWord.length - 1;
      if (prepStart >= 0) {
        spans.push([prepStart, earliest]);
      }
    }
  }

  return {
    dueDate: toLocalDateKey(resolvedDate),
    dueTime,
    matchedText: matchedParts.join(" "),
    cleanTitle: makeCleanTitle(input, spans),
  };
}
