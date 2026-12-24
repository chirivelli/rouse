import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { StyleSheet } from 'react-native';

import {
  type IconName,
  Screen,
  ScreenHeader,
  SectionHeading,
  TaskScrollView,
} from '../components/Chrome';
import { EmptyState } from '../components/EmptyState';
import { TaskRow } from '../components/TaskRow';
import { TodayCalendarIcon } from '../components/TodayCalendarIcon';
import { useTasks } from '../store/taskStore';
import { usePalette } from '../theme/theme';
import type { TaskItem } from '../types/task';
import { selectToday } from '../utils/groups';
import { useNow } from '../utils/useNow';

const open = (id: string) => router.push({ pathname: '/task/[id]', params: { id } });

export default function TodayScreen() {
  const p = usePalette();
  const { tasks, draftTaskId, startDraftTask, toggleComplete, snoozeTask } = useTasks();

  const now = useNow(15_000);
  const draftTask = useMemo(
    () => (draftTaskId ? tasks.find((t) => t.id === draftTaskId) : undefined),
    [tasks, draftTaskId]
  );
  const nonDraftTasks = useMemo(
    () => (draftTaskId ? tasks.filter((t) => t.id !== draftTaskId) : tasks),
    [tasks, draftTaskId]
  );
  const today = useMemo(() => selectToday(nonDraftTasks, now), [nonDraftTasks, now]);

  const subtitle = new Date().toLocaleDateString([], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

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
      icon: 'alert-circle',
      iconColor: p.danger,
      color: p.danger,
      items: today.overdue,
    },
    {
      key: 'morning',
      title: 'Morning',
      icon: 'sunny',
      iconColor: p.star,
      items: today.morning,
    },
    {
      key: 'afternoon',
      title: 'Afternoon',
      icon: 'partly-sunny',
      iconColor: p.amber,
      items: today.afternoon,
    },
    {
      key: 'evening',
      title: 'Evening',
      icon: 'moon',
      iconColor: p.evening,
      items: today.evening,
    },
    {
      key: 'night',
      title: 'Night',
      icon: 'cloudy-night',
      iconColor: p.evening,
      items: today.night,
    },
  ];

  const hasAny = sections.some((sec) => sec.items.length > 0);

  return (
    <Screen onAdd={() => void startDraftTask()}>
      <TaskScrollView contentContainerStyle={styles.scroll}>
        <ScreenHeader
          leading={<TodayCalendarIcon size={28} color={p.star} day={new Date(now).getDate()} />}
          title="Today"
          subtitle={subtitle}
        />

        {draftTask && (
          <TaskRow
            key={draftTask.id}
            task={draftTask}
            onToggle={() => void toggleComplete(draftTask.id)}
            onPress={() => open(draftTask.id)}
            onSnooze={() => void snoozeTask(draftTask.id)}
          />
        )}

        {!hasAny && !draftTask ? (
          <EmptyState
            title="Nothing due today"
            copy="Tap + and write the time into the to-do. Rouse picks it up and sets the alarm."
            showExamples
          />
        ) : (
          sections.map((sec) =>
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
                    onToggle={() => void toggleComplete(t.id)}
                    onPress={() => open(t.id)}
                    onSnooze={() => void snoozeTask(t.id)}
                  />
                ))}
              </React.Fragment>
            ) : null
          )
        )}
      </TaskScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: 140 },
});
