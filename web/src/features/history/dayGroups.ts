import type { HistoryItem } from '../../api/queries';
import { toBusinessDate } from '../../lib/dates';

export type DayGroup<T> = {
  // Istanbul calendar day, yyyy-MM-dd.
  day: string;
  items: T[];
};

/**
 * Consecutive items on the same Istanbul day form one group, in list order.
 * Cursor pages are appended to the flat list first, so a day cut by a page boundary stays one group.
 */
export function groupByDay<T extends { createdAt: string }>(items: T[]): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];
  for (const item of items) {
    const day = toBusinessDate(new Date(item.createdAt));
    const last = groups.at(-1);
    if (last && last.day === day) last.items.push(item);
    else groups.push({ day, items: [item] });
  }
  return groups;
}

/**
 * The account's balance at the end of the day: balanceAfter of the day's latest completed entry.
 * Only right when the group holds all of the day's completed entries; the caller decides that.
 */
export function endOfDayBalance(items: HistoryItem[]): number | null {
  let latest: HistoryItem | null = null;
  for (const item of items) {
    if (item.status !== 'Completed' || item.balanceAfter === null) continue;
    if (!latest || Date.parse(item.createdAt) > Date.parse(latest.createdAt)) latest = item;
  }
  return latest?.balanceAfter ?? null;
}
