import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActionSheetIOS,
  Alert,
  Animated,
  Keyboard,
  LayoutAnimation,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useTasks } from '../store/taskStore';
import { depth, type Palette, usePalette } from '../theme/theme';
import type { ChecklistItem, TaskItem } from '../types/task';
import { effectiveAlertTime, effectiveTime, startOfDay } from '../utils/groups';
import {
  formatDueLabel,
  formatTimeShort,
  parseSmartTime,
  type HighlightSpan,
} from '../utils/smartTimeParser';
import { Checkbox } from './Checkbox';
import { useDropRowRegistration, useEnsureVisible, useTaskDrag } from './Chrome';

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
  /** Optional section key override for drag-and-drop grouping (defaults to task.headingId). */
  sectionId?: string;
}

function makeChecklistId(): string {
  return `chk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function TaskRow({
  task,
  onToggle,
  onPress,
  onSnooze,
  showDate = false,
  hideContext = false,
  sectionId,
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
  const dimmed = expandedTaskId !== null && !expanded;
  const ensureVisible = useEnsureVisible();
  const cardRef = useRef<React.ComponentRef<typeof View>>(null);
  const rowRef = useRef<React.ComponentRef<typeof View>>(null);

  const rowShiftY = useDropRowRegistration(task.id, rowRef, sectionId ?? task.headingId);
  const { canDragTask, draggingTaskId, beginTaskDrag, endTaskDragIfUnclaimed } = useTaskDrag();
  const isBeingDragged = draggingTaskId === task.id;

  const [draftTitle, setDraftTitle] = useState(task.title);
  const [draftNotes, setDraftNotes] = useState(task.notes ?? '');
  const [draftChecklist, setDraftChecklist] = useState<ChecklistItem[]>(
    task.checklist ?? []
  );
  const [focusChecklistId, setFocusChecklistId] = useState<string | null>(null);

  const draftTitleRef = useRef(draftTitle);
  draftTitleRef.current = draftTitle;
  const draftNotesRef = useRef(draftNotes);
  draftNotesRef.current = draftNotes;
  const draftChecklistRef = useRef(draftChecklist);
  draftChecklistRef.current = draftChecklist;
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
    const cleanedChecklist = draftChecklistRef.current
      .map((item) => ({ ...item, title: item.title.trim() }))
      .filter((item) => item.title.length > 0);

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
    const prevChecklist = task.checklist ?? [];
    if (JSON.stringify(cleanedChecklist) !== JSON.stringify(prevChecklist)) {
      patch.checklist = cleanedChecklist;
    }
    if (det) {
      patch.dueAt = det.dueAt;
      patch.hasTime = det.hasExplicitTime;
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
    task.checklist,
    task.alertMode,
    draftTaskId,
    settings.defaultAlertMode,
    updateTask,
    deleteTask,
    clearDraftId,
  ]);

  useEffect(() => {
    if (wasExpandedRef.current && !expanded) {
      commitDraft();
      setFocusChecklistId(null);
    } else if (!wasExpandedRef.current && expanded) {
      setDraftTitle(task.title);
      setDraftNotes(task.notes ?? '');
      setDraftChecklist(task.checklist ?? []);
    }
    wasExpandedRef.current = expanded;
  }, [expanded, commitDraft, task.title, task.notes, task.checklist]);

  useEffect(() => {
    if (!expanded) {
      setDraftTitle(task.title);
      setDraftNotes(task.notes ?? '');
      setDraftChecklist(task.checklist ?? []);
    }
  }, [task.title, task.notes, task.checklist, expanded]);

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
  const alertTime = effectiveAlertTime(task, settings.defaultAllDayMinutes);
  const taskHasTime = task.hasTime !== false;
  const overdue = !task.completed && Boolean(alertTime && alertTime < now);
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

  const handleDelete = () => {
    Keyboard.dismiss();
    clearDraftId(task.id);
    setExpandedTaskId(null);
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    const isEmptyDraft = draftTaskId === task.id && !draftTitleRef.current.trim();
    void deleteTask(task.id, isEmptyDraft ? { permanent: true } : undefined);
  };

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

  const addChecklistItem = () => {
    void Haptics.selectionAsync();
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    const nextItem: ChecklistItem = {
      id: makeChecklistId(),
      title: '',
      completed: false,
    };
    setDraftChecklist((prev) => [...prev, nextItem]);
    setFocusChecklistId(nextItem.id);
  };

  const toggleChecklistItem = (itemId: string) => {
    void Haptics.selectionAsync();
    setDraftChecklist((prev) =>
      prev.map((item) =>
        item.id === itemId ? { ...item, completed: !item.completed } : item
      )
    );
  };

  const updateChecklistTitle = (itemId: string, text: string) => {
    setDraftChecklist((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, title: text } : item))
    );
  };

  const removeChecklistItem = (itemId: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setDraftChecklist((prev) => prev.filter((item) => item.id !== itemId));
  };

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
                autoFocus={!focusChecklistId}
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
              <Ionicons name="information-circle-outline" size={21} color={p.blue} />
            </Pressable>
          </View>

          {/* Inline Subtask Checklist (Things 3 style) */}
          {draftChecklist.length > 0 && (
            <View style={s.checklistWrap}>
              {draftChecklist.map((item, idx) => (
                <React.Fragment key={item.id}>
                  {idx > 0 && <View style={s.checklistDivider} />}
                  <View style={s.checklistRow}>
                    <Pressable
                      onPress={() => toggleChecklistItem(item.id)}
                      hitSlop={8}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: item.completed }}
                      style={s.checklistCheck}
                    >
                      {item.completed ? (
                        <Ionicons name="checkmark" size={15} color={p.inkTertiary} />
                      ) : (
                        <View style={s.checklistCircle} />
                      )}
                    </Pressable>
                    <TextInput
                      value={item.title}
                      onChangeText={(text) => updateChecklistTitle(item.id, text)}
                      placeholder="Checklist item"
                      placeholderTextColor={p.inkTertiary}
                      autoFocus={focusChecklistId === item.id}
                      returnKeyType="next"
                      onSubmitEditing={() => {
                        if (item.title.trim()) addChecklistItem();
                      }}
                      style={[
                        s.checklistInput,
                        item.completed && s.checklistInputDone,
                      ]}
                    />
                    <Pressable
                      onPress={() => removeChecklistItem(item.id)}
                      hitSlop={8}
                      accessibilityLabel="Remove checklist item"
                      style={({ pressed }) => [s.checklistRemove, pressed && { opacity: 0.5 }]}
                    >
                      <Ionicons name="close" size={14} color={p.inkTertiary} />
                    </Pressable>
                  </View>
                </React.Fragment>
              ))}
            </View>
          )}

          {/* Bottom row: Active schedule tags (left) + minimal monochrome icon bar (right) */}
          <View style={s.cardBottomRow}>
            <View style={s.tagsWrap}>
              {displayDue ? (
                <Pressable
                  onPress={() => {
                    commitAndClose();
                    onPress();
                  }}
                  style={({ pressed }) => [s.dueTag, pressed && { opacity: 0.7 }]}
                >
                  <Ionicons
                    name={
                      alarmOn
                        ? 'alarm'
                        : task.alertMode === 'notification'
                          ? 'notifications'
                          : 'calendar-outline'
                    }
                    size={12}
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
                <Ionicons
                  name="calendar-outline"
                  size={19}
                  color={displayDue ? p.blue : p.inkTertiary}
                />
              </Pressable>

              <Pressable
                onPress={() => toggleAlarm(!alarmOn)}
                hitSlop={8}
                accessibilityRole="switch"
                accessibilityLabel="Toggle alarm"
                accessibilityState={{ checked: alarmOn }}
                style={({ pressed }) => [s.stripIconBtn, pressed && { opacity: 0.5 }]}
              >
                <Ionicons
                  name={alarmOn ? 'alarm' : 'alarm-outline'}
                  size={19}
                  color={alarmOn ? p.amberInk : p.inkTertiary}
                />
              </Pressable>

              <Pressable
                onPress={addChecklistItem}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Add checklist item"
                style={({ pressed }) => [s.stripIconBtn, pressed && { opacity: 0.5 }]}
              >
                <Ionicons
                  name="list-outline"
                  size={19}
                  color={draftChecklist.length > 0 ? p.blue : p.inkTertiary}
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
    const color = task.completed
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
        ? 'alarm'
        : task.alertMode === 'notification'
          ? 'notifications'
          : null;
    const differentDay = startOfDay(time) !== startOfDay(now);
    const when = !taskHasTime
      ? formatDueLabel(time, new Date(), false)
      : showDate || differentDay
        ? formatDueLabel(time)
        : formatTimeShort(time);
    meta = (
      <View style={s.metaRow}>
        {icon && <Ionicons name={icon} size={12} color={color} />}
        <Text style={[s.metaText, { color }]}>
          {snoozed ? `Snoozed to ${when}` : when}
        </Text>
      </View>
    );
  }

  const checklistCount = task.checklist?.length ?? 0;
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
          s.row,
          dimmed && s.rowDimmed,
          pressed && { backgroundColor: p.blueSoft },
        ]}
      >
      <View style={s.check}>
        <Checkbox
          checked={task.completed}
          onPress={onToggle}
          label={`${task.completed ? 'Reopen' : 'Complete'} ${task.title}`}
        />
      </View>
      <View style={s.body}>
        <View style={s.titleInlineRow}>
          <Text
            style={[s.title, task.completed && { color: p.inkTertiary }]}
            numberOfLines={2}
          >
            {task.title}
          </Text>
          {checklistCount > 0 && (
            <View style={s.inlineIndicators}>
              <Ionicons name="list-outline" size={14} color={p.inkTertiary} />
            </View>
          )}
        </View>
        {contextLabel ? (
          <Text style={s.context} numberOfLines={1}>
            {contextLabel}
          </Text>
        ) : null}
        {task.notes?.trim() ? (
          <Text style={s.notes} numberOfLines={2}>
            {task.notes.trim()}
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
    inlineIndicators: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      opacity: 0.75,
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

    // Subtask checklist
    checklistWrap: {
      paddingLeft: 32,
      marginTop: 2,
    },
    checklistDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: p.hairline,
    },
    checklistRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      minHeight: 36,
      paddingVertical: 4,
    },
    checklistCheck: {
      width: 18,
      height: 18,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checklistCircle: {
      width: 15,
      height: 15,
      borderRadius: 7.5,
      borderWidth: 1.75,
      borderColor: p.blue,
    },
    checklistInput: {
      flex: 1,
      fontSize: 15,
      lineHeight: 20,
      color: p.ink,
      padding: 0,
    },
    checklistInputDone: {
      color: p.inkTertiary,
      textDecorationLine: 'line-through',
    },
    checklistRemove: {
      padding: 4,
      opacity: 0.65,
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
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 7,
      backgroundColor: p.sunken,
    },
    dueTagText: {
      fontSize: 12,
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
