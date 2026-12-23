let sequence = 0;

export function createId(prefix = "t"): string {
  sequence += 1;
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${sequence.toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}
