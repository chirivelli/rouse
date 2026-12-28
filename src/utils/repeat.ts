import type {
  CustomRepeatConfig,
  RepeatDayOfWeekType,
  RepeatFrequency,
  RepeatOrdinal,
  RepeatRule,
} from '../types/task';

export const PRESET_REPEAT_RULES: Exclude<RepeatRule, 'custom'>[] = [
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
];

export const REPEAT_RULE_LABELS: Record<RepeatRule, string> = {
  hourly: 'Hourly',
  daily: 'Daily',
  weekdays: 'Weekdays',
  weekends: 'Weekends',
  weekly: 'Weekly',
  biweekly: 'Biweekly',
  monthly: 'Monthly',
  quarterly: 'Every 3 Months',
  semiannually: 'Every 6 Months',
  yearly: 'Yearly',
  custom: 'Custom',
};

export const FREQUENCY_LABELS: Record<RepeatFrequency, string> = {
  hourly: 'Hourly',
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
  yearly: 'Yearly',
};

const FREQUENCY_UNIT_SINGULAR: Record<RepeatFrequency, string> = {
  hourly: 'hour',
  daily: 'day',
  weekly: 'week',
  monthly: 'month',
  yearly: 'year',
};

const FREQUENCY_UNIT_PLURAL: Record<RepeatFrequency, string> = {
  hourly: 'hours',
  daily: 'days',
  weekly: 'weeks',
  monthly: 'months',
  yearly: 'years',
};

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const WEEKDAY_FULL = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export const MONTH_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export const ORDINAL_OPTIONS: { value: RepeatOrdinal; label: string; short: string }[] = [
  { value: 1, label: 'first', short: '1st' },
  { value: 2, label: 'second', short: '2nd' },
  { value: 3, label: 'third', short: '3rd' },
  { value: 4, label: 'fourth', short: '4th' },
  { value: 5, label: 'fifth', short: '5th' },
  { value: -1, label: 'last', short: 'last' },
];

export const DAY_TYPE_OPTIONS: { value: RepeatDayOfWeekType; label: string }[] = [
  { value: 'sunday', label: 'Sunday' },
  { value: 'monday', label: 'Monday' },
  { value: 'tuesday', label: 'Tuesday' },
  { value: 'wednesday', label: 'Wednesday' },
  { value: 'thursday', label: 'Thursday' },
  { value: 'friday', label: 'Friday' },
  { value: 'saturday', label: 'Saturday' },
  { value: 'day', label: 'day' },
  { value: 'weekday', label: 'weekday' },
  { value: 'weekendDay', label: 'weekend day' },
];

export const DEFAULT_CUSTOM_REPEAT: CustomRepeatConfig = {
  frequency: 'daily',
  interval: 1,
};

export function frequencyUnitLabel(
  frequency: RepeatFrequency,
  interval: number
): string {
  return interval === 1
    ? FREQUENCY_UNIT_SINGULAR[frequency]
    : FREQUENCY_UNIT_PLURAL[frequency];
}

