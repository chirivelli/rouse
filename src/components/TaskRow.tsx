import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  LayoutAnimation,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useTasks } from '../store/taskStore';
import { depth, type Palette, usePalette } from '../theme/theme';
import type { AlertMode, TaskItem } from '../types/task';
import { effectiveTime, startOfDay } from '../utils/groups';
import {
  formatDueLabel,
  formatTimeShort,
  parseSmartTime,
  type HighlightSpan,
} from '../utils/smartTimeParser';
import { Checkbox } from './Checkbox';
import { useEnsureVisible } from './Chrome';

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
}

export function TaskRow({
  task,
  onToggle,
  onPress,
  onSnooze,
  showDate = false,
  hideContext = false,
}: TaskRowProps) {
  const p = usePalette();
  const s = useMemo(() => makeStyles(p), [p]);
  const {
    projects,
    areas,
    updateTask,
    deleteTask,
    settings,
    expandedTaskId,
    draftTaskId,
    setExpandedTaskId,
    clearDraftId,
  } = useTasks();

  const expanded = expandedTaskId === task.id;
  const ensureVisible = useEnsureVisible();
  const cardRef = useRef<React.ComponentRef<typeof View>>(null);
  const [draftTitle, setDraftTitle] = useState(task.title);
  const [draftNotes, setDraftNotes] = useState(task.notes ?? '');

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
        void deleteTask(task.id);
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
      patch.dueAt = det.dueAt;
      if (task.alertMode === 'none') {
        patch.alertMode = settings.defaultAlertMode;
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

  useEffect(() => {
    if (wasExpandedRef.current && !expanded) {
      // Auto-save when another task takes focus or this card collapses
      commitDraft();
    } else if (!wasExpandedRef.current && expanded) {
      setDraftTitle(task.title);
      setDraftNotes(task.notes ?? '');
    }
    wasExpandedRef.current = expanded;
  }, [expanded, commitDraft, task.title, task.notes]);

  useEffect(() => {
    if (!expanded) {
      setDraftTitle(task.title);
      setDraftNotes(task.notes ?? '');
    }
  }, [task.title, task.notes, expanded]);

  useEffect(() => {
    if (!expanded || !ensureVisible) return;
    const scrollCardIntoView = () => {
      ensureVisible(cardRef.current);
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
    if (task.projectId) {
      return projects.find((pr) => pr.id === task.projectId)?.name;
    }
    if (task.areaId) {
      return areas.find((a) => a.id === task.areaId)?.name;
    }
    return undefined;
  }, [hideContext, task.projectId, task.areaId, projects, areas]);

  const now = Date.now();
  const time = effectiveTime(task);
  const overdue = !task.completed && Boolean(time && time < now);
  const snoozed = !task.completed && Boolean(task.snoozedUntil && task.snoozedUntil > now);

  const expandThis = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedTaskId(task.id);
  };

  const commitAndClose = () => {
    commitDraft();
    Keyboard.dismiss();
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedTaskId(null);
  };

  const toggleAlarm = (enabled: boolean) => {
    void Haptics.selectionAsync();
    const patch: Parameters<typeof updateTask>[1] = {
      alertMode: enabled ? 'alarm' : 'notification',
    };
    if (!task.dueAt) {
      const soon = new Date(Date.now() + 60 * 60 * 1000);
      soon.setSeconds(0, 0);
      patch.dueAt = soon.getTime();
    }
    void updateTask(task.id, patch);
  };

  if (expanded) {
    const displayDue = detection?.dueAt ?? time;
    return (
      <View ref={cardRef} collapsable={false}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[s.card, { boxShadow: depth(p).card }]}
        >
        <View style={s.cardTop}>
          <View style={s.check}>
            <Checkbox
              checked={task.completed}
              onPress={onToggle}
              label={`${task.completed ? 'Reopen' : 'Complete'} ${task.title}`}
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
        </View>

        {/* Inline datetime + Alarm / Notification / Off + More controls */}
        <View style={s.inlineControls}>
          <Pressable
            onPress={() => {
              commitAndClose();
              onPress();
            }}
            style={({ pressed }) => [s.whenPill, pressed && { opacity: 0.6 }]}
          >
            <Ionicons
              name="calendar-outline"
              size={13}
              color={displayDue ? p.blue : p.inkTertiary}
            />
            <Text
              style={[
                s.whenText,
                { color: displayDue ? p.blue : p.inkTertiary },
              ]}
              numberOfLines={1}
            >
              {displayDue ? formatDueLabel(displayDue) : 'Add date & time'}
            </Text>
          </Pressable>

          <View style={s.alarmToggleRow}>
            <View style={s.alarmToggleLeft}>
              <Ionicons
                name={task.alertMode === 'alarm' ? 'alarm' : 'alarm-outline'}
                size={15}
                color={task.alertMode === 'alarm' ? p.amberInk : p.inkSecondary}
              />
              <Text style={s.alarmToggleLabel}>Alarm</Text>
            </View>
            <Switch
              value={task.alertMode === 'alarm'}
              onValueChange={toggleAlarm}
              trackColor={{ false: p.hairline, true: '#34C759' }}
              style={{ transform: [{ scale: 0.82 }] }}
            />
          </View>

          <View style={s.cardFooter}>
            <Pressable
              onPress={() => {
                commitAndClose();
                onPress();
              }}
              hitSlop={8}
              style={({ pressed }) => [s.moreBtn, pressed && { opacity: 0.6 }]}
            >
              <Ionicons name="options-outline" size={15} color={p.blue} />
              <Text style={s.moreText}>More options</Text>
            </Pressable>
          </View>
        </View>
        </Pressable>
      </View>
    );
  }

  let meta: React.ReactNode = null;
  if (task.completed && task.completedAt) {
    meta = (
      <Text style={[s.metaText, { color: p.inkTertiary }]}>
        {formatDueLabel(task.completedAt)}
      </Text>
    );
  } else if (time) {
    const color = overdue
      ? p.danger
      : task.alertMode === 'alarm' || snoozed
        ? p.amberInk
        : task.alertMode === 'notification'
          ? p.blue
          : p.inkTertiary;
    const icon =
      task.alertMode === 'alarm'
        ? 'alarm'
        : task.alertMode === 'notification'
          ? 'notifications'
          : null;
    const differentDay = startOfDay(time) !== startOfDay(now);
    const when = showDate || differentDay ? formatDueLabel(time) : formatTimeShort(time);
    meta = (
      <View style={s.metaRow}>
        {icon && <Ionicons name={icon} size={12} color={color} />}
        <Text style={[s.metaText, { color }]}>
          {snoozed ? `Snoozed to ${when}` : when}
        </Text>
      </View>
    );
  }

  return (
    <Pressable
      onPress={expandThis}
      style={({ pressed }) => [s.row, pressed && { backgroundColor: p.blueSoft }]}
    >
      <View style={s.check}>
        <Checkbox
          checked={task.completed}
          onPress={onToggle}
          label={`${task.completed ? 'Reopen' : 'Complete'} ${task.title}`}
        />
      </View>
      <View style={s.body}>
        <Text
          style={[s.title, task.completed && { color: p.inkTertiary }]}
          numberOfLines={2}
        >
          {task.title}
        </Text>
        {contextLabel ? (
          <Text style={s.context} numberOfLines={1}>
            {contextLabel}
          </Text>
        ) : task.notes ? (
          <Text style={s.notes} numberOfLines={1}>
            {task.notes}
          </Text>
        ) : null}
        {meta}
      </View>
      {overdue && onSnooze ? (
        <Pressable
          onPress={onSnooze}
          hitSlop={8}
          accessibilityLabel={`Snooze ${task.snoozeMinutes} minutes`}
          style={({ pressed }) => [s.snooze, pressed && { opacity: 0.6 }]}
        >
          <Text style={s.snoozeText}>+{task.snoozeMinutes}m</Text>
        </Pressable>
      ) : null}
    </Pressable>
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
    check: { paddingTop: 2 },
    body: { flex: 1, gap: 2 },
    title: { fontSize: 17, lineHeight: 22, color: p.ink },
    context: { fontSize: 13, color: p.inkTertiary },
    notes: { fontSize: 13, color: p.inkTertiary },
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
    card: {
      marginHorizontal: 12,
      marginVertical: 6,
      padding: 14,
      borderRadius: 14,
      backgroundColor: p.card,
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
    inlineTitle: {
      fontSize: 17,
      lineHeight: 22,
      fontWeight: '500',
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
      minHeight: 22,
    },
    inlineControls: {
      paddingLeft: 32,
      gap: 10,
    },
    whenPill: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 8,
      backgroundColor: p.sunken,
    },
    whenText: {
      fontSize: 13,
      fontWeight: '600',
      fontVariant: ['tabular-nums'],
    },
    alarmToggleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 10,
      backgroundColor: p.sunken,
    },
    alarmToggleLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    alarmToggleLabel: {
      fontSize: 13,
      fontWeight: '600',
      color: p.inkSecondary,
    },
    cardFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: 6,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: p.hairline,
    },
    moreBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    moreText: {
      fontSize: 14,
      fontWeight: '600',
      color: p.blue,
    },
    doneBtn: {
      paddingHorizontal: 14,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: p.blueSoft,
    },
    doneText: {
      fontSize: 14,
      fontWeight: '700',
      color: p.blue,
    },
  });
}
