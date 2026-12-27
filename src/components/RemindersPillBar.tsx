import * as Haptics from 'expo-haptics';
import { requireOptionalNativeModule } from 'expo-modules-core';
import React from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
} from 'react-native';

import { usePalette } from '../theme/theme';
import type { CustomRepeatConfig, RepeatRule } from '../types/task';
import { formatRepeatLabel, REPEAT_RULE_LABELS } from '../utils/repeat';
import { formatDueLabel, formatTimeShort } from '../utils/smartTimeParser';
import { AppIcon, type IconName } from './AppIcon';

export const REPEAT_LABELS = REPEAT_RULE_LABELS;

const QUICK_REPEAT_RULES: Exclude<RepeatRule, 'custom'>[] = [
  'daily',
  'weekdays',
  'weekends',
  'weekly',
  'monthly',
  'yearly',
];

interface RemindersPillBarProps {
  dueAt?: number;
  hasTime: boolean;
  urgent: boolean;
  repeat?: RepeatRule;
  repeatCustom?: CustomRepeatConfig;
  onSetDate: (nextDueAt: number | undefined, keepTime: boolean) => void;
  onSetTime: (hours: number, minutes: number) => void;
  onClearTime: () => void;
  onToggleUrgent: () => void;
  onSetRepeat: (rule: RepeatRule | undefined) => void;
  onOpenCustomRepeat: () => void;
  onOpenDetails: () => void;
}

function buildPresetDate(daysFromToday: number, existingDue?: number, hasTime?: boolean): number {
  const target = new Date();
  target.setDate(target.getDate() + daysFromToday);
  if (existingDue && hasTime) {
    const prev = new Date(existingDue);
    target.setHours(prev.getHours(), prev.getMinutes(), 0, 0);
  } else {
    target.setHours(9, 0, 0, 0);
  }
  return target.getTime();
}

function daysUntilNextWeekend(): number {
  const day = new Date().getDay(); // 0 = Sun, 6 = Sat
  if (day === 6) return 7;
  return (6 - day + 7) % 7;
}

function daysUntilNextMonday(): number {
  const day = new Date().getDay();
  const delta = (8 - day) % 7;
  return delta === 0 ? 7 : delta;
}

function calendarIconForOffset(daysFromToday: number): IconName {
  const target = new Date();
  target.setDate(target.getDate() + daysFromToday);
  return `${target.getDate()}.calendar` as IconName;
}

const HAS_SWIFT_UI =
  Platform.OS === 'ios' && Boolean(requireOptionalNativeModule('ExpoUI'));

const SwiftUI = HAS_SWIFT_UI
  ? (require('@expo/ui/swift-ui') as typeof import('@expo/ui/swift-ui'))
  : null;
const SwiftUIModifiers = HAS_SWIFT_UI
  ? (require('@expo/ui/swift-ui/modifiers') as typeof import('@expo/ui/swift-ui/modifiers'))
  : null;

