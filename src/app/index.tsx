import { GlassView } from 'expo-glass-effect';
import * as Haptics from 'expo-haptics';
import { Link, router, Stack, type Href } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  LayoutAnimation,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { AlarmTray } from '../components/AlarmTray';
import { AppIcon, type IconName, resolveIconName } from '../components/AppIcon';
import {
  Screen,
  supportsLiquidGlass,
  useDropRowRegistration,
} from '../components/Chrome';
import { ListEditorModal } from '../components/ListEditorModal';
import { DEFAULT_LIST_ICON, ListIcon } from '../components/ListIcon';
import {
  isExpoUIAvailable,
  type NativeEditTopItem,
  NativeHomeList,
  type NativeTopGridCard,
} from '../components/NativeHomeList';
import { QuickFindModal } from '../components/QuickFindModal';
import {
  useLists,
  useTaskActions,
  useTaskData,
  useTaskSettings,
} from '../store/taskStore';
import { depth, type Palette, usePalette } from '../theme/theme';
import type { ListItem, SmartListConfig, SmartListId } from '../types/task';
import { computeHomeCounts } from '../utils/groups';
import { useNow } from '../utils/useNow';

interface SmartListMeta {
  id: SmartListId;
  label: string;
  icon: IconName;
  href: Href;
  /** Solid badge color (used in edit mode) */
  color: (p: Palette) => string;
  /** Soft 2-stop [topLeft, bottomRight] luminous gradient matching Apple Reminders tiles */
  gradientColors: (p: Palette) => [string, string];
}

const SMART_LIST_META: Record<SmartListId, SmartListMeta> = {
  inbox: {
    id: 'inbox',
    label: 'Inbox',
    icon: 'tray.fill',
    href: '/inbox',
    color: (p) => p.blue,
    gradientColors: (p) =>
      p.scheme === 'dark' ? ['#5B9BF0', '#296AD4'] : ['#74B2F5', '#3B82EB'],
  },
  today: {
    id: 'today',
    label: 'Today',
    icon: 'calendar',
    href: '/today',
    color: (p) => p.badge,
    gradientColors: (p) =>
      p.scheme === 'dark' ? ['#EC6E94', '#C63565'] : ['#F687A8', '#E04D7C'],
  },
  upcoming: {
    id: 'upcoming',
    label: 'Upcoming',
    icon: 'calendar',
    href: '/upcoming',
    color: (p) => p.star,
    gradientColors: (p) =>
      p.scheme === 'dark' ? ['#EBC04A', '#C9870F'] : ['#F8D064', '#E09F1F'],
  },
  completed: {
    id: 'completed',
    label: 'Completed',
    icon: 'checkmark',
    href: '/completed',
    color: (p) => p.completed,
    gradientColors: (p) =>
      p.scheme === 'dark' ? ['#68C476', '#369445'] : ['#7DD48A', '#45A855'],
  },
  tomorrow: {
    id: 'tomorrow',
    label: 'Tomorrow',
    icon: 'calendar',
    href: '/tomorrow',
    color: () => '#AF52DE',
    gradientColors: (p) =>
      p.scheme === 'dark' ? ['#B972E5', '#8337BE'] : ['#CA88F0', '#9A4CD6'],
  },
  all: {
    id: 'all',
    label: 'All',
    icon: 'rectangle.stack.fill',
    href: '/all',
    color: (p) => (p.scheme === 'dark' ? '#484E5A' : '#2C3038'),
    gradientColors: (p) =>
      p.scheme === 'dark' ? ['#5A5D64', '#2F3136'] : ['#686A6E', '#333539'],
  },
  alarms: {
    id: 'alarms',
    label: 'Alarms',
    icon: 'alarm.fill',
    href: '/alarms',
    color: (p) => p.amber,
    gradientColors: (p) =>
      p.scheme === 'dark' ? ['#F29443', '#CC5D0B'] : ['#FCA75C', '#E6731A'],
  },
  deleted: {
    id: 'deleted',
    label: 'Deleted',
    icon: 'trash.fill',
    href: '/deleted',
    color: (p) => p.danger,
    gradientColors: (p) =>
      p.scheme === 'dark' ? ['#E67276', '#C4434A'] : ['#F18B8E', '#DF5F65'],
  },
};

