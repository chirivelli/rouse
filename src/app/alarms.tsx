import * as Haptics from 'expo-haptics';
import { router, Stack } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Keyboard, LayoutAnimation, StyleSheet, Text, View } from 'react-native';

import { Screen, TaskScrollView } from '../components/Chrome';
import { QuickFindModal } from '../components/QuickFindModal';
import { RemindersNavHeader } from '../components/RemindersTitleHeader';
import { TaskRow } from '../components/TaskRow';
import { useTasks } from '../store/taskStore';
import { usePalette } from '../theme/theme';
import { selectArmed } from '../utils/groups';
import { useSessionCompleted } from '../utils/useSessionCompleted';

export default function AlarmsScreen() {
  const p = usePalette();
  const {
    tasks,
    expandedTaskId,
    setExpandedTaskId,
    draftTaskId,
    startDraftTask,
    toggleComplete,
    snoozeTask,
  } = useTasks();
  const { retainedIds, handleToggle } = useSessionCompleted();
  const [searchOpen, setSearchOpen] = useState(false);
  const accentColor = p.amber;

  const draftTask = useMemo(
    () => (draftTaskId ? tasks.find((t) => t.id === draftTaskId) : undefined),
    [tasks, draftTaskId]
  );
  const items = useMemo(
    () => selectArmed(tasks, retainedIds).filter((t) => t.id !== draftTaskId),
    [tasks, retainedIds, draftTaskId]
  );

  return (
    <Screen
      useNativeHeader
      hideGrain
      backgroundColor={p.scheme === 'dark' ? '#000000' : '#FFFFFF'}
      fabColor={accentColor}
      onAdd={() => void startDraftTask()}
    >
      <RemindersNavHeader title="Alarms" color={accentColor} />

      <Stack.Toolbar placement="right">
        {expandedTaskId ? (
          <Stack.Toolbar.Button
            icon="checkmark"
            variant="prominent"
            separateBackground
            accessibilityLabel="Done"
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              Keyboard.dismiss();
              LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
              setExpandedTaskId(null);
            }}
          />
        ) : (
          <Stack.Toolbar.Button
            icon="magnifyingglass"
            accessibilityLabel="Search"
            onPress={() => {
              void Haptics.selectionAsync();
              setSearchOpen(true);
            }}
          />
        )}
      </Stack.Toolbar>

      <TaskScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
      >
        {items.length === 0 && !draftTask ? (
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>No Armed Alarms</Text>
          </View>
        ) : (
          <View style={styles.list}>
            {items.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                variant="reminders"
                accentColor={accentColor}
                showDate
                onToggle={() => handleToggle(t.id, Boolean(t.completedAt), toggleComplete)}
                onPress={() => router.push({ pathname: '/task/[id]', params: { id: t.id } })}
                onSnooze={() => void snoozeTask(t.id)}
              />
            ))}
            {draftTask && (
              <TaskRow
                key={draftTask.id}
                task={draftTask}
                variant="reminders"
                accentColor={accentColor}
                showDate
                onToggle={() => handleToggle(draftTask.id, Boolean(draftTask.completedAt), toggleComplete)}
                onPress={() => router.push({ pathname: '/task/[id]', params: { id: draftTask.id } })}
                onSnooze={() => void snoozeTask(draftTask.id)}
              />
            )}
          </View>
        )}
      </TaskScrollView>

      <QuickFindModal visible={searchOpen} onClose={() => setSearchOpen(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: 140 },
  list: { marginTop: 2 },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 180,
  },
  emptyText: {
    fontSize: 17,
    fontWeight: '400',
    color: '#8E8E93',
  },
});