export const RemindersPillBar = React.memo(function RemindersPillBar({
  dueAt,
  hasTime,
  urgent,
  repeat,
  repeatCustom,
  onSetDate,
  onSetTime,
  onClearTime,
  onToggleUrgent,
  onSetRepeat,
  onOpenCustomRepeat,
  onOpenDetails,
}: RemindersPillBarProps) {
  const p = usePalette();

  const activeBg =
    p.scheme === 'dark' ? '#2C2C2E' : 'rgba(0, 122, 255, 0.12)';
  const inactiveBg = p.scheme === 'dark' ? '#2C2C2E' : '#F2F2F7';
  const activeColor = p.scheme === 'dark' ? '#0A84FF' : '#007AFF';
  const inactiveIconColor = p.scheme === 'dark' ? '#FFFFFF' : '#1C1C1E';

  const dateActive = Boolean(dueAt);
  const timeActive = Boolean(dueAt && hasTime);
  const repeatActive = Boolean(repeat);

  const dateLabel = dueAt ? formatDueLabel(dueAt, new Date(), false) : undefined;
  const timeLabel = dueAt && hasTime ? formatTimeShort(dueAt) : undefined;
  const urgentLabel = urgent ? 'Urgent' : undefined;
  const repeatLabel = repeat ? formatRepeatLabel(repeat, repeatCustom) : undefined;

  if (SwiftUI && SwiftUIModifiers) {
    const {
      Button,
      Divider,
      Host,
      HStack,
      Image,
      Menu,
      Text: SwiftUIText,
      Toggle,
    } = SwiftUI;
    const {
      background,
      clipShape,
      fixedSize,
      font,
      foregroundStyle,
      frame,
      lineLimit,
      padding,
    } = SwiftUIModifiers;

    const renderSwiftUIPillLabel = (
      icon: IconName,
      label: string | undefined,
      active: boolean,
      iconSize: number = 15
    ) => {
      const fg = active ? activeColor : inactiveIconColor;
      const bg = active ? activeBg : inactiveBg;
      return (
        <HStack
          spacing={label ? 6 : 0}
          modifiers={
            label
              ? [
                  fixedSize({ horizontal: true, vertical: false }),
                  padding({ horizontal: 12 }),
                  frame({ height: 36 }),
                  background(bg),
                  clipShape('capsule'),
                ]
              : [
                  frame({ width: 36, height: 36 }),
                  background(bg),
                  clipShape('circle'),
                ]
          }
        >
          <Image
            systemName={icon}
            color={fg}
            modifiers={[font({ size: iconSize, weight: 'medium' })]}
          />
          {label ? (
            <SwiftUIText
              modifiers={[
                font({ size: 14, weight: 'medium' }),
                lineLimit(1),
                fixedSize({ horizontal: true, vertical: false }),
                foregroundStyle({ type: 'color', color: fg }),
              ]}
            >
              {label}
            </SwiftUIText>
          ) : null}
        </HStack>
      );
    };

    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="always"
        contentContainerStyle={styles.row}
      >
        {/* Single SwiftUI Host for all 4 native Menu pills */}
        <Host matchContents colorScheme={p.scheme}>
          <HStack spacing={8}>
            {/* Date pill */}
            <Menu label={renderSwiftUIPillLabel('calendar', dateLabel, dateActive)}>
              <Toggle
                isOn={!dateActive}
                label="None"
                onIsOnChange={() => {
                  void Haptics.selectionAsync();
                  onSetDate(undefined, false);
                }}
              />
              <Divider />
              <Button
                label="Today"
                systemImage={calendarIconForOffset(0)}
                onPress={() => {
                  void Haptics.selectionAsync();
                  onSetDate(buildPresetDate(0, dueAt, hasTime), hasTime);
                }}
              />
              <Button
                label="Tomorrow"
                systemImage={calendarIconForOffset(1)}
                onPress={() => {
                  void Haptics.selectionAsync();
                  onSetDate(buildPresetDate(1, dueAt, hasTime), hasTime);
                }}
              />
              <Button
                label="Next Weekend"
                systemImage={calendarIconForOffset(daysUntilNextWeekend())}
                onPress={() => {
                  void Haptics.selectionAsync();
                  onSetDate(
                    buildPresetDate(daysUntilNextWeekend(), dueAt, hasTime),
                    hasTime
                  );
                }}
              />
              <Button
                label="Next Week"
                systemImage={calendarIconForOffset(daysUntilNextMonday())}
                onPress={() => {
                  void Haptics.selectionAsync();
                  onSetDate(
                    buildPresetDate(daysUntilNextMonday(), dueAt, hasTime),
                    hasTime
                  );
                }}
              />
              <Button
                label="Custom"
                systemImage="ellipsis"
                onPress={onOpenDetails}
              />
            </Menu>

            {/* Time pill */}
            <Menu label={renderSwiftUIPillLabel('clock', timeLabel, timeActive)}>
              <Toggle
                isOn={!timeActive}
                label="None"
                onIsOnChange={() => {
                  void Haptics.selectionAsync();
                  onClearTime();
                }}
              />
              <Divider />
              <Button
                onPress={() => {
                  void Haptics.selectionAsync();
                  onSetTime(9, 0);
                }}
              >
                <SwiftUIText>9:00 AM</SwiftUIText>
                <SwiftUIText>Morning</SwiftUIText>
                <Image systemName="clock" />
              </Button>
              <Button
                onPress={() => {
                  void Haptics.selectionAsync();
                  onSetTime(12, 0);
                }}
              >
                <SwiftUIText>12:00 PM</SwiftUIText>
                <SwiftUIText>Midday</SwiftUIText>
                <Image systemName="clock" />
              </Button>
              <Button
                onPress={() => {
                  void Haptics.selectionAsync();
                  onSetTime(15, 0);
                }}
              >
                <SwiftUIText>3:00 PM</SwiftUIText>
                <SwiftUIText>Afternoon</SwiftUIText>
                <Image systemName="clock" />
              </Button>
              <Button
                onPress={() => {
                  void Haptics.selectionAsync();
                  onSetTime(18, 0);
                }}
              >
                <SwiftUIText>6:00 PM</SwiftUIText>
                <SwiftUIText>Evening</SwiftUIText>
                <Image systemName="clock" />
              </Button>
              <Button
                onPress={() => {
                  void Haptics.selectionAsync();
                  onSetTime(21, 0);
                }}
              >
                <SwiftUIText>9:00 PM</SwiftUIText>
                <SwiftUIText>Night</SwiftUIText>
                <Image systemName="clock" />
              </Button>
              <Button
                label="Custom"
                systemImage="ellipsis"
                onPress={onOpenDetails}
              />
            </Menu>

            {/* Urgent / Alarm pill */}
            <Menu
              label={renderSwiftUIPillLabel(
                'alarm.waves.left.and.right',
                urgentLabel,
                urgent,
                16
              )}
            >
              <Toggle
                isOn={!urgent}
                label="None"
                onIsOnChange={() => {
                  if (urgent) {
                    void Haptics.selectionAsync();
                    onToggleUrgent();
                  }
                }}
              />
              <Divider />
              <Toggle
                isOn={urgent}
                label={urgent ? 'Urgent' : 'Mark as Urgent'}
                systemImage="alarm.waves.left.and.right"
                onIsOnChange={() => {
                  if (!urgent) {
                    void Haptics.selectionAsync();
                    onToggleUrgent();
                  }
                }}
              />
            </Menu>

            {/* Repeat quick-action pill */}
            <Menu
              label={renderSwiftUIPillLabel('repeat', repeatLabel, repeatActive)}
            >
              <Toggle
                isOn={!repeat}
                label="Never"
                onIsOnChange={() => {
                  void Haptics.selectionAsync();
                  onSetRepeat(undefined);
                }}
              />
              <Divider />
              {QUICK_REPEAT_RULES.map((rule) => (
                <Toggle
                  key={rule}
                  isOn={repeat === rule}
                  label={REPEAT_RULE_LABELS[rule]}
                  onIsOnChange={() => {
                    void Haptics.selectionAsync();
                    onSetRepeat(rule);
                  }}
                />
              ))}
              <Divider />
              <Toggle
                isOn={repeat === 'custom'}
                label="Custom"
                onIsOnChange={() => {
                  void Haptics.selectionAsync();
                  onOpenCustomRepeat();
                }}
              />
            </Menu>
          </HStack>
        </Host>
      </ScrollView>
    );
  }

  // Fallback for non-ExpoUI environments
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="always"
      contentContainerStyle={styles.row}
    >
      <Pressable
        onPress={onOpenDetails}
        style={({ pressed }) => [
          dateLabel ? styles.pill : styles.circle,
          { backgroundColor: dateActive ? activeBg : inactiveBg },
          pressed && { opacity: 0.65 },
        ]}
      >
        <AppIcon
          name="calendar"
          size={15}
          color={dateActive ? activeColor : inactiveIconColor}
          weight="medium"
        />
        {dateLabel ? (
          <Text style={[styles.pillText, { color: activeColor }]}>{dateLabel}</Text>
        ) : null}
      </Pressable>

      <Pressable
        onPress={onOpenDetails}
        style={({ pressed }) => [
          timeLabel ? styles.pill : styles.circle,
          { backgroundColor: timeActive ? activeBg : inactiveBg },
          pressed && { opacity: 0.65 },
        ]}
      >
        <AppIcon
          name="clock"
          size={15}
          color={timeActive ? activeColor : inactiveIconColor}
          weight="medium"
        />
        {timeLabel ? (
          <Text style={[styles.pillText, { color: activeColor }]}>{timeLabel}</Text>
        ) : null}
      </Pressable>

      <Pressable
        onPress={onToggleUrgent}
        style={({ pressed }) => [
          urgent ? styles.pill : styles.circle,
          { backgroundColor: urgent ? activeBg : inactiveBg },
          pressed && { opacity: 0.65 },
        ]}
      >
        <AppIcon
          name="alarm.waves.left.and.right"
          size={16}
          color={urgent ? activeColor : inactiveIconColor}
          weight="medium"
        />
        {urgentLabel ? (
          <Text style={[styles.pillText, { color: activeColor }]}>{urgentLabel}</Text>
        ) : null}
      </Pressable>

      <Pressable
        onPress={onOpenCustomRepeat}
        style={({ pressed }) => [
          repeatLabel ? styles.pill : styles.circle,
          { backgroundColor: repeatActive ? activeBg : inactiveBg },
          pressed && { opacity: 0.65 },
        ]}
      >
        <AppIcon
          name="repeat"
          size={15}
          color={repeatActive ? activeColor : inactiveIconColor}
          weight="medium"
        />
        {repeatLabel ? (
          <Text style={[styles.pillText, { color: activeColor }]}>{repeatLabel}</Text>
        ) : null}
      </Pressable>
    </ScrollView>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 10,
    paddingRight: 8,
  },
  circle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
  },
  pillText: {
    fontSize: 14,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
});
