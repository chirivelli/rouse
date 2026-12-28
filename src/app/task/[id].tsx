import RNDateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { Picker as RNPicker } from '@react-native-picker/picker';
import { requireOptionalNativeModule } from 'expo-modules-core';
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActionSheetIOS,
  Alert,
  KeyboardAvoidingView,
  LayoutAnimation,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { AppIcon, resolveIconName } from '../../components/AppIcon';
import { CustomRepeatModal } from '../../components/CustomRepeatModal';
import { DEFAULT_LIST_ICON, ListIcon } from '../../components/ListIcon';
import { ListPickerModal } from '../../components/ListPickerModal';
import { useLists, useTaskActions, useTaskData } from '../../store/taskStore';
import { usePalette } from '../../theme/theme';
import {
  INITIAL_TASK_SNOOZE_MINUTES,
  type AlertMode,
  type CustomRepeatConfig,
  type RepeatRule,
} from '../../types/task';
import { dueToTimestamp, splitDueTimestamp } from '../../utils/due';
import {
  DEFAULT_CUSTOM_REPEAT,
  formatRepeatLabel,
  PRESET_REPEAT_RULES,
  REPEAT_RULE_LABELS,
} from '../../utils/repeat';
import { formatTimeShort } from '../../utils/smartTimeParser';

const HAS_SWIFT_UI =
  Platform.OS === 'ios' && Boolean(requireOptionalNativeModule('ExpoUI'));

const SwiftUI = HAS_SWIFT_UI
  ? (require('@expo/ui/swift-ui') as typeof import('@expo/ui/swift-ui'))
  : null;
const SwiftUIModifiers = HAS_SWIFT_UI
  ? (require('@expo/ui/swift-ui/modifiers') as typeof import('@expo/ui/swift-ui/modifiers'))
  : null;

const SNOOZE_MINUTES_RANGE = Array.from({ length: 60 }, (_, i) => i + 1);

function formatDateSubtitle(timestampMs: number): string {
  const d = new Date(timestampMs);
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
  });
}

function defaultTimestamp(withTime: boolean): number {
  const d = new Date();
  if (withTime) {
    d.setMinutes(0, 0, 0);
    d.setHours(d.getHours() + 1);
  } else {
    d.setHours(9, 0, 0, 0);
  }
  return d.getTime();
}

