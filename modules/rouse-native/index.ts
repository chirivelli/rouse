import { requireNativeView } from 'expo';
import { requireOptionalNativeModule } from 'expo-modules-core';
import type { ComponentType } from 'react';
import { Platform, type StyleProp, type ViewStyle } from 'react-native';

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
    snoozeMinutes: number,
    repeatWeekdays?: number[] | null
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
      snoozeMinutes,
      repeatWeekdays ?? null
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

export interface RouseHomeTopCardProp {
  key: string;
  kind: 'smart' | 'list';
  label: string;
  count: number;
  symbolName: string;
  gradientStart: string;
  gradientEnd: string;
}

export interface RouseHomeEditTopProp {
  key: string;
  kind: 'smart' | 'list';
  label: string;
  symbolName: string;
  badgeColor: string;
  enabled: boolean;
}

export interface RouseHomeListRowProp {
  id: string;
  name: string;
  symbolName: string;
  color: string;
  count: number;
}

export interface RouseHomeListNativeProps {
  style?: StyleProp<ViewStyle>;
  topCards: RouseHomeTopCardProp[];
  editTopItems: RouseHomeEditTopProp[];
  lists: RouseHomeListRowProp[];
  totalListCount: number;
  editing: boolean;
  colorScheme: 'light' | 'dark';
  inkHex: string;
  inkSecondaryHex: string;
  blueHex: string;
  blueSoftHex: string;
  dangerHex: string;
  checkboxHex: string;
  onPressTopCard?: (e: { nativeEvent: { key: string } }) => void;
  onHideTopCard?: (e: { nativeEvent: { key: string } }) => void;
  onUnpinTopCard?: (e: { nativeEvent: { key: string; toIndex?: number } }) => void;
  onShowInfoTopCard?: (e: { nativeEvent: { key: string } }) => void;
  onShareTopCard?: (e: { nativeEvent: { key: string } }) => void;
  onDeleteTopCard?: (e: { nativeEvent: { key: string } }) => void;
  onToggleEditTopItem?: (e: { nativeEvent: { key: string } }) => void;
  onReorderTop?: (e: {
    nativeEvent: {
      fromIndex: number;
      toIndex: number;
      editing: boolean;
      orderedKeys?: string[];
    };
  }) => void;
  onOpenList?: (e: { nativeEvent: { id: string } }) => void;
  onNewList?: (e: { nativeEvent: Record<string, never> }) => void;
  onPinList?: (e: { nativeEvent: { id: string; toIndex?: number } }) => void;
  onShowInfoList?: (e: { nativeEvent: { id: string } }) => void;
  onShareList?: (e: { nativeEvent: { id: string } }) => void;
  onDeleteList?: (e: { nativeEvent: { id: string } }) => void;
  onReorderLists?: (e: {
    nativeEvent: { fromIndex: number; toIndex: number };
  }) => void;
}

let cachedHomeListView: ComponentType<RouseHomeListNativeProps> | null | undefined;

export function isRouseHomeListAvailable(): boolean {
  return Platform.OS === 'ios' && Boolean(requireOptionalNativeModule('RouseHomeList'));
}

export function getRouseHomeListNativeView(): ComponentType<RouseHomeListNativeProps> | null {
  if (cachedHomeListView !== undefined) {
    return cachedHomeListView ?? null;
  }
  if (!isRouseHomeListAvailable()) {
    cachedHomeListView = null;
    return null;
  }
  try {
    cachedHomeListView = requireNativeView<RouseHomeListNativeProps>('RouseHomeList');
  } catch {
    cachedHomeListView = null;
  }
  return cachedHomeListView ?? null;
}

export default RouseAlarmKit;
