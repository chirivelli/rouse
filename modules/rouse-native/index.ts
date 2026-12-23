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
};

export default RouseAlarmKit;
