import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, type Href } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useTasks } from '../store/taskStore';
import { depth, type Palette, usePalette } from '../theme/theme';
import { projectProgress } from '../utils/groups';
import { AreaIcon } from './AreaIcon';
import type { IconName } from './Chrome';
import { ProjectRing } from './ProjectRing';
import { TodayCalendarIcon, UpcomingCalendarIcon } from './TodayCalendarIcon';

interface QuickFindModalProps {
  visible: boolean;
  onClose: () => void;
}

type SearchResult =
  | {
      key: string;
      kind: 'smart';
      label: string;
      icon: IconName;
      isToday?: boolean;
      isTomorrow?: boolean;
      isUpcoming?: boolean;
      color: string;
      href: Href;
    }
  | {
      key: string;
      kind: 'area';
      label: string;
      icon?: string;
      color?: string;
      href: Href;
    }
  | {
      key: string;
      kind: 'project';
      label: string;
      subtitle?: string;
      ratio: number;
      href: Href;
    }
  | {
      key: string;
      kind: 'task';
      label: string;
      subtitle?: string;
      completed: boolean;
      href: Href;
    };

export function QuickFindModal({ visible, onClose }: QuickFindModalProps) {
  const p = usePalette();
  const s = useMemo(() => makeStyles(p), [p]);
  const { tasks, areas, projects } = useTasks();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (visible) {
      setQuery('');
    }
  }, [visible]);

  const smartLists = useMemo(
    () => [
      { id: 'inbox', label: 'Inbox', icon: 'file-tray' as IconName, color: p.blue, href: '/inbox' as Href },
      { id: 'today', label: 'Today', icon: 'calendar' as IconName, isToday: true, color: p.danger, href: '/today' as Href },
      { id: 'upcoming', label: 'Upcoming', icon: 'calendar-outline' as IconName, isUpcoming: true, color: p.star, href: '/upcoming' as Href },
      { id: 'tomorrow', label: 'Tomorrow', icon: 'calendar' as IconName, isTomorrow: true, color: '#AF52DE', href: '/tomorrow' as Href },
      { id: 'all', label: 'All', icon: 'layers' as IconName, color: p.inkSecondary, href: '/all' as Href },
      { id: 'alarms', label: 'Alarms', icon: 'alarm' as IconName, color: p.danger, href: '/alarms' as Href },
      { id: 'completed', label: 'Completed', icon: 'checkmark-circle' as IconName, color: p.completed, href: '/completed' as Href },
      { id: 'deleted', label: 'Deleted', icon: 'trash' as IconName, color: p.danger, href: '/deleted' as Href },
    ],
    [p]
  );

  const areaById = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of areas) map.set(a.id, a.name);
    return map;
  }, [areas]);

  const projectById = useMemo(() => {
    const map = new Map<string, string>();
    for (const pr of projects) map.set(pr.id, pr.name);
    return map;
  }, [projects]);

  const results = useMemo<SearchResult[]>(() => {
    const q = query.trim().toLowerCase();

    if (!q) {
      // Quick-jump suggestions when empty
      const quick: SearchResult[] = smartLists.slice(0, 4).map((sl) => ({
        key: `smart-${sl.id}`,
        kind: 'smart',
        label: sl.label,
        icon: sl.icon,
        isToday: sl.isToday,
        isTomorrow: sl.isTomorrow,
        isUpcoming: sl.isUpcoming,
        color: sl.color,
        href: sl.href,
      }));
      for (const a of areas.slice(0, 3)) {
        quick.push({
          key: `area-${a.id}`,
          kind: 'area',
          label: a.name,
          icon: a.icon,
          color: a.color,
          href: { pathname: '/area/[id]', params: { id: a.id } },
        });
      }
      return quick;
    }

    const out: SearchResult[] = [];

    for (const sl of smartLists) {
      if (sl.label.toLowerCase().includes(q)) {
        out.push({
          key: `smart-${sl.id}`,
          kind: 'smart',
          label: sl.label,
          icon: sl.icon,
          isToday: sl.isToday,
          color: sl.color,
          href: sl.href,
        });
      }
    }

    for (const a of areas) {
      if (a.name.toLowerCase().includes(q)) {
        out.push({
          key: `area-${a.id}`,
          kind: 'area',
          label: a.name,
          icon: a.icon,
          color: a.color,
          href: { pathname: '/area/[id]', params: { id: a.id } },
        });
      }
    }

    for (const pr of projects) {
      if (pr.completed) continue;
      if (
        pr.name.toLowerCase().includes(q) ||
        pr.notes?.toLowerCase().includes(q)
      ) {
        const prog = projectProgress(tasks, pr.id);
        out.push({
          key: `project-${pr.id}`,
          kind: 'project',
          label: pr.name,
          subtitle: pr.areaId ? areaById.get(pr.areaId) : undefined,
          ratio: prog.ratio,
          href: { pathname: '/project/[id]', params: { id: pr.id } },
        });
      }
    }

    const openMatches: SearchResult[] = [];
    const doneMatches: SearchResult[] = [];

    for (const t of tasks) {
      if (t.deletedAt) continue;
      const inTitle = t.title.toLowerCase().includes(q);
      const inNotes = t.notes?.toLowerCase().includes(q);
      const inChecklist = t.checklist?.some((c) =>
        c.title.toLowerCase().includes(q)
      );
      if (!inTitle && !inNotes && !inChecklist) continue;

      const subtitle = t.projectId
        ? projectById.get(t.projectId)
        : t.areaId
          ? areaById.get(t.areaId)
          : undefined;

      const item: SearchResult = {
        key: `task-${t.id}`,
        kind: 'task',
        label: t.title,
        subtitle,
        completed: t.completed,
        href: { pathname: '/task/[id]', params: { id: t.id } },
      };
      if (t.completed) doneMatches.push(item);
      else openMatches.push(item);
    }

    return [...out, ...openMatches, ...doneMatches].slice(0, 20);
  }, [query, smartLists, areas, projects, tasks, areaById, projectById]);

  const openResult = (item: SearchResult) => {
    void Haptics.selectionAsync();
    onClose();
    router.push(item.href);
  };

  const hasQuery = query.trim().length > 0;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={s.backdrop} onPress={onClose}>
        <KeyboardAvoidingView
          style={s.avoider}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable
            style={[s.card, { boxShadow: depth(p).card }]}
            onPress={(e) => e.stopPropagation()}
          >
            {/* Search input row */}
            <View style={s.searchBarRow}>
              <View style={s.inputWrap}>
                <Ionicons name="search" size={17} color={p.inkTertiary} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Quick Find"
                  placeholderTextColor={p.inkTertiary}
                  autoFocus
                  autoCorrect={false}
                  returnKeyType="go"
                  onSubmitEditing={() => {
                    if (results.length > 0) openResult(results[0]);
                  }}
                  style={s.input}
                />
                {hasQuery && (
                  <Pressable
                    onPress={() => setQuery('')}
                    hitSlop={8}
                    accessibilityLabel="Clear search"
                  >
                    <Ionicons name="close-circle" size={17} color={p.inkTertiary} />
                  </Pressable>
                )}
              </View>

              <Pressable
                onPress={onClose}
                hitSlop={8}
                accessibilityLabel="Close search"
                style={({ pressed }) => [s.closeBtn, pressed && { opacity: 0.6 }]}
              >
                <Ionicons name="close" size={18} color={p.inkSecondary} />
              </Pressable>
            </View>

            {/* Results list */}
            <ScrollView
              bounces={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={s.resultsScroll}
              showsVerticalScrollIndicator={false}
            >
              {results.length === 0 ? (
                <View style={s.emptyWrap}>
                  <Text style={s.emptyText}>No matches for “{query.trim()}”</Text>
                </View>
              ) : (
                results.map((item, idx) => {
                  const highlightTop = hasQuery && idx === 0;
                  return (
                    <Pressable
                      key={item.key}
                      onPress={() => openResult(item)}
                      style={({ pressed }) => [
                        s.resultRow,
                        highlightTop && { backgroundColor: p.blueSoft },
                        pressed && { backgroundColor: p.blueSoft, opacity: 0.85 },
                      ]}
                    >
                      <View style={s.iconSlot}>
                        {item.kind === 'smart' ? (
                          item.isToday ? (
                            <TodayCalendarIcon size={20} color={item.color} />
                          ) : item.isTomorrow ? (
                            <TodayCalendarIcon
                              size={20}
                              color={item.color}
                              day={new Date(Date.now() + 24 * 60 * 60 * 1000).getDate()}
                            />
                          ) : item.isUpcoming ? (
                            <UpcomingCalendarIcon size={20} color={item.color} />
                          ) : (
                            <Ionicons name={item.icon} size={20} color={item.color} />
                          )
                        ) : item.kind === 'area' ? (
                          <AreaIcon icon={item.icon} color={item.color} size={22} />
                        ) : item.kind === 'project' ? (
                          <ProjectRing progress={item.ratio} size={19} color={p.blue} />
                        ) : item.completed ? (
                          <Ionicons name="checkmark-circle" size={19} color={p.inkTertiary} />
                        ) : (
                          <View style={s.taskBox} />
                        )}
                      </View>

                      <View style={s.resultTextWrap}>
                        <Text
                          style={[
                            s.resultTitle,
                            item.kind === 'task' &&
                              item.completed && {
                                color: p.inkTertiary,
                                textDecorationLine: 'line-through',
                              },
                          ]}
                          numberOfLines={1}
                        >
                          {item.label}
                        </Text>
                        {'subtitle' in item && item.subtitle ? (
                          <Text style={s.resultSubtitle} numberOfLines={1}>
                            {item.subtitle}
                          </Text>
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          </Pressable>
        </KeyboardAvoidingView>
      </Pressable>
    </Modal>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: p.backdrop,
      justifyContent: 'flex-start',
      paddingTop: 72,
      paddingHorizontal: 14,
    },
    avoider: {
      width: '100%',
    },
    card: {
      backgroundColor: p.card,
      borderRadius: 18,
      overflow: 'hidden',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.hairline,
      maxHeight: 380,
    },
    searchBarRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 14,
      paddingTop: 14,
      paddingBottom: 10,
    },
    inputWrap: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      height: 38,
      paddingHorizontal: 12,
      borderRadius: 12,
      backgroundColor: p.sunken,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.sunkenEdge,
    },
    input: {
      flex: 1,
      fontSize: 16,
      color: p.ink,
      padding: 0,
    },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: p.sunken,
      alignItems: 'center',
      justifyContent: 'center',
    },
    resultsScroll: {
      paddingHorizontal: 8,
      paddingBottom: 12,
      gap: 2,
    },
    resultRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
      paddingHorizontal: 10,
      paddingVertical: 9,
      borderRadius: 11,
    },
    iconSlot: {
      width: 24,
      alignItems: 'center',
      justifyContent: 'center',
    },
    taskBox: {
      width: 17,
      height: 17,
      borderRadius: 4.5,
      borderWidth: 1.6,
      borderColor: p.checkbox,
    },
    resultTextWrap: {
      flex: 1,
      gap: 1,
    },
    resultTitle: {
      fontSize: 16,
      fontWeight: '500',
      color: p.ink,
    },
    resultSubtitle: {
      fontSize: 13,
      color: p.inkTertiary,
    },
    emptyWrap: {
      paddingVertical: 22,
      alignItems: 'center',
    },
    emptyText: {
      fontSize: 15,
      color: p.inkTertiary,
    },
  });
}
