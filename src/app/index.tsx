import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActionSheetIOS,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AlarmTray } from '../components/AlarmTray';
import { CircleButton, type IconName, Screen } from '../components/Chrome';
import { ProjectRing } from '../components/ProjectRing';
import { useTasks } from '../store/taskStore';
import { type Palette, usePalette } from '../theme/theme';
import {
  projectProgress,
  selectInbox,
  selectLogbook,
  selectNextAlarm,
  selectToday,
  selectUpcoming,
} from '../utils/groups';
import { useNow } from '../utils/useNow';

export default function HomeScreen() {
  const p = usePalette();
  const s = useMemo(() => makeStyles(p), [p]);
  const { tasks, areas, projects, addArea, addProject, startDraftTask } = useTasks();
  const [collapsedAreas, setCollapsedAreas] = useState<Record<string, boolean>>({});

  const now = useNow(15_000);

  const data = useMemo(() => {
    const today = selectToday(tasks, now);
    return {
      inbox: selectInbox(tasks).length,
      overdue: today.overdue.length,
      today:
        today.overdue.length +
        today.morning.length +
        today.afternoon.length +
        today.evening.length +
        today.night.length,
      upcoming: selectUpcoming(tasks, now).reduce((n, g) => n + g.items.length, 0),
      logbook: selectLogbook(tasks).length,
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

  const toggleArea = (id: string) => {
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

  const promptNewArea = () => {
    Alert.prompt(
      'New Area',
      'Group related projects and tasks (e.g. Personal, Work, Health).',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Create',
          onPress: async (name?: string) => {
            if (!name?.trim()) return;
            await addArea(name.trim());
          },
        },
      ],
      'plain-text',
      '',
      'default'
    );
  };

  const showNewListMenu = () => {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: 'New List',
        options: ['Cancel', 'New Project', 'New Area'],
        cancelButtonIndex: 0,
      },
      (idx) => {
        if (idx === 1) promptNewProject();
        else if (idx === 2) promptNewArea();
      }
    );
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
          <CircleButton
            icon="settings-outline"
            label="Settings"
            onPress={() => router.push('/settings')}
          />
        </View>

        <AlarmTray
          next={data.next}
          lines={data.next ? [data.next] : []}
          showDates
          onOpen={(id) => router.push({ pathname: '/task/[id]', params: { id } })}
        />

        <View style={s.group}>
          <NavRow icon="file-tray" color={p.blue} label="Inbox" href="/inbox" count={data.inbox} />
          <NavRow
            icon="star"
            color={p.star}
            label="Today"
            href="/today"
            count={data.today}
            badge={data.overdue}
          />
          <NavRow icon="calendar" color={p.upcoming} label="Upcoming" href="/upcoming" count={data.upcoming} />
          <NavRow icon="checkmark-circle" color={p.logbook} label="Completed" href="/logbook" count={data.logbook} muted />
        </View>

        {(standaloneProjects.length > 0 || areas.length > 0) && (
          <View style={s.divider} />
        )}

        {/* Standalone Projects (not inside an Area) */}
        {standaloneProjects.length > 0 && (
          <View style={s.sectionGroup}>
            {standaloneProjects.map((pr) => {
              const prog = projectProgress(tasks, pr.id);
              return (
                <Pressable
                  key={pr.id}
                  onPress={() =>
                    router.push({ pathname: '/project/[id]', params: { id: pr.id } })
                  }
                  style={({ pressed }) => [s.row, pressed && { backgroundColor: p.blueSoft }]}
                >
                  <ProjectRing progress={prog.ratio} size={20} />
                  <Text style={s.projectLabel} numberOfLines={1}>
                    {pr.name}
                  </Text>
                  {prog.open > 0 ? <Text style={s.count}>{prog.open}</Text> : null}
                </Pressable>
              );
            })}
          </View>
        )}

        {/* Areas with their nested Projects */}
        {areas.map((area) => {
          const areaProjects = activeProjects.filter((pr) => pr.areaId === area.id);
          const collapsed = Boolean(collapsedAreas[area.id]);
          return (
            <View key={area.id} style={s.areaBlock}>
              <Pressable
                onPress={() =>
                  router.push({ pathname: '/area/[id]', params: { id: area.id } })
                }
                style={({ pressed }) => [s.row, pressed && { backgroundColor: p.blueSoft }]}
              >
                <Ionicons name="cube-outline" size={21} color={p.inkTertiary} />
                <Text style={s.areaLabel} numberOfLines={1}>
                  {area.name}
                </Text>
                {areaProjects.length > 0 && (
                  <Pressable
                    onPress={(e) => {
                      e.stopPropagation();
                      toggleArea(area.id);
                    }}
                    hitSlop={12}
                    accessibilityLabel={collapsed ? `Expand ${area.name}` : `Collapse ${area.name}`}
                  >
                    <Ionicons
                      name={collapsed ? 'chevron-forward' : 'chevron-down'}
                      size={17}
                      color={p.inkTertiary}
                    />
                  </Pressable>
                )}
              </Pressable>

              {!collapsed &&
                areaProjects.map((pr) => {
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
                      <ProjectRing progress={prog.ratio} size={19} />
                      <Text style={s.projectLabel} numberOfLines={1}>
                        {pr.name}
                      </Text>
                      {prog.open > 0 ? <Text style={s.count}>{prog.open}</Text> : null}
                    </Pressable>
                  );
                })}
            </View>
          );
        })}

        <Pressable
          onPress={showNewListMenu}
          style={({ pressed }) => [s.newListBtn, pressed && { opacity: 0.6 }]}
        >
          <Ionicons name="add" size={18} color={p.inkTertiary} />
          <Text style={s.newListText}>New List</Text>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}

