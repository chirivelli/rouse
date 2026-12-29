import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActionSheetIOS,
  Alert,
  Animated,
  Keyboard,
  LayoutAnimation,
  type LayoutAnimationConfig,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  useLists,
  useTaskActions,
  useTaskSettings,
  useTaskUI,
} from '../store/taskStore';
import { depth, type Palette, usePalette } from '../theme/theme';
import type { AlertMode, CustomRepeatConfig, RepeatRule, TaskItem } from '../types/task';
import {
  dueToTimestamp,
  formatDueDate,
  formatDueTime,
  splitDueTimestamp,
} from '../utils/due';
import { effectiveAlertTime, effectiveTime, startOfDay } from '../utils/groups';
import { formatRepeatLabel } from '../utils/repeat';
import {
  formatDueLabel,
  formatTimeShort,
  parseSmartTime,
  type HighlightSpan,
} from '../utils/smartTimeParser';
import { useNow } from '../utils/useNow';
import { AppIcon } from './AppIcon';
import { Checkbox } from './Checkbox';
import { useDropRowRegistration, useEnsureVisible, useTaskDrag } from './Chrome';
import { CustomRepeatModal } from './CustomRepeatModal';
import { RemindersPillBar } from './RemindersPillBar';
import { closeActiveSwipeRow, SwipeToDeleteRow } from './SwipeToDeleteRow';

interface TaskRowProps {
  task: TaskItem;
  onToggle: () => void;
  /** Opens the dedicated full-control task view */
  onPress: () => void;
  onSnooze?: () => void;
  /** Show the day as well as the time (for lists that span days). */
  showDate?: boolean;
  /** Hide the project/area subtitle (e.g., when already inside that project). */
  hideContext?: boolean;
  /** Optional section key override for drag-and-drop grouping. */
  sectionId?: string;
  /** Visual style preset ('reminders' matches Apple Reminders list rows). */
  variant?: 'default' | 'reminders';
  /** Accent color used for circular checkbox & info button in 'reminders' variant. */
  accentColor?: string;
}

const EXPAND_ANIM: LayoutAnimationConfig = {
  duration: 280,
  update: {
    type: LayoutAnimation.Types.spring,
    springDamping: 0.92,
  },
};

