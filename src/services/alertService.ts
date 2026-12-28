import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import RouseAlarmKit, {
  type AlarmKitAuthStatus,
} from '../../modules/rouse-native';
import type { AlarmDeliveryBackend, TaskItem } from '../types/task';
import { dueToAlertTimestamp, splitDueTimestamp } from '../utils/due';
import { resolveNativeWeeklyRepeatWeekdays } from '../utils/repeat';

export const TASK_ALERT_CATEGORY = 'ROUSE_TASK_ALERT';
export const ACTION_SNOOZE = 'ROUSE_SNOOZE';
export const ACTION_COMPLETE = 'ROUSE_COMPLETE';

export interface AlertPermissionState {
  alarmKitSupported: boolean;
  alarmKitStatus: AlarmKitAuthStatus;
  notificationStatus: 'granted' | 'denied' | 'undetermined';
}

export interface ScheduleResult {
  backend: AlarmDeliveryBackend;
  nativeAlarmId?: string;
  notificationId?: string;
}

export function generateUuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

let handlerConfigured = false;

export async function initializeAlertSystem(): Promise<void> {
  if (Platform.OS === 'web') return;
  if (!handlerConfigured) {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
    handlerConfigured = true;
  }

  try {
    await Notifications.setNotificationCategoryAsync(TASK_ALERT_CATEGORY, [
      {
        identifier: ACTION_SNOOZE,
        buttonTitle: 'Snooze',
        // iOS ActivityKit requires the app to be in the foreground to start a Live Activity.
        options: { opensAppToForeground: true },
      },
      {
        identifier: ACTION_COMPLETE,
        buttonTitle: 'Mark done',
        options: { opensAppToForeground: false },
      },
    ]);
  } catch {
    // Non-fatal on environments without notification categories
  }
}

export async function getAlertPermissions(): Promise<AlertPermissionState> {
  const alarmKitSupported = Platform.OS === 'ios' && RouseAlarmKit.isAvailable();
  const alarmKitStatus: AlarmKitAuthStatus = alarmKitSupported
    ? await RouseAlarmKit.getAuthorizationStatus()
    : 'unsupported';

  let notificationStatus: 'granted' | 'denied' | 'undetermined' = 'undetermined';
  if (Platform.OS !== 'web') {
    try {
      const perm = await Notifications.getPermissionsAsync();
      if (perm.status === 'granted') {
        notificationStatus = 'granted';
      } else if (perm.status === 'denied') {
        notificationStatus = 'denied';
      }
    } catch {
      notificationStatus = 'undetermined';
    }
  }

  return {
    alarmKitSupported,
    alarmKitStatus,
    notificationStatus,
  };
}

export async function requestNotificationPermission(): Promise<boolean> {
  try {
    const { status } = await Notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: true,
        allowSound: true,
        allowCriticalAlerts: false,
      },
    });
    return status === 'granted';
  } catch {
    return false;
  }
}

export async function requestAlarmKitPermission(): Promise<AlarmKitAuthStatus> {
  if (Platform.OS !== 'ios' || !RouseAlarmKit.isAvailable()) {
    return 'unsupported';
  }
  return RouseAlarmKit.requestAuthorization();
}

export async function cancelTaskAlerts(task: Pick<TaskItem, 'nativeAlarmId' | 'notificationId'>): Promise<void> {
  if (task.nativeAlarmId) {
    await RouseAlarmKit.cancelAlarm(task.nativeAlarmId);
  }
  if (task.notificationId) {
    try {
      await Notifications.cancelScheduledNotificationAsync(task.notificationId);
    } catch {
      // Already fired or removed
    }
  }
}

