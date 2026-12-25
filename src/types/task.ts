export type AlertMode = 'alarm' | 'notification' | 'none';

export type AlarmDeliveryBackend = 'alarmkit' | 'notification' | 'none';

export type SmartListId =
  | 'inbox'
  | 'today'
  | 'upcoming'
  | 'completed'
  | 'tomorrow'
  | 'all'
  | 'alarms'
  | 'deleted';

export interface SmartListConfig {
  id: SmartListId;
  enabled: boolean;
}

export const DEFAULT_SMART_LISTS: SmartListConfig[] = [
  { id: 'inbox', enabled: true },
  { id: 'today', enabled: true },
  { id: 'upcoming', enabled: true },
  { id: 'completed', enabled: true },
  { id: 'tomorrow', enabled: false },
  { id: 'all', enabled: false },
  { id: 'alarms', enabled: false },
  { id: 'deleted', enabled: false },
];

export interface AreaItem {
  id: string;
  name: string;
  /** Ionicons icon name for the circular area badge */
  icon?: string;
  /** Accent hex color for the circular area badge */
  color?: string;
  createdAt: number;
}

export interface ProjectHeading {
  id: string;
  title: string;
}

export interface ProjectItem {
  id: string;
  name: string;
  notes?: string;
  areaId?: string;
  headings?: ProjectHeading[];
  createdAt: number;
  completed?: boolean;
}

export interface ChecklistItem {
  id: string;
  title: string;
  completed: boolean;
}

export interface TaskItem {
  id: string;
  title: string;
  notes?: string;
  checklist?: ChecklistItem[];
  completed: boolean;
  completedAt?: number;
  /** Unix timestamp in ms when moved to Deleted (soft-deleted) */
  deletedAt?: number;
  createdAt: number;
  /** Optional parent Project */
  projectId?: string;
  /** Optional heading section inside the parent Project */
  headingId?: string;
  /** Optional parent Area (used when task belongs directly to an Area without a Project) */
  areaId?: string;
  /** Unix timestamp in ms when the task is due / alert should fire */
  dueAt?: number;
  /** False for date-only (all-day) tasks with no specific clock time. Defaults to true when dueAt is set. */
  hasTime?: boolean;
  /** Whether the user wants a full AlarmKit alarm, a gentle notification, or no alert */
  alertMode: AlertMode;
  /** Per-task snooze duration in minutes (e.g. 9, 10, 5, 15, etc.) */
  snoozeMinutes: number;
  /** Native AlarmKit UUID if scheduled via AlarmKit */
  nativeAlarmId?: string;
  /** expo-notifications identifier if scheduled via Local Notifications */
  notificationId?: string;
  /** Which backend is currently backing this scheduled alert */
  scheduledBackend?: AlarmDeliveryBackend;
  /** Timestamp (ms) until which this task is currently snoozed, if snoozed */
  snoozedUntil?: number;
  /** Original smart-detected phrase for reference */
  detectedPhrase?: string;
}

export interface AppSettings {
  defaultAlertMode: AlertMode;
  /** Minutes since midnight when date-only (all-day) notifications fire (default 540 = 9:00 AM) */
  defaultAllDayMinutes: number;
  smartTimeDetectionEnabled: boolean;
  hapticsEnabled: boolean;
  smartLists: SmartListConfig[];
}

export const SNOOZE_PRESETS = [5, 9, 10, 15, 20] as const;

export const INITIAL_TASK_SNOOZE_MINUTES = 9;

export const DEFAULT_ALL_DAY_MINUTES = 9 * 60;

export const DEFAULT_SETTINGS: AppSettings = {
  defaultAlertMode: 'alarm',
  defaultAllDayMinutes: DEFAULT_ALL_DAY_MINUTES,
  smartTimeDetectionEnabled: true,
  hapticsEnabled: true,
  smartLists: DEFAULT_SMART_LISTS,
};
