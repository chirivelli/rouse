import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import {
  ActionSheetIOS,
  Alert,
  Animated,
  LayoutAnimation,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  CircleButton,
  Screen,
  TaskScrollView,
  useDropHeadingRegistration,
} from '../../components/Chrome';
import { EmptyState } from '../../components/EmptyState';
import { ProjectRing } from '../../components/ProjectRing';
import { TaskRow } from '../../components/TaskRow';
import { useTasks } from '../../store/taskStore';
import { type Palette, usePalette } from '../../theme/theme';
import type { ProjectHeading } from '../../types/task';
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
    addProjectHeading,
    renameProjectHeading,
    moveProjectHeading,
    deleteProjectHeading,
  } = useTasks();

  const [showDone, setShowDone] = useState(false);

  const project = useMemo(() => projects.find((pr) => pr.id === id), [projects, id]);
  const area = useMemo(
    () => (project?.areaId ? areas.find((a) => a.id === project.areaId) : undefined),
    [project?.areaId, areas]
  );

  const headings = project?.headings ?? [];

  const { unheadedTasks, tasksByHeading, doneTasks, progress } = useMemo(() => {
    const all = tasks.filter((t) => t.projectId === id && !t.deletedAt);
    const open = all.filter((t) => !t.completed);
    const done = all.filter((t) => t.completed);

    const headingIds = new Set((project?.headings ?? []).map((h) => h.id));
    const unheaded = open.filter((t) => !t.headingId || !headingIds.has(t.headingId));
    const byHeading: Record<string, typeof open> = {};
    for (const h of project?.headings ?? []) {
      byHeading[h.id] = open.filter((t) => t.headingId === h.id);
    }

    return {
      unheadedTasks: unheaded,
      tasksByHeading: byHeading,
      doneTasks: done,
      progress: projectProgress(tasks, id),
    };
  }, [tasks, id, project?.headings]);

  if (!project) {
    return (
      <Screen fab={false}>
        <EmptyState title="Project not found" copy="It may have been deleted." />
      </Screen>
    );
  }

  const promptNewHeading = () => {
    Alert.prompt(
      'New Heading',
      'Group related to-dos inside this project (e.g. Planning, Packing).',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Add',
          onPress: (title?: string) => {
            if (!title?.trim()) return;
            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            void addProjectHeading(project.id, title.trim());
          },
        },
      ],
      'plain-text'
    );
  };

  const showMore = () => {
    void Haptics.selectionAsync();
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: [
            'Cancel',
            'New Heading',
            'Rename Project',
            'Edit Notes',
            'Delete Project',
          ],
          cancelButtonIndex: 0,
          destructiveButtonIndex: 4,
        },
        (idx) => {
          if (idx === 1) {
            promptNewHeading();
          } else if (idx === 2) {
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
          } else if (idx === 3) {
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
          } else if (idx === 4) {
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
    } else {
      promptNewHeading();
    }
  };

  const showHeadingMenu = (heading: ProjectHeading, index: number) => {
    void Haptics.selectionAsync();
    const canMoveUp = index > 0;
    const canMoveDown = index < headings.length - 1;

    const actions: { label: string; destructive?: boolean; run: () => void }[] = [
      {
        label: 'New To-Do',
        run: () => void startDraftTask({ projectId: project.id, headingId: heading.id }),
      },
      {
        label: 'Rename Heading',
        run: () => {
          Alert.prompt(
            'Rename Heading',
            undefined,
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Save',
                onPress: (title?: string) => {
                  if (title?.trim()) {
                    void renameProjectHeading(project.id, heading.id, title.trim());
                  }
                },
              },
            ],
            'plain-text',
            heading.title
          );
        },
      },
    ];

    if (canMoveUp) {
      actions.push({
        label: 'Move Up',
        run: () => {
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
          void moveProjectHeading(project.id, heading.id, -1);
        },
      });
    }
    if (canMoveDown) {
      actions.push({
        label: 'Move Down',
        run: () => {
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
          void moveProjectHeading(project.id, heading.id, 1);
        },
      });
    }
    actions.push({
      label: 'Delete Heading',
      destructive: true,
      run: () => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        void deleteProjectHeading(project.id, heading.id);
      },
    });

    if (Platform.OS === 'ios') {
      const destructiveIdx = actions.findIndex((a) => a.destructive) + 1;
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: heading.title,
          options: ['Cancel', ...actions.map((a) => a.label)],
          cancelButtonIndex: 0,
          destructiveButtonIndex: destructiveIdx > 0 ? destructiveIdx : undefined,
        },
        (idx) => {
          if (idx === 0) return;
          actions[idx - 1]?.run();
        }
      );
    } else {
      Alert.alert(heading.title, undefined, [
        ...actions.map((a) => ({
          text: a.label,
          style: a.destructive ? ('destructive' as const) : ('default' as const),
          onPress: a.run,
        })),
        { text: 'Cancel', style: 'cancel' as const },
      ]);
    }
  };

  const hasAnyContent =
    unheadedTasks.length > 0 || headings.length > 0 || doneTasks.length > 0;

  return (
    <Screen
      onAdd={() => void startDraftTask({ projectId: project.id })}
      dropDefaults={{ projectId: project.id }}
    >
      <TaskScrollView contentContainerStyle={s.scroll}>
        <View style={s.topBar}>
          <CircleButton icon="chevron-back" label="Back" onPress={() => router.back()} />
          <CircleButton icon="ellipsis-horizontal" label="More options" onPress={showMore} />
        </View>

        <View style={s.header}>
          <View style={s.titleRow}>
            <ProjectRing progress={progress.ratio} size={26} color={p.blue} />
            <Text style={s.title} numberOfLines={2}>
              {project.name}
            </Text>
            <Pressable
              onPress={showMore}
              hitSlop={10}
              accessibilityLabel="Project options"
              style={({ pressed }) => [s.inlineMore, pressed && { opacity: 0.5 }]}
            >
              <Ionicons name="ellipsis-horizontal" size={18} color={p.inkTertiary} />
            </Pressable>
          </View>
          {area ? <Text style={s.areaTag}>{area.name}</Text> : null}
          {project.notes ? <Text style={s.notes}>{project.notes}</Text> : null}
        </View>

        {!hasAnyContent ? (
          <EmptyState
            title="No tasks yet"
            copy="Tap + to add a to-do, or ••• to add a heading section."
          />
        ) : (
          <View style={s.list}>
            {unheadedTasks.map((t) => (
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

            {headings.map((h, idx) => {
              const items = tasksByHeading[h.id] ?? [];
              return (
                <View key={h.id} style={s.headingBlock}>
                  <ProjectHeadingRow
                    heading={h}
                    onMore={() => showHeadingMenu(h, idx)}
                    styles={s}
                    iconColor={p.blueHeading}
                  />

                  {items.map((t) => (
                    <TaskRow
                      key={t.id}
                      task={t}
                      hideContext
                      showDate
                      onToggle={() => void toggleComplete(t.id)}
                      onPress={() =>
                        router.push({ pathname: '/task/[id]', params: { id: t.id } })
                      }
                      onSnooze={() => void snoozeTask(t.id)}
                    />
                  ))}
                </View>
              );
            })}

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

function ProjectHeadingRow({
  heading,
  onMore,
  styles: s,
  iconColor,
}: {
  heading: ProjectHeading;
  onMore: () => void;
  styles: ReturnType<typeof makeStyles>;
  iconColor: string;
}) {
  const rowRef = useRef<React.ComponentRef<typeof View>>(null);
  const shiftY = useDropHeadingRegistration(heading.id, rowRef);

  return (
    <Animated.View
      ref={rowRef}
      collapsable={false}
      style={[s.headingRow, { transform: [{ translateY: shiftY }] }]}
    >
      <Text style={s.headingTitle} numberOfLines={1}>
        {heading.title}
      </Text>
      <Pressable
        onPress={onMore}
        hitSlop={10}
        accessibilityLabel={`${heading.title} heading options`}
        style={({ pressed }) => [pressed && { opacity: 0.5 }]}
      >
        <Ionicons name="ellipsis-horizontal" size={17} color={iconColor} />
      </Pressable>
    </Animated.View>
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
      fontSize: 28,
      fontWeight: '700',
      letterSpacing: 0.2,
      color: p.ink,
      flexShrink: 1,
    },
    inlineMore: {
      paddingTop: 2,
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
    headingBlock: {
      marginTop: 22,
    },
    headingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginHorizontal: 20,
      marginBottom: 6,
      paddingBottom: 7,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: p.hairline,
    },
    headingTitle: {
      flex: 1,
      fontSize: 16,
      fontWeight: '700',
      color: p.blueHeading,
      marginRight: 10,
    },
    doneBlock: { marginTop: 26 },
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
