import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Platform } from 'react-native';

import RouseAlarmKit from '../../modules/rouse-native';
import {
  ACTION_COMPLETE,
  ACTION_SNOOZE,
  type AlertPermissionState,
  cancelTaskAlerts,
  generateUuid,
  getAlertPermissions,
  initializeAlertSystem,
  requestAlarmKitPermission,
  requestNotificationPermission,
  scheduleTaskAlert,
} from '../services/alertService';
import {
  type AlertMode,
  type AppSettings,
  type ChecklistItem,
  DEFAULT_SETTINGS,
  DEFAULT_SMART_LISTS,
  INITIAL_TASK_SNOOZE_MINUTES,
  type ListItem,
  type RepeatRule,
  type SmartListConfig,
  type TaskItem,
} from '../types/task';

const TASKS_STORAGE_KEY = '@rouse/tasks/v2';
const LISTS_STORAGE_KEY = '@rouse/lists/v2';
const LEGACY_STORAGE_KEYS = [
  '@rouse/tasks/v1',
  '@rouse/lists/v1',
  '@rouse/areas/v1',
  '@rouse/projects/v1',
];
const SETTINGS_STORAGE_KEY = '@rouse/settings/v1';

/**
 * Per-key serialized AsyncStorage writer that coalesces burst writes so
 * out-of-order writes can never overwrite newer state.
 */
function createStorageWriter<T>(key: string) {
  let hasPending = false;
  let pendingValue: T | undefined;
  let flushing: Promise<void> | null = null;

  const flush = async () => {
    while (hasPending) {
      const value = pendingValue as T;
      hasPending = false;
      pendingValue = undefined;
      try {
        await AsyncStorage.setItem(key, JSON.stringify(value));
      } catch {
        // Ignore storage write error
      }
    }
  };

  return (value: T): Promise<void> => {
    pendingValue = value;
    hasPending = true;
    if (!flushing) {
      flushing = flush().finally(() => {
        flushing = null;
        if (hasPending) {
          flushing = flush().finally(() => {
            flushing = null;
          });
        }
      });
    }
    return flushing;
  };
}

function needsAlertReschedule(prev: TaskItem, next: TaskItem): boolean {
  const hadHandle = Boolean(prev.nativeAlarmId || prev.notificationId);
  const wantsAlert =
    !next.completed &&
    !next.deletedAt &&
    next.alertMode !== 'none' &&
    Boolean(next.snoozedUntil ?? next.dueAt);

  if (!hadHandle && !wantsAlert) return false;
  if (hadHandle !== wantsAlert) return true;

  return (
    prev.dueAt !== next.dueAt ||
    prev.hasTime !== next.hasTime ||
    prev.alertMode !== next.alertMode ||
    prev.snoozeMinutes !== next.snoozeMinutes ||
    prev.snoozedUntil !== next.snoozedUntil ||
    prev.title !== next.title ||
    prev.notes !== next.notes ||
    prev.listId !== next.listId
  );
}

export interface AddTaskInput {
  title: string;
  notes?: string;
  checklist?: ChecklistItem[];
  listId?: string;
  dueAt?: number;
  hasTime?: boolean;
  alertMode?: AlertMode;
  snoozeMinutes?: number;
  detectedPhrase?: string;
}

export interface UpdateTaskPatch {
  title?: string;
  notes?: string;
  checklist?: ChecklistItem[];
  listId?: string | undefined;
  dueAt?: number | undefined;
  hasTime?: boolean | undefined;
  repeat?: RepeatRule | undefined;
  flagged?: boolean;
  alertMode?: AlertMode;
  snoozeMinutes?: number;
  snoozedUntil?: number | undefined;
}

export interface TaskDataContextValue {
  tasks: TaskItem[];
  tasksById: ReadonlyMap<string, TaskItem>;
  loaded: boolean;
}

export interface ListDataContextValue {
  lists: ListItem[];
  listsById: ReadonlyMap<string, ListItem>;
}

export interface TaskSettingsContextValue {
  settings: AppSettings;
  permissions: AlertPermissionState;
}

export interface TaskUIContextValue {
  expandedTaskId: string | null;
  draftTaskId: string | null;
}

export interface TaskActionsContextValue {
  setExpandedTaskId: (id: string | null) => void;
  startDraftTask: (defaults?: {
    title?: string;
    listId?: string;
    dueAt?: number;
    hasTime?: boolean;
    insertBeforeTaskId?: string;
    insertAfterTaskId?: string;
  }) => Promise<string>;
  clearDraftId: (id: string) => void;
  addTask: (input: AddTaskInput) => Promise<TaskItem>;
  updateTask: (id: string, patch: UpdateTaskPatch) => Promise<void>;
  moveTask: (
    id: string,
    options: {
      insertBeforeTaskId?: string;
      insertAfterTaskId?: string;
    }
  ) => Promise<void>;
  toggleComplete: (id: string) => Promise<void>;
  toggleAlertMode: (id: string) => Promise<void>;
  snoozeTask: (id: string, minutes?: number) => Promise<void>;
  deleteTask: (id: string, options?: { permanent?: boolean }) => Promise<void>;
  restoreTask: (id: string) => Promise<void>;
  emptyDeleted: () => Promise<void>;
  clearCompleted: () => Promise<void>;
  addList: (
    input: string | { name: string; notes?: string; icon?: string; color?: string; pinned?: boolean }
  ) => Promise<ListItem>;
  updateList: (
    id: string,
    patch:
      | string
      | {
          name?: string;
          notes?: string;
          icon?: string;
          color?: string;
          pinned?: boolean;
          unpinnedIndex?: number;
          homeGridOrder?: string[];
        }
  ) => Promise<void>;
  deleteList: (id: string) => Promise<void>;
  reorderLists: (fromIndex: number, toIndex: number) => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  refreshPermissions: () => Promise<void>;
  enableAlarmKit: () => Promise<void>;
  enableNotifications: () => Promise<void>;
}

