import {
  ALARM_DELIVERY_BACKENDS,
  ALERT_MODES,
  DEFAULT_ALL_DAY_MINUTES,
  DEFAULT_SMART_LISTS,
  INITIAL_TASK_SNOOZE_MINUTES,
  REPEAT_RULES,
  type AlarmDeliveryBackend,
  type AlertMode,
  type AppSettingsRow,
  type ListRow,
  type NewAppSettingsRow,
  type NewListRow,
  type NewTaskRow,
  type RepeatRule,
  type SmartListConfig,
  type TaskRow,
} from './schema';
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type ListItem,
  type TaskItem,
} from '../types/task';
import { isValidDueDate, isValidDueTime, splitDueTimestamp } from '../utils/due';

const VALID_ALERT_MODES = new Set<string>(ALERT_MODES);
const VALID_REPEAT_RULES = new Set<string>(REPEAT_RULES);
const VALID_BACKENDS = new Set<string>(ALARM_DELIVERY_BACKENDS);

export function listRowToDomain(row: ListRow): ListItem {
  return {
    id: row.id,
    name: row.name,
    icon: row.icon ?? undefined,
    color: row.color ?? undefined,
    pinned: row.pinned,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function domainToListRow(list: ListItem, sortOrder: number): NewListRow {
  return {
    id: list.id,
    name: list.name,
    icon: list.icon ?? null,
    color: list.color ?? null,
    pinned: Boolean(list.pinned),
    sortOrder,
    createdAt: list.createdAt,
    updatedAt: list.updatedAt,
  };
}

export function taskRowToDomain(row: TaskRow): TaskItem {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes ?? undefined,
    completedAt: row.completedAt ?? undefined,
    deletedAt: row.deletedAt ?? undefined,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    listId: row.listId ?? undefined,
    dueDate: row.dueDate ?? undefined,
    dueTime: row.dueTime ?? undefined,
    repeat: row.repeat ?? undefined,
    repeatCustom: row.repeatCustom ?? undefined,
    repeatEndAt: row.repeatEndAt ?? undefined,
    seriesId: row.seriesId ?? undefined,
    occurrenceDate: row.occurrenceDate ?? undefined,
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
    completedAt: task.completedAt ?? null,
    deletedAt: task.deletedAt ?? null,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
    sortOrder,
    listId: task.listId ?? null,
    dueDate: task.dueDate ?? null,
    dueTime: task.dueDate ? (task.dueTime ?? null) : null,
    repeat: task.repeat ?? null,
    repeatCustom: task.repeatCustom ?? null,
    repeatEndAt: task.repeatEndAt ?? null,
    seriesId: task.seriesId ?? null,
    occurrenceDate: task.occurrenceDate ?? null,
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
    updatedAt: row.updatedAt,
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
    updatedAt: settings.updatedAt,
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
  listsDirty: boolean;
  settingsDirty: boolean;
}

interface LegacyTaskShape extends Partial<TaskItem> {
  completed?: unknown;
  dueAt?: unknown;
  hasTime?: unknown;
  checklist?: unknown;
  flagged?: unknown;
}

interface LegacyListShape extends Partial<ListItem> {
  notes?: unknown;
}

/**
 * Reconciles and migrates raw persisted data against the Drizzle schema constraints:
 * - Validates required fields and deduplicates IDs on lists & tasks
 * - Strips removed legacy fields (`list.notes`, `task.completed`, `task.dueAt`, `task.hasTime`, `checklist`, `flagged`)
 * - Migrates legacy `dueAt`/`hasTime` -> `dueDate`/`dueTime` and `completed` -> `completedAt`
 * - Backfills `updatedAt` timestamps and normalizes `pinned` to boolean
 * - Enforces `listId` foreign key (`onDelete: 'set null'`) and `dueTime => dueDate`
 * - Prunes stale/unpinned `list:<id>` entries from `homeGridOrder`
 */
export function reconcileSnapshot(
  rawTasks: unknown,
  rawLists: unknown,
  rawSettings: unknown
): HydratedSnapshot {
  const now = Date.now();
  const lists: ListItem[] = [];
  let listsDirty = false;
  const seenListIds = new Set<string>();

  if (Array.isArray(rawLists)) {
    for (const entry of rawLists as LegacyListShape[]) {
      if (
        !entry ||
        typeof entry !== 'object' ||
        typeof entry.id !== 'string' ||
        !entry.id.trim() ||
        typeof entry.name !== 'string' ||
        !entry.name.trim() ||
        seenListIds.has(entry.id)
      ) {
        listsDirty = true;
        continue;
      }
      seenListIds.add(entry.id);

      const createdAt =
        typeof entry.createdAt === 'number' && Number.isFinite(entry.createdAt)
          ? entry.createdAt
          : now;
      const updatedAt =
        typeof entry.updatedAt === 'number' && Number.isFinite(entry.updatedAt)
          ? entry.updatedAt
          : createdAt;
      const pinned = Boolean(entry.pinned);

      if (
        'notes' in entry ||
        typeof entry.pinned !== 'boolean' ||
        typeof entry.createdAt !== 'number' ||
        typeof entry.updatedAt !== 'number'
      ) {
        listsDirty = true;
      }

      lists.push({
        id: entry.id,
        name: entry.name.trim(),
        icon: typeof entry.icon === 'string' ? entry.icon : undefined,
        color: typeof entry.color === 'string' ? entry.color : undefined,
        pinned,
        createdAt,
        updatedAt,
      });
    }
  }

  const validListIds = new Set(lists.map((l) => l.id));
  const pinnedListIds = new Set(lists.filter((l) => l.pinned).map((l) => l.id));

  let settings: AppSettings = DEFAULT_SETTINGS;
  let settingsDirty = false;
  if (rawSettings && typeof rawSettings === 'object') {
    const parsed = rawSettings as Partial<AppSettings>;
    const defaultAlertMode: AlertMode =
      typeof parsed.defaultAlertMode === 'string' &&
      VALID_ALERT_MODES.has(parsed.defaultAlertMode)
        ? (parsed.defaultAlertMode as AlertMode)
        : DEFAULT_SETTINGS.defaultAlertMode;
    const updatedAt =
      typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt)
        ? parsed.updatedAt
        : now;

    if (
      parsed.defaultAlertMode !== defaultAlertMode ||
      typeof parsed.updatedAt !== 'number'
    ) {
      settingsDirty = true;
    }

    const merged: AppSettings = {
      ...DEFAULT_SETTINGS,
      ...parsed,
      defaultAlertMode,
      defaultAllDayMinutes:
        typeof parsed.defaultAllDayMinutes === 'number' &&
        Number.isFinite(parsed.defaultAllDayMinutes)
          ? parsed.defaultAllDayMinutes
          : DEFAULT_ALL_DAY_MINUTES,
      smartTimeDetectionEnabled:
        typeof parsed.smartTimeDetectionEnabled === 'boolean'
          ? parsed.smartTimeDetectionEnabled
          : DEFAULT_SETTINGS.smartTimeDetectionEnabled,
      hapticsEnabled:
        typeof parsed.hapticsEnabled === 'boolean'
          ? parsed.hapticsEnabled
          : DEFAULT_SETTINGS.hapticsEnabled,
      smartLists: reconcileSmartLists(parsed.smartLists),
      updatedAt,
    };

    if (Array.isArray(merged.homeGridOrder)) {
      const prunedOrder = merged.homeGridOrder.filter((key) => {
        if (typeof key !== 'string') return false;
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
  const seenTaskIds = new Set<string>();

  if (Array.isArray(rawTasks)) {
    for (const raw of rawTasks as LegacyTaskShape[]) {
      if (
        !raw ||
        typeof raw !== 'object' ||
        typeof raw.id !== 'string' ||
        !raw.id.trim() ||
        typeof raw.title !== 'string' ||
        !raw.title.trim() ||
        seenTaskIds.has(raw.id)
      ) {
        tasksDirty = true;
        continue;
      }
      seenTaskIds.add(raw.id);

      const createdAt =
        typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
          ? raw.createdAt
          : now;
      const updatedAt =
        typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt)
          ? raw.updatedAt
          : createdAt;

      // Migrate legacy `completed` boolean -> `completedAt` timestamp
      let completedAt: number | undefined =
        typeof raw.completedAt === 'number' && Number.isFinite(raw.completedAt)
          ? raw.completedAt
          : undefined;
      if (raw.completed === true && completedAt === undefined) {
        completedAt = createdAt;
        tasksDirty = true;
      } else if (raw.completed === false && completedAt !== undefined) {
        // Legacy records kept stale completedAt when reopened
        completedAt = undefined;
        tasksDirty = true;
      }

      // Migrate legacy `dueAt` + `hasTime` -> `dueDate` + `dueTime`
      let dueDate: string | undefined = isValidDueDate(raw.dueDate)
        ? raw.dueDate
        : undefined;
      let dueTime: string | undefined = isValidDueTime(raw.dueTime)
        ? raw.dueTime
        : undefined;

      if (!dueDate && typeof raw.dueAt === 'number' && Number.isFinite(raw.dueAt)) {
        const split = splitDueTimestamp(raw.dueAt, raw.hasTime !== false);
        dueDate = split.dueDate;
        dueTime = split.dueTime;
        tasksDirty = true;
      }
      if (!dueDate && dueTime) {
        dueTime = undefined;
        tasksDirty = true;
      }

      const listId =
        typeof raw.listId === 'string' && validListIds.has(raw.listId)
          ? raw.listId
          : undefined;
      if (raw.listId && !listId) {
        tasksDirty = true;
      }

      const alertMode: AlertMode =
        typeof raw.alertMode === 'string' && VALID_ALERT_MODES.has(raw.alertMode)
          ? (raw.alertMode as AlertMode)
          : 'none';
      const repeat: RepeatRule | undefined =
        typeof raw.repeat === 'string' && VALID_REPEAT_RULES.has(raw.repeat)
          ? (raw.repeat as RepeatRule)
          : undefined;
      const scheduledBackend: AlarmDeliveryBackend =
        typeof raw.scheduledBackend === 'string' &&
        VALID_BACKENDS.has(raw.scheduledBackend)
          ? (raw.scheduledBackend as AlarmDeliveryBackend)
          : 'none';
      const snoozeMinutes =
        typeof raw.snoozeMinutes === 'number' &&
        Number.isFinite(raw.snoozeMinutes) &&
        raw.snoozeMinutes > 0
          ? raw.snoozeMinutes
          : INITIAL_TASK_SNOOZE_MINUTES;

      if (
        'completed' in raw ||
        'dueAt' in raw ||
        'hasTime' in raw ||
        'checklist' in raw ||
        'flagged' in raw ||
        typeof raw.updatedAt !== 'number' ||
        raw.alertMode !== alertMode ||
        raw.snoozeMinutes !== snoozeMinutes
      ) {
        tasksDirty = true;
      }

      tasks.push({
        id: raw.id,
        title: raw.title,
        notes: typeof raw.notes === 'string' ? raw.notes : undefined,
        completedAt,
        deletedAt:
          typeof raw.deletedAt === 'number' && Number.isFinite(raw.deletedAt)
            ? raw.deletedAt
            : undefined,
        createdAt,
        updatedAt,
        listId,
        dueDate,
        dueTime,
        repeat,
        repeatCustom: raw.repeatCustom,
        repeatEndAt:
          typeof raw.repeatEndAt === 'number' && Number.isFinite(raw.repeatEndAt)
            ? raw.repeatEndAt
            : undefined,
        seriesId:
          typeof raw.seriesId === 'string' && raw.seriesId.trim()
            ? raw.seriesId
            : undefined,
        occurrenceDate: isValidDueDate(raw.occurrenceDate)
          ? raw.occurrenceDate
          : undefined,
        alertMode,
        snoozeMinutes,
        nativeAlarmId:
          typeof raw.nativeAlarmId === 'string' ? raw.nativeAlarmId : undefined,
        notificationId:
          typeof raw.notificationId === 'string' ? raw.notificationId : undefined,
        scheduledBackend,
        snoozedUntil:
          typeof raw.snoozedUntil === 'number' && Number.isFinite(raw.snoozedUntil)
            ? raw.snoozedUntil
            : undefined,
        detectedPhrase:
          typeof raw.detectedPhrase === 'string' ? raw.detectedPhrase : undefined,
      });
    }
  }

  return { tasks, lists, settings, tasksDirty, listsDirty, settingsDirty };
}
