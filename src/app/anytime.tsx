import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Screen, ScreenHeader, TaskScrollView } from '../components/Chrome';
import { EmptyState } from '../components/EmptyState';
import { TaskRow } from '../components/TaskRow';
import { useTasks } from '../store/taskStore';
import { usePalette } from '../theme/theme';
import { selectAnytime } from '../utils/groups';

export default function AnytimeScreen() {
  const p = usePalette();
  const { tasks, startDraftTask, toggleComplete } = useTasks();
  const items = useMemo(() => selectAnytime(tasks), [tasks]);

  return (
    <Screen onAdd={() => void startDraftTask()}>
      <TaskScrollView contentContainerStyle={styles.scroll}>
        <ScreenHeader icon="albums" iconColor={p.anytime} title="Anytime" />
        {items.length === 0 ? (
          <EmptyState
            title="Nothing in Anytime"
            copy="Open to-dos without a scheduled date or time appear here."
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
