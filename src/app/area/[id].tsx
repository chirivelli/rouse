import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AreaEditorModal } from '../../components/AreaEditorModal';
import { AreaIcon } from '../../components/AreaIcon';
import {
  type GlassMenuItem,
  Screen,
  ScreenHeader,
  SectionHeading,
  TaskScrollView,
} from '../../components/Chrome';
import { EmptyState } from '../../components/EmptyState';
import { ProjectRing } from '../../components/ProjectRing';
import { TaskRow } from '../../components/TaskRow';
import { useTasks } from '../../store/taskStore';
import { type Palette, usePalette } from '../../theme/theme';
import { projectProgress } from '../../utils/groups';
import { useSessionCompleted } from '../../utils/useSessionCompleted';

export default function AreaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = usePalette();
  const s = useMemo(() => makeStyles(p), [p]);
  const {
    areas,
    projects,
    tasks,
    startDraftTask,
    addProject,
    updateArea,
    deleteArea,
    toggleComplete,
    snoozeTask,
  } = useTasks();

  const area = useMemo(() => areas.find((a) => a.id === id), [areas, id]);
  const [editorVisible, setEditorVisible] = useState(false);
  const { retainedIds, handleToggle } = useSessionCompleted();

  const areaProjects = useMemo(
    () => projects.filter((pr) => pr.areaId === id && !pr.completed),
    [projects, id]
  );

  const directTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.areaId === id &&
          !t.projectId &&
          !t.deletedAt &&
          (!t.completed || retainedIds.has(t.id))
      ),
    [tasks, id, retainedIds]
  );

  if (!area) {
    return (
      <Screen fab={false}>
        <EmptyState title="Area not found" copy="It may have been deleted." />
      </Screen>
    );
  }

  const promptNewProject = () => {
    Alert.prompt(
      `New Project in ${area.name}`,
      undefined,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Create',
          onPress: async (name?: string) => {
            if (!name?.trim()) return;
            const created = await addProject({ name: name.trim(), areaId: area.id });
            router.push({ pathname: '/project/[id]', params: { id: created.id } });
          },
        },
      ],
      'plain-text'
    );
  };

  const areaMenuItems: GlassMenuItem[] = [
    {
      label: 'New Project',
      icon: 'add-circle-outline',
      onPress: promptNewProject,
    },
    {
      label: 'Customize Area',
      icon: 'color-palette-outline',
      onPress: () => setEditorVisible(true),
    },
    {
      label: 'Delete Area',
      icon: 'trash-outline',
      destructive: true,
      onPress: () => {
        Alert.alert(
          'Delete Area?',
          'Projects and tasks inside will remain in your lists.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Delete',
              style: 'destructive',
              onPress: async () => {
                await deleteArea(area.id);
                router.back();
              },
            },
          ]
        );
      },
    },
  ];

  return (
    <Screen
      onAdd={() => void startDraftTask({ areaId: area.id })}
      dropDefaults={{ areaId: area.id }}
    >
      <TaskScrollView contentContainerStyle={s.scroll}>
        <ScreenHeader
          leading={<AreaIcon icon={area.icon} color={area.color} size={34} />}
          title={area.name}
          moreMenu={areaMenuItems}
        />

        {areaProjects.length === 0 && directTasks.length === 0 ? (
          <EmptyState
            title={`Nothing in ${area.name} yet`}
            copy="Tap + for a task, or ••• to start a new project in this area."
          />
        ) : (
          <>
            {areaProjects.length > 0 && (
              <View style={s.projectsWrap}>
                {areaProjects.map((pr) => {
                  const prog = projectProgress(tasks, pr.id);
                  return (
                    <Pressable
                      key={pr.id}
                      onPress={() =>
                        router.push({ pathname: '/project/[id]', params: { id: pr.id } })
                      }
                      style={({ pressed }) => [
                        s.projectRow,
                        pressed && { backgroundColor: p.blueSoft },
                      ]}
                    >
                      <ProjectRing progress={prog.ratio} size={20} color={p.blue} />
                      <Text style={s.projectName} numberOfLines={1}>
                        {pr.name}
                      </Text>
                      {prog.open > 0 ? <Text style={s.count}>{prog.open}</Text> : null}
                    </Pressable>
                  );
                })}
              </View>
            )}

            {directTasks.length > 0 && (
              <>
                {areaProjects.length > 0 && <SectionHeading title="Tasks" />}
                <View style={areaProjects.length === 0 ? s.list : undefined}>
                  {directTasks.map((t) => (
                    <TaskRow
                      key={t.id}
                      task={t}
                      hideContext
                      showDate
                      onToggle={() => handleToggle(t.id, t.completed, toggleComplete)}
                      onPress={() =>
                        router.push({ pathname: '/task/[id]', params: { id: t.id } })
                      }
                      onSnooze={() => void snoozeTask(t.id)}
                    />
                  ))}
                </View>
              </>
            )}
          </>
        )}
      </TaskScrollView>

      <AreaEditorModal
        visible={editorVisible}
        mode="edit"
        initialName={area.name}
        initialIcon={area.icon}
        initialColor={area.color}
        onClose={() => setEditorVisible(false)}
        onSave={(val) => {
          void updateArea(area.id, val);
        }}
      />
    </Screen>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    scroll: { paddingBottom: 140 },
    projectsWrap: { marginTop: 18 },
    projectRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      marginHorizontal: 8,
      paddingHorizontal: 12,
      height: 44,
      borderRadius: 10,
    },
    projectName: {
      flex: 1,
      fontSize: 17,
      fontWeight: '600',
      color: p.ink,
    },
    count: {
      fontSize: 16,
      color: p.inkTertiary,
      fontVariant: ['tabular-nums'],
    },
    list: { marginTop: 14 },
  });
}
