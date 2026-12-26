import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Screen, ScreenHeader, TaskScrollView } from '../components/Chrome';
import { EmptyState } from '../components/EmptyState';
import { TaskRow } from '../components/TaskRow';
import { useTasks } from '../store/taskStore';
import { usePalette } from '../theme/theme';
import { selectAllOpen } from '../utils/groups';
import { useSessionCompleted } from '../utils/useSessionCompleted';

export default function AllTasksScreen() {
  const p = usePalette();
  const { tasks, startDraftTask, toggleComplete, snoozeTask } = useTasks();
  const { retainedIds, handleToggle } = useSessionCompleted();
  const items = useMemo(() => selectAllOpen(tasks, retainedIds), [tasks, retainedIds]);

  return (
    <Screen onAdd={() => void startDraftTask()}>
      <TaskScrollView contentContainerStyle={styles.scroll}>
        <ScreenHeader icon="rectangle.stack.fill" iconColor={p.inkSecondary} title="All" />
        {items.length === 0 ? (
          <EmptyState
            title="All caught up"
            copy="Every open to-do across Inbox and your Lists appears here."
            showExamples
          />
        ) : (
          <View style={styles.list}>
            {items.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                showDate
                onToggle={() => handleToggle(t.id, t.completed, toggleComplete)}
                onPress={() => router.push({ pathname: '/task/[id]', params: { id: t.id } })}
                onSnooze={() => void snoozeTask(t.id)}
              />
            ))}
          </View>
        )}
      </TaskScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: 140 },
  list: { marginTop: 14 },
});
