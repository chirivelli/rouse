import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActionSheetIOS,
  KeyboardAvoidingView,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useTasks } from '../store/taskStore';
import { blueGradient, depth, type Palette, usePalette } from '../theme/theme';
import type { AlertMode, ChecklistItem } from '../types/task';
import {
  formatDueLabel,
  parseSmartTime,
  type HighlightSpan,
} from '../utils/smartTimeParser';

interface QuickAddModalProps {
  visible: boolean;
  onClose: () => void;
  defaultProjectId?: string;
  defaultAreaId?: string;
}

function makeChecklistId(): string {
  return `chk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Things 3 floating Quick-Add card (opened when dropping Magic Plus on the
 * bottom-left Inbox target).
 */
export function QuickAddModal({
  visible,
  onClose,
  defaultProjectId,
  defaultAreaId,
}: QuickAddModalProps) {
  const p = usePalette();
  const s = useMemo(() => makeStyles(p), [p]);
  const { addTask, projects, areas, settings } = useTasks();

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [focusChecklistId, setFocusChecklistId] = useState<string | null>(null);
  const [projectId, setProjectId] = useState<string | undefined>(defaultProjectId);
  const [areaId, setAreaId] = useState<string | undefined>(defaultAreaId);
  const [manualDueAt, setManualDueAt] = useState<number | undefined>(undefined);
  const [alarmEnabled, setAlarmEnabled] = useState(
    settings.defaultAlertMode === 'alarm'
  );

  useEffect(() => {
    if (visible) {
      setTitle('');
      setNotes('');
      setChecklist([]);
      setFocusChecklistId(null);
      setProjectId(defaultProjectId);
      setAreaId(defaultAreaId);
      setManualDueAt(undefined);
      setAlarmEnabled(settings.defaultAlertMode === 'alarm');
    }
  }, [visible, defaultProjectId, defaultAreaId, settings.defaultAlertMode]);

  const detection = useMemo(() => {
    if (!settings.smartTimeDetectionEnabled || !title.trim()) return null;
    return parseSmartTime(title);
  }, [title, settings.smartTimeDetectionEnabled]);

  const effectiveDue = manualDueAt ?? detection?.dueAt;
  const canSave = title.trim().length > 0;

  const destinationLabel = useMemo(() => {
    if (projectId) {
      return projects.find((pr) => pr.id === projectId)?.name ?? 'Inbox';
    }
    if (areaId) {
      return areas.find((ar) => ar.id === areaId)?.name ?? 'Inbox';
    }
    return 'Inbox';
  }, [projectId, areaId, projects, areas]);

  const pickDestination = () => {
    void Haptics.selectionAsync();
    const activeProjects = projects.filter((pr) => !pr.completed);
    const options: { label: string; projectId?: string; areaId?: string }[] = [
      { label: 'Inbox', projectId: undefined, areaId: undefined },
      ...activeProjects.map((pr) => ({
        label: pr.name,
        projectId: pr.id,
        areaId: pr.areaId,
      })),
      ...areas.map((ar) => ({
        label: ar.name,
        projectId: undefined,
        areaId: ar.id,
      })),
    ];

    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: 'Destination',
          options: ['Cancel', ...options.map((o) => o.label)],
          cancelButtonIndex: 0,
        },
        (idx) => {
          if (idx === 0) return;
          const picked = options[idx - 1];
          if (!picked) return;
          setProjectId(picked.projectId);
          setAreaId(picked.areaId);
        }
      );
    }
  };

  const pickQuickWhen = () => {
    void Haptics.selectionAsync();
    const now = new Date();
    const in1h = new Date(now.getTime() + 60 * 60 * 1000);
    in1h.setSeconds(0, 0);

    const tonight = new Date(now);
    tonight.setHours(20, 0, 0, 0);
    if (tonight.getTime() <= now.getTime()) {
      tonight.setDate(tonight.getDate() + 1);
    }

    const tomorrowMorning = new Date(now);
    tomorrowMorning.setDate(tomorrowMorning.getDate() + 1);
    tomorrowMorning.setHours(9, 0, 0, 0);

    if (Platform.OS === 'ios') {
      const opts = [
        'Cancel',
        'In 1 hour',
        'Tonight (8:00 PM)',
        'Tomorrow (9:00 AM)',
        ...(effectiveDue ? ['Clear Date'] : []),
      ];
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: 'When',
          options: opts,
          cancelButtonIndex: 0,
          destructiveButtonIndex: effectiveDue ? 4 : undefined,
        },
        (idx) => {
          if (idx === 1) setManualDueAt(in1h.getTime());
          else if (idx === 2) setManualDueAt(tonight.getTime());
          else if (idx === 3) setManualDueAt(tomorrowMorning.getTime());
          else if (idx === 4) setManualDueAt(undefined);
        }
      );
    }
  };

  const addChecklistItem = () => {
    void Haptics.selectionAsync();
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    const next: ChecklistItem = {
      id: makeChecklistId(),
      title: '',
      completed: false,
    };
    setChecklist((prev) => [...prev, next]);
    setFocusChecklistId(next.id);
  };

  const handleSave = async () => {
    if (!canSave) return;
    const cleanTitle = (detection?.cleanTitle || title).trim();
    const cleanedChecklist = checklist
      .map((item) => ({ ...item, title: item.title.trim() }))
      .filter((item) => item.title.length > 0);
    const alertMode: AlertMode = effectiveDue
      ? alarmEnabled
        ? 'alarm'
        : 'notification'
      : 'none';

    await addTask({
      title: cleanTitle,
      notes: notes.trim() || undefined,
      checklist: cleanedChecklist.length > 0 ? cleanedChecklist : undefined,
      projectId,
      areaId,
      dueAt: effectiveDue,
      alertMode,
      detectedPhrase: detection?.matchedText,
    });
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={s.backdrop} onPress={onClose}>
        <KeyboardAvoidingView
          style={s.avoider}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable
            style={[s.card, { boxShadow: depth(p).card }]}
            onPress={(e) => e.stopPropagation()}
          >
            <ScrollView
              bounces={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={s.cardBody}
            >
              {/* Top row: Checkbox + Title + Close X */}
              <View style={s.topRow}>
                <View style={s.fakeCheckbox} />
                <View style={s.inputs}>
                  <TextInput
                    onChangeText={setTitle}
                    placeholder="New To-Do"
                    placeholderTextColor={p.inkTertiary}
                    multiline
                    autoFocus={!focusChecklistId}
                    returnKeyType="done"
                    submitBehavior="blurAndSubmit"
                    onSubmitEditing={() => void handleSave()}
                    style={s.titleInput}
                  >
                    {title.length > 0
                      ? renderHighlighted(title, detection?.highlightSpans, s)
                      : null}
                  </TextInput>
                  <TextInput
                    value={notes}
                    onChangeText={setNotes}
                    placeholder="Notes"
                    placeholderTextColor={p.inkTertiary}
                    multiline
                    style={s.notesInput}
                  />
                </View>
                <Pressable
                  onPress={onClose}
                  hitSlop={10}
                  accessibilityLabel="Close"
                  style={({ pressed }) => [s.closeBtn, pressed && { opacity: 0.6 }]}
                >
                  <Ionicons name="close" size={17} color={p.inkSecondary} />
                </Pressable>
              </View>

              {/* Optional inline checklist */}
              {checklist.length > 0 && (
                <View style={s.checklistWrap}>
                  {checklist.map((item, idx) => (
                    <React.Fragment key={item.id}>
                      {idx > 0 && <View style={s.checklistDivider} />}
                      <View style={s.checklistRow}>
                        <View style={s.checklistCircle} />
                        <TextInput
                          value={item.title}
                          onChangeText={(text) =>
                            setChecklist((prev) =>
                              prev.map((c) =>
                                c.id === item.id ? { ...c, title: text } : c
                              )
                            )
                          }
                          placeholder="Checklist item"
                          placeholderTextColor={p.inkTertiary}
                          autoFocus={focusChecklistId === item.id}
                          returnKeyType="next"
                          onSubmitEditing={() => {
                            if (item.title.trim()) addChecklistItem();
                          }}
                          style={s.checklistInput}
                        />
                        <Pressable
                          onPress={() =>
                            setChecklist((prev) =>
                              prev.filter((c) => c.id !== item.id)
                            )
                          }
                          hitSlop={8}
                        >
                          <Ionicons name="close" size={14} color={p.inkTertiary} />
                        </Pressable>
                      </View>
                    </React.Fragment>
                  ))}
                </View>
              )}

              {/* Scheduled tag + monochrome icon strip */}
              <View style={s.toolsRow}>
                <View style={s.tagsSlot}>
                  {effectiveDue ? (
                    <Pressable onPress={pickQuickWhen} style={s.dueTag}>
                      <Ionicons
                        name={alarmEnabled ? 'alarm' : 'calendar-outline'}
                        size={12}
                        color={alarmEnabled ? p.amberInk : p.blue}
                      />
                      <Text
                        style={[
                          s.dueTagText,
                          { color: alarmEnabled ? p.amberInk : p.blue },
                        ]}
                      >
                        {formatDueLabel(effectiveDue)}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>

                <View style={s.iconStrip}>
                  <Pressable
                    onPress={pickQuickWhen}
                    hitSlop={8}
                    accessibilityLabel="Schedule"
                    style={({ pressed }) => [pressed && { opacity: 0.5 }]}
                  >
                    <Ionicons
                      name="calendar-outline"
                      size={19}
                      color={effectiveDue ? p.blue : p.inkTertiary}
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setAlarmEnabled((v) => !v);
                    }}
                    hitSlop={8}
                    accessibilityLabel="Toggle alarm"
                    style={({ pressed }) => [pressed && { opacity: 0.5 }]}
                  >
                    <Ionicons
                      name={alarmEnabled ? 'alarm' : 'alarm-outline'}
                      size={19}
                      color={alarmEnabled && effectiveDue ? p.amberInk : p.inkTertiary}
                    />
                  </Pressable>
                  <Pressable
                    onPress={addChecklistItem}
                    hitSlop={8}
                    accessibilityLabel="Add checklist"
                    style={({ pressed }) => [pressed && { opacity: 0.5 }]}
                  >
                    <Ionicons
                      name="list-outline"
                      size={19}
                      color={checklist.length > 0 ? p.blue : p.inkTertiary}
                    />
                  </Pressable>
                </View>
              </View>
            </ScrollView>

            {/* Footer bar: Destination (left) + Blue Save pill (right) */}
            <View style={s.footer}>
              <Pressable
                onPress={pickDestination}
                hitSlop={8}
                style={({ pressed }) => [s.destBtn, pressed && { opacity: 0.65 }]}
              >
                <Ionicons
                  name={
                    projectId
                      ? 'ellipse-outline'
                      : areaId
                        ? 'cube-outline'
                        : 'file-tray-outline'
                  }
                  size={16}
                  color={p.inkSecondary}
                />
                <Text style={s.destText} numberOfLines={1}>
                  {destinationLabel}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => void handleSave()}
                disabled={!canSave}
                style={({ pressed }) => [
                  s.saveBtn,
                  {
                    backgroundImage: blueGradient(p),
                    boxShadow: canSave ? depth(p).pill : undefined,
                    opacity: canSave ? (pressed ? 0.8 : 1) : 0.4,
                  },
                ]}
              >
                <Text style={s.saveText}>Save</Text>
              </Pressable>
            </View>
          </Pressable>
        </KeyboardAvoidingView>
      </Pressable>
    </Modal>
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
    backdrop: {
      flex: 1,
      backgroundColor: p.backdrop,
      justifyContent: 'flex-start',
      paddingTop: 72,
      paddingHorizontal: 14,
    },
    avoider: {
      width: '100%',
    },
    card: {
      backgroundColor: p.card,
      borderRadius: 18,
      overflow: 'hidden',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.hairline,
      maxHeight: 360,
    },
    cardBody: {
      paddingHorizontal: 16,
      paddingTop: 16,
      paddingBottom: 12,
      gap: 12,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
    },
    fakeCheckbox: {
      width: 20,
      height: 20,
      borderRadius: 5,
      borderWidth: 1.75,
      borderColor: p.checkbox,
      marginTop: 2,
    },
    inputs: {
      flex: 1,
      gap: 4,
    },
    titleInput: {
      fontSize: 18,
      lineHeight: 23,
      fontWeight: '600',
      color: p.ink,
      padding: 0,
    },
    inlineTime: {
      backgroundColor: p.blueSoft,
      color: p.blue,
      fontWeight: '600',
    },
    notesInput: {
      fontSize: 15,
      lineHeight: 20,
      color: p.inkSecondary,
      padding: 0,
      minHeight: 42,
    },
    closeBtn: {
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: p.sunken,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checklistWrap: {
      paddingLeft: 32,
    },
    checklistDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: p.hairline,
    },
    checklistRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      minHeight: 34,
      paddingVertical: 4,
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
      color: p.ink,
      padding: 0,
    },
    toolsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingLeft: 32,
      paddingTop: 4,
    },
    tagsSlot: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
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
      gap: 16,
    },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 11,
      backgroundColor: p.cardFooter,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderColor: p.hairline,
    },
    destBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      maxWidth: '60%',
    },
    destText: {
      fontSize: 15,
      fontWeight: '500',
      color: p.inkSecondary,
    },
    saveBtn: {
      paddingHorizontal: 22,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: p.blue,
    },
    saveText: {
      fontSize: 15,
      fontWeight: '700',
      color: '#FFFFFF',
    },
  });
}