function joinNatural(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

function ordinalNumber(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

function ordinalShortLabel(ord: RepeatOrdinal): string {
  return ORDINAL_OPTIONS.find((o) => o.value === ord)?.short ?? '1st';
}

function dayTypeLabel(dt: RepeatDayOfWeekType): string {
  return DAY_TYPE_OPTIONS.find((d) => d.value === dt)?.label ?? 'day';
}

function formatDayList(days: number[], full: boolean): string {
  const sorted = [...new Set(days)].filter((d) => d >= 0 && d <= 6).sort((a, b) => a - b);
  return joinNatural(sorted.map((d) => (full ? WEEKDAY_FULL[d] : WEEKDAY_SHORT[d])));
}

function formatMonthList(months: number[], full: boolean): string {
  const sorted = [...new Set(months)].filter((m) => m >= 1 && m <= 12).sort((a, b) => a - b);
  return joinNatural(sorted.map((m) => (full ? MONTH_FULL[m - 1] : MONTH_SHORT[m - 1])));
}

/** Compact label for task rows and the Custom Repeat summary row */
export function formatRepeatLabel(
  repeat?: RepeatRule,
  custom?: CustomRepeatConfig
): string {
  if (!repeat) return 'Never';
  if (repeat !== 'custom') return REPEAT_RULE_LABELS[repeat];
  const cfg = custom ?? DEFAULT_CUSTOM_REPEAT;
  const interval = Math.max(1, Math.floor(cfg.interval || 1));
  const base =
    interval === 1
      ? FREQUENCY_LABELS[cfg.frequency]
      : `Every ${interval} ${FREQUENCY_UNIT_PLURAL[cfg.frequency]}`;

  if (cfg.frequency === 'weekly' && cfg.daysOfWeek && cfg.daysOfWeek.length > 0) {
    return `${base} on ${formatDayList(cfg.daysOfWeek, false)}`;
  }
  if (cfg.frequency === 'monthly') {
    if (cfg.monthlyMode === 'onThe' && cfg.ordinal && cfg.dayType) {
      return `${base} on the ${ordinalShortLabel(cfg.ordinal)} ${dayTypeLabel(cfg.dayType)}`;
    }
    if (cfg.daysOfMonth && cfg.daysOfMonth.length > 0) {
      const sorted = [...new Set(cfg.daysOfMonth)].sort((a, b) => a - b);
      return `${base} on the ${joinNatural(sorted.map(ordinalNumber))}`;
    }
  }
  if (cfg.frequency === 'yearly') {
    const monthsText =
      cfg.monthsOfYear && cfg.monthsOfYear.length > 0
        ? formatMonthList(cfg.monthsOfYear, false)
        : '';
    if (cfg.ordinal && cfg.dayType) {
      const ordText = `${ordinalShortLabel(cfg.ordinal)} ${dayTypeLabel(cfg.dayType)}`;
      return monthsText ? `${base} on the ${ordText} of ${monthsText}` : `${base} on the ${ordText}`;
    }
    if (monthsText) return `${base} in ${monthsText}`;
  }
  return base;
}

/** Apple Reminders-style sentence shown in the Custom Repeat modal footer */
export function describeCustomRepeat(config: CustomRepeatConfig): string {
  const interval = Math.max(1, Math.floor(config.interval || 1));
  const unit = frequencyUnitLabel(config.frequency, interval);
  const base =
    interval === 1
      ? `Event will occur every ${unit}`
      : `Event will occur every ${interval} ${unit}`;

  if (
    config.frequency === 'weekly' &&
    config.daysOfWeek &&
    config.daysOfWeek.length > 0
  ) {
    return `${base} on ${formatDayList(config.daysOfWeek, true)}.`;
  }

  if (config.frequency === 'monthly') {
    if (config.monthlyMode === 'onThe' && config.ordinal && config.dayType) {
      return `${base} on the ${ordinalShortLabel(config.ordinal)} ${dayTypeLabel(config.dayType)}.`;
    }
    if (config.daysOfMonth && config.daysOfMonth.length > 0) {
      const sorted = [...new Set(config.daysOfMonth)].sort((a, b) => a - b);
      return `${base} on the ${joinNatural(sorted.map(ordinalNumber))}.`;
    }
  }

  if (config.frequency === 'yearly') {
    const monthsText =
      config.monthsOfYear && config.monthsOfYear.length > 0
        ? formatMonthList(config.monthsOfYear, true)
        : '';
    if (config.ordinal && config.dayType) {
      const ordText = `${ordinalShortLabel(config.ordinal)} ${dayTypeLabel(config.dayType)}`;
      return monthsText
        ? `${base} on the ${ordText} of ${monthsText}.`
        : `${base} on the ${ordText}.`;
    }
    if (monthsText) {
      return `${base} in ${monthsText}.`;
    }
  }

  return `${base}.`;
}

/** Adds `months` while clamping the day to the target month's last valid day (e.g. Jan 31 + 1m -> Feb 28). */
function addMonthsClamped(date: Date, months: number): Date {
  const next = new Date(date.getTime());
  const origDay = next.getDate();
  next.setDate(1);
  next.setMonth(next.getMonth() + months);
  const daysInMonth = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
  next.setDate(Math.min(origDay, daysInMonth));
  return next;
}

const DAY_TYPE_TO_DOW: Partial<Record<RepeatDayOfWeekType, number>> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

/** Resolves the day-of-month (1..31) for an ordinal + dayType in a given (year, monthIndex 0..11). */
function resolveOrdinalDayInMonth(
  year: number,
  monthIndex: number,
  ordinal: RepeatOrdinal,
  dayType: RepeatDayOfWeekType
): number {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const matching: number[] = [];

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dow = new Date(year, monthIndex, day).getDay();
    if (dayType === 'day') {
      matching.push(day);
    } else if (dayType === 'weekday') {
      if (dow >= 1 && dow <= 5) matching.push(day);
    } else if (dayType === 'weekendDay') {
      if (dow === 0 || dow === 6) matching.push(day);
    } else if (DAY_TYPE_TO_DOW[dayType] === dow) {
      matching.push(day);
    }
  }

  if (matching.length === 0) return daysInMonth;
  if (ordinal === -1) return matching[matching.length - 1];
  return matching[Math.min(ordinal - 1, matching.length - 1)];
}

function advanceOnce(
  fromMs: number,
  repeat: RepeatRule,
  custom?: CustomRepeatConfig
): number {
  const d = new Date(fromMs);

  switch (repeat) {
    case 'hourly':
      d.setHours(d.getHours() + 1);
      return d.getTime();

    case 'daily':
      d.setDate(d.getDate() + 1);
      return d.getTime();

    case 'weekdays': {
      do {
        d.setDate(d.getDate() + 1);
      } while (d.getDay() === 0 || d.getDay() === 6);
      return d.getTime();
    }

    case 'weekends': {
      do {
        d.setDate(d.getDate() + 1);
      } while (d.getDay() !== 0 && d.getDay() !== 6);
      return d.getTime();
    }

    case 'weekly':
      d.setDate(d.getDate() + 7);
      return d.getTime();

    case 'biweekly':
      d.setDate(d.getDate() + 14);
      return d.getTime();

    case 'monthly':
      return addMonthsClamped(d, 1).getTime();

    case 'quarterly':
      return addMonthsClamped(d, 3).getTime();

    case 'semiannually':
      return addMonthsClamped(d, 6).getTime();

    case 'yearly':
      return addMonthsClamped(d, 12).getTime();

    case 'custom': {
      const cfg = custom ?? DEFAULT_CUSTOM_REPEAT;
      const interval = Math.max(1, Math.floor(cfg.interval || 1));
      switch (cfg.frequency) {
        case 'hourly':
          d.setHours(d.getHours() + interval);
          return d.getTime();
        case 'daily':
          d.setDate(d.getDate() + interval);
          return d.getTime();
        case 'weekly': {
          const days =
            cfg.daysOfWeek && cfg.daysOfWeek.length > 0
              ? [...new Set(cfg.daysOfWeek)].filter((x) => x >= 0 && x <= 6).sort((a, b) => a - b)
              : null;
          if (!days) {
            d.setDate(d.getDate() + interval * 7);
            return d.getTime();
          }
          const currentDow = d.getDay();
          const laterInWeek = days.find((day) => day > currentDow);
          if (laterInWeek !== undefined) {
            d.setDate(d.getDate() + (laterInWeek - currentDow));
            return d.getTime();
          }
          const daysToNextCycle = interval * 7 - currentDow + days[0];
          d.setDate(d.getDate() + daysToNextCycle);
          return d.getTime();
        }
        case 'monthly': {
          if (cfg.monthlyMode === 'onThe' && cfg.ordinal && cfg.dayType) {
            const target = new Date(d.getTime());
            target.setDate(1);
            target.setMonth(target.getMonth() + interval);
            const day = resolveOrdinalDayInMonth(
              target.getFullYear(),
              target.getMonth(),
              cfg.ordinal,
              cfg.dayType
            );
            target.setDate(day);
            return target.getTime();
          }
          if (cfg.daysOfMonth && cfg.daysOfMonth.length > 0) {
            const sorted = [...new Set(cfg.daysOfMonth)]
              .filter((x) => x >= 1 && x <= 31)
              .sort((a, b) => a - b);
            const curDay = d.getDate();
            const daysInCurMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
            const laterInMonth = sorted.find((day) => day > curDay && day <= daysInCurMonth);
            if (laterInMonth !== undefined) {
              const next = new Date(d.getTime());
              next.setDate(laterInMonth);
              return next.getTime();
            }
            const next = new Date(d.getTime());
            next.setDate(1);
            next.setMonth(next.getMonth() + interval);
            const daysInNext = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
            next.setDate(Math.min(sorted[0], daysInNext));
            return next.getTime();
          }
          return addMonthsClamped(d, interval).getTime();
        }
        case 'yearly': {
          const months =
            cfg.monthsOfYear && cfg.monthsOfYear.length > 0
              ? [...new Set(cfg.monthsOfYear)]
                  .filter((m) => m >= 1 && m <= 12)
                  .sort((a, b) => a - b)
              : [d.getMonth() + 1];

          const curMonth1 = d.getMonth() + 1;
          const laterMonth = months.find((m) => m > curMonth1);
          const next = new Date(d.getTime());
          const origDay = next.getDate();
          next.setDate(1);
          if (laterMonth !== undefined) {
            next.setMonth(laterMonth - 1);
          } else {
            next.setFullYear(next.getFullYear() + interval);
            next.setMonth(months[0] - 1);
          }

          if (cfg.ordinal && cfg.dayType) {
            const resolved = resolveOrdinalDayInMonth(
              next.getFullYear(),
              next.getMonth(),
              cfg.ordinal,
              cfg.dayType
            );
            next.setDate(resolved);
          } else {
            const daysInTarget = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
            next.setDate(Math.min(origDay, daysInTarget));
          }
          return next.getTime();
        }
      }
    }
  }
}

const MAX_FAST_FORWARD_STEPS = 5000;

/**
 * Computes the next scheduled due timestamp for a repeating task.
 * Fast-forwards past `nowMs` when completing an overdue occurrence so missed
 * days are skipped instead of spawning past-due copies.
 * Returns `undefined` if `repeatEndAt` is set and the next occurrence exceeds the end date.
 */
export function computeNextOccurrence(
  dueAt: number,
  repeat: RepeatRule,
  custom?: CustomRepeatConfig,
  repeatEndAt?: number,
  nowMs: number = Date.now()
): number | undefined {
  let nextMs = advanceOnce(dueAt, repeat, custom);
  let steps = 0;

  while (nextMs <= nowMs && steps < MAX_FAST_FORWARD_STEPS) {
    const advanced = advanceOnce(nextMs, repeat, custom);
    if (advanced <= nextMs) break;
    nextMs = advanced;
    steps += 1;
  }

  if (repeatEndAt !== undefined) {
    const endDate = new Date(repeatEndAt);
    endDate.setHours(23, 59, 59, 999);
    if (nextMs > endDate.getTime()) {
      return undefined;
    }
  }
  return nextMs;
}

/**
 * Maps a task's repeat rule to JS weekday indices (`0 = Sun .. 6 = Sat`) when
 * it can be represented natively by iOS AlarmKit's `Alarm.Schedule.Relative.Recurrence.weekly`.
 * Returns `undefined` for non-weekly cadences, `interval > 1`, or bounded `repeatEndAt` rules.
 */
export function resolveNativeWeeklyRepeatWeekdays(
  repeat: RepeatRule | undefined,
  custom: CustomRepeatConfig | undefined,
  repeatEndAt: number | undefined,
  referenceMs: number
): number[] | undefined {
  if (!repeat || repeatEndAt !== undefined) return undefined;

  switch (repeat) {
    case 'daily':
      return [0, 1, 2, 3, 4, 5, 6];
    case 'weekdays':
      return [1, 2, 3, 4, 5];
    case 'weekends':
      return [0, 6];
    case 'weekly':
      return [new Date(referenceMs).getDay()];
    case 'custom': {
      const cfg = custom ?? DEFAULT_CUSTOM_REPEAT;
      const interval = Math.max(1, Math.floor(cfg.interval || 1));
      if (interval !== 1) return undefined;
      if (cfg.frequency === 'daily') {
        return [0, 1, 2, 3, 4, 5, 6];
      }
      if (cfg.frequency === 'weekly') {
        const days =
          cfg.daysOfWeek && cfg.daysOfWeek.length > 0
            ? [...new Set(cfg.daysOfWeek)]
                .filter((d) => d >= 0 && d <= 6)
                .sort((a, b) => a - b)
            : [new Date(referenceMs).getDay()];
        return days.length > 0 ? days : undefined;
      }
      return undefined;
    }
    default:
      return undefined;
  }
}
