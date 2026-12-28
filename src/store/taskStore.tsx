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
import { rouseRepository } from '../db';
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
  type CustomRepeatConfig,
  DEFAULT_SETTINGS,
  INITIAL_TASK_SNOOZE_MINUTES,
  type ListItem,
  type RepeatRule,
  type TaskItem,
} from '../types/task';
import {
  dueToAlertTimestamp,
  dueToTimestamp,
  splitDueTimestamp,
} from '../utils/due';
import { computeNextOccurrence } from '../utils/repeat';

function needsAlertReschedule(prev: TaskItem, next: TaskItem): boolean {
  const hadHandle = Boolean(prev.nativeAlarmId || prev.notificationId);
  const wantsAlert =
    !next.completedAt &&
    !next.deletedAt &&
    next.alertMode !== 'none' &&
    Boolean(next.snoozedUntil ?? next.dueDate);

  if (!hadHandle && !wantsAlert) return false;
  if (hadHandle !== wantsAlert) return true;

  return (
    prev.dueDate !== next.dueDate ||
    prev.dueTime !== next.dueTime ||
    prev.repeat !== next.repeat ||
    prev.repeatCustom !== next.repeatCustom ||
    prev.repeatEndAt !== next.repeatEndAt ||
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
  listId?: string;
  dueDate?: string;
  dueTime?: string;
  alertMode?: AlertMode;
  snoozeMinutes?: number;
  detectedPhrase?: string;
}

export interface UpdateTaskPatch {
  title?: string;
  notes?: string;
  listId?: string | undefined;
  dueDate?: string | undefined;
  dueTime?: string | undefined;
  repeat?: RepeatRule | undefined;
  repeatCustom?: CustomRepeatConfig | undefined;
  repeatEndAt?: number | undefined;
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
    dueDate?: string;
    dueTime?: string;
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
    input: string | { name: string; icon?: string; color?: string; pinned?: boolean }
  ) => Promise<ListItem>;
  updateList: (
    id: string,
    patch:
      | string
      | {
          name?: string;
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
  const draftTaskIdRef = useRef<string | null>(draftTaskId);

  // Tracks per-task alert scheduling versions so out-of-order async schedule calls never clobber newer state
  const scheduleVersionRef = useRef<Map<string, number>>(new Map());
  // Tracks recently spawned next-occurrences so an immediate undo/uncheck cleanly reverts instead of forking
  const lastSpawnedByCompletedIdRef = useRef<
    Map<
      string,
      {
        spawnedId: string;
        repeat: RepeatRule;
        repeatCustom?: CustomRepeatConfig;
        repeatEndAt?: number;
      }
    >
  >(new Map());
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
    return rouseRepository.saveTasks(next);
  }, []);

  const persistLists = useCallback((next: ListItem[]) => {
    listsRef.current = next;
    const map = new Map<string, ListItem>();
    for (const l of next) map.set(l.id, l);
    listsByIdRef.current = map;
    setLists(next);
    return rouseRepository.saveLists(next);
  }, []);

  const persistSettings = useCallback((next: AppSettings) => {
    const stamped: AppSettings = { ...next, updatedAt: Date.now() };
    settingsRef.current = stamped;
    setSettings(stamped);
    return rouseRepository.saveSettings(stamped);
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
      const [snapshot, perms] = await Promise.all([
        rouseRepository.loadAll(),
        getAlertPermissions(),
      ]);

      if (!active) return;

      const nextListsMap = new Map<string, ListItem>();
      for (const l of snapshot.lists) nextListsMap.set(l.id, l);
      listsRef.current = snapshot.lists;
      listsByIdRef.current = nextListsMap;
      tasksRef.current = snapshot.tasks;
      settingsRef.current = snapshot.settings;

      setLists(snapshot.lists);
      setTasks(snapshot.tasks);
      setSettings(snapshot.settings);
      setPermissions(perms);
      setLoaded(true);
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
    (
      task: Pick<TaskItem, 'dueDate' | 'dueTime'>,
      overrideFireAt?: number
    ): number | undefined => {
      if (overrideFireAt !== undefined) return overrideFireAt;
      return dueToAlertTimestamp(
        task.dueDate,
        task.dueTime,
        settingsRef.current.defaultAllDayMinutes ?? 9 * 60
      );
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
      dueDate?: string;
      dueTime?: string;
      insertBeforeTaskId?: string;
      insertAfterTaskId?: string;
    }): Promise<string> => {
      // Discard any prior uncommitted empty draft before creating a new one
      const prevDraftId = draftTaskIdRef.current;
      const current = prevDraftId
        ? tasksRef.current.filter((t) => !(t.id === prevDraftId && !t.title.trim()))
        : tasksRef.current;
      const now = Date.now();
      let createdAt = now;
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

      const dueDate = defaults?.dueDate;
      const dueTime = dueDate ? defaults?.dueTime : undefined;
      const isDateOnly = Boolean(dueDate && !dueTime);
      const draft: TaskItem = {
        id: generateUuid(),
        title: defaults?.title ?? '',
        createdAt,
        updatedAt: now,
        listId: defaults?.listId,
        dueDate,
        dueTime,
        alertMode: dueDate
          ? isDateOnly
            ? 'notification'
            : settingsRef.current.defaultAlertMode
          : 'none',
        snoozeMinutes: INITIAL_TASK_SNOOZE_MINUTES,
        scheduledBackend: 'none',
      };

      const nextList = [...current];
      nextList.splice(insertIndex, 0, draft);

      // Update state & refs synchronously in one batch so TaskRow always mounts expanded.
      // Only persist to AsyncStorage if the draft already has a title; untitled drafts stay in-memory until committed.
      draftTaskIdRef.current = draft.id;
      setDraftTaskId(draft.id);
      setExpandedTaskId(draft.id);
      if (draft.title.trim()) {
        void persistTasks(nextList);
      } else {
        tasksRef.current = nextList;
        setTasks(nextList);
      }
      triggerHaptic('light');
      return draft.id;
    },
    [persistTasks, triggerHaptic]
  );

  const clearDraftId = useCallback((id: string) => {
    if (draftTaskIdRef.current === id) {
      draftTaskIdRef.current = null;
    }
    setDraftTaskId((prev) => (prev === id ? null : prev));
  }, []);

  const addTask = useCallback(
    async (input: AddTaskInput): Promise<TaskItem> => {
      const currentSettings = settingsRef.current;
      const now = Date.now();
      const dueDate = input.dueDate;
      const dueTime = dueDate ? input.dueTime : undefined;
      const isDateOnly = Boolean(dueDate && !dueTime);
      const alertMode: AlertMode =
        input.alertMode ??
        (dueDate
          ? isDateOnly
            ? 'notification'
            : currentSettings.defaultAlertMode
          : 'none');
      const snoozeMinutes = input.snoozeMinutes ?? INITIAL_TASK_SNOOZE_MINUTES;

      const draft: TaskItem = {
        id: generateUuid(),
        title: input.title.trim(),
        notes: input.notes?.trim() || undefined,
        createdAt: now,
        updatedAt: now,
        listId: input.listId,
        dueDate,
        dueTime,
        alertMode,
        snoozeMinutes,
        detectedPhrase: input.detectedPhrase,
        scheduledBackend: 'none',
      };

      let finalTask = draft;
      if (draft.alertMode !== 'none' && draft.dueDate) {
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
      const nextDueDate = 'dueDate' in patch ? patch.dueDate : existing.dueDate;
      const nextDueTime = nextDueDate
        ? 'dueTime' in patch
          ? patch.dueTime
          : existing.dueTime
        : undefined;

      const updatedDraft: TaskItem = {
        ...existing,
        ...patch,
        listId: nextListId,
        dueDate: nextDueDate,
        dueTime: nextDueTime,
        title: patch.title !== undefined ? patch.title.trim() : existing.title,
        updatedAt: Date.now(),
      };

      // Keep alertMode synced with dueDate: due tasks always notify unless marked Urgent/alarm;
      // tasks without a due date have no alert.
      if (!updatedDraft.dueDate) {
        updatedDraft.alertMode = 'none';
      } else if (updatedDraft.alertMode === 'none') {
        updatedDraft.alertMode = 'notification';
      }

      // Clear snooze if due schedule was manually changed or alert disabled
      const dueChanged =
        ('dueDate' in patch && nextDueDate !== existing.dueDate) ||
        ('dueTime' in patch && nextDueTime !== existing.dueTime);
      if (dueChanged) {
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
      const now = Date.now();
      const nextCompleted = !existing.completedAt;
      const updatedDraft: TaskItem = {
        ...existing,
        completedAt: nextCompleted ? now : undefined,
        updatedAt: now,
        snoozedUntil: undefined,
      };

      if (nextCompleted) {
        updatedDraft.nativeAlarmId = undefined;
        updatedDraft.notificationId = undefined;
        updatedDraft.scheduledBackend = 'none';

        // If this task repeats, detach the rule from the completed row and spawn the next occurrence
        let spawnedNext: TaskItem | null = null;
        const baseDueMs = dueToTimestamp(existing.dueDate, existing.dueTime);
        if (existing.repeat && baseDueMs !== undefined) {
          const seriesId = existing.seriesId ?? existing.id;
          updatedDraft.seriesId = seriesId;
          updatedDraft.occurrenceDate = existing.occurrenceDate ?? existing.dueDate;
          updatedDraft.repeat = undefined;
          updatedDraft.repeatCustom = undefined;
          updatedDraft.repeatEndAt = undefined;

          const nextDueAt = computeNextOccurrence(
            baseDueMs,
            existing.repeat,
            existing.repeatCustom,
            existing.repeatEndAt,
            now
          );
          if (nextDueAt !== undefined) {
            const { dueDate, dueTime } = splitDueTimestamp(
              nextDueAt,
              Boolean(existing.dueTime)
            );
            const alreadyExists = tasksRef.current.some(
              (t) =>
                !t.deletedAt &&
                t.seriesId === seriesId &&
                t.occurrenceDate === dueDate
            );
            if (!alreadyExists) {
              spawnedNext = {
                id: generateUuid(),
                title: existing.title,
                notes: existing.notes,
                createdAt: now,
                updatedAt: now,
                listId: existing.listId,
                dueDate,
                dueTime,
                repeat: existing.repeat,
                repeatCustom: existing.repeatCustom,
                repeatEndAt: existing.repeatEndAt,
                seriesId,
                occurrenceDate: dueDate,
                alertMode: existing.alertMode,
                snoozeMinutes: existing.snoozeMinutes,
                scheduledBackend: 'none',
              };
              lastSpawnedByCompletedIdRef.current.set(id, {
                spawnedId: spawnedNext.id,
                repeat: existing.repeat,
                repeatCustom: existing.repeatCustom,
                repeatEndAt: existing.repeatEndAt,
              });
            }
          }
        }

        const nextList: TaskItem[] = [];
        for (const t of tasksRef.current) {
          if (t.id === id) {
            nextList.push(updatedDraft);
            if (spawnedNext) nextList.push(spawnedNext);
          } else {
            nextList.push(t);
          }
        }

        await persistTasks(nextList);
        await cancelTaskAlerts(existing);
        void RouseAlarmKit.endSnoozeLiveActivity(existing.id);

        if (spawnedNext && spawnedNext.alertMode !== 'none') {
          const spawnId = spawnedNext.id;
          const schedule = await scheduleTaskAlert(
            spawnedNext,
            resolveFireAt(spawnedNext),
            resolveListName(spawnedNext)
          );
          const withSchedule = tasksRef.current.map((t) =>
            t.id === spawnId
              ? {
                  ...t,
                  nativeAlarmId: schedule.nativeAlarmId,
                  notificationId: schedule.notificationId,
                  scheduledBackend: schedule.backend,
                }
              : t
          );
          await persistTasks(withSchedule);
        }
      } else {
        // If this was just checked off in the current session, cleanly revert the spawned next occurrence
        const undoInfo = lastSpawnedByCompletedIdRef.current.get(id);
        let spawnedToRemove: TaskItem | undefined;
        if (undoInfo) {
          lastSpawnedByCompletedIdRef.current.delete(id);
          const candidate = tasksRef.current.find((t) => t.id === undoInfo.spawnedId);
          if (candidate && !candidate.completedAt && !candidate.deletedAt) {
            spawnedToRemove = candidate;
            updatedDraft.repeat = undoInfo.repeat;
            updatedDraft.repeatCustom = undoInfo.repeatCustom;
            updatedDraft.repeatEndAt = undoInfo.repeatEndAt;
          }
        }

        const optimistic = tasksRef.current
          .filter((t) => !spawnedToRemove || t.id !== spawnedToRemove.id)
          .map((t) => (t.id === id ? updatedDraft : t));
        tasksRef.current = optimistic;
        setTasks(optimistic);

        if (spawnedToRemove) {
          bumpScheduleVersion(spawnedToRemove.id);
          await cancelTaskAlerts(spawnedToRemove);
        }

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
          ? existing.dueDate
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
      const now = Date.now();
      const snoozedUntil = now + snoozeMins * 60 * 1000;

      const updatedDraft: TaskItem = {
        ...existing,
        completedAt: undefined,
        updatedAt: now,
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
        const now = Date.now();
        const next = tasksRef.current.map((t) =>
          t.id === id
            ? {
                ...t,
                deletedAt: now,
                updatedAt: now,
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
        updatedAt: Date.now(),
      };

      if (!restoredDraft.completedAt && restoredDraft.dueDate && restoredDraft.alertMode !== 'none') {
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
    const remaining = tasksRef.current.filter((t) => !t.completedAt || Boolean(t.deletedAt));
    await persistTasks(remaining);
    triggerHaptic('light');
  }, [persistTasks, triggerHaptic]);

  // Lists CRUD
  const addList = useCallback(
    async (
      input: string | { name: string; icon?: string; color?: string; pinned?: boolean }
    ): Promise<ListItem> => {
      const data = typeof input === 'string' ? { name: input } : input;
      const now = Date.now();
      const list: ListItem = {
        id: generateUuid(),
        name: data.name.trim(),
        icon: data.icon,
        color: data.color,
        pinned: Boolean(data.pinned),
        createdAt: now,
        updatedAt: now,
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
            icon?: string;
            color?: string;
            pinned?: boolean;
            unpinnedIndex?: number;
            homeGridOrder?: string[];
          }
    ) => {
      const data = typeof patch === 'string' ? { name: patch } : patch;
      const { unpinnedIndex, homeGridOrder, ...listPatch } = data;
      const now = Date.now();
      let next = listsRef.current.map((l) =>
        l.id === id
          ? {
              ...l,
              ...listPatch,
              name: listPatch.name !== undefined ? listPatch.name.trim() : l.name,
              updatedAt: now,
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
      const now = Date.now();
      const nextLists = listsRef.current.filter((l) => l.id !== id);
      const nextTasks = tasksRef.current.map((t) =>
        t.listId === id ? { ...t, listId: undefined, updatedAt: now } : t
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
            !t.completedAt &&
            !t.deletedAt &&
            Boolean(t.dueDate && !t.dueTime) &&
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
        if (task && !task.completedAt) {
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
        const spawned: TaskItem[] = [];
        const next: TaskItem[] = [];

        for (const t of tasksRef.current) {
          if (idSet.has(t.id) && !t.completedAt) {
            const baseDueMs = dueToTimestamp(t.dueDate, t.dueTime);
            const hasRepeat = Boolean(t.repeat && baseDueMs !== undefined);
            const seriesId = hasRepeat ? (t.seriesId ?? t.id) : t.seriesId;

            next.push({
              ...t,
              completedAt: now,
              updatedAt: now,
              seriesId,
              occurrenceDate: hasRepeat ? (t.occurrenceDate ?? t.dueDate) : t.occurrenceDate,
              repeat: hasRepeat ? undefined : t.repeat,
              repeatCustom: hasRepeat ? undefined : t.repeatCustom,
              repeatEndAt: hasRepeat ? undefined : t.repeatEndAt,
              snoozedUntil: undefined,
              nativeAlarmId: undefined,
              notificationId: undefined,
              scheduledBackend: 'none' as const,
            });
            if (t.repeat && baseDueMs !== undefined && seriesId) {
              const nextDueAt = computeNextOccurrence(
                baseDueMs,
                t.repeat,
                t.repeatCustom,
                t.repeatEndAt,
                now
              );
              if (nextDueAt !== undefined) {
                const { dueDate, dueTime } = splitDueTimestamp(
                  nextDueAt,
                  Boolean(t.dueTime)
                );
                const alreadyExists =
                  tasksRef.current.some(
                    (other) =>
                      !other.deletedAt &&
                      other.seriesId === seriesId &&
                      other.occurrenceDate === dueDate
                  ) ||
                  spawned.some(
                    (other) =>
                      other.seriesId === seriesId &&
                      other.occurrenceDate === dueDate
                  );
                if (!alreadyExists) {
                  const nextOcc: TaskItem = {
                    id: generateUuid(),
                    title: t.title,
                    notes: t.notes,
                    createdAt: now,
                    updatedAt: now,
                    listId: t.listId,
                    dueDate,
                    dueTime,
                    repeat: t.repeat,
                    repeatCustom: t.repeatCustom,
                    repeatEndAt: t.repeatEndAt,
                    seriesId,
                    occurrenceDate: dueDate,
                    alertMode: t.alertMode,
                    snoozeMinutes: t.snoozeMinutes,
                    scheduledBackend: 'none',
                  };
                  next.push(nextOcc);
                  spawned.push(nextOcc);
                }
              }
            }
          } else {
            next.push(t);
          }
        }
        await persistTasks(next);

        if (spawned.length > 0) {
          const scheduleUpdates = new Map<
            string,
            { nativeAlarmId?: string; notificationId?: string; scheduledBackend: TaskItem['scheduledBackend'] }
          >();
          await Promise.all(
            spawned.map(async (item) => {
              if (item.alertMode === 'none') return;
              const schedule = await scheduleTaskAlert(
                item,
                resolveFireAt(item),
                resolveListName(item)
              );
              scheduleUpdates.set(item.id, {
                nativeAlarmId: schedule.nativeAlarmId,
                notificationId: schedule.notificationId,
                scheduledBackend: schedule.backend,
              });
            })
          );
          if (scheduleUpdates.size > 0) {
            const updated = tasksRef.current.map((t) => {
              const u = scheduleUpdates.get(t.id);
              return u ? { ...t, ...u } : t;
            });
            await persistTasks(updated);
          }
        }
      }

      const now = Date.now();
      const twoHoursAgo = now - 2 * 60 * 60 * 1000;
      for (const t of tasksRef.current) {
        if (t.completedAt) continue;
        const alertTs = resolveFireAt(t);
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
          alertTs &&
          alertTs <= now &&
          alertTs >= twoHoursAgo
        ) {
          void RouseAlarmKit.startSnoozeLiveActivity(
            t.id,
            t.title,
            t.notes ?? '',
            resolveListName(t),
            alertTs,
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
