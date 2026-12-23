import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SnoozePicker } from '../../components/SnoozePicker';
import { useTasks } from '../../store/taskStore';
import { colors, fonts, radii } from '../../theme/tokens';
import type { AlertMode } from '../../types/task';
import { formatDueLabel, parseSmartTime } from '../../utils/smartTimeParser';

export default function TaskDetailModal() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { tasks, updateTask, deleteTask, snoozeTask } = useTasks();

  const task = useMemo(() => tasks.find((t) => t.id === id), [tasks, id]);

  const [title, setTitle] = useState(task?.title ?? '');
  const [notes, setNotes] = useState(task?.notes ?? '');
  const [dueAt, setDueAt] = useState<number | undefined>(task?.dueAt);
  const [alertMode, setAlertMode] = useState<AlertMode>(
    task?.alertMode ?? 'alarm'
  );
  const [snoozeMinutes, setSnoozeMinutes] = useState<number>(
    task?.snoozeMinutes ?? 9
  );
  const [timePhraseInput, setTimePhraseInput] = useState('');

  const phrasePreview = useMemo(() => {
    if (!timePhraseInput.trim()) return null;
    return parseSmartTime(timePhraseInput);
  }, [timePhraseInput]);

  if (!task) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.missingWrap}>
          <Text style={styles.missingText}>Task not found.</Text>
          <Pressable onPress={() => router.back()} style={styles.saveBtn}>
            <Text style={styles.saveBtnText}>Close</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const applyQuickOffset = (minutesFromNow: number) => {
    void Haptics.selectionAsync();
    const target = new Date(Date.now() + minutesFromNow * 60 * 1000);
    target.setSeconds(0, 0);
    setDueAt(target.getTime());
    if (alertMode === 'none') setAlertMode('alarm');
  };

  const applyTomorrowMorning = () => {
    void Haptics.selectionAsync();
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
    setDueAt(d.getTime());
    if (alertMode === 'none') setAlertMode('alarm');
  };

  const applyPhrase = () => {
    if (!phrasePreview) return;
    void Haptics.selectionAsync();
    setDueAt(phrasePreview.dueAt);
    if (phrasePreview.detectedSnoozeMinutes) {
      setSnoozeMinutes(phrasePreview.detectedSnoozeMinutes);
    }
    if (alertMode === 'none') setAlertMode('alarm');
    setTimePhraseInput('');
  };

  const handleSave = async () => {
    if (!title.trim()) return;
    await updateTask(task.id, {
      title: title.trim(),
      notes: notes.trim() || undefined,
      dueAt,
      alertMode: dueAt ? alertMode : 'none',
      snoozeMinutes,
    });
    router.back();
  };

  const handleSnoozeNow = async () => {
    await snoozeTask(task.id, snoozeMinutes);
    router.back();
  };

  const handleDelete = () => {
    Alert.alert('Delete task', 'This also cancels any scheduled alarm.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteTask(task.id);
          router.back();
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Top Modal Bar */}
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()} hitSlop={10}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
          <Text style={styles.modalTitle}>Edit task</Text>
          <Pressable
            onPress={() => void handleSave()}
            disabled={!title.trim()}
            hitSlop={10}
          >
            <Text
              style={[
                styles.saveLink,
                !title.trim() && { color: colors.hairlineStrong },
              ]}
            >
              Save
            </Text>
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Title & Notes */}
          <View style={styles.panel}>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Task title"
              placeholderTextColor={colors.muted}
              style={styles.titleInput}
            />
            <View style={styles.innerDivider} />
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Notes"
              placeholderTextColor={colors.muted}
              multiline
              style={styles.notesInput}
            />
          </View>

          {/* Schedule & Smart Time Input */}
          <View style={styles.section}>
            <Text style={styles.sectionHeading}>Schedule</Text>
            <View style={styles.panel}>
              <View style={styles.currentDueRow}>
                <View style={styles.dueLeft}>
                  <Ionicons
                    name="time-outline"
                    size={18}
                    color={dueAt ? colors.cobalt : colors.muted}
                  />
                  <Text
                    style={[
                      styles.dueValue,
                      !dueAt && { color: colors.muted },
                    ]}
                  >
                    {dueAt ? formatDueLabel(dueAt) : 'No time set'}
                  </Text>
                </View>
                {dueAt && (
                  <Pressable
                    onPress={() => setDueAt(undefined)}
                    hitSlop={8}
                  >
                    <Text style={styles.clearText}>Clear</Text>
                  </Pressable>
                )}
              </View>

              {/* Smart natural-language reschedule input */}
              <View style={styles.phraseRow}>
                <TextInput
                  value={timePhraseInput}
                  onChangeText={setTimePhraseInput}
                  onSubmitEditing={applyPhrase}
                  placeholder='Type a time, e.g. "in 25m" or "Fri 8:30am"'
                  placeholderTextColor={colors.muted}
                  style={styles.phraseInput}
                  returnKeyType="done"
                />
                {phrasePreview && (
                  <Pressable onPress={applyPhrase} style={styles.applyBtn}>
                    <Text style={styles.applyBtnText}>
                      {formatDueLabel(phrasePreview.dueAt)}
                    </Text>
                  </Pressable>
                )}
              </View>

              {/* Quick Time Presets */}
              <View style={styles.quickRow}>
                <Pressable
                  onPress={() => applyQuickOffset(15)}
                  style={styles.quickChip}
                >
                  <Text style={styles.quickChipText}>In 15m</Text>
                </Pressable>
                <Pressable
                  onPress={() => applyQuickOffset(60)}
                  style={styles.quickChip}
                >
                  <Text style={styles.quickChipText}>In 1h</Text>
                </Pressable>
                <Pressable
                  onPress={applyTomorrowMorning}
                  style={styles.quickChip}
                >
                  <Text style={styles.quickChipText}>Tomorrow 9 AM</Text>
                </Pressable>
              </View>
            </View>
          </View>

          {/* Alert Style */}
          <View style={styles.section}>
            <Text style={styles.sectionHeading}>Alert type</Text>
            <View style={styles.panel}>
              <View style={styles.modeSegmented}>
                {(
                  [
                    { key: 'alarm', label: 'Alarm', icon: 'alarm' },
                    {
                      key: 'notification',
                      label: 'Notification',
                      icon: 'notifications',
                    },
                    {
                      key: 'none',
                      label: 'Silent',
                      icon: 'notifications-off-outline',
                    },
                  ] as const
                ).map((item) => {
                  const active = alertMode === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      onPress={() => {
                        void Haptics.selectionAsync();
                        setAlertMode(item.key);
                      }}
                      style={[
                        styles.segmentBtn,
                        active &&
                          (item.key === 'alarm'
                            ? styles.segmentAlarm
                            : item.key === 'notification'
                              ? styles.segmentNotify
                              : styles.segmentNeutral),
                      ]}
                    >
                      <Ionicons
                        name={item.icon}
                        size={15}
                        color={
                          active
                            ? item.key === 'alarm'
                              ? colors.amberInk
                              : item.key === 'notification'
                                ? colors.cobalt
                                : colors.ink
                            : colors.muted
                        }
                      />
                      <Text
                        style={[
                          styles.segmentText,
                          active && {
                            color:
                              item.key === 'alarm'
                                ? colors.amberInk
                                : item.key === 'notification'
                                  ? colors.cobalt
                                  : colors.ink,
                            fontFamily: fonts.semibold,
                          },
                        ]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>

          {/* Custom Snooze Duration */}
          {alertMode !== 'none' && (
            <View style={styles.section}>
              <Text style={styles.sectionHeading}>Snooze duration</Text>
              <View style={styles.panel}>
                <SnoozePicker
                  value={snoozeMinutes}
                  onChange={setSnoozeMinutes}
                />
              </View>
            </View>
          )}

          {/* Actions */}
          <View style={styles.actionsWrap}>
            {dueAt && alertMode !== 'none' && (
              <Pressable
                onPress={() => void handleSnoozeNow()}
                style={({ pressed }) => [
                  styles.snoozeNowBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name="alarm-outline" size={16} color={colors.amberInk} />
                <Text style={styles.snoozeNowText}>
                  Snooze now for {snoozeMinutes} min
                </Text>
              </Pressable>
            )}

            <Pressable
              onPress={handleDelete}
              style={({ pressed }) => [
                styles.deleteBtn,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.deleteBtnText}>Delete task</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  flex: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairline,
  },
  cancelText: {
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.muted,
  },
  modalTitle: {
    fontFamily: fonts.semibold,
    fontSize: 16,
    color: colors.ink,
  },
  saveLink: {
    fontFamily: fonts.semibold,
    fontSize: 16,
    color: colors.cobalt,
  },
  scrollContent: {
    paddingVertical: 20,
    gap: 22,
  },
  section: {
    gap: 8,
  },
  sectionHeading: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.muted,
    paddingHorizontal: 20,
  },
  panel: {
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairline,
    paddingHorizontal: 20,
    paddingVertical: 14,
    gap: 12,
  },
  titleInput: {
    fontFamily: fonts.semibold,
    fontSize: 18,
    color: colors.ink,
    paddingVertical: 4,
  },
  innerDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.hairline,
  },
  notesInput: {
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.inkSecondary,
    minHeight: 56,
    textAlignVertical: 'top',
  },
  currentDueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dueLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dueValue: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  clearText: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.danger,
  },
  phraseRow: {
    gap: 8,
  },
  phraseInput: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.ink,
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radii.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  applyBtn: {
    alignSelf: 'flex-start',
    backgroundColor: colors.cobaltSoft,
    borderWidth: 1,
    borderColor: colors.cobaltBorder,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  applyBtnText: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.cobalt,
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  quickChipText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.inkSecondary,
  },
  modeSegmented: {
    flexDirection: 'row',
    gap: 8,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.canvas,
  },
  segmentAlarm: {
    backgroundColor: colors.amberSoft,
    borderColor: colors.amber,
  },
  segmentNotify: {
    backgroundColor: colors.cobaltSoft,
    borderColor: colors.cobalt,
  },
  segmentNeutral: {
    backgroundColor: colors.surfaceSubtle,
    borderColor: colors.hairlineStrong,
  },
  segmentText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.muted,
  },
  actionsWrap: {
    paddingHorizontal: 20,
    gap: 10,
  },
  snoozeNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.amberSoft,
    borderWidth: 1,
    borderColor: colors.amberBorder,
    paddingVertical: 13,
    borderRadius: radii.md,
  },
  snoozeNowText: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.amberInk,
  },
  deleteBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    paddingVertical: 13,
    borderRadius: radii.md,
  },
  deleteBtnText: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.danger,
  },
  missingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  missingText: {
    fontFamily: fonts.medium,
    fontSize: 16,
    color: colors.muted,
  },
  saveBtn: {
    backgroundColor: colors.cobalt,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: radii.sm,
  },
  saveBtnText: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.surface,
  },
  pressed: {
    opacity: 0.72,
  },
});
