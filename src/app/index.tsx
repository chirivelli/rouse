import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, type Href } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  LayoutAnimation,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AlarmTray } from '../components/AlarmTray';
import { AreaEditorModal } from '../components/AreaEditorModal';
import { AreaIcon } from '../components/AreaIcon';
import {
  CircleButton,
  GlassActionGroup,
  type IconName,
  Screen,
  useDropHeadingRegistration,
  useDropRowRegistration,
} from '../components/Chrome';
import { ProjectRing } from '../components/ProjectRing';
import { QuickFindModal } from '../components/QuickFindModal';
import { TodayCalendarIcon, UpcomingCalendarIcon } from '../components/TodayCalendarIcon';
import { useTasks } from '../store/taskStore';
import { blueGradient, depth, type Palette, usePalette } from '../theme/theme';
import type { AreaItem, SmartListConfig, SmartListId } from '../types/task';
import {
  projectProgress,
  selectAllOpen,
  selectArmed,
  selectDeleted,
  selectInbox,
  selectCompleted,
  selectNextAlarm,
  selectToday,
  selectTomorrow,
  selectUpcoming,
} from '../utils/groups';
import { useNow } from '../utils/useNow';

interface SmartListMeta {
  id: SmartListId;
  label: string;
  icon: IconName;
  href: Href;
  color: (p: Palette) => string;
  mutedCount?: boolean;
}

const SMART_LIST_META: Record<SmartListId, SmartListMeta> = {
  inbox: {
    id: 'inbox',
    label: 'Inbox',
    icon: 'file-tray',
    href: '/inbox',
    color: (p) => p.blue,
  },
  today: {
    id: 'today',
    label: 'Today',
    icon: 'star',
    href: '/today',
    color: (p) => p.danger,
  },
  upcoming: {
    id: 'upcoming',
    label: 'Upcoming',
    icon: 'calendar-outline',
    href: '/upcoming',
    color: (p) => p.star,
  },
  completed: {
    id: 'completed',
    label: 'Completed',
    icon: 'checkmark-circle',
    href: '/completed',
    color: (p) => p.completed,
    mutedCount: true,
  },
  tomorrow: {
    id: 'tomorrow',
    label: 'Tomorrow',
    icon: 'calendar',
    href: '/tomorrow',
    color: () => '#AF52DE',
  },
  all: {
    id: 'all',
    label: 'All',
    icon: 'layers',
    href: '/all',
    color: (p) => (p.scheme === 'dark' ? '#636B78' : '#5D6470'),
  },
  alarms: {
    id: 'alarms',
    label: 'Alarms',
    icon: 'alarm',
    href: '/alarms',
    color: (p) => p.danger,
  },
  deleted: {
    id: 'deleted',
    label: 'Deleted',
    icon: 'trash',
    href: '/deleted',
    color: (p) => p.danger,
    mutedCount: true,
  },
};

