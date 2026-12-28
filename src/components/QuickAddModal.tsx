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

import { AppIcon } from './AppIcon';
import { useLists, useTaskActions, useTaskSettings } from '../store/taskStore';
import { blueGradient, depth, type Palette, usePalette } from '../theme/theme';
import type { AlertMode } from '../types/task';
import { splitDueTimestamp } from '../utils/due';
import {
  formatDueLabel,
  parseSmartTime,
  type HighlightSpan,
} from '../utils/smartTimeParser';

interface QuickAddModalProps {
  visible: boolean;
  onClose: () => void;
  defaultListId?: string;
}

/**
 * Things 3 floating Quick-Add card (opened when dropping Magic Plus on the
 * bottom-left Inbox target).
 */
export function QuickAddModal({
  visible,
  onClose,
  defaultListId,
}: QuickAddModalProps) {
  const p = usePalette();
  const s = useMemo(() => makeStyles(p), [p]);
  const { lists, listsById } = useLists();
  const { settings } = useTaskSettings();
  const { addTask } = useTaskActions();

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [listId, setListId] = useState<string | undefined>(defaultListId);
  const [manualDueAt, setManualDueAt] = useState<number | undefined>(undefined);
  const [alarmEnabled, setAlarmEnabled] = useState(
    settings.defaultAlertMode === 'alarm'
  );

  useEffect(() => {
    if (visible) {
      setTitle('');
      setNotes('');
      setListId(defaultListId);
      setManualDueAt(undefined);
      setAlarmEnabled(settings.defaultAlertMode === 'alarm');
    }
  }, [visible, defaultListId, settings.defaultAlertMode]);

  const detection = useMemo(() => {
    if (!settings.smartTimeDetectionEnabled || !title.trim()) return null;
    return parseSmartTime(title);
  }, [title, settings.smartTimeDetectionEnabled]);

  const effectiveDue = manualDueAt ?? detection?.dueAt;
  const canSave = title.trim().length > 0;

  const destinationLabel = useMemo(() => {
    if (listId) {
      return listsById.get(listId)?.name ?? 'Inbox';
    }
    return 'Inbox';
  }, [listId, listsById]);

  const pickDestination = () => {
    void Haptics.selectionAsync();
    const options: { label: string; listId?: string }[] = [
      { label: 'Inbox', listId: undefined },
      ...lists.map((l) => ({
        label: l.name,
        listId: l.id,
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
          setListId(picked.listId);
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

  const handleSave = async () => {
    if (!canSave) return;
    const cleanTitle = (detection?.cleanTitle || title).trim();
    const alertMode: AlertMode = effectiveDue
      ? alarmEnabled
        ? 'alarm'
        : 'notification'
      : 'none';

    const includeTime = manualDueAt !== undefined ? true : Boolean(detection?.hasExplicitTime);
    const dueSchedule = effectiveDue !== undefined
      ? splitDueTimestamp(effectiveDue, includeTime)
      : undefined;

    await addTask({
      title: cleanTitle,
      notes: notes.trim() || undefined,
      listId,
      dueDate: dueSchedule?.dueDate,
      dueTime: dueSchedule?.dueTime,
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
                    autoFocus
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
                  <AppIcon name="xmark" size={15} color={p.inkSecondary} weight="semibold" />
                </Pressable>
              </View>

              {/* Scheduled tag + monochrome icon strip */}
              <View style={s.toolsRow}>
                <View style={s.tagsSlot}>
                  {effectiveDue ? (
                    <Pressable
                      onPress={pickQuickWhen}
                      hitSlop={8}
                      style={({ pressed }) => [s.dueTag, pressed && { opacity: 0.7 }]}
                    >
                      <AppIcon
                        name={alarmEnabled ? 'alarm.fill' : 'calendar'}
                        size={13}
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
                  {!effectiveDue && (
                    <Pressable
                      onPress={pickQuickWhen}
                      hitSlop={8}
                      accessibilityLabel="Schedule"
                      style={({ pressed }) => [pressed && { opacity: 0.5 }]}
                    >
                      <AppIcon
                        name="calendar"
                        size={19}
                        color={p.inkTertiary}
                      />
                    </Pressable>
                  )}
                  <Pressable
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setAlarmEnabled((v) => !v);
                    }}
                    hitSlop={8}
                    accessibilityLabel="Toggle alarm"
                    style={({ pressed }) => [pressed && { opacity: 0.5 }]}
                  >
                    <AppIcon
                      name={alarmEnabled ? 'alarm.fill' : 'alarm'}
                      size={19}
                      color={alarmEnabled && effectiveDue ? p.amberInk : p.inkTertiary}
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
                <AppIcon
                  name={listId ? 'list.bullet' : 'tray'}
                  size={15}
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
    },
    dueTagText: {
      fontSize: 13,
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
