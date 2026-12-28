import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Keyboard,
  LayoutAnimation,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Screen, TaskScrollView } from '../../components/Chrome';
import { EmptyState } from '../../components/EmptyState';
import { ListEditorModal } from '../../components/ListEditorModal';
import { QuickFindModal } from '../../components/QuickFindModal';
import { RemindersNavHeader } from '../../components/RemindersTitleHeader';
import { TaskRow } from '../../components/TaskRow';
import { useTasks } from '../../store/taskStore';
import { type Palette, usePalette } from '../../theme/theme';
import { useSessionCompleted } from '../../utils/useSessionCompleted';

export default function ListScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = usePalette();
  const s = useMemo(() => makeStyles(p), [p]);
  const {
    tasks,
    lists,
    expandedTaskId,
    setExpandedTaskId,
    startDraftTask,
    moveTask,
    toggleComplete,
    snoozeTask,
    updateList,
    deleteList,
  } = useTasks();

  const [showCompleted, setShowCompleted] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [editorVisible, setEditorVisible] = useState(false);
  const { retainedIds, handleToggle, clearRetained } = useSessionCompleted();

  const list = useMemo(() => lists.find((l) => l.id === id), [lists, id]);

  const visibleTasks = useMemo(() => {
    const listTasks = tasks.filter((t) => t.listId === id && !t.deletedAt);
    return listTasks.filter((t) => {
      if (showCompleted) return true;
      return !t.completedAt || retainedIds.has(t.id);
    });
  }, [tasks, id, showCompleted, retainedIds]);

  if (!list) {
    return (
      <Screen fab={false}>
        <EmptyState title="List not found" copy="It may have been deleted." />
      </Screen>
    );
  }

  const confirmDeleteCurrentList = () => {
    Alert.alert(
      `Delete “${list.name}”?`,
      'Tasks inside will be moved to your Inbox.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteList(list.id);
            router.back();
          },
        },
      ]
    );
  };

  const toggleShowCompleted = () => {
    void Haptics.selectionAsync();
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    clearRetained();
    setShowCompleted((prev) => !prev);
  };

  const toggleListTask = (taskId: string, currentlyCompleted: boolean) => {
    if (showCompleted) {
      void toggleComplete(taskId);
      return;
    }
    handleToggle(taskId, currentlyCompleted, toggleComplete, {
      retainWhen: 'complete',
    });
  };

  const accentColor = list.color ?? p.blue;

  return (
    <Screen
      useNativeHeader
      hideGrain
      backgroundColor={p.scheme === 'dark' ? '#000000' : '#FFFFFF'}
      fabColor={accentColor}
      onAdd={() => void startDraftTask({ listId: list.id })}
      dropDefaults={{ listId: list.id }}
      onTaskDrop={(task, slot) => {
        void moveTask(task.id, {
          insertBeforeTaskId: slot.insertBeforeTaskId,
          insertAfterTaskId: slot.insertAfterTaskId,
        });
      }}
    >
      <RemindersNavHeader title={list.name} color={accentColor} />

      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu icon="ellipsis" accessibilityLabel="List options">
          <Stack.Toolbar.MenuAction
            icon="info.circle"
            onPress={() => setEditorVisible(true)}
          >
            Show List Info
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon={list.pinned ? 'pin.slash' : 'pin'}
            onPress={() => {
              void Haptics.selectionAsync();
              void updateList(list.id, { pinned: !list.pinned });
            }}
          >
            {list.pinned ? 'Unpin List' : 'Pin List'}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon={showCompleted ? 'eye.slash' : 'eye'}
            onPress={toggleShowCompleted}
          >
            {showCompleted ? 'Hide Completed' : 'Show Completed'}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="trash"
            destructive
            onPress={confirmDeleteCurrentList}
          >
            Delete List
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
        {expandedTaskId ? (
          <Stack.Toolbar.Button
            icon="checkmark"
            variant="prominent"
            separateBackground
            accessibilityLabel="Done"
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              Keyboard.dismiss();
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
        {visibleTasks.length === 0 ? (
          <View style={s.emptyWrap}>
            <Text style={s.emptyText}>No Reminders</Text>
          </View>
        ) : (
          <View style={s.list}>
            {visibleTasks.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                variant="reminders"
                accentColor={accentColor}
                hideContext
                showDate
                onToggle={() => toggleListTask(t.id, Boolean(t.completedAt))}
                onPress={() =>
                  router.push({ pathname: '/task/[id]', params: { id: t.id } })
                }
                onSnooze={() => void snoozeTask(t.id)}
              />
            ))}
          </View>
        )}
      </TaskScrollView>

      <ListEditorModal
        visible={editorVisible}
        mode="edit"
        initialName={list.name}
        initialIcon={list.icon}
        initialColor={list.color}
        initialPinned={Boolean(list.pinned)}
        onClose={() => setEditorVisible(false)}
        onSave={(val) => {
          void updateList(list.id, val);
        }}
      />

      <QuickFindModal visible={searchOpen} onClose={() => setSearchOpen(false)} />
    </Screen>
  );
}

function makeStyles(_p: Palette) {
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
    list: { marginTop: 2 },
  });
}
