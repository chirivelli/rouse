import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Keyboard,
  LayoutAnimation,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  CircleButton,
  GlassMenuButton,
  type GlassMenuItem,
  Screen,
  TaskScrollView,
  useDropHeadingRegistration,
} from '../../components/Chrome';
import { EmptyState } from '../../components/EmptyState';
import { ProjectRing } from '../../components/ProjectRing';
import { TaskRow } from '../../components/TaskRow';
import { useTasks } from '../../store/taskStore';
import { depth, type Palette, usePalette } from '../../theme/theme';
import type { ProjectHeading } from '../../types/task';
import { projectProgress } from '../../utils/groups';
import { useSessionCompleted } from '../../utils/useSessionCompleted';

type ProjectFilter = 'pending' | 'completed' | 'all';

const FILTER_OPTIONS: { key: ProjectFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'completed', label: 'Completed' },
];

export default function ProjectScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = usePalette();
  const s = useMemo(() => makeStyles(p), [p]);
  const insets = useSafeAreaInsets();
  const {
    tasks,
    projects,
    areas,
    startDraftTask,
    moveTask,
    toggleComplete,
    snoozeTask,
    updateProject,
    deleteProject,
    addProjectHeading,
    renameProjectHeading,
    moveProjectHeading,
    reorderProjectHeading,
    deleteProjectHeading,
  } = useTasks();

  const [filter, setFilter] = useState<ProjectFilter>('all');
  const [focusHeadingId, setFocusHeadingId] = useState<string | null>(null);
  const { retainedIds, handleToggle, clearRetained } = useSessionCompleted();

  // Collapsible Things 3 heading drag-and-drop state
  const [draggingHeading, setDraggingHeading] = useState<{
    id: string;
    title: string;
    top: number;
    height: number;
  } | null>(null);
  const headingBlockRefs = useRef<Map<string, React.ComponentRef<typeof View>>>(new Map());
  const headingShiftMapRef = useRef<Map<string, Animated.Value>>(new Map());
  const getHeadingShift = useCallback((headingId: string) => {
    let v = headingShiftMapRef.current.get(headingId);
    if (!v) {
      v = new Animated.Value(0);
      headingShiftMapRef.current.set(headingId, v);
    }
    return v;
  }, []);

  const headingDragActiveRef = useRef(false);
  const headingDragClaimedRef = useRef(false);
  const headingDragFromIdxRef = useRef(-1);
  const headingDragTargetIdxRef = useRef(-1);
  const headingDragStartYRef = useRef<number | null>(null);
  const headingDragTopRef = useRef(0);
  const headingDragHeaderHRef = useRef(36);
  const measuredBlocksRef = useRef<
    { id: string; top: number; bottom: number; midY: number }[]
  >([]);
  const headingDragOffsetY = useRef(new Animated.Value(0)).current;
  const headingDragScale = useRef(new Animated.Value(1)).current;
  const headingSlotY = useRef(new Animated.Value(0)).current;
  const headingSlotOpacity = useRef(new Animated.Value(0)).current;
  const hasHeadingSlotPosRef = useRef(false);
  const pendingHeadingCommitResetRef = useRef(false);

  const project = useMemo(() => projects.find((pr) => pr.id === id), [projects, id]);
  const [draftName, setDraftName] = useState(project?.name ?? '');
  const [draftNotes, setDraftNotes] = useState(project?.notes ?? '');

  useEffect(() => {
    setDraftName(project?.name ?? '');
  }, [project?.id, project?.name]);

  useEffect(() => {
    setDraftNotes(project?.notes ?? '');
  }, [project?.id, project?.notes]);
  const area = useMemo(
    () => (project?.areaId ? areas.find((a) => a.id === project.areaId) : undefined),
    [project?.areaId, areas]
  );

  const headings = project?.headings ?? [];

  const { unheadedTasks, tasksByHeading, progress, totalProjectTasks } = useMemo(() => {
    const projectTasks = tasks.filter((t) => t.projectId === id && !t.deletedAt);
    const visible = projectTasks.filter((t) => {
      if (filter === 'all') return true;
      if (filter === 'completed') return t.completed || retainedIds.has(t.id);
      return !t.completed || retainedIds.has(t.id);
    });

    const headingIds = new Set((project?.headings ?? []).map((h) => h.id));
    const unheaded = visible.filter((t) => !t.headingId || !headingIds.has(t.headingId));
    const byHeading: Record<string, typeof visible> = {};
    for (const h of project?.headings ?? []) {
      byHeading[h.id] = visible.filter((t) => t.headingId === h.id);
    }

    return {
      unheadedTasks: unheaded,
      tasksByHeading: byHeading,
      progress: projectProgress(tasks, id),
      totalProjectTasks: projectTasks.length,
    };
  }, [tasks, id, project?.headings, filter, retainedIds]);

  const resetHeadingDrag = useCallback(
    (immediateCommit: boolean) => {
      headingDragActiveRef.current = false;
      headingDragClaimedRef.current = false;
      headingDragFromIdxRef.current = -1;
      headingDragTargetIdxRef.current = -1;
      headingDragStartYRef.current = null;
      hasHeadingSlotPosRef.current = false;

      if (immediateCommit) {
        pendingHeadingCommitResetRef.current = true;
      } else {
        for (const shift of headingShiftMapRef.current.values()) {
          Animated.spring(shift, {
            toValue: 0,
            damping: 26,
            stiffness: 420,
            useNativeDriver: true,
          }).start();
        }
        Animated.timing(headingSlotOpacity, {
          toValue: 0,
          duration: 120,
          useNativeDriver: true,
        }).start();
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      }

      setDraggingHeading(null);
    },
    [headingSlotOpacity]
  );

  useLayoutEffect(() => {
    if (draggingHeading === null && pendingHeadingCommitResetRef.current) {
      pendingHeadingCommitResetRef.current = false;
      for (const shift of headingShiftMapRef.current.values()) {
        shift.stopAnimation();
        shift.setValue(0);
      }
      headingSlotOpacity.stopAnimation();
      headingSlotOpacity.setValue(0);
      headingDragOffsetY.stopAnimation();
      headingDragScale.stopAnimation();
      headingDragOffsetY.setValue(0);
      headingDragScale.setValue(1);
    }
  }, [draggingHeading, headingSlotOpacity, headingDragOffsetY, headingDragScale]);

  const headingsRef = useRef(headings);
  headingsRef.current = headings;
  const projectIdRef = useRef(project?.id);
  projectIdRef.current = project?.id;

  const beginHeadingDrag = useCallback(
    (
      heading: ProjectHeading,
      index: number,
      headerNode: React.ComponentRef<typeof View> | null
    ) => {
      if (!headerNode || headingsRef.current.length <= 1) return;
      Keyboard.dismiss();
      setFocusHeadingId(null);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

      const currentHeadings = headingsRef.current;
      headingDragActiveRef.current = true;
      headingDragClaimedRef.current = false;
      headingDragFromIdxRef.current = index;
      headingDragTargetIdxRef.current = index;
      headingDragStartYRef.current = null;
      hasHeadingSlotPosRef.current = false;

      // Measure header + all heading blocks before collapsing tasks so we can compute exact post-collapse bounds
      headerNode.measureInWindow((_hx, hy, _hw, hh) => {
        if (!headingDragActiveRef.current) return;
        const headerH = hh > 0 ? hh : 36;
        headingDragTopRef.current = hy;
        headingDragHeaderHRef.current = headerH;
        headingDragOffsetY.setValue(0);
        headingDragScale.setValue(1);

        const rawBlocks: { id: string; top: number; bottom: number; index: number }[] = [];
        let pending = currentHeadings.length;
        const finalizeMeasurements = () => {
          rawBlocks.sort((a, b) => a.index - b.index);
          const draggedBlock = rawBlocks.find((b) => b.id === heading.id);
          const collapsedDelta = draggedBlock
            ? Math.max(0, draggedBlock.bottom - draggedBlock.top - headerH)
            : 0;

          measuredBlocksRef.current = rawBlocks.map((b) => {
            if (b.id === heading.id) {
              return {
                id: b.id,
                top: b.top,
                bottom: b.top + headerH,
                midY: b.top + headerH / 2,
              };
            }
            const shiftUp = b.index > index ? collapsedDelta : 0;
            const top = b.top - shiftUp;
            const bottom = b.bottom - shiftUp;
            return {
              id: b.id,
              top,
              bottom,
              midY: (top + bottom) / 2,
            };
          });
        };

        currentHeadings.forEach((item, idx) => {
          const blockNode = headingBlockRefs.current.get(item.id);
          if (!blockNode) {
            pending -= 1;
            if (pending === 0) finalizeMeasurements();
            return;
          }
          blockNode.measureInWindow((_bx, by, _bw, bh) => {
            if (bh > 0) {
              rawBlocks.push({ id: item.id, top: by, bottom: by + bh, index: idx });
            }
            pending -= 1;
            if (pending === 0) finalizeMeasurements();
          });
        });

        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setDraggingHeading({
          id: heading.id,
          title: heading.title,
          top: hy,
          height: headerH,
        });
        Animated.spring(headingDragScale, {
          toValue: 1.025,
          damping: 22,
          stiffness: 340,
          useNativeDriver: true,
        }).start();
      });
    },
    [headingDragOffsetY, headingDragScale]
  );

  const endHeadingDragIfUnclaimed = useCallback(() => {
    setTimeout(() => {
      if (headingDragActiveRef.current && !headingDragClaimedRef.current) {
        resetHeadingDrag(false);
      }
    }, 0);
  }, [resetHeadingDrag]);

  const headingDragLogicRef = useRef({
    onGrant: (_pageY: number) => {},
    onMove: (_pageY: number) => {},
    onRelease: () => {},
    onCancel: () => {},
  });

  headingDragLogicRef.current = {
    onGrant: (pageY: number) => {
      headingDragClaimedRef.current = true;
      headingDragStartYRef.current = pageY;
    },
    onMove: (pageY: number) => {
      if (!headingDragActiveRef.current) return;
      if (headingDragStartYRef.current === null) {
        headingDragStartYRef.current = pageY;
      }
      const offset = pageY - headingDragStartYRef.current;
      headingDragOffsetY.setValue(offset);

      const blocks = measuredBlocksRef.current;
      const fromIdx = headingDragFromIdxRef.current;
      if (fromIdx < 0 || blocks.length <= 1) return;

      const headerH = headingDragHeaderHRef.current;
      const cardCenterY = headingDragTopRef.current + offset + headerH / 2;
      const otherBlocks = blocks.filter((_, idx) => idx !== fromIdx);

      let insertPos = otherBlocks.findIndex((b) => cardCenterY < b.midY);
      if (insertPos === -1) insertPos = otherBlocks.length;

      let slotY: number;
      if (insertPos === fromIdx) {
        slotY = blocks[fromIdx].top;
      } else if (insertPos < fromIdx) {
        slotY = otherBlocks[insertPos].top;
      } else {
        slotY = otherBlocks[insertPos - 1].bottom - headerH;
      }

      if (headingDragTargetIdxRef.current !== insertPos) {
        headingDragTargetIdxRef.current = insertPos;
        void Haptics.selectionAsync();

        for (let k = 0; k < otherBlocks.length; k += 1) {
          let shift = 0;
          if (insertPos < fromIdx && k >= insertPos && k < fromIdx) {
            shift = headerH + 22;
          } else if (insertPos > fromIdx && k >= fromIdx && k < insertPos) {
            shift = -(headerH + 22);
          }
          Animated.spring(getHeadingShift(otherBlocks[k].id), {
            toValue: shift,
            damping: 26,
            stiffness: 420,
            useNativeDriver: true,
          }).start();
        }

        const localSlotY = slotY - insets.top;
        if (hasHeadingSlotPosRef.current) {
          Animated.spring(headingSlotY, {
            toValue: localSlotY,
            damping: 26,
            stiffness: 420,
            useNativeDriver: true,
          }).start();
        } else {
          hasHeadingSlotPosRef.current = true;
          headingSlotY.setValue(localSlotY);
          Animated.timing(headingSlotOpacity, {
            toValue: 1,
            duration: 110,
            useNativeDriver: true,
          }).start();
        }
      }
    },
    onRelease: () => {
      const fromIdx = headingDragFromIdxRef.current;
      const toIdx = headingDragTargetIdxRef.current;
      const projId = projectIdRef.current;
      const moved = Boolean(projId && fromIdx >= 0 && toIdx >= 0 && fromIdx !== toIdx);

      if (moved && projId) {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        void reorderProjectHeading(projId, fromIdx, toIdx);
        resetHeadingDrag(true);
      } else {
        resetHeadingDrag(false);
      }
    },
    onCancel: () => {
      resetHeadingDrag(false);
    },
  };

  const headingDragPanResponder = React.useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponderCapture: () => false,
        onMoveShouldSetPanResponderCapture: () => headingDragActiveRef.current,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (evt) =>
          headingDragLogicRef.current.onGrant(evt.nativeEvent.pageY),
        onPanResponderMove: (evt) =>
          headingDragLogicRef.current.onMove(evt.nativeEvent.pageY),
        onPanResponderRelease: () => headingDragLogicRef.current.onRelease(),
        onPanResponderTerminate: () => headingDragLogicRef.current.onCancel(),
      }),
    []
  );

  if (!project) {
    return (
      <Screen fab={false}>
        <EmptyState title="Project not found" copy="It may have been deleted." />
      </Screen>
    );
  }

  const commitProjectName = () => {
    const trimmed = draftName.trim();
    if (!trimmed) {
      setDraftName(project.name);
      return;
    }
    if (trimmed !== project.name) {
      void updateProject(project.id, { name: trimmed });
    }
  };

  const commitProjectNotes = () => {
    const trimmed = draftNotes.trim() || undefined;
    if (trimmed !== project.notes) {
      void updateProject(project.id, { notes: trimmed });
    }
  };

  const createInlineHeading = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    void (async () => {
      const created = await addProjectHeading(project.id, 'New Heading');
      if (created) {
        setFocusHeadingId(created.id);
      }
    })();
  };

  const projectMenuItems: GlassMenuItem[] = [
    {
      label: 'New Heading',
      icon: 'text-outline',
      onPress: createInlineHeading,
    },
    {
      label: 'Delete Project',
      icon: 'trash-outline',
      destructive: true,
      onPress: () => {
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
      },
    },
  ];

  const buildHeadingMenuItems = (heading: ProjectHeading, index: number): GlassMenuItem[] => {
    const items: GlassMenuItem[] = [
      {
        label: 'New To-Do',
        icon: 'add-circle-outline',
        onPress: () => void startDraftTask({ projectId: project.id, headingId: heading.id }),
      },
      {
        label: 'Rename Heading',
        icon: 'pencil-outline',
        onPress: () => setFocusHeadingId(heading.id),
      },
    ];

    if (index > 0) {
      items.push({
        label: 'Move Up',
        icon: 'arrow-up-outline',
        onPress: () => {
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
          void moveProjectHeading(project.id, heading.id, -1);
        },
      });
    }
    if (index < headings.length - 1) {
      items.push({
        label: 'Move Down',
        icon: 'arrow-down-outline',
        onPress: () => {
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
          void moveProjectHeading(project.id, heading.id, 1);
        },
      });
    }
    items.push({
      label: 'Delete Heading',
      icon: 'trash-outline',
      destructive: true,
      onPress: () => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        void deleteProjectHeading(project.id, heading.id);
      },
    });

    return items;
  };

  const selectFilter = (next: ProjectFilter) => {
    if (next === filter) return;
    void Haptics.selectionAsync();
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    clearRetained();
    setFilter(next);
  };

  const toggleProjectTask = (taskId: string, currentlyCompleted: boolean) => {
    if (filter === 'all') {
      void toggleComplete(taskId);
      return;
    }
    handleToggle(taskId, currentlyCompleted, toggleComplete, {
      retainWhen: filter === 'completed' ? 'uncomplete' : 'complete',
    });
  };

  const hasAnyContent = unheadedTasks.length > 0 || headings.length > 0;

  return (
    <Screen
      onAdd={() => void startDraftTask({ projectId: project.id })}
      dropDefaults={{ projectId: project.id }}
      allowDropAboveFirstHeading
      onTaskDrop={(task, slot) => {
        void moveTask(task.id, {
          hasHeadingChange: true,
          headingId: slot.headingId,
          insertBeforeTaskId: slot.insertBeforeTaskId,
          insertAfterTaskId: slot.insertAfterTaskId,
        });
      }}
    >
      <View style={s.flex} {...headingDragPanResponder.panHandlers}>
        <TaskScrollView
          contentContainerStyle={s.scroll}
          scrollEnabled={!draggingHeading}
        >
        <View style={s.topBar}>
          <CircleButton icon="chevron-back" label="Back" onPress={() => router.back()} />
          <GlassMenuButton items={projectMenuItems} label="Project options" />
        </View>

        <View style={s.header}>
          <View style={s.titleRow}>
            <ProjectRing progress={progress.ratio} size={26} color={p.blue} />
            <TextInput
              value={draftName}
              onChangeText={setDraftName}
              onBlur={commitProjectName}
              onSubmitEditing={commitProjectName}
              placeholder="Project Name"
              placeholderTextColor={p.inkTertiary}
              returnKeyType="done"
              style={s.titleInput}
            />
          </View>
          {area ? <Text style={s.areaTag}>{area.name}</Text> : null}
          <TextInput
            value={draftNotes}
            onChangeText={setDraftNotes}
            onBlur={commitProjectNotes}
            placeholder="Notes"
            placeholderTextColor={p.inkTertiary}
            multiline
            style={s.notesInput}
          />
        </View>

        {/* Things 3 style top filter pills: Pending · Completed · All */}
        {totalProjectTasks > 0 && (
          <View style={s.filterBar}>
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => selectFilter(opt.key)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={({ pressed }) => [
                    s.filterPill,
                    active && s.filterPillActive,
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <Text style={[s.filterText, active && s.filterTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}

        {!hasAnyContent ? (
          <EmptyState
            title={
              filter === 'completed'
                ? 'No completed tasks yet'
                : 'No tasks yet'
            }
            copy={
              filter === 'completed'
                ? 'Tasks you check off in this project appear here.'
                : 'Tap + to add a to-do, or ••• to add a heading section.'
            }
          />
        ) : (
          <View style={s.list}>
            {unheadedTasks.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                hideContext
                showDate
                onToggle={() => toggleProjectTask(t.id, t.completed)}
                onPress={() => router.push({ pathname: '/task/[id]', params: { id: t.id } })}
                onSnooze={() => void snoozeTask(t.id)}
              />
            ))}

            {headings.map((h, idx) => {
              const items = tasksByHeading[h.id] ?? [];
              if (filter === 'completed' && items.length === 0) return null;
              const isDraggedHeading = draggingHeading?.id === h.id;
              const blockShiftY = getHeadingShift(h.id);
              return (
                <Animated.View
                  key={h.id}
                  ref={(node) => {
                    if (node) headingBlockRefs.current.set(h.id, node);
                    else headingBlockRefs.current.delete(h.id);
                  }}
                  collapsable={false}
                  style={[
                    s.headingBlock,
                    { transform: [{ translateY: blockShiftY }] },
                  ]}
                >
                  <ProjectHeadingRow
                    heading={h}
                    isEditing={focusHeadingId === h.id}
                    isDragged={isDraggedHeading}
                    canDrag={headings.length > 1}
                    onStartEdit={() => setFocusHeadingId(h.id)}
                    onEndEdit={() => {
                      if (focusHeadingId === h.id) setFocusHeadingId(null);
                    }}
                    onRename={(nextTitle) => {
                      if (focusHeadingId === h.id) setFocusHeadingId(null);
                      void renameProjectHeading(project.id, h.id, nextTitle);
                    }}
                    onDragStart={(node) => beginHeadingDrag(h, idx, node)}
                    onDragPressOut={endHeadingDragIfUnclaimed}
                    menuItems={buildHeadingMenuItems(h, idx)}
                    styles={s}
                    iconColor={p.blueHeading}
                    placeholderColor={p.inkTertiary}
                  />

                  {!isDraggedHeading &&
                    items.map((t) => (
                      <TaskRow
                        key={t.id}
                        task={t}
                        hideContext
                        showDate
                        onToggle={() => toggleProjectTask(t.id, t.completed)}
                        onPress={() =>
                          router.push({ pathname: '/task/[id]', params: { id: t.id } })
                        }
                        onSnooze={() => void snoozeTask(t.id)}
                      />
                    ))}
                </Animated.View>
              );
            })}
          </View>
        )}
        </TaskScrollView>

        {/* Drop placeholder pill for heading reordering */}
        <Animated.View
          pointerEvents="none"
          style={[
            s.headingDropSlot,
            {
              backgroundColor:
                p.scheme === 'dark'
                  ? 'rgba(255,255,255,0.08)'
                  : 'rgba(17,27,45,0.07)',
              opacity: headingSlotOpacity,
              transform: [{ translateY: headingSlotY }],
            },
          ]}
        />

        {/* Floating lifted Things 3 heading card (collapsed) */}
        {draggingHeading ? (
          <Animated.View
            pointerEvents="none"
            style={[
              s.dragHeadingCard,
              {
                top: draggingHeading.top - insets.top,
                backgroundColor: p.card,
                borderColor: p.hairline,
                boxShadow: depth(p).card,
                transform: [
                  { translateY: headingDragOffsetY },
                  { scale: headingDragScale },
                ],
              },
            ]}
          >
            <Text style={s.dragHeadingTitle} numberOfLines={1}>
              {draggingHeading.title}
            </Text>
            <Ionicons name="ellipsis-horizontal" size={17} color={p.blueHeading} />
          </Animated.View>
        ) : null}
      </View>
    </Screen>
  );
}

function ProjectHeadingRow({
  heading,
  isEditing,
  isDragged,
  canDrag,
  onStartEdit,
  onEndEdit,
  onRename,
  onDragStart,
  onDragPressOut,
  menuItems,
  styles: s,
  iconColor,
  placeholderColor,
}: {
  heading: ProjectHeading;
  isEditing: boolean;
  isDragged: boolean;
  canDrag: boolean;
  onStartEdit: () => void;
  onEndEdit: () => void;
  onRename: (nextTitle: string) => void;
  onDragStart: (node: React.ComponentRef<typeof View> | null) => void;
  onDragPressOut: () => void;
  menuItems: GlassMenuItem[];
  styles: ReturnType<typeof makeStyles>;
  iconColor: string;
  placeholderColor: string;
}) {
  const rowRef = useRef<React.ComponentRef<typeof View>>(null);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const shiftY = useDropHeadingRegistration(heading.id, rowRef);
  const [draft, setDraft] = useState(heading.title);

  useEffect(() => {
    setDraft(heading.title);
  }, [heading.title]);

  useEffect(() => {
    if (isEditing) {
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [isEditing]);

  const commit = () => {
    const trimmed = draft.trim();
    if (!trimmed) {
      setDraft(heading.title);
      onEndEdit();
      return;
    }
    if (trimmed !== heading.title) {
      onRename(trimmed);
    } else {
      onEndEdit();
    }
  };

  return (
    <Animated.View
      ref={rowRef}
      collapsable={false}
      style={[
        s.headingRow,
        {
          transform: [{ translateY: shiftY }],
          opacity: isDragged ? 0 : 1,
        },
      ]}
    >
      {isEditing ? (
        <TextInput
          ref={inputRef}
          value={draft}
          onChangeText={setDraft}
          onBlur={commit}
          onSubmitEditing={commit}
          autoFocus
          selectTextOnFocus
          placeholder="Heading"
          placeholderTextColor={placeholderColor}
          returnKeyType="done"
          style={s.headingTitleInput}
        />
      ) : (
        <Pressable
          onPress={onStartEdit}
          onLongPress={canDrag ? () => onDragStart(rowRef.current) : undefined}
          onPressOut={canDrag ? onDragPressOut : undefined}
          delayLongPress={220}
          style={s.headingTitlePress}
        >
          <Text style={s.headingTitleInput} numberOfLines={1}>
            {heading.title}
          </Text>
        </Pressable>
      )}
      <GlassMenuButton
        items={menuItems}
        label={`${heading.title} heading options`}
        size={28}
        iconSize={15}
        tint={iconColor}
      />
    </Animated.View>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    flex: { flex: 1 },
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
    titleInput: {
      flex: 1,
      fontSize: 28,
      fontWeight: '700',
      letterSpacing: 0.2,
      color: p.ink,
      padding: 0,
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
    notesInput: {
      fontSize: 15,
      lineHeight: 22,
      color: p.inkSecondary,
      marginTop: 4,
      padding: 0,
    },
    filterBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 20,
      marginTop: 18,
    },
    filterPill: {
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 999,
    },
    filterPillActive: {
      backgroundColor: p.scheme === 'dark' ? '#3C4352' : '#B5BAC4',
    },
    filterText: {
      fontSize: 14,
      fontWeight: '600',
      color: p.inkTertiary,
    },
    filterTextActive: {
      color: '#FFFFFF',
    },
    list: { marginTop: 14 },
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
    headingTitlePress: {
      flex: 1,
      justifyContent: 'center',
      paddingVertical: 2,
    },
    headingTitleInput: {
      flex: 1,
      fontSize: 16,
      fontWeight: '700',
      color: p.blueHeading,
      marginRight: 10,
      padding: 0,
    },
    headingDropSlot: {
      position: 'absolute',
      top: 0,
      left: 16,
      right: 16,
      height: 40,
      borderRadius: 12,
      zIndex: 35,
    },
    dragHeadingCard: {
      position: 'absolute',
      left: 12,
      right: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      zIndex: 55,
    },
    dragHeadingTitle: {
      flex: 1,
      fontSize: 16,
      fontWeight: '700',
      color: p.blueHeading,
      marginRight: 10,
    },
  });
}
