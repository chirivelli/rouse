export interface HighlightSpan {
  start: number;
  end: number;
  kind: 'time';
}

export interface SmartTimeMatch {
  dueAt: number;
  cleanTitle: string;
  matchedText: string;
  matchStart: number;
  matchEnd: number;
  highlightSpans: HighlightSpan[];
  hasExplicitTime: boolean;
  isRelative: boolean;
  relativeLabel?: string;
}

const WEEKDAYS: Record<string, number> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  wed: 3,
  weds: 3,
  wednesday: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
};

const MONTHS: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

interface Span {
  start: number;
  end: number;
}

interface ParsedClock {
  hour: number;
  minute: number;
  ambiguousMeridiem?: boolean;
  span: Span;
}

interface ParsedDate {
  year: number;
  month: number;
  day: number;
  span: Span;
}

function removeSpans(input: string, spans: Span[]): string {
  const sorted = [...spans].sort((a, b) => b.start - a.start);
  let out = input;
  for (const s of sorted) {
    out = out.slice(0, s.start) + ' ' + out.slice(s.end);
  }
  return out
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;!?])/g, '$1')
    .replace(/^(at|on|by|for)\s+/i, '')
    .replace(/\s+(at|on|by|for)$/i, '')
    .trim();
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 0 || month > 11 || day < 1 || day > 31) return false;
  const d = new Date(year, month, day);
  return d.getFullYear() === year && d.getMonth() === month && d.getDate() === day;
}

function prefersDayFirst(): boolean {
  try {
    const parts = new Intl.DateTimeFormat(undefined, {
      day: 'numeric',
      month: 'numeric',
    }).formatToParts(new Date(2026, 11, 23));
    const dayIdx = parts.findIndex((p) => p.type === 'day');
    const monthIdx = parts.findIndex((p) => p.type === 'month');
    if (dayIdx !== -1 && monthIdx !== -1) {
      return dayIdx < monthIdx;
    }
  } catch {
    // Fallback below
  }
  return false;
}

