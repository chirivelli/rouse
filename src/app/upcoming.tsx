import { router } from 'expo-router';
import React, { useMemo, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

import {
  Screen,
  ScreenHeader,
  TaskScrollView,
  useDropHeadingRegistration,
} from '../components/Chrome';
import { EmptyState } from '../components/EmptyState';
import { TaskRow } from '../components/TaskRow';
import { UpcomingCalendarIcon } from '../components/TodayCalendarIcon';
import { useTasks } from '../store/taskStore';
import { type Palette, usePalette } from '../theme/theme';
import { effectiveTime, selectUpcoming, startOfDay } from '../utils/groups';
import { useSessionCompleted } from '../utils/useSessionCompleted';

export default function UpcomingScreen() {
  const p = usePalette();
  const s = useMemo(() => makeStyles(p), [p]);
  const { tasks, draftTaskId, startDraftTask, updateTask, toggleComplete } = useTasks();
  const { retainedIds, handleToggle } = useSessionCompleted();
  const draftTask = useMemo(
    () => (draftTaskId ? tasks.find((t) => t.id === draftTaskId) : undefined),
    [tasks, draftTaskId]
  );
  const groups = useMemo(
    () => selectUpcoming(tasks, Date.now(), retainedIds),
    [tasks, retainedIds]
  );
  // Only render a standalone draft row at the bottom if it isn't already inside a day group
  const draftInGroup = useMemo(
    () =>
      Boolean(
        draftTask && groups.some((g) => g.items.some((t) => t.id === draftTask.id))
      ),
    [draftTask, groups]
  );
  const floatingDraft = draftTask && !draftInGroup ? draftTask : undefined;

  const resolveDropSchedule = (slot: {
    insertBeforeTaskId?: string;
    insertAfterTaskId?: string;
    headingId?: string;
  }): { dueAt?: number; hasTime?: boolean } => {
    const FIVE_MIN = 5 * 60 * 1000;

    // Dropped directly below a task -> if timed, that task's time + 5m; if date-only, keep date-only
    if (slot.insertAfterTaskId) {
      const prevTask = tasks.find((t) => t.id === slot.insertAfterTaskId);
      const prevTime = prevTask ? effectiveTime(prevTask) : undefined;
      if (prevTask && prevTime) {
        if (prevTask.hasTime === false) {
          return { dueAt: startOfDay(prevTime), hasTime: false };
        }
        return { dueAt: prevTime + FIVE_MIN, hasTime: true };
      }
    }

    // Dropped before a task -> if there's a preceding task on the same day, follow it (+5m or date-only);
    // otherwise (top of that day), set date-only with NO time!
    if (slot.insertBeforeTaskId) {
      for (const g of groups) {
        const idx = g.items.findIndex((t) => t.id === slot.insertBeforeTaskId);
        if (idx !== -1) {
          if (idx > 0) {
            const prevTask = g.items[idx - 1];
            const prevTime = effectiveTime(prevTask);
            if (prevTime) {
              if (prevTask.hasTime === false) {
                return { dueAt: startOfDay(g.key), hasTime: false };
              }
              return { dueAt: prevTime + FIVE_MIN, hasTime: true };
            }
          }
          return { dueAt: startOfDay(g.key), hasTime: false };
        }
      }
    }

    // Dropped directly under a day header -> date-only with NO time
    const dayKey = slot.headingId ? Number(slot.headingId) : NaN;
    if (!Number.isNaN(dayKey) && dayKey > 0) {
      return { dueAt: startOfDay(dayKey), hasTime: false };
    }

    return {};
  };

  return (
    <Screen
      onAdd={() => void startDraftTask()}
      onListDrop={(slot) => {
        const schedule = resolveDropSchedule(slot);
        void startDraftTask({
          dueAt: schedule.dueAt,
          hasTime: schedule.hasTime,
          insertBeforeTaskId: slot.insertBeforeTaskId,
          insertAfterTaskId: slot.insertAfterTaskId,
        });
      }}
      onTaskDrop={(task, slot) => {
        const rawDayKey = slot.headingId ? Number(slot.headingId) : NaN;
        const targetDayKey =
          !Number.isNaN(rawDayKey) && rawDayKey > 0
            ? startOfDay(rawDayKey)
            : undefined;
        if (!targetDayKey) return;

        const currentTime = effectiveTime(task);
        if (currentTime && startOfDay(currentTime) === targetDayKey) return;

        let nextDueAt: number;
        if (task.hasTime === false) {
          nextDueAt = targetDayKey;
        } else {
          const targetDate = new Date(targetDayKey);
          const source = new Date(currentTime ?? targetDayKey);
          targetDate.setHours(
            source.getHours(),
            source.getMinutes(),
            source.getSeconds(),
            source.getMilliseconds()
          );
          nextDueAt = targetDate.getTime();
        }

        void updateTask(task.id, { dueAt: nextDueAt });
      }}
    >
      <TaskScrollView contentContainerStyle={s.scroll}>
        <ScreenHeader
          leading={<UpcomingCalendarIcon size={28} color={p.star} />}
          title="Upcoming"
        />

        {/* Tapped + draft (no date/time yet) sits at the top before Tomorrow */}
        {floatingDraft && (
          <TaskRow
            key={floatingDraft.id}
            task={floatingDraft}
            onToggle={() =>
              handleToggle(floatingDraft.id, floatingDraft.completed, toggleComplete)
            }
            onPress={() =>
              router.push({ pathname: '/task/[id]', params: { id: floatingDraft.id } })
            }
          />
        )}

        {groups.length === 0 && !floatingDraft ? (
          <EmptyState title="Nothing planned yet" copy="To-dos with a time after today show up here, grouped by day." />
        ) : (
          groups.map((g) => (
            <View key={g.key}>
              <UpcomingDayHeader
                dayKey={g.key}
                dayNum={g.dayNum}
                label={g.label}
                styles={s}
              />
              {g.items.map((t) => (
                <TaskRow
                  key={t.id}
                  task={t}
                  sectionId={String(g.key)}
                  onToggle={() => handleToggle(t.id, t.completed, toggleComplete)}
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

function UpcomingDayHeader({
  dayKey,
  dayNum,
  label,
  styles: s,
}: {
  dayKey: number;
  dayNum: number;
  label: string;
  styles: ReturnType<typeof makeStyles>;
}) {
  const headerRef = useRef<React.ComponentRef<typeof View>>(null);
  const shiftY = useDropHeadingRegistration(String(dayKey), headerRef);

  return (
    <Animated.View
      ref={headerRef}
      collapsable={false}
      style={[s.dayHeader, { transform: [{ translateY: shiftY }] }]}
    >
      <Text style={s.dayNum}>{dayNum}</Text>
      <View style={s.dayRule}>
        <Text style={s.dayLabel}>{label}</Text>
      </View>
    </Animated.View>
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
