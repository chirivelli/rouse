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
import { AppState } from 'react-native';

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
  type AreaItem,
  type ChecklistItem,
  DEFAULT_SETTINGS,
  DEFAULT_SMART_LISTS,
  INITIAL_TASK_SNOOZE_MINUTES,
  type ProjectHeading,
  type ProjectItem,
  type SmartListConfig,
  type TaskItem,
} from '../types/task';

const TASKS_STORAGE_KEY = '@rouse/tasks/v1';
const AREAS_STORAGE_KEY = '@rouse/areas/v1';
const PROJECTS_STORAGE_KEY = '@rouse/projects/v1';
const SETTINGS_STORAGE_KEY = '@rouse/settings/v1';

interface AddTaskInput {
  title: string;
  notes?: string;
  checklist?: ChecklistItem[];
  projectId?: string;
  headingId?: string;
  areaId?: string;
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
  projectId?: string | undefined;
  headingId?: string | undefined;
  areaId?: string | undefined;
  dueAt?: number | undefined;
  hasTime?: boolean | undefined;
  alertMode?: AlertMode;
  snoozeMinutes?: number;
  snoozedUntil?: number | undefined;
}

interface TaskContextValue {
  tasks: TaskItem[];
  areas: AreaItem[];
  projects: ProjectItem[];
  settings: AppSettings;
  permissions: AlertPermissionState;
  loaded: boolean;
  expandedTaskId: string | null;
  draftTaskId: string | null;
  setExpandedTaskId: (id: string | null) => void;
  startDraftTask: (defaults?: {
    title?: string;
    projectId?: string;
    headingId?: string;
    areaId?: string;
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
  addArea: (
    input: string | { name: string; icon?: string; color?: string }
  ) => Promise<AreaItem>;
  updateArea: (
    id: string,
    patch: string | { name?: string; icon?: string; color?: string }
  ) => Promise<void>;
  deleteArea: (id: string) => Promise<void>;
  addProject: (input: { name: string; notes?: string; areaId?: string }) => Promise<ProjectItem>;
  updateProject: (
    id: string,
    patch: { name?: string; notes?: string; areaId?: string | undefined; completed?: boolean }
  ) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  addProjectHeading: (projectId: string, title: string) => Promise<ProjectHeading | undefined>;
  renameProjectHeading: (projectId: string, headingId: string, title: string) => Promise<void>;
  moveProjectHeading: (projectId: string, headingId: string, direction: -1 | 1) => Promise<void>;
  reorderProjectHeading: (projectId: string, fromIndex: number, toIndex: number) => Promise<void>;
  deleteProjectHeading: (projectId: string, headingId: string) => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  refreshPermissions: () => Promise<void>;
  enableAlarmKit: () => Promise<void>;
  enableNotifications: () => Promise<void>;
}

const TaskContext = createContext<TaskContextValue | null>(null);

function buildInitialData(): {
  areas: AreaItem[];
  projects: ProjectItem[];
  tasks: TaskItem[];
} {
  const now = new Date();
  const personalAreaId = generateUuid();
  const workAreaId = generateUuid();
  const tripProjectId = generateUuid();
  const launchProjectId = generateUuid();

  const areas: AreaItem[] = [
    {
      id: personalAreaId,
      name: 'Personal',
      icon: 'home',
      color: '#5E5CE6',
      createdAt: Date.now() - 300_000,
    },
    {
      id: workAreaId,
      name: 'Work',
      icon: 'briefcase',
      color: '#2F7CF6',
      createdAt: Date.now() - 290_000,
    },
  ];

  const projects: ProjectItem[] = [
    {
      id: tripProjectId,
      name: 'Weekend Trip',
      notes: 'Flights, packing, and airport shuttle',
      areaId: personalAreaId,
      createdAt: Date.now() - 250_000,
    },
    {
      id: launchProjectId,
      name: 'Q4 Launch',
      notes: 'Final checks before release',
      areaId: workAreaId,
      createdAt: Date.now() - 240_000,
    },
  ];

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

  const tasks: TaskItem[] = [
    {
      id: generateUuid(),
      title: 'Take laundry out of the dryer',
      completed: false,
      createdAt: Date.now() - 120_000,
      areaId: personalAreaId,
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
      projectId: tripProjectId,
      areaId: personalAreaId,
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
      createdAt: Date.now() - 30_000,
      projectId: tripProjectId,
      areaId: personalAreaId,
      dueAt: tomorrowMorning.getTime(),
      alertMode: 'alarm',
      snoozeMinutes: 9,
      scheduledBackend: 'none',
      detectedPhrase: 'tomorrow at 7:30am',
    },
    {
      id: generateUuid(),
      title: 'Review release checklist',
      completed: false,
      createdAt: Date.now() - 10_000,
      projectId: launchProjectId,
      areaId: workAreaId,
      alertMode: 'none',
      snoozeMinutes: 9,
      scheduledBackend: 'none',
    },
  ];

  return { areas, projects, tasks };
}

export function TaskProvider({ children }: { children: React.ReactNode }) {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [areas, setAreas] = useState<AreaItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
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

  const areasRef = useRef<AreaItem[]>(areas);
  areasRef.current = areas;

  const projectsRef = useRef<ProjectItem[]>(projects);
  projectsRef.current = projects;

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

  const persistAreas = useCallback(async (next: AreaItem[]) => {
    setAreas(next);
    try {
      await AsyncStorage.setItem(AREAS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage write error
    }
  }, []);

  const persistProjects = useCallback(async (next: ProjectItem[]) => {
    setProjects(next);
    try {
      await AsyncStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(next));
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
      const [rawTasks, rawAreas, rawProjects, rawSettings, perms] =
        await Promise.all([
          AsyncStorage.getItem(TASKS_STORAGE_KEY),
          AsyncStorage.getItem(AREAS_STORAGE_KEY),
          AsyncStorage.getItem(PROJECTS_STORAGE_KEY),
          AsyncStorage.getItem(SETTINGS_STORAGE_KEY),
          getAlertPermissions(),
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

      const initial = buildInitialData();

      if (rawAreas) {
        try {
          setAreas(JSON.parse(rawAreas));
        } catch {
          setAreas([]);
        }
      } else {
        setAreas(initial.areas);
        await AsyncStorage.setItem(
          AREAS_STORAGE_KEY,
          JSON.stringify(initial.areas)
        );
      }

      if (rawProjects) {
        try {
          setProjects(JSON.parse(rawProjects));
        } catch {
          setProjects([]);
        }
      } else {
        setProjects(initial.projects);
        await AsyncStorage.setItem(
          PROJECTS_STORAGE_KEY,
          JSON.stringify(initial.projects)
        );
      }

      if (rawTasks) {
        try {
          setTasks(JSON.parse(rawTasks));
        } catch {
          setTasks([]);
        }
      } else {
        setTasks(initial.tasks);
        await AsyncStorage.setItem(
          TASKS_STORAGE_KEY,
          JSON.stringify(initial.tasks)
        );
      }

      setPermissions(perms);
      setLoaded(true);
    })();

    return () => {
      active = false;
    };
  }, []);

  const resolveListName = useCallback((task: Pick<TaskItem, 'projectId' | 'areaId'>): string => {
    if (task.projectId) {
      const pr = projectsRef.current.find((p) => p.id === task.projectId);
      if (pr) return pr.name;
    }
    if (task.areaId) {
      const ar = areasRef.current.find((a) => a.id === task.areaId);
      if (ar) return ar.name;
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
    if (!settingsRef.current.hapticsEnabled) return;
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
      projectId?: string;
      headingId?: string;
      areaId?: string;
      dueAt?: number;
      hasTime?: boolean;
      insertBeforeTaskId?: string;
      insertAfterTaskId?: string;
    }): Promise<string> => {
      const parentProject = defaults?.projectId
        ? projectsRef.current.find((p) => p.id === defaults.projectId)
        : undefined;
      const resolvedAreaId = parentProject?.areaId ?? defaults?.areaId;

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
        projectId: defaults?.projectId,
        headingId: defaults?.projectId ? defaults?.headingId : undefined,
        areaId: resolvedAreaId,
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

      // Inherit areaId from parent project if projectId is set
      const parentProject = input.projectId
        ? projectsRef.current.find((p) => p.id === input.projectId)
        : undefined;
      const resolvedAreaId = parentProject?.areaId ?? input.areaId;

      const draft: TaskItem = {
        id: generateUuid(),
        title: input.title.trim(),
        notes: input.notes?.trim() || undefined,
        checklist: input.checklist?.length ? input.checklist : undefined,
        completed: false,
        createdAt: Date.now(),
        projectId: input.projectId,
        headingId: input.projectId ? input.headingId : undefined,
        areaId: resolvedAreaId,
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

      const nextProjectId =
        'projectId' in patch ? patch.projectId : existing.projectId;
      const projectChanged =
        'projectId' in patch && patch.projectId !== existing.projectId;
      const nextHeadingId = projectChanged
        ? patch.headingId
        : 'headingId' in patch
          ? patch.headingId
          : existing.headingId;
      const parentProject = nextProjectId
        ? projectsRef.current.find((p) => p.id === nextProjectId)
        : undefined;
      const nextAreaId = parentProject
        ? parentProject.areaId
        : 'areaId' in patch
          ? patch.areaId
          : existing.areaId;

      const updatedDraft: TaskItem = {
        ...existing,
        ...patch,
        projectId: nextProjectId,
        headingId: nextProjectId ? nextHeadingId : undefined,
        areaId: nextAreaId,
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
            headingId: existing.projectId ? options.headingId : undefined,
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

  // Areas CRUD
  const addArea = useCallback(
    async (
      input: string | { name: string; icon?: string; color?: string }
    ): Promise<AreaItem> => {
      const data = typeof input === 'string' ? { name: input } : input;
      const area: AreaItem = {
        id: generateUuid(),
        name: data.name.trim(),
        icon: data.icon,
        color: data.color,
        createdAt: Date.now(),
      };
      await persistAreas([...areasRef.current, area]);
      triggerHaptic('light');
      return area;
    },
    [persistAreas, triggerHaptic]
  );

  const updateArea = useCallback(
    async (
      id: string,
      patch: string | { name?: string; icon?: string; color?: string }
    ) => {
      const data = typeof patch === 'string' ? { name: patch } : patch;
      const next = areasRef.current.map((a) =>
        a.id === id
          ? {
              ...a,
              ...data,
              name: data.name !== undefined ? data.name.trim() : a.name,
            }
          : a
      );
      await persistAreas(next);
    },
    [persistAreas]
  );

  const deleteArea = useCallback(
    async (id: string) => {
      // Detach projects and tasks from deleted area rather than destroying them
      const nextAreas = areasRef.current.filter((a) => a.id !== id);
      const nextProjects = projectsRef.current.map((p) =>
        p.areaId === id ? { ...p, areaId: undefined } : p
      );
      const nextTasks = tasksRef.current.map((t) =>
        t.areaId === id ? { ...t, areaId: undefined } : t
      );
      await Promise.all([
        persistAreas(nextAreas),
        persistProjects(nextProjects),
        persistTasks(nextTasks),
      ]);
      triggerHaptic('light');
    },
    [persistAreas, persistProjects, persistTasks, triggerHaptic]
  );

  // Projects CRUD
  const addProject = useCallback(
    async (input: {
      name: string;
      notes?: string;
      areaId?: string;
    }): Promise<ProjectItem> => {
      const project: ProjectItem = {
        id: generateUuid(),
        name: input.name.trim(),
        notes: input.notes?.trim() || undefined,
        areaId: input.areaId,
        createdAt: Date.now(),
      };
      await persistProjects([...projectsRef.current, project]);
      triggerHaptic('light');
      return project;
    },
    [persistProjects, triggerHaptic]
  );

  const updateProject = useCallback(
    async (
      id: string,
      patch: {
        name?: string;
        notes?: string;
        areaId?: string | undefined;
        completed?: boolean;
      }
    ) => {
      const nextProjects = projectsRef.current.map((p) =>
        p.id === id
          ? {
              ...p,
              ...patch,
              name: patch.name !== undefined ? patch.name.trim() : p.name,
            }
          : p
      );
      await persistProjects(nextProjects);

      // Sync areaId onto tasks belonging to this project
      if ('areaId' in patch) {
        const nextTasks = tasksRef.current.map((t) =>
          t.projectId === id ? { ...t, areaId: patch.areaId } : t
        );
        await persistTasks(nextTasks);
      }
    },
    [persistProjects, persistTasks]
  );

  const deleteProject = useCallback(
    async (id: string) => {
      const nextProjects = projectsRef.current.filter((p) => p.id !== id);
      const nextTasks = tasksRef.current.map((t) =>
        t.projectId === id ? { ...t, projectId: undefined, headingId: undefined } : t
      );
      await Promise.all([persistProjects(nextProjects), persistTasks(nextTasks)]);
      triggerHaptic('light');
    },
    [persistProjects, persistTasks, triggerHaptic]
  );

  const addProjectHeading = useCallback(
    async (projectId: string, title: string): Promise<ProjectHeading | undefined> => {
      const trimmed = title.trim();
      if (!trimmed) return undefined;
      const heading: ProjectHeading = {
        id: generateUuid(),
        title: trimmed,
      };
      const nextProjects = projectsRef.current.map((pr) =>
        pr.id === projectId
          ? { ...pr, headings: [...(pr.headings ?? []), heading] }
          : pr
      );
      await persistProjects(nextProjects);
      triggerHaptic('light');
      return heading;
    },
    [persistProjects, triggerHaptic]
  );

  const renameProjectHeading = useCallback(
    async (projectId: string, headingId: string, title: string) => {
      const trimmed = title.trim();
      if (!trimmed) return;
      const nextProjects = projectsRef.current.map((pr) =>
        pr.id === projectId
          ? {
              ...pr,
              headings: (pr.headings ?? []).map((h) =>
                h.id === headingId ? { ...h, title: trimmed } : h
              ),
            }
          : pr
      );
      await persistProjects(nextProjects);
    },
    [persistProjects]
  );

  const moveProjectHeading = useCallback(
    async (projectId: string, headingId: string, direction: -1 | 1) => {
      const project = projectsRef.current.find((pr) => pr.id === projectId);
      if (!project?.headings) return;
      const idx = project.headings.findIndex((h) => h.id === headingId);
      const target = idx + direction;
      if (idx === -1 || target < 0 || target >= project.headings.length) return;
      const reordered = [...project.headings];
      const [moved] = reordered.splice(idx, 1);
      reordered.splice(target, 0, moved);
      const nextProjects = projectsRef.current.map((pr) =>
        pr.id === projectId ? { ...pr, headings: reordered } : pr
      );
      await persistProjects(nextProjects);
      triggerHaptic('light');
    },
    [persistProjects, triggerHaptic]
  );

  const reorderProjectHeading = useCallback(
    async (projectId: string, fromIndex: number, toIndex: number) => {
      const project = projectsRef.current.find((pr) => pr.id === projectId);
      if (!project?.headings) return;
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= project.headings.length ||
        toIndex >= project.headings.length
      ) {
        return;
      }
      const reordered = [...project.headings];
      const [moved] = reordered.splice(fromIndex, 1);
      reordered.splice(toIndex, 0, moved);
      const nextProjects = projectsRef.current.map((pr) =>
        pr.id === projectId ? { ...pr, headings: reordered } : pr
      );
      await persistProjects(nextProjects);
      triggerHaptic('light');
    },
    [persistProjects, triggerHaptic]
  );

  const deleteProjectHeading = useCallback(
    async (projectId: string, headingId: string) => {
      const nextProjects = projectsRef.current.map((pr) =>
        pr.id === projectId
          ? {
              ...pr,
              headings: (pr.headings ?? []).filter((h) => h.id !== headingId),
            }
          : pr
      );
      const nextTasks = tasksRef.current.map((t) =>
        t.projectId === projectId && t.headingId === headingId
          ? { ...t, headingId: undefined }
          : t
      );
      await Promise.all([persistProjects(nextProjects), persistTasks(nextTasks)]);
      triggerHaptic('light');
    },
    [persistProjects, persistTasks, triggerHaptic]
  );

  const updateSettings = useCallback(
    async (patch: Partial<AppSettings>) => {
      const prevAllDay = settingsRef.current.defaultAllDayMinutes;
      const next = { ...settingsRef.current, ...patch };
      settingsRef.current = next;
      setSettings(next);
      try {
        await AsyncStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }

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
    [persistTasks, resolveFireAt, resolveListName]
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
    if (!loaded) return;
    const last = Notifications.getLastNotificationResponse();
    if (last) {
      handleNotificationResponse(last);
    }
  }, [loaded, handleNotificationResponse]);

  // Sync any tasks checked off directly from a Live Activity button + keep active snoozes synced
  useEffect(() => {
    if (!loaded) return;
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
      areas,
      projects,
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
      addArea,
      updateArea,
      deleteArea,
      addProject,
      updateProject,
      deleteProject,
      addProjectHeading,
      renameProjectHeading,
      moveProjectHeading,
      reorderProjectHeading,
      deleteProjectHeading,
      updateSettings,
      refreshPermissions,
      enableAlarmKit,
      enableNotifications,
    }),
    [
      tasks,
      areas,
      projects,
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
      addArea,
      updateArea,
      deleteArea,
      addProject,
      updateProject,
      deleteProject,
      addProjectHeading,
      renameProjectHeading,
      moveProjectHeading,
      reorderProjectHeading,
      deleteProjectHeading,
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
