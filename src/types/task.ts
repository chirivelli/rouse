export type AlertMode = 'alarm' | 'notification' | 'none';

export type AlarmDeliveryBackend = 'alarmkit' | 'notification' | 'none';

export interface AreaItem {
  id: string;
  name: string;
  createdAt: number;
}

export interface ProjectItem {
  id: string;
  name: string;
  notes?: string;
  areaId?: string;
  createdAt: number;
  completed?: boolean;
}

export interface TaskItem {
  id: string;
  title: string;
  notes?: string;
  completed: boolean;
  completedAt?: number;
  createdAt: number;
  /** Optional parent Project */
  projectId?: string;
  /** Optional parent Area (used when task belongs directly to an Area without a Project) */
  areaId?: string;
  /** Unix timestamp in ms when the task is due / alert should fire */
  dueAt?: number;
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
  smartTimeDetectionEnabled: boolean;
  hapticsEnabled: boolean;
}

export const SNOOZE_PRESETS = [5, 9, 10, 15, 20] as const;

export const INITIAL_TASK_SNOOZE_MINUTES = 9;

export const DEFAULT_SETTINGS: AppSettings = {
  defaultAlertMode: 'alarm',
  smartTimeDetectionEnabled: true,
  hapticsEnabled: true,
};
