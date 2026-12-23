import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Screen, ScreenHeader, TaskScrollView } from '../components/Chrome';
import { EmptyState } from '../components/EmptyState';
import { TaskRow } from '../components/TaskRow';
import { useTasks } from '../store/taskStore';
import { usePalette } from '../theme/theme';
import { selectInbox } from '../utils/groups';

export default function InboxScreen() {
  const p = usePalette();
  const { tasks, draftTaskId, startDraftTask, toggleComplete } = useTasks();
  const draftTask = useMemo(
    () => (draftTaskId ? tasks.find((t) => t.id === draftTaskId) : undefined),
    [tasks, draftTaskId]
  );
  const items = useMemo(
    () => selectInbox(tasks).filter((t) => t.id !== draftTaskId),
    [tasks, draftTaskId]
  );

  return (
    <Screen onAdd={() => void startDraftTask()}>
      <TaskScrollView contentContainerStyle={styles.scroll}>
        <ScreenHeader icon="file-tray" iconColor={p.blue} title="Inbox" />
        {draftTask && (
          <View style={styles.list}>
            <TaskRow
              key={draftTask.id}
              task={draftTask}
              onToggle={() => void toggleComplete(draftTask.id)}
              onPress={() => router.push({ pathname: '/task/[id]', params: { id: draftTask.id } })}
            />
          </View>
        )}
        {items.length === 0 && !draftTask ? (
          <EmptyState
            title="Inbox is clear"
            copy="Quick thoughts with no time or project land here until you organize them."
            showExamples
          />
        ) : (
          <View style={styles.list}>
            {items.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                onToggle={() => void toggleComplete(t.id)}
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