export default function TaskDetailScreen() {
  const { id, action } = useLocalSearchParams<{ id: string; action?: string }>();
  const p = usePalette();
  const isDark = p.scheme === 'dark';

  const { tasksById, loaded } = useTaskData();
  const { lists, listsById } = useLists();
  const { updateTask, deleteTask, toggleComplete, snoozeTask } = useTaskActions();

  const task = id ? tasksById.get(id) : undefined;

  const [title, setTitle] = useState(task?.title ?? '');
  const [notes, setNotes] = useState(task?.notes ?? '');
  const initialDueMs =
    task?.snoozedUntil ??
    dueToTimestamp(task?.dueDate, task?.dueTime) ??
    (action === 'reschedule' ? Date.now() : undefined);
  const [dueAt, setDueAt] = useState<number | undefined>(initialDueMs);
  const [hasTime, setHasTime] = useState<boolean>(
    task?.snoozedUntil
      ? true
      : task?.dueDate
        ? Boolean(task.dueTime)
        : action === 'reschedule'
  );
  const [urgent, setUrgent] = useState<boolean>(task?.alertMode === 'alarm');
  const [snoozeMinutes, setSnoozeMinutes] = useState<number>(
    task?.snoozeMinutes ?? INITIAL_TASK_SNOOZE_MINUTES
  );
  const [repeat, setRepeat] = useState<RepeatRule | undefined>(task?.repeat);
  const [repeatCustom, setRepeatCustom] = useState<CustomRepeatConfig | undefined>(
    task?.repeatCustom
  );
  const [repeatEndAt, setRepeatEndAt] = useState<number | undefined>(task?.repeatEndAt);
  const [customRepeatOpen, setCustomRepeatOpen] = useState(false);
  const [listPickerOpen, setListPickerOpen] = useState(false);
  const [listId, setListId] = useState<string | undefined>(task?.listId);

  const [openPicker, setOpenPicker] = useState<
    'date' | 'time' | 'snooze' | 'endRepeat' | 'none'
  >(action === 'reschedule' ? 'time' : 'none');

  const hydratedId = useRef<string | null>(null);

  useEffect(() => {
    if (task && hydratedId.current !== task.id) {
      hydratedId.current = task.id;
      setTitle(task.title);
      setNotes(task.notes ?? '');
      setDueAt(
        task.snoozedUntil ??
          dueToTimestamp(task.dueDate, task.dueTime) ??
          (action === 'reschedule' ? Date.now() : undefined)
      );
      setHasTime(
        task.snoozedUntil
          ? true
          : task.dueDate
            ? Boolean(task.dueTime)
            : action === 'reschedule'
      );
      setUrgent(task.alertMode === 'alarm');
      setSnoozeMinutes(task.snoozeMinutes);
      setRepeat(task.repeat);
      setRepeatCustom(task.repeatCustom);
      setRepeatEndAt(task.repeatEndAt);
      setListId(task.listId);
    }
  }, [task, action]);

  const handledComplete = useRef(false);
  useEffect(() => {
    if (!loaded) return;
    if (!task) {
      if (router.canGoBack()) router.back();
      else router.replace('/');
      return;
    }

    if (action === 'complete' && !handledComplete.current) {
      handledComplete.current = true;
      void (async () => {
        if (!task.completedAt) {
          await toggleComplete(task.id);
        }
        if (router.canGoBack()) router.back();
        else router.replace('/');
      })();
    }
  }, [loaded, task, action, toggleComplete]);

  const goBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, []);

  const handleSave = useCallback(async () => {
    if (!task || !title.trim()) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const alertMode: AlertMode = dueAt
      ? urgent
        ? 'alarm'
        : 'notification'
      : 'none';
    const dueSchedule = dueAt !== undefined ? splitDueTimestamp(dueAt, hasTime) : undefined;
    await updateTask(task.id, {
      title: title.trim(),
      notes: notes.trim() || undefined,
      dueDate: dueSchedule?.dueDate,
      dueTime: dueSchedule?.dueTime,
      repeat: dueAt ? repeat : undefined,
      repeatCustom: dueAt && repeat === 'custom' ? (repeatCustom ?? DEFAULT_CUSTOM_REPEAT) : undefined,
      repeatEndAt: dueAt && repeat ? repeatEndAt : undefined,
      alertMode,
      snoozeMinutes,
      listId,
    });
    goBack();
  }, [
    task,
    title,
    notes,
    dueAt,
    hasTime,
    repeat,
    repeatCustom,
    repeatEndAt,
    urgent,
    snoozeMinutes,
    listId,
    updateTask,
    goBack,
  ]);

  const handleToggleDate = useCallback((enabled: boolean) => {
    void Haptics.selectionAsync();
    if (!SwiftUI) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    if (enabled) {
      setDueAt(defaultTimestamp(false));
      setHasTime(false);
      setOpenPicker('date');
    } else {
      setDueAt(undefined);
      setHasTime(false);
      setUrgent(false);
      setRepeat(undefined);
      setRepeatCustom(undefined);
      setRepeatEndAt(undefined);
      setOpenPicker('none');
    }
  }, []);

  const handleToggleTime = useCallback(
    (enabled: boolean) => {
      void Haptics.selectionAsync();
      if (!SwiftUI) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      if (enabled) {
        if (dueAt === undefined) {
          setDueAt(defaultTimestamp(true));
        } else {
          const d = new Date(dueAt);
          const nextHour = new Date();
          d.setHours(nextHour.getHours() + 1, 0, 0, 0);
          setDueAt(d.getTime());
        }
        setHasTime(true);
        setOpenPicker('time');
      } else {
        setHasTime(false);
        setOpenPicker((prev) => (prev === 'time' ? 'none' : prev));
      }
    },
    [dueAt]
  );

  const handleToggleUrgent = useCallback(
    (enabled: boolean) => {
      void Haptics.selectionAsync();
      if (!SwiftUI) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setUrgent(enabled);
      if (enabled && dueAt === undefined) {
        setDueAt(defaultTimestamp(true));
        setHasTime(true);
      }
      if (!enabled) {
        setOpenPicker((prev) => (prev === 'snooze' ? 'none' : prev));
      }
    },
    [dueAt]
  );

  const handleDateValue = useCallback(
    (selected: Date) => {
      const base = new Date(dueAt ?? defaultTimestamp(hasTime));
      base.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
      setDueAt(base.getTime());
    },
    [dueAt, hasTime]
  );

  const handleTimeValue = useCallback(
    (selected: Date) => {
      const base = new Date(dueAt ?? defaultTimestamp(true));
      base.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
      setDueAt(base.getTime());
    },
    [dueAt]
  );

  const handleSnoozeNow = useCallback(async () => {
    if (!task) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await snoozeTask(task.id, snoozeMinutes);
    goBack();
  }, [task, snoozeMinutes, snoozeTask, goBack]);

  const handleDelete = useCallback(() => {
    if (!task) return;
    Alert.alert(
      'Delete Reminder?',
      'It will be moved to Deleted and any scheduled alert will be cancelled.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteTask(task.id);
            goBack();
          },
        },
      ]
    );
  }, [task, deleteTask, goBack]);

  const handleSelectRepeat = useCallback((next: RepeatRule | undefined) => {
    void Haptics.selectionAsync();
    setRepeat(next);
    if (!next) {
      setRepeatCustom(undefined);
      setRepeatEndAt(undefined);
      setOpenPicker((prev) => (prev === 'endRepeat' ? 'none' : prev));
    } else if (next === 'custom') {
      setRepeatCustom((prev) => prev ?? DEFAULT_CUSTOM_REPEAT);
    }
  }, []);

  const handleSelectEndRepeat = useCallback(
    (mode: 'never' | 'onDate') => {
      void Haptics.selectionAsync();
      if (mode === 'never') {
        setRepeatEndAt(undefined);
        setOpenPicker((prev) => (prev === 'endRepeat' ? 'none' : prev));
      } else {
        const base = new Date(dueAt ?? Date.now());
        base.setMonth(base.getMonth() + 1);
        setRepeatEndAt((prev) => prev ?? base.getTime());
        setOpenPicker('endRepeat');
      }
    },
    [dueAt]
  );

  if (!task || action === 'complete') return null;

  const hasDate = dueAt !== undefined;
  const timeEnabled = hasDate && hasTime;
  const activeDate = new Date(dueAt ?? defaultTimestamp(true));
  const selectedList = listId ? listsById.get(listId) : undefined;
  const accentBlue = isDark ? '#0A84FF' : '#007AFF';

  const toolbar = (
    <>
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button
          icon="xmark"
          accessibilityLabel="Close"
          onPress={() => {
            void Haptics.selectionAsync();
            goBack();
          }}
        />
      </Stack.Toolbar>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon="checkmark"
          variant="prominent"
          separateBackground
          accessibilityLabel="Done"
          disabled={!title.trim()}
          onPress={() => void handleSave()}
        />
      </Stack.Toolbar>
    </>
  );

  const customRepeatModal = (
    <CustomRepeatModal
      visible={customRepeatOpen}
      value={repeatCustom ?? DEFAULT_CUSTOM_REPEAT}
      referenceDateMs={dueAt}
      onClose={() => setCustomRepeatOpen(false)}
      onSave={(cfg) => {
        setRepeat('custom');
        setRepeatCustom(cfg);
      }}
    />
  );

  const listPickerModal = (
    <ListPickerModal
      visible={listPickerOpen}
      lists={lists}
      selectedListId={listId}
      onSelect={setListId}
      onClose={() => setListPickerOpen(false)}
    />
  );

  if (SwiftUI && SwiftUIModifiers) {
    return (
      <View style={[styles.root, { backgroundColor: isDark ? '#151517' : '#F2F2F7' }]}>
        {toolbar}
        <SwiftUITaskDetailsForm
          colorScheme={p.scheme}
          accentBlue={accentBlue}
          title={title}
          notes={notes}
          onChangeTitle={setTitle}
          onChangeNotes={setNotes}
          hasDate={hasDate}
          timeEnabled={timeEnabled}
          urgent={urgent}
          dueAt={dueAt}
          activeDate={activeDate}
          snoozeMinutes={snoozeMinutes}
          onChangeSnoozeMinutes={setSnoozeMinutes}
          repeat={repeat}
          repeatCustom={repeatCustom}
          repeatEndAt={repeatEndAt}
          onSelectRepeat={handleSelectRepeat}
          onOpenCustomRepeat={() => setCustomRepeatOpen(true)}
          onSelectEndRepeat={handleSelectEndRepeat}
          onChangeRepeatEndAt={setRepeatEndAt}
          onOpenListPicker={() => setListPickerOpen(true)}
          selectedList={selectedList}
          openPicker={openPicker}
          onChangeOpenPicker={setOpenPicker}
          onToggleDate={handleToggleDate}
          onToggleTime={handleToggleTime}
          onToggleUrgent={handleToggleUrgent}
          onDateChange={handleDateValue}
          onTimeChange={handleTimeValue}
          completed={Boolean(task.completedAt)}
          onSnoozeNow={() => void handleSnoozeNow()}
          onDelete={handleDelete}
        />
        {customRepeatModal}
        {listPickerModal}
      </View>
    );
  }

  return (
    <>
      <FallbackTaskDetails
        isDark={isDark}
        colorScheme={p.scheme}
        accentBlue={accentBlue}
        toolbar={toolbar}
        title={title}
        notes={notes}
        onChangeTitle={setTitle}
        onChangeNotes={setNotes}
        hasDate={hasDate}
        timeEnabled={timeEnabled}
        urgent={urgent}
        dueAt={dueAt}
        activeDate={activeDate}
        snoozeMinutes={snoozeMinutes}
        onChangeSnoozeMinutes={setSnoozeMinutes}
        repeat={repeat}
        repeatCustom={repeatCustom}
        repeatEndAt={repeatEndAt}
        onSelectRepeat={handleSelectRepeat}
        onOpenCustomRepeat={() => setCustomRepeatOpen(true)}
        onSelectEndRepeat={handleSelectEndRepeat}
        onChangeRepeatEndAt={setRepeatEndAt}
        onOpenListPicker={() => setListPickerOpen(true)}
        selectedList={selectedList}
        openPicker={openPicker}
        onChangeOpenPicker={setOpenPicker}
        onToggleDate={handleToggleDate}
        onToggleTime={handleToggleTime}
        onToggleUrgent={handleToggleUrgent}
        onDateChange={handleDateValue}
        onTimeChange={handleTimeValue}
        completed={Boolean(task.completedAt)}
        onSnoozeNow={() => void handleSnoozeNow()}
        onDelete={handleDelete}
      />
      {customRepeatModal}
      {listPickerModal}
    </>
  );
}