function parseRelative(input: string, now: Date): SmartTimeMatch | null {
  // Future: "in 15m", "in 20 mins", "in 1h 30m", "in 2 hours", "in 1.5 hrs", "in an hour"
  const futureRegex =
    /\bin\s+(?:(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\s*(?:and\s*)?(?:(\d+)\s*(?:m|min|mins|minute|minutes))?|(\d+)\s*(?:m|min|mins|minute|minutes)|(?:an?|1)\s*(hour|hr)|(?:a|1)\s*(min|minute))\b/i;

  const fMatch = futureRegex.exec(input);
  if (fMatch) {
    const full = fMatch[0];
    const start = fMatch.index;
    const end = start + full.length;

    let addedMs = 0;
    let relativeLabel = '';

    if (fMatch[1]) {
      const hrs = parseFloat(fMatch[1]);
      const mins = fMatch[2] ? parseInt(fMatch[2], 10) : 0;
      addedMs = Math.round(hrs * 60 * 60 * 1000) + mins * 60 * 1000;
      relativeLabel =
        mins > 0 ? `In ${fMatch[1]}h ${mins}m` : `In ${fMatch[1]}h`;
    } else if (fMatch[3]) {
      const mins = parseInt(fMatch[3], 10);
      addedMs = mins * 60 * 1000;
      relativeLabel = `In ${mins}m`;
    } else if (fMatch[4]) {
      addedMs = 60 * 60 * 1000;
      relativeLabel = 'In 1h';
    } else if (fMatch[5]) {
      addedMs = 60 * 1000;
      relativeLabel = 'In 1m';
    }

    if (addedMs > 0) {
      const target = new Date(now.getTime() + addedMs);
      target.setSeconds(0, 0);

      return {
        dueAt: target.getTime(),
        cleanTitle: removeSpans(input, [{ start, end }]),
        matchedText: full,
        matchStart: start,
        matchEnd: end,
        highlightSpans: [{ start, end, kind: 'time' }],
        hasExplicitTime: true,
        isRelative: true,
        relativeLabel,
      };
    }
  }

  // Past: "15m ago", "20 mins ago", "1h 30m ago", "2 hours ago", "an hour ago", "a min ago"
  const pastRegex =
    /\b(?:(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\s*(?:and\s*)?(?:(\d+)\s*(?:m|min|mins|minute|minutes))?|(\d+)\s*(?:m|min|mins|minute|minutes)|(?:an?|1)\s*(hour|hr)|(?:a|1)\s*(min|minute))\s+ago\b/i;

  const pMatch = pastRegex.exec(input);
  if (pMatch) {
    const full = pMatch[0];
    const start = pMatch.index;
    const end = start + full.length;

    let subMs = 0;
    let relativeLabel = '';

    if (pMatch[1]) {
      const hrs = parseFloat(pMatch[1]);
      const mins = pMatch[2] ? parseInt(pMatch[2], 10) : 0;
      subMs = Math.round(hrs * 60 * 60 * 1000) + mins * 60 * 1000;
      relativeLabel =
        mins > 0 ? `${pMatch[1]}h ${mins}m ago` : `${pMatch[1]}h ago`;
    } else if (pMatch[3]) {
      const mins = parseInt(pMatch[3], 10);
      subMs = mins * 60 * 1000;
      relativeLabel = `${mins}m ago`;
    } else if (pMatch[4]) {
      subMs = 60 * 60 * 1000;
      relativeLabel = '1h ago';
    } else if (pMatch[5]) {
      subMs = 60 * 1000;
      relativeLabel = '1m ago';
    }

    if (subMs > 0) {
      const target = new Date(now.getTime() - subMs);
      target.setSeconds(0, 0);

      return {
        dueAt: target.getTime(),
        cleanTitle: removeSpans(input, [{ start, end }]),
        matchedText: full,
        matchStart: start,
        matchEnd: end,
        highlightSpans: [{ start, end, kind: 'time' }],
        hasExplicitTime: true,
        isRelative: true,
        relativeLabel,
      };
    }
  }

  return null;
}

function parseClockTime(input: string): ParsedClock | null {
  // 12-hour clock: "at 6:30am", "@ 3 pm", "9:15PM", "7am"
  const twelveHour =
    /(?:\b(?:at|by)\s+|@\s*)?\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b/i;
  const m12 = twelveHour.exec(input);
  if (m12) {
    let hour = parseInt(m12[1], 10);
    const minute = m12[2] ? parseInt(m12[2], 10) : 0;
    const period = m12[3].toLowerCase();
    if (period === 'pm' && hour < 12) hour += 12;
    if (period === 'am' && hour === 12) hour = 0;
    return {
      hour,
      minute,
      span: { start: m12.index, end: m12.index + m12[0].length },
    };
  }

  // 24-hour or bare clock without am/pm: "at 14:30", "08:00", "7:14"
  const twentyFourHour =
    /(?:\b(?:at|by)\s+|@\s*)?\b([01]?\d|2[0-3]):([0-5]\d)\b/i;
  const m24 = twentyFourHour.exec(input);
  if (m24) {
    const rawHour = m24[1];
    const hour = parseInt(rawHour, 10);
    const minute = parseInt(m24[2], 10);
    // Leading zero (e.g. "07:14") or hour >= 13 / hour === 0 is explicit 24h;
    // bare "1:00"–"12:59" is ambiguous between AM and PM.
    const ambiguousMeridiem =
      !rawHour.startsWith('0') && hour >= 1 && hour <= 12;
    return {
      hour,
      minute,
      ambiguousMeridiem,
      span: { start: m24.index, end: m24.index + m24[0].length },
    };
  }

  // Bare hour with explicit preposition: "at 7", "@ 8", "by 5"
  const bareHour =
    /(?:\b(?:at|by)\s+|@\s*)(1[0-2]|[1-9])\b(?!\s*(?:m|min|mins|h|hr|hrs|d|w|:|\/|-))/i;
  const mBare = bareHour.exec(input);
  if (mBare) {
    return {
      hour: parseInt(mBare[1], 10),
      minute: 0,
      ambiguousMeridiem: true,
      span: { start: mBare.index, end: mBare.index + mBare[0].length },
    };
  }

  // Named times: "noon", "midnight", "this morning", "this afternoon", "this evening", "tonight"
  const named =
    /(?:\b(?:at|by)\s+)?\b(noon|midnight|this\s+morning|this\s+afternoon|this\s+evening|tonight)\b/i;
  const mn = named.exec(input);
  if (mn) {
    const key = mn[1].toLowerCase().replace(/\s+/g, ' ');
    let hour = 9;
    if (key === 'noon') hour = 12;
    else if (key === 'midnight') hour = 0;
    else if (key === 'this morning') hour = 9;
    else if (key === 'this afternoon') hour = 14;
    else if (key === 'this evening') hour = 18;
    else if (key === 'tonight') hour = 20;
    return {
      hour,
      minute: 0,
      span: { start: mn.index, end: mn.index + mn[0].length },
    };
  }

  return null;
}

function parseDateExpression(input: string, now: Date): ParsedDate | null {
  // "yesterday", "yday", "today", "tomorrow", "tmr", "tmrw"
  const relativeDay = /\b(?:on\s+)?(yesterday|yday|today|tomorrow|tmrw|tmr)\b/i;
  const mRel = relativeDay.exec(input);
  if (mRel) {
    const d = new Date(now);
    const word = mRel[1].toLowerCase();
    if (word === 'yesterday' || word === 'yday') {
      d.setDate(d.getDate() - 1);
    } else if (word !== 'today') {
      d.setDate(d.getDate() + 1);
    }
    return {
      year: d.getFullYear(),
      month: d.getMonth(),
      day: d.getDate(),
      span: { start: mRel.index, end: mRel.index + mRel[0].length },
    };
  }

  // Relative day/week offsets: "in 3 days", "in a week", "2 days ago", "a week ago", "last week", "next week"
  const relDayOffset =
    /\b(?:in\s+(?:(\d+)\s*(?:d|day|days)|(?:a|1)\s*(day)|(\d+)\s*(?:w|wk|wks|week|weeks)|(?:a|1)\s*(week))|(?:(\d+)\s*(?:d|day|days)|(?:a|1)\s*(day)|(\d+)\s*(?:w|wk|wks|week|weeks)|(?:a|1)\s*(week))\s+ago|(last|next)\s+week)\b/i;
  const mOff = relDayOffset.exec(input);
  if (mOff) {
    let deltaDays = 0;
    if (mOff[1]) deltaDays = parseInt(mOff[1], 10);
    else if (mOff[2]) deltaDays = 1;
    else if (mOff[3]) deltaDays = parseInt(mOff[3], 10) * 7;
    else if (mOff[4]) deltaDays = 7;
    else if (mOff[5]) deltaDays = -parseInt(mOff[5], 10);
    else if (mOff[6]) deltaDays = -1;
    else if (mOff[7]) deltaDays = -parseInt(mOff[7], 10) * 7;
    else if (mOff[8]) deltaDays = -7;
    else if (mOff[9]) deltaDays = mOff[9].toLowerCase() === 'last' ? -7 : 7;

    if (deltaDays !== 0) {
      const d = new Date(now);
      d.setDate(d.getDate() + deltaDays);
      return {
        year: d.getFullYear(),
        month: d.getMonth(),
        day: d.getDate(),
        span: { start: mOff.index, end: mOff.index + mOff[0].length },
      };
    }
  }

  // ISO / Year-first numeric date: "2025-12-20", "2026/01/05"
  const isoDateRegex = /(?:\bon\s+)?\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/i;
  const mIso = isoDateRegex.exec(input);
  if (mIso) {
    const year = parseInt(mIso[1], 10);
    const month = parseInt(mIso[2], 10) - 1;
    const day = parseInt(mIso[3], 10);
    if (isValidCalendarDate(year, month, day)) {
      return {
        year,
        month,
        day,
        span: { start: mIso.index, end: mIso.index + mIso[0].length },
      };
    }
  }

  // Numeric date with year or without year: "20/12/2025", "12/20/25", "20-12-2026", "12/20", "20/12"
  const numericDateRegex =
    /(?:\bon\s+)?\b(\d{1,2})([/-])(\d{1,2})(?:\2(\d{2,4}))?\b/i;
  const mNum = numericDateRegex.exec(input);
  if (mNum) {
    const first = parseInt(mNum[1], 10);
    const second = parseInt(mNum[3], 10);
    const rawYear = mNum[4];
    let year = rawYear
      ? rawYear.length === 2
        ? 2000 + parseInt(rawYear, 10)
        : parseInt(rawYear, 10)
      : now.getFullYear();

    let month: number;
    let day: number;
    if (first > 12 && second <= 12) {
      day = first;
      month = second - 1;
    } else if (second > 12 && first <= 12) {
      month = first - 1;
      day = second;
    } else if (prefersDayFirst()) {
      day = first;
      month = second - 1;
    } else {
      month = first - 1;
      day = second;
    }

    if (!rawYear) {
      const startOfToday = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate()
      ).getTime();
      if (new Date(year, month, day).getTime() < startOfToday) {
        year += 1;
      }
    }

    if (isValidCalendarDate(year, month, day)) {
      return {
        year,
        month,
        day,
        span: { start: mNum.index, end: mNum.index + mNum[0].length },
      };
    }
  }

  // Month + Day (+ optional Year): "Dec 28", "December 28th, 2025", "on Jan 5 2026"
  const monthNames = Object.keys(MONTHS).join('|');
  const monthDayRegex = new RegExp(
    `(?:\\bon\\s+)?\\b(${monthNames})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`,
    'i'
  );
  const mMD = monthDayRegex.exec(input);
  if (mMD) {
    const month = MONTHS[mMD[1].toLowerCase()];
    const day = parseInt(mMD[2], 10);
    let year = mMD[3] ? parseInt(mMD[3], 10) : now.getFullYear();
    if (!mMD[3]) {
      const startOfToday = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate()
      ).getTime();
      if (new Date(year, month, day).getTime() < startOfToday) {
        year += 1;
      }
    }
    if (isValidCalendarDate(year, month, day)) {
      return {
        year,
        month,
        day,
        span: { start: mMD.index, end: mMD.index + mMD[0].length },
      };
    }
  }

  // Day + Month (+ optional Year): "28 Dec", "5th January 2025"
  const dayMonthRegex = new RegExp(
    `(?:\\bon\\s+)?\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthNames})(?:,?\\s+(\\d{4}))?\\b`,
    'i'
  );
  const mDM = dayMonthRegex.exec(input);
  if (mDM) {
    const day = parseInt(mDM[1], 10);
    const month = MONTHS[mDM[2].toLowerCase()];
    let year = mDM[3] ? parseInt(mDM[3], 10) : now.getFullYear();
    if (!mDM[3]) {
      const startOfToday = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate()
      ).getTime();
      if (new Date(year, month, day).getTime() < startOfToday) {
        year += 1;
      }
    }
    if (isValidCalendarDate(year, month, day)) {
      return {
        year,
        month,
        day,
        span: { start: mDM.index, end: mDM.index + mDM[0].length },
      };
    }
  }

  // Weekday: "last monday", "next monday", "this friday", "on wed", "friday"
  const weekdayNames = Object.keys(WEEKDAYS).join('|');
  const weekdayRegex = new RegExp(
    `(?:\\bon\\s+)?\\b(?:(last|next|this)\\s+)?(${weekdayNames})\\b`,
    'i'
  );
  const mW = weekdayRegex.exec(input);
  if (mW) {
    const modifier = mW[1]?.toLowerCase();
    const targetDow = WEEKDAYS[mW[2].toLowerCase()];
    const currentDow = now.getDay();
    const d = new Date(now);
    if (modifier === 'last') {
      let delta = (currentDow - targetDow + 7) % 7;
      if (delta === 0) delta = 7;
      d.setDate(d.getDate() - delta);
    } else {
      let delta = (targetDow - currentDow + 7) % 7;
      if (delta === 0) {
        delta = modifier === 'this' ? 0 : 7;
      } else if (modifier === 'next' && delta <= 2) {
        delta += 7;
      }
      d.setDate(d.getDate() + delta);
    }
    return {
      year: d.getFullYear(),
      month: d.getMonth(),
      day: d.getDate(),
      span: { start: mW.index, end: mW.index + mW[0].length },
    };
  }

  return null;
}

