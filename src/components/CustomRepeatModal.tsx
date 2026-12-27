import { requireOptionalNativeModule } from 'expo-modules-core';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActionSheetIOS,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { usePalette } from '../theme/theme';
import {
  REPEAT_FREQUENCIES,
  type CustomRepeatConfig,
  type RepeatDayOfWeekType,
  type RepeatFrequency,
  type RepeatOrdinal,
} from '../types/task';
import {
  DAY_TYPE_OPTIONS,
  DEFAULT_CUSTOM_REPEAT,
  describeCustomRepeat,
  FREQUENCY_LABELS,
  MONTH_SHORT,
  ORDINAL_OPTIONS,
  WEEKDAY_FULL,
} from '../utils/repeat';
import { AppIcon } from './AppIcon';

const HAS_SWIFT_UI =
  Platform.OS === 'ios' && Boolean(requireOptionalNativeModule('ExpoUI'));

const SwiftUI = HAS_SWIFT_UI
  ? (require('@expo/ui/swift-ui') as typeof import('@expo/ui/swift-ui'))
  : null;
const SwiftUIModifiers = HAS_SWIFT_UI
  ? (require('@expo/ui/swift-ui/modifiers') as typeof import('@expo/ui/swift-ui/modifiers'))
  : null;

const MONTH_DAYS_GRID: (number | null)[][] = [
  [1, 2, 3, 4, 5, 6, 7],
  [8, 9, 10, 11, 12, 13, 14],
  [15, 16, 17, 18, 19, 20, 21],
  [22, 23, 24, 25, 26, 27, 28],
  [29, 30, 31, null, null, null, null],
];

const MONTHS_GRID: number[][] = [
  [1, 2, 3, 4],
  [5, 6, 7, 8],
  [9, 10, 11, 12],
];

interface CustomRepeatModalProps {
  visible: boolean;
  value?: CustomRepeatConfig;
  referenceDateMs?: number;
  onClose: () => void;
  onSave: (config: CustomRepeatConfig) => void;
}

