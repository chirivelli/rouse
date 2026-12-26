import * as Haptics from 'expo-haptics';
import { Stack } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  LayoutAnimation,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AppIcon } from '../components/AppIcon';
import { Screen, TaskScrollView } from '../components/Chrome';
import { QuickFindModal } from '../components/QuickFindModal';
import { RemindersNavHeader } from '../components/RemindersTitleHeader';
import { useTasks } from '../store/taskStore';
import { type Palette, usePalette } from '../theme/theme';
import { selectDeleted } from '../utils/groups';
import { formatDueLabel } from '../utils/smartTimeParser';

export default function DeletedScreen() {
  const p = usePalette();
  const s = useMemo(() => makeStyles(p), [p]);
  const { tasks, restoreTask, deleteTask, emptyDeleted } = useTasks();
  const [searchOpen, setSearchOpen] = useState(false);
  const items = useMemo(() => selectDeleted(tasks), [tasks]);
  const accentColor = p.danger;

  const confirmEmpty = () => {
    Alert.alert(
      'Empty Deleted?',
      'All deleted to-dos will be permanently removed.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Empty',
          style: 'destructive',
          onPress: () => {
            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            void emptyDeleted();
          },
        },
      ]
    );
  };

  const handleRestore = (id: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    void restoreTask(id);
  };

  const handlePermanentDelete = (id: string, title: string) => {
    Alert.alert(
      'Delete Permanently?',
      `“${title}” cannot be recovered after this.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            void deleteTask(id, { permanent: true });
          },
        },
      ]
    );
  };

  return (
    <Screen
      fab={false}
      useNativeHeader
      hideGrain
      backgroundColor={p.scheme === 'dark' ? '#000000' : '#FFFFFF'}
    >
      <RemindersNavHeader title="Deleted" color={accentColor} />

      <Stack.Toolbar placement="right">
        {items.length > 0 && (
          <Stack.Toolbar.Menu icon="ellipsis" accessibilityLabel="Deleted options">
            <Stack.Toolbar.MenuAction
              icon="trash"
              destructive
              onPress={confirmEmpty}
            >
              Empty Deleted
            </Stack.Toolbar.MenuAction>
          </Stack.Toolbar.Menu>
        )}
        <Stack.Toolbar.Button
          icon="magnifyingglass"
          accessibilityLabel="Search"
          onPress={() => {
            void Haptics.selectionAsync();
            setSearchOpen(true);
          }}
        />
      </Stack.Toolbar>

      <TaskScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={s.scroll}
      >
        {items.length === 0 ? (
          <View style={s.emptyWrap}>
            <Text style={s.emptyText}>No Deleted Reminders</Text>
          </View>
        ) : (
          <View style={s.list}>
            {items.map((t) => (
              <View key={t.id} style={s.row}>
                <View style={s.body}>
                  <Text style={s.title} numberOfLines={2}>
                    {t.title}
                  </Text>
                  {t.notes ? (
                    <Text style={s.notes} numberOfLines={1}>
                      {t.notes}
                    </Text>
                  ) : null}
                  {t.deletedAt ? (
                    <Text style={s.meta}>
                      Deleted {formatDueLabel(t.deletedAt)}
                    </Text>
                  ) : null}
                </View>

                <View style={s.actions}>
                  <Pressable
                    onPress={() => handleRestore(t.id)}
                    hitSlop={8}
                    accessibilityLabel={`Restore ${t.title}`}
                    style={({ pressed }) => [
                      s.actionBtn,
                      { backgroundColor: p.blueSoft },
                      pressed && { opacity: 0.65 },
                    ]}
                  >
                    <AppIcon name="arrow.uturn.backward" size={15} color={p.blue} />
                  </Pressable>
                  <Pressable
                    onPress={() => handlePermanentDelete(t.id, t.title)}
                    hitSlop={8}
                    accessibilityLabel={`Permanently delete ${t.title}`}
                    style={({ pressed }) => [
                      s.actionBtn,
                      { backgroundColor: p.sunken },
                      pressed && { opacity: 0.65 },
                    ]}
                  >
                    <AppIcon name="trash" size={15} color={p.danger} />
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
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
    list: { marginTop: 4 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 18,
      paddingVertical: 11,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: p.hairline,
    },
    body: { flex: 1, gap: 2 },
    title: {
      fontSize: 17,
      lineHeight: 22,
      color: '#8E8E93',
      textDecorationLine: 'line-through',
    },
    notes: {
      fontSize: 15,
      color: '#8E8E93',
    },
    meta: {
      fontSize: 14,
      color: '#8E8E93',
      fontVariant: ['tabular-nums'],
    },
    actions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    actionBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
}
