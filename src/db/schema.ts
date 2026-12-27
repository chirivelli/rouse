import { relations } from 'drizzle-orm';
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const ALERT_MODES = ['alarm', 'notification', 'none'] as const;
export type AlertMode = (typeof ALERT_MODES)[number];

export const REPEAT_RULES = [
  'hourly',
  'daily',
  'weekdays',
  'weekends',
  'weekly',
  'biweekly',
  'monthly',
  'quarterly',
  'semiannually',
  'yearly',
  'custom',
] as const;
export type RepeatRule = (typeof REPEAT_RULES)[number];

export const REPEAT_FREQUENCIES = [
  'hourly',
  'daily',
  'weekly',
  'monthly',
  'yearly',
] as const;
export type RepeatFrequency = (typeof REPEAT_FREQUENCIES)[number];

export type RepeatOrdinal = 1 | 2 | 3 | 4 | 5 | -1;

export type RepeatDayOfWeekType =
  | 'sunday'
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'day'
  | 'weekday'
  | 'weekendDay';

export interface CustomRepeatConfig {
  frequency: RepeatFrequency;
  interval: number;
  /** Optional weekdays (0 = Sun .. 6 = Sat) when frequency === 'weekly' */
  daysOfWeek?: number[];
  /** Monthly mode: specific day numbers ('each') or ordinal rule ('onThe') */
  monthlyMode?: 'each' | 'onThe';
  /** Monthly 'each': day numbers 1..31 */
  daysOfMonth?: number[];
  /** Yearly: month numbers 1..12 (Jan..Dec) */
  monthsOfYear?: number[];
  /** Ordinal position for Monthly 'onThe' or Yearly 'Days of Week' */
  ordinal?: RepeatOrdinal;
  /** Day type for Monthly 'onThe' or Yearly 'Days of Week' */
  dayType?: RepeatDayOfWeekType;
}

export const ALARM_DELIVERY_BACKENDS = [
  'alarmkit',
  'notification',
  'none',
] as const;
export type AlarmDeliveryBackend = (typeof ALARM_DELIVERY_BACKENDS)[number];

export const SMART_LIST_IDS = [
  'inbox',
  'today',
  'upcoming',
  'completed',
  'tomorrow',
  'all',
  'alarms',
  'deleted',
] as const;
export type SmartListId = (typeof SMART_LIST_IDS)[number];

export interface SmartListConfig {
  id: SmartListId;
  enabled: boolean;
}

export const SNOOZE_PRESETS = [5, 9, 10, 15, 20] as const;
export const INITIAL_TASK_SNOOZE_MINUTES = 9;
export const DEFAULT_ALL_DAY_MINUTES = 9 * 60;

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

/** User-created flat lists */
export const listsTable = sqliteTable('lists', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  notes: text('notes'),
  /** SF Symbol name for the circular list badge */
  icon: text('icon'),
  /** Accent hex color for the circular list badge */
  color: text('color'),
  /** Whether this list is pinned to the top grid on the Home screen */
  pinned: integer('pinned', { mode: 'boolean' }).notNull().default(false),
  /** Explicit display order for SQL queries */
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: integer('created_at').notNull(),
});

/** Tasks & reminders */
export const tasksTable = sqliteTable(
  'tasks',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    notes: text('notes'),
    completed: integer('completed', { mode: 'boolean' }).notNull().default(false),
    completedAt: integer('completed_at'),
    /** Unix timestamp in ms when moved to Deleted (soft-deleted) */
    deletedAt: integer('deleted_at'),
    createdAt: integer('created_at').notNull(),
    /** Explicit manual order within views for SQL queries */
    sortOrder: integer('sort_order').notNull().default(0),
    /** Optional parent List (null when task lives in Inbox) */
    listId: text('list_id').references(() => listsTable.id, {
      onDelete: 'set null',
    }),
    /** Unix timestamp in ms when the task is due / alert should fire */
    dueAt: integer('due_at'),
    /** False for date-only (all-day) tasks with no specific clock time */
    hasTime: integer('has_time', { mode: 'boolean' }),
    /** Optional recurrence rule */
    repeat: text('repeat', { enum: REPEAT_RULES }),
    /** Custom recurrence details when repeat === 'custom' */
    repeatCustom: text('repeat_custom', {
      mode: 'json',
    }).$type<CustomRepeatConfig>(),
    /** Optional end-repeat date (Unix timestamp in ms) */
    repeatEndAt: integer('repeat_end_at'),
    /** Whether the user wants a full AlarmKit alarm, a gentle notification, or no alert */
    alertMode: text('alert_mode', { enum: ALERT_MODES })
      .notNull()
      .default('none'),
    /** Per-task snooze duration in minutes */
    snoozeMinutes: integer('snooze_minutes')
      .notNull()
      .default(INITIAL_TASK_SNOOZE_MINUTES),
    /** Native AlarmKit UUID if scheduled via AlarmKit */
    nativeAlarmId: text('native_alarm_id'),
    /** expo-notifications identifier if scheduled via Local Notifications */
    notificationId: text('notification_id'),
    /** Which backend is currently backing this scheduled alert */
    scheduledBackend: text('scheduled_backend', {
      enum: ALARM_DELIVERY_BACKENDS,
    })
      .notNull()
      .default('none'),
    /** Timestamp (ms) until which this task is currently snoozed, if snoozed */
    snoozedUntil: integer('snoozed_until'),
    /** Original smart-detected phrase for reference */
    detectedPhrase: text('detected_phrase'),
  },
  (table) => [
    index('idx_tasks_list_id').on(table.listId),
    index('idx_tasks_due_at').on(table.dueAt),
    index('idx_tasks_status').on(table.deletedAt, table.completed),
  ]
);

/** Singleton app settings row (id = 1) */
export const appSettingsTable = sqliteTable('app_settings', {
  id: integer('id').primaryKey().default(1),
  defaultAlertMode: text('default_alert_mode', { enum: ALERT_MODES })
    .notNull()
    .default('alarm'),
  /** Minutes since midnight when date-only (all-day) notifications fire */
  defaultAllDayMinutes: integer('default_all_day_minutes')
    .notNull()
    .default(DEFAULT_ALL_DAY_MINUTES),
  smartTimeDetectionEnabled: integer('smart_time_detection_enabled', {
    mode: 'boolean',
  })
    .notNull()
    .default(true),
  hapticsEnabled: integer('haptics_enabled', { mode: 'boolean' })
    .notNull()
    .default(true),
  smartLists: text('smart_lists', { mode: 'json' })
    .$type<SmartListConfig[]>()
    .notNull(),
  /** Unified order of top-grid items: `'smart:<id>'` and `'list:<id>'` */
  homeGridOrder: text('home_grid_order', { mode: 'json' }).$type<string[]>(),
});

export const listsRelations = relations(listsTable, ({ many }) => ({
  tasks: many(tasksTable),
}));

export const tasksRelations = relations(tasksTable, ({ one }) => ({
  list: one(listsTable, {
    fields: [tasksTable.listId],
    references: [listsTable.id],
  }),
}));

export const schema = {
  listsTable,
  tasksTable,
  appSettingsTable,
  listsRelations,
  tasksRelations,
};

export type ListRow = typeof listsTable.$inferSelect;
export type NewListRow = typeof listsTable.$inferInsert;

export type TaskRow = typeof tasksTable.$inferSelect;
export type NewTaskRow = typeof tasksTable.$inferInsert;

export type AppSettingsRow = typeof appSettingsTable.$inferSelect;
export type NewAppSettingsRow = typeof appSettingsTable.$inferInsert;
