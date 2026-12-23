import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NextAlarmHorizon } from '../../components/NextAlarmHorizon';
import { SmartComposer } from '../../components/SmartComposer';
import { TaskRow } from '../../components/TaskRow';
import { useTasks } from '../../store/taskStore';
import { colors, fonts, radii } from '../../theme/tokens';
import type { TaskItem } from '../../types/task';

const EXAMPLE_PROMPTS = [
  'Check oven in 12m',
  'Call Maya tomorrow at 10am',
  'Airport train Fri 6:30am snooze 10m',
];

function getTodayBounds() {
  const now = new Date();
  const endOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999
  ).getTime();
  return { nowMs: now.getTime(), endOfToday };
}

export default function TodayScreen() {
  const { tasks, toggleComplete, snoozeTask, clearCompleted } = useTasks();
  const [showCompleted, setShowCompleted] = useState(false);
  const [composerDraft, setComposerDraft] = useState<string | undefined>();

  const todayHeading = useMemo(() => {
    return new Date().toLocaleDateString([], {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    });
  }, []);

  const grouped = useMemo(() => {
    const { nowMs, endOfToday } = getTodayBounds();
    const overdue: TaskItem[] = [];
    const today: TaskItem[] = [];
    const upcoming: TaskItem[] = [];
    const unscheduled: TaskItem[] = [];
    const completed: TaskItem[] = [];

    for (const t of tasks) {
      if (t.completed) {
        completed.push(t);
        continue;
      }
      const time = t.snoozedUntil ?? t.dueAt;
      if (!time) {
        unscheduled.push(t);
      } else if (time < nowMs) {
        overdue.push(t);
      } else if (time <= endOfToday) {
        today.push(t);
      } else {
        upcoming.push(t);
      }
    }

    const byTime = (a: TaskItem, b: TaskItem) =>
      (a.snoozedUntil ?? a.dueAt ?? 0) - (b.snoozedUntil ?? b.dueAt ?? 0);

    overdue.sort(byTime);
    today.sort(byTime);
    upcoming.sort(byTime);
    completed.sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));

    return { overdue, today, upcoming, unscheduled, completed };
  }, [tasks]);

  const nextArmedAlarm = useMemo(() => {
    const candidates = tasks
      .filter(
        (t) =>
          !t.completed &&
          t.alertMode === 'alarm' &&
          Boolean(t.snoozedUntil ?? t.dueAt)
      )
      .sort(
        (a, b) =>
          (a.snoozedUntil ?? a.dueAt ?? Infinity) -
          (b.snoozedUntil ?? b.dueAt ?? Infinity)
      );
    return candidates[0] ?? null;
  }, [tasks]);

  const openCount =
    grouped.overdue.length +
    grouped.today.length +
    grouped.upcoming.length +
    grouped.unscheduled.length;

  const openTask = (id: string) => {
    router.push({ pathname: '/task/[id]', params: { id } });
  };

  const renderSection = (title: string, items: TaskItem[], accent?: string) => {
    if (items.length === 0) return null;
    return (
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, accent ? { color: accent } : null]}>
            {title}
          </Text>
          <Text style={styles.sectionCount}>{items.length}</Text>
        </View>
        <View style={styles.listSurface}>
          {items.map((item, idx) => (
            <TaskRow
              key={item.id}
              task={item}
              showDivider={idx < items.length - 1}
              onToggleComplete={() => void toggleComplete(item.id)}
              onPress={() => openTask(item.id)}
              onSnooze={() => void snoozeTask(item.id)}
            />
          ))}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.dateSubtitle}>{todayHeading}</Text>
            <Text style={styles.appTitle}>Rouse</Text>
          </View>
          <View style={styles.countBadge}>
            <Text style={styles.countBadgeText}>
              {openCount === 0
                ? 'All clear'
                : `${openCount} ${openCount === 1 ? 'task' : 'tasks'}`}
            </Text>
          </View>
        </View>

        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Next Armed Alarm Horizon */}
          {nextArmedAlarm && (
            <NextAlarmHorizon
              task={nextArmedAlarm}
              onPress={() => openTask(nextArmedAlarm.id)}
              onSnooze={() => void snoozeTask(nextArmedAlarm.id)}
            />
          )}

          {openCount === 0 && grouped.completed.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyHeading}>Nothing scheduled yet</Text>
              <Text style={styles.emptyCopy}>
                Type a task with a time below and Rouse will detect when to alert
                you. Try one of these:
              </Text>
              <View style={styles.examplesWrap}>
                {EXAMPLE_PROMPTS.map((example) => (
                  <Pressable
                    key={example}
                    onPress={() => setComposerDraft(example)}
                    style={({ pressed }) => [
                      styles.exampleChip,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons name="sparkles" size={13} color={colors.cobalt} />
                    <Text style={styles.exampleText}>{example}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : (
            <View style={styles.sectionsWrap}>
              {renderSection('Overdue', grouped.overdue, colors.danger)}
              {renderSection('Today', grouped.today)}
              {renderSection('Upcoming', grouped.upcoming)}
              {renderSection('Unscheduled', grouped.unscheduled)}

              {grouped.completed.length > 0 && (
                <View style={styles.section}>
                  <Pressable
                    onPress={() => setShowCompleted((v) => !v)}
                    style={styles.completedToggle}
                  >
                    <View style={styles.completedLeft}>
                      <Ionicons
                        name={showCompleted ? 'chevron-down' : 'chevron-forward'}
                        size={16}
                        color={colors.muted}
                      />
                      <Text style={styles.sectionTitle}>
                        Completed ({grouped.completed.length})
                      </Text>
                    </View>
                    {showCompleted && (
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          void clearCompleted();
                        }}
                        hitSlop={8}
                      >
                        <Text style={styles.clearLink}>Clear</Text>
                      </Pressable>
                    )}
                  </Pressable>

                  {showCompleted && (
                    <View style={styles.listSurface}>
                      {grouped.completed.map((item, idx) => (
                        <TaskRow
                          key={item.id}
                          task={item}
                          showDivider={idx < grouped.completed.length - 1}
                          onToggleComplete={() => void toggleComplete(item.id)}
                          onPress={() => openTask(item.id)}
                        />
                      ))}
                    </View>
                  )}
                </View>
              )}
            </View>
          )}
        </ScrollView>

        <SmartComposer
          externalDraft={composerDraft}
          onExternalDraftConsumed={() => setComposerDraft(undefined)}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 14,
  },
  dateSubtitle: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.muted,
    marginBottom: 2,
  },
  appTitle: {
    fontFamily: fonts.bold,
    fontSize: 30,
    letterSpacing: -0.6,
    color: colors.ink,
  },
  countBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceSubtle,
  },
  countBadgeText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  scrollContent: {
    paddingBottom: 28,
  },
  sectionsWrap: {
    paddingTop: 16,
    gap: 22,
  },
  section: {
    gap: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  sectionTitle: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.muted,
  },
  sectionCount: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.muted,
    fontVariant: ['tabular-nums'],
  },
  listSurface: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
  },
  completedToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 4,
  },
  completedLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  clearLink: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.cobalt,
  },
  emptyState: {
    paddingHorizontal: 24,
    paddingTop: 56,
    gap: 12,
  },
  emptyHeading: {
    fontFamily: fonts.semibold,
    fontSize: 20,
    color: colors.ink,
  },
  emptyCopy: {
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.muted,
  },
  examplesWrap: {
    paddingTop: 8,
    gap: 10,
    alignItems: 'flex-start',
  },
  exampleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radii.md,
  },
  exampleText: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.ink,
  },
  pressed: {
    opacity: 0.72,
  },
});