export interface TaskContextValue
  extends TaskDataContextValue,
    ListDataContextValue,
    TaskSettingsContextValue,
    TaskUIContextValue,
    TaskActionsContextValue {}

const TaskDataContext = createContext<TaskDataContextValue | null>(null);
const ListDataContext = createContext<ListDataContextValue | null>(null);
const TaskSettingsContext = createContext<TaskSettingsContextValue | null>(null);
const TaskUIContext = createContext<TaskUIContextValue | null>(null);
const TaskActionsContext = createContext<TaskActionsContextValue | null>(null);

export function TaskProvider({ children }: { children: React.ReactNode }) {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [lists, setLists] = useState<ListItem[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [permissions, setPermissions] = useState<AlertPermissionState>({
    alarmKitSupported: false,
    alarmKitStatus: 'unsupported',
    notificationStatus: 'undetermined',
  });
  const [loaded, setLoaded] = useState(false);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [draftTaskId, setDraftTaskId] = useState<string | null>(null);

  const tasksRef = useRef<TaskItem[]>(tasks);
  const listsRef = useRef<ListItem[]>(lists);
  const listsByIdRef = useRef<Map<string, ListItem>>(new Map());
  const settingsRef = useRef<AppSettings>(settings);

  const tasksWriterRef = useRef(createStorageWriter<TaskItem[]>(TASKS_STORAGE_KEY));
  const listsWriterRef = useRef(createStorageWriter<ListItem[]>(LISTS_STORAGE_KEY));
  const settingsWriterRef = useRef(createStorageWriter<AppSettings>(SETTINGS_STORAGE_KEY));

  // Tracks per-task alert scheduling versions so out-of-order async schedule calls never clobber newer state
  const scheduleVersionRef = useRef<Map<string, number>>(new Map());
  const bumpScheduleVersion = useCallback((taskId: string): number => {
    const next = (scheduleVersionRef.current.get(taskId) ?? 0) + 1;
    scheduleVersionRef.current.set(taskId, next);
    return next;
  }, []);

  const tasksById = useMemo<ReadonlyMap<string, TaskItem>>(() => {
    const map = new Map<string, TaskItem>();
    for (const t of tasks) map.set(t.id, t);
    return map;
  }, [tasks]);

  const listsById = useMemo<ReadonlyMap<string, ListItem>>(() => {
    const map = new Map<string, ListItem>();
    for (const l of lists) map.set(l.id, l);
    listsByIdRef.current = map;
    return map;
  }, [lists]);

  const persistTasks = useCallback((next: TaskItem[]) => {
    tasksRef.current = next;
    setTasks(next);
    return tasksWriterRef.current(next);
  }, []);

  const persistLists = useCallback((next: ListItem[]) => {
    listsRef.current = next;
    const map = new Map<string, ListItem>();
    for (const l of next) map.set(l.id, l);
    listsByIdRef.current = map;
    setLists(next);
    return listsWriterRef.current(next);
  }, []);

  const persistSettings = useCallback((next: AppSettings) => {
    settingsRef.current = next;
    setSettings(next);
    return settingsWriterRef.current(next);
  }, []);

  const syncHomeGridListPin = useCallback(
    async (listId: string, pinned: boolean) => {
      const key = `list:${listId}`;
      const currentOrder =
        settingsRef.current.homeGridOrder ??
        settingsRef.current.smartLists.map((s) => `smart:${s.id}`);
      const hasKey = currentOrder.includes(key);
      if (pinned && !hasKey) {
        await persistSettings({
          ...settingsRef.current,
          homeGridOrder: [...currentOrder, key],
        });
      } else if (!pinned && hasKey) {
        await persistSettings({
          ...settingsRef.current,
          homeGridOrder: currentOrder.filter((k) => k !== key),
        });
      }
    },
    [persistSettings]
  );

  const refreshPermissions = useCallback(async () => {
    const state = await getAlertPermissions();
    setPermissions(state);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      await initializeAlertSystem();
      const [rawTasks, rawLists, rawSettings, perms] = await Promise.all([
        AsyncStorage.getItem(TASKS_STORAGE_KEY),
        AsyncStorage.getItem(LISTS_STORAGE_KEY),
        AsyncStorage.getItem(SETTINGS_STORAGE_KEY),
        getAlertPermissions(),
        AsyncStorage.multiRemove(LEGACY_STORAGE_KEYS).catch(() => undefined),
      ]);

      if (!active) return;

      let hydratedLists: ListItem[] = [];
      if (rawLists) {
        try {
          const parsed = JSON.parse(rawLists);
          if (Array.isArray(parsed)) hydratedLists = parsed;
        } catch {
          hydratedLists = [];
        }
      }
      const validListIds = new Set(hydratedLists.map((l) => l.id));
      const pinnedListIds = new Set(
        hydratedLists.filter((l) => l.pinned).map((l) => l.id)
      );

      let hydratedSettings: AppSettings = DEFAULT_SETTINGS;
      let settingsDirty = false;
      if (rawSettings) {
        try {
          const parsed = JSON.parse(rawSettings) as Partial<AppSettings>;
          const merged = { ...DEFAULT_SETTINGS, ...parsed };
          // Reconcile smartLists with any newly added default smart list IDs
          if (Array.isArray(parsed.smartLists)) {
            const validIds = new Set(DEFAULT_SMART_LISTS.map((s) => s.id));
            const seen = new Set<string>();
            const normalized: SmartListConfig[] = [];
            for (const item of parsed.smartLists) {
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
            merged.smartLists = normalized;
          } else {
            merged.smartLists = DEFAULT_SMART_LISTS;
          }
          // Prune orphaned or unpinned list keys from homeGridOrder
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
          hydratedSettings = merged;
        } catch {
          hydratedSettings = DEFAULT_SETTINGS;
        }
      }

      let hydratedTasks: TaskItem[] = [];
      let tasksDirty = false;
      if (rawTasks) {
        try {
          const parsed = JSON.parse(rawTasks);
          if (Array.isArray(parsed)) {
            hydratedTasks = parsed.map((t: TaskItem) => {
              let next = t;
              if (t.listId && !validListIds.has(t.listId)) {
                next = { ...next, listId: undefined };
                tasksDirty = true;
              }
              if (next.checklist && next.checklist.length === 0) {
                next = { ...next, checklist: undefined };
                tasksDirty = true;
              }
              return next;
            });
          }
        } catch {
          hydratedTasks = [];
        }
      }

      const nextListsMap = new Map<string, ListItem>();
      for (const l of hydratedLists) nextListsMap.set(l.id, l);
      listsRef.current = hydratedLists;
      listsByIdRef.current = nextListsMap;
      tasksRef.current = hydratedTasks;
      settingsRef.current = hydratedSettings;

      setLists(hydratedLists);
      setTasks(hydratedTasks);
      setSettings(hydratedSettings);
      setPermissions(perms);
      setLoaded(true);

      if (tasksDirty) void tasksWriterRef.current(hydratedTasks);
      if (settingsDirty) void settingsWriterRef.current(hydratedSettings);
    })();

    return () => {
      active = false;
    };
  }, []);

  const resolveListName = useCallback((task: Pick<TaskItem, 'listId'>): string => {
    if (task.listId) {
      const list = listsByIdRef.current.get(task.listId);
      if (list) return list.name;
    }
    return 'Inbox';
  }, []);

  const resolveFireAt = useCallback(
    (task: Pick<TaskItem, 'dueAt' | 'hasTime'>, overrideFireAt?: number): number | undefined => {
      if (overrideFireAt !== undefined) return overrideFireAt;
      if (!task.dueAt) return undefined;
      if (task.hasTime === false) {
        const d = new Date(task.dueAt);
        const mins = settingsRef.current.defaultAllDayMinutes ?? 9 * 60;
        d.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
        return d.getTime();
      }
      return task.dueAt;
    },
    []
  );

  const triggerHaptic = useCallback((style: 'light' | 'medium' | 'success') => {
    if (Platform.OS === 'web' || !settingsRef.current.hapticsEnabled) return;
    if (style === 'success') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else if (style === 'medium') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } else {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  }, []);

  const startDraftTask = useCallback(
    async (defaults?: {
      title?: string;
      listId?: string;
      dueAt?: number;
      hasTime?: boolean;
      insertBeforeTaskId?: string;
      insertAfterTaskId?: string;
    }): Promise<string> => {
      const current = tasksRef.current;
      let createdAt = Date.now();
      let insertIndex = current.length;

      if (defaults?.insertBeforeTaskId) {
        const idx = current.findIndex((t) => t.id === defaults.insertBeforeTaskId);
        if (idx !== -1) {
          insertIndex = idx;
          const target = current[idx];
          const prev = idx > 0 ? current[idx - 1] : undefined;
          createdAt = prev
            ? Math.round((prev.createdAt + target.createdAt) / 2)
            : target.createdAt - 1;
        }
      } else if (defaults?.insertAfterTaskId) {
        const idx = current.findIndex((t) => t.id === defaults.insertAfterTaskId);
        if (idx !== -1) {
          insertIndex = idx + 1;
          const target = current[idx];
          const nextItem = idx + 1 < current.length ? current[idx + 1] : undefined;
          createdAt = nextItem
            ? Math.round((target.createdAt + nextItem.createdAt) / 2)
            : target.createdAt + 1;
        }
      }

      const isDateOnly = defaults?.hasTime === false;
      const draft: TaskItem = {
        id: generateUuid(),
        title: defaults?.title ?? '',
        completed: false,
        createdAt,
        listId: defaults?.listId,
        dueAt: defaults?.dueAt,
        hasTime: defaults?.dueAt ? (isDateOnly ? false : true) : undefined,
        alertMode: defaults?.dueAt
          ? isDateOnly
            ? 'notification'
            : settingsRef.current.defaultAlertMode
          : 'none',
        snoozeMinutes: INITIAL_TASK_SNOOZE_MINUTES,
        scheduledBackend: 'none',
      };

      const nextList = [...current];
      nextList.splice(insertIndex, 0, draft);
      await persistTasks(nextList);
      setDraftTaskId(draft.id);
      setExpandedTaskId(draft.id);
      triggerHaptic('light');
      return draft.id;
    },
    [persistTasks, triggerHaptic]
  );

  const clearDraftId = useCallback((id: string) => {
    setDraftTaskId((prev) => (prev === id ? null : prev));
  }, []);

  const addTask = useCallback(
    async (input: AddTaskInput): Promise<TaskItem> => {
      const currentSettings = settingsRef.current;
      const isDateOnly = input.hasTime === false;
      const alertMode: AlertMode =
        input.alertMode ??
        (input.dueAt
          ? isDateOnly
            ? 'notification'
            : currentSettings.defaultAlertMode
          : 'none');
      const snoozeMinutes = input.snoozeMinutes ?? INITIAL_TASK_SNOOZE_MINUTES;

      const draft: TaskItem = {
        id: generateUuid(),
        title: input.title.trim(),
        notes: input.notes?.trim() || undefined,
        checklist: input.checklist?.length ? input.checklist : undefined,
        completed: false,
        createdAt: Date.now(),
        listId: input.listId,
        dueAt: input.dueAt,
        hasTime: input.dueAt ? (isDateOnly ? false : true) : undefined,
        alertMode,
        snoozeMinutes,
        detectedPhrase: input.detectedPhrase,
        scheduledBackend: 'none',
      };

      let finalTask = draft;
      if (draft.alertMode !== 'none' && draft.dueAt) {
        const schedule = await scheduleTaskAlert(
          draft,
          resolveFireAt(draft),
          resolveListName(draft)
        );
        finalTask = {
          ...draft,
          nativeAlarmId: schedule.nativeAlarmId,
          notificationId: schedule.notificationId,
          scheduledBackend: schedule.backend,
        };
        await persistTasks([finalTask, ...tasksRef.current]);
        await refreshPermissions();
      } else {
        await persistTasks([finalTask, ...tasksRef.current]);
      }

      triggerHaptic('medium');
      return finalTask;
    },
    [persistTasks, refreshPermissions, resolveFireAt, resolveListName, triggerHaptic]
  );

  const updateTask = useCallback(
    async (id: string, patch: UpdateTaskPatch) => {
      const existing = tasksRef.current.find((t) => t.id === id);
      if (!existing) return;

      const nextListId = 'listId' in patch ? patch.listId : existing.listId;
      const nextChecklist =
        'checklist' in patch
          ? patch.checklist && patch.checklist.length > 0
            ? patch.checklist
            : undefined
          : existing.checklist;

      const updatedDraft: TaskItem = {
        ...existing,
        ...patch,
        listId: nextListId,
        checklist: nextChecklist,
        title: patch.title !== undefined ? patch.title.trim() : existing.title,
      };

      // Keep alertMode synced with dueAt: due tasks always notify unless marked Urgent/alarm;
      // tasks without a due date have no alert.
      if (!updatedDraft.dueAt) {
        updatedDraft.alertMode = 'none';
      } else if (updatedDraft.alertMode === 'none') {
        updatedDraft.alertMode = 'notification';
      }

      // Clear snooze if dueAt was manually changed or alert disabled
      if ('dueAt' in patch && patch.dueAt !== existing.dueAt) {
        updatedDraft.snoozedUntil = undefined;
        void RouseAlarmKit.endSnoozeLiveActivity(existing.id);
      } else if (patch.alertMode === 'none') {
        updatedDraft.snoozedUntil = undefined;
        void RouseAlarmKit.endSnoozeLiveActivity(existing.id);
      }

      const shouldReschedule = needsAlertReschedule(existing, updatedDraft);

      // Optimistically reflect & persist immediately so UI transitions (like drag-and-drop) are instant
      const optimisticNext = tasksRef.current.map((t) =>
        t.id === id ? updatedDraft : t
      );

      if (!shouldReschedule) {
        await persistTasks(optimisticNext);
        return;
      }

      tasksRef.current = optimisticNext;
      setTasks(optimisticNext);

      const version = bumpScheduleVersion(id);
      const schedule = await scheduleTaskAlert(
        updatedDraft,
        resolveFireAt(updatedDraft),
        resolveListName(updatedDraft)
      );

      // If a newer mutation superseded this schedule, cancel any newly-created handles and bail
      if (scheduleVersionRef.current.get(id) !== version) {
        await cancelTaskAlerts({
          nativeAlarmId: schedule.nativeAlarmId,
          notificationId: schedule.notificationId,
        });
        return;
      }

      // Merge only the alert-scheduling fields onto the latest task snapshot
      const next = tasksRef.current.map((t) =>
        t.id === id
          ? {
              ...t,
              nativeAlarmId: schedule.nativeAlarmId,
              notificationId: schedule.notificationId,
              scheduledBackend: schedule.backend,
            }
          : t
      );
      await persistTasks(next);
      await refreshPermissions();
    },
    [bumpScheduleVersion, persistTasks, refreshPermissions, resolveFireAt, resolveListName]
  );

  const moveTask = useCallback(
    async (
      id: string,
      options: {
        insertBeforeTaskId?: string;
        insertAfterTaskId?: string;
      }
    ) => {
      const current = tasksRef.current;
      const existing = current.find((t) => t.id === id);
      if (!existing) return;

      const rest = current.filter((t) => t.id !== id);
      let insertIndex = rest.length;

      if (options.insertBeforeTaskId) {
        const idx = rest.findIndex((t) => t.id === options.insertBeforeTaskId);
        if (idx !== -1) insertIndex = idx;
      } else if (options.insertAfterTaskId) {
        const idx = rest.findIndex((t) => t.id === options.insertAfterTaskId);
        if (idx !== -1) insertIndex = idx + 1;
      }

      const nextList = [...rest];
      nextList.splice(insertIndex, 0, existing);
      await persistTasks(nextList);
    },
    [persistTasks]
  );

  const toggleComplete = useCallback(
    async (id: string) => {
      const existing = tasksRef.current.find((t) => t.id === id);
      if (!existing) return;

      const version = bumpScheduleVersion(id);
      const nextCompleted = !existing.completed;
      const updatedDraft: TaskItem = {
        ...existing,
        completed: nextCompleted,
        completedAt: nextCompleted ? Date.now() : existing.completedAt,
        snoozedUntil: undefined,
      };

      if (nextCompleted) {
        updatedDraft.nativeAlarmId = undefined;
        updatedDraft.notificationId = undefined;
        updatedDraft.scheduledBackend = 'none';
        const next = tasksRef.current.map((t) => (t.id === id ? updatedDraft : t));
        await persistTasks(next);
        await cancelTaskAlerts(existing);
        void RouseAlarmKit.endSnoozeLiveActivity(existing.id);
      } else {
        const optimistic = tasksRef.current.map((t) => (t.id === id ? updatedDraft : t));
        tasksRef.current = optimistic;
        setTasks(optimistic);

        const schedule = await scheduleTaskAlert(
          updatedDraft,
          resolveFireAt(updatedDraft),
          resolveListName(updatedDraft)
        );
        if (scheduleVersionRef.current.get(id) !== version) {
          await cancelTaskAlerts({
            nativeAlarmId: schedule.nativeAlarmId,
            notificationId: schedule.notificationId,
          });
          return;
        }
        const next = tasksRef.current.map((t) =>
          t.id === id
            ? {
                ...t,
                nativeAlarmId: schedule.nativeAlarmId,
                notificationId: schedule.notificationId,
                scheduledBackend: schedule.backend,
              }
            : t
        );
        await persistTasks(next);
      }

      triggerHaptic(nextCompleted ? 'success' : 'light');
    },
    [bumpScheduleVersion, persistTasks, resolveFireAt, resolveListName, triggerHaptic]
  );

  const toggleAlertMode = useCallback(
    async (id: string) => {
      const existing = tasksRef.current.find((t) => t.id === id);
      if (!existing) return;

      const nextMode: AlertMode =
        existing.alertMode === 'alarm'
          ? existing.dueAt
            ? 'notification'
            : 'none'
          : 'alarm';

      await updateTask(id, { alertMode: nextMode });
      triggerHaptic('light');
    },
    [triggerHaptic, updateTask]
  );

  const snoozeTask = useCallback(
    async (id: string, minutes?: number) => {
      const existing = tasksRef.current.find((t) => t.id === id);
      if (!existing) return;

      const version = bumpScheduleVersion(id);
      const snoozeMins =
        minutes ?? existing.snoozeMinutes ?? INITIAL_TASK_SNOOZE_MINUTES;
      const snoozedUntil = Date.now() + snoozeMins * 60 * 1000;

      const updatedDraft: TaskItem = {
        ...existing,
        completed: false,
        snoozeMinutes: snoozeMins,
        snoozedUntil,
        alertMode: existing.alertMode === 'none' ? 'alarm' : existing.alertMode,
      };

      const optimistic = tasksRef.current.map((t) => (t.id === id ? updatedDraft : t));
      tasksRef.current = optimistic;
      setTasks(optimistic);

      const listName = resolveListName(updatedDraft);
      const schedule = await scheduleTaskAlert(updatedDraft, snoozedUntil, listName);
      if (scheduleVersionRef.current.get(id) !== version) {
        await cancelTaskAlerts({
          nativeAlarmId: schedule.nativeAlarmId,
          notificationId: schedule.notificationId,
        });
        return;
      }

      const next = tasksRef.current.map((t) =>
        t.id === id
          ? {
              ...t,
              nativeAlarmId: schedule.nativeAlarmId,
              notificationId: schedule.notificationId,
              scheduledBackend: schedule.backend,
            }
          : t
      );
      await persistTasks(next);
      void RouseAlarmKit.startSnoozeLiveActivity(
        existing.id,
        existing.title,
        existing.notes ?? '',
        listName,
        snoozedUntil,
        snoozeMins
      );
      triggerHaptic('medium');
    },
    [bumpScheduleVersion, persistTasks, resolveListName, triggerHaptic]
  );

  const deleteTask = useCallback(
    async (id: string, options?: { permanent?: boolean }) => {
      const existing = tasksRef.current.find((t) => t.id === id);
      if (!existing) return;

      bumpScheduleVersion(id);
      await cancelTaskAlerts(existing);
      void RouseAlarmKit.endSnoozeLiveActivity(existing.id);

      if (options?.permanent || existing.deletedAt) {
        const next = tasksRef.current.filter((t) => t.id !== id);
        await persistTasks(next);
      } else {
        const next = tasksRef.current.map((t) =>
          t.id === id
            ? {
                ...t,
                deletedAt: Date.now(),
                snoozedUntil: undefined,
                nativeAlarmId: undefined,
                notificationId: undefined,
                scheduledBackend: 'none' as const,
              }
            : t
        );
        await persistTasks(next);
      }
      triggerHaptic('light');
    },
    [bumpScheduleVersion, persistTasks, triggerHaptic]
  );

  const restoreTask = useCallback(
    async (id: string) => {
      const existing = tasksRef.current.find((t) => t.id === id);
      if (!existing || !existing.deletedAt) return;

      const version = bumpScheduleVersion(id);
      const restoredDraft: TaskItem = {
        ...existing,
        deletedAt: undefined,
      };

      if (!restoredDraft.completed && restoredDraft.dueAt && restoredDraft.alertMode !== 'none') {
        const optimistic = tasksRef.current.map((t) => (t.id === id ? restoredDraft : t));
        tasksRef.current = optimistic;
        setTasks(optimistic);

        const schedule = await scheduleTaskAlert(
          restoredDraft,
          resolveFireAt(restoredDraft),
          resolveListName(restoredDraft)
        );
        if (scheduleVersionRef.current.get(id) !== version) {
          await cancelTaskAlerts({
            nativeAlarmId: schedule.nativeAlarmId,
            notificationId: schedule.notificationId,
          });
          return;
        }
        const next = tasksRef.current.map((t) =>
          t.id === id
            ? {
                ...t,
                nativeAlarmId: schedule.nativeAlarmId,
                notificationId: schedule.notificationId,
                scheduledBackend: schedule.backend,
              }
            : t
        );
        await persistTasks(next);
      } else {
        const next = tasksRef.current.map((t) => (t.id === id ? restoredDraft : t));
        await persistTasks(next);
      }

      triggerHaptic('light');
    },
    [bumpScheduleVersion, persistTasks, resolveFireAt, resolveListName, triggerHaptic]
  );

  const emptyDeleted = useCallback(async () => {
    const remaining = tasksRef.current.filter((t) => !t.deletedAt);
    await persistTasks(remaining);
    triggerHaptic('light');
  }, [persistTasks, triggerHaptic]);

  const clearCompleted = useCallback(async () => {
    const remaining = tasksRef.current.filter((t) => !t.completed || Boolean(t.deletedAt));
    await persistTasks(remaining);
    triggerHaptic('light');
  }, [persistTasks, triggerHaptic]);

  // Lists CRUD
  const addList = useCallback(
    async (
      input: string | { name: string; notes?: string; icon?: string; color?: string; pinned?: boolean }
    ): Promise<ListItem> => {
      const data = typeof input === 'string' ? { name: input } : input;
      const list: ListItem = {
        id: generateUuid(),
        name: data.name.trim(),
        notes: data.notes?.trim() || undefined,
        icon: data.icon,
        color: data.color,
        pinned: data.pinned ? true : undefined,
        createdAt: Date.now(),
      };
      await persistLists([...listsRef.current, list]);
      if (list.pinned) {
        await syncHomeGridListPin(list.id, true);
      }
      triggerHaptic('light');
      return list;
    },
    [persistLists, syncHomeGridListPin, triggerHaptic]
  );

  const updateList = useCallback(
    async (
      id: string,
      patch:
        | string
        | {
            name?: string;
            notes?: string;
            icon?: string;
            color?: string;
            pinned?: boolean;
            unpinnedIndex?: number;
            homeGridOrder?: string[];
          }
    ) => {
      const data = typeof patch === 'string' ? { name: patch } : patch;
      const { unpinnedIndex, homeGridOrder, ...listPatch } = data;
      let next = listsRef.current.map((l) =>
        l.id === id
          ? {
              ...l,
              ...listPatch,
              name: listPatch.name !== undefined ? listPatch.name.trim() : l.name,
            }
          : l
      );

      if (listPatch.pinned === false && unpinnedIndex !== undefined) {
        const moved = next.find((l) => l.id === id);
        if (moved) {
          const without = next.filter((l) => l.id !== id);
          const unpinnedOthers = without.filter((l) => !l.pinned);
          const clamped = Math.max(0, Math.min(unpinnedOthers.length, unpinnedIndex));
          if (clamped >= unpinnedOthers.length) {
            next = [...without, moved];
          } else {
            const anchorId = unpinnedOthers[clamped].id;
            const insertAt = without.findIndex((l) => l.id === anchorId);
            next = [...without];
            next.splice(insertAt === -1 ? next.length : insertAt, 0, moved);
          }
        }
      }

      await persistLists(next);

      if (homeGridOrder !== undefined) {
        await persistSettings({
          ...settingsRef.current,
          homeGridOrder,
        });
      } else if (listPatch.pinned !== undefined) {
        await syncHomeGridListPin(id, Boolean(listPatch.pinned));
      }
    },
    [persistLists, persistSettings, syncHomeGridListPin]
  );

  const deleteList = useCallback(
    async (id: string) => {
      const nextLists = listsRef.current.filter((l) => l.id !== id);
      const nextTasks = tasksRef.current.map((t) =>
        t.listId === id ? { ...t, listId: undefined } : t
      );
      await Promise.all([
        persistLists(nextLists),
        persistTasks(nextTasks),
        syncHomeGridListPin(id, false),
      ]);
      triggerHaptic('light');
    },
    [persistLists, persistTasks, syncHomeGridListPin, triggerHaptic]
  );

  const reorderLists = useCallback(
    async (fromIndex: number, toIndex: number) => {
      const current = listsRef.current;
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= current.length ||
        toIndex >= current.length
      ) {
        return;
      }
      const next = [...current];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      await persistLists(next);
      triggerHaptic('light');
    },
    [persistLists, triggerHaptic]
  );

  const updateSettings = useCallback(
    async (patch: Partial<AppSettings>) => {
      const prevAllDay = settingsRef.current.defaultAllDayMinutes;
      await persistSettings({ ...settingsRef.current, ...patch });

      // Reschedule open date-only tasks when default all-day notification time changes
      if (
        patch.defaultAllDayMinutes !== undefined &&
        patch.defaultAllDayMinutes !== prevAllDay
      ) {
        const targets = tasksRef.current.filter(
          (t) =>
            !t.completed &&
            !t.deletedAt &&
            t.hasTime === false &&
            Boolean(t.dueAt) &&
            t.alertMode !== 'none'
        );
        if (targets.length === 0) return;

        const updates = new Map<
          string,
          { nativeAlarmId?: string; notificationId?: string; scheduledBackend: TaskItem['scheduledBackend'] }
        >();
        await Promise.all(
          targets.map(async (t) => {
            const version = bumpScheduleVersion(t.id);
            const schedule = await scheduleTaskAlert(
              t,
              resolveFireAt(t),
              resolveListName(t)
            );
            if (scheduleVersionRef.current.get(t.id) === version) {
              updates.set(t.id, {
                nativeAlarmId: schedule.nativeAlarmId,
                notificationId: schedule.notificationId,
                scheduledBackend: schedule.backend,
              });
            }
          })
        );
        if (updates.size > 0) {
          const next = tasksRef.current.map((t) => {
            const u = updates.get(t.id);
            return u ? { ...t, ...u } : t;
          });
          await persistTasks(next);
        }
      }
    },
    [bumpScheduleVersion, persistSettings, persistTasks, resolveFireAt, resolveListName]
  );

  const enableAlarmKit = useCallback(async () => {
    await requestAlarmKitPermission();
    await refreshPermissions();
  }, [refreshPermissions]);

  const enableNotifications = useCallback(async () => {
    await requestNotificationPermission();
    await refreshPermissions();
  }, [refreshPermissions]);

  const handledResponseIds = useRef<Set<string>>(new Set());

  const handleNotificationResponse = useCallback(
    (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const reqId = response.notification.request.identifier;
      const actionId = response.actionIdentifier;
      const dedupeKey = `${reqId}:${actionId}`;
      if (handledResponseIds.current.has(dedupeKey)) return;
      handledResponseIds.current.add(dedupeKey);

      const data = response.notification.request.content.data as
        | { taskId?: string; snoozeMinutes?: number }
        | undefined;
      if (!data?.taskId) return;

      if (actionId === ACTION_SNOOZE) {
        void snoozeTask(data.taskId, data.snoozeMinutes);
      } else if (actionId === ACTION_COMPLETE) {
        void toggleComplete(data.taskId);
      }
    },
    [snoozeTask, toggleComplete]
  );

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const responseSub = Notifications.addNotificationResponseReceivedListener(
      handleNotificationResponse
    );
    const receivedSub = Notifications.addNotificationReceivedListener(
      (notification) => {
        const data = notification.request.content.data as
          | { taskId?: string; snoozeMinutes?: number }
          | undefined;
        if (!data?.taskId) return;
        const task = tasksRef.current.find((t) => t.id === data.taskId);
        if (task && !task.completed) {
          void RouseAlarmKit.startSnoozeLiveActivity(
            task.id,
            task.title,
            task.notes ?? '',
            resolveListName(task),
            Date.now(),
            task.snoozeMinutes
          );
        }
      }
    );
    return () => {
      responseSub.remove();
      receivedSub.remove();
    };
  }, [handleNotificationResponse, resolveListName]);

  // Handle cold-start notification taps (e.g. tapping Snooze when the app was closed)
  useEffect(() => {
    if (!loaded || Platform.OS === 'web') return;
    const last = Notifications.getLastNotificationResponse();
    if (last) {
      handleNotificationResponse(last);
    }
  }, [loaded, handleNotificationResponse]);

  // Sync any tasks checked off directly from a Live Activity button + keep active snoozes synced
  useEffect(() => {
    if (!loaded || Platform.OS !== 'ios') return;
    const syncFromNative = async () => {
      const completedIds = await RouseAlarmKit.consumePendingCompletedTaskIds();
      if (completedIds.length > 0) {
        const idSet = new Set(completedIds);
        const now = Date.now();
        const next = tasksRef.current.map((t) =>
          idSet.has(t.id) && !t.completed
            ? {
                ...t,
                completed: true,
                completedAt: now,
                snoozedUntil: undefined,
                nativeAlarmId: undefined,
                notificationId: undefined,
                scheduledBackend: 'none' as const,
              }
            : t
        );
        await persistTasks(next);
      }

      const now = Date.now();
      const twoHoursAgo = now - 2 * 60 * 60 * 1000;
      for (const t of tasksRef.current) {
        if (t.completed) continue;
        if (t.snoozedUntil && t.snoozedUntil > now) {
          void RouseAlarmKit.startSnoozeLiveActivity(
            t.id,
            t.title,
            t.notes ?? '',
            resolveListName(t),
            t.snoozedUntil,
            t.snoozeMinutes
          );
        } else if (
          t.alertMode !== 'none' &&
          t.dueAt &&
          t.dueAt <= now &&
          t.dueAt >= twoHoursAgo
        ) {
          void RouseAlarmKit.startSnoozeLiveActivity(
            t.id,
            t.title,
            t.notes ?? '',
            resolveListName(t),
            t.dueAt,
            t.snoozeMinutes
          );
        }
      }
    };

    void syncFromNative();

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void syncFromNative();
      }
    });
    return () => {
      sub.remove();
    };
  }, [loaded, persistTasks, resolveListName]);

  const dataValue = useMemo<TaskDataContextValue>(
    () => ({ tasks, tasksById, loaded }),
    [tasks, tasksById, loaded]
  );

  const listDataValue = useMemo<ListDataContextValue>(
    () => ({ lists, listsById }),
    [lists, listsById]
  );

  const settingsValue = useMemo<TaskSettingsContextValue>(
    () => ({ settings, permissions }),
    [settings, permissions]
  );

  const uiValue = useMemo<TaskUIContextValue>(
    () => ({ expandedTaskId, draftTaskId }),
    [expandedTaskId, draftTaskId]
  );

  const actionsValue = useMemo<TaskActionsContextValue>(
    () => ({
      setExpandedTaskId,
      startDraftTask,
      clearDraftId,
      addTask,
      updateTask,
      moveTask,
      toggleComplete,
      toggleAlertMode,
      snoozeTask,
      deleteTask,
      restoreTask,
      emptyDeleted,
      clearCompleted,
      addList,
      updateList,
      deleteList,
      reorderLists,
      updateSettings,
      refreshPermissions,
      enableAlarmKit,
      enableNotifications,
    }),
    [
      startDraftTask,
      clearDraftId,
      addTask,
      updateTask,
      moveTask,
      toggleComplete,
      toggleAlertMode,
      snoozeTask,
      deleteTask,
      restoreTask,
      emptyDeleted,
      clearCompleted,
      addList,
      updateList,
      deleteList,
      reorderLists,
      updateSettings,
      refreshPermissions,
      enableAlarmKit,
      enableNotifications,
    ]
  );

  return (
    <TaskActionsContext.Provider value={actionsValue}>
      <TaskSettingsContext.Provider value={settingsValue}>
        <ListDataContext.Provider value={listDataValue}>
          <TaskDataContext.Provider value={dataValue}>
            <TaskUIContext.Provider value={uiValue}>
              {children}
            </TaskUIContext.Provider>
          </TaskDataContext.Provider>
        </ListDataContext.Provider>
      </TaskSettingsContext.Provider>
    </TaskActionsContext.Provider>
  );
}

