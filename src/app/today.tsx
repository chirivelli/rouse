import * as Haptics from 'expo-haptics';
import { router, Stack } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Keyboard, LayoutAnimation, StyleSheet, Text, View } from 'react-native';

import {
  type IconName,
  Screen,
  SectionHeading,
  TaskScrollView,
} from '../components/Chrome';
import { QuickFindModal } from '../components/QuickFindModal';
import { RemindersNavHeader } from '../components/RemindersTitleHeader';
import { TaskRow } from '../components/TaskRow';
import { useTasks } from '../store/taskStore';
import { usePalette } from '../theme/theme';
import type { TaskItem } from '../types/task';
import { selectToday } from '../utils/groups';
import { useNow } from '../utils/useNow';
import { useSessionCompleted } from '../utils/useSessionCompleted';

const open = (id: string) => router.push({ pathname: '/task/[id]', params: { id } });

export default function TodayScreen() {
  const p = usePalette();
  const {
    tasks,
    settings,
    expandedTaskId,
    setExpandedTaskId,
    draftTaskId,
    startDraftTask,
    toggleComplete,
    snoozeTask,
  } = useTasks();

  const now = useNow(15_000);
  const { retainedIds, handleToggle } = useSessionCompleted();
  const [searchOpen, setSearchOpen] = useState(false);
  const accentColor = p.badge;

  const draftTask = useMemo(
    () => (draftTaskId ? tasks.find((t) => t.id === draftTaskId) : undefined),
    [tasks, draftTaskId]
  );
  const nonDraftTasks = useMemo(
    () => (draftTaskId ? tasks.filter((t) => t.id !== draftTaskId) : tasks),
    [tasks, draftTaskId]
  );
  const today = useMemo(
    () =>
      selectToday(
        nonDraftTasks,
        now,
        retainedIds,
        settings.defaultAllDayMinutes
      ),
    [nonDraftTasks, now, retainedIds, settings.defaultAllDayMinutes]
  );

  const sections: {
    key: string;
    title: string;
    icon: IconName;
    iconColor: string;
    color?: string;
    items: TaskItem[];
  }[] = [
    {
      key: 'overdue',
      title: 'Overdue',
      icon: 'exclamationmark.circle.fill',
      iconColor: p.danger,
      color: p.danger,
      items: today.overdue,
    },
    {
      key: 'morning',
      title: 'Morning',
      icon: 'sun.max.fill',
      iconColor: p.star,
      items: today.morning,
    },
    {
      key: 'afternoon',
      title: 'Afternoon',
      icon: 'cloud.sun.fill',
      iconColor: p.amber,
      items: today.afternoon,
    },
    {
      key: 'evening',
      title: 'Evening',
      icon: 'moon.fill',
      iconColor: p.evening,
      items: today.evening,
    },
    {
      key: 'night',
      title: 'Night',
      icon: 'cloud.moon.fill',
      iconColor: p.evening,
      items: today.night,
    },
  ];

  const hasAny = sections.some((sec) => sec.items.length > 0);

  return (
    <Screen
      useNativeHeader
      hideGrain
      backgroundColor={p.scheme === 'dark' ? '#000000' : '#FFFFFF'}
      fabColor={accentColor}
      onAdd={() => void startDraftTask()}
    >
      <RemindersNavHeader title="Today" color={accentColor} />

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
        {!hasAny && !draftTask ? (
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>No Reminders</Text>
          </View>
        ) : (
          <>
            {sections.map((sec) =>
              sec.items.length > 0 ? (
                <React.Fragment key={sec.key}>
                  <SectionHeading
                    icon={sec.icon}
                    iconColor={sec.iconColor}
                    color={sec.color}
                    title={sec.title}
                  />
                  {sec.items.map((t) => (
                    <TaskRow
                      key={t.id}
                      task={t}
                      variant="reminders"
                      accentColor={accentColor}
                      onToggle={() => handleToggle(t.id, Boolean(t.completedAt), toggleComplete)}
                      onPress={() => open(t.id)}
                      onSnooze={() => void snoozeTask(t.id)}
                    />
                  ))}
                </React.Fragment>
              ) : null
            )}
            {draftTask && (
              <TaskRow
                key={draftTask.id}
                task={draftTask}
                variant="reminders"
                accentColor={accentColor}
                onToggle={() => handleToggle(draftTask.id, Boolean(draftTask.completedAt), toggleComplete)}
                onPress={() => open(draftTask.id)}
                onSnooze={() => void snoozeTask(draftTask.id)}
              />
            )}
          </>
        )}
      </TaskScrollView>

      <QuickFindModal visible={searchOpen} onClose={() => setSearchOpen(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: 140 },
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