export function CustomRepeatModal({
  visible,
  value,
  referenceDateMs,
  onClose,
  onSave,
}: CustomRepeatModalProps) {
  const p = usePalette();
  const isDark = p.scheme === 'dark';
  const accentBlue = isDark ? '#0A84FF' : '#007AFF';
  // Match iOS 26 elevated modal sheet background seamlessly across header and SwiftUI List
  const bg = isDark ? '#1C1C1E' : '#F2F2F7';
  const primaryInk = isDark ? '#FFFFFF' : '#000000';
  const muted = isDark ? '#98989F' : '#6E6E73';
  const gridHairline = isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(60, 60, 67, 0.15)';

  const refDate = useMemo(
    () => new Date(referenceDateMs ?? Date.now()),
    [referenceDateMs]
  );

  const initial = value ?? DEFAULT_CUSTOM_REPEAT;
  const [frequency, setFrequency] = useState<RepeatFrequency>(initial.frequency);
  const [intervalText, setIntervalText] = useState<string>(String(initial.interval));
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>(initial.daysOfWeek ?? []);
  const [monthlyMode, setMonthlyMode] = useState<'each' | 'onThe'>(
    initial.monthlyMode ?? 'each'
  );
  const [daysOfMonth, setDaysOfMonth] = useState<number[]>(
    initial.daysOfMonth && initial.daysOfMonth.length > 0
      ? initial.daysOfMonth
      : [refDate.getDate()]
  );
  const [monthsOfYear, setMonthsOfYear] = useState<number[]>(
    initial.monthsOfYear && initial.monthsOfYear.length > 0
      ? initial.monthsOfYear
      : [refDate.getMonth() + 1]
  );
  const [yearlyDaysEnabled, setYearlyDaysEnabled] = useState<boolean>(
    Boolean(initial.frequency === 'yearly' && initial.ordinal && initial.dayType)
  );
  const [ordinal, setOrdinal] = useState<RepeatOrdinal>(initial.ordinal ?? 1);
  const [dayType, setDayType] = useState<RepeatDayOfWeekType>(initial.dayType ?? 'day');

  useEffect(() => {
    if (visible) {
      const src = value ?? DEFAULT_CUSTOM_REPEAT;
      const ref = new Date(referenceDateMs ?? Date.now());
      setFrequency(src.frequency);
      setIntervalText(String(Math.max(1, src.interval || 1)));
      setDaysOfWeek(src.daysOfWeek ?? []);
      setMonthlyMode(src.monthlyMode ?? 'each');
      setDaysOfMonth(
        src.daysOfMonth && src.daysOfMonth.length > 0
          ? src.daysOfMonth
          : [ref.getDate()]
      );
      setMonthsOfYear(
        src.monthsOfYear && src.monthsOfYear.length > 0
          ? src.monthsOfYear
          : [ref.getMonth() + 1]
      );
      setYearlyDaysEnabled(
        Boolean(src.frequency === 'yearly' && src.ordinal && src.dayType)
      );
      setOrdinal(src.ordinal ?? 1);
      setDayType(src.dayType ?? 'day');
    }
  }, [visible, value, referenceDateMs]);

  const parsedInterval = useMemo(() => {
    const digits = intervalText.replace(/[^0-9]/g, '');
    const n = parseInt(digits, 10);
    if (!Number.isFinite(n) || n < 1) return 1;
    return Math.min(999, n);
  }, [intervalText]);

  const draftConfig = useMemo<CustomRepeatConfig>(() => {
    const base: CustomRepeatConfig = {
      frequency,
      interval: parsedInterval,
    };
    if (frequency === 'weekly' && daysOfWeek.length > 0) {
      base.daysOfWeek = [...daysOfWeek].sort((a, b) => a - b);
    } else if (frequency === 'monthly') {
      base.monthlyMode = monthlyMode;
      if (monthlyMode === 'each') {
        base.daysOfMonth = [...daysOfMonth].sort((a, b) => a - b);
      } else {
        base.ordinal = ordinal;
        base.dayType = dayType;
      }
    } else if (frequency === 'yearly') {
      base.monthsOfYear = [...monthsOfYear].sort((a, b) => a - b);
      if (yearlyDaysEnabled) {
        base.ordinal = ordinal;
        base.dayType = dayType;
      }
    }
    return base;
  }, [
    frequency,
    parsedInterval,
    daysOfWeek,
    monthlyMode,
    daysOfMonth,
    monthsOfYear,
    yearlyDaysEnabled,
    ordinal,
    dayType,
  ]);

  const toggleDayOfWeek = (dayIdx: number) => {
    void Haptics.selectionAsync();
    setDaysOfWeek((prev) =>
      prev.includes(dayIdx)
        ? prev.filter((d) => d !== dayIdx)
        : [...prev, dayIdx].sort((a, b) => a - b)
    );
  };

  const toggleDayOfMonth = (day: number) => {
    void Haptics.selectionAsync();
    setDaysOfMonth((prev) => {
      if (prev.includes(day)) {
        // Keep at least one day selected (matches Apple Reminders)
        if (prev.length <= 1) return prev;
        return prev.filter((d) => d !== day);
      }
      return [...prev, day].sort((a, b) => a - b);
    });
  };

  const toggleMonthOfYear = (month: number) => {
    void Haptics.selectionAsync();
    setMonthsOfYear((prev) => {
      if (prev.includes(month)) {
        if (prev.length <= 1) return prev;
        return prev.filter((m) => m !== month);
      }
      return [...prev, month].sort((a, b) => a - b);
    });
  };

  const handleSave = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onSave(draftConfig);
    onClose();
  };

  const handleIntervalChange = (text: string) => {
    const cleaned = text.replace(/[^0-9]/g, '').slice(0, 3);
    setIntervalText(cleaned);
  };

  const pickFrequencyFallback = () => {
    const options = [...REPEAT_FREQUENCIES.map((f) => FREQUENCY_LABELS[f]), 'Cancel'];
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { title: 'Frequency', options, cancelButtonIndex: options.length - 1 },
        (idx) => {
          if (idx < REPEAT_FREQUENCIES.length) setFrequency(REPEAT_FREQUENCIES[idx]);
        }
      );
    }
  };

  const monthDaysGridEl = (
    <View style={styles.gridWrap}>
      {MONTH_DAYS_GRID.map((row, rIdx) => (
        <View
          key={rIdx}
          style={[
            styles.gridRow,
            rIdx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: gridHairline },
          ]}
        >
          {row.map((day, cIdx) => {
            const selected = day !== null && daysOfMonth.includes(day);
            return (
              <Pressable
                key={cIdx}
                disabled={day === null}
                onPress={() => day !== null && toggleDayOfMonth(day)}
                style={[
                  styles.dayCell,
                  cIdx > 0 && {
                    borderLeftWidth: StyleSheet.hairlineWidth,
                    borderLeftColor: gridHairline,
                  },
                  selected && { backgroundColor: accentBlue },
                ]}
              >
                {day !== null ? (
                  <Text
                    style={[
                      styles.gridCellText,
                      { color: selected ? '#FFFFFF' : primaryInk },
                    ]}
                  >
                    {day}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );

  const monthsGridEl = (
    <View style={styles.gridWrap}>
      {MONTHS_GRID.map((row, rIdx) => (
        <View
          key={rIdx}
          style={[
            styles.gridRow,
            rIdx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: gridHairline },
          ]}
        >
          {row.map((month, cIdx) => {
            const selected = monthsOfYear.includes(month);
            return (
              <Pressable
                key={month}
                onPress={() => toggleMonthOfYear(month)}
                style={[
                  styles.monthCell,
                  cIdx > 0 && {
                    borderLeftWidth: StyleSheet.hairlineWidth,
                    borderLeftColor: gridHairline,
                  },
                  selected && { backgroundColor: accentBlue },
                ]}
              >
                <Text
                  style={[
                    styles.gridCellText,
                    { color: selected ? '#FFFFFF' : primaryInk },
                  ]}
                >
                  {MONTH_SHORT[month - 1]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={[styles.container, { backgroundColor: bg }]}>
        {/* Header matching Apple Reminders Custom Repeat sheet */}
        <View style={[styles.header, { backgroundColor: bg }]}>
          <View style={styles.headerSide} />
          <Text style={[styles.headerTitle, { color: primaryInk }]}>Custom</Text>
          <View style={[styles.headerSide, styles.headerRight]}>
            <Pressable
              onPress={handleSave}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Done"
              style={({ pressed }) => [
                styles.doneBtn,
                { backgroundColor: accentBlue },
                pressed && { opacity: 0.75 },
              ]}
            >
              <AppIcon name="checkmark" size={18} color="#FFFFFF" weight="semibold" />
            </Pressable>
          </View>
        </View>

        {SwiftUI && SwiftUIModifiers ? (
          <SwiftUICustomRepeatList
            colorScheme={p.scheme}
            primaryInk={primaryInk}
            muted={muted}
            accentBlue={accentBlue}
            frequency={frequency}
            onChangeFrequency={(f) => {
              void Haptics.selectionAsync();
              setFrequency(f);
            }}
            intervalText={intervalText}
            onChangeIntervalText={handleIntervalChange}
            summary={describeCustomRepeat(draftConfig)}
            daysOfWeek={daysOfWeek}
            onToggleDay={toggleDayOfWeek}
            monthlyMode={monthlyMode}
            onChangeMonthlyMode={(mode) => {
              void Haptics.selectionAsync();
              setMonthlyMode(mode);
            }}
            monthDaysGrid={monthDaysGridEl}
            monthsGrid={monthsGridEl}
            yearlyDaysEnabled={yearlyDaysEnabled}
            onToggleYearlyDays={(v) => {
              void Haptics.selectionAsync();
              setYearlyDaysEnabled(v);
            }}
            ordinal={ordinal}
            onChangeOrdinal={(o) => {
              void Haptics.selectionAsync();
              setOrdinal(o);
            }}
            dayType={dayType}
            onChangeDayType={(dt) => {
              void Haptics.selectionAsync();
              setDayType(dt);
            }}
          />
        ) : (
          <KeyboardAvoidingView
            style={styles.flex}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <ScrollView
              contentContainerStyle={styles.fallbackScroll}
              keyboardShouldPersistTaps="handled"
            >
              <View
                style={[
                  styles.fallbackCard,
                  { backgroundColor: isDark ? '#2C2C2E' : '#FFFFFF' },
                ]}
              >
                <Pressable onPress={pickFrequencyFallback} style={styles.fallbackRow}>
                  <Text style={[styles.rowLabel, { color: primaryInk }]}>Frequency</Text>
                  <Text style={[styles.rowValue, { color: muted }]}>
                    {FREQUENCY_LABELS[frequency]}
                  </Text>
                </Pressable>
                <View style={[styles.divider, { backgroundColor: gridHairline }]} />
                <View style={styles.fallbackRow}>
                  <Text style={[styles.rowLabel, { color: primaryInk }]}>Every</Text>
                  <TextInput
                    value={intervalText}
                    onChangeText={handleIntervalChange}
                    keyboardType="number-pad"
                    selectTextOnFocus
                    style={[styles.intervalInput, { color: primaryInk }]}
                  />
                </View>
              </View>
              <Text style={[styles.footerText, { color: muted }]}>
                {describeCustomRepeat(draftConfig)}
              </Text>

              {frequency === 'monthly' && (
                <View
                  style={[
                    styles.fallbackCard,
                    { backgroundColor: isDark ? '#2C2C2E' : '#FFFFFF' },
                  ]}
                >
                  {monthDaysGridEl}
                </View>
              )}

              {frequency === 'yearly' && (
                <>
                  <View
                    style={[
                      styles.fallbackCard,
                      { backgroundColor: isDark ? '#2C2C2E' : '#FFFFFF' },
                    ]}
                  >
                    {monthsGridEl}
                  </View>
                  <View
                    style={[
                      styles.fallbackCard,
                      { backgroundColor: isDark ? '#2C2C2E' : '#FFFFFF' },
                    ]}
                  >
                    <View style={styles.fallbackRow}>
                      <Text style={[styles.rowLabel, { color: primaryInk }]}>
                        Days of Week
                      </Text>
                      <Switch
                        value={yearlyDaysEnabled}
                        onValueChange={setYearlyDaysEnabled}
                      />
                    </View>
                  </View>
                </>
              )}
            </ScrollView>
          </KeyboardAvoidingView>
        )}
      </View>
    </Modal>
  );
}

function SwiftUICustomRepeatList({
  colorScheme,
  primaryInk,
  muted,
  accentBlue,
  frequency,
  onChangeFrequency,
  intervalText,
  onChangeIntervalText,
  summary,
  daysOfWeek,
  onToggleDay,
  monthlyMode,
  onChangeMonthlyMode,
  monthDaysGrid,
  monthsGrid,
  yearlyDaysEnabled,
  onToggleYearlyDays,
  ordinal,
  onChangeOrdinal,
  dayType,
  onChangeDayType,
}: {
  colorScheme: 'light' | 'dark';
  primaryInk: string;
  muted: string;
  accentBlue: string;
  frequency: RepeatFrequency;
  onChangeFrequency: (f: RepeatFrequency) => void;
  intervalText: string;
  onChangeIntervalText: (t: string) => void;
  summary: string;
  daysOfWeek: number[];
  onToggleDay: (dayIdx: number) => void;
  monthlyMode: 'each' | 'onThe';
  onChangeMonthlyMode: (mode: 'each' | 'onThe') => void;
  monthDaysGrid: React.ReactElement;
  monthsGrid: React.ReactElement;
  yearlyDaysEnabled: boolean;
  onToggleYearlyDays: (v: boolean) => void;
  ordinal: RepeatOrdinal;
  onChangeOrdinal: (o: RepeatOrdinal) => void;
  dayType: RepeatDayOfWeekType;
  onChangeDayType: (dt: RepeatDayOfWeekType) => void;
}) {
  const {
    Host,
    HStack,
    Image,
    List,
    Picker,
    RNHostView,
    Section,
    Spacer,
    Text: SwiftUIText,
    TextField,
    Toggle,
    VStack,
    useNativeState,
  } = SwiftUI!;
  const {
    Animation,
    animation,
    contentShape,
    font,
    foregroundStyle,
    frame,
    keyboardType,
    labelsHidden,
    listRowInsets,
    listSectionMargins,
    listStyle,
    multilineTextAlignment,
    onTapGesture,
    padding,
    pickerStyle,
    scrollContentBackground,
    shapes,
    tag,
    tint,
  } = SwiftUIModifiers!;

  const intervalState = useNativeState(intervalText);

  useEffect(() => {
    if (intervalState.get() !== intervalText) {
      intervalState.set(intervalText);
    }
  }, [intervalText, intervalState]);

  const dualOrdinalWheel = (
    <HStack
      spacing={0}
      modifiers={[listRowInsets({ top: 0, bottom: 0, leading: 8, trailing: 8 })]}
    >
      <Picker
        selection={ordinal}
        onSelectionChange={(val) => {
          if (typeof val === 'number') onChangeOrdinal(val as RepeatOrdinal);
        }}
        modifiers={[pickerStyle('wheel'), labelsHidden(), frame({ height: 170 })]}
      >
        {ORDINAL_OPTIONS.map((opt) => (
          <SwiftUIText key={opt.value} modifiers={[tag(opt.value)]}>
            {opt.label}
          </SwiftUIText>
        ))}
      </Picker>
      <Picker
        selection={dayType}
        onSelectionChange={(val) => {
          if (typeof val === 'string') onChangeDayType(val as RepeatDayOfWeekType);
        }}
        modifiers={[pickerStyle('wheel'), labelsHidden(), frame({ height: 170 })]}
      >
        {DAY_TYPE_OPTIONS.map((opt) => (
          <SwiftUIText key={opt.value} modifiers={[tag(opt.value)]}>
            {opt.label}
          </SwiftUIText>
        ))}
      </Picker>
    </HStack>
  );

  return (
    <Host style={styles.flex} colorScheme={colorScheme}>
      <List
        modifiers={[
          listStyle('insetGrouped'),
          scrollContentBackground('hidden'),
          animation(Animation.easeInOut({ duration: 0.25 }), frequency === 'weekly'),
          animation(Animation.easeInOut({ duration: 0.25 }), frequency === 'monthly'),
          animation(Animation.easeInOut({ duration: 0.25 }), frequency === 'yearly'),
          animation(Animation.easeInOut({ duration: 0.25 }), monthlyMode === 'onThe'),
          animation(Animation.easeInOut({ duration: 0.25 }), yearlyDaysEnabled),
        ]}
      >
        <Section
          modifiers={[listSectionMargins({ edges: 'top', length: 8 })]}
          footer={
            <SwiftUIText
              modifiers={[
                font({ size: 13, weight: 'regular' }),
                foregroundStyle({ type: 'color', color: muted }),
              ]}
            >
              {summary}
            </SwiftUIText>
          }
        >
          {/* Frequency */}
          <HStack modifiers={[padding({ vertical: 3 })]}>
            <SwiftUIText
              modifiers={[
                font({ size: 17, weight: 'regular' }),
                foregroundStyle({ type: 'color', color: primaryInk }),
              ]}
            >
              Frequency
            </SwiftUIText>
            <Spacer />
            <Picker
              selection={frequency}
              onSelectionChange={(val) => onChangeFrequency(val as RepeatFrequency)}
              modifiers={[pickerStyle('menu'), labelsHidden(), tint(muted)]}
            >
              {REPEAT_FREQUENCIES.map((freq) => (
                <SwiftUIText key={freq} modifiers={[tag(freq)]}>
                  {FREQUENCY_LABELS[freq]}
                </SwiftUIText>
              ))}
            </Picker>
          </HStack>

          {/* Every N */}
          <HStack modifiers={[padding({ vertical: 3 })]}>
            <SwiftUIText
              modifiers={[
                font({ size: 17, weight: 'regular' }),
                foregroundStyle({ type: 'color', color: primaryInk }),
              ]}
            >
              Every
            </SwiftUIText>
            <Spacer />
            <TextField
              text={intervalState}
              placeholder="1"
              onTextChange={onChangeIntervalText}
              modifiers={[
                keyboardType('numeric'),
                multilineTextAlignment('trailing'),
                font({ size: 17, weight: 'regular' }),
                foregroundStyle({ type: 'color', color: primaryInk }),
                frame({ width: 72, alignment: 'trailing' }),
              ]}
            />
          </HStack>
        </Section>

        {/* Weekly: Days of Week */}
        {frequency === 'weekly' ? (
          <Section>
            {WEEKDAY_FULL.map((dayName, idx) => {
              const selected = daysOfWeek.includes(idx);
              return (
                <HStack
                  key={dayName}
                  modifiers={[
                    padding({ vertical: 3 }),
                    contentShape(shapes.rectangle()),
                    onTapGesture(() => onToggleDay(idx)),
                  ]}
                >
                  <SwiftUIText
                    modifiers={[
                      font({ size: 17, weight: 'regular' }),
                      foregroundStyle({ type: 'color', color: primaryInk }),
                    ]}
                  >
                    {dayName}
                  </SwiftUIText>
                  <Spacer />
                  {selected ? (
                    <Image
                      systemName="checkmark"
                      color={accentBlue}
                      modifiers={[font({ size: 16, weight: 'semibold' })]}
                    />
                  ) : null}
                </HStack>
              );
            })}
          </Section>
        ) : null}

        {/* Monthly: Each (1..31 grid) vs On the... (dual wheel picker) */}
        {frequency === 'monthly' ? (
          <Section>
            <HStack
              modifiers={[
                padding({ vertical: 3 }),
                contentShape(shapes.rectangle()),
                onTapGesture(() => onChangeMonthlyMode('each')),
              ]}
            >
              <SwiftUIText
                modifiers={[
                  font({ size: 17, weight: 'regular' }),
                  foregroundStyle({ type: 'color', color: primaryInk }),
                ]}
              >
                Each
              </SwiftUIText>
              <Spacer />
              {monthlyMode === 'each' ? (
                <Image
                  systemName="checkmark"
                  color={accentBlue}
                  modifiers={[font({ size: 16, weight: 'semibold' })]}
                />
              ) : null}
            </HStack>

            <HStack
              modifiers={[
                padding({ vertical: 3 }),
                contentShape(shapes.rectangle()),
                onTapGesture(() => onChangeMonthlyMode('onThe')),
              ]}
            >
              <SwiftUIText
                modifiers={[
                  font({ size: 17, weight: 'regular' }),
                  foregroundStyle({ type: 'color', color: primaryInk }),
                ]}
              >
                On the...
              </SwiftUIText>
              <Spacer />
              {monthlyMode === 'onThe' ? (
                <Image
                  systemName="checkmark"
                  color={accentBlue}
                  modifiers={[font({ size: 16, weight: 'semibold' })]}
                />
              ) : null}
            </HStack>

            {monthlyMode === 'each' ? (
              <VStack
                modifiers={[
                  listRowInsets({ top: 0, bottom: 0, leading: 0, trailing: 0 }),
                ]}
              >
                <RNHostView matchContents={{ vertical: true }}>
                  {monthDaysGrid}
                </RNHostView>
              </VStack>
            ) : (
              dualOrdinalWheel
            )}
          </Section>
        ) : null}

        {/* Yearly: 4x3 Month Grid + Days of Week toggle with dual wheel picker */}
        {frequency === 'yearly' ? (
          <>
            <Section>
              <VStack
                modifiers={[
                  listRowInsets({ top: 0, bottom: 0, leading: 0, trailing: 0 }),
                ]}
              >
                <RNHostView matchContents={{ vertical: true }}>
                  {monthsGrid}
                </RNHostView>
              </VStack>
            </Section>

            <Section>
              <HStack modifiers={[padding({ vertical: 3 })]}>
                <SwiftUIText
                  modifiers={[
                    font({ size: 17, weight: 'regular' }),
                    foregroundStyle({ type: 'color', color: primaryInk }),
                  ]}
                >
                  Days of Week
                </SwiftUIText>
                <Spacer />
                <Toggle
                  isOn={yearlyDaysEnabled}
                  onIsOnChange={onToggleYearlyDays}
                  modifiers={[labelsHidden()]}
                />
              </HStack>

              {yearlyDaysEnabled ? dualOrdinalWheel : null}
            </Section>
          </>
        ) : null}
      </List>
    </Host>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 12,
  },
  headerSide: {
    width: 44,
  },
  headerRight: {
    alignItems: 'flex-end',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '600',
  },
  doneBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridWrap: {
    width: '100%',
  },
  gridRow: {
    flexDirection: 'row',
    width: '100%',
  },
  dayCell: {
    flex: 1,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthCell: {
    flex: 1,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridCellText: {
    fontSize: 17,
    fontWeight: '400',
    fontVariant: ['tabular-nums'],
  },
  fallbackScroll: {
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 16,
  },
  fallbackCard: {
    borderRadius: 24,
    overflow: 'hidden',
  },
  fallbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 54,
    paddingHorizontal: 16,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 16,
  },
  rowLabel: { fontSize: 17 },
  rowValue: { fontSize: 17 },
  intervalInput: {
    fontSize: 17,
    textAlign: 'right',
    minWidth: 48,
    padding: 0,
  },
  footerText: {
    fontSize: 13,
    paddingHorizontal: 16,
  },
});