interface DetailsViewProps {
  colorScheme: 'light' | 'dark';
  accentBlue: string;
  title: string;
  notes: string;
  onChangeTitle: (v: string) => void;
  onChangeNotes: (v: string) => void;
  hasDate: boolean;
  timeEnabled: boolean;
  urgent: boolean;
  dueAt: number | undefined;
  activeDate: Date;
  snoozeMinutes: number;
  onChangeSnoozeMinutes: (v: number) => void;
  repeat: RepeatRule | undefined;
  repeatCustom: CustomRepeatConfig | undefined;
  repeatEndAt: number | undefined;
  onSelectRepeat: (v: RepeatRule | undefined) => void;
  onOpenCustomRepeat: () => void;
  onSelectEndRepeat: (mode: 'never' | 'onDate') => void;
  onChangeRepeatEndAt: (ms: number) => void;
  onOpenListPicker: () => void;
  selectedList: { id: string; name: string; icon?: string; color?: string } | undefined;
  openPicker: 'date' | 'time' | 'snooze' | 'endRepeat' | 'none';
  onChangeOpenPicker: React.Dispatch<
    React.SetStateAction<'date' | 'time' | 'snooze' | 'endRepeat' | 'none'>
  >;
  onToggleDate: (v: boolean) => void;
  onToggleTime: (v: boolean) => void;
  onToggleUrgent: (v: boolean) => void;
  onDateChange: (d: Date) => void;
  onTimeChange: (d: Date) => void;
  completed: boolean;
  onSnoozeNow: () => void;
  onDelete: () => void;
}

/**
 * Native SwiftUI `List` (`insetGrouped`) Details form with smooth native row
 * animations, graphical `DatePicker`, wheel time `DatePicker`, and a 1–60 min
 * wheel `Picker` for Snooze.
 */
