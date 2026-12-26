import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Screen, ScreenHeader, TaskScrollView } from '../components/Chrome';
import { EmptyState } from '../components/EmptyState';
import { TaskRow } from '../components/TaskRow';
import { useTasks } from '../store/taskStore';
import { usePalette } from '../theme/theme';
import { selectArmed } from '../utils/groups';
import { useSessionCompleted } from '../utils/useSessionCompleted';

export default function AlarmsScreen() {
  const p = usePalette();
  const { tasks, draftTaskId, startDraftTask, toggleComplete, snoozeTask } = useTasks();
  const { retainedIds, handleToggle } = useSessionCompleted();

  const draftTask = useMemo(
    () => (draftTaskId ? tasks.find((t) => t.id === draftTaskId) : undefined),
    [tasks, draftTaskId]
  );
  const items = useMemo(
    () => selectArmed(tasks, retainedIds).filter((t) => t.id !== draftTaskId),
    [tasks, retainedIds, draftTaskId]
  );

  return (
    <Screen onAdd={() => void startDraftTask()}>
      <TaskScrollView contentContainerStyle={styles.scroll}>
        <ScreenHeader icon="alarm.fill" iconColor={p.amber} title="Alarms" />
        {items.length === 0 && !draftTask ? (
          <EmptyState
            title="No armed alarms"
            copy="To-dos with an active alarm or notification show up here."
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
            {draftTask && (
              <TaskRow
                key={draftTask.id}
                task={draftTask}
                showDate
                onToggle={() => handleToggle(draftTask.id, draftTask.completed, toggleComplete)}
                onPress={() => router.push({ pathname: '/task/[id]', params: { id: draftTask.id } })}
                onSnooze={() => void snoozeTask(draftTask.id)}
              />
            )}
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