function buildHighlightSpans(
  input: string,
  timeSpans: Span[]
): HighlightSpan[] {
  const raw: HighlightSpan[] = timeSpans
    .map((s) => ({ ...s, kind: 'time' as const }))
    .sort((a, b) => a.start - b.start);

  const merged: HighlightSpan[] = [];
  for (const span of raw) {
    const prev = merged[merged.length - 1];
    if (
      prev &&
      span.start >= prev.end &&
      /^\s*$/.test(input.slice(prev.end, span.start))
    ) {
      prev.end = Math.max(prev.end, span.end);
    } else if (!prev || span.start >= prev.end) {
      merged.push({ ...span });
    }
  }
  return merged;
}

export function parseSmartTime(
  input: string,
  now: Date = new Date()
): SmartTimeMatch | null {
  if (!input.trim()) return null;

  // 1. Try relative time first ("in 15m", "in 2 hours", "15m ago")
  const rel = parseRelative(input, now);
  if (rel) {
    return rel;
  }

  // 2. Try date + clock time combination
  const datePart = parseDateExpression(input, now);
  let clockPart = parseClockTime(input);

  // Guard against overlapping spans (e.g. a date token overlapping a bare hour)
  if (
    datePart &&
    clockPart &&
    clockPart.span.start < datePart.span.end &&
    datePart.span.start < clockPart.span.end
  ) {
    clockPart = null;
  }

  if (!datePart && !clockPart) {
    return null;
  }

  const spans: Span[] = [];
  if (datePart) spans.push(datePart.span);
  if (clockPart) spans.push(clockPart.span);

  // Compute highlight spans (merge adjacent time phrases, keep split phrases separate)
  const timeSpans = [datePart?.span, clockPart?.span].filter(
    (s): s is Span => Boolean(s)
  );
  const highlightSpans = buildHighlightSpans(input, timeSpans);
  const matchStart = Math.min(...timeSpans.map((s) => s.start));
  const matchEnd = Math.max(...timeSpans.map((s) => s.end));
  const matchedText = timeSpans
    .sort((a, b) => a.start - b.start)
    .map((s) => input.slice(s.start, s.end).trim())
    .join(' ');

  const target = new Date(now);
  if (datePart) {
    target.setFullYear(datePart.year, datePart.month, datePart.day);
  }
  const isSameDayAsNow =
    target.getFullYear() === now.getFullYear() &&
    target.getMonth() === now.getMonth() &&
    target.getDate() === now.getDate();

  if (clockPart) {
    if (clockPart.ambiguousMeridiem && isSameDayAsNow) {
      const amHour = clockPart.hour % 12;
      const pmHour = amHour + 12;

      const amDate = new Date(target);
      amDate.setHours(amHour, clockPart.minute, 0, 0);

      const pmDate = new Date(target);
      pmDate.setHours(pmHour, clockPart.minute, 0, 0);

      if (amDate.getTime() > now.getTime()) {
        target.setHours(amHour, clockPart.minute, 0, 0);
      } else if (pmDate.getTime() > now.getTime()) {
        // Still upcoming later today (PM)
        target.setHours(pmHour, clockPart.minute, 0, 0);
      } else if (!datePart) {
        // Both AM and PM have passed today and no explicit date was given — roll to tomorrow AM
        target.setDate(target.getDate() + 1);
        target.setHours(amHour, clockPart.minute, 0, 0);
      } else {
        // User explicitly said "today" — keep today PM
        target.setHours(pmHour, clockPart.minute, 0, 0);
      }
    } else {
      target.setHours(clockPart.hour, clockPart.minute, 0, 0);
      // If no explicit date was given and the time has already passed today, default to tomorrow
      if (!datePart && target.getTime() <= now.getTime()) {
        target.setDate(target.getDate() + 1);
      }
    }
  } else {
    // Default time when only a date is specified: 9:00 AM
    target.setHours(9, 0, 0, 0);
  }

  return {
    dueAt: target.getTime(),
    cleanTitle: removeSpans(input, spans),
    matchedText,
    matchStart,
    matchEnd,
    highlightSpans,
    hasExplicitTime: Boolean(clockPart),
    isRelative: false,
  };
}