function SwiftUITaskDetailsForm(props: DetailsViewProps) {
  const {
    Button,
    DatePicker,
    Divider,
    Host,
    HStack,
    Image,
    List,
    Menu,
    Picker,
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
    background,
    clipShape,
    contentShape,
    datePickerStyle,
    font,
    foregroundStyle,
    frame,
    headerProminence,
    labelsHidden,
    listRowInsets,
    listSectionMargins,
    listSectionSpacing,
    listStyle,
    onTapGesture,
    padding,
    pickerStyle,
    shapes,
    tag,
    tint,
  } = SwiftUIModifiers!;

  const titleState = useNativeState(props.title);
  const notesState = useNativeState(props.notes);

  const syncedRef = useRef(false);
  useEffect(() => {
    if (!syncedRef.current && (props.title || props.notes)) {
      syncedRef.current = true;
      titleState.set(props.title);
      notesState.set(props.notes);
    }
  }, [props.title, props.notes, titleState, notesState]);

  const isDark = props.colorScheme === 'dark';
  const iconMuted = isDark ? '#98989F' : '#8E8E93';
  const headerColor = isDark ? '#98989F' : '#6E6E73';
  const primaryInk = isDark ? '#FFFFFF' : '#000000';
  const destructiveRed = isDark ? '#FF453A' : '#FF3B30';

  const showDatePicker = props.hasDate && props.openPicker === 'date';
  const showTimePicker = props.timeEnabled && props.openPicker === 'time';
  const showSnoozePicker = props.urgent && props.openPicker === 'snooze';
  const showEndRepeatPicker =
    props.hasDate &&
    Boolean(props.repeat) &&
    props.repeatEndAt !== undefined &&
    props.openPicker === 'endRepeat';

  const singleRowInsets = listRowInsets({ top: 10, bottom: 10, leading: 20, trailing: 20 });
  const twoLineRowInsets = listRowInsets({ top: 12, bottom: 12, leading: 20, trailing: 20 });
  const pickerRowInsets = listRowInsets({ top: 4, bottom: 8, leading: 12, trailing: 12 });

  return (
    <Host style={styles.root} colorScheme={props.colorScheme}>
      <List
        modifiers={[
          listStyle('insetGrouped'),
          listSectionSpacing(18),
          animation(Animation.easeInOut({ duration: 0.25 }), showDatePicker),
          animation(Animation.easeInOut({ duration: 0.25 }), showTimePicker),
          animation(Animation.easeInOut({ duration: 0.25 }), showSnoozePicker),
          animation(Animation.easeInOut({ duration: 0.25 }), showEndRepeatPicker),
          animation(Animation.easeInOut({ duration: 0.25 }), props.hasDate),
          animation(Animation.easeInOut({ duration: 0.25 }), props.timeEnabled),
          animation(Animation.easeInOut({ duration: 0.25 }), props.urgent),
          animation(Animation.easeInOut({ duration: 0.25 }), Boolean(props.repeat)),
        ]}
      >
        {/* Title & Notes */}
        <Section modifiers={[listSectionMargins({ edges: 'top', length: 6 })]}>
          <VStack
            alignment="leading"
            spacing={20}
            modifiers={[
              listRowInsets({ top: 18, bottom: 18, leading: 20, trailing: 20 }),
            ]}
          >
            <TextField
              text={titleState}
              placeholder="Title"
              axis="vertical"
              onTextChange={props.onChangeTitle}
              modifiers={[
                font({ size: 26, weight: 'medium' }),
                foregroundStyle({ type: 'color', color: primaryInk }),
              ]}
            />
            <TextField
              text={notesState}
              placeholder="Notes"
              axis="vertical"
              onTextChange={props.onChangeNotes}
              modifiers={[
                font({ size: 17, weight: 'regular' }),
                foregroundStyle({ type: 'color', color: primaryInk }),
              ]}
            />
          </VStack>
        </Section>

        {/* Date & Time */}
        <Section
          modifiers={[headerProminence('increased')]}
          header={
            <SwiftUIText
              modifiers={[
                font({ size: 17, weight: 'semibold' }),
                foregroundStyle({ type: 'color', color: headerColor }),
              ]}
            >
              Date & Time
            </SwiftUIText>
          }
          footer={
            <SwiftUIText
              modifiers={[
                font({ size: 13, weight: 'regular' }),
                foregroundStyle({ type: 'color', color: headerColor }),
              ]}
            >
              {props.urgent
                ? 'Alarms will activate even when a Focus is on or your device is muted.'
                : 'Mark this reminder as urgent to set an alarm.'}
            </SwiftUIText>
          }
        >
          {/* Date Row */}
          <HStack
            spacing={14}
            modifiers={[props.hasDate ? twoLineRowInsets : singleRowInsets]}
          >
            <HStack
              spacing={14}
              modifiers={[
                contentShape(shapes.rectangle()),
                onTapGesture(() => {
                  if (!props.hasDate) return;
                  void Haptics.selectionAsync();
                  props.onChangeOpenPicker((prev) => (prev === 'date' ? 'none' : 'date'));
                }),
              ]}
            >
              <Image
                systemName="calendar"
                color={iconMuted}
                modifiers={[
                  font({ size: 18, weight: 'regular' }),
                  frame({ width: 28, alignment: 'center' }),
                ]}
              />
              <VStack alignment="leading" spacing={2}>
                <SwiftUIText
                  modifiers={[
                    font({ size: 17, weight: 'regular' }),
                    foregroundStyle({ type: 'color', color: primaryInk }),
                  ]}
                >
                  Date
                </SwiftUIText>
                {props.hasDate && props.dueAt !== undefined ? (
                  <SwiftUIText
                    modifiers={[
                      font({ size: 14, weight: 'regular' }),
                      foregroundStyle({ type: 'color', color: props.accentBlue }),
                    ]}
                  >
                    {formatDateSubtitle(props.dueAt)}
                  </SwiftUIText>
                ) : null}
              </VStack>
              <Spacer />
            </HStack>
            <Toggle
              isOn={props.hasDate}
              onIsOnChange={props.onToggleDate}
              modifiers={[labelsHidden()]}
            />
          </HStack>

          {showDatePicker ? (
            <DatePicker
              selection={props.activeDate}
              displayedComponents={['date']}
              onDateChange={props.onDateChange}
              modifiers={[
                datePickerStyle('graphical'),
                labelsHidden(),
                tint(props.accentBlue),
                pickerRowInsets,
              ]}
            />
          ) : null}

          {/* Time Row */}
          <HStack
            spacing={14}
            modifiers={[props.timeEnabled ? twoLineRowInsets : singleRowInsets]}
          >
            <HStack
              spacing={14}
              modifiers={[
                contentShape(shapes.rectangle()),
                onTapGesture(() => {
                  if (!props.timeEnabled) return;
                  void Haptics.selectionAsync();
                  props.onChangeOpenPicker((prev) => (prev === 'time' ? 'none' : 'time'));
                }),
              ]}
            >
              <Image
                systemName="clock"
                color={iconMuted}
                modifiers={[
                  font({ size: 18, weight: 'regular' }),
                  frame({ width: 28, alignment: 'center' }),
                ]}
              />
              <VStack alignment="leading" spacing={2}>
                <SwiftUIText
                  modifiers={[
                    font({ size: 17, weight: 'regular' }),
                    foregroundStyle({ type: 'color', color: primaryInk }),
                  ]}
                >
                  Time
                </SwiftUIText>
                {props.timeEnabled && props.dueAt !== undefined ? (
                  <SwiftUIText
                    modifiers={[
                      font({ size: 14, weight: 'regular' }),
                      foregroundStyle({ type: 'color', color: props.accentBlue }),
                    ]}
                  >
                    {formatTimeShort(props.dueAt)}
                  </SwiftUIText>
                ) : null}
              </VStack>
              <Spacer />
            </HStack>
            <Toggle
              isOn={props.timeEnabled}
              onIsOnChange={props.onToggleTime}
              modifiers={[labelsHidden()]}
            />
          </HStack>

          {showTimePicker ? (
            <DatePicker
              selection={props.activeDate}
              displayedComponents={['hourAndMinute']}
              onDateChange={props.onTimeChange}
              modifiers={[datePickerStyle('wheel'), labelsHidden(), pickerRowInsets]}
            />
          ) : null}

          {/* Urgent Row */}
          <HStack spacing={14} modifiers={[singleRowInsets]}>
            <Image
              systemName="alarm.waves.left.and.right"
              color={iconMuted}
              modifiers={[
                font({ size: 18, weight: 'regular' }),
                frame({ width: 28, alignment: 'center' }),
              ]}
            />
            <SwiftUIText
              modifiers={[
                font({ size: 17, weight: 'regular' }),
                foregroundStyle({ type: 'color', color: primaryInk }),
              ]}
            >
              Urgent
            </SwiftUIText>
            <Spacer />
            <Toggle
              isOn={props.urgent}
              onIsOnChange={props.onToggleUrgent}
              modifiers={[labelsHidden()]}
            />
          </HStack>

          {/* Snooze Duration Row + Wheel Time Picker (when Urgent is ON) */}
          {props.urgent ? (
            <HStack
              spacing={14}
              modifiers={[
                singleRowInsets,
                contentShape(shapes.rectangle()),
                onTapGesture(() => {
                  void Haptics.selectionAsync();
                  props.onChangeOpenPicker((prev) =>
                    prev === 'snooze' ? 'none' : 'snooze'
                  );
                }),
              ]}
            >
              <Image
                systemName="zzz"
                color={iconMuted}
                modifiers={[
                  font({ size: 18, weight: 'regular' }),
                  frame({ width: 28, alignment: 'center' }),
                ]}
              />
              <SwiftUIText
                modifiers={[
                  font({ size: 17, weight: 'regular' }),
                  foregroundStyle({ type: 'color', color: primaryInk }),
                ]}
              >
                Snooze
              </SwiftUIText>
              <Spacer />
              <SwiftUIText
                modifiers={[
                  font({ size: 17, weight: 'regular' }),
                  foregroundStyle({
                    type: 'color',
                    color: showSnoozePicker ? props.accentBlue : iconMuted,
                  }),
                ]}
              >
                {props.snoozeMinutes} min
              </SwiftUIText>
            </HStack>
          ) : null}

          {showSnoozePicker ? (
            <Picker
              selection={props.snoozeMinutes}
              onSelectionChange={(val) => {
                if (typeof val === 'number') {
                  void Haptics.selectionAsync();
                  props.onChangeSnoozeMinutes(val);
                }
              }}
              modifiers={[
                pickerStyle('wheel'),
                labelsHidden(),
                frame({ height: 150 }),
                pickerRowInsets,
              ]}
            >
              {SNOOZE_MINUTES_RANGE.map((mins) => (
                <SwiftUIText key={mins} modifiers={[tag(mins)]}>
                  {`${mins} min`}
                </SwiftUIText>
              ))}
            </Picker>
          ) : null}
        </Section>

        {/* Separate Repeat Card (matching Reminders layout) */}
        {props.hasDate ? (
          <Section>
            {/* Repeat Row */}
            <HStack spacing={14} modifiers={[singleRowInsets]}>
              <Image
                systemName="repeat"
                color={iconMuted}
                modifiers={[
                  font({ size: 18, weight: 'regular' }),
                  frame({ width: 28, alignment: 'center' }),
                ]}
              />
                <SwiftUIText
                  modifiers={[
                    font({ size: 17, weight: 'regular' }),
                    foregroundStyle({ type: 'color', color: primaryInk }),
                  ]}
                >
                  Repeat
                </SwiftUIText>
                <Spacer />
                <Menu
                  label={
                    <HStack spacing={5}>
                      <SwiftUIText
                        modifiers={[
                          font({ size: 17, weight: 'regular' }),
                          foregroundStyle({ type: 'color', color: iconMuted }),
                        ]}
                      >
                        {props.repeat ? REPEAT_RULE_LABELS[props.repeat] : 'Never'}
                      </SwiftUIText>
                      <Image
                        systemName="chevron.up.chevron.down"
                        color={iconMuted}
                        modifiers={[font({ size: 12, weight: 'semibold' })]}
                      />
                    </HStack>
                  }
                >
                  <Toggle
                    isOn={!props.repeat}
                    label="Never"
                    onIsOnChange={() => props.onSelectRepeat(undefined)}
                  />
                  <Divider />
                  {PRESET_REPEAT_RULES.map((rule) => (
                    <Toggle
                      key={rule}
                      isOn={props.repeat === rule}
                      label={REPEAT_RULE_LABELS[rule]}
                      onIsOnChange={() => props.onSelectRepeat(rule)}
                    />
                  ))}
                  <Divider />
                  <Toggle
                    isOn={props.repeat === 'custom'}
                    label="Custom"
                    onIsOnChange={() => props.onSelectRepeat('custom')}
                  />
                </Menu>
              </HStack>

            {/* Custom Repeat summary row (matching Reminders) */}
            {props.hasDate && props.repeat === 'custom' ? (
              <HStack
                modifiers={[
                  singleRowInsets,
                  contentShape(shapes.rectangle()),
                  onTapGesture(() => {
                    void Haptics.selectionAsync();
                    props.onOpenCustomRepeat();
                  }),
                ]}
              >
                <SwiftUIText
                  modifiers={[
                    font({ size: 17, weight: 'regular' }),
                    foregroundStyle({ type: 'color', color: iconMuted }),
                  ]}
                >
                  {formatRepeatLabel('custom', props.repeatCustom)}
                </SwiftUIText>
                <Spacer />
                <Image
                  systemName="chevron.right"
                  color={iconMuted}
                  modifiers={[font({ size: 13, weight: 'semibold' })]}
                />
              </HStack>
            ) : null}

            {/* End Repeat Row (when any Repeat is active) */}
            {props.hasDate && props.repeat ? (
              <HStack
                spacing={14}
                modifiers={[
                  props.repeatEndAt !== undefined ? twoLineRowInsets : singleRowInsets,
                ]}
              >
                <HStack
                  spacing={14}
                  modifiers={[
                    contentShape(shapes.rectangle()),
                    onTapGesture(() => {
                      if (props.repeatEndAt === undefined) return;
                      void Haptics.selectionAsync();
                      props.onChangeOpenPicker((prev) =>
                        prev === 'endRepeat' ? 'none' : 'endRepeat'
                      );
                    }),
                  ]}
                >
                  <Image
                    systemName="repeat"
                    color={iconMuted}
                    modifiers={[
                      font({ size: 18, weight: 'regular' }),
                      frame({ width: 28, alignment: 'center' }),
                    ]}
                  />
                  <VStack alignment="leading" spacing={2}>
                    <SwiftUIText
                      modifiers={[
                        font({ size: 17, weight: 'regular' }),
                        foregroundStyle({ type: 'color', color: primaryInk }),
                      ]}
                    >
                      End Repeat
                    </SwiftUIText>
                    {props.repeatEndAt !== undefined ? (
                      <SwiftUIText
                        modifiers={[
                          font({ size: 14, weight: 'regular' }),
                          foregroundStyle({ type: 'color', color: props.accentBlue }),
                        ]}
                      >
                        {formatDateSubtitle(props.repeatEndAt)}
                      </SwiftUIText>
                    ) : null}
                  </VStack>
                  <Spacer />
                </HStack>
                <Menu
                  label={
                    <HStack spacing={5}>
                      <SwiftUIText
                        modifiers={[
                          font({ size: 17, weight: 'regular' }),
                          foregroundStyle({ type: 'color', color: iconMuted }),
                        ]}
                      >
                        {props.repeatEndAt !== undefined ? 'On Date' : 'Never'}
                      </SwiftUIText>
                      <Image
                        systemName="chevron.up.chevron.down"
                        color={iconMuted}
                        modifiers={[font({ size: 12, weight: 'semibold' })]}
                      />
                    </HStack>
                  }
                >
                  <Toggle
                    isOn={props.repeatEndAt === undefined}
                    label="Never"
                    onIsOnChange={() => props.onSelectEndRepeat('never')}
                  />
                  <Toggle
                    isOn={props.repeatEndAt !== undefined}
                    label="On Date"
                    onIsOnChange={() => props.onSelectEndRepeat('onDate')}
                  />
                </Menu>
              </HStack>
            ) : null}

            {showEndRepeatPicker && props.repeatEndAt !== undefined ? (
              <DatePicker
                selection={new Date(props.repeatEndAt)}
                displayedComponents={['date']}
                onDateChange={(d) => props.onChangeRepeatEndAt(d.getTime())}
                modifiers={[
                  datePickerStyle('graphical'),
                  labelsHidden(),
                  tint(props.accentBlue),
                  pickerRowInsets,
                ]}
              />
            ) : null}
          </Section>
        ) : null}

        {/* Organisation */}
        <Section
          modifiers={[headerProminence('increased')]}
          header={
            <SwiftUIText
              modifiers={[
                font({ size: 17, weight: 'semibold' }),
                foregroundStyle({ type: 'color', color: headerColor }),
              ]}
            >
              Organisation
            </SwiftUIText>
          }
        >
          <HStack
            spacing={14}
            modifiers={[
              singleRowInsets,
              contentShape(shapes.rectangle()),
              onTapGesture(() => {
                void Haptics.selectionAsync();
                props.onOpenListPicker();
              }),
            ]}
          >
            <HStack
              modifiers={[
                frame({ width: 30, height: 30, alignment: 'center' }),
                background(props.selectedList?.color ?? props.accentBlue),
                clipShape('circle'),
              ]}
            >
              <Image
                systemName={
                  props.selectedList
                    ? resolveIconName(props.selectedList.icon, DEFAULT_LIST_ICON)
                    : 'tray.fill'
                }
                color="#FFFFFF"
                modifiers={[font({ size: 15, weight: 'semibold' })]}
              />
            </HStack>
            <SwiftUIText
              modifiers={[
                font({ size: 17, weight: 'regular' }),
                foregroundStyle({ type: 'color', color: primaryInk }),
              ]}
            >
              List
            </SwiftUIText>
            <Spacer />
            <HStack spacing={6}>
              <SwiftUIText
                modifiers={[
                  font({ size: 17, weight: 'regular' }),
                  foregroundStyle({ type: 'color', color: iconMuted }),
                ]}
              >
                {props.selectedList?.name ?? 'Inbox'}
              </SwiftUIText>
              <Image
                systemName="chevron.right"
                color={iconMuted}
                modifiers={[font({ size: 13, weight: 'semibold' })]}
              />
            </HStack>
          </HStack>
        </Section>

        {/* Delete */}
        <Section>
          <Button role="destructive" onPress={props.onDelete} modifiers={[singleRowInsets]}>
            <HStack>
              <Spacer />
              <SwiftUIText
                modifiers={[
                  font({ size: 17, weight: 'medium' }),
                  foregroundStyle({ type: 'color', color: destructiveRed }),
                ]}
              >
                Delete Reminder
              </SwiftUIText>
              <Spacer />
            </HStack>
          </Button>
        </Section>
      </List>
    </Host>
  );
}

