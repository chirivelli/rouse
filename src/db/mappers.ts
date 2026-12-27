import {
  DEFAULT_ALL_DAY_MINUTES,
  DEFAULT_SMART_LISTS,
  INITIAL_TASK_SNOOZE_MINUTES,
  type AppSettingsRow,
  type ListRow,
  type NewAppSettingsRow,
  type NewListRow,
  type NewTaskRow,
  type SmartListConfig,
  type TaskRow,
} from './schema';
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type ListItem,
  type TaskItem,
} from '../types/task';

export function listRowToDomain(row: ListRow): ListItem {
  return {
    id: row.id,
    name: row.name,
    notes: row.notes ?? undefined,
    icon: row.icon ?? undefined,
    color: row.color ?? undefined,
    pinned: row.pinned ? true : undefined,
    createdAt: row.createdAt,
  };
}

export function domainToListRow(list: ListItem, sortOrder: number): NewListRow {
  return {
    id: list.id,
    name: list.name,
    notes: list.notes ?? null,
    icon: list.icon ?? null,
    color: list.color ?? null,
    pinned: Boolean(list.pinned),
    sortOrder,
    createdAt: list.createdAt,
  };
}

export function taskRowToDomain(row: TaskRow): TaskItem {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes ?? undefined,
    completed: row.completed,
    completedAt: row.completedAt ?? undefined,
    deletedAt: row.deletedAt ?? undefined,
    createdAt: row.createdAt,
    listId: row.listId ?? undefined,
    dueAt: row.dueAt ?? undefined,
    hasTime: row.hasTime ?? undefined,
    repeat: row.repeat ?? undefined,
    repeatCustom: row.repeatCustom ?? undefined,
    repeatEndAt: row.repeatEndAt ?? undefined,
    alertMode: row.alertMode,
    snoozeMinutes: row.snoozeMinutes,
    nativeAlarmId: row.nativeAlarmId ?? undefined,
    notificationId: row.notificationId ?? undefined,
    scheduledBackend: row.scheduledBackend,
    snoozedUntil: row.snoozedUntil ?? undefined,
    detectedPhrase: row.detectedPhrase ?? undefined,
  };
}

export function domainToTaskRow(task: TaskItem, sortOrder: number): NewTaskRow {
  return {
    id: task.id,
    title: task.title,
    notes: task.notes ?? null,
    completed: task.completed,
    completedAt: task.completedAt ?? null,
    deletedAt: task.deletedAt ?? null,
    createdAt: task.createdAt,
    sortOrder,
    listId: task.listId ?? null,
    dueAt: task.dueAt ?? null,
    hasTime: task.hasTime ?? null,
    repeat: task.repeat ?? null,
    repeatCustom: task.repeatCustom ?? null,
    repeatEndAt: task.repeatEndAt ?? null,
    alertMode: task.alertMode,
    snoozeMinutes: task.snoozeMinutes ?? INITIAL_TASK_SNOOZE_MINUTES,
    nativeAlarmId: task.nativeAlarmId ?? null,
    notificationId: task.notificationId ?? null,
    scheduledBackend: task.scheduledBackend ?? 'none',
    snoozedUntil: task.snoozedUntil ?? null,
    detectedPhrase: task.detectedPhrase ?? null,
  };
}

export function settingsRowToDomain(row: AppSettingsRow): AppSettings {
  return {
    defaultAlertMode: row.defaultAlertMode,
    defaultAllDayMinutes: row.defaultAllDayMinutes ?? DEFAULT_ALL_DAY_MINUTES,
    smartTimeDetectionEnabled: row.smartTimeDetectionEnabled,
    hapticsEnabled: row.hapticsEnabled,
    smartLists: reconcileSmartLists(row.smartLists),
    homeGridOrder: row.homeGridOrder ?? undefined,
  };
}

export function domainToSettingsRow(settings: AppSettings): NewAppSettingsRow {
  return {
    id: 1,
    defaultAlertMode: settings.defaultAlertMode,
    defaultAllDayMinutes: settings.defaultAllDayMinutes,
    smartTimeDetectionEnabled: settings.smartTimeDetectionEnabled,
    hapticsEnabled: settings.hapticsEnabled,
    smartLists: settings.smartLists,
    homeGridOrder: settings.homeGridOrder ?? null,
  };
}

export function reconcileSmartLists(
  raw?: SmartListConfig[] | null
): SmartListConfig[] {
  if (!Array.isArray(raw)) return DEFAULT_SMART_LISTS;
  const validIds = new Set(DEFAULT_SMART_LISTS.map((s) => s.id));
  const seen = new Set<string>();
  const normalized: SmartListConfig[] = [];
  for (const item of raw) {
    if (item && validIds.has(item.id) && !seen.has(item.id)) {
      normalized.push({ id: item.id, enabled: Boolean(item.enabled) });
      seen.add(item.id);
    }
  }
  for (const def of DEFAULT_SMART_LISTS) {
    if (!seen.has(def.id)) {
      normalized.push(def);
    }
  }
  return normalized;
}

export interface HydratedSnapshot {
  tasks: TaskItem[];
  lists: ListItem[];
  settings: AppSettings;
  tasksDirty: boolean;
  settingsDirty: boolean;
}

/**
 * Reconciles raw persisted data against the Drizzle schema constraints:
 * - Purges phantom untitled drafts
 * - Strips removed legacy fields (e.g. `checklist`)
 * - Enforces `listId` foreign key (`onDelete: 'set null'`)
 * - Prunes stale/unpinned `list:<id>` entries from `homeGridOrder`
 */
export function reconcileSnapshot(
  rawTasks: unknown,
  rawLists: unknown,
  rawSettings: unknown
): HydratedSnapshot {
  const lists: ListItem[] = Array.isArray(rawLists) ? (rawLists as ListItem[]) : [];
  const validListIds = new Set(lists.map((l) => l.id));
  const pinnedListIds = new Set(lists.filter((l) => l.pinned).map((l) => l.id));

  let settings: AppSettings = DEFAULT_SETTINGS;
  let settingsDirty = false;
  if (rawSettings && typeof rawSettings === 'object') {
    const parsed = rawSettings as Partial<AppSettings>;
    const merged: AppSettings = {
      ...DEFAULT_SETTINGS,
      ...parsed,
      smartLists: reconcileSmartLists(parsed.smartLists),
    };
    if (Array.isArray(merged.homeGridOrder)) {
      const prunedOrder = merged.homeGridOrder.filter((key) => {
        if (!key.startsWith('list:')) return true;
        return pinnedListIds.has(key.slice(5));
      });
      if (prunedOrder.length !== merged.homeGridOrder.length) {
        merged.homeGridOrder = prunedOrder;
        settingsDirty = true;
      }
    }
    settings = merged;
  }

  const tasks: TaskItem[] = [];
  let tasksDirty = false;
  if (Array.isArray(rawTasks)) {
    for (const raw of rawTasks as (TaskItem & { checklist?: unknown; flagged?: unknown })[]) {
      if (!raw || typeof raw.title !== 'string' || !raw.title.trim()) {
        tasksDirty = true;
        continue;
      }
      let next: TaskItem = raw;
      if ('checklist' in raw || 'flagged' in raw) {
        const { checklist: _c, flagged: _f, ...rest } = raw;
        next = rest;
        tasksDirty = true;
      }
      if (next.listId && !validListIds.has(next.listId)) {
        next = { ...next, listId: undefined };
        tasksDirty = true;
      }
      tasks.push(next);
    }
  }

  return { tasks, lists, settings, tasksDirty, settingsDirty };
}
