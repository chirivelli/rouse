import type { TaskItem } from '../types/task';

const DAY_MS = 24 * 60 * 60 * 1000;
const EVENING_HOUR = 18;

export function effectiveTime(task: TaskItem): number | undefined {
  return task.snoozedUntil ?? task.dueAt;
}

export function startOfDay(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

const byTime = (a: TaskItem, b: TaskItem) =>
  (effectiveTime(a) ?? 0) - (effectiveTime(b) ?? 0);

export function selectToday(tasks: TaskItem[], nowMs: number) {
  const dayStart = startOfDay(nowMs);
  const dayEnd = dayStart + DAY_MS;

  const overdue: TaskItem[] = [];
  const morning: TaskItem[] = [];
  const afternoon: TaskItem[] = [];
  const evening: TaskItem[] = [];
  const night: TaskItem[] = [];

  for (const t of tasks) {
    if (t.completed || t.deletedAt) continue;
    const time = effectiveTime(t);
    if (!time || time >= dayEnd) continue;
    if (time < nowMs) {
      overdue.push(t);
      continue;
    }
    const hour = new Date(time).getHours();
    if (hour >= 5 && hour < 12) morning.push(t);
    else if (hour >= 12 && hour < 17) afternoon.push(t);
    else if (hour >= 17 && hour < 21) evening.push(t);
    else night.push(t);
  }

  overdue.sort(byTime);
  morning.sort(byTime);
  afternoon.sort(byTime);
  evening.sort(byTime);
  night.sort(byTime);
  return { overdue, morning, afternoon, evening, night };
}

export interface DayGroup {
  key: number;
  dayNum: number;
  label: string;
  items: TaskItem[];
}

export function selectUpcoming(tasks: TaskItem[], nowMs: number): DayGroup[] {
  const tomorrowStart = startOfDay(nowMs) + DAY_MS;
  const map = new Map<number, TaskItem[]>();

  for (const t of tasks) {
    if (t.completed || t.deletedAt) continue;
    const time = effectiveTime(t);
    if (!time || time < tomorrowStart) continue;
    const key = startOfDay(time);
    const list = map.get(key) ?? [];
    list.push(t);
    map.set(key, list);
  }

  return [...map.entries()]
    .sort(([a], [b]) => a - b)
    .map(([key, items]) => {
      const date = new Date(key);
      const diff = Math.round((key - startOfDay(nowMs)) / DAY_MS);
      const label =
        diff === 1
          ? 'Tomorrow'
          : diff < 7
            ? date.toLocaleDateString([], { weekday: 'long' })
            : date.toLocaleDateString([], { weekday: 'short', month: 'short' });
      return { key, dayNum: date.getDate(), label, items: items.sort(byTime) };
    });
}

export function selectInbox(tasks: TaskItem[]): TaskItem[] {
  return tasks
    .filter(
      (t) =>
        !t.completed &&
        !t.deletedAt &&
        !t.projectId &&
        !t.areaId &&
        !effectiveTime(t)
    )
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function selectAnytime(tasks: TaskItem[]): TaskItem[] {
  return tasks
    .filter((t) => !t.completed && !t.deletedAt && !effectiveTime(t))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function selectTomorrow(tasks: TaskItem[], nowMs: number): TaskItem[] {
  const tomorrowStart = startOfDay(nowMs) + DAY_MS;
  const tomorrowEnd = tomorrowStart + DAY_MS;
  return tasks
    .filter((t) => {
      if (t.completed || t.deletedAt) return false;
      const time = effectiveTime(t);
      return Boolean(time && time >= tomorrowStart && time < tomorrowEnd);
    })
    .sort(byTime);
}

export function selectAllOpen(tasks: TaskItem[]): TaskItem[] {
  return tasks
    .filter((t) => !t.completed && !t.deletedAt)
    .sort((a, b) => {
      const ta = effectiveTime(a);
      const tb = effectiveTime(b);
      if (ta && tb) return ta - tb;
      if (ta) return -1;
      if (tb) return 1;
      return b.createdAt - a.createdAt;
    });
}

export function areaOpenCount(tasks: TaskItem[], areaId: string): number {
  let count = 0;
  for (const t of tasks) {
    if (!t.completed && !t.deletedAt && t.areaId === areaId) count += 1;
  }
  return count;
}

export function projectProgress(
  tasks: TaskItem[],
  projectId: string
): { total: number; done: number; open: number; ratio: number } {
  let total = 0;
  let done = 0;
  for (const t of tasks) {
    if (t.deletedAt) continue;
    if (t.projectId === projectId) {
      total += 1;
      if (t.completed) done += 1;
    }
  }
  return {
    total,
    done,
    open: total - done,
    ratio: total > 0 ? done / total : 0,
  };
}

export function selectLogbook(tasks: TaskItem[]): TaskItem[] {
  return tasks
    .filter((t) => t.completed && !t.deletedAt)
    .sort((a, b) => (b.completedAt ?? b.createdAt) - (a.completedAt ?? a.createdAt));
}

export function selectCompletedByDay(tasks: TaskItem[], nowMs: number): DayGroup[] {
  const todayStart = startOfDay(nowMs);
  const map = new Map<number, TaskItem[]>();

  for (const t of tasks) {
    if (!t.completed || t.deletedAt) continue;
    const when = t.completedAt ?? t.createdAt;
    const key = startOfDay(when);
    const list = map.get(key) ?? [];
    list.push(t);
    map.set(key, list);
  }

  return [...map.entries()]
    .sort(([a], [b]) => b - a)
    .map(([key, items]) => {
      const date = new Date(key);
      const diff = Math.round((todayStart - key) / DAY_MS);
      const label =
        diff === 0
          ? 'Today'
          : diff === 1
            ? 'Yesterday'
            : diff > 1 && diff < 7
              ? date.toLocaleDateString([], { weekday: 'long' })
              : date.toLocaleDateString([], { weekday: 'short', month: 'short' });
      items.sort((a, b) => (b.completedAt ?? b.createdAt) - (a.completedAt ?? a.createdAt));
      return { key, dayNum: date.getDate(), label, items };
    });
}

export function selectArmed(tasks: TaskItem[]): TaskItem[] {
  return tasks
    .filter((t) => !t.completed && !t.deletedAt && t.alertMode !== 'none' && effectiveTime(t))
    .sort(byTime);
}

export function selectDeleted(tasks: TaskItem[]): TaskItem[] {
  return tasks
    .filter((t) => Boolean(t.deletedAt))
    .sort((a, b) => (b.deletedAt ?? b.createdAt) - (a.deletedAt ?? a.createdAt));
}

export function selectNextAlarm(tasks: TaskItem[], nowMs: number): TaskItem | null {
  return (
    selectArmed(tasks).find(
      (t) => t.alertMode === 'alarm' && (effectiveTime(t) ?? 0) >= nowMs - 60_000
    ) ?? null
  );
}
