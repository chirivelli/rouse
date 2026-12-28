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
import { selectAllOpen } from '../utils/groups';
import { useSessionCompleted } from '../utils/useSessionCompleted';

export default function AllTasksScreen() {
  const p = usePalette();
  const {
    tasks,
    expandedTaskId,
    setExpandedTaskId,
    startDraftTask,
    toggleComplete,
    snoozeTask,
  } = useTasks();
  const { retainedIds, handleToggle } = useSessionCompleted();
  const [searchOpen, setSearchOpen] = useState(false);
  const items = useMemo(() => selectAllOpen(tasks, retainedIds), [tasks, retainedIds]);
  const titleColor = p.scheme === 'dark' ? '#FFFFFF' : '#1B1D21';

  return (
    <Screen
      useNativeHeader
      hideGrain
      backgroundColor={p.scheme === 'dark' ? '#000000' : '#FFFFFF'}
      fabColor={p.blue}
      onAdd={() => void startDraftTask()}
    >
      <RemindersNavHeader title="All" color={titleColor} />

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
        {items.length === 0 ? (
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
                accentColor={p.blue}
                showDate
                onToggle={() => handleToggle(t.id, Boolean(t.completedAt), toggleComplete)}
                onPress={() => router.push({ pathname: '/task/[id]', params: { id: t.id } })}
                onSnooze={() => void snoozeTask(t.id)}
              />
            ))}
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