function NavRow({
  icon,
  color,
  label,
  href,
  count,
  badge = 0,
  muted = false,
}: {
  icon: IconName;
  color: string;
  label: string;
  href: Href;
  count: number;
  badge?: number;
  muted?: boolean;
}) {
  const p = usePalette();
  const s = makeStyles(p);
  return (
    <Pressable
      onPress={() => router.push(href)}
      style={({ pressed }) => [s.row, pressed && { backgroundColor: p.blueSoft }]}
    >
      <Ionicons name={icon} size={22} color={color} />
      <Text style={s.rowLabel}>{label}</Text>
      {badge > 0 && (
        <View style={s.badge}>
          <Text style={s.badgeText}>{badge}</Text>
        </View>
      )}
      {count > 0 && !muted ? <Text style={s.count}>{count}</Text> : null}
    </Pressable>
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
    date: { fontSize: 15, fontWeight: '600', color: p.inkTertiary },
    group: { marginTop: 18 },
    sectionGroup: { marginTop: 12 },
    areaBlock: { marginTop: 14 },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: p.hairline,
      marginHorizontal: 20,
      marginTop: 16,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      marginHorizontal: 8,
      paddingHorizontal: 12,
      height: 44,
      borderRadius: 10,
    },
    projectRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      marginHorizontal: 8,
      paddingLeft: 16,
      paddingRight: 12,
      height: 42,
      borderRadius: 10,
    },
    rowLabel: { flex: 1, fontSize: 17, fontWeight: '600', color: p.ink },
    areaLabel: { flex: 1, fontSize: 17, fontWeight: '700', color: p.ink },
    projectLabel: { flex: 1, fontSize: 16, fontWeight: '400', color: p.ink },
    badge: {
      minWidth: 22,
      height: 22,
      paddingHorizontal: 6,
      borderRadius: 11,
      backgroundColor: p.badge,
      alignItems: 'center',
      justifyContent: 'center',
      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.25)',
    },
    badgeText: {
      fontSize: 13,
      fontWeight: '700',
      color: '#FFFFFF',
      fontVariant: ['tabular-nums'],
    },
    count: {
      minWidth: 18,
      textAlign: 'right',
      fontSize: 16,
      color: p.inkTertiary,
      fontVariant: ['tabular-nums'],
    },
    newListBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 22,
      marginHorizontal: 20,
      paddingVertical: 8,
      alignSelf: 'flex-start',
    },
    newListText: {
      fontSize: 15,
      fontWeight: '600',
      color: p.inkTertiary,
    },
  });
}
