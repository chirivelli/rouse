export type AlertMode = 'alarm' | 'notification' | 'none';

export type RepeatRule =
  | 'daily'
  | 'weekdays'
  | 'weekends'
  | 'weekly'
  | 'monthly'
  | 'yearly';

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

export interface ListItem {
  id: string;
  name: string;
  notes?: string;
  /** SF Symbol name for the circular list badge */
  icon?: string;
  /** Accent hex color for the circular list badge */
  color?: string;
  /** Whether this list is pinned to the top grid on the Home screen */
  pinned?: boolean;
  createdAt: number;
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
  /** Optional parent List (omitted when task lives in Inbox) */
  listId?: string;
  /** Unix timestamp in ms when the task is due / alert should fire */
  dueAt?: number;
  /** False for date-only (all-day) tasks with no specific clock time. Defaults to true when dueAt is set. */
  hasTime?: boolean;
  /** Optional recurrence rule (Daily, Weekdays, Weekends, Weekly, Monthly, Yearly) */
  repeat?: RepeatRule;
  /** Flagged state (Apple Reminders orange flag) */
  flagged?: boolean;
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
  /** Unified order of top-grid items: `'smart:<id>'` and `'list:<id>'` */
  homeGridOrder?: string[];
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
