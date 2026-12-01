import type { DndWindow } from './types';

function parseHHMM(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

export function isValidHHMM(value: string): boolean {
  return parseHHMM(value) !== null;
}

export function isWithinDndWindow(nowMs: number, dnd: DndWindow): boolean {
  if (!dnd.enabled) return false;
  const startMin = parseHHMM(dnd.startTime);
  const endMin = parseHHMM(dnd.endTime);
  if (startMin === null || endMin === null || startMin === endMin) {
    return false;
  }

  const date = new Date(nowMs);
  const currentMin = date.getHours() * 60 + date.getMinutes();

  if (startMin < endMin) {
    // Same-day range, e.g. 12:00 - 13:30
    return currentMin >= startMin && currentMin < endMin;
  }
  // Overnight range, e.g. 22:30 - 08:00
  return currentMin >= startMin || currentMin < endMin;
}
