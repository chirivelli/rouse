import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Screen, ScreenHeader, TaskScrollView } from '../components/Chrome';
import { EmptyState } from '../components/EmptyState';
import { TaskRow } from '../components/TaskRow';
import { useTasks } from '../store/taskStore';
import { usePalette } from '../theme/theme';
import { selectInbox } from '../utils/groups';
import { useSessionCompleted } from '../utils/useSessionCompleted';

export default function InboxScreen() {
  const p = usePalette();
  const { tasks, startDraftTask, moveTask, toggleComplete } = useTasks();
  const { retainedIds, handleToggle } = useSessionCompleted();
  const items = useMemo(() => selectInbox(tasks, retainedIds), [tasks, retainedIds]);

  return (
    <Screen
      hideLeftTarget
      onAdd={() => void startDraftTask()}
      onTaskDrop={(task, slot) => {
        void moveTask(task.id, {
          insertBeforeTaskId: slot.insertBeforeTaskId,
          insertAfterTaskId: slot.insertAfterTaskId,
        });
      }}
    >
      <TaskScrollView contentContainerStyle={styles.scroll}>
        <ScreenHeader icon="file-tray" iconColor={p.blue} title="Inbox" />
        {items.length === 0 ? (
          <EmptyState
            title="Inbox is clear"
            copy="Quick thoughts land here until you move them to a project or area."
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
