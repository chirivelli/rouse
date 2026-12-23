import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActionSheetIOS,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { CircleButton, Screen, TaskScrollView } from '../../components/Chrome';
import { EmptyState } from '../../components/EmptyState';
import { ProjectRing } from '../../components/ProjectRing';
import { TaskRow } from '../../components/TaskRow';
import { useTasks } from '../../store/taskStore';
import { type Palette, usePalette } from '../../theme/theme';
import { projectProgress } from '../../utils/groups';

export default function ProjectScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = usePalette();
  const s = useMemo(() => makeStyles(p), [p]);
  const {
    tasks,
    projects,
    areas,
    startDraftTask,
    toggleComplete,
    snoozeTask,
    updateProject,
    deleteProject,
  } = useTasks();

  const [showDone, setShowDone] = useState(false);

  const project = useMemo(() => projects.find((pr) => pr.id === id), [projects, id]);
  const area = useMemo(
    () => (project?.areaId ? areas.find((a) => a.id === project.areaId) : undefined),
    [project?.areaId, areas]
  );

  const { openTasks, doneTasks, progress } = useMemo(() => {
    const all = tasks.filter((t) => t.projectId === id);
    const open = all.filter((t) => !t.completed);
    const done = all.filter((t) => t.completed);
    return {
      openTasks: open,
      doneTasks: done,
      progress: projectProgress(tasks, id),
    };
  }, [tasks, id]);

  if (!project) {
    return (
      <Screen fab={false}>
        <EmptyState title="Project not found" copy="It may have been deleted." />
      </Screen>
    );
  }

  const showMore = () => {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options: ['Cancel', 'Rename Project', 'Edit Notes', 'Delete Project'],
        cancelButtonIndex: 0,
        destructiveButtonIndex: 3,
      },
      (idx) => {
        if (idx === 1) {
          Alert.prompt(
            'Rename Project',
            undefined,
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Save',
                onPress: (name?: string) => {
                  if (name?.trim()) void updateProject(project.id, { name: name.trim() });
                },
              },
            ],
            'plain-text',
            project.name
          );
        } else if (idx === 2) {
          Alert.prompt(
            'Project Notes',
            undefined,
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Save',
                onPress: (notes?: string) => {
                  void updateProject(project.id, { notes: notes?.trim() || undefined });
                },
              },
            ],
            'plain-text',
            project.notes ?? ''
          );
        } else if (idx === 3) {
          Alert.alert(
            'Delete Project?',
            'Tasks inside will be kept in your lists without this project.',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete',
                style: 'destructive',
                onPress: async () => {
                  await deleteProject(project.id);
                  router.back();
                },
              },
            ]
          );
        }
      }
    );
  };

  return (
    <Screen onAdd={() => void startDraftTask({ projectId: project.id })}>
      <TaskScrollView contentContainerStyle={s.scroll}>
        <View style={s.topBar}>
          <CircleButton icon="chevron-back" label="Back" onPress={() => router.back()} />
          <CircleButton icon="ellipsis-horizontal" label="More options" onPress={showMore} />
        </View>

        <View style={s.header}>
          <View style={s.titleRow}>
            <ProjectRing progress={progress.ratio} size={26} color={p.blue} />
            <Text style={s.title}>{project.name}</Text>
          </View>
          {area ? <Text style={s.areaTag}>{area.name}</Text> : null}
          {project.notes ? <Text style={s.notes}>{project.notes}</Text> : null}
        </View>

        {openTasks.length === 0 && doneTasks.length === 0 ? (
          <EmptyState
            title="No tasks yet"
            copy="Tap + to add the next action for this project."
          />
        ) : (
          <View style={s.list}>
            {openTasks.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                hideContext
                showDate
                onToggle={() => void toggleComplete(t.id)}
                onPress={() => router.push({ pathname: '/task/[id]', params: { id: t.id } })}
                onSnooze={() => void snoozeTask(t.id)}
              />
            ))}

            {doneTasks.length > 0 && (
              <View style={s.doneBlock}>
                <Pressable
                  onPress={() => setShowDone((v) => !v)}
                  style={s.doneToggle}
                >
                  <Ionicons
                    name={showDone ? 'chevron-down' : 'chevron-forward'}
                    size={15}
                    color={p.inkTertiary}
                  />
                  <Text style={s.doneLabel}>
                    Logged ({doneTasks.length})
                  </Text>
                </Pressable>
                {showDone &&
                  doneTasks.map((t) => (
                    <TaskRow
                      key={t.id}
                      task={t}
                      hideContext
                      onToggle={() => void toggleComplete(t.id)}
                      onPress={() =>
                        router.push({ pathname: '/task/[id]', params: { id: t.id } })
                      }
                    />
                  ))}
              </View>
            )}
          </View>
        )}
      </TaskScrollView>
    </Screen>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    scroll: { paddingBottom: 140 },
    topBar: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingTop: 6,
    },
    header: {
      paddingHorizontal: 20,
      marginTop: 18,
      gap: 6,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    title: {
      flex: 1,
      fontSize: 28,
      fontWeight: '700',
      letterSpacing: 0.2,
      color: p.ink,
    },
    areaTag: {
      fontSize: 14,
      fontWeight: '600',
      color: p.inkTertiary,
      paddingLeft: 36,
    },
    notes: {
      fontSize: 15,
      lineHeight: 22,
      color: p.inkSecondary,
      marginTop: 4,
    },
    list: { marginTop: 16 },
    doneBlock: { marginTop: 22 },
    doneToggle: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 20,
      paddingVertical: 8,
    },
    doneLabel: {
      fontSize: 14,
      fontWeight: '600',
      color: p.inkTertiary,
    },
  });
}