/** Fallback for non-SwiftUI environments (web / Android) */
function FallbackTaskDetails(
  props: DetailsViewProps & { isDark: boolean; toolbar: React.ReactNode }
) {
  const s = useMemo(() => makeFallbackStyles(props.isDark), [props.isDark]);
  const iconMuted = '#8E8E93';

  const pickRepeat = () => {
    const allOptions: (RepeatRule | undefined)[] = [
      undefined,
      ...PRESET_REPEAT_RULES,
      'custom',
    ];
    const labels = [
      'Never',
      ...PRESET_REPEAT_RULES.map((r) => REPEAT_RULE_LABELS[r]),
      'Custom',
      'Cancel',
    ];
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { title: 'Repeat', options: labels, cancelButtonIndex: labels.length - 1 },
        (idx) => {
          if (idx < allOptions.length) props.onSelectRepeat(allOptions[idx]);
        }
      );
    }
  };

  const handleDateEvent = (_e: DateTimePickerEvent, selected?: Date) => {
    if (selected) props.onDateChange(selected);
  };

  const handleTimeEvent = (_e: DateTimePickerEvent, selected?: Date) => {
    if (selected) props.onTimeChange(selected);
  };

  return (
    <KeyboardAvoidingView
      style={s.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {props.toolbar}
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={s.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={s.card}>
          <View style={s.titleNotesInner}>
            <TextInput
              value={props.title}
              onChangeText={props.onChangeTitle}
              placeholder="Title"
              placeholderTextColor={s.placeholderColor.color}
              multiline
              style={s.titleInput}
            />
            <TextInput
              value={props.notes}
              onChangeText={props.onChangeNotes}
              placeholder="Notes"
              placeholderTextColor={s.placeholderColor.color}
              multiline
              style={s.notesInput}
            />
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Date & Time</Text>
          <View style={s.card}>
            <Pressable
              onPress={() => {
                if (!props.hasDate) return;
                LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                props.onChangeOpenPicker((prev) => (prev === 'date' ? 'none' : 'date'));
              }}
              style={s.row}
            >
              <View style={s.iconSlot}>
                <AppIcon name="calendar" size={20} color={iconMuted} />
              </View>
              <View style={s.rowLabelWrap}>
                <Text style={s.rowLabel}>Date</Text>
                {props.hasDate && props.dueAt !== undefined && (
                  <Text style={[s.rowSubtitle, { color: props.accentBlue }]}>
                    {formatDateSubtitle(props.dueAt)}
                  </Text>
                )}
              </View>
              <Switch value={props.hasDate} onValueChange={props.onToggleDate} />
            </Pressable>

            {props.hasDate && props.openPicker === 'date' && (
              <View style={s.pickerWrap}>
                <RNDateTimePicker
                  value={props.activeDate}
                  mode="date"
                  display="inline"
                  themeVariant={props.colorScheme}
                  accentColor={props.accentBlue}
                  onChange={handleDateEvent}
                />
              </View>
            )}

            <View style={s.rowDivider} />

            <Pressable
              onPress={() => {
                if (!props.timeEnabled) return;
                LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                props.onChangeOpenPicker((prev) => (prev === 'time' ? 'none' : 'time'));
              }}
              style={s.row}
            >
              <View style={s.iconSlot}>
                <AppIcon name="clock" size={20} color={iconMuted} />
              </View>
              <View style={s.rowLabelWrap}>
                <Text style={s.rowLabel}>Time</Text>
                {props.timeEnabled && props.dueAt !== undefined && (
                  <Text style={[s.rowSubtitle, { color: props.accentBlue }]}>
                    {formatTimeShort(props.dueAt)}
                  </Text>
                )}
              </View>
              <Switch value={props.timeEnabled} onValueChange={props.onToggleTime} />
            </Pressable>

            {props.timeEnabled && props.openPicker === 'time' && (
              <View style={s.pickerWrap}>
                <RNDateTimePicker
                  value={props.activeDate}
                  mode="time"
                  display="spinner"
                  themeVariant={props.colorScheme}
                  onChange={handleTimeEvent}
                />
              </View>
            )}

            <View style={s.rowDivider} />

            <View style={s.row}>
              <View style={s.iconSlot}>
                <AppIcon name="alarm.waves.left.and.right" size={20} color={iconMuted} />
              </View>
              <View style={s.rowLabelWrap}>
                <Text style={s.rowLabel}>Urgent</Text>
              </View>
              <Switch value={props.urgent} onValueChange={props.onToggleUrgent} />
            </View>

            {props.urgent && (
              <>
                <View style={s.rowDivider} />
                <Pressable
                  onPress={() => {
                    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                    props.onChangeOpenPicker((prev) =>
                      prev === 'snooze' ? 'none' : 'snooze'
                    );
                  }}
                  style={s.row}
                >
                  <View style={s.iconSlot}>
                    <AppIcon name="zzz" size={19} color={iconMuted} />
                  </View>
                  <View style={s.rowLabelWrap}>
                    <Text style={s.rowLabel}>Snooze</Text>
                  </View>
                  <Text style={s.trailingValue}>{props.snoozeMinutes} min</Text>
                </Pressable>
                {props.openPicker === 'snooze' && (
                  <View style={s.pickerWrap}>
                    <RNPicker
                      selectedValue={props.snoozeMinutes}
                      onValueChange={(val) => props.onChangeSnoozeMinutes(Number(val))}
                    >
                      {SNOOZE_MINUTES_RANGE.map((mins) => (
                        <RNPicker.Item key={mins} label={`${mins} min`} value={mins} />
                      ))}
                    </RNPicker>
                  </View>
                )}
              </>
            )}

            {props.hasDate && (
              <>
                <View style={s.rowDivider} />
                <Pressable onPress={pickRepeat} style={s.row}>
                  <View style={s.iconSlot}>
                    <AppIcon name="repeat" size={19} color={iconMuted} />
                  </View>
                  <View style={s.rowLabelWrap}>
                    <Text style={s.rowLabel}>Repeat</Text>
                  </View>
                  <Text style={s.trailingValue}>
                    {formatRepeatLabel(props.repeat, props.repeatCustom)}
                  </Text>
                </Pressable>
              </>
            )}
          </View>
          <Text style={s.sectionFooter}>
            Mark this reminder as urgent to set an alarm.
          </Text>
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Organisation</Text>
          <View style={s.card}>
            <Pressable onPress={props.onOpenListPicker} style={s.row}>
              <ListIcon
                icon={
                  props.selectedList
                    ? resolveIconName(props.selectedList.icon, DEFAULT_LIST_ICON)
                    : 'tray.fill'
                }
                color={props.selectedList?.color ?? props.accentBlue}
                size={30}
              />
              <View style={s.rowLabelWrap}>
                <Text style={s.rowLabel}>List</Text>
              </View>
              <Text style={s.trailingValue}>
                {props.selectedList?.name ?? 'Inbox'}
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={s.card}>
          <Pressable onPress={props.onDelete} style={s.actionRow}>
            <Text style={s.deleteText}>Delete Reminder</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});

function makeFallbackStyles(isDark: boolean) {
  const bg = isDark ? '#151517' : '#F2F2F7';
  const cardBg = isDark ? '#232325' : '#FFFFFF';
  const ink = isDark ? '#FFFFFF' : '#000000';
  const muted = isDark ? '#8E8E93' : '#6E6E73';
  const divider = isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(60, 60, 67, 0.12)';
  const placeholder = isDark ? 'rgba(235, 235, 245, 0.35)' : 'rgba(60, 60, 67, 0.35)';

  return StyleSheet.create({
    root: { flex: 1, backgroundColor: bg },
    placeholderColor: { color: placeholder },
    scroll: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 48, gap: 22 },
    section: { gap: 8 },
    sectionTitle: { fontSize: 15, fontWeight: '600', color: muted, paddingHorizontal: 16 },
    sectionFooter: { fontSize: 13, lineHeight: 18, color: muted, paddingHorizontal: 16 },
    card: { backgroundColor: cardBg, borderRadius: 24, overflow: 'hidden' },
    titleNotesInner: { paddingHorizontal: 18, paddingVertical: 16, gap: 14 },
    titleInput: { fontSize: 22, lineHeight: 28, fontWeight: '600', color: ink, padding: 0 },
    notesInput: { fontSize: 16, lineHeight: 22, color: ink, padding: 0, minHeight: 24 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 54,
      paddingHorizontal: 16,
      paddingVertical: 10,
      gap: 14,
    },
    iconSlot: { width: 30, alignItems: 'center', justifyContent: 'center' },
    rowLabelWrap: { flex: 1, justifyContent: 'center' },
    rowLabel: { fontSize: 17, color: ink },
    rowSubtitle: { fontSize: 13, fontWeight: '500', marginTop: 1 },
    rowDivider: { height: StyleSheet.hairlineWidth, backgroundColor: divider, marginLeft: 60 },
    pickerWrap: { paddingHorizontal: 8, paddingBottom: 6 },
    trailingValue: { fontSize: 17, color: '#8E8E93' },
    actionRow: { minHeight: 52, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
    actionText: { fontSize: 17, fontWeight: '500' },
    deleteText: { fontSize: 17, fontWeight: '500', color: isDark ? '#FF453A' : '#FF3B30' },
  });
}