export async function scheduleTaskAlert(
  task: TaskItem,
  fireTimestampMs?: number,
  listName: string = 'Inbox'
): Promise<ScheduleResult> {
  await cancelTaskAlerts(task);

  const targetTime =
    fireTimestampMs ??
    task.snoozedUntil ??
    dueToAlertTimestamp(task.dueDate, task.dueTime);
  if (task.completedAt || task.alertMode === 'none' || !targetTime) {
    return { backend: 'none' };
  }

  const repeatWeekdays = !task.snoozedUntil
    ? resolveNativeWeeklyRepeatWeekdays(
        task.repeat,
        task.repeatCustom,
        task.repeatEndAt,
        targetTime
      )
    : undefined;

  // Non-repeating alerts only schedule in the future; native repeating schedules
  // automatically fire on the next matching day/time even when currently overdue.
  if (!repeatWeekdays && targetTime <= Date.now() + 1000) {
    return { backend: 'none' };
  }

  const snoozeMinutes = Math.max(1, Math.min(60, task.snoozeMinutes || 9));

  // 1. Primary path for 'alarm': iOS 26+ native AlarmKit with customizable postAlert snooze
  if (task.alertMode === 'alarm' && Platform.OS === 'ios' && RouseAlarmKit.isAvailable()) {
    let authStatus = await RouseAlarmKit.getAuthorizationStatus();
    if (authStatus === 'notDetermined') {
      authStatus = await RouseAlarmKit.requestAuthorization();
    }

    if (authStatus === 'authorized') {
      try {
        const alarmId = generateUuid();
        const scheduled = await RouseAlarmKit.scheduleAlarm(
          alarmId,
          task.id,
          task.title,
          task.notes ?? '',
          listName,
          targetTime,
          snoozeMinutes,
          repeatWeekdays ?? null
        );
        if (scheduled) {
          return {
            backend: 'alarmkit',
            nativeAlarmId: scheduled.id,
          };
        }
      } catch {
        // Fall through to local notification fallback
      }
    }
  }

  // 2. Notification path (or fallback when AlarmKit is unavailable/denied)
  try {
    const perms = await Notifications.getPermissionsAsync();
    if (perms.status !== 'granted') {
      const granted = await requestNotificationPermission();
      if (!granted) {
        return { backend: 'none' };
      }
    }

    const fireDate = new Date(targetTime);
    let trigger: Notifications.NotificationTriggerInput;
    if (repeatWeekdays && repeatWeekdays.length === 7) {
      trigger = {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: fireDate.getHours(),
        minute: fireDate.getMinutes(),
      };
    } else if (repeatWeekdays && repeatWeekdays.length === 1) {
      trigger = {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday: repeatWeekdays[0] + 1,
        hour: fireDate.getHours(),
        minute: fireDate.getMinutes(),
      };
    } else if (targetTime > Date.now() + 1000) {
      trigger = {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: fireDate,
      };
    } else {
      return { backend: 'none' };
    }

    const notificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title: task.title,
        body:
          task.alertMode === 'alarm'
            ? `Alarm · Snooze ${snoozeMinutes}m available`
            : `Reminder · Snooze ${snoozeMinutes}m`,
        sound: 'default',
        categoryIdentifier: TASK_ALERT_CATEGORY,
        interruptionLevel:
          task.alertMode === 'alarm' ? 'timeSensitive' : 'active',
        data: {
          taskId: task.id,
          snoozeMinutes,
          alertMode: task.alertMode,
        },
      },
      trigger,
    });

    return {
      backend: 'notification',
      notificationId,
    };
  } catch {
    return { backend: 'none' };
  }
}

export async function scheduleTestAlarm(snoozeMinutes: number): Promise<{
  backend: AlarmDeliveryBackend;
  fireAt: number;
}> {
  const now = Date.now();
  const fireAt = now + 10_000;
  const { dueDate, dueTime } = splitDueTimestamp(fireAt, true);
  const testTask: TaskItem = {
    id: `test-${now}`,
    title: `Rouse test alarm (${snoozeMinutes}m snooze)`,
    createdAt: now,
    updatedAt: now,
    dueDate,
    dueTime,
    alertMode: 'alarm',
    snoozeMinutes,
  };
  const result = await scheduleTaskAlert(testTask, fireAt);
  return { backend: result.backend, fireAt };
}
