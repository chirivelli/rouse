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
import { splitDueTimestamp } from '../utils/due';
import { selectTomorrow } from '../utils/groups';
import { useNow } from '../utils/useNow';
import { useSessionCompleted } from '../utils/useSessionCompleted';

const TOMORROW_ACCENT = '#AF52DE';

export default function TomorrowScreen() {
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
  const now = useNow(15_000);
  const { retainedIds, handleToggle } = useSessionCompleted();
  const [searchOpen, setSearchOpen] = useState(false);

  const draftTask = useMemo(
    () => (draftTaskId ? tasks.find((t) => t.id === draftTaskId) : undefined),
    [tasks, draftTaskId]
  );
  const items = useMemo(
    () => selectTomorrow(tasks, now, retainedIds).filter((t) => t.id !== draftTaskId),
    [tasks, now, retainedIds, draftTaskId]
  );

  const handleAdd = () => {
    const defaultDue = new Date(now + 24 * 60 * 60 * 1000);
    defaultDue.setHours(9, 0, 0, 0);
    const { dueDate, dueTime } = splitDueTimestamp(defaultDue.getTime(), true);
    void startDraftTask({ dueDate, dueTime });
  };

  return (
    <Screen
      useNativeHeader
      hideGrain
      backgroundColor={p.scheme === 'dark' ? '#000000' : '#FFFFFF'}
      fabColor={TOMORROW_ACCENT}
      onAdd={handleAdd}
    >
      <RemindersNavHeader title="Tomorrow" color={TOMORROW_ACCENT} />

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
            <Text style={styles.emptyText}>No Reminders</Text>
          </View>
        ) : (
          <View style={styles.list}>
            {items.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                variant="reminders"
                accentColor={TOMORROW_ACCENT}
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
                accentColor={TOMORROW_ACCENT}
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