export function useTaskData(): TaskDataContextValue {
  const ctx = useContext(TaskDataContext);
  if (!ctx) throw new Error('useTaskData must be used inside TaskProvider');
  return ctx;
}

export function useLists(): ListDataContextValue {
  const ctx = useContext(ListDataContext);
  if (!ctx) throw new Error('useLists must be used inside TaskProvider');
  return ctx;
}

export function useTaskSettings(): TaskSettingsContextValue {
  const ctx = useContext(TaskSettingsContext);
  if (!ctx) throw new Error('useTaskSettings must be used inside TaskProvider');
  return ctx;
}

export function useTaskUI(): TaskUIContextValue {
  const ctx = useContext(TaskUIContext);
  if (!ctx) throw new Error('useTaskUI must be used inside TaskProvider');
  return ctx;
}

export function useTaskActions(): TaskActionsContextValue {
  const ctx = useContext(TaskActionsContext);
  if (!ctx) throw new Error('useTaskActions must be used inside TaskProvider');
  return ctx;
}

export function useTasks(): TaskContextValue {
  const data = useTaskData();
  const listData = useLists();
  const settings = useTaskSettings();
  const ui = useTaskUI();
  const actions = useTaskActions();
  return useMemo(
    () => ({ ...data, ...listData, ...settings, ...ui, ...actions }),
    [data, listData, settings, ui, actions]
  );
}
