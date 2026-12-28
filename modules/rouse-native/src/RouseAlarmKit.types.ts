export type AlarmKitAuthStatus =
  | 'authorized'
  | 'denied'
  | 'notDetermined'
  | 'unsupported';

export type NativeAlarmState = 'scheduled' | 'countdown' | 'paused' | 'alerting';

export interface ScheduledNativeAlarm {
  id: string;
  state: NativeAlarmState;
  snoozeMinutes?: number;
  fireTimestampMs?: number;
}

export interface RouseAlarmKitNativeModule {
  isSupported(): boolean;
  getAuthorizationStatus(): Promise<AlarmKitAuthStatus>;
  requestAuthorization(): Promise<AlarmKitAuthStatus>;
  scheduleAlarm(
    alarmId: string,
    taskId: string,
    title: string,
    notes: string,
    listName: string,
    timestampMs: number,
    snoozeMinutes: number,
    repeatWeekdays?: number[] | null
  ): Promise<ScheduledNativeAlarm>;
  cancelAlarm(alarmId: string): Promise<boolean>;
  stopAlarm(alarmId: string): Promise<boolean>;
  snoozeAlarm(alarmId: string): Promise<boolean>;
  getScheduledAlarms(): Promise<ScheduledNativeAlarm[]>;
  startSnoozeLiveActivity(
    taskId: string,
    title: string,
    notes: string,
    listName: string,
    snoozedUntilMs: number,
    snoozeMinutes: number
  ): Promise<string | null>;
  endSnoozeLiveActivity(taskId: string): Promise<boolean>;
  consumePendingCompletedTaskIds(): Promise<string[]>;
}
