import RNDateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import { type Palette, usePalette } from '../theme/theme';
import type { AlertMode } from '../types/task';
import { formatTimeShort } from '../utils/smartTimeParser';
import { AppIcon } from './AppIcon';
import { SnoozePicker } from './SnoozePicker';

const ACCORDION_DURATION = 260;
const ACCORDION_EASING = Easing.bezier(0.25, 0.1, 0.25, 1);

interface CollapsibleProps {
  open: boolean;
  estimatedHeight: number;
  children: React.ReactNode;
}

function Collapsible({ open, estimatedHeight, children }: CollapsibleProps) {
  const [mounted, setMounted] = useState(open);
  const [measuredHeight, setMeasuredHeight] = useState(estimatedHeight);
  const progress = useRef(new Animated.Value(open ? 1 : 0)).current;

  useEffect(() => {
    if (open) {
      setMounted(true);
      Animated.timing(progress, {
        toValue: 1,
        duration: ACCORDION_DURATION,
        easing: ACCORDION_EASING,
        useNativeDriver: false,
      }).start();
    } else {
      Animated.timing(progress, {
        toValue: 0,
        duration: ACCORDION_DURATION,
        easing: ACCORDION_EASING,
        useNativeDriver: false,
      }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
  }, [open, progress]);

  if (!mounted) return null;

  const animatedHeight = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, measuredHeight],
  });

  const animatedOpacity = progress.interpolate({
    inputRange: [0, 0.3, 1],
    outputRange: [0, 0.8, 1],
  });

  return (
    <Animated.View
      pointerEvents={open ? 'auto' : 'none'}
      style={{
        height: animatedHeight,
        opacity: animatedOpacity,
        overflow: 'hidden',
      }}
    >
      <View
        style={collapsibleStyles.inner}
        onLayout={(e) => {
          const h = Math.ceil(e.nativeEvent.layout.height);
          if (h > 0 && Math.abs(h - measuredHeight) > 1) {
            setMeasuredHeight(h);
          }
        }}
      >
        {children}
      </View>
    </Animated.View>
  );
}

const collapsibleStyles = StyleSheet.create({
  inner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
});

interface NativeDateTimeCardProps {
  dueAt: number | undefined;
  onChangeDueAt: (timestampMs: number | undefined) => void;
  hasTime: boolean;
  onChangeHasTime: (hasTime: boolean) => void;
  alertMode: AlertMode;
  onChangeAlertMode: (mode: AlertMode) => void;
  snoozeMinutes: number;
  onChangeSnoozeMinutes: (mins: number) => void;
  onSnoozeNow?: () => void;
  initialOpen?: 'date' | 'time' | 'none';
}

