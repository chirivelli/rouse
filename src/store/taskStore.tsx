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
  DEFAULT_SETTINGS,
  type TaskItem,
} from '../types/task';

const TASKS_STORAGE_KEY = '@rouse/tasks/v1';
const SETTINGS_STORAGE_KEY = '@rouse/settings/v1';

interface AddTaskInput {
  title: string;
  notes?: string;
  dueAt?: number;
  alertMode?: AlertMode;
  snoozeMinutes?: number;
  detectedPhrase?: string;
}

interface UpdateTaskPatch {
  title?: string;
  notes?: string;
  dueAt?: number | undefined;
  alertMode?: AlertMode;
  snoozeMinutes?: number;
  snoozedUntil?: number | undefined;
}

interface TaskContextValue {
  tasks: TaskItem[];
  settings: AppSettings;
  permissions: AlertPermissionState;
  loaded: boolean;
  addTask: (input: AddTaskInput) => Promise<TaskItem>;
  updateTask: (id: string, patch: UpdateTaskPatch) => Promise<void>;
  toggleComplete: (id: string) => Promise<void>;
  toggleAlertMode: (id: string) => Promise<void>;
  snoozeTask: (id: string, minutes?: number) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  clearCompleted: () => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  refreshPermissions: () => Promise<void>;
  enableAlarmKit: () => Promise<void>;
  enableNotifications: () => Promise<void>;
}

const TaskContext = createContext<TaskContextValue | null>(null);

function buildInitialTasks(): TaskItem[] {
  const now = new Date();

  const in45m = new Date(now.getTime() + 45 * 60 * 1000);
  in45m.setSeconds(0, 0);

  const tonight = new Date(now);
  tonight.setHours(20, 0, 0, 0);
  if (tonight.getTime() <= now.getTime() + 15 * 60 * 1000) {
    tonight.setDate(tonight.getDate() + 1);
  }

  const tomorrowMorning = new Date(now);
  tomorrowMorning.setDate(tomorrowMorning.getDate() + 1);
  tomorrowMorning.setHours(7, 30, 0, 0);

  return [
    {
      id: generateUuid(),
      title: 'Take laundry out of the dryer',
      completed: false,
      createdAt: Date.now() - 120_000,
      dueAt: in45m.getTime(),
      alertMode: 'alarm',
      snoozeMinutes: 9,
      scheduledBackend: 'none',
      detectedPhrase: 'in 45m',
    },
    {
      id: generateUuid(),
      title: 'Send flight confirmation to Alex',
      completed: false,
      createdAt: Date.now() - 60_000,
      dueAt: tonight.getTime(),
      alertMode: 'notification',
      snoozeMinutes: 10,
      scheduledBackend: 'none',
      detectedPhrase: 'tonight',
    },
    {
      id: generateUuid(),
      title: 'Airport shuttle pickup',
      notes: 'Terminal 2, north curb',
      completed: false,
      createdAt: Date.now(),
      dueAt: tomorrowMorning.getTime(),
      alertMode: 'alarm',
      snoozeMinutes: 9,
      scheduledBackend: 'none',
      detectedPhrase: 'tomorrow at 7:30am',
    },
  ];
}

