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
    timestampMs: number,
    snoozeMinutes: number
  ): Promise<ScheduledNativeAlarm>;
  cancelAlarm(alarmId: string): Promise<boolean>;
  stopAlarm(alarmId: string): Promise<boolean>;
  snoozeAlarm(alarmId: string): Promise<boolean>;
  getScheduledAlarms(): Promise<ScheduledNativeAlarm[]>;
}
