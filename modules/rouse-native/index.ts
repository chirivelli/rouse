import { requireOptionalNativeModule } from 'expo-modules-core';

import type {
  AlarmKitAuthStatus,
  RouseAlarmKitNativeModule,
  ScheduledNativeAlarm,
} from './src/RouseAlarmKit.types';

export type {
  AlarmKitAuthStatus,
  NativeAlarmState,
  ScheduledNativeAlarm,
} from './src/RouseAlarmKit.types';

const nativeModule =
  requireOptionalNativeModule<RouseAlarmKitNativeModule>('RouseAlarmKit');

export const RouseAlarmKit = {
  isAvailable(): boolean {
    if (!nativeModule) {
      return false;
    }
    try {
      return nativeModule.isSupported();
    } catch {
      return false;
    }
  },

  async getAuthorizationStatus(): Promise<AlarmKitAuthStatus> {
    if (!nativeModule) {
      return 'unsupported';
    }
    try {
      return await nativeModule.getAuthorizationStatus();
    } catch {
      return 'unsupported';
    }
  },

  async requestAuthorization(): Promise<AlarmKitAuthStatus> {
    if (!nativeModule) {
      return 'unsupported';
    }
    try {
      return await nativeModule.requestAuthorization();
    } catch {
      return 'unsupported';
    }
  },

  async scheduleAlarm(
    alarmId: string,
    taskId: string,
    title: string,
    notes: string,
    listName: string,
    timestampMs: number,
    snoozeMinutes: number
  ): Promise<ScheduledNativeAlarm | null> {
    if (!nativeModule) {
      return null;
    }
    return nativeModule.scheduleAlarm(
      alarmId,
      taskId,
      title,
      notes,
      listName,
      timestampMs,
      snoozeMinutes
    );
  },

  async cancelAlarm(alarmId: string): Promise<boolean> {
    if (!nativeModule) {
      return false;
    }
    try {
      return await nativeModule.cancelAlarm(alarmId);
    } catch {
      return false;
    }
  },

  async stopAlarm(alarmId: string): Promise<boolean> {
    if (!nativeModule) {
      return false;
    }
    try {
      return await nativeModule.stopAlarm(alarmId);
    } catch {
      return false;
    }
  },

  async snoozeAlarm(alarmId: string): Promise<boolean> {
    if (!nativeModule) {
      return false;
    }
    try {
      return await nativeModule.snoozeAlarm(alarmId);
    } catch {
      return false;
    }
  },

  async getScheduledAlarms(): Promise<ScheduledNativeAlarm[]> {
    if (!nativeModule) {
      return [];
    }
    try {
      return await nativeModule.getScheduledAlarms();
    } catch {
      return [];
    }
  },

  async startSnoozeLiveActivity(
    taskId: string,
    title: string,
    notes: string,
    listName: string,
    snoozedUntilMs: number,
    snoozeMinutes: number
  ): Promise<string | null> {
    if (!nativeModule) {
      return null;
    }
    try {
      return await nativeModule.startSnoozeLiveActivity(
        taskId,
        title,
        notes,
        listName,
        snoozedUntilMs,
        snoozeMinutes
      );
    } catch {
      return null;
    }
  },

  async endSnoozeLiveActivity(taskId: string): Promise<boolean> {
    if (!nativeModule) {
      return false;
    }
    try {
      return await nativeModule.endSnoozeLiveActivity(taskId);
    } catch {
      return false;
    }
  },

  async consumePendingCompletedTaskIds(): Promise<string[]> {
    if (!nativeModule) {
      return [];
    }
    try {
      return await nativeModule.consumePendingCompletedTaskIds();
    } catch {
      return [];
    }
  },
};

export default RouseAlarmKit;
