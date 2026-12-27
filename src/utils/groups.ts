import { DEFAULT_ALL_DAY_MINUTES, type TaskItem } from '../types/task';

const DAY_MS = 24 * 60 * 60 * 1000;

export function effectiveTime(task: TaskItem): number | undefined {
  return task.snoozedUntil ?? task.dueAt;
}

export function effectiveAlertTime(
  task: TaskItem,
  defaultAllDayMinutes: number = DEFAULT_ALL_DAY_MINUTES
): number | undefined {
  if (task.snoozedUntil) return task.snoozedUntil;
  if (!task.dueAt) return undefined;
  if (task.hasTime === false) {
    const d = new Date(task.dueAt);
    d.setHours(Math.floor(defaultAllDayMinutes / 60), defaultAllDayMinutes % 60, 0, 0);
    return d.getTime();
  }
  return task.dueAt;
}

export function startOfDay(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

const byTime = (a: TaskItem, b: TaskItem) => {
  const aDateOnly = a.hasTime === false;
  const bDateOnly = b.hasTime === false;
  if (aDateOnly && !bDateOnly) return -1;
  if (!aDateOnly && bDateOnly) return 1;
  return (effectiveTime(a) ?? 0) - (effectiveTime(b) ?? 0);
};

function isOpenOrRetained(t: TaskItem, retainIds?: ReadonlySet<string>): boolean {
  if (t.deletedAt) return false;
  return !t.completed || Boolean(retainIds?.has(t.id));
}

export function selectToday(
  tasks: TaskItem[],
  nowMs: number,
  retainIds?: ReadonlySet<string>,
  defaultAllDayMinutes: number = DEFAULT_ALL_DAY_MINUTES
) {
  const nowDate = new Date(nowMs);
  const y = nowDate.getFullYear();
  const m = nowDate.getMonth();
  const d = nowDate.getDate();
  const dayEnd = new Date(y, m, d + 1).getTime();
  const morningStart = new Date(y, m, d, 5).getTime();
  const afternoonStart = new Date(y, m, d, 12).getTime();
  const eveningStart = new Date(y, m, d, 17).getTime();
  const nightStart = new Date(y, m, d, 21).getTime();

  const overdue: TaskItem[] = [];
  const morning: TaskItem[] = [];
  const afternoon: TaskItem[] = [];
  const evening: TaskItem[] = [];
  const night: TaskItem[] = [];

  for (const t of tasks) {
    if (!isOpenOrRetained(t, retainIds)) continue;
    const rawTime = effectiveTime(t);
    if (!rawTime || rawTime >= dayEnd) continue;
    const alertTime =
      !t.snoozedUntil && t.hasTime === false
        ? effectiveAlertTime(t, defaultAllDayMinutes)!
        : rawTime;
    if (alertTime >= dayEnd) continue;
    if (alertTime < nowMs) {
      overdue.push(t);
      continue;
    }
    if (alertTime >= morningStart && alertTime < afternoonStart) morning.push(t);
    else if (alertTime >= afternoonStart && alertTime < eveningStart) afternoon.push(t);
    else if (alertTime >= eveningStart && alertTime < nightStart) evening.push(t);
    else night.push(t);
  }

  if (overdue.length > 1) overdue.sort(byTime);
  if (morning.length > 1) morning.sort(byTime);
  if (afternoon.length > 1) afternoon.sort(byTime);
  if (evening.length > 1) evening.sort(byTime);
  if (night.length > 1) night.sort(byTime);
  return { overdue, morning, afternoon, evening, night };
}

export interface DayGroup {
  key: number;
  dayNum: number;
  label: string;
  items: TaskItem[];
}

export function selectUpcoming(
  tasks: TaskItem[],
  nowMs: number,
  retainIds?: ReadonlySet<string>
): DayGroup[] {
  const tomorrowStart = startOfDay(nowMs) + DAY_MS;
  const map = new Map<number, TaskItem[]>();

  for (const t of tasks) {
    if (!isOpenOrRetained(t, retainIds)) continue;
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

export function selectInbox(
  tasks: TaskItem[],
  retainIds?: ReadonlySet<string>
): TaskItem[] {
  return tasks.filter(
    (t) => isOpenOrRetained(t, retainIds) && !t.listId
  );
}

export function selectTomorrow(
  tasks: TaskItem[],
  nowMs: number,
  retainIds?: ReadonlySet<string>
): TaskItem[] {
  const tomorrowStart = startOfDay(nowMs) + DAY_MS;
  const tomorrowEnd = tomorrowStart + DAY_MS;
  return tasks
    .filter((t) => {
      if (!isOpenOrRetained(t, retainIds)) return false;
      const time = effectiveTime(t);
      return Boolean(time && time >= tomorrowStart && time < tomorrowEnd);
    })
    .sort(byTime);
}

export function selectAllOpen(
  tasks: TaskItem[],
  retainIds?: ReadonlySet<string>
): TaskItem[] {
  return tasks
    .filter((t) => isOpenOrRetained(t, retainIds))
    .sort((a, b) => {
      const ta = effectiveTime(a);
      const tb = effectiveTime(b);
      if (ta && tb) return ta - tb;
      if (ta) return -1;
      if (tb) return 1;
      return a.createdAt - b.createdAt;
    });
}

export function selectCompletedByDay(
  tasks: TaskItem[],
  nowMs: number,
  retainIds?: ReadonlySet<string>
): DayGroup[] {
  const todayStart = startOfDay(nowMs);
  const map = new Map<number, TaskItem[]>();

  for (const t of tasks) {
    if (t.deletedAt) continue;
    if (!t.completed && !retainIds?.has(t.id)) continue;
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

export function selectArmed(
  tasks: TaskItem[],
  retainIds?: ReadonlySet<string>
): TaskItem[] {
  return tasks
    .filter(
      (t) =>
        isOpenOrRetained(t, retainIds) &&
        t.alertMode !== 'none' &&
        effectiveTime(t)
    )
    .sort(byTime);
}

export function selectDeleted(tasks: TaskItem[]): TaskItem[] {
  return tasks
    .filter((t) => Boolean(t.deletedAt))
    .sort((a, b) => (b.deletedAt ?? b.createdAt) - (a.deletedAt ?? a.createdAt));
}

export interface HomeCounts {
  inbox: number;
  today: number;
  upcoming: number;
  completed: number;
  tomorrow: number;
  all: number;
  alarms: number;
  deleted: number;
  byList: Map<string, number>;
  next: TaskItem | null;
}

/** Single-pass computation of all Home screen smart-list counts, per-list counts, and next alarm. */
export function computeHomeCounts(
  tasks: TaskItem[],
  nowMs: number,
  defaultAllDayMinutes: number = DEFAULT_ALL_DAY_MINUTES
): HomeCounts {
  const todayStart = startOfDay(nowMs);
  const tomorrowStart = todayStart + DAY_MS;
  const tomorrowEnd = tomorrowStart + DAY_MS;
  const alarmCutoff = nowMs - 60_000;

  let inbox = 0;
  let today = 0;
  let upcoming = 0;
  let completed = 0;
  let tomorrow = 0;
  let all = 0;
  let alarms = 0;
  let deleted = 0;
  const byList = new Map<string, number>();

  let next: TaskItem | null = null;
  let nextTime = Infinity;

  for (const t of tasks) {
    if (t.deletedAt) {
      deleted += 1;
      continue;
    }
    if (t.completed) {
      completed += 1;
      continue;
    }

    all += 1;
    if (!t.listId) {
      inbox += 1;
    } else {
      byList.set(t.listId, (byList.get(t.listId) ?? 0) + 1);
    }

    const time = effectiveTime(t);
    if (time) {
      if (time < tomorrowStart) {
        const alertTime =
          !t.snoozedUntil && t.hasTime === false
            ? effectiveAlertTime(t, defaultAllDayMinutes)!
            : time;
        if (alertTime < tomorrowStart) {
          today += 1;
        }
      } else {
        upcoming += 1;
        if (time < tomorrowEnd) {
          tomorrow += 1;
        }
      }
      if (t.alertMode !== 'none') {
        alarms += 1;
        if (t.alertMode === 'alarm' && time >= alarmCutoff && time < nextTime) {
          next = t;
          nextTime = time;
        }
      }
    }
  }

  return { inbox, today, upcoming, completed, tomorrow, all, alarms, deleted, byList, next };
}
