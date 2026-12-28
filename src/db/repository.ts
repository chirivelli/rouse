import AsyncStorage from '@react-native-async-storage/async-storage';

import type { AppSettings, ListItem, TaskItem } from '../types/task';
import { reconcileSnapshot } from './mappers';

const TASKS_STORAGE_KEY = '@rouse/tasks/v2';
const LISTS_STORAGE_KEY = '@rouse/lists/v2';
const SETTINGS_STORAGE_KEY = '@rouse/settings/v1';
const LEGACY_STORAGE_KEYS = [
  '@rouse/tasks/v1',
  '@rouse/lists/v1',
  '@rouse/areas/v1',
  '@rouse/projects/v1',
];

export interface PersistedSnapshot {
  tasks: TaskItem[];
  lists: ListItem[];
  settings: AppSettings;
}

/**
 * Storage boundary between TaskProvider and the backing store.
 * Currently implemented with AsyncStorage; can be swapped for a Drizzle
 * `expo-sqlite` / hosted database adapter without changing store or UI code.
 */
export interface RouseRepository {
  loadAll(): Promise<PersistedSnapshot>;
  saveTasks(tasks: TaskItem[]): Promise<void>;
  saveLists(lists: ListItem[]): Promise<void>;
  saveSettings(settings: AppSettings): Promise<void>;
}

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
      } catch (err) {
        console.error(`[RouseRepository] Failed to persist ${key}:`, err);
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

function safeJsonParse(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function createAsyncStorageRepository(): RouseRepository {
  const writeTasks = createStorageWriter<TaskItem[]>(TASKS_STORAGE_KEY);
  const writeLists = createStorageWriter<ListItem[]>(LISTS_STORAGE_KEY);
  const writeSettings = createStorageWriter<AppSettings>(SETTINGS_STORAGE_KEY);

  return {
    async loadAll(): Promise<PersistedSnapshot> {
      const [rawTasks, rawLists, rawSettings] = await Promise.all([
        AsyncStorage.getItem(TASKS_STORAGE_KEY),
        AsyncStorage.getItem(LISTS_STORAGE_KEY),
        AsyncStorage.getItem(SETTINGS_STORAGE_KEY),
        AsyncStorage.multiRemove(LEGACY_STORAGE_KEYS).catch(() => undefined),
      ]);

      const { tasks, lists, settings, tasksDirty, listsDirty, settingsDirty } =
        reconcileSnapshot(
          safeJsonParse(rawTasks),
          safeJsonParse(rawLists),
          safeJsonParse(rawSettings)
        );

      if (tasksDirty) void writeTasks(tasks);
      if (listsDirty) void writeLists(lists);
      if (settingsDirty) void writeSettings(settings);

      return { tasks, lists, settings };
    },

    saveTasks(tasks: TaskItem[]): Promise<void> {
      return writeTasks(tasks);
    },

    saveLists(lists: ListItem[]): Promise<void> {
      return writeLists(lists);
    },

    saveSettings(settings: AppSettings): Promise<void> {
      return writeSettings(settings);
    },
  };
}

export const rouseRepository: RouseRepository = createAsyncStorageRepository();
