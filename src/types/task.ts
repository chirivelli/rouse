export type AlertMode = 'alarm' | 'notification' | 'none';

export type AlarmDeliveryBackend = 'alarmkit' | 'notification' | 'none';

export interface TaskItem {
  id: string;
  title: string;
  notes?: string;
  completed: boolean;
  completedAt?: number;
  createdAt: number;
  /** Unix timestamp in ms when the task is due / alert should fire */
  dueAt?: number;
  /** Whether the user wants a full AlarmKit alarm, a gentle notification, or no alert */
  alertMode: AlertMode;
  /** Custom snooze duration in minutes for this task (e.g. 9, 10, 5, 15, etc.) */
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
  defaultSnoozeMinutes: number;
  defaultAlertMode: AlertMode;
  smartTimeDetectionEnabled: boolean;
  hapticsEnabled: boolean;
}

export const SNOOZE_PRESETS = [5, 9, 10, 15, 20] as const;

export const DEFAULT_SETTINGS: AppSettings = {
  defaultSnoozeMinutes: 9,
  defaultAlertMode: 'alarm',
  smartTimeDetectionEnabled: true,
  hapticsEnabled: true,
};