export function DateTimePicker({
  dueAt,
  onChangeDueAt,
  hasTime,
  onChangeHasTime,
  alertMode,
  onChangeAlertMode,
  snoozeMinutes,
  onChangeSnoozeMinutes,
  onSnoozeNow,
  initialOpen = 'none',
}: NativeDateTimeCardProps) {
  const p = usePalette();
  const s = useMemo(() => makeStyles(p), [p]);

  const hasDate = dueAt !== undefined;
  const timeEnabled = hasDate && hasTime;
  const isAlarm = alertMode === 'alarm';
  const activeDate = useMemo(() => new Date(dueAt ?? Date.now()), [dueAt]);

  const [openSection, setOpenSection] = useState<'date' | 'time' | 'snooze' | 'none'>(
    hasDate
      ? initialOpen === 'time' && !hasTime
        ? 'none'
        : initialOpen
      : 'none'
  );

  useEffect(() => {
    if (!isAlarm && openSection === 'snooze') {
      setOpenSection('none');
    }
  }, [isAlarm, openSection]);

  const toggleSection = (target: 'date' | 'time' | 'snooze') => {
    setOpenSection((prev) => (prev === target ? 'none' : target));
  };

  const dateSubtitle = useMemo(() => {
    if (!dueAt) return '';
    const d = new Date(dueAt);
    const today = new Date();
    const startT = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const startD = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diff = Math.round((startD - startT) / (24 * 60 * 60 * 1000));
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    if (diff === -1) return 'Yesterday';
    return d.toLocaleDateString([], {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }, [dueAt]);

  const commitDate = (next: Date) => {
    next.setSeconds(0, 0);
    onChangeDueAt(next.getTime());
  };

  const handleToggleDate = (enabled: boolean) => {
    if (enabled) {
      const base = new Date();
      base.setHours(0, 0, 0, 0);
      commitDate(base);
      onChangeHasTime(false);
      if (alertMode === 'none') onChangeAlertMode('notification');
      setOpenSection('date');
    } else {
      onChangeDueAt(undefined);
      onChangeHasTime(false);
      setOpenSection('none');
    }
  };

  const handleToggleTime = (enabled: boolean) => {
    if (enabled) {
      const nextHour = new Date(Date.now() + 60 * 60 * 1000);
      nextHour.setMinutes(0, 0, 0);
      const base = dueAt ? new Date(dueAt) : new Date(nextHour);
      if (dueAt) {
        base.setHours(nextHour.getHours(), 0, 0, 0);
      }
      commitDate(base);
      onChangeHasTime(true);
      if (alertMode === 'none') onChangeAlertMode('notification');
      setOpenSection('time');
    } else {
      onChangeHasTime(false);
      if (dueAt) {
        const base = new Date(dueAt);
        base.setHours(0, 0, 0, 0);
        commitDate(base);
      }
      if (openSection === 'time') {
        setOpenSection('none');
      }
    }
  };

  const handleNativeDateChange = (_event: DateTimePickerEvent, selected?: Date) => {
    if (!selected) return;
    const base = new Date(dueAt ?? Date.now());
    base.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
    if (!hasTime) {
      base.setHours(0, 0, 0, 0);
    }
    commitDate(base);
  };

  const handleNativeTimeChange = (_event: DateTimePickerEvent, selected?: Date) => {
    if (!selected) return;
    const base = new Date(dueAt ?? Date.now());
    base.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
    commitDate(base);
    if (!hasTime) onChangeHasTime(true);
  };

  return (
    <View style={s.card}>
      {/* Row 1: Date */}
      <Pressable
        onPress={() => {
          if (hasDate) toggleSection('date');
          else handleToggleDate(true);
        }}
        style={s.row}
      >
        <View style={s.iconWrap}>
          <AppIcon name="calendar" size={19} color={p.inkSecondary} />
        </View>
        <View style={s.rowText}>
          <Text style={s.rowTitle}>Date</Text>
          {hasDate ? <Text style={s.rowValue}>{dateSubtitle}</Text> : null}
        </View>
        <Switch
          value={hasDate}
          onValueChange={handleToggleDate}
          trackColor={{ false: p.hairline, true: '#34C759' }}
        />
      </Pressable>

      {/* Native iOS Inline Calendar (UIDatePicker) */}
      <Collapsible open={hasDate && openSection === 'date'} estimatedHeight={330}>
        <View style={s.nativePickerWrap}>
          <View style={s.divider} />
          <RNDateTimePicker
            value={activeDate}
            mode="date"
            display="inline"
            onChange={handleNativeDateChange}
            themeVariant={p.scheme}
            accentColor={p.blue}
            style={s.nativeCalendar}
          />
        </View>
      </Collapsible>

      <View style={s.divider} />

      {/* Row 2: Time */}
      <Pressable
        onPress={() => {
          if (timeEnabled) toggleSection('time');
          else handleToggleTime(true);
        }}
        style={s.row}
      >
        <View style={s.iconWrap}>
          <AppIcon name="clock" size={19} color={p.inkSecondary} />
        </View>
        <View style={s.rowText}>
          <Text style={s.rowTitle}>Time</Text>
          {timeEnabled ? <Text style={s.rowValue}>{formatTimeShort(dueAt)}</Text> : null}
        </View>
        <Switch
          value={timeEnabled}
          onValueChange={handleToggleTime}
          trackColor={{ false: p.hairline, true: '#34C759' }}
        />
      </Pressable>

      {/* Native iOS Time Spinner Wheel (UIDatePicker) */}
      <Collapsible open={timeEnabled && openSection === 'time'} estimatedHeight={200}>
        <View style={s.nativePickerWrap}>
          <View style={s.divider} />
          <RNDateTimePicker
            value={activeDate}
            mode="time"
            display="spinner"
            onChange={handleNativeTimeChange}
            themeVariant={p.scheme}
            style={s.nativeSpinner}
          />
        </View>
      </Collapsible>

      {/* Row 3: Alarm toggle */}
      <Collapsible open={hasDate} estimatedHeight={64}>
        <View>
          <View style={s.divider} />
          <View style={s.row}>
            <View style={s.iconWrap}>
              <AppIcon
                name="alarm"
                size={19}
                color={isAlarm ? p.amber : p.inkSecondary}
              />
            </View>
            <View style={s.rowText}>
              <Text style={s.rowTitle}>Alarm</Text>
              <Text style={s.rowSub}>
                {isAlarm
                  ? 'AlarmKit · Rings through Silent mode'
                  : 'Notification banner'}
              </Text>
            </View>
            <Switch
              value={isAlarm}
              onValueChange={(val) => {
                void Haptics.selectionAsync();
                if (!val && openSection === 'snooze') {
                  setOpenSection('none');
                }
                onChangeAlertMode(val ? 'alarm' : 'notification');
              }}
              trackColor={{ false: p.hairline, true: '#34C759' }}
            />
          </View>
        </View>
      </Collapsible>

      {/* Row 4: Snooze Duration (only shown when Alarm is ON) */}
      <Collapsible open={hasDate && isAlarm} estimatedHeight={50}>
        <View>
          <View style={s.divider} />
          <Pressable onPress={() => toggleSection('snooze')} style={s.row}>
            <View style={s.iconWrap}>
              <AppIcon name="timer" size={19} color={p.inkSecondary} />
            </View>
            <Text style={[s.rowTitle, s.flex]}>Snooze Duration</Text>
            <Text style={s.snoozeValue}>{snoozeMinutes} min</Text>
          </Pressable>
        </View>
      </Collapsible>

      <Collapsible
        open={hasDate && isAlarm && openSection === 'snooze'}
        estimatedHeight={onSnoozeNow ? 260 : 210}
      >
        <View style={s.snoozePanel}>
          <SnoozePicker
            value={snoozeMinutes}
            onChange={onChangeSnoozeMinutes}
          />
          {onSnoozeNow && (
            <Pressable
              onPress={onSnoozeNow}
              style={({ pressed }) => [
                s.snoozeNowBtn,
                pressed && { opacity: 0.7 },
              ]}
            >
              <AppIcon name="alarm" size={16} color={p.amberInk} />
              <Text style={s.snoozeNowText}>
                Snooze now for {snoozeMinutes} min
              </Text>
            </Pressable>
          )}
        </View>
      </Collapsible>
    </View>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    flex: { flex: 1 },
    card: {
      backgroundColor: p.card,
      borderRadius: 16,
      overflow: 'hidden',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.hairline,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 12,
      gap: 12,
    },
    iconWrap: {
      width: 28,
      alignItems: 'center',
    },
    rowText: {
      flex: 1,
      gap: 1,
    },
    rowTitle: {
      fontSize: 16,
      fontWeight: '500',
      color: p.ink,
    },
    rowValue: {
      fontSize: 13,
      fontWeight: '500',
      color: p.blue,
      fontVariant: ['tabular-nums'],
    },
    rowSub: {
      fontSize: 13,
      color: p.inkTertiary,
    },
    snoozeValue: {
      fontSize: 16,
      fontWeight: '500',
      color: p.amber,
      fontVariant: ['tabular-nums'],
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: p.hairline,
      marginLeft: 56,
    },
    nativePickerWrap: {
      paddingHorizontal: 8,
    },
    nativeCalendar: {
      alignSelf: 'center',
    },
    nativeSpinner: {
      height: 196,
      alignSelf: 'stretch',
    },
    snoozePanel: {
      paddingHorizontal: 16,
      paddingBottom: 14,
      gap: 8,
    },
    snoozeNowBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      paddingVertical: 11,
      borderRadius: 10,
      backgroundColor: p.amberSoft,
    },
    snoozeNowText: {
      fontSize: 14,
      fontWeight: '700',
      color: p.amberInk,
    },
  });
}
