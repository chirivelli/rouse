import { router } from 'expo-router';
import React, { useMemo } from 'react';
import {
  ActionSheetIOS,
  Alert,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Screen, ScreenHeader, TaskScrollView } from '../components/Chrome';
import { EmptyState } from '../components/EmptyState';
import { TaskRow } from '../components/TaskRow';
import { useTasks } from '../store/taskStore';
import { type Palette, usePalette } from '../theme/theme';
import { selectCompletedByDay } from '../utils/groups';

export default function CompletedScreen() {
  const p = usePalette();
  const s = useMemo(() => makeStyles(p), [p]);
  const { tasks, toggleComplete, clearCompleted } = useTasks();
  const groups = useMemo(() => selectCompletedByDay(tasks, Date.now()), [tasks]);

  const showMore = () => {
    if (groups.length === 0) return;
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: ['Cancel', 'Clear Completed'], cancelButtonIndex: 0, destructiveButtonIndex: 1 },
        (i) => i === 1 && void clearCompleted()
      );
    } else {
      Alert.alert('Clear Completed?', undefined, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Clear', style: 'destructive', onPress: () => void clearCompleted() },
      ]);
    }
  };

  return (
    <Screen fab={false}>
      <TaskScrollView contentContainerStyle={s.scroll}>
        <ScreenHeader
          icon="checkmark-circle"
          iconColor={p.logbook}
          title="Completed"
          onMore={groups.length > 0 ? showMore : undefined}
        />

        {groups.length === 0 ? (
          <EmptyState title="No completed to-dos yet" copy="Checked-off to-dos are kept here." />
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
    scroll: { paddingBottom: 60 },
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
