import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import {
  ActionSheetIOS,
  Alert,
  LayoutAnimation,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Screen, ScreenHeader, TaskScrollView } from '../components/Chrome';
import { EmptyState } from '../components/EmptyState';
import { useTasks } from '../store/taskStore';
import { type Palette, usePalette } from '../theme/theme';
import { selectDeleted } from '../utils/groups';
import { formatDueLabel } from '../utils/smartTimeParser';

export default function DeletedScreen() {
  const p = usePalette();
  const s = useMemo(() => makeStyles(p), [p]);
  const { tasks, restoreTask, deleteTask, emptyDeleted } = useTasks();
  const items = useMemo(() => selectDeleted(tasks), [tasks]);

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

  const showMore = () => {
    if (items.length === 0) return;
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ['Cancel', 'Empty Deleted'],
          cancelButtonIndex: 0,
          destructiveButtonIndex: 1,
        },
        (idx) => {
          if (idx === 1) confirmEmpty();
        }
      );
    } else {
      confirmEmpty();
    }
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
    <Screen fab={false}>
      <TaskScrollView contentContainerStyle={s.scroll}>
        <ScreenHeader
          icon="trash"
          iconColor={p.danger}
          title="Deleted"
          onMore={items.length > 0 ? showMore : undefined}
        />

        {items.length === 0 ? (
          <EmptyState
            title="Trash is empty"
            copy="Deleted to-dos land here so you can restore them or clear them out."
          />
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
                    <Ionicons name="arrow-undo" size={16} color={p.blue} />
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
                    <Ionicons name="trash-outline" size={16} color={p.danger} />
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}
      </TaskScrollView>
    </Screen>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    scroll: { paddingBottom: 60 },
    list: { marginTop: 16, gap: 4 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      marginHorizontal: 12,
      paddingHorizontal: 14,
      paddingVertical: 11,
      borderRadius: 12,
      backgroundColor: p.card,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.hairline,
    },
    body: { flex: 1, gap: 2 },
    title: {
      fontSize: 16,
      lineHeight: 21,
      color: p.inkSecondary,
      textDecorationLine: 'line-through',
    },
    notes: {
      fontSize: 13,
      color: p.inkTertiary,
    },
    meta: {
      fontSize: 12,
      color: p.inkTertiary,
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
