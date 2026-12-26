import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { depth, type Palette, usePalette } from '../theme/theme';
import type { TaskItem } from '../types/task';
import { effectiveTime } from '../utils/groups';
import { formatCountdown, formatDueLabel, formatTimeShort } from '../utils/smartTimeParser';
import { useNow } from '../utils/useNow';
import { AppIcon } from './AppIcon';

/**
 * A recessed "tray" listing armed alerts, modelled on Things' calendar-events
 * block. The next alarm gets a live countdown.
 */
export function AlarmTray({
  next,
  lines,
  onOpen,
  showDates = false,
}: {
  next: TaskItem | null;
  lines: TaskItem[];
  onOpen: (id: string) => void;
  showDates?: boolean;
}) {
  const p = usePalette();
  const s = useMemo(() => makeStyles(p), [p]);
  const now = useNow(1000, Boolean(next));

  if (!next && lines.length === 0) return null;

  const nextTime = next ? effectiveTime(next) : undefined;

  return (
    <View style={[s.tray, { boxShadow: depth(p).sunken }]}>
      {next && nextTime ? (
        <Pressable onPress={() => onOpen(next.id)} style={s.head}>
          <AppIcon name="alarm.fill" size={14} color={p.amber} />
          <Text style={s.headText}>
            {nextTime <= now ? 'Alarm ringing now' : 'Next alarm in '}
            {nextTime > now ? (
              <Text style={s.countdown}>{formatCountdown(nextTime, now)}</Text>
            ) : null}
          </Text>
          <Text style={s.headWhen}>{formatDueLabel(nextTime)}</Text>
        </Pressable>
      ) : null}

      {lines.map((t) => {
        const time = effectiveTime(t) ?? 0;
        const color = t.alertMode === 'alarm' ? p.amberInk : p.blue;
        return (
          <Pressable
            key={t.id}
            onPress={() => onOpen(t.id)}
            style={({ pressed }) => [s.line, pressed && { opacity: 0.6 }]}
          >
            <View style={[s.bar, { backgroundColor: t.alertMode === 'alarm' ? p.amber : p.blue }]} />
            <Text style={[s.lineTime, { color }]}>
              {showDates ? formatDueLabel(time) : formatTimeShort(time)}
            </Text>
            <Text style={s.lineTitle} numberOfLines={1}>
              {t.title}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    tray: {
      marginHorizontal: 16,
      marginTop: 16,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 12,
      backgroundColor: p.sunken,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.sunkenEdge,
      gap: 5,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingBottom: 3,
    },
    headText: { flex: 1, fontSize: 14, color: p.inkSecondary },
    countdown: {
      fontWeight: '700',
      color: p.ink,
      fontVariant: ['tabular-nums'],
    },
    headWhen: { fontSize: 13, color: p.inkTertiary },
    line: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    bar: { width: 3, height: 15, borderRadius: 2 },
    lineTime: { fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
    lineTitle: { flex: 1, fontSize: 15, color: p.inkSecondary },
  });
}