export function TaskRow({
  task,
  onToggle,
  onPress,
  onSnooze,
  showDate = false,
  hideContext = false,
  sectionId,
  variant = 'default',
  accentColor,
}: TaskRowProps) {
  const p = usePalette();
  const s = useMemo(() => makeStyles(p), [p]);
  const isReminders = variant === 'reminders';
  const resolvedAccent = accentColor ?? p.blue;
  const { lists, listsById } = useLists();
  const { settings } = useTaskSettings();
  const { expandedTaskId, draftTaskId } = useTaskUI();
  const { updateTask, deleteTask, setExpandedTaskId, clearDraftId } = useTaskActions();

  const expanded = expandedTaskId === task.id;
  const dimmed = expandedTaskId !== null && !expanded;
  const ensureVisible = useEnsureVisible();
  const cardRef = useRef<React.ComponentRef<typeof View>>(null);
  const rowRef = useRef<React.ComponentRef<typeof View>>(null);
  const titleInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const expandAnim = useRef(new Animated.Value(expanded ? 1 : 0)).current;
  const [showExpandedContent, setShowExpandedContent] = useState(expanded);
  const [drawerHeight, setDrawerHeight] = useState(74);
  const [collapsedMetaHeight, setCollapsedMetaHeight] = useState(0);

  const rowShiftY = useDropRowRegistration(task.id, rowRef, sectionId);
  const { canDragTask, draggingTaskId, beginTaskDrag, endTaskDragIfUnclaimed } = useTaskDrag();
  const isBeingDragged = draggingTaskId === task.id;

  const [draftTitle, setDraftTitle] = useState(task.title);
  const [draftNotes, setDraftNotes] = useState(task.notes ?? '');
  const [customRepeatOpen, setCustomRepeatOpen] = useState(false);

  const draftTitleRef = useRef(draftTitle);
  draftTitleRef.current = draftTitle;
  const draftNotesRef = useRef(draftNotes);
  draftNotesRef.current = draftNotes;
  const wasExpandedRef = useRef(false);

  const detection = useMemo(() => {
    if (!expanded || !settings.smartTimeDetectionEnabled) return null;
    return parseSmartTime(draftTitle);
  }, [expanded, draftTitle, settings.smartTimeDetectionEnabled]);

  const detectionRef = useRef(detection);
  detectionRef.current = detection;

  const commitDraft = useCallback(() => {
    const det = detectionRef.current;
    const trimmedTitle = (det?.cleanTitle || draftTitleRef.current).trim();
    const trimmedNotes = draftNotesRef.current.trim() || undefined;

    if (!trimmedTitle) {
      if (draftTaskId === task.id || !task.title.trim()) {
        clearDraftId(task.id);
        void deleteTask(task.id, { permanent: true });
      }
      return;
    }

    const patch: Parameters<typeof updateTask>[1] = {};

    if (trimmedTitle !== task.title) {
      patch.title = trimmedTitle;
    }
    if (trimmedNotes !== task.notes) {
      patch.notes = trimmedNotes;
    }
    if (det) {
      const split = splitDueTimestamp(det.dueAt, det.hasExplicitTime);
      patch.dueDate = split.dueDate;
      patch.dueTime = split.dueTime;
      if (task.alertMode === 'none') {
        patch.alertMode = det.hasExplicitTime
          ? settings.defaultAlertMode
          : 'notification';
      }
    }

    clearDraftId(task.id);
    if (Object.keys(patch).length > 0) {
      void updateTask(task.id, patch);
    }
  }, [
    task.id,
    task.title,
    task.notes,
    task.alertMode,
    draftTaskId,
    settings.defaultAlertMode,
    updateTask,
    deleteTask,
    clearDraftId,
  ]);

  const commitDraftRef = useRef(commitDraft);
  commitDraftRef.current = commitDraft;

  useEffect(() => {
    if (wasExpandedRef.current && !expanded) {
      commitDraft();
    } else if (!wasExpandedRef.current && expanded) {
      setDraftTitle(task.title);
      setDraftNotes(task.notes ?? '');
    } else if (!expanded && draftTaskId === task.id && !task.title.trim()) {
      // Clean up any orphaned empty draft that somehow mounted or settled collapsed
      commitDraft();
    }
    wasExpandedRef.current = expanded;
  }, [expanded, commitDraft, draftTaskId, task.id, task.title, task.notes]);

  // If the screen unmounts (e.g., user presses Back) while this row is expanded,
  // commit any typed changes or discard an empty draft, and clear expanded state.
  useEffect(() => {
    return () => {
      if (wasExpandedRef.current) {
        commitDraftRef.current();
        setExpandedTaskId(null);
      }
    };
  }, [setExpandedTaskId]);

  useEffect(() => {
    if (!expanded) {
      setDraftTitle(task.title);
      setDraftNotes(task.notes ?? '');
    }
  }, [task.title, task.notes, expanded]);

  useEffect(() => {
    if (!isReminders) return;
    if (expanded) {
      setShowExpandedContent(true);
      if (draftTaskId === task.id) {
        titleInputRef.current?.focus();
      }
    }
    const anim = Animated.spring(expandAnim, {
      toValue: expanded ? 1 : 0,
      stiffness: 340,
      damping: 32,
      mass: 1,
      overshootClamping: true,
      useNativeDriver: false,
    });
    anim.start(({ finished }) => {
      if (finished && !expanded) {
        setShowExpandedContent(false);
      }
    });
    return () => anim.stop();
  }, [isReminders, expanded, expandAnim, draftTaskId, task.id]);

  useEffect(() => {
    if (!expanded || !ensureVisible) return;
    const scrollCardIntoView = () => {
      ensureVisible(cardRef.current ?? rowRef.current);
    };
    const t1 = setTimeout(scrollCardIntoView, 120);
    const t2 = setTimeout(scrollCardIntoView, 320);
    const sub = Keyboard.addListener('keyboardDidShow', scrollCardIntoView);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      sub.remove();
    };
  }, [expanded, ensureVisible]);

  const contextLabel = useMemo(() => {
    if (hideContext) return undefined;
    if (task.listId) {
      return listsById.get(task.listId)?.name;
    }
    return undefined;
  }, [hideContext, task.listId, listsById]);

  const isCompleted = Boolean(task.completedAt);
  const hasDueOrSnooze = !isCompleted && Boolean(task.dueDate || task.snoozedUntil);
  const now = useNow(15_000, hasDueOrSnooze);
  const time = effectiveTime(task);
  const alertTime = effectiveAlertTime(task, settings.defaultAllDayMinutes);
  const taskHasTime = Boolean(task.snoozedUntil || task.dueTime);
  const overdue = !isCompleted && Boolean(alertTime && alertTime < now);
  const snoozed = !isCompleted && Boolean(task.snoozedUntil && task.snoozedUntil > now);

  const expandThis = (e?: { stopPropagation?: () => void }) => {
    e?.stopPropagation?.();
    closeActiveSwipeRow();
    if (isReminders) {
      // Transfer iOS first responder synchronously BEFORE the previous row collapses
      // so the keyboard never drops & reopens when switching between tasks.
      titleInputRef.current?.focus();
      setExpandedTaskId(task.id);
      return;
    }
    LayoutAnimation.configureNext(EXPAND_ANIM);
    setExpandedTaskId(task.id);
  };

  const commitAndClose = () => {
    commitDraft();
    Keyboard.dismiss();
    if (!isReminders) {
      LayoutAnimation.configureNext(EXPAND_ANIM);
    }
    setExpandedTaskId(null);
  };

  const handleDelete = () => {
    Keyboard.dismiss();
    clearDraftId(task.id);
    setExpandedTaskId(null);
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    const isEmptyDraft = draftTaskId === task.id && !draftTitleRef.current.trim();
    void deleteTask(task.id, isEmptyDraft ? { permanent: true } : undefined);
  };

  const handleSwipeDelete = useCallback(() => {
    Keyboard.dismiss();
    clearDraftId(task.id);
    if (expandedTaskId === task.id) {
      setExpandedTaskId(null);
    }
    const isEmptyDraft = draftTaskId === task.id && !draftTitleRef.current.trim();
    void deleteTask(task.id, isEmptyDraft ? { permanent: true } : undefined);
  }, [clearDraftId, deleteTask, draftTaskId, expandedTaskId, setExpandedTaskId, task.id]);

  const showRowMenu = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: task.title || undefined,
          options: ['Cancel', 'Open Details', 'Delete To-Do'],
          cancelButtonIndex: 0,
          destructiveButtonIndex: 2,
        },
        (idx) => {
          if (idx === 1) onPress();
          else if (idx === 2) handleDelete();
        }
      );
    } else {
      Alert.alert(task.title || 'To-Do', undefined, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open Details', onPress: onPress },
        { text: 'Delete To-Do', style: 'destructive', onPress: handleDelete },
      ]);
    }
  };

  const toggleUrgentInline = () => {
    if (task.alertMode === 'alarm') {
      void updateTask(task.id, {
        alertMode: task.dueDate ? 'notification' : 'none',
      });
      return;
    }
    const patch: Parameters<typeof updateTask>[1] = { alertMode: 'alarm' };
    if (!task.dueDate) {
      const soon = new Date(Date.now() + 60 * 60 * 1000);
      soon.setSeconds(0, 0);
      const split = splitDueTimestamp(soon.getTime(), true);
      patch.dueDate = split.dueDate;
      patch.dueTime = split.dueTime;
    }
    void updateTask(task.id, patch);
  };

  const setDateInline = (nextDueAt: number | undefined, keepTime: boolean) => {
    if (nextDueAt === undefined) {
      void updateTask(task.id, {
        dueDate: undefined,
        dueTime: undefined,
        repeat: undefined,
        alertMode: 'none',
      });
      return;
    }
    const split = splitDueTimestamp(nextDueAt, keepTime);
    void updateTask(task.id, {
      dueDate: split.dueDate,
      dueTime: split.dueTime,
      alertMode: task.alertMode === 'alarm' ? 'alarm' : 'notification',
    });
  };

  const setTimeInline = (hours: number, minutes: number) => {
    const existingMs = dueToTimestamp(task.dueDate, task.dueTime);
    const base = existingMs ? new Date(existingMs) : new Date();
    base.setHours(hours, minutes, 0, 0);
    if (!task.dueDate && base.getTime() < Date.now()) {
      base.setDate(base.getDate() + 1);
    }
    void updateTask(task.id, {
      dueDate: formatDueDate(base),
      dueTime: formatDueTime(base),
      alertMode: task.alertMode === 'alarm' ? 'alarm' : 'notification',
    });
  };

  const clearTimeInline = () => {
    if (!task.dueDate) return;
    void updateTask(task.id, {
      dueDate: task.dueDate,
      dueTime: undefined,
    });
  };

  const setRepeatInline = (rule: RepeatRule | undefined) => {
    const patch: Parameters<typeof updateTask>[1] = {
      repeat: rule,
      repeatCustom: rule === 'custom' ? task.repeatCustom : undefined,
      repeatEndAt: rule ? task.repeatEndAt : undefined,
    };
    if (rule && !task.dueDate) {
      patch.dueDate = formatDueDate(new Date());
      patch.dueTime = undefined;
      patch.alertMode = task.alertMode === 'alarm' ? 'alarm' : 'notification';
    }
    void updateTask(task.id, patch);
  };

  const setCustomRepeatInline = (cfg: CustomRepeatConfig) => {
    const patch: Parameters<typeof updateTask>[1] = {
      repeat: 'custom',
      repeatCustom: cfg,
    };
    if (!task.dueDate) {
      patch.dueDate = formatDueDate(new Date());
      patch.dueTime = undefined;
      patch.alertMode = task.alertMode === 'alarm' ? 'alarm' : 'notification';
    }
    void updateTask(task.id, patch);
  };

  const toggleAlarm = (enabled: boolean) => {
    void Haptics.selectionAsync();
    const patch: Parameters<typeof updateTask>[1] = {
      alertMode: enabled ? 'alarm' : 'notification',
    };
    if (!task.dueDate) {
      const soon = new Date(Date.now() + 60 * 60 * 1000);
      soon.setSeconds(0, 0);
      const split = splitDueTimestamp(soon.getTime(), true);
      patch.dueDate = split.dueDate;
      patch.dueTime = split.dueTime;
    }
    void updateTask(task.id, patch);
  };

  if (isReminders) {
    const mutedColor = '#8E8E93';
    const placeholderColor =
      p.scheme === 'dark'
        ? 'rgba(235, 235, 245, 0.3)'
        : 'rgba(60, 60, 67, 0.3)';
    const displayDue = detection?.dueAt ?? time;
    const displayHasTime = detection ? detection.hasExplicitTime : taskHasTime;
    const dragSubtitle = time
      ? formatDueLabel(time, new Date(), taskHasTime)
      : task.notes?.trim() || undefined;

    let remindersMeta: React.ReactNode = null;
    if (!expanded && time) {
      const differentDay = startOfDay(time) !== startOfDay(now);
      const when = !taskHasTime
        ? formatDueLabel(time, new Date(), false)
        : showDate || differentDay
          ? formatDueLabel(time)
          : formatTimeShort(time);
      const color = isCompleted ? mutedColor : overdue ? p.danger : mutedColor;
      remindersMeta = (
        <View style={s.remindersMetaRow}>
          <Text style={[s.remindersMetaText, { color }]}>
            {snoozed ? `Snoozed to ${when}` : when}
          </Text>
          {task.repeat && (
            <View style={s.remindersRepeatMeta}>
              <AppIcon name="repeat" size={12} color={color} weight="medium" />
              <Text style={[s.remindersMetaText, { color }]}>
                {formatRepeatLabel(task.repeat, task.repeatCustom)}
              </Text>
            </View>
          )}
          {task.alertMode === 'alarm' && (
            <AppIcon
              name="alarm.waves.left.and.right"
              size={17}
              color={color}
              weight="regular"
            />
          )}
        </View>
      );
    }

    const hasCollapsedMeta = Boolean(
      contextLabel || task.notes?.trim() || remindersMeta
    );
    const displayTitle = expanded ? draftTitle : task.title;

    const surfaceBg = expandAnim.interpolate({
      inputRange: [0, 1],
      outputRange:
        p.scheme === 'dark'
          ? ['rgba(28, 28, 30, 0)', 'rgba(28, 28, 30, 1)']
          : ['rgba(255, 255, 255, 0)', 'rgba(255, 255, 255, 1)'],
    });
    const surfaceBorder = expandAnim.interpolate({
      inputRange: [0, 1],
      outputRange:
        p.scheme === 'dark'
          ? ['rgba(255, 255, 255, 0)', 'rgba(255, 255, 255, 0.12)']
          : ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.06)'],
    });
    const drawerAnimatedHeight = expandAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0, drawerHeight],
    });
    const drawerOpacity = expandAnim.interpolate({
      inputRange: [0, 0.3, 1],
      outputRange: [0, 0, 1],
    });
    const collapsedMetaAnimatedHeight = expandAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [collapsedMetaHeight, 0],
    });
    const collapsedMetaOpacity = expandAnim.interpolate({
      inputRange: [0, 0.45, 1],
      outputRange: [1, 0, 0],
    });

    return (
      <Animated.View
        ref={rowRef}
        collapsable={false}
        style={{
          transform: [{ translateY: rowShiftY }],
          opacity: isBeingDragged ? 0 : 1,
        }}
      >
        <SwipeToDeleteRow
          id={task.id}
          disabled={expanded || isBeingDragged}
          onDelete={handleSwipeDelete}
        >
        <Animated.View
          style={[
            s.remindersRowWrap,
            {
              backgroundColor: surfaceBg,
              borderColor: surfaceBorder,
            },
            expanded && s.remindersExpandedShadow,
          ]}
        >
          <Pressable
            onPress={
              expanded
                ? (e) => {
                    e.stopPropagation();
                  }
                : expandThis
            }
            onLongPress={
              expanded
                ? undefined
                : canDragTask
                  ? () => beginTaskDrag?.(task, rowRef.current, dragSubtitle)
                  : showRowMenu
            }
            onPressOut={
              !expanded && canDragTask ? () => endTaskDragIfUnclaimed?.() : undefined
            }
            delayLongPress={canDragTask ? 220 : 350}
            style={({ pressed }) => [
              s.remindersRowInner,
              !expanded &&
                pressed && {
                  backgroundColor:
                    p.scheme === 'dark'
                      ? 'rgba(255,255,255,0.06)'
                      : 'rgba(0,0,0,0.04)',
                  borderRadius: 22,
                },
            ]}
          >
            <View style={s.remindersCheck}>
              <Checkbox
                checked={isCompleted}
                onPress={onToggle}
                variant="circle"
                size={22}
                accentColor={resolvedAccent}
                label={`${isCompleted ? 'Reopen' : 'Complete'} ${task.title}`}
              />
            </View>
            <View style={s.remindersBody}>
              <View style={s.remindersExpandedTitleRow}>
                <TextInput
                  ref={titleInputRef}
                  onChangeText={setDraftTitle}
                  onFocus={() => {
                    if (!expanded) {
                      setExpandedTaskId(task.id);
                    }
                  }}
                  placeholder="New Reminder"
                  placeholderTextColor={placeholderColor}
                  multiline
                  scrollEnabled={false}
                  submitBehavior="blurAndSubmit"
                  returnKeyType="done"
                  onSubmitEditing={commitAndClose}
                  style={[
                    s.remindersInlineTitle,
                    !expanded && isCompleted && { color: p.inkTertiary },
                  ]}
                >
                  {displayTitle.length > 0
                    ? expanded
                      ? renderHighlighted(displayTitle, detection?.highlightSpans, s)
                      : displayTitle
                    : null}
                </TextInput>

                <Animated.View
                  pointerEvents={expanded ? 'auto' : 'none'}
                  style={{ opacity: expandAnim }}
                >
                  <Pressable
                    onPress={() => {
                      commitAndClose();
                      onPress();
                    }}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel="Reminder details"
                    style={({ pressed }) => [
                      s.remindersInfoBtn,
                      pressed && { opacity: 0.5 },
                    ]}
                  >
                    <AppIcon
                      name="info.circle"
                      size={21}
                      color={p.scheme === 'dark' ? '#FFFFFF' : p.inkSecondary}
                      weight="regular"
                    />
                  </Pressable>
                </Animated.View>
              </View>

              {hasCollapsedMeta ? (
                <Animated.View
                  pointerEvents={expanded ? 'none' : 'auto'}
                  style={[
                    {
                      overflow: 'hidden',
                      opacity: collapsedMetaOpacity,
                    },
                    collapsedMetaHeight > 0
                      ? { height: collapsedMetaAnimatedHeight }
                      : expanded
                        ? { height: 0 }
                        : null,
                  ]}
                >
                  <View
                    onLayout={(e) => {
                      const h = Math.ceil(e.nativeEvent.layout.height);
                      if (h > 0 && h !== collapsedMetaHeight) {
                        setCollapsedMetaHeight(h);
                      }
                    }}
                    style={
                      collapsedMetaHeight > 0
                        ? s.animatedMeasureAbs
                        : undefined
                    }
                  >
                    {contextLabel ? (
                      <Text style={s.context} numberOfLines={1}>
                        {contextLabel}
                      </Text>
                    ) : null}
                    {task.notes?.trim() ? (
                      <Text style={s.remindersNotes} numberOfLines={2}>
                        {task.notes.trim()}
                      </Text>
                    ) : null}
                    {remindersMeta}
                  </View>
                </Animated.View>
              ) : null}

              {showExpandedContent ? (
                <Animated.View
                  pointerEvents={expanded ? 'auto' : 'none'}
                  style={{
                    height: drawerAnimatedHeight,
                    opacity: drawerOpacity,
                    overflow: 'hidden',
                  }}
                >
                  <View
                    style={s.animatedMeasureAbs}
                    onLayout={(e) => {
                      const h = Math.ceil(e.nativeEvent.layout.height);
                      if (h > 0 && h !== drawerHeight) {
                        setDrawerHeight(h);
                      }
                    }}
                  >
                    <TextInput
                      value={draftNotes}
                      onChangeText={setDraftNotes}
                      placeholder="Add Note"
                      placeholderTextColor={placeholderColor}
                      multiline
                      scrollEnabled={false}
                      submitBehavior="blurAndSubmit"
                      returnKeyType="done"
                      onSubmitEditing={commitAndClose}
                      style={s.remindersInlineNotes}
                    />

                    <RemindersPillBar
                      dueAt={displayDue}
                      hasTime={displayHasTime}
                      urgent={task.alertMode === 'alarm'}
                      repeat={task.repeat}
                      repeatCustom={task.repeatCustom}
                      onSetDate={setDateInline}
                      onSetTime={setTimeInline}
                      onClearTime={clearTimeInline}
                      onToggleUrgent={toggleUrgentInline}
                      onSetRepeat={setRepeatInline}
                      onOpenCustomRepeat={() => setCustomRepeatOpen(true)}
                      onOpenDetails={() => {
                        commitAndClose();
                        onPress();
                      }}
                    />
                  </View>
                </Animated.View>
              ) : null}
            </View>
          </Pressable>
        </Animated.View>
        </SwipeToDeleteRow>

        <CustomRepeatModal
          visible={customRepeatOpen}
          value={task.repeatCustom}
          referenceDateMs={displayDue}
          onClose={() => setCustomRepeatOpen(false)}
          onSave={setCustomRepeatInline}
        />
      </Animated.View>
    );
  }

  if (expanded) {
    const displayDue = detection?.dueAt ?? time;
    const displayHasTime = detection ? detection.hasExplicitTime : taskHasTime;
    const alarmOn = task.alertMode === 'alarm';

    return (
      <View ref={cardRef} collapsable={false}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[s.card, { boxShadow: depth(p).card }]}
        >
          {/* Top: Checkbox + Title & Notes + (i) */}
          <View style={s.cardTop}>
            <View style={s.check}>
              <Checkbox
                checked={isCompleted}
                onPress={onToggle}
                variant={isReminders ? 'circle' : 'square'}
                size={isReminders ? 22 : 20}
                accentColor={resolvedAccent}
                label={`${isCompleted ? 'Reopen' : 'Complete'} ${task.title}`}
              />
            </View>
            <View style={s.cardInputs}>
              <TextInput
                onChangeText={setDraftTitle}
                placeholder="New To-Do"
                placeholderTextColor={p.inkTertiary}
                multiline
                autoFocus
                submitBehavior="blurAndSubmit"
                returnKeyType="done"
                onSubmitEditing={commitAndClose}
                style={s.inlineTitle}
              >
                {draftTitle.length > 0
                  ? renderHighlighted(draftTitle, detection?.highlightSpans, s)
                  : null}
              </TextInput>

              <TextInput
                value={draftNotes}
                onChangeText={setDraftNotes}
                placeholder="Notes"
                placeholderTextColor={p.inkTertiary}
                multiline
                submitBehavior="blurAndSubmit"
                returnKeyType="done"
                onSubmitEditing={commitAndClose}
                style={s.inlineNotes}
              />
            </View>
            <Pressable
              onPress={() => {
                commitAndClose();
                onPress();
              }}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Task details"
              style={({ pressed }) => [s.infoBtn, pressed && { opacity: 0.55 }]}
            >
              <AppIcon name="info.circle" size={20} color={resolvedAccent} />
            </Pressable>
          </View>

          {/* Bottom row: Active schedule tags (left) + minimal monochrome icon bar (right) */}
          <View style={s.cardBottomRow}>
            <View style={s.tagsWrap}>
              {displayDue ? (
                <Pressable
                  onPress={() => {
                    commitAndClose();
                    onPress();
                  }}
                  hitSlop={8}
                  style={({ pressed }) => [s.dueTag, pressed && { opacity: 0.7 }]}
                >
                  <AppIcon
                    name={
                      alarmOn
                        ? 'alarm.fill'
                        : task.alertMode === 'notification'
                          ? 'bell.fill'
                          : 'calendar'
                    }
                    size={13}
                    color={alarmOn ? p.amberInk : p.blue}
                  />
                  <Text
                    style={[
                      s.dueTagText,
                      { color: alarmOn ? p.amberInk : p.blue },
                    ]}
                    numberOfLines={1}
                  >
                    {formatDueLabel(displayDue, new Date(), displayHasTime)}
                  </Text>
                </Pressable>
              ) : null}
            </View>

            <View style={s.iconStrip}>
              {!displayDue && (
                <Pressable
                  onPress={() => {
                    commitAndClose();
                    onPress();
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Schedule date and time"
                  style={({ pressed }) => [s.stripIconBtn, pressed && { opacity: 0.5 }]}
                >
                  <AppIcon
                    name="calendar"
                    size={19}
                    color={p.inkTertiary}
                  />
                </Pressable>
              )}

              <Pressable
                onPress={() => toggleAlarm(!alarmOn)}
                hitSlop={8}
                accessibilityRole="switch"
                accessibilityLabel="Toggle alarm"
                accessibilityState={{ checked: alarmOn }}
                style={({ pressed }) => [s.stripIconBtn, pressed && { opacity: 0.5 }]}
              >
                <AppIcon
                  name={alarmOn ? 'alarm.fill' : 'alarm'}
                  size={19}
                  color={alarmOn ? p.amberInk : p.inkTertiary}
                />
              </Pressable>
            </View>
          </View>
        </Pressable>
      </View>
    );
  }

  let meta: React.ReactNode = null;
  if (time) {
    const differentDay = startOfDay(time) !== startOfDay(now);
    const when = !taskHasTime
      ? formatDueLabel(time, new Date(), false)
      : showDate || differentDay
        ? formatDueLabel(time)
        : formatTimeShort(time);

    if (isReminders) {
      const remindersMuted = '#8E8E93';
      const color = isCompleted
        ? remindersMuted
        : overdue
          ? p.danger
          : remindersMuted;
      meta = (
        <View style={s.remindersMetaRow}>
          <Text style={[s.remindersMetaText, { color }]}>
            {snoozed ? `Snoozed to ${when}` : when}
          </Text>
          {task.repeat && (
            <View style={s.remindersRepeatMeta}>
              <AppIcon name="repeat" size={12} color={color} weight="medium" />
              <Text style={[s.remindersMetaText, { color }]}>
                {formatRepeatLabel(task.repeat, task.repeatCustom)}
              </Text>
            </View>
          )}
          {task.alertMode === 'alarm' && (
            <AppIcon
              name="alarm.waves.left.and.right"
              size={17}
              color={color}
              weight="regular"
            />
          )}
        </View>
      );
    } else {
      const color = isCompleted
        ? p.inkTertiary
        : overdue
          ? p.danger
          : task.alertMode === 'alarm' || snoozed
            ? p.amberInk
            : task.alertMode === 'notification'
              ? p.blue
              : p.inkTertiary;
      const icon =
        task.alertMode === 'alarm'
          ? ('alarm.fill' as const)
          : task.alertMode === 'notification'
            ? ('bell.fill' as const)
            : null;
      meta = (
        <View style={s.metaRow}>
          {icon && <AppIcon name={icon} size={12} color={color} />}
          <Text style={[s.metaText, { color }]}>
            {snoozed ? `Snoozed to ${when}` : when}
          </Text>
        </View>
      );
    }
  }

  const dragSubtitle = time
    ? formatDueLabel(time, new Date(), taskHasTime)
    : task.notes?.trim() || undefined;

  return (
    <Animated.View
      ref={rowRef}
      collapsable={false}
      style={{
        transform: [{ translateY: rowShiftY }],
        opacity: isBeingDragged ? 0 : 1,
      }}
    >
      <SwipeToDeleteRow
        id={task.id}
        disabled={isBeingDragged}
        onDelete={handleSwipeDelete}
        surfaceInsetHorizontal={isReminders ? 6 : 8}
        surfaceBorderRadius={isReminders ? 22 : 10}
      >
      <Pressable
        onPress={expandThis}
        onLongPress={
          canDragTask
            ? () => beginTaskDrag?.(task, rowRef.current, dragSubtitle)
            : showRowMenu
        }
        onPressOut={canDragTask ? () => endTaskDragIfUnclaimed?.() : undefined}
        delayLongPress={canDragTask ? 220 : 350}
        style={({ pressed }) => [
          isReminders ? s.remindersRow : s.row,
          !isReminders && dimmed && s.rowDimmed,
          pressed && {
            backgroundColor: isReminders
              ? p.scheme === 'dark'
                ? 'rgba(255,255,255,0.06)'
                : 'rgba(0,0,0,0.04)'
              : p.blueSoft,
          },
        ]}
      >
      <View style={isReminders ? s.remindersCheck : s.check}>
        <Checkbox
          checked={isCompleted}
          onPress={onToggle}
          variant={isReminders ? 'circle' : 'square'}
          size={isReminders ? 22 : 20}
          accentColor={resolvedAccent}
          label={`${isCompleted ? 'Reopen' : 'Complete'} ${task.title}`}
        />
      </View>
      <View style={isReminders ? s.remindersBody : s.body}>
        <View style={s.titleInlineRow}>
          <Text
            style={[
              isReminders ? s.remindersTitle : s.title,
              isCompleted && { color: p.inkTertiary },
            ]}
            numberOfLines={2}
          >
            {task.title}
          </Text>
        </View>
        {contextLabel ? (
          <Text style={s.context} numberOfLines={1}>
            {contextLabel}
          </Text>
        ) : null}
        {task.notes?.trim() ? (
          <Text style={isReminders ? s.remindersNotes : s.notes} numberOfLines={2}>
            {task.notes.trim()}
          </Text>
        ) : null}
        {meta}
      </View>
      </Pressable>
      </SwipeToDeleteRow>
    </Animated.View>
  );
}