export function formatTimeShort(timestampMs: number): string {
  const d = new Date(timestampMs);
  return d.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatDueLabel(
  timestampMs: number,
  now: Date = new Date(),
  hasTime: boolean = true
): string {
  const target = new Date(timestampMs);
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const startOfTarget = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate()
  ).getTime();
  const dayDiff = Math.round(
    (startOfTarget - startOfToday) / (24 * 60 * 60 * 1000)
  );

  if (!hasTime) {
    if (dayDiff === 0) return 'Today';
    if (dayDiff === 1) return 'Tomorrow';
    if (dayDiff === -1) return 'Yesterday';
    if (dayDiff > 1 && dayDiff < 7) {
      return target.toLocaleDateString([], { weekday: 'short' });
    }
    const sameYear = target.getFullYear() === now.getFullYear();
    return target.toLocaleDateString([], {
      month: 'short',
      day: 'numeric',
      ...(sameYear ? {} : { year: 'numeric' }),
    });
  }

  const timeStr = formatTimeShort(timestampMs);

  if (dayDiff === 0) return `Today, ${timeStr}`;
  if (dayDiff === 1) return `Tomorrow, ${timeStr}`;
  if (dayDiff === -1) return `Yesterday, ${timeStr}`;
  if (dayDiff > 1 && dayDiff < 7) {
    const weekday = target.toLocaleDateString([], { weekday: 'short' });
    return `${weekday}, ${timeStr}`;
  }
  const sameYear = target.getFullYear() === now.getFullYear();
  const dateStr = target.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
  return `${dateStr}, ${timeStr}`;
}

export function formatCountdown(targetMs: number, nowMs: number = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const hours = Math.floor(diffSec / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return `${days}d ${remHours}h`;
  }
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}
