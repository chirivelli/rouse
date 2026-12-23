import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Screen, ScreenHeader, TaskScrollView } from '../components/Chrome';
import { EmptyState } from '../components/EmptyState';
import { TaskRow } from '../components/TaskRow';
import { useTasks } from '../store/taskStore';
import { type Palette, usePalette } from '../theme/theme';
import { selectUpcoming } from '../utils/groups';

export default function UpcomingScreen() {
  const p = usePalette();
  const s = useMemo(() => makeStyles(p), [p]);
  const { tasks, draftTaskId, startDraftTask, toggleComplete } = useTasks();
  const draftTask = useMemo(
    () => (draftTaskId ? tasks.find((t) => t.id === draftTaskId) : undefined),
    [tasks, draftTaskId]
  );
  const nonDraftTasks = useMemo(
    () => (draftTaskId ? tasks.filter((t) => t.id !== draftTaskId) : tasks),
    [tasks, draftTaskId]
  );
  const groups = useMemo(() => selectUpcoming(nonDraftTasks, Date.now()), [nonDraftTasks]);

  return (
    <Screen onAdd={() => void startDraftTask()}>
      <TaskScrollView contentContainerStyle={s.scroll}>
        <ScreenHeader icon="calendar" iconColor={p.upcoming} title="Upcoming" />

        {draftTask && (
          <TaskRow
            key={draftTask.id}
            task={draftTask}
            onToggle={() => void toggleComplete(draftTask.id)}
            onPress={() => router.push({ pathname: '/task/[id]', params: { id: draftTask.id } })}
          />
        )}

        {groups.length === 0 && !draftTask ? (
          <EmptyState title="Nothing planned yet" copy="To-dos with a time after today show up here, grouped by day." />
        ) : (
          groups.map((g) => (
            <View key={g.key}>
              <View style={s.dayHeader}>
                <Text style={s.dayNum}>{g.dayNum}</Text>
                <View style={s.dayRule}>
                  <Text style={s.dayLabel}>{g.label}</Text>
                </View>
              </View>
              {g.items.map((t) => (
                <TaskRow
                  key={t.id}
                  task={t}
                  onToggle={() => void toggleComplete(t.id)}
                  onPress={() => router.push({ pathname: '/task/[id]', params: { id: t.id } })}
                />
              ))}
            </View>
          ))
        )}
      </TaskScrollView>
    </Screen>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    scroll: { paddingBottom: 140 },
    dayHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      marginHorizontal: 20,
      marginTop: 28,
      marginBottom: 4,
    },
    dayNum: {
      fontSize: 30,
      lineHeight: 34,
      fontWeight: '700',
      color: p.ink,
      fontVariant: ['tabular-nums'],
    },
    dayRule: {
      flex: 1,
      marginTop: 6,
      paddingTop: 7,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: p.hairline,
    },
    dayLabel: { fontSize: 17, fontWeight: '700', color: p.inkTertiary },
  });
}