function renderHighlighted(
  text: string,
  spans: HighlightSpan[] | undefined,
  s: ReturnType<typeof makeStyles>
) {
  if (!spans || spans.length === 0) return <Text>{text}</Text>;
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  for (const span of spans) {
    if (span.start > cursor) {
      parts.push(<Text key={`t-${cursor}`}>{text.slice(cursor, span.start)}</Text>);
    }
    parts.push(
      <Text key={`h-${span.start}`} style={s.inlineTime}>
        {text.slice(span.start, span.end)}
      </Text>
    );
    cursor = span.end;
  }
  if (cursor < text.length) {
    parts.push(<Text key={`t-${cursor}`}>{text.slice(cursor)}</Text>);
  }
  return <Text>{parts}</Text>;
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
      marginHorizontal: 8,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 10,
    },
    remindersRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 15,
      paddingHorizontal: 18,
      paddingVertical: 11,
    },
    remindersCheck: { paddingTop: 0 },
    remindersBody: { flex: 1, gap: 3 },
    remindersTitle: {
      fontSize: 17,
      lineHeight: 22,
      fontWeight: '400',
      color: p.scheme === 'dark' ? '#FFFFFF' : '#000000',
      flexShrink: 1,
    },
    remindersNotes: {
      fontSize: 15,
      lineHeight: 20,
      color: '#8E8E93',
    },
    remindersMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      marginTop: 1,
      flexWrap: 'wrap',
    },
    remindersRepeatMeta: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    remindersFlagTrailing: {
      paddingTop: 4,
    },
    remindersMetaText: {
      fontSize: 15,
      lineHeight: 20,
      fontWeight: '400',
      fontVariant: ['tabular-nums'],
    },
    remindersRowWrap: {
      marginHorizontal: 6,
      marginVertical: 0,
      borderRadius: 22,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: 'transparent',
    },
    remindersExpandedShadow: {
      boxShadow:
        p.scheme === 'dark'
          ? '0px 6px 24px rgba(0, 0, 0, 0.45)'
          : '0px 4px 20px rgba(0, 0, 0, 0.08)',
    },
    animatedMeasureAbs: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
    },
    remindersRowInner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 15,
      paddingHorizontal: 12,
      paddingVertical: 11,
    },
    remindersExpandedTitleRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
    },
    remindersInlineTitle: {
      flex: 1,
      fontSize: 17,
      lineHeight: 22,
      fontWeight: '400',
      color: p.scheme === 'dark' ? '#FFFFFF' : '#000000',
      padding: 0,
      margin: 0,
      textAlignVertical: 'top',
    },
    remindersInfoBtn: {
      paddingTop: 1,
    },
    remindersInlineNotes: {
      fontSize: 14.5,
      lineHeight: 19,
      fontWeight: '400',
      color: p.inkSecondary,
      padding: 0,
      marginTop: 2,
      minHeight: 19,
    },
    remindersPillsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingTop: 10,
      paddingRight: 4,
    },
    remindersPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
    },
    remindersPillText: {
      fontSize: 14,
      fontWeight: '500',
      fontVariant: ['tabular-nums'],
    },
    remindersExpandedDivider: {
      height: StyleSheet.hairlineWidth,
      marginLeft: 55,
      backgroundColor: p.hairline,
    },
    rowDimmed: {
      opacity: 0.42,
    },
    check: { paddingTop: 2 },
    body: { flex: 1, gap: 2 },
    titleInlineRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      flexWrap: 'wrap',
    },
    title: {
      fontSize: 17,
      lineHeight: 22,
      color: p.ink,
      flexShrink: 1,
    },
    context: { fontSize: 13, color: p.inkTertiary },
    notes: { fontSize: 13, lineHeight: 18, color: p.inkTertiary },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    metaText: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
    snooze: {
      alignSelf: 'center',
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: p.amberSoft,
    },
    snoozeText: {
      fontSize: 13,
      fontWeight: '700',
      color: p.amberInk,
      fontVariant: ['tabular-nums'],
    },

    // Expanded card (Things 3 style)
    card: {
      marginHorizontal: 12,
      marginVertical: 8,
      paddingHorizontal: 14,
      paddingTop: 14,
      paddingBottom: 12,
      borderRadius: 14,
      backgroundColor: p.card,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.hairline,
      gap: 12,
    },
    cardTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
    },
    cardInputs: {
      flex: 1,
      gap: 4,
    },
    infoBtn: {
      paddingTop: 1,
      paddingLeft: 4,
    },
    inlineTitle: {
      fontSize: 17,
      lineHeight: 22,
      fontWeight: '600',
      color: p.ink,
      padding: 0,
    },
    inlineTime: {
      backgroundColor: p.blueSoft,
      color: p.blue,
      fontWeight: '600',
    },
    inlineNotes: {
      fontSize: 14,
      lineHeight: 19,
      color: p.inkSecondary,
      padding: 0,
      minHeight: 20,
    },

    // Card bottom row
    cardBottomRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingLeft: 32,
      marginTop: 2,
    },
    tagsWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      flex: 1,
    },
    dueTag: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    dueTagText: {
      fontSize: 13,
      fontWeight: '600',
      fontVariant: ['tabular-nums'],
    },
    iconStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },
    stripIconBtn: {
      padding: 2,
    },
  });
}
