import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Screen, ScreenHeader, TaskScrollView } from '../components/Chrome';
import { EmptyState } from '../components/EmptyState';
import { TaskRow } from '../components/TaskRow';
import { useTasks } from '../store/taskStore';
import { usePalette } from '../theme/theme';
import { selectTomorrow } from '../utils/groups';
import { useNow } from '../utils/useNow';

export default function TomorrowScreen() {
  const p = usePalette();
  const { tasks, draftTaskId, startDraftTask, toggleComplete, snoozeTask } = useTasks();
  const now = useNow(15_000);

  const draftTask = useMemo(
    () => (draftTaskId ? tasks.find((t) => t.id === draftTaskId) : undefined),
    [tasks, draftTaskId]
  );
  const items = useMemo(
    () => selectTomorrow(tasks, now).filter((t) => t.id !== draftTaskId),
    [tasks, now, draftTaskId]
  );

  const tomorrowDate = new Date(now + 24 * 60 * 60 * 1000);
  const subtitle = tomorrowDate.toLocaleDateString([], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const handleAdd = () => {
    const defaultDue = new Date(now + 24 * 60 * 60 * 1000);
    defaultDue.setHours(9, 0, 0, 0);
    void startDraftTask({ dueAt: defaultDue.getTime() });
  };

  return (
    <Screen onAdd={handleAdd}>
      <TaskScrollView contentContainerStyle={styles.scroll}>
        <ScreenHeader icon="sunny" iconColor={p.amber} title="Tomorrow" subtitle={subtitle} />
        {draftTask && (
          <View style={styles.list}>
            <TaskRow
              key={draftTask.id}
              task={draftTask}
              onToggle={() => void toggleComplete(draftTask.id)}
              onPress={() => router.push({ pathname: '/task/[id]', params: { id: draftTask.id } })}
              onSnooze={() => void snoozeTask(draftTask.id)}
            />
          </View>
        )}
        {items.length === 0 && !draftTask ? (
          <EmptyState
            title="Nothing scheduled for tomorrow"
            copy="To-dos due tomorrow appear here."
          />
        ) : (
          <View style={styles.list}>
            {items.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                onToggle={() => void toggleComplete(t.id)}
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
