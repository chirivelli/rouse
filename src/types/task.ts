import {
  DEFAULT_ALL_DAY_MINUTES,
  DEFAULT_SMART_LISTS,
  INITIAL_TASK_SNOOZE_MINUTES,
  REPEAT_FREQUENCIES,
  REPEAT_RULES,
  SNOOZE_PRESETS,
  type AlarmDeliveryBackend,
  type AlertMode,
  type AppSettingsRow,
  type CustomRepeatConfig,
  type ListRow,
  type RepeatDayOfWeekType,
  type RepeatFrequency,
  type RepeatOrdinal,
  type RepeatRule,
  type SmartListConfig,
  type SmartListId,
  type TaskRow,
} from '../db/schema';

export {
  DEFAULT_ALL_DAY_MINUTES,
  DEFAULT_SMART_LISTS,
  INITIAL_TASK_SNOOZE_MINUTES,
  REPEAT_FREQUENCIES,
  REPEAT_RULES,
  SNOOZE_PRESETS,
  type AlarmDeliveryBackend,
  type AlertMode,
  type CustomRepeatConfig,
  type RepeatDayOfWeekType,
  type RepeatFrequency,
  type RepeatOrdinal,
  type RepeatRule,
  type SmartListConfig,
  type SmartListId,
};

/**
 * Converts Drizzle's nullable SQL columns (`T | null`) into idiomatic
 * optional domain properties (`?: T`), while preserving non-null columns.
 */
type DrizzleToDomain<
  TRow,
  TOmit extends keyof TRow = never,
  TOptionalBool extends keyof TRow = never,
> = {
  [K in Exclude<keyof TRow, TOmit> as null extends TRow[K]
    ? never
    : K extends TOptionalBool
      ? never
      : K]: TRow[K];
} & {
  [K in Exclude<keyof TRow, TOmit> as null extends TRow[K]
    ? K
    : K extends TOptionalBool
      ? K
      : never]?: Exclude<TRow[K], null>;
};

export type ListItem = DrizzleToDomain<ListRow, 'sortOrder'>;

export type TaskItem = DrizzleToDomain<
  TaskRow,
  'sortOrder',
  'scheduledBackend'
>;

export type AppSettings = DrizzleToDomain<AppSettingsRow, 'id'>;

export const DEFAULT_SETTINGS: AppSettings = {
  defaultAlertMode: 'alarm',
  defaultAllDayMinutes: DEFAULT_ALL_DAY_MINUTES,
  smartTimeDetectionEnabled: true,
  hapticsEnabled: true,
  smartLists: DEFAULT_SMART_LISTS,
  updatedAt: 0,
};