/** Build a soft Apple Reminders 2-stop [topLeft, bottomRight] gradient from any hex accent color */
function hexToRemindersGradient(hex: string | undefined, isDark: boolean): [string, string] {
  const clean = (hex || '#2F7CF6').replace('#', '');
  const num = parseInt(clean.length === 6 ? clean : '2F7CF6', 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;

  const mix = (c: number, target: number, t: number) =>
    Math.round(c + (target - c) * t);
  const toHex = (rr: number, gg: number, bb: number) =>
    `#${[rr, gg, bb].map((v) => v.toString(16).padStart(2, '0')).join('')}`;

  const topHex = toHex(
    mix(r, 255, isDark ? 0.2 : 0.3),
    mix(g, 255, isDark ? 0.2 : 0.3),
    mix(b, 255, isDark ? 0.2 : 0.3)
  );
  const bottomHex = toHex(
    mix(r, 0, isDark ? 0.16 : 0.06),
    mix(g, 0, isDark ? 0.16 : 0.06),
    mix(b, 0, isDark ? 0.16 : 0.06)
  );

  return [topHex, bottomHex];
}

type TopGridEntry =
  | { key: string; kind: 'smart'; config: SmartListConfig }
  | { key: string; kind: 'list'; list: ListItem };

export default function HomeScreen() {
  const p = usePalette();
  const s = useMemo(() => makeStyles(p), [p]);
  const { width: screenW } = useWindowDimensions();
  const { tasks } = useTaskData();
  const { lists } = useLists();
  const { settings } = useTaskSettings();
  const {
    addList,
    updateList,
    deleteList,
    reorderLists,
    startDraftTask,
    updateSettings,
  } = useTaskActions();

  const [editing, setEditing] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [listModal, setListModal] = useState<{
    visible: boolean;
    mode: 'create' | 'edit';
    list?: ListItem;
  }>({ visible: false, mode: 'create' });

  const now = useNow(15_000);
  const todayDayNum = new Date(now).getDate();
  const tomorrowDayNum = new Date(now + 24 * 60 * 60 * 1000).getDate();
  const useGlass = supportsLiquidGlass();
  const useNativeList = isExpoUIAvailable();

  const [gridContainerW, setGridContainerW] = useState(0);
  const effectiveGridW = gridContainerW > 0 ? gridContainerW : screenW - (useNativeList ? 40 : 32);
  const cardWidth = Math.floor((effectiveGridW - 8) / 2);

  const counts = useMemo(
    () => computeHomeCounts(tasks, now, settings.defaultAllDayMinutes),
    [tasks, now, settings.defaultAllDayMinutes]
  );

  const visibleSmartLists = useMemo(
    () => settings.smartLists.filter((item) => Boolean(SMART_LIST_META[item.id])),
    [settings.smartLists]
  );

  const unpinnedLists = useMemo(
    () => lists.filter((l) => !l.pinned),
    [lists]
  );

  /** Unified ordered entries for the top grid / top edit card (Smart Lists + Pinned Lists) */
  const topGridEntries = useMemo<TopGridEntry[]>(() => {
    const smartById = new Map<SmartListId, SmartListConfig>();
    for (const s of visibleSmartLists) smartById.set(s.id, s);

    const pinnedById = new Map<string, ListItem>();
    for (const l of lists) {
      if (l.pinned) pinnedById.set(l.id, l);
    }

    const order =
      settings.homeGridOrder && settings.homeGridOrder.length > 0
        ? settings.homeGridOrder
        : visibleSmartLists.map((s) => `smart:${s.id}`);

    const seen = new Set<string>();
    const entries: TopGridEntry[] = [];

    for (const key of order) {
      if (seen.has(key)) continue;
      if (key.startsWith('smart:')) {
        const id = key.slice(6) as SmartListId;
        const cfg = smartById.get(id);
        if (cfg) {
          entries.push({ key, kind: 'smart', config: cfg });
          seen.add(key);
        }
      } else if (key.startsWith('list:')) {
        const id = key.slice(5);
        const list = pinnedById.get(id);
        if (list) {
          entries.push({ key, kind: 'list', list });
          seen.add(key);
        }
      }
    }

    for (const cfg of visibleSmartLists) {
      const key = `smart:${cfg.id}`;
      if (!seen.has(key)) {
        entries.push({ key, kind: 'smart', config: cfg });
        seen.add(key);
      }
    }

    for (const list of lists) {
      if (!list.pinned) continue;
      const key = `list:${list.id}`;
      if (!seen.has(key)) {
        entries.push({ key, kind: 'list', list });
        seen.add(key);
      }
    }

    return entries;
  }, [visibleSmartLists, lists, settings.homeGridOrder]);

  const activeTopGridEntries = useMemo(
    () =>
      topGridEntries.filter(
        (entry) => entry.kind === 'list' || entry.config.enabled
      ),
    [topGridEntries]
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

  const reorderTopGrid = (fromIndex: number, toIndex: number) => {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= topGridEntries.length ||
      toIndex >= topGridEntries.length
    ) {
      return;
    }
    const nextEntries = [...topGridEntries];
    const [moved] = nextEntries.splice(fromIndex, 1);
    nextEntries.splice(toIndex, 0, moved);

    const nextOrder = nextEntries.map((e) => e.key);
    const nextSmartLists = nextEntries
      .filter((e): e is Extract<TopGridEntry, { kind: 'smart' }> => e.kind === 'smart')
      .map((e) => e.config);

    void updateSettings({
      homeGridOrder: nextOrder,
      smartLists: nextSmartLists,
    });
  };

  const reorderVisibleTopGrid = (orderedVisibleKeys: string[]) => {
    const visibleSet = new Set(orderedVisibleKeys);
    const byKey = new Map(topGridEntries.map((e) => [e.key, e]));
    let visCursor = 0;
    const nextEntries: TopGridEntry[] = topGridEntries.map((entry) => {
      if (!visibleSet.has(entry.key)) return entry;
      const replacementKey = orderedVisibleKeys[visCursor++];
      return byKey.get(replacementKey) ?? entry;
    });

    const nextOrder = nextEntries.map((e) => e.key);
    const nextSmartLists = nextEntries
      .filter((e): e is Extract<TopGridEntry, { kind: 'smart' }> => e.kind === 'smart')
      .map((e) => e.config);

    void updateSettings({
      homeGridOrder: nextOrder,
      smartLists: nextSmartLists,
    });
  };

  const unpinList = (list: ListItem, toIndex?: number) => {
    void Haptics.selectionAsync();
    if (toIndex === undefined) {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    void updateList(list.id, { pinned: false, unpinnedIndex: toIndex });
  };

  const reorderUnpinnedLists = (fromIndex: number, toIndex: number) => {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= unpinnedLists.length ||
      toIndex >= unpinnedLists.length
    ) {
      return;
    }
    const fromId = unpinnedLists[fromIndex]?.id;
    const toId = unpinnedLists[toIndex]?.id;
    if (!fromId || !toId) return;
    const globalFrom = lists.findIndex((l) => l.id === fromId);
    const globalTo = lists.findIndex((l) => l.id === toId);
    if (globalFrom !== -1 && globalTo !== -1) {
      void reorderLists(globalFrom, globalTo);
    }
  };

  const shareList = (list: ListItem) => {
    void Haptics.selectionAsync();
    const listTasks = tasks.filter(
      (t) => t.listId === list.id && !t.deletedAt && !t.completed
    );
    const body =
      listTasks.length > 0
        ? `${list.name}\n${listTasks.map((t) => `• ${t.title}`).join('\n')}`
        : list.name;
    void Share.share({ title: list.name, message: body });
  };

  const togglePinList = (list: ListItem, toIndex?: number) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (toIndex === undefined) {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    const nextPinned = !list.pinned;
    if (nextPinned && toIndex !== undefined) {
      const key = `list:${list.id}`;
      const nextOrder = topGridEntries.map((e) => e.key).filter((k) => k !== key);
      const clamped = Math.max(0, Math.min(nextOrder.length, toIndex));
      nextOrder.splice(clamped, 0, key);
      void updateList(list.id, { pinned: true, homeGridOrder: nextOrder });
      return;
    }
    void updateList(list.id, { pinned: nextPinned });
  };

  const openNewListModal = () => {
    void Haptics.selectionAsync();
    setListModal({ visible: true, mode: 'create' });
  };

  const openEditListModal = (list: ListItem) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setListModal({ visible: true, mode: 'edit', list });
  };

  const confirmDeleteList = (list: ListItem) => {
    Alert.alert(
      `Delete “${list.name}”?`,
      'Tasks inside will be moved to your Inbox.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            void deleteList(list.id);
          },
        },
      ]
    );
  };

  const resolveSmartSymbol = (id: SmartListId): IconName => {
    if (id === 'today') return `${todayDayNum}.calendar` as IconName;
    if (id === 'tomorrow') return `${tomorrowDayNum}.calendar` as IconName;
    return SMART_LIST_META[id].icon;
  };

  const renderSmartIcon = (id: SmartListId, size: number, color: string) => {
    const symbol = resolveSmartSymbol(id);
    return (
      <AppIcon
        name={symbol}
        size={size}
        color={color}
        weight={symbol === 'checkmark' ? 'bold' : 'semibold'}
      />
    );
  };

  const nativeEditTopItems = useMemo<NativeEditTopItem[]>(
    () =>
      topGridEntries.map((entry) => {
        if (entry.kind === 'smart') {
          const meta = SMART_LIST_META[entry.config.id];
          return {
            key: entry.key,
            kind: 'smart',
            label: meta.label,
            symbolName: resolveSmartSymbol(entry.config.id),
            badgeColor: meta.color(p),
            enabled: entry.config.enabled,
            onToggle: () => toggleSmartList(entry.config.id),
          };
        }
        const { list } = entry;
        return {
          key: entry.key,
          kind: 'list',
          label: list.name,
          symbolName: resolveIconName(list.icon, DEFAULT_LIST_ICON),
          badgeColor: list.color || p.blue,
          onUnpin: (toIndex) => unpinList(list, toIndex),
          onShowInfo: () => openEditListModal(list),
        };
      }),
    [topGridEntries, p, todayDayNum, tomorrowDayNum]
  );

  const nativeTopCards = useMemo<NativeTopGridCard[]>(
    () =>
      activeTopGridEntries.map((entry) => {
        if (entry.kind === 'smart') {
          const meta = SMART_LIST_META[entry.config.id];
          return {
            key: entry.key,
            kind: 'smart',
            label: meta.label,
            count: counts[entry.config.id],
            symbolName: resolveSmartSymbol(entry.config.id),
            gradientColors: meta.gradientColors(p),
            onPress: () => router.push(meta.href),
            onHide: () => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              toggleSmartList(entry.config.id);
            },
          };
        }
        const { list } = entry;
        return {
          key: entry.key,
          kind: 'list',
          label: list.name,
          count: counts.byList.get(list.id) ?? 0,
          symbolName: resolveIconName(list.icon, DEFAULT_LIST_ICON),
          gradientColors: hexToRemindersGradient(list.color, p.scheme === 'dark'),
          onPress: () =>
            router.push({ pathname: '/list/[id]', params: { id: list.id } }),
          onUnpin: () => togglePinList(list),
          onShowInfo: () => openEditListModal(list),
          onShare: () => shareList(list),
          onDelete: () => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            confirmDeleteList(list);
          },
        };
      }),
    [activeTopGridEntries, counts, p, todayDayNum, tomorrowDayNum]
  );

  const topGridContent = (
    <View
      onLayout={(e) => {
        const w = Math.floor(e.nativeEvent.layout.width);
        if (w > 0 && w !== gridContainerW) setGridContainerW(w);
      }}
    >
      {!editing && (
        <AlarmTray
          next={counts.next}
          lines={counts.next ? [counts.next] : []}
          showDates
          onOpen={(id) => router.push({ pathname: '/task/[id]', params: { id } })}
        />
      )}

      {/* Smart Lists & Pinned Lists: 2-column Native Liquid Glass grid (normal) or unified reorder card (edit mode) */}
      {editing ? (
        <View style={useNativeList ? undefined : s.editSection}>
          <ReorderableCard
            items={topGridEntries}
            keyExtractor={(e) => e.key}
            rowHeight={EDIT_ROW_HEIGHT}
            onReorder={reorderTopGrid}
            onDragActiveChange={setReordering}
            flush={useNativeList}
            palette={p}
            styles={s}
            renderRow={(entry, dragHandleProps) =>
              entry.kind === 'list' ? (
                <View style={s.editRow}>
                  <Pressable
                    onPress={() => unpinList(entry.list)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Unpin ${entry.list.name}`}
                    style={({ pressed }) => [s.editToggle, pressed && { opacity: 0.6 }]}
                  >
                    <AppIcon name="minus.circle.fill" size={22} color={p.danger} />
                  </Pressable>
                  <ListIcon icon={entry.list.icon} color={entry.list.color} size={30} />
                  <Text style={s.editRowLabel} numberOfLines={1}>
                    {entry.list.name}
                  </Text>
                  <Pressable
                    onPress={() => openEditListModal(entry.list)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${entry.list.name}`}
                    style={({ pressed }) => [s.infoBtn, pressed && { opacity: 0.55 }]}
                  >
                    <AppIcon name="info.circle" size={22} color={p.blue} />
                  </Pressable>
                  <View style={s.verticalDivider} />
                  <View
                    {...dragHandleProps}
                    accessibilityLabel={`Reorder ${entry.list.name}`}
                    style={s.dragHandle}
                  >
                    <AppIcon name="line.3.horizontal" size={19} color={p.inkTertiary} />
                  </View>
                </View>
              ) : (
                <View style={s.editRow}>
                  <Pressable
                    onPress={() => toggleSmartList(entry.config.id)}
                    hitSlop={8}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: entry.config.enabled }}
                    style={s.editToggle}
                  >
                    <AppIcon
                      name={entry.config.enabled ? 'checkmark.circle.fill' : 'circle'}
                      size={22}
                      color={entry.config.enabled ? p.blue : p.checkbox}
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => toggleSmartList(entry.config.id)}
                    style={[s.editLabelWrap, !entry.config.enabled && s.editDisabled]}
                  >
                    <View
                      style={[
                        s.smartEditBadge,
                        { backgroundColor: SMART_LIST_META[entry.config.id].color(p) },
                      ]}
                    >
                      {renderSmartIcon(entry.config.id, 17, '#FFFFFF')}
                    </View>
                    <Text style={s.editRowLabel}>
                      {SMART_LIST_META[entry.config.id].label}
                    </Text>
                  </Pressable>
                  <View
                    {...dragHandleProps}
                    accessibilityLabel={`Reorder ${SMART_LIST_META[entry.config.id].label}`}
                    style={s.dragHandle}
                  >
                    <AppIcon name="line.3.horizontal" size={19} color={p.inkTertiary} />
                  </View>
                </View>
              )
            }
          />
        </View>
      ) : (
        <View style={[s.smartGrid, useNativeList && s.smartGridFlush]}>
          {activeTopGridEntries.map((entry) => {
            const isSmart = entry.kind === 'smart';
            const label = isSmart
              ? SMART_LIST_META[entry.config.id].label
              : entry.list.name;
            const count = isSmart
              ? counts[entry.config.id]
              : (counts.byList.get(entry.list.id) ?? 0);
            const href: Href = isSmart
              ? SMART_LIST_META[entry.config.id].href
              : { pathname: '/list/[id]', params: { id: entry.list.id } };

            const accentColor = isSmart
              ? SMART_LIST_META[entry.config.id].color(p)
              : entry.list.color || p.blue;
            const [gradTop, gradBottom] = isSmart
              ? SMART_LIST_META[entry.config.id].gradientColors(p)
              : hexToRemindersGradient(entry.list.color, p.scheme === 'dark');
            const fallbackGradient = `linear-gradient(135deg, ${gradTop} 0%, ${gradBottom} 100%)`;

            const cardBody = (
              <View style={s.smartCardInner}>
                <View style={s.smartCardTop}>
                  <View style={s.smartCardIconWrap}>
                    {isSmart ? (
                      renderSmartIcon(
                        entry.config.id,
                        entry.config.id === 'completed' ? 26 : 28,
                        '#FFFFFF'
                      )
                    ) : (
                      <AppIcon
                        name={resolveIconName(entry.list.icon, DEFAULT_LIST_ICON)}
                        size={27}
                        color="#FFFFFF"
                        weight="semibold"
                      />
                    )}
                  </View>
                  <Text style={s.smartCardCount} numberOfLines={1}>
                    {count}
                  </Text>
                </View>
                <Text style={s.smartCardLabel} numberOfLines={1}>
                  {label}
                </Text>
              </View>
            );

            const cardMenu = isSmart ? (
              <Link.Menu title={label}>
                <Link.MenuAction
                  title="Hide"
                  icon="eye.slash"
                  onPress={() => {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    toggleSmartList(entry.config.id);
                  }}
                />
              </Link.Menu>
            ) : (
              <Link.Menu>
                <Link.MenuAction
                  title="Unpin"
                  icon="pin.slash"
                  onPress={() => togglePinList(entry.list)}
                />
                <Link.MenuAction
                  title="Show List Info"
                  icon="info.circle"
                  onPress={() => openEditListModal(entry.list)}
                />
                <Link.MenuAction
                  title="Share List"
                  icon="square.and.arrow.up"
                  onPress={() => shareList(entry.list)}
                />
                <Link.MenuAction
                  title="Delete List"
                  icon="trash"
                  destructive
                  onPress={() => {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    confirmDeleteList(entry.list);
                  }}
                />
              </Link.Menu>
            );

            if (useGlass) {
              return (
                <View key={entry.key} style={{ width: cardWidth, height: 81 }}>
                  <Link href={href} asChild>
                    <Link.Trigger>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${label}, ${count} items`}
                        style={{ width: cardWidth, height: 81, borderRadius: 16 }}
                      >
                        <GlassView
                          glassEffectStyle="regular"
                          colorScheme={p.scheme}
                          tintColor={accentColor}
                          isInteractive
                          style={s.smartCardGlass}
                        >
                          {cardBody}
                        </GlassView>
                      </Pressable>
                    </Link.Trigger>
                    {cardMenu}
                  </Link>
                </View>
              );
            }

            return (
              <View key={entry.key} style={{ width: cardWidth, height: 81 }}>
                <Link href={href} asChild>
                  <Link.Trigger>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${label}, ${count} items`}
                      style={({ pressed }) => [
                        s.smartCardOuter,
                        { width: cardWidth, backgroundColor: accentColor },
                        pressed && { opacity: 0.86, transform: [{ scale: 0.985 }] },
                      ]}
                    >
                      <View
                        style={[
                          s.smartCardSurface,
                          {
                            backgroundColor: accentColor,
                            backgroundImage: fallbackGradient,
                          },
                        ]}
                      >
                        {cardBody}
                      </View>
                    </Pressable>
                  </Link.Trigger>
                  {cardMenu}
                </Link>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );

  return (
    <Screen
      fab={!editing}
      useNativeHeader
      hideGrain
      backgroundColor={p.scheme === 'dark' ? '#000000' : '#F2F2F7'}
      onAdd={() => {
        void startDraftTask();
        router.push('/inbox');
      }}
      leftTarget={{
        icon: 'note.text.badge.plus',
        label: 'New List',
        onDrop: openNewListModal,
      }}
      onListDrop={() => {
        openNewListModal();
      }}
    >
      {/* Native iOS 26 Liquid Glass UINavigationBar Toolbar */}
      {editing ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button
            icon="note.text.badge.plus"
            accessibilityLabel="New List"
            onPress={openNewListModal}
          />
          <Stack.Toolbar.Button
            icon="checkmark"
            variant="prominent"
            separateBackground
            accessibilityLabel="Done editing"
            onPress={toggleEditMode}
          />
        </Stack.Toolbar>
      ) : (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Menu icon="ellipsis" accessibilityLabel="More options">
            <Stack.Toolbar.MenuAction icon="pencil" onPress={toggleEditMode}>
              Edit Lists
            </Stack.Toolbar.MenuAction>
            <Stack.Toolbar.MenuAction
              icon="gearshape"
              onPress={() => router.push('/settings')}
            >
              Settings
            </Stack.Toolbar.MenuAction>
          </Stack.Toolbar.Menu>
          <Stack.Toolbar.Button
            icon="magnifyingglass"
            accessibilityLabel="Search"
            onPress={() => {
              void Haptics.selectionAsync();
              setSearchOpen(true);
            }}
          />
        </Stack.Toolbar>
      )}

      {useNativeList ? (
        <NativeHomeList
          alarmTrayContent={
            !editing && counts.next ? (
              <AlarmTray
                next={counts.next}
                lines={[counts.next]}
                showDates
                onOpen={(id) => router.push({ pathname: '/task/[id]', params: { id } })}
              />
            ) : null
          }
          topCards={nativeTopCards}
          editTopItems={nativeEditTopItems}
          onReorderTop={reorderTopGrid}
          onReorderTopVisible={reorderVisibleTopGrid}
          lists={unpinnedLists}
          totalListCount={lists.length}
          listCounts={counts.byList}
          editing={editing}
          onOpenList={(list) =>
            router.push({ pathname: '/list/[id]', params: { id: list.id } })
          }
          onNewList={openNewListModal}
          onPin={togglePinList}
          onShowInfo={openEditListModal}
          onShare={shareList}
          onDelete={(list) => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            confirmDeleteList(list);
          }}
          onReorder={reorderUnpinnedLists}
        />
      ) : (
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={s.scroll}
          showsVerticalScrollIndicator={false}
          scrollEnabled={!reordering}
        >
          {topGridContent}

          {/* My Lists section (unpinned lists) */}
          <Text style={s.sectionTitle}>My Lists</Text>

          {editing ? (
            unpinnedLists.length > 0 ? (
              <ReorderableCard
                items={unpinnedLists}
                keyExtractor={(l) => l.id}
                rowHeight={LIST_EDIT_ROW_HEIGHT}
                onReorder={reorderUnpinnedLists}
                onDragActiveChange={setReordering}
                palette={p}
                styles={s}
                renderRow={(list, dragHandleProps) => (
                  <View style={s.listEditRow}>
                    <Pressable
                      onPress={() => confirmDeleteList(list)}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`Delete ${list.name}`}
                      style={({ pressed }) => [s.editToggle, pressed && { opacity: 0.6 }]}
                    >
                      <AppIcon name="minus.circle.fill" size={22} color={p.danger} />
                    </Pressable>
                    <ListIcon icon={list.icon} color={list.color} size={32} />
                    <Text style={s.editRowLabel} numberOfLines={1}>
                      {list.name}
                    </Text>
                    <Pressable
                      onPress={() => openEditListModal(list)}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`Edit ${list.name}`}
                      style={({ pressed }) => [s.infoBtn, pressed && { opacity: 0.55 }]}
                    >
                      <AppIcon name="info.circle" size={22} color={p.blue} />
                    </Pressable>
                    <View style={s.verticalDivider} />
                    <View
                      {...dragHandleProps}
                      accessibilityLabel={`Reorder ${list.name}`}
                      style={s.dragHandle}
                    >
                      <AppIcon name="line.3.horizontal" size={19} color={p.inkTertiary} />
                    </View>
                  </View>
                )}
              />
            ) : (
              <View style={s.groupedCard}>
                <Pressable
                  onPress={openNewListModal}
                  style={({ pressed }) => [
                    s.emptyListRow,
                    pressed && { opacity: 0.6 },
                  ]}
                >
                  <AppIcon name="plus.circle" size={21} color={p.blue} />
                  <Text style={[s.emptyListText, { color: p.blue }]}>
                    {lists.length > 0 ? 'Add another list' : 'Create your first list'}
                  </Text>
                </Pressable>
              </View>
            )
          ) : unpinnedLists.length > 0 ? (
            <View style={s.groupedCard}>
              {unpinnedLists.map((list, idx) => (
                <HomeListRow
                  key={list.id}
                  list={list}
                  count={counts.byList.get(list.id) ?? 0}
                  showDivider={idx > 0}
                  onPin={() => togglePinList(list)}
                  onShowInfo={() => openEditListModal(list)}
                  onShare={() => shareList(list)}
                  onDelete={() => {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    confirmDeleteList(list);
                  }}
                  styles={s}
                  palette={p}
                />
              ))}
            </View>
          ) : (
            <View style={s.groupedCard}>
              <Pressable
                onPress={openNewListModal}
                style={({ pressed }) => [
                  s.emptyListRow,
                  pressed && { backgroundColor: p.blueSoft },
                ]}
              >
                <View style={[s.emptyIconCircle, { backgroundColor: p.blueSoft }]}>
                  <AppIcon name="plus" size={18} color={p.blue} weight="semibold" />
                </View>
                <Text style={s.emptyListText}>New List</Text>
                <AppIcon
                  name="chevron.right"
                  size={14}
                  color={p.inkTertiary}
                  weight="semibold"
                  style={s.chevron}
                />
              </Pressable>
            </View>
          )}
        </ScrollView>
      )}

      {searchOpen ? (
        <QuickFindModal visible onClose={() => setSearchOpen(false)} />
      ) : null}

      {listModal.visible ? (
        <ListEditorModal
          visible
          mode={listModal.mode}
          initialName={listModal.list?.name}
          initialIcon={listModal.list?.icon}
          initialColor={listModal.list?.color}
          initialPinned={Boolean(listModal.list?.pinned)}
          onClose={() => setListModal((prev) => ({ ...prev, visible: false }))}
          onSave={(val) => {
            if (listModal.mode === 'create') {
              void addList(val);
            } else if (listModal.list) {
              void updateList(listModal.list.id, val);
            }
          }}
        />
      ) : null}
    </Screen>
  );
}

