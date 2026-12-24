import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Screen, ScreenHeader, TaskScrollView } from '../components/Chrome';
import { EmptyState } from '../components/EmptyState';
import { TaskRow } from '../components/TaskRow';
import { useTasks } from '../store/taskStore';
import { usePalette } from '../theme/theme';
import { selectArmed } from '../utils/groups';

export default function AlarmsScreen() {
  const p = usePalette();
  const { tasks, draftTaskId, startDraftTask, toggleComplete, snoozeTask } = useTasks();

  const draftTask = useMemo(
    () => (draftTaskId ? tasks.find((t) => t.id === draftTaskId) : undefined),
    [tasks, draftTaskId]
  );
  const items = useMemo(
    () => selectArmed(tasks).filter((t) => t.id !== draftTaskId),
    [tasks, draftTaskId]
  );

  return (
    <Screen onAdd={() => void startDraftTask()}>
      <TaskScrollView contentContainerStyle={styles.scroll}>
        <ScreenHeader icon="alarm" iconColor={p.danger} title="Alarms" />
        {draftTask && (
          <View style={styles.list}>
            <TaskRow
              key={draftTask.id}
              task={draftTask}
              showDate
              onToggle={() => void toggleComplete(draftTask.id)}
              onPress={() => router.push({ pathname: '/task/[id]', params: { id: draftTask.id } })}
              onSnooze={() => void snoozeTask(draftTask.id)}
            />
          </View>
        )}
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
