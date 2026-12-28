import * as Haptics from 'expo-haptics';
import { router, Stack } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Keyboard,
  LayoutAnimation,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Screen, TaskScrollView } from '../components/Chrome';
import { QuickFindModal } from '../components/QuickFindModal';
import { RemindersNavHeader } from '../components/RemindersTitleHeader';
import { TaskRow } from '../components/TaskRow';
import { useTasks } from '../store/taskStore';
import { type Palette, usePalette } from '../theme/theme';
import { selectCompletedByDay } from '../utils/groups';
import { useSessionCompleted } from '../utils/useSessionCompleted';

export default function CompletedScreen() {
  const p = usePalette();
  const s = useMemo(() => makeStyles(p), [p]);
  const { tasks, expandedTaskId, setExpandedTaskId, toggleComplete, clearCompleted } = useTasks();
  const { retainedIds, handleToggle } = useSessionCompleted();
  const [searchOpen, setSearchOpen] = useState(false);
  const accentColor = p.completed;

  const groups = useMemo(
    () => selectCompletedByDay(tasks, Date.now(), retainedIds),
    [tasks, retainedIds]
  );

  const confirmClear = () => {
    Alert.alert('Clear Completed?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: () => void clearCompleted() },
    ]);
  };

  return (
    <Screen
      fab={false}
      useNativeHeader
      hideGrain
      backgroundColor={p.scheme === 'dark' ? '#000000' : '#FFFFFF'}
    >
      <RemindersNavHeader title="Completed" color={accentColor} />

      <Stack.Toolbar placement="right">
        {groups.length > 0 && (
          <Stack.Toolbar.Menu icon="ellipsis" accessibilityLabel="Completed options">
            <Stack.Toolbar.MenuAction
              icon="trash"
              destructive
              onPress={confirmClear}
            >
              Clear Completed
            </Stack.Toolbar.MenuAction>
          </Stack.Toolbar.Menu>
        )}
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
        {groups.length === 0 ? (
          <View style={s.emptyWrap}>
            <Text style={s.emptyText}>No Completed Reminders</Text>
          </View>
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
                  variant="reminders"
                  accentColor={accentColor}
                  showDate
                  onToggle={() =>
                    handleToggle(t.id, Boolean(t.completedAt), toggleComplete, {
                      retainWhen: 'uncomplete',
                    })
                  }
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

function makeStyles(p: Palette) {
  return StyleSheet.create({
    scroll: { paddingBottom: 60 },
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
