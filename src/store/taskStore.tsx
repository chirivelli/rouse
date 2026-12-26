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
  type ListHeading,
  type ListItem,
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

interface AddTaskInput {
  title: string;
  notes?: string;
  checklist?: ChecklistItem[];
  listId?: string;
  headingId?: string;
  dueAt?: number;
  hasTime?: boolean;
  alertMode?: AlertMode;
  snoozeMinutes?: number;
  detectedPhrase?: string;
}

interface UpdateTaskPatch {
  title?: string;
  notes?: string;
  checklist?: ChecklistItem[];
  listId?: string | undefined;
  headingId?: string | undefined;
  dueAt?: number | undefined;
  hasTime?: boolean | undefined;
  alertMode?: AlertMode;
  snoozeMinutes?: number;
  snoozedUntil?: number | undefined;
}

interface TaskContextValue {
  tasks: TaskItem[];
  lists: ListItem[];
  settings: AppSettings;
  permissions: AlertPermissionState;
  loaded: boolean;
  expandedTaskId: string | null;
  draftTaskId: string | null;
  setExpandedTaskId: (id: string | null) => void;
  startDraftTask: (defaults?: {
    title?: string;
    listId?: string;
    headingId?: string;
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
      headingId?: string | undefined;
      hasHeadingChange?: boolean;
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
    patch: string | { name?: string; notes?: string; icon?: string; color?: string; pinned?: boolean }
  ) => Promise<void>;
  deleteList: (id: string) => Promise<void>;
  reorderLists: (fromIndex: number, toIndex: number) => Promise<void>;
  addListHeading: (listId: string, title: string) => Promise<ListHeading | undefined>;
  renameListHeading: (listId: string, headingId: string, title: string) => Promise<void>;
  moveListHeading: (listId: string, headingId: string, direction: -1 | 1) => Promise<void>;
  reorderListHeading: (listId: string, fromIndex: number, toIndex: number) => Promise<void>;
  deleteListHeading: (listId: string, headingId: string) => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  refreshPermissions: () => Promise<void>;
  enableAlarmKit: () => Promise<void>;
  enableNotifications: () => Promise<void>;
}

const TaskContext = createContext<TaskContextValue | null>(null);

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
  tasksRef.current = tasks;

  const listsRef = useRef<ListItem[]>(lists);
  listsRef.current = lists;

  const settingsRef = useRef<AppSettings>(settings);
  settingsRef.current = settings;

  const persistTasks = useCallback(async (next: TaskItem[]) => {
    setTasks(next);
    try {
      await AsyncStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage write error
    }
  }, []);