function HomeListRow({
  list,
  count,
  showDivider,
  onPin,
  onShowInfo,
  onShare,
  onDelete,
  styles: s,
  palette: p,
}: {
  list: ListItem;
  count: number;
  showDivider: boolean;
  onPin: () => void;
  onShowInfo: () => void;
  onShare: () => void;
  onDelete: () => void;
  styles: ReturnType<typeof makeStyles>;
  palette: Palette;
}) {
  const rowRef = useRef<React.ComponentRef<typeof View>>(null);
  const shiftY = useDropRowRegistration(`list:${list.id}`, rowRef);

  return (
    <Animated.View
      ref={rowRef}
      collapsable={false}
      style={{ transform: [{ translateY: shiftY }] }}
    >
      {showDivider && <View style={s.rowInsetDivider} />}
      <Link href={{ pathname: '/list/[id]', params: { id: list.id } }} asChild>
        <Link.Trigger>
          <Pressable
            style={({ pressed }) => ({
              backgroundColor: pressed ? p.blueSoft : p.card,
              borderRadius: 16,
            })}
          >
            <View style={s.listRow}>
              <ListIcon icon={list.icon} color={list.color} size={33} />
              <Text style={s.listRowLabel} numberOfLines={1}>
                {list.name}
              </Text>
              <View style={s.listRowRight}>
                <Text style={s.listRowCount}>{count}</Text>
                <AppIcon
                  name="chevron.right"
                  size={14}
                  color={p.inkTertiary}
                  weight="semibold"
                  style={s.chevron}
                />
              </View>
            </View>
          </Pressable>
        </Link.Trigger>
        <Link.Menu>
          <Link.MenuAction title="Pin" icon="pin" onPress={onPin} />
          <Link.MenuAction title="Show List Info" icon="info.circle" onPress={onShowInfo} />
          <Link.MenuAction title="Share List" icon="square.and.arrow.up" onPress={onShare} />
          <Link.MenuAction title="Delete List" icon="trash" destructive onPress={onDelete} />
        </Link.Menu>
      </Link>
    </Animated.View>
  );
}

