const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
export const OVERDUE_APPROVAL_MS = 3 * 60 * 1000;

/**
 * Formats elapsed time since `createdAtIso` as mm:ss (e.g. "02:14").
 */
export function formatWaitDuration(createdAtIso: string, nowMs: number): string {
  const startMs = Date.parse(createdAtIso);
  if (Number.isNaN(startMs)) return "00:00";
  const elapsedSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const mins = Math.floor(elapsedSec / 60);
  const secs = elapsedSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

/**
 * Returns true if an order is still awaiting waiter approval past 3 minutes.
 */
export function isOrderApprovalOverdue(
  createdAtIso: string,
  status: string,
  nowMs: number
): boolean {
  if (status !== "awaiting_approval") return false;
  const startMs = Date.parse(createdAtIso);
  if (Number.isNaN(startMs)) return false;
  return nowMs - startMs >= OVERDUE_APPROVAL_MS;
}

/**
 * Returns UTC ISO bounds [startIso, endIso) representing the current calendar day in IST (Asia/Kolkata).
 */
export function getIstDayBoundsUtc(reference: Date = new Date()): {
  dateLabel: string;
  startIso: string;
  endIso: string;
} {
  const istMs = reference.getTime() + IST_OFFSET_MS;
  const istDate = new Date(istMs);
  const year = istDate.getUTCFullYear();
  const month = istDate.getUTCMonth();
  const day = istDate.getUTCDate();

  const startUtcMs = Date.UTC(year, month, day) - IST_OFFSET_MS;
  const endUtcMs = startUtcMs + 24 * 60 * 60 * 1000;
  const dateLabel = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  return {
    dateLabel,
    startIso: new Date(startUtcMs).toISOString(),
    endIso: new Date(endUtcMs).toISOString(),
  };
}