export default function HomeScreen() {
  const p = usePalette();
  const s = useMemo(() => makeStyles(p), [p]);
  const {
    tasks,
    areas,
    projects,
    settings,
    addArea,
    updateArea,
    addProject,
    startDraftTask,
    updateSettings,
  } = useTasks();

  const [collapsedAreas, setCollapsedAreas] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState(false);
  const [reorderingSmartLists, setReorderingSmartLists] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [areaModal, setAreaModal] = useState<{
    visible: boolean;
    mode: 'create' | 'edit';
    area?: AreaItem;
  }>({ visible: false, mode: 'create' });

  const now = useNow(15_000);
  const todayDayNum = new Date(now).getDate();
  const tomorrowDayNum = new Date(now + 24 * 60 * 60 * 1000).getDate();

  const counts = useMemo(() => {
    const today = selectToday(tasks, now, undefined, settings.defaultAllDayMinutes);
    const todayTotal =
      today.overdue.length +
      today.morning.length +
      today.afternoon.length +
      today.evening.length +
      today.night.length;

    return {
      inbox: selectInbox(tasks).length,
      today: todayTotal,
      upcoming: selectUpcoming(tasks, now).reduce((n, g) => n + g.items.length, 0),
      completed: selectCompleted(tasks).length,
      tomorrow: selectTomorrow(tasks, now).length,
      all: selectAllOpen(tasks).length,
      alarms: selectArmed(tasks).length,
      deleted: selectDeleted(tasks).length,
      next: selectNextAlarm(tasks, now),
    };
  }, [tasks, now, settings.defaultAllDayMinutes]);

  const activeProjects = useMemo(
    () => projects.filter((pr) => !pr.completed),
    [projects]
  );

  const standaloneProjects = useMemo(
    () => activeProjects.filter((pr) => !pr.areaId),
    [activeProjects]
  );

  const visibleSmartLists = useMemo(
    () => settings.smartLists.filter((item) => Boolean(SMART_LIST_META[item.id])),
    [settings.smartLists]
  );

  const enabledSmartLists = useMemo(
    () => visibleSmartLists.filter((item) => item.enabled),
    [visibleSmartLists]
  );

  const toggleEditMode = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setEditing((prev) => !prev);
  };

  const toggleSmartList = (id: SmartListId) => {
    void Haptics.selectionAsync();
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    const next = settings.smartLists.map((item) =>
      item.id === id ? { ...item, enabled: !item.enabled } : item
    );
    void updateSettings({ smartLists: next });
  };

  const reorderSmartList = (fromIndex: number, toIndex: number) => {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= visibleSmartLists.length ||
      toIndex >= visibleSmartLists.length
    ) {
      return;
    }
    const next = [...visibleSmartLists];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    void updateSettings({ smartLists: next });
  };

  const toggleArea = (id: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setCollapsedAreas((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const promptNewProject = (areaId?: string) => {
    Alert.prompt(
      'New Project',
      'Track a specific goal with its own tasks.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Create',
          onPress: async (name?: string) => {
            if (!name?.trim()) return;
            const created = await addProject({ name: name.trim(), areaId });
            router.push({ pathname: '/project/[id]', params: { id: created.id } });
          },
        },
      ],
      'plain-text',
      '',
      'default'
    );
  };

  const openNewAreaModal = () => {
    setAreaModal({ visible: true, mode: 'create' });
  };

  const openEditAreaModal = (area: AreaItem) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setAreaModal({ visible: true, mode: 'edit', area });
  };

  const dateLabel = new Date().toLocaleDateString([], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <Screen
      onAdd={() => {
        void startDraftTask();
        router.push('/inbox');
      }}
      leftTarget={{
        icon: 'cube-outline',
        label: 'New\nArea',
        onDrop: openNewAreaModal,
      }}
      onListDrop={(slot) => {
        promptNewProject(slot.headingId);
      }}
    >
      <ScrollView
        contentContainerStyle={s.scroll}
        showsVerticalScrollIndicator={false}
        scrollEnabled={!reorderingSmartLists}
      >
        <View style={s.topBar}>
          <Text style={s.date}>{dateLabel}</Text>
          <View style={s.topActions}>
            {editing ? (
              <Pressable
                onPress={toggleEditMode}
                style={({ pressed }) => [
                  s.doneBtn,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Text style={s.doneBtnText}>Done</Text>
              </Pressable>
            ) : (
              <GlassActionGroup spacing={8}>
                <CircleButton
                  icon="search"
                  label="Search"
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setSearchOpen(true);
                  }}
                />
                <CircleButton
                  icon="options-outline"
                  label="Edit Home"
                  onPress={toggleEditMode}
                />
                <CircleButton
                  icon="settings-outline"
                  label="Settings"
                  onPress={() => router.push('/settings')}
                />
              </GlassActionGroup>
            )}
          </View>
        </View>

        <AlarmTray
          next={counts.next}
          lines={counts.next ? [counts.next] : []}
          showDates
          onOpen={(id) => router.push({ pathname: '/task/[id]', params: { id } })}
        />

        {/* Smart Lists: Things 3 vertical rows (normal) or reorder/toggle card (edit mode) */}
        {editing ? (
          <View style={s.editSection}>
            <Text style={s.editHint}>
              Toggle smart lists and drag handles to reorder.
            </Text>
            <SmartListReorderCard
              items={visibleSmartLists}
              todayDayNum={todayDayNum}
              tomorrowDayNum={tomorrowDayNum}
              onToggle={toggleSmartList}
              onReorder={reorderSmartList}
              onDragActiveChange={setReorderingSmartLists}
              palette={p}
              styles={s}
            />
          </View>
        ) : (
          <View style={s.smartListGroup}>
            {enabledSmartLists.map((item) => {
              const meta = SMART_LIST_META[item.id];
              const count = counts[item.id];

              return (
                <Pressable
                  key={item.id}
                  onPress={() => router.push(meta.href)}
                  onLongPress={toggleEditMode}
                  delayLongPress={350}
                  style={({ pressed }) => [
                    s.thingsRow,
                    pressed && { backgroundColor: p.blueSoft },
                  ]}
                >
                  <View style={s.thingsIconSlot}>
                    {item.id === 'today' ? (
                      <TodayCalendarIcon size={22} color={meta.color(p)} day={todayDayNum} />
                    ) : item.id === 'tomorrow' ? (
                      <TodayCalendarIcon size={22} color={meta.color(p)} day={tomorrowDayNum} />
                    ) : item.id === 'upcoming' ? (
                      <UpcomingCalendarIcon size={22} color={meta.color(p)} />
                    ) : (
                      <Ionicons name={meta.icon} size={22} color={meta.color(p)} />
                    )}
                  </View>
                  <Text style={s.smartRowLabel} numberOfLines={1}>
                    {meta.label}
                  </Text>
                  {count > 0 && !meta.mutedCount ? (
                    <Text style={s.count}>{count}</Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        )}

        {/* Areas & Projects (Things 3 layout) */}
        {(areas.length > 0 || standaloneProjects.length > 0) && (
          <View style={s.sectionDivider} />
        )}

        {standaloneProjects.length > 0 && (
          <View style={s.standaloneBlock}>
            {standaloneProjects.map((pr) => {
              const prog = projectProgress(tasks, pr.id);
              return (
                <HomeProjectRow
                  key={pr.id}
                  id={pr.id}
                  name={pr.name}
                  ratio={prog.ratio}
                  styles={s}
                  pressedBg={p.blueSoft}
                />
              );
            })}
          </View>
        )}

        {areas.map((area, areaIdx) => {
          const areaProjects = activeProjects.filter((pr) => pr.areaId === area.id);
          const collapsed = Boolean(collapsedAreas[area.id]);

          return (
            <View key={area.id} style={s.areaBlock}>
              <HomeAreaRow
                area={area}
                showTopDivider={areaIdx > 0 || standaloneProjects.length > 0}
                editing={editing}
                hasProjects={areaProjects.length > 0}
                collapsed={collapsed}
                onToggleCollapse={() => toggleArea(area.id)}
                onOpen={() =>
                  router.push({ pathname: '/area/[id]', params: { id: area.id } })
                }
                onEdit={() => openEditAreaModal(area)}
                styles={s}
                palette={p}
              />

              {!collapsed &&
                areaProjects.map((pr) => {
                  const prog = projectProgress(tasks, pr.id);
                  return (
                    <HomeProjectRow
                      key={pr.id}
                      id={pr.id}
                      areaId={area.id}
                      name={pr.name}
                      ratio={prog.ratio}
                      styles={s}
                      pressedBg={p.blueSoft}
                    />
                  );
                })}
            </View>
          );
        })}
      </ScrollView>

      <QuickFindModal
        visible={searchOpen}
        onClose={() => setSearchOpen(false)}
      />

      <AreaEditorModal
        visible={areaModal.visible}
        mode={areaModal.mode}
        initialName={areaModal.area?.name}
        initialIcon={areaModal.area?.icon}
        initialColor={areaModal.area?.color}
        onClose={() => setAreaModal((prev) => ({ ...prev, visible: false }))}
        onSave={(val) => {
          if (areaModal.mode === 'create') {
            void addArea(val);
          } else if (areaModal.area) {
            void updateArea(areaModal.area.id, val);
          }
        }}
      />
    </Screen>
  );
}

function HomeAreaRow({
  area,
  showTopDivider,
  editing,
  hasProjects,
  collapsed,
  onToggleCollapse,
  onOpen,
  onEdit,
  styles: s,
  palette: p,
}: {
  area: AreaItem;
  showTopDivider: boolean;
  editing: boolean;
  hasProjects: boolean;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpen: () => void;
  onEdit: () => void;
  styles: ReturnType<typeof makeStyles>;
  palette: Palette;
}) {
  const rowRef = useRef<React.ComponentRef<typeof View>>(null);
  const shiftY = useDropHeadingRegistration(area.id, rowRef);

  return (
    <Animated.View
      ref={rowRef}
      collapsable={false}
      style={{ transform: [{ translateY: shiftY }] }}
    >
      {showTopDivider && <View style={s.areaDivider} />}
      <Pressable
        onPress={editing ? onEdit : onOpen}
        onLongPress={onEdit}
        delayLongPress={350}
        style={({ pressed }) => [
          s.thingsRow,
          pressed && { backgroundColor: p.blueSoft },
        ]}
      >
        <View style={s.thingsIconSlot}>
          <AreaIcon icon={area.icon} color={area.color} size={24} />
        </View>
        <Text style={s.areaLabel} numberOfLines={1}>
          {area.name}
        </Text>

        {editing ? (
          <Pressable onPress={onEdit} hitSlop={8} style={s.editAreaPill}>
            <Ionicons name="color-palette-outline" size={14} color={p.blueHeading} />
            <Text style={s.editAreaPillText}>Icon</Text>
          </Pressable>
        ) : hasProjects ? (
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              onToggleCollapse();
            }}
            hitSlop={12}
            accessibilityLabel={
              collapsed ? `Expand ${area.name}` : `Collapse ${area.name}`
            }
            style={s.chevronBtn}
          >
            <Ionicons
              name={collapsed ? 'chevron-forward' : 'chevron-down'}
              size={17}
              color={p.inkTertiary}
            />
          </Pressable>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

function HomeProjectRow({
  id,
  areaId,
  name,
  ratio,
  styles: s,
  pressedBg,
}: {
  id: string;
  areaId?: string;
  name: string;
  ratio: number;
  styles: ReturnType<typeof makeStyles>;
  pressedBg: string;
}) {
  const rowRef = useRef<React.ComponentRef<typeof View>>(null);
  const shiftY = useDropRowRegistration(`project:${id}`, rowRef, areaId);

  return (
    <Animated.View
      ref={rowRef}
      collapsable={false}
      style={{ transform: [{ translateY: shiftY }] }}
    >
      <Pressable
        onPress={() =>
          router.push({ pathname: '/project/[id]', params: { id } })
        }
        style={({ pressed }) => [
          s.thingsRow,
          pressed && { backgroundColor: pressedBg },
        ]}
      >
        <View style={s.thingsIconSlot}>
          <ProjectRing progress={ratio} size={20} />
        </View>
        <Text style={s.projectLabel} numberOfLines={1}>
          {name}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const SMART_ROW_HEIGHT = 50;

function SmartListReorderCard({
  items,
  todayDayNum,
  tomorrowDayNum,
  onToggle,
  onReorder,
  onDragActiveChange,
  palette: p,
  styles: s,
}: {
  items: SmartListConfig[];
  todayDayNum: number;
  tomorrowDayNum: number;
  onToggle: (id: SmartListId) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
  onDragActiveChange: (active: boolean) => void;
  palette: Palette;
  styles: ReturnType<typeof makeStyles>;
}) {
  const [draggingId, setDraggingId] = useState<SmartListId | null>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const shiftMapRef = useRef<Map<SmartListId, Animated.Value>>(new Map());
  const getShiftAnim = (id: SmartListId) => {
    let val = shiftMapRef.current.get(id);
    if (!val) {
      val = new Animated.Value(0);
      shiftMapRef.current.set(id, val);
    }
    return val;
  };

  const activeDragY = useRef(new Animated.Value(0)).current;
  const activeDragScale = useRef(new Animated.Value(1)).current;
  const fromIdxRef = useRef(-1);
  const targetIdxRef = useRef(-1);

  const resetAllShifts = (immediate: boolean) => {
    for (const val of shiftMapRef.current.values()) {
      val.stopAnimation();
      if (immediate) {
        val.setValue(0);
      } else {
        Animated.spring(val, {
          toValue: 0,
          damping: 24,
          stiffness: 300,
          useNativeDriver: true,
        }).start();
      }
    }
  };

  const handleDragStart = (id: SmartListId, index: number) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    fromIdxRef.current = index;
    targetIdxRef.current = index;
    activeDragY.stopAnimation();
    activeDragY.setValue(0);
    activeDragScale.stopAnimation();
    activeDragScale.setValue(1);
    setDraggingId(id);
    onDragActiveChange(true);
    Animated.spring(activeDragScale, {
      toValue: 1.02,
      damping: 20,
      stiffness: 300,
      useNativeDriver: true,
    }).start();
  };

  const handleDragMove = (dy: number) => {
    const list = itemsRef.current;
    const fromIdx = fromIdxRef.current;
    if (fromIdx < 0 || list.length <= 1) return;

    const minDy = -fromIdx * SMART_ROW_HEIGHT;
    const maxDy = (list.length - 1 - fromIdx) * SMART_ROW_HEIGHT;
    const clampedDy = Math.max(minDy, Math.min(maxDy, dy));
    activeDragY.setValue(clampedDy);

    const nextTarget = Math.max(
      0,
      Math.min(list.length - 1, fromIdx + Math.round(clampedDy / SMART_ROW_HEIGHT))
    );

    if (nextTarget !== targetIdxRef.current) {
      targetIdxRef.current = nextTarget;
      void Haptics.selectionAsync();

      for (let k = 0; k < list.length; k += 1) {
        if (k === fromIdx) continue;
        let shift = 0;
        if (nextTarget < fromIdx && k >= nextTarget && k < fromIdx) {
          shift = SMART_ROW_HEIGHT;
        } else if (nextTarget > fromIdx && k > fromIdx && k <= nextTarget) {
          shift = -SMART_ROW_HEIGHT;
        }
        Animated.spring(getShiftAnim(list[k].id), {
          toValue: shift,
          damping: 24,
          stiffness: 320,
          useNativeDriver: true,
        }).start();
      }
    }
  };

  const handleDragEnd = (commit: boolean) => {
    const fromIdx = fromIdxRef.current;
    const toIdx = targetIdxRef.current;
    fromIdxRef.current = -1;
    targetIdxRef.current = -1;

    activeDragY.stopAnimation();
    activeDragScale.stopAnimation();
    activeDragY.setValue(0);
    activeDragScale.setValue(1);

    const moved = commit && fromIdx >= 0 && toIdx >= 0 && fromIdx !== toIdx;
    resetAllShifts(moved);
    setDraggingId(null);
    onDragActiveChange(false);

    if (moved) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      onReorder(fromIdx, toIdx);
    }
  };

  return (
    <View style={s.groupedCard}>
      {items.map((item, idx) => {
        const isDragging = draggingId === item.id;
        return (
          <SmartListDraggableRow
            key={item.id}
            item={item}
            index={idx}
            isDragging={isDragging}
            anyDragging={draggingId !== null}
            shiftY={getShiftAnim(item.id)}
            dragY={activeDragY}
            dragScale={activeDragScale}
            todayDayNum={todayDayNum}
            tomorrowDayNum={tomorrowDayNum}
            onToggle={() => onToggle(item.id)}
            onDragStart={() => handleDragStart(item.id, idx)}
            onDragMove={handleDragMove}
            onDragEnd={handleDragEnd}
            palette={p}
            styles={s}
          />
        );
      })}
    </View>
  );
}

function SmartListDraggableRow({
  item,
  index,
  isDragging,
  anyDragging,
  shiftY,
  dragY,
  dragScale,
  todayDayNum,
  tomorrowDayNum,
  onToggle,
  onDragStart,
  onDragMove,
  onDragEnd,
  palette: p,
  styles: s,
}: {
  item: SmartListConfig;
  index: number;
  isDragging: boolean;
  anyDragging: boolean;
  shiftY: Animated.Value;
  dragY: Animated.Value;
  dragScale: Animated.Value;
  todayDayNum: number;
  tomorrowDayNum: number;
  onToggle: () => void;
  onDragStart: () => void;
  onDragMove: (dy: number) => void;
  onDragEnd: (commit: boolean) => void;
  palette: Palette;
  styles: ReturnType<typeof makeStyles>;
}) {
  const meta = SMART_LIST_META[item.id];
  const handlersRef = useRef({ onDragStart, onDragMove, onDragEnd });
  handlersRef.current = { onDragStart, onDragMove, onDragEnd };

  const panResponder = React.useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => handlersRef.current.onDragStart(),
        onPanResponderMove: (_evt, g) => handlersRef.current.onDragMove(g.dy),
        onPanResponderRelease: () => handlersRef.current.onDragEnd(true),
        onPanResponderTerminate: () => handlersRef.current.onDragEnd(false),
      }),
    []
  );

  return (
    <Animated.View
      style={[
        s.editRow,
        index > 0 && !isDragging && !anyDragging && s.editRowBorder,
        isDragging && {
          zIndex: 20,
          backgroundColor: p.card,
          borderRadius: 12,
          boxShadow: depth(p).card,
        },
        {
          transform: isDragging
            ? [{ translateY: dragY }, { scale: dragScale }]
            : [{ translateY: shiftY }],
        },
      ]}
    >
      <Pressable
        onPress={onToggle}
        hitSlop={8}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: item.enabled }}
        style={s.editToggle}
      >
        <Ionicons
          name={item.enabled ? 'checkmark-circle' : 'ellipse-outline'}
          size={24}
          color={item.enabled ? p.blue : p.checkbox}
        />
      </Pressable>

      <Pressable
        onPress={onToggle}
        style={[s.editLabelWrap, !item.enabled && s.editDisabled]}
      >
        {item.id === 'today' ? (
          <TodayCalendarIcon size={20} color={meta.color(p)} day={todayDayNum} />
        ) : item.id === 'tomorrow' ? (
          <TodayCalendarIcon size={20} color={meta.color(p)} day={tomorrowDayNum} />
        ) : item.id === 'upcoming' ? (
          <UpcomingCalendarIcon size={20} color={meta.color(p)} />
        ) : (
          <Ionicons name={meta.icon} size={20} color={meta.color(p)} />
        )}
        <Text style={s.editRowLabel}>{meta.label}</Text>
      </Pressable>

      <View
        {...panResponder.panHandlers}
        accessibilityLabel={`Reorder ${meta.label}`}
        style={s.dragHandle}
      >
        <Ionicons name="reorder-three" size={22} color={p.inkTertiary} />
      </View>
    </Animated.View>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    scroll: { paddingBottom: 140 },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingLeft: 20,
      paddingRight: 16,
      paddingTop: 6,
    },
    topActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    date: {
      fontSize: 15,
      fontWeight: '600',
      color: p.inkTertiary,
    },
    doneBtn: {
      height: 36,
      paddingHorizontal: 16,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: p.blue,
      backgroundImage: blueGradient(p),
      boxShadow: depth(p).pill,
    },
    doneBtnText: {
      fontSize: 15,
      fontWeight: '700',
      color: '#FFFFFF',
    },

    // Smart Lists (Things 3 vertical rows)
    smartListGroup: {
      marginTop: 14,
    },
    smartRowLabel: {
      flex: 1,
      fontSize: 17,
      fontWeight: '600',
      color: p.ink,
    },

    // Edit mode for smart lists
    editSection: {
      marginTop: 14,
    },
    editHint: {
      fontSize: 13,
      color: p.inkTertiary,
      marginHorizontal: 20,
      marginBottom: 10,
    },
    editRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingLeft: 14,
      paddingRight: 4,
      height: SMART_ROW_HEIGHT,
      gap: 10,
    },
    editRowBorder: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: p.hairline,
    },
    editToggle: {
      padding: 2,
    },
    editLabelWrap: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    editDisabled: {
      opacity: 0.45,
    },
    editRowLabel: {
      fontSize: 16,
      fontWeight: '600',
      color: p.ink,
    },
    dragHandle: {
      width: 44,
      height: SMART_ROW_HEIGHT,
      alignItems: 'center',
      justifyContent: 'center',
    },

    // Areas & Projects section (Things 3 layout)
    sectionDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: p.hairline,
      marginHorizontal: 20,
      marginTop: 18,
      marginBottom: 8,
    },
    standaloneBlock: {
      marginTop: 4,
    },
    areaBlock: {
      marginTop: 4,
    },
    areaDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: p.hairline,
      marginHorizontal: 20,
      marginVertical: 10,
    },
    thingsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      marginHorizontal: 8,
      paddingHorizontal: 12,
      height: 44,
      borderRadius: 10,
    },
    thingsIconSlot: {
      width: 26,
      alignItems: 'center',
      justifyContent: 'center',
    },
    areaLabel: {
      flex: 1,
      fontSize: 17,
      fontWeight: '700',
      color: p.ink,
    },
    projectLabel: {
      flex: 1,
      fontSize: 16,
      fontWeight: '400',
      color: p.ink,
    },
    chevronBtn: {
      padding: 2,
    },
    editAreaPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 12,
      backgroundColor: p.blueSoft,
    },
    editAreaPillText: {
      fontSize: 13,
      fontWeight: '600',
      color: p.blueHeading,
    },
    count: {
      minWidth: 18,
      textAlign: 'right',
      fontSize: 15,
      color: p.inkTertiary,
      fontVariant: ['tabular-nums'],
    },

    // Grouped card (used in Smart Lists edit mode)
    groupedCard: {
      marginHorizontal: 16,
      backgroundColor: p.card,
      borderRadius: 16,
      ...(p.scheme === 'light'
        ? { borderWidth: StyleSheet.hairlineWidth, borderColor: p.hairline }
        : {}),
    },
  });
}
