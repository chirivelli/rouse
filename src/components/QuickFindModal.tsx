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
import { AppIcon, type IconName } from './AppIcon';
import { ListIcon } from './ListIcon';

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
      kind: 'list';
      label: string;
      subtitle?: string;
      icon?: string;
      color?: string;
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
  const { tasks, lists } = useTasks();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (visible) {
      setQuery('');
    }
  }, [visible]);

  const smartLists = useMemo(
    () => [
      { id: 'inbox', label: 'Inbox', icon: 'tray.fill' as IconName, color: p.blue, href: '/inbox' as Href },
      { id: 'today', label: 'Today', icon: 'calendar' as IconName, isToday: true, color: p.badge, href: '/today' as Href },
      { id: 'upcoming', label: 'Upcoming', icon: 'calendar' as IconName, isUpcoming: true, color: p.star, href: '/upcoming' as Href },
      { id: 'tomorrow', label: 'Tomorrow', icon: 'calendar' as IconName, isTomorrow: true, color: '#AF52DE', href: '/tomorrow' as Href },
      { id: 'all', label: 'All', icon: 'rectangle.stack.fill' as IconName, color: p.inkSecondary, href: '/all' as Href },
      { id: 'alarms', label: 'Alarms', icon: 'alarm.fill' as IconName, color: p.amber, href: '/alarms' as Href },
      { id: 'completed', label: 'Completed', icon: 'checkmark.circle.fill' as IconName, color: p.completed, href: '/completed' as Href },
      { id: 'deleted', label: 'Deleted', icon: 'trash.fill' as IconName, color: p.danger, href: '/deleted' as Href },
    ],
    [p]
  );

  const listById = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of lists) map.set(l.id, l.name);
    return map;
  }, [lists]);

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
      for (const l of lists.slice(0, 3)) {
        quick.push({
          key: `list-${l.id}`,
          kind: 'list',
          label: l.name,
          icon: l.icon,
          color: l.color,
          href: { pathname: '/list/[id]', params: { id: l.id } },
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
          isTomorrow: sl.isTomorrow,
          isUpcoming: sl.isUpcoming,
          color: sl.color,
          href: sl.href,
        });
      }
    }

    for (const l of lists) {
      if (
        l.name.toLowerCase().includes(q) ||
        l.notes?.toLowerCase().includes(q)
      ) {
        out.push({
          key: `list-${l.id}`,
          kind: 'list',
          label: l.name,
          subtitle: l.notes,
          icon: l.icon,
          color: l.color,
          href: { pathname: '/list/[id]', params: { id: l.id } },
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

      const subtitle = t.listId ? listById.get(t.listId) : undefined;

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
  }, [query, smartLists, lists, tasks, listById]);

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
                <AppIcon name="magnifyingglass" size={16} color={p.inkTertiary} />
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
                    <AppIcon name="xmark.circle.fill" size={16} color={p.inkTertiary} />
                  </Pressable>
                )}
              </View>

              <Pressable
                onPress={onClose}
                hitSlop={8}
                accessibilityLabel="Close search"
                style={({ pressed }) => [s.closeBtn, pressed && { opacity: 0.6 }]}
              >
                <AppIcon name="xmark" size={16} color={p.inkSecondary} weight="semibold" />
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
                          <AppIcon
                            name={
                              item.isToday
                                ? (`${new Date().getDate()}.calendar` as IconName)
                                : item.isTomorrow
                                  ? (`${new Date(Date.now() + 24 * 60 * 60 * 1000).getDate()}.calendar` as IconName)
                                  : item.isUpcoming
                                    ? 'calendar'
                                    : item.icon
                            }
                            size={19}
                            color={item.color}
                          />
                        ) : item.kind === 'list' ? (
                          <ListIcon icon={item.icon} color={item.color} size={22} />
                        ) : item.completed ? (
                          <AppIcon name="checkmark.circle.fill" size={19} color={p.inkTertiary} />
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