const EDIT_ROW_HEIGHT = 54;
const LIST_EDIT_ROW_HEIGHT = 56;

function ReorderableCard<T>({
  items,
  keyExtractor,
  rowHeight,
  onReorder,
  onDragActiveChange,
  renderRow,
  flush = false,
  palette: p,
  styles: s,
}: {
  items: T[];
  keyExtractor: (item: T) => string;
  rowHeight: number;
  onReorder: (fromIndex: number, toIndex: number) => void;
  onDragActiveChange: (active: boolean) => void;
  renderRow: (
    item: T,
    dragHandleProps: ReturnType<typeof PanResponder.create>['panHandlers']
  ) => React.ReactNode;
  flush?: boolean;
  palette: Palette;
  styles: ReturnType<typeof makeStyles>;
}) {
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const keyExtractorRef = useRef(keyExtractor);
  keyExtractorRef.current = keyExtractor;

  const shiftMapRef = useRef<Map<string, Animated.Value>>(new Map());
  const getShiftAnim = (key: string) => {
    let val = shiftMapRef.current.get(key);
    if (!val) {
      val = new Animated.Value(0);
      shiftMapRef.current.set(key, val);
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
          damping: 26,
          stiffness: 420,
          useNativeDriver: true,
        }).start();
      }
    }
  };

  const handleDragStart = (key: string, index: number) => {
    fromIdxRef.current = index;
    targetIdxRef.current = index;
    activeDragY.setValue(0);
    setDraggingKey(key);
    onDragActiveChange(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Animated.spring(activeDragScale, {
      toValue: 1.02,
      damping: 22,
      stiffness: 360,
      useNativeDriver: true,
    }).start();
  };

  const handleDragMove = (dy: number) => {
    const fromIdx = fromIdxRef.current;
    if (fromIdx < 0) return;
    activeDragY.setValue(dy);

    const list = itemsRef.current;
    const rawTarget = fromIdx + Math.round(dy / rowHeight);
    const nextTarget = Math.max(0, Math.min(list.length - 1, rawTarget));

    if (nextTarget !== targetIdxRef.current) {
      targetIdxRef.current = nextTarget;
      void Haptics.selectionAsync();

      for (let i = 0; i < list.length; i += 1) {
        if (i === fromIdx) continue;
        let offset = 0;
        if (nextTarget > fromIdx && i > fromIdx && i <= nextTarget) {
          offset = -rowHeight;
        } else if (nextTarget < fromIdx && i >= nextTarget && i < fromIdx) {
          offset = rowHeight;
        }
        Animated.spring(getShiftAnim(keyExtractorRef.current(list[i])), {
          toValue: offset,
          damping: 26,
          stiffness: 420,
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

    if (commit && fromIdx >= 0 && toIdx >= 0 && fromIdx !== toIdx) {
      onReorder(fromIdx, toIdx);
      resetAllShifts(true);
      activeDragY.setValue(0);
      activeDragScale.setValue(1);
      setDraggingKey(null);
      onDragActiveChange(false);
    } else {
      resetAllShifts(false);
      Animated.parallel([
        Animated.spring(activeDragY, {
          toValue: 0,
          damping: 26,
          stiffness: 420,
          useNativeDriver: true,
        }),
        Animated.spring(activeDragScale, {
          toValue: 1,
          damping: 26,
          stiffness: 420,
          useNativeDriver: true,
        }),
      ]).start(() => {
        setDraggingKey(null);
        onDragActiveChange(false);
      });
    }
  };

  return (
    <View style={[s.groupedCard, flush && s.groupedCardFlush]}>
      {items.map((item, idx) => {
        const key = keyExtractor(item);
        return (
          <DraggableRowWrapper
            key={key}
            index={idx}
            isDragging={draggingKey === key}
            anyDragging={draggingKey !== null}
            shiftY={getShiftAnim(key)}
            dragY={activeDragY}
            dragScale={activeDragScale}
            onDragStart={() => handleDragStart(key, idx)}
            onDragMove={handleDragMove}
            onDragEnd={handleDragEnd}
            palette={p}
            styles={s}
          >
            {(panHandlers) => renderRow(item, panHandlers)}
          </DraggableRowWrapper>
        );
      })}
    </View>
  );
}

function DraggableRowWrapper({
  index,
  isDragging,
  anyDragging,
  shiftY,
  dragY,
  dragScale,
  onDragStart,
  onDragMove,
  onDragEnd,
  children,
  palette: p,
  styles: s,
}: {
  index: number;
  isDragging: boolean;
  anyDragging: boolean;
  shiftY: Animated.Value;
  dragY: Animated.Value;
  dragScale: Animated.Value;
  onDragStart: () => void;
  onDragMove: (dy: number) => void;
  onDragEnd: (commit: boolean) => void;
  children: (
    panHandlers: ReturnType<typeof PanResponder.create>['panHandlers']
  ) => React.ReactNode;
  palette: Palette;
  styles: ReturnType<typeof makeStyles>;
}) {
  const handlersRef = useRef({ onDragStart, onDragMove, onDragEnd });
  handlersRef.current = { onDragStart, onDragMove, onDragEnd };

  const panResponder = useMemo(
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
        s.editRowWrap,
        isDragging && {
          zIndex: 20,
          backgroundColor: p.card,
          borderRadius: 16,
          boxShadow: depth(p).card,
        },
        {
          transform: isDragging
            ? [{ translateY: dragY }, { scale: dragScale }]
            : [{ translateY: shiftY }],
        },
      ]}
    >
      {index > 0 && !isDragging && !anyDragging && (
        <View style={s.editInsetDivider} />
      )}
      {children(panResponder.panHandlers)}
    </Animated.View>
  );
}

function makeStyles(p: Palette) {
  const isLight = p.scheme === 'light';
  return StyleSheet.create({
    scroll: { paddingBottom: 140 },

    // 2-Column Colored Liquid Glass Smart List Grid
    smartGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      paddingHorizontal: 16,
      marginTop: 14,
    },
    smartGridFlush: {
      paddingHorizontal: 0,
      marginTop: 0,
    },
    smartCardOuter: {
      height: 81,
      borderRadius: 16,
      overflow: 'hidden',
      boxShadow: isLight
        ? '0 4px 14px rgba(17, 27, 45, 0.10)'
        : '0 6px 18px rgba(0, 0, 0, 0.35)',
    },
    smartCardSurface: {
      flex: 1,
      borderRadius: 16,
      overflow: 'hidden',
    },
    smartCardGlass: {
      flex: 1,
      borderRadius: 16,
    },
    smartCardInner: {
      flex: 1,
      justifyContent: 'space-between',
      paddingHorizontal: 13,
      paddingTop: 11,
      paddingBottom: 10,
    },
    smartCardTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    smartCardIconWrap: {
      width: 30,
      height: 30,
      alignItems: 'center',
      justifyContent: 'center',
    },
    smartCardCount: {
      fontSize: 29,
      lineHeight: 33,
      fontWeight: '700',
      color: '#FFFFFF',
      fontVariant: ['tabular-nums'],
    },
    smartCardLabel: {
      fontSize: 17,
      fontWeight: '600',
      color: 'rgba(255, 255, 255, 0.94)',
      letterSpacing: -0.1,
    },

    // Section Title
    sectionTitle: {
      fontSize: 22,
      fontWeight: '700',
      letterSpacing: -0.3,
      color: p.ink,
      marginHorizontal: 22,
      marginTop: 32,
      marginBottom: 11,
    },

    // Inset Grouped Card (iOS Reminders style)
    groupedCard: {
      marginHorizontal: 16,
      backgroundColor: p.card,
      borderRadius: 20,
      overflow: 'hidden',
      ...(isLight
        ? { boxShadow: '0 1px 3px rgba(17, 27, 45, 0.04)' }
        : {}),
    },
    groupedCardFlush: {
      marginHorizontal: 0,
    },
    rowInsetDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: p.hairline,
      marginLeft: 68,
      marginRight: 20,
    },
    listRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 20,
      minHeight: 62,
      gap: 16,
    },
    listRowLabel: {
      flex: 1,
      fontSize: 17,
      fontWeight: '400',
      color: p.ink,
    },
    listRowRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    listRowCount: {
      fontSize: 17,
      color: isLight ? '#8E8E93' : p.inkSecondary,
      fontVariant: ['tabular-nums'],
    },
    chevron: {
      opacity: 0.55,
    },

    // Empty Lists State inside card
    emptyListRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      minHeight: 56,
      gap: 14,
    },
    emptyIconCircle: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyListText: {
      flex: 1,
      fontSize: 17,
      fontWeight: '500',
      color: p.inkSecondary,
    },

    // Edit Mode
    editSection: {
      marginTop: 10,
    },
    editRowWrap: {
      backgroundColor: p.card,
    },
    editInsetDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: p.hairline,
      marginLeft: 56,
      marginRight: 16,
    },
    editRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingLeft: 16,
      paddingRight: 6,
      height: EDIT_ROW_HEIGHT,
      gap: 12,
    },
    listEditRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingLeft: 16,
      paddingRight: 6,
      height: LIST_EDIT_ROW_HEIGHT,
      gap: 12,
    },
    editToggle: {
      padding: 2,
    },
    editLabelWrap: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    editDisabled: {
      opacity: 0.45,
    },
    smartEditBadge: {
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
    },
    editRowLabel: {
      flex: 1,
      fontSize: 17,
      fontWeight: '400',
      color: p.ink,
    },
    infoBtn: {
      paddingHorizontal: 6,
      paddingVertical: 4,
    },
    verticalDivider: {
      width: StyleSheet.hairlineWidth,
      height: 28,
      backgroundColor: p.hairline,
      marginLeft: 2,
    },
    dragHandle: {
      width: 44,
      height: EDIT_ROW_HEIGHT,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
}