  const persistLists = useCallback(async (next: ListItem[]) => {
    setLists(next);
    try {
      await AsyncStorage.setItem(LISTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage write error
    }
  }, []);

  const persistSettings = useCallback(async (next: AppSettings) => {
    settingsRef.current = next;
    setSettings(next);
    try {
      await AsyncStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage write error
    }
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
          setSettings(merged);
        } catch {
          setSettings(DEFAULT_SETTINGS);
        }
      }

      if (rawLists) {
        try {
          setLists(JSON.parse(rawLists));
        } catch {
          setLists([]);
        }
      } else {
        setLists([]);
      }

      if (rawTasks) {
        try {
          setTasks(JSON.parse(rawTasks));
        } catch {
          setTasks([]);
        }
      } else {
        setTasks([]);
      }

      setPermissions(perms);
      setLoaded(true);
    })();

    return () => {
      active = false;
    };
  }, []);

  const resolveListName = useCallback((task: Pick<TaskItem, 'listId'>): string => {
    if (task.listId) {
      const list = listsRef.current.find((l) => l.id === task.listId);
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
      headingId?: string;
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
        headingId: defaults?.listId ? defaults?.headingId : undefined,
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
        headingId: input.listId ? input.headingId : undefined,
        dueAt: input.dueAt,
        hasTime: input.dueAt ? (isDateOnly ? false : true) : undefined,
        alertMode,
        snoozeMinutes,
        detectedPhrase: input.detectedPhrase,
      };

      const schedule = await scheduleTaskAlert(
        draft,
        resolveFireAt(draft),
        resolveListName(draft)
      );
      const finalTask: TaskItem = {
        ...draft,
        nativeAlarmId: schedule.nativeAlarmId,
        notificationId: schedule.notificationId,
        scheduledBackend: schedule.backend,
      };

      await persistTasks([finalTask, ...tasksRef.current]);
      await refreshPermissions();
      triggerHaptic('medium');
      return finalTask;
    },
    [persistTasks, refreshPermissions, resolveListName, triggerHaptic]
  );

  const updateTask = useCallback(
    async (id: string, patch: UpdateTaskPatch) => {
      const existing = tasksRef.current.find((t) => t.id === id);
      if (!existing) return;

      const nextListId = 'listId' in patch ? patch.listId : existing.listId;
      const listChanged = 'listId' in patch && patch.listId !== existing.listId;
      const nextHeadingId = listChanged
        ? patch.headingId
        : 'headingId' in patch
          ? patch.headingId
          : existing.headingId;

      const updatedDraft: TaskItem = {
        ...existing,
        ...patch,
        listId: nextListId,
        headingId: nextListId ? nextHeadingId : undefined,
        title: patch.title !== undefined ? patch.title.trim() : existing.title,
      };

      // Clear snooze if dueAt was manually changed or alert disabled
      if ('dueAt' in patch && patch.dueAt !== existing.dueAt) {
        updatedDraft.snoozedUntil = undefined;
        void RouseAlarmKit.endSnoozeLiveActivity(existing.id);
      } else if (patch.alertMode === 'none') {
        updatedDraft.snoozedUntil = undefined;
        void RouseAlarmKit.endSnoozeLiveActivity(existing.id);
      }

      // Optimistically reflect the update immediately so UI transitions (like drag-and-drop) are instant
      const optimisticNext = tasksRef.current.map((t) =>
        t.id === id ? updatedDraft : t
      );
      setTasks(optimisticNext);

      const schedule = await scheduleTaskAlert(
        updatedDraft,
        resolveFireAt(updatedDraft),
        resolveListName(updatedDraft)
      );
      const finalTask: TaskItem = {
        ...updatedDraft,
        nativeAlarmId: schedule.nativeAlarmId,
        notificationId: schedule.notificationId,
        scheduledBackend: schedule.backend,
      };

      const next = tasksRef.current.map((t) => (t.id === id ? finalTask : t));
      await persistTasks(next);
      await refreshPermissions();
    },
    [persistTasks, refreshPermissions, resolveListName]
  );

  const moveTask = useCallback(
    async (
      id: string,
      options: {
        headingId?: string | undefined;
        hasHeadingChange?: boolean;
        insertBeforeTaskId?: string;
        insertAfterTaskId?: string;
      }
    ) => {
      const current = tasksRef.current;
      const existing = current.find((t) => t.id === id);
      if (!existing) return;

      const updated: TaskItem = options.hasHeadingChange
        ? {
            ...existing,
            headingId: existing.listId ? options.headingId : undefined,
          }
        : existing;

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
      nextList.splice(insertIndex, 0, updated);
      await persistTasks(nextList);
    },
    [persistTasks]
  );

  const toggleComplete = useCallback(
    async (id: string) => {
      const existing = tasksRef.current.find((t) => t.id === id);
      if (!existing) return;

      const nextCompleted = !existing.completed;
      const updatedDraft: TaskItem = {
        ...existing,
        completed: nextCompleted,
        completedAt: nextCompleted ? Date.now() : existing.completedAt,
        snoozedUntil: undefined,
      };

      if (nextCompleted) {
        await cancelTaskAlerts(existing);
        void RouseAlarmKit.endSnoozeLiveActivity(existing.id);
        updatedDraft.nativeAlarmId = undefined;
        updatedDraft.notificationId = undefined;
        updatedDraft.scheduledBackend = 'none';
      } else {
        const schedule = await scheduleTaskAlert(
        updatedDraft,
        resolveFireAt(updatedDraft),
        resolveListName(updatedDraft)
      );
        updatedDraft.nativeAlarmId = schedule.nativeAlarmId;
        updatedDraft.notificationId = schedule.notificationId;
        updatedDraft.scheduledBackend = schedule.backend;
      }

      const next = tasksRef.current.map((t) => (t.id === id ? updatedDraft : t));
      await persistTasks(next);
      triggerHaptic(nextCompleted ? 'success' : 'light');
    },
    [persistTasks, resolveListName, triggerHaptic]
  );

  const toggleAlertMode = useCallback(
    async (id: string) => {
      const existing = tasksRef.current.find((t) => t.id === id);
      if (!existing) return;

      const nextMode: AlertMode =
        existing.alertMode === 'alarm'
          ? 'notification'
          : existing.alertMode === 'notification'
            ? 'none'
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

      const listName = resolveListName(updatedDraft);
      const schedule = await scheduleTaskAlert(updatedDraft, snoozedUntil, listName);
      const finalTask: TaskItem = {
        ...updatedDraft,
        nativeAlarmId: schedule.nativeAlarmId,
        notificationId: schedule.notificationId,
        scheduledBackend: schedule.backend,
      };

      const next = tasksRef.current.map((t) => (t.id === id ? finalTask : t));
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
    [persistTasks, resolveListName, triggerHaptic]
  );

  const deleteTask = useCallback(
    async (id: string, options?: { permanent?: boolean }) => {
      const existing = tasksRef.current.find((t) => t.id === id);
      if (!existing) return;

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
    [persistTasks, triggerHaptic]
  );

  const restoreTask = useCallback(
    async (id: string) => {
      const existing = tasksRef.current.find((t) => t.id === id);
      if (!existing || !existing.deletedAt) return;

      const restoredDraft: TaskItem = {
        ...existing,
        deletedAt: undefined,
      };

      if (!restoredDraft.completed && restoredDraft.dueAt && restoredDraft.alertMode !== 'none') {
        const schedule = await scheduleTaskAlert(
          restoredDraft,
          resolveFireAt(restoredDraft),
          resolveListName(restoredDraft)
        );
        restoredDraft.nativeAlarmId = schedule.nativeAlarmId;
        restoredDraft.notificationId = schedule.notificationId;
        restoredDraft.scheduledBackend = schedule.backend;
      }

      const next = tasksRef.current.map((t) => (t.id === id ? restoredDraft : t));
      await persistTasks(next);
      triggerHaptic('light');
    },
    [persistTasks, resolveListName, triggerHaptic]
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
      patch: string | { name?: string; notes?: string; icon?: string; color?: string; pinned?: boolean }
    ) => {
      const data = typeof patch === 'string' ? { name: patch } : patch;
      const next = listsRef.current.map((l) =>
        l.id === id
          ? {
              ...l,
              ...data,
              name: data.name !== undefined ? data.name.trim() : l.name,
            }
          : l
      );
      await persistLists(next);

      if (data.pinned !== undefined) {
        await syncHomeGridListPin(id, Boolean(data.pinned));
      }
    },
    [persistLists, syncHomeGridListPin]
  );

  const deleteList = useCallback(
    async (id: string) => {
      const nextLists = listsRef.current.filter((l) => l.id !== id);
      const nextTasks = tasksRef.current.map((t) =>
        t.listId === id ? { ...t, listId: undefined, headingId: undefined } : t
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

  const addListHeading = useCallback(
    async (listId: string, title: string): Promise<ListHeading | undefined> => {
      const trimmed = title.trim();
      if (!trimmed) return undefined;
      const heading: ListHeading = {
        id: generateUuid(),
        title: trimmed,
      };
      const nextLists = listsRef.current.map((l) =>
        l.id === listId
          ? { ...l, headings: [...(l.headings ?? []), heading] }
          : l
      );
      await persistLists(nextLists);
      triggerHaptic('light');
      return heading;
    },
    [persistLists, triggerHaptic]
  );

  const renameListHeading = useCallback(
    async (listId: string, headingId: string, title: string) => {
      const trimmed = title.trim();
      if (!trimmed) return;
      const nextLists = listsRef.current.map((l) =>
        l.id === listId
          ? {
              ...l,
              headings: (l.headings ?? []).map((h) =>
                h.id === headingId ? { ...h, title: trimmed } : h
              ),
            }
          : l
      );
      await persistLists(nextLists);
    },
    [persistLists]
  );

  const moveListHeading = useCallback(
    async (listId: string, headingId: string, direction: -1 | 1) => {
      const list = listsRef.current.find((l) => l.id === listId);
      if (!list?.headings) return;
      const idx = list.headings.findIndex((h) => h.id === headingId);
      const target = idx + direction;
      if (idx === -1 || target < 0 || target >= list.headings.length) return;
      const reordered = [...list.headings];
      const [moved] = reordered.splice(idx, 1);
      reordered.splice(target, 0, moved);
      const nextLists = listsRef.current.map((l) =>
        l.id === listId ? { ...l, headings: reordered } : l
      );
      await persistLists(nextLists);
      triggerHaptic('light');
    },
    [persistLists, triggerHaptic]
  );

  const reorderListHeading = useCallback(
    async (listId: string, fromIndex: number, toIndex: number) => {
      const list = listsRef.current.find((l) => l.id === listId);
      if (!list?.headings) return;
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= list.headings.length ||
        toIndex >= list.headings.length
      ) {
        return;
      }
      const reordered = [...list.headings];
      const [moved] = reordered.splice(fromIndex, 1);
      reordered.splice(toIndex, 0, moved);
      const nextLists = listsRef.current.map((l) =>
        l.id === listId ? { ...l, headings: reordered } : l
      );
      await persistLists(nextLists);
      triggerHaptic('light');
    },
    [persistLists, triggerHaptic]
  );

  const deleteListHeading = useCallback(
    async (listId: string, headingId: string) => {
      const nextLists = listsRef.current.map((l) =>
        l.id === listId
          ? {
              ...l,
              headings: (l.headings ?? []).filter((h) => h.id !== headingId),
            }
          : l
      );
      const nextTasks = tasksRef.current.map((t) =>
        t.listId === listId && t.headingId === headingId
          ? { ...t, headingId: undefined }
          : t
      );
      await Promise.all([persistLists(nextLists), persistTasks(nextTasks)]);
      triggerHaptic('light');
    },
    [persistLists, persistTasks, triggerHaptic]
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
        const updatedTasks = await Promise.all(
          tasksRef.current.map(async (t) => {
            if (t.completed || t.deletedAt || t.hasTime !== false || !t.dueAt || t.alertMode === 'none') {
              return t;
            }
            const schedule = await scheduleTaskAlert(
              t,
              resolveFireAt(t),
              resolveListName(t)
            );
            return {
              ...t,
              nativeAlarmId: schedule.nativeAlarmId,
              notificationId: schedule.notificationId,
              scheduledBackend: schedule.backend,
            };
          })
        );
        await persistTasks(updatedTasks);
      }
    },
    [persistSettings, persistTasks, resolveFireAt, resolveListName]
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

  const value = useMemo<TaskContextValue>(
    () => ({
      tasks,
      lists,
      settings,
      permissions,
      loaded,
      expandedTaskId,
      draftTaskId,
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
      addListHeading,
      renameListHeading,
      moveListHeading,
      reorderListHeading,
      deleteListHeading,
      updateSettings,
      refreshPermissions,
      enableAlarmKit,
      enableNotifications,
    }),
    [
      tasks,
      lists,
      settings,
      permissions,
      loaded,
      expandedTaskId,
      draftTaskId,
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
      addListHeading,
      renameListHeading,
      moveListHeading,
      reorderListHeading,
      deleteListHeading,
      updateSettings,
      refreshPermissions,
      enableAlarmKit,
      enableNotifications,
    ]
  );

  return <TaskContext.Provider value={value}>{children}</TaskContext.Provider>;
}

export function useTasks(): TaskContextValue {
  const ctx = useContext(TaskContext);
  if (!ctx) {
    throw new Error('useTasks must be used inside TaskProvider');
  }
  return ctx;
}
