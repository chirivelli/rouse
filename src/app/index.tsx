import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, type Href } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActionSheetIOS,
  Alert,
  LayoutAnimation,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AlarmTray } from '../components/AlarmTray';
import { AreaEditorModal } from '../components/AreaEditorModal';
import { AreaIcon } from '../components/AreaIcon';
import { CircleButton, type IconName, Screen } from '../components/Chrome';
import { ProjectRing } from '../components/ProjectRing';
import { TodayCalendarIcon } from '../components/TodayCalendarIcon';
import { useTasks } from '../store/taskStore';
import { blueGradient, depth, type Palette, usePalette } from '../theme/theme';
import type { AreaItem, SmartListId } from '../types/task';
import {
  areaOpenCount,
  projectProgress,
  selectAllOpen,
  selectAnytime,
  selectArmed,
  selectDeleted,
  selectInbox,
  selectLogbook,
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
    color: (p) => p.star,
  },
  upcoming: {
    id: 'upcoming',
    label: 'Upcoming',
    icon: 'calendar',
    href: '/upcoming',
    color: (p) => p.upcoming,
  },
  completed: {
    id: 'completed',
    label: 'Completed',
    icon: 'checkmark-circle',
    href: '/logbook',
    color: (p) => p.logbook,
    mutedCount: true,
  },
  tomorrow: {
    id: 'tomorrow',
    label: 'Tomorrow',
    icon: 'sunny',
    href: '/tomorrow',
    color: (p) => p.amber,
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
  anytime: {
    id: 'anytime',
    label: 'Anytime',
    icon: 'albums',
    href: '/anytime',
    color: (p) => p.anytime,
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
  const [areaModal, setAreaModal] = useState<{
    visible: boolean;
    mode: 'create' | 'edit';
    area?: AreaItem;
  }>({ visible: false, mode: 'create' });

  const now = useNow(15_000);
  const todayDayNum = new Date(now).getDate();

  const counts = useMemo(() => {
    const today = selectToday(tasks, now);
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
      completed: selectLogbook(tasks).length,
      tomorrow: selectTomorrow(tasks, now).length,
      all: selectAllOpen(tasks).length,
      alarms: selectArmed(tasks).length,
      anytime: selectAnytime(tasks).length,
      deleted: selectDeleted(tasks).length,
      next: selectNextAlarm(tasks, now),
    };
  }, [tasks, now]);

  const activeProjects = useMemo(
    () => projects.filter((pr) => !pr.completed),
    [projects]
  );

  const standaloneProjects = useMemo(
    () => activeProjects.filter((pr) => !pr.areaId),
    [activeProjects]
  );

  const enabledSmartListRows = useMemo(() => {
    const enabled = settings.smartLists.filter((item) => item.enabled);
    const rows: typeof enabled[] = [];
    for (let i = 0; i < enabled.length; i += 2) {
      rows.push(enabled.slice(i, i + 2));
    }
    return rows;
  }, [settings.smartLists]);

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

  const moveSmartList = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= settings.smartLists.length) return;
    void Haptics.selectionAsync();
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    const next = [...settings.smartLists];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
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

  const showNewListMenu = () => {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: 'New List',
          options: ['Cancel', 'New Area', 'New Project'],
          cancelButtonIndex: 0,
        },
        (idx) => {
          if (idx === 1) openNewAreaModal();
          else if (idx === 2) promptNewProject();
        }
      );
    } else {
      openNewAreaModal();
    }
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
    >
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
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
              <>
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
              </>
            )}
          </View>
        </View>

        <AlarmTray
          next={counts.next}
          lines={counts.next ? [counts.next] : []}
          showDates
          onOpen={(id) => router.push({ pathname: '/task/[id]', params: { id } })}
        />

        {/* Smart Lists: 2-column pill grid (normal) or reorder/toggle card (edit mode) */}
        {editing ? (
          <View style={s.editSection}>
            <Text style={s.editHint}>
              Toggle smart lists and reorder how pills appear on Home.
            </Text>
            <View style={s.groupedCard}>
              {settings.smartLists.map((item, idx) => {
                const meta = SMART_LIST_META[item.id];
                const isFirst = idx === 0;
                const isLast = idx === settings.smartLists.length - 1;
                return (
                  <React.Fragment key={item.id}>
                    {idx > 0 && <View style={s.cardDivider} />}
                    <View style={s.editRow}>
                      <Pressable
                        onPress={() => toggleSmartList(item.id)}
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
                        onPress={() => toggleSmartList(item.id)}
                        style={[s.editLabelWrap, !item.enabled && s.editDisabled]}
                      >
                        {item.id === 'today' ? (
                          <TodayCalendarIcon size={20} color={meta.color(p)} day={todayDayNum} />
                        ) : (
                          <Ionicons name={meta.icon} size={20} color={meta.color(p)} />
                        )}
                        <Text style={s.editRowLabel}>{meta.label}</Text>
                      </Pressable>

                      <View style={s.reorderBtns}>
                        <Pressable
                          onPress={() => moveSmartList(idx, -1)}
                          disabled={isFirst}
                          hitSlop={6}
                          accessibilityLabel={`Move ${meta.label} up`}
                          style={[s.reorderBtn, isFirst && s.reorderBtnDisabled]}
                        >
                          <Ionicons name="chevron-up" size={16} color={p.inkSecondary} />
                        </Pressable>
                        <Pressable
                          onPress={() => moveSmartList(idx, 1)}
                          disabled={isLast}
                          hitSlop={6}
                          accessibilityLabel={`Move ${meta.label} down`}
                          style={[s.reorderBtn, isLast && s.reorderBtnDisabled]}
                        >
                          <Ionicons name="chevron-down" size={16} color={p.inkSecondary} />
                        </Pressable>
                      </View>
                    </View>
                  </React.Fragment>
                );
              })}
            </View>
          </View>
        ) : (
          <View style={s.pillGrid}>
            {enabledSmartListRows.map((row, rowIdx) => (
              <View key={rowIdx} style={s.pillRow}>
                {row.map((item) => {
                  const meta = SMART_LIST_META[item.id];
                  const count = counts[item.id];

                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => router.push(meta.href)}
                      onLongPress={toggleEditMode}
                      delayLongPress={350}
                      style={({ pressed }) => [
                        s.pillCard,
                        pressed && s.pillCardPressed,
                      ]}
                    >
                      <View style={s.pillTopRow}>
                        {item.id === 'today' ? (
                          <TodayCalendarIcon size={24} color={meta.color(p)} day={todayDayNum} />
                        ) : (
                          <Ionicons name={meta.icon} size={24} color={meta.color(p)} />
                        )}
                        <View style={s.pillCountWrap}>
                          {meta.mutedCount ? (
                            count > 0 ? (
                              <Text style={s.pillCountMuted}>{count}</Text>
                            ) : null
                          ) : (
                            <Text style={s.pillCount}>{count}</Text>
                          )}
                        </View>
                      </View>
                      <Text style={s.pillLabel} numberOfLines={1}>
                        {meta.label}
                      </Text>
                    </Pressable>
                  );
                })}
                {row.length === 1 && <View style={s.pillSpacer} />}
              </View>
            ))}
          </View>
        )}

        {/* My Lists section (Areas & Projects in Reminders hierarchy) */}
        <View style={s.listsHeader}>
          <Text style={s.listsTitle}>My Lists</Text>
          <Pressable
            onPress={showNewListMenu}
            hitSlop={8}
            style={({ pressed }) => [s.addListBtn, pressed && { opacity: 0.6 }]}
          >
            <Ionicons name="add" size={17} color={p.blueHeading} />
            <Text style={s.addListText}>New List</Text>
          </Pressable>
        </View>

        {areas.length > 0 || standaloneProjects.length > 0 ? (
          <View style={s.groupedCard}>
            {areas.map((area, areaIdx) => {
              const areaProjects = activeProjects.filter((pr) => pr.areaId === area.id);
              const collapsed = Boolean(collapsedAreas[area.id]);
              const openCount = areaOpenCount(tasks, area.id);

              return (
                <React.Fragment key={area.id}>
                  {areaIdx > 0 && <View style={s.cardDividerInset} />}
                  <Pressable
                    onPress={() =>
                      editing
                        ? openEditAreaModal(area)
                        : router.push({ pathname: '/area/[id]', params: { id: area.id } })
                    }
                    onLongPress={() => openEditAreaModal(area)}
                    delayLongPress={350}
                    style={({ pressed }) => [
                      s.listRow,
                      pressed && { backgroundColor: p.blueSoft },
                    ]}
                  >
                    <AreaIcon icon={area.icon} color={area.color} size={30} />
                    <Text style={s.areaLabel} numberOfLines={1}>
                      {area.name}
                    </Text>

                    {editing ? (
                      <Pressable
                        onPress={() => openEditAreaModal(area)}
                        hitSlop={8}
                        style={s.editAreaPill}
                      >
                        <Ionicons name="color-palette-outline" size={14} color={p.blueHeading} />
                        <Text style={s.editAreaPillText}>Icon</Text>
                      </Pressable>
                    ) : (
                      <View style={s.rowTrailing}>
                        {openCount > 0 ? (
                          <Text style={s.count}>{openCount}</Text>
                        ) : null}
                        {areaProjects.length > 0 ? (
                          <Pressable
                            onPress={(e) => {
                              e.stopPropagation();
                              toggleArea(area.id);
                            }}
                            hitSlop={12}
                            accessibilityLabel={
                              collapsed ? `Expand ${area.name}` : `Collapse ${area.name}`
                            }
                            style={s.chevronBtn}
                          >
                            <Ionicons
                              name={collapsed ? 'chevron-forward' : 'chevron-down'}
                              size={16}
                              color={p.inkTertiary}
                            />
                          </Pressable>
                        ) : (
                          <Ionicons
                            name="chevron-forward"
                            size={16}
                            color={p.inkTertiary}
                          />
                        )}
                      </View>
                    )}
                  </Pressable>

                  {!collapsed &&
                    areaProjects.map((pr) => {
                      const prog = projectProgress(tasks, pr.id);
                      return (
                        <React.Fragment key={pr.id}>
                          <View style={s.cardDividerProject} />
                          <Pressable
                            onPress={() =>
                              router.push({
                                pathname: '/project/[id]',
                                params: { id: pr.id },
                              })
                            }
                            style={({ pressed }) => [
                              s.projectRow,
                              pressed && { backgroundColor: p.blueSoft },
                            ]}
                          >
                            <ProjectRing progress={prog.ratio} size={19} />
                            <Text style={s.projectLabel} numberOfLines={1}>
                              {pr.name}
                            </Text>
                            <View style={s.rowTrailing}>
                              {prog.open > 0 ? (
                                <Text style={s.count}>{prog.open}</Text>
                              ) : null}
                              <Ionicons
                                name="chevron-forward"
                                size={15}
                                color={p.inkTertiary}
                              />
                            </View>
                          </Pressable>
                        </React.Fragment>
                      );
                    })}
                </React.Fragment>
              );
            })}

            {standaloneProjects.map((pr, idx) => {
              const prog = projectProgress(tasks, pr.id);
              const showDivider = areas.length > 0 || idx > 0;
              return (
                <React.Fragment key={pr.id}>
                  {showDivider && <View style={s.cardDividerInset} />}
                  <Pressable
                    onPress={() =>
                      router.push({ pathname: '/project/[id]', params: { id: pr.id } })
                    }
                    style={({ pressed }) => [
                      s.listRow,
                      pressed && { backgroundColor: p.blueSoft },
                    ]}
                  >
                    <View style={s.ringBadgeSlot}>
                      <ProjectRing progress={prog.ratio} size={22} />
                    </View>
                    <Text style={s.projectStandaloneLabel} numberOfLines={1}>
                      {pr.name}
                    </Text>
                    <View style={s.rowTrailing}>
                      {prog.open > 0 ? <Text style={s.count}>{prog.open}</Text> : null}
                      <Ionicons
                        name="chevron-forward"
                        size={16}
                        color={p.inkTertiary}
                      />
                    </View>
                  </Pressable>
                </React.Fragment>
              );
            })}
          </View>
        ) : (
          <Pressable
            onPress={showNewListMenu}
            style={({ pressed }) => [s.emptyListsCard, pressed && { opacity: 0.7 }]}
          >
            <Ionicons name="add-circle-outline" size={20} color={p.inkTertiary} />
            <Text style={s.emptyListsText}>Create your first Area or Project</Text>
          </Pressable>
        )}
      </ScrollView>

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

    // Smart List 2-column pill grid
    pillGrid: {
      gap: 10,
      marginHorizontal: 16,
      marginTop: 18,
    },
    pillRow: {
      flexDirection: 'row',
      gap: 10,
    },
    pillSpacer: {
      flex: 1,
    },
    pillCard: {
      flex: 1,
      backgroundColor: p.card,
      borderRadius: 16,
      paddingHorizontal: 14,
      paddingVertical: 12,
      ...(p.scheme === 'light'
        ? { borderWidth: StyleSheet.hairlineWidth, borderColor: p.hairline }
        : {}),
    },
    pillCardPressed: {
      opacity: 0.78,
      transform: [{ scale: 0.98 }],
    },
    pillTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 10,
    },
    pillCountWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    pillCount: {
      fontSize: 24,
      fontWeight: '700',
      color: p.ink,
      fontVariant: ['tabular-nums'],
    },
    pillCountMuted: {
      fontSize: 22,
      fontWeight: '600',
      color: p.inkTertiary,
      fontVariant: ['tabular-nums'],
    },
    pillLabel: {
      fontSize: 15,
      fontWeight: '600',
      color: p.inkSecondary,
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
      paddingHorizontal: 14,
      height: 50,
      gap: 10,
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
    reorderBtns: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    reorderBtn: {
      width: 30,
      height: 30,
      borderRadius: 8,
      backgroundColor: p.sunken,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.sunkenEdge,
      alignItems: 'center',
      justifyContent: 'center',
    },
    reorderBtnDisabled: {
      opacity: 0.28,
    },

    // My Lists section
    listsHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 26,
      marginBottom: 10,
      marginHorizontal: 20,
    },
    listsTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: p.ink,
      letterSpacing: 0.1,
    },
    addListBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingVertical: 4,
      paddingHorizontal: 6,
    },
    addListText: {
      fontSize: 15,
      fontWeight: '600',
      color: p.blueHeading,
    },

    // Grouped card (flat surface)
    groupedCard: {
      marginHorizontal: 16,
      backgroundColor: p.card,
      borderRadius: 16,
      overflow: 'hidden',
      ...(p.scheme === 'light'
        ? { borderWidth: StyleSheet.hairlineWidth, borderColor: p.hairline }
        : {}),
    },
    cardDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: p.hairline,
      marginLeft: 14,
    },
    cardDividerInset: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: p.hairline,
      marginLeft: 56,
    },
    cardDividerProject: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: p.hairline,
      marginLeft: 76,
    },
    listRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 14,
      minHeight: 52,
      paddingVertical: 10,
    },
    projectRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingLeft: 44,
      paddingRight: 14,
      minHeight: 44,
      paddingVertical: 8,
    },
    ringBadgeSlot: {
      width: 30,
      alignItems: 'center',
      justifyContent: 'center',
    },
    areaLabel: {
      flex: 1,
      fontSize: 16,
      fontWeight: '600',
      color: p.ink,
    },
    projectStandaloneLabel: {
      flex: 1,
      fontSize: 16,
      fontWeight: '500',
      color: p.ink,
    },
    projectLabel: {
      flex: 1,
      fontSize: 15,
      fontWeight: '400',
      color: p.inkSecondary,
    },
    rowTrailing: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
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
    emptyListsCard: {
      marginHorizontal: 16,
      backgroundColor: p.card,
      borderRadius: 16,
      paddingVertical: 18,
      paddingHorizontal: 16,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.hairline,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    emptyListsText: {
      fontSize: 15,
      fontWeight: '500',
      color: p.inkTertiary,
    },
  });
}
