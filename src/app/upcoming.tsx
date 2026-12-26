import * as Haptics from 'expo-haptics';
import { router, Stack } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import { Animated, Keyboard, LayoutAnimation, StyleSheet, Text, View } from 'react-native';

import {
  Screen,
  TaskScrollView,
  useDropHeadingRegistration,
} from '../components/Chrome';
import { QuickFindModal } from '../components/QuickFindModal';
import { RemindersNavHeader } from '../components/RemindersTitleHeader';
import { TaskRow } from '../components/TaskRow';
import { useTasks } from '../store/taskStore';
import { type Palette, usePalette } from '../theme/theme';
import { effectiveTime, selectUpcoming, startOfDay } from '../utils/groups';
import { useSessionCompleted } from '../utils/useSessionCompleted';

export default function UpcomingScreen() {
  const p = usePalette();
  const s = useMemo(() => makeStyles(p), [p]);
  const {
    tasks,
    expandedTaskId,
    setExpandedTaskId,
    draftTaskId,
    startDraftTask,
    updateTask,
    toggleComplete,
  } = useTasks();
  const { retainedIds, handleToggle } = useSessionCompleted();
  const [searchOpen, setSearchOpen] = useState(false);
  const accentColor = p.star;

  const draftTask = useMemo(
    () => (draftTaskId ? tasks.find((t) => t.id === draftTaskId) : undefined),
    [tasks, draftTaskId]
  );
  const groups = useMemo(
    () => selectUpcoming(tasks, Date.now(), retainedIds),
    [tasks, retainedIds]
  );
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

    const dayKey = slot.headingId ? Number(slot.headingId) : NaN;
    if (!Number.isNaN(dayKey) && dayKey > 0) {
      return { dueAt: startOfDay(dayKey), hasTime: false };
    }

    return {};
  };

  return (
    <Screen
      useNativeHeader
      hideGrain
      backgroundColor={p.scheme === 'dark' ? '#000000' : '#FFFFFF'}
      fabColor={accentColor}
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
      <RemindersNavHeader title="Upcoming" color={accentColor} />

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
        contentContainerStyle={s.scroll}
      >
        {floatingDraft && (
          <TaskRow
            key={floatingDraft.id}
            task={floatingDraft}
            variant="reminders"
            accentColor={accentColor}
            onToggle={() =>
              handleToggle(floatingDraft.id, floatingDraft.completed, toggleComplete)
            }
            onPress={() =>
              router.push({ pathname: '/task/[id]', params: { id: floatingDraft.id } })
            }
          />
        )}

        {groups.length === 0 && !floatingDraft ? (
          <View style={s.emptyWrap}>
            <Text style={s.emptyText}>No Reminders</Text>
          </View>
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
                  variant="reminders"
                  accentColor={accentColor}
                  sectionId={String(g.key)}
                  onToggle={() => handleToggle(t.id, t.completed, toggleComplete)}
                  onPress={() => router.push({ pathname: '/task/[id]', params: { id: t.id } })}
                />
              ))}
            </View>
          ))
        )}
      </TaskScrollView>

      <QuickFindModal visible={searchOpen} onClose={() => setSearchOpen(false)} />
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
    dayHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      marginHorizontal: 18,
      marginTop: 22,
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
