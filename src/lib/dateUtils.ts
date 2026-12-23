const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTodayKey(now: Date = new Date()): string {
  return toLocalDateKey(now);
}

export function addDaysToKey(dateKey: string, deltaDays: number): string {
  const parsed = parseDateKey(dateKey);
  if (!parsed) return dateKey;
  parsed.setDate(parsed.getDate() + deltaDays);
  return toLocalDateKey(parsed);
}

export function parseDateKey(dateKey: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

export function diffDays(dateKeyA: string, dateKeyB: string): number {
  const a = parseDateKey(dateKeyA);
  const b = parseDateKey(dateKeyB);
  if (!a || !b) return 0;
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcA - utcB) / 86_400_000);
}

export function isOverdue(dueDate: string | null, todayKey: string): boolean {
  if (!dueDate) return false;
  return dueDate < todayKey;
}

export function isDueToday(dueDate: string | null, todayKey: string): boolean {
  return dueDate === todayKey;
}

export function formatTime24To12(time24: string | null): string {
  if (!time24) return "";
  const match = /^(\d{2}):(\d{2})$/.exec(time24);
  if (!match) return "";
  const rawHour = Number(match[1]);
  const minute = Number(match[2]);
  const period = rawHour >= 12 ? "PM" : "AM";
  const hour12 = rawHour % 12 === 0 ? 12 : rawHour % 12;
  return minute === 0
    ? `${hour12} ${period}`
    : `${hour12}:${String(minute).padStart(2, "0")} ${period}`;
}

export function formatDueLabel(
  dueDate: string | null,
  dueTime: string | null,
  todayKey: string
): string {
  if (!dueDate) return "";
  const date = parseDateKey(dueDate);
  if (!date) return dueDate;

  const delta = diffDays(dueDate, todayKey);
  const timeStr = formatTime24To12(dueTime);

  let dayPart: string;
  if (delta === 0) {
    dayPart = "Today";
  } else if (delta === 1) {
    dayPart = "Tomorrow";
  } else if (delta === -1) {
    dayPart = "Yesterday";
  } else if (delta > 1 && delta <= 6) {
    dayPart = `${WEEKDAYS_SHORT[date.getDay()]}, ${MONTHS_SHORT[date.getMonth()]} ${date.getDate()}`;
  } else {
    const todayDate = parseDateKey(todayKey);
    const sameYear = todayDate ? todayDate.getFullYear() === date.getFullYear() : true;
    dayPart = sameYear
      ? `${MONTHS_SHORT[date.getMonth()]} ${date.getDate()}`
      : `${MONTHS_SHORT[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
  }

  return timeStr ? `${dayPart} · ${timeStr}` : dayPart;
}

export function formatHeaderDate(todayKey: string): string {
  const date = parseDateKey(todayKey);
  if (!date) return todayKey;
  return `${WEEKDAYS_SHORT[date.getDay()]}, ${MONTHS_SHORT[date.getMonth()]} ${date.getDate()}`;
}

export function formatUpcomingGroupTitle(dueDate: string, todayKey: string): string {
  const date = parseDateKey(dueDate);
  if (!date) return dueDate;
  const delta = diffDays(dueDate, todayKey);
  const formatted = `${WEEKDAYS_SHORT[date.getDay()]}, ${MONTHS_SHORT[date.getMonth()]} ${date.getDate()}`;
  if (delta === 1) return `Tomorrow · ${formatted}`;
  return formatted;
}