export function TaskProvider({ children }: { children: React.ReactNode }) {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [permissions, setPermissions] = useState<AlertPermissionState>({
    alarmKitSupported: false,
    alarmKitStatus: 'unsupported',
    notificationStatus: 'undetermined',
  });
  const [loaded, setLoaded] = useState(false);

  const tasksRef = useRef<TaskItem[]>(tasks);
  tasksRef.current = tasks;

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

  const refreshPermissions = useCallback(async () => {
    const state = await getAlertPermissions();
    setPermissions(state);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      await initializeAlertSystem();
      const [rawTasks, rawSettings, perms] = await Promise.all([
        AsyncStorage.getItem(TASKS_STORAGE_KEY),
        AsyncStorage.getItem(SETTINGS_STORAGE_KEY),
        getAlertPermissions(),
      ]);

      if (!active) return;

      if (rawSettings) {
        try {
          setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(rawSettings) });
        } catch {
          setSettings(DEFAULT_SETTINGS);
        }
      }

      if (rawTasks) {
        try {
          setTasks(JSON.parse(rawTasks));
        } catch {
          setTasks([]);
        }
      } else {
        const seeded = buildInitialTasks();
        setTasks(seeded);
        await AsyncStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(seeded));
      }

      setPermissions(perms);
      setLoaded(true);
    })();

    return () => {
      active = false;
    };
  }, []);

  const triggerHaptic = useCallback(
    (style: 'light' | 'medium' | 'success') => {
      if (!settingsRef.current.hapticsEnabled) return;
      if (style === 'success') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else if (style === 'medium') {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      } else {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    },
    []
  );

  const addTask = useCallback(
    async (input: AddTaskInput): Promise<TaskItem> => {
      const currentSettings = settingsRef.current;
      const alertMode: AlertMode =
        input.alertMode ??
        (input.dueAt ? currentSettings.defaultAlertMode : 'none');
      const snoozeMinutes =
        input.snoozeMinutes ?? currentSettings.defaultSnoozeMinutes;

      const draft: TaskItem = {
        id: generateUuid(),
        title: input.title.trim(),
        notes: input.notes?.trim() || undefined,
        completed: false,
        createdAt: Date.now(),
        dueAt: input.dueAt,
        alertMode,
        snoozeMinutes,
        detectedPhrase: input.detectedPhrase,
      };

      const schedule = await scheduleTaskAlert(draft);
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
    [persistTasks, refreshPermissions, triggerHaptic]
  );

  const updateTask = useCallback(
    async (id: string, patch: UpdateTaskPatch) => {
      const existing = tasksRef.current.find((t) => t.id === id);
      if (!existing) return;

      const updatedDraft: TaskItem = {
        ...existing,
        ...patch,
        title: patch.title !== undefined ? patch.title.trim() : existing.title,
      };

      // Clear snooze if dueAt was manually changed
      if ('dueAt' in patch && patch.dueAt !== existing.dueAt) {
        updatedDraft.snoozedUntil = undefined;
      }

      const schedule = await scheduleTaskAlert(updatedDraft);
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
    [persistTasks, refreshPermissions]
  );

  const toggleComplete = useCallback(
    async (id: string) => {
      const existing = tasksRef.current.find((t) => t.id === id);
      if (!existing) return;

      const nextCompleted = !existing.completed;
      const updatedDraft: TaskItem = {
        ...existing,
        completed: nextCompleted,
        completedAt: nextCompleted ? Date.now() : undefined,
        snoozedUntil: undefined,
      };

      if (nextCompleted) {
        await cancelTaskAlerts(existing);
        updatedDraft.nativeAlarmId = undefined;
        updatedDraft.notificationId = undefined;
        updatedDraft.scheduledBackend = 'none';
      } else {
        const schedule = await scheduleTaskAlert(updatedDraft);
        updatedDraft.nativeAlarmId = schedule.nativeAlarmId;
        updatedDraft.notificationId = schedule.notificationId;
        updatedDraft.scheduledBackend = schedule.backend;
      }

      const next = tasksRef.current.map((t) => (t.id === id ? updatedDraft : t));
      await persistTasks(next);
      triggerHaptic(nextCompleted ? 'success' : 'light');
    },
    [persistTasks, triggerHaptic]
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

      const snoozeMins = minutes ?? existing.snoozeMinutes ?? settingsRef.current.defaultSnoozeMinutes;
      const snoozedUntil = Date.now() + snoozeMins * 60 * 1000;

      const updatedDraft: TaskItem = {
        ...existing,
        completed: false,
        snoozeMinutes: snoozeMins,
        snoozedUntil,
        alertMode: existing.alertMode === 'none' ? 'alarm' : existing.alertMode,
      };

      const schedule = await scheduleTaskAlert(updatedDraft, snoozedUntil);
      const finalTask: TaskItem = {
        ...updatedDraft,
        nativeAlarmId: schedule.nativeAlarmId,
        notificationId: schedule.notificationId,
        scheduledBackend: schedule.backend,
      };

      const next = tasksRef.current.map((t) => (t.id === id ? finalTask : t));
      await persistTasks(next);
      triggerHaptic('medium');
    },
    [persistTasks, triggerHaptic]
  );

  const deleteTask = useCallback(
    async (id: string) => {
      const existing = tasksRef.current.find((t) => t.id === id);
      if (existing) {
        await cancelTaskAlerts(existing);
      }
      const next = tasksRef.current.filter((t) => t.id !== id);
      await persistTasks(next);
      triggerHaptic('light');
    },
    [persistTasks, triggerHaptic]
  );

  const clearCompleted = useCallback(async () => {
    const remaining = tasksRef.current.filter((t) => !t.completed);
    await persistTasks(remaining);
    triggerHaptic('light');
  }, [persistTasks, triggerHaptic]);

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    const next = { ...settingsRef.current, ...patch };
    setSettings(next);
    try {
      await AsyncStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  }, []);

  const enableAlarmKit = useCallback(async () => {
    await requestAlarmKitPermission();
    await refreshPermissions();
  }, [refreshPermissions]);

  const enableNotifications = useCallback(async () => {
    await requestNotificationPermission();
    await refreshPermissions();
  }, [refreshPermissions]);

  // Listen for iOS interactive notification actions (Snooze / Mark done)
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const actionId = response.actionIdentifier;
        const data = response.notification.request.content.data as
          | { taskId?: string; snoozeMinutes?: number }
          | undefined;
        if (!data?.taskId) return;

        if (actionId === ACTION_SNOOZE) {
          void snoozeTask(data.taskId, data.snoozeMinutes);
        } else if (actionId === ACTION_COMPLETE) {
          void toggleComplete(data.taskId);
        }
      }
    );

    return () => {
      sub.remove();
    };
  }, [snoozeTask, toggleComplete]);

  const value = useMemo<TaskContextValue>(
    () => ({
      tasks,
      settings,
      permissions,
      loaded,
      addTask,
      updateTask,
      toggleComplete,
      toggleAlertMode,
      snoozeTask,
      deleteTask,
      clearCompleted,
      updateSettings,
      refreshPermissions,
      enableAlarmKit,
      enableNotifications,
    }),
    [
      tasks,
      settings,
      permissions,
      loaded,
      addTask,
      updateTask,
      toggleComplete,
      toggleAlertMode,
      snoozeTask,
      deleteTask,
      clearCompleted,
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
