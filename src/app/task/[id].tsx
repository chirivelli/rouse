import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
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

import { Checkbox } from '../../components/Checkbox';
import { CircleButton, Screen } from '../../components/Chrome';
import { DateTimePicker } from '../../components/DateTimePicker';
import { useTasks } from '../../store/taskStore';
import { blueGradient, depth, type Palette, usePalette } from '../../theme/theme';
import { INITIAL_TASK_SNOOZE_MINUTES, type AlertMode } from '../../types/task';

export default function TaskDetailScreen() {
  const { id, action } = useLocalSearchParams<{ id: string; action?: string }>();
  const p = usePalette();
  const s = useMemo(() => makeStyles(p), [p]);
  const {
    tasks,
    areas,
    projects,
    loaded,
    updateTask,
    deleteTask,
    toggleComplete,
    snoozeTask,
  } = useTasks();

  const task = useMemo(() => tasks.find((t) => t.id === id), [tasks, id]);

  const [title, setTitle] = useState(task?.title ?? '');
  const [notes, setNotes] = useState(task?.notes ?? '');
  const [dueAt, setDueAt] = useState<number | undefined>(
    task?.snoozedUntil ?? task?.dueAt ?? (action === 'reschedule' ? Date.now() : undefined)
  );
  const [alertMode, setAlertMode] = useState<AlertMode>(
    task?.alertMode === 'alarm' ? 'alarm' : 'notification'
  );
  const [snoozeMinutes, setSnoozeMinutes] = useState<number>(
    task?.snoozeMinutes ?? INITIAL_TASK_SNOOZE_MINUTES
  );
  const [projectId, setProjectId] = useState<string | undefined>(task?.projectId);
  const [areaId, setAreaId] = useState<string | undefined>(task?.areaId);

  const hydratedId = useRef<string | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const dateSectionY = useRef<number>(0);
  const didAutoScroll = useRef(false);

  useEffect(() => {
    if (task && hydratedId.current !== task.id) {
      hydratedId.current = task.id;
      setTitle(task.title);
      setNotes(task.notes ?? '');
      setDueAt(
        task.snoozedUntil ?? task.dueAt ?? (action === 'reschedule' ? Date.now() : undefined)
      );
      setAlertMode(task.alertMode === 'alarm' ? 'alarm' : 'notification');
      setSnoozeMinutes(task.snoozeMinutes);
      setProjectId(task.projectId);
      setAreaId(task.areaId);
    }
  }, [task, action]);

  const scrollToDateSection = () => {
    if (action === 'reschedule' && !didAutoScroll.current && dateSectionY.current > 0) {
      didAutoScroll.current = true;
      setTimeout(() => {
        scrollRef.current?.scrollTo({
          y: Math.max(0, dateSectionY.current - 12),
          animated: true,
        });
      }, 120);
    }
  };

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
        if (!task.completed) {
          await toggleComplete(task.id);
        }
        if (router.canGoBack()) router.back();
        else router.replace('/');
      })();
    }
  }, [loaded, task, action, toggleComplete]);

  if (!task || action === 'complete') return null;

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const handleSave = async () => {
    if (!title.trim()) return;
    await updateTask(task.id, {
      title: title.trim(),
      notes: notes.trim() || undefined,
      dueAt,
      alertMode: dueAt ? alertMode : 'none',
      snoozeMinutes,
      projectId,
      areaId,
    });
    goBack();
  };

  const handleSnoozeNow = async () => {
    await snoozeTask(task.id, snoozeMinutes);
    goBack();
  };

  const handleDelete = () => {
    Alert.alert(
      'Delete this to-do?',
      'It will be moved to Deleted and any alarm set for it will be cancelled.',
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
  };

  return (
    <Screen fab={false} avoidKeyboard={false}>
      <KeyboardAvoidingView
        style={s.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={s.topBar}>
          <CircleButton icon="chevron-back" label="Back" onPress={goBack} />
          <Text style={s.navTitle}>Details</Text>
          <Pressable
            onPress={() => void handleSave()}
            disabled={!title.trim()}
            style={({ pressed }) => [
              s.saveBtn,
              {
                backgroundImage: blueGradient(p),
                boxShadow: title.trim() ? depth(p).pill : undefined,
                opacity: title.trim() ? (pressed ? 0.8 : 1) : 0.45,
              },
            ]}
          >
            <Text style={s.saveText}>Save</Text>
          </Pressable>
        </View>

        <ScrollView
          ref={scrollRef}
          contentContainerStyle={s.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Grouped Title & Notes Card */}
          <View style={s.section}>
            <View style={s.groupCard}>
              <View style={s.titleRow}>
                <View style={s.checkSlot}>
                  <Checkbox
                    checked={task.completed}
                    onPress={() => void toggleComplete(task.id)}
                    label="Complete to-do"
                  />
                </View>
                <TextInput
                  value={title}
                  onChangeText={setTitle}
                  placeholder="To-Do"
                  placeholderTextColor={p.inkTertiary}
                  multiline
                  style={s.titleInput}
                />
              </View>
              <View style={s.cardDivider} />
              <TextInput
                value={notes}
                onChangeText={setNotes}
                placeholder="Notes"
                placeholderTextColor={p.inkTertiary}
                multiline
                style={s.notesInput}
              />
            </View>
          </View>

          {/* Native iOS Date & Time + Alarm + Snooze Grouped Card */}
          <View
            style={s.section}
            onLayout={(e) => {
              dateSectionY.current = e.nativeEvent.layout.y;
              scrollToDateSection();
            }}
          >
            <Text style={s.sectionLabel}>
              {action === 'reschedule' ? 'Reschedule · Date & Time' : 'Date & Time'}
            </Text>
            <DateTimePicker
              dueAt={dueAt}
              onChangeDueAt={setDueAt}
              alertMode={alertMode}
              onChangeAlertMode={setAlertMode}
              snoozeMinutes={snoozeMinutes}
              onChangeSnoozeMinutes={setSnoozeMinutes}
              onSnoozeNow={dueAt ? () => void handleSnoozeNow() : undefined}
              initialOpen={action === 'reschedule' ? 'time' : 'none'}
            />
          </View>

          {/* Project / Area Assignment */}
          <View style={s.section}>
            <Text style={s.sectionLabel}>List</Text>
            <View style={[s.groupCard, s.chipsCard]}>
              <ListPill
                icon="file-tray-outline"
                label="Inbox"
                active={!projectId && !areaId}
                onPress={() => {
                  setProjectId(undefined);
                  setAreaId(undefined);
                }}
              />
              {projects
                .filter((pr) => !pr.completed)
                .map((pr) => (
                  <ListPill
                    key={pr.id}
                    icon="ellipse-outline"
                    label={pr.name}
                    active={projectId === pr.id}
                    onPress={() => {
                      setProjectId(pr.id);
                      setAreaId(pr.areaId);
                    }}
                  />
                ))}
              {areas.map((ar) => (
                <ListPill
                  key={ar.id}
                  icon="cube-outline"
                  label={ar.name}
                  active={!projectId && areaId === ar.id}
                  onPress={() => {
                    setProjectId(undefined);
                    setAreaId(ar.id);
                  }}
                />
              ))}
            </View>
          </View>

          {/* Delete */}
          <View style={s.section}>
            <Pressable
              onPress={handleDelete}
              style={({ pressed }) => [s.deleteCard, pressed && { opacity: 0.7 }]}
            >
              <Ionicons name="trash-outline" size={17} color={p.danger} />
              <Text style={s.deleteText}>Delete To-Do</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function ListPill({
  icon,
  label,
  active,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const p = usePalette();
  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 11,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: active ? p.blueSoft : p.sunken,
        borderWidth: 1,
        borderColor: active ? p.blue : 'transparent',
      }}
    >
      <Ionicons name={icon} size={14} color={active ? p.blue : p.inkSecondary} />
      <Text
        style={{
          fontSize: 14,
          fontWeight: active ? '700' : '500',
          color: active ? p.blue : p.inkSecondary,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    flex: { flex: 1 },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingTop: 6,
      paddingBottom: 8,
    },
    navTitle: {
      fontSize: 17,
      fontWeight: '600',
      color: p.ink,
    },
    saveBtn: {
      paddingHorizontal: 20,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: p.blue,
    },
    saveText: {
      fontSize: 15,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    scroll: {
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 60,
      gap: 22,
    },
    section: {
      gap: 8,
    },
    sectionLabel: {
      fontSize: 14,
      fontWeight: '600',
      color: p.inkSecondary,
      paddingHorizontal: 8,
    },
    groupCard: {
      backgroundColor: p.card,
      borderRadius: 16,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.hairline,
      overflow: 'hidden',
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 14,
    },
    checkSlot: { paddingTop: 2 },
    titleInput: {
      flex: 1,
      fontSize: 18,
      lineHeight: 23,
      fontWeight: '600',
      color: p.ink,
      padding: 0,
    },
    cardDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: p.hairline,
      marginLeft: 48,
    },
    notesInput: {
      fontSize: 15,
      lineHeight: 21,
      color: p.inkSecondary,
      paddingHorizontal: 16,
      paddingVertical: 12,
      minHeight: 56,
    },
    chipsCard: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      padding: 14,
    },
    deleteCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      paddingVertical: 14,
      borderRadius: 16,
      backgroundColor: p.card,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.hairline,
    },
    deleteText: {
      fontSize: 16,
      fontWeight: '600',
      color: p.danger,
    },
  });
}
