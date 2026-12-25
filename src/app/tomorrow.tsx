import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Screen, ScreenHeader, TaskScrollView } from '../components/Chrome';
import { EmptyState } from '../components/EmptyState';
import { TaskRow } from '../components/TaskRow';
import { TodayCalendarIcon } from '../components/TodayCalendarIcon';
import { useTasks } from '../store/taskStore';
import { selectTomorrow } from '../utils/groups';
import { useNow } from '../utils/useNow';
import { useSessionCompleted } from '../utils/useSessionCompleted';

export default function TomorrowScreen() {
  const { tasks, draftTaskId, startDraftTask, toggleComplete, snoozeTask } = useTasks();
  const now = useNow(15_000);
  const { retainedIds, handleToggle } = useSessionCompleted();

  const draftTask = useMemo(
    () => (draftTaskId ? tasks.find((t) => t.id === draftTaskId) : undefined),
    [tasks, draftTaskId]
  );
  const items = useMemo(
    () => selectTomorrow(tasks, now, retainedIds).filter((t) => t.id !== draftTaskId),
    [tasks, now, retainedIds, draftTaskId]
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
        <ScreenHeader
          leading={
            <TodayCalendarIcon
              size={28}
              color="#AF52DE"
              day={tomorrowDate.getDate()}
            />
          }
          title="Tomorrow"
          subtitle={subtitle}
        />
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
                onToggle={() => handleToggle(t.id, t.completed, toggleComplete)}
                onPress={() => router.push({ pathname: '/task/[id]', params: { id: t.id } })}
                onSnooze={() => void snoozeTask(t.id)}
              />
            ))}
            {draftTask && (
              <TaskRow
                key={draftTask.id}
                task={draftTask}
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
