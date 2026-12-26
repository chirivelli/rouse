import { requireOptionalNativeModule } from 'expo-modules-core';
import React, { useCallback, useMemo, useRef } from 'react';
import { Platform, View } from 'react-native';

import {
  getRouseHomeListNativeView,
  isRouseHomeListAvailable,
} from '../../modules/rouse-native';
import { usePalette } from '../theme/theme';
import type { ListItem } from '../types/task';
import { type IconName, resolveIconName } from './AppIcon';
import { DEFAULT_LIST_ICON } from './ListIcon';

export function isExpoUIAvailable(): boolean {
  return (
    isRouseHomeListAvailable() ||
    (Platform.OS === 'ios' && Boolean(requireOptionalNativeModule('ExpoUI')))
  );
}

export interface NativeTopGridCard {
  key: string;
  kind: 'smart' | 'list';
  label: string;
  count: number;
  symbolName: IconName;
  /** Soft 2-stop [topLeft, bottomRight] luminous gradient matching Apple Reminders tiles */
  gradientColors: [string, string];
  onPress: () => void;
  onHide?: () => void;
  onUnpin?: () => void;
  onShowInfo?: () => void;
  onShare?: () => void;
  onDelete?: () => void;
}

export interface NativeEditTopItem {
  key: string;
  kind: 'smart' | 'list';
  label: string;
  symbolName: IconName;
  badgeColor: string;
  enabled?: boolean;
  onToggle?: () => void;
  onUnpin?: (toIndex?: number) => void;
  onShowInfo?: () => void;
}

interface NativeHomeListProps {
  /** Optional AlarmTray rendered above the 2-column grid when an alarm is armed */
  alarmTrayContent: React.ReactElement | null;
  /** Native SwiftUI 2-column Liquid Glass cards (normal mode) */
  topCards: NativeTopGridCard[];
  /** Native SwiftUI Edit Mode top section items (Smart Lists + Pinned Lists) */
  editTopItems: NativeEditTopItem[];
  onReorderTop: (fromIndex: number, toIndex: number) => void;
  onReorderTopVisible?: (orderedKeys: string[]) => void;
  lists: ListItem[];
  totalListCount: number;
  listCounts: Map<string, number>;
  editing: boolean;
  onOpenList: (list: ListItem) => void;
  onNewList: () => void;
  onPin: (list: ListItem, toIndex?: number) => void;
  onShowInfo: (list: ListItem) => void;
  onShare: (list: ListItem) => void;
  onDelete: (list: ListItem) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
}

/**
 * Native iOS SwiftUI `List` (`insetGrouped`) powering the Home screen.
 * - Top 2-column Smart Lists & Pinned Lists use pure native SwiftUI `glassEffect` + `ContextMenu`
 *   with rounded `contextMenuPreview` (no link-preview zoom-in-container).
 * - `My Lists` uses native SwiftUI `List.ForEach` with `ContextMenu`, `onMove` drag-to-reorder,
 *   and native iOS Edit Mode.
 */
export function NativeHomeList(props: NativeHomeListProps) {
  const UIKitHomeList = getRouseHomeListNativeView();
  if (UIKitHomeList) {
    return <UIKitNativeHomeList {...props} Component={UIKitHomeList} />;
  }
  return <SwiftUINativeHomeList {...props} />;
}

function UIKitNativeHomeList({
  Component: UIKitHomeList,
  alarmTrayContent,
  topCards,
  editTopItems,
  onReorderTop,
  onReorderTopVisible,
  lists,
  totalListCount,
  listCounts,
  editing,
  onOpenList,
  onNewList,
  onPin,
  onShowInfo,
  onShare,
  onDelete,
  onReorder,
}: NativeHomeListProps & {
  Component: NonNullable<ReturnType<typeof getRouseHomeListNativeView>>;
}) {
  const p = usePalette();

  const topCardByKey = useMemo(() => {
    const map = new Map<string, NativeTopGridCard>();
    for (const c of topCards) map.set(c.key, c);
    return map;
  }, [topCards]);

  const editTopByKey = useMemo(() => {
    const map = new Map<string, NativeEditTopItem>();
    for (const item of editTopItems) map.set(item.key, item);
    return map;
  }, [editTopItems]);

  const listById = useMemo(() => {
    const map = new Map<string, ListItem>();
    for (const l of lists) map.set(l.id, l);
    return map;
  }, [lists]);

  const uikitTopCards = useMemo(
    () =>
      topCards.map((c) => ({
        key: c.key,
        kind: c.kind,
        label: c.label,
        count: c.count,
        symbolName: c.symbolName,
        gradientStart: c.gradientColors[0],
        gradientEnd: c.gradientColors[1],
      })),
    [topCards]
  );

  const uikitEditTopItems = useMemo(
    () =>
      editTopItems.map((item) => ({
        key: item.key,
        kind: item.kind,
        label: item.label,
        symbolName: item.symbolName,
        badgeColor: item.badgeColor,
        enabled: item.enabled ?? true,
      })),
    [editTopItems]
  );

  const uikitLists = useMemo(
    () =>
      lists.map((l) => ({
        id: l.id,
        name: l.name,
        symbolName: resolveIconName(l.icon, DEFAULT_LIST_ICON),
        color: l.color ?? p.blue,
        count: listCounts.get(l.id) ?? 0,
      })),
    [lists, listCounts, p.blue]
  );

  return (
    <View style={{ flex: 1 }}>
      {alarmTrayContent ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 6 }}>
          {alarmTrayContent}
        </View>
      ) : null}
      <UIKitHomeList
        style={{ flex: 1 }}
        topCards={uikitTopCards}
        editTopItems={uikitEditTopItems}
        lists={uikitLists}
        totalListCount={totalListCount}
        editing={editing}
        colorScheme={p.scheme}
        inkHex={p.ink}
        inkSecondaryHex={p.inkSecondary}
        blueHex={p.blue}
        blueSoftHex={p.blueSoft}
        dangerHex={p.danger}
        checkboxHex={p.checkbox}
        onPressTopCard={({ nativeEvent }) => {
          topCardByKey.get(nativeEvent.key)?.onPress();
        }}
        onHideTopCard={({ nativeEvent }) => {
          topCardByKey.get(nativeEvent.key)?.onHide?.();
        }}
        onUnpinTopCard={({ nativeEvent }) => {
          if (editing || nativeEvent.toIndex !== undefined) {
            editTopByKey.get(nativeEvent.key)?.onUnpin?.(nativeEvent.toIndex);
            return;
          }
          const card = topCardByKey.get(nativeEvent.key);
          if (card?.onUnpin) {
            card.onUnpin();
          } else {
            editTopByKey.get(nativeEvent.key)?.onUnpin?.();
          }
        }}
        onShowInfoTopCard={({ nativeEvent }) => {
          const card = topCardByKey.get(nativeEvent.key);
          if (card?.onShowInfo) {
            card.onShowInfo();
          } else {
            editTopByKey.get(nativeEvent.key)?.onShowInfo?.();
          }
        }}
        onShareTopCard={({ nativeEvent }) => {
          topCardByKey.get(nativeEvent.key)?.onShare?.();
        }}
        onDeleteTopCard={({ nativeEvent }) => {
          topCardByKey.get(nativeEvent.key)?.onDelete?.();
        }}
        onToggleEditTopItem={({ nativeEvent }) => {
          editTopByKey.get(nativeEvent.key)?.onToggle?.();
        }}
        onReorderTop={({ nativeEvent }) => {
          if (!nativeEvent.editing && nativeEvent.orderedKeys && onReorderTopVisible) {
            onReorderTopVisible(nativeEvent.orderedKeys);
          } else {
            onReorderTop(nativeEvent.fromIndex, nativeEvent.toIndex);
          }
        }}
        onOpenList={({ nativeEvent }) => {
          const target = listById.get(nativeEvent.id);
          if (target) onOpenList(target);
        }}
        onNewList={() => onNewList()}
        onPinList={({ nativeEvent }) => {
          const target = listById.get(nativeEvent.id);
          if (target) onPin(target, nativeEvent.toIndex);
        }}
        onShowInfoList={({ nativeEvent }) => {
          const target = listById.get(nativeEvent.id);
          if (target) onShowInfo(target);
        }}
        onShareList={({ nativeEvent }) => {
          const target = listById.get(nativeEvent.id);
          if (target) onShare(target);
        }}
        onDeleteList={({ nativeEvent }) => {
          const target = listById.get(nativeEvent.id);
          if (target) onDelete(target);
        }}
        onReorderLists={({ nativeEvent }) => {
          onReorder(nativeEvent.fromIndex, nativeEvent.toIndex);
        }}
      />
    </View>
  );
}

function SwiftUINativeHomeList({
  alarmTrayContent,
  topCards,
  editTopItems,
  onReorderTop,
  lists,
  totalListCount,
  listCounts,
  editing,
  onOpenList,
  onNewList,
  onPin,
  onShowInfo,
  onShare,
  onDelete,
  onReorder,
}: NativeHomeListProps) {
  const p = usePalette();
  const {
    Button,
    ContextMenu,
    Host,
    HStack,
    Image,
    List,
    RNHostView,
    Section,
    Spacer,
    Text,
    VStack,
  } = require('@expo/ui/swift-ui') as typeof import('@expo/ui/swift-ui');
  const {
    background,
    buttonStyle,
    clipShape,
    contentShape,
    environment,
    font,
    foregroundStyle,
    frame,
    headerProminence,
    listRowInsets,
    listSectionMargins,
    listSectionSpacing,
    listStyle,
    onTapGesture,
    padding,
    scrollContentBackground,
    scrollIndicators,
    shapes,
  } = require('@expo/ui/swift-ui/modifiers') as typeof import('@expo/ui/swift-ui/modifiers');

  const cardRows = useMemo(() => {
    const rows: [NativeTopGridCard, NativeTopGridCard | null][] = [];
    for (let i = 0; i < topCards.length; i += 2) {
      rows.push([topCards[i], topCards[i + 1] ?? null]);
    }
    return rows;
  }, [topCards]);

  const callbacksRef = useRef({
    lists,
    onOpenList,
    onPin,
    onShowInfo,
    onShare,
    onDelete,
    onReorder,
    onReorderTop,
  });
  callbacksRef.current = {
    lists,
    onOpenList,
    onPin,
    onShowInfo,
    onShare,
    onDelete,
    onReorder,
    onReorderTop,
  };

  const handleTopMove = useCallback(
    (sourceIndices: number[], destination: number) => {
      const fromIndex = sourceIndices[0];
      if (fromIndex === undefined) return;
      const toIndex = fromIndex < destination ? destination - 1 : destination;
      if (fromIndex !== toIndex) {
        callbacksRef.current.onReorderTop(fromIndex, toIndex);
      }
    },
    []
  );

  const handleMove = useCallback(
    (sourceIndices: number[], destination: number) => {
      const fromIndex = sourceIndices[0];
      if (fromIndex === undefined) return;
      const toIndex = fromIndex < destination ? destination - 1 : destination;
      if (fromIndex !== toIndex) {
        callbacksRef.current.onReorder(fromIndex, toIndex);
      }
    },
    []
  );

  const handleDelete = useCallback((indices: number[]) => {
    const idx = indices[0];
    if (idx === undefined) return;
    const target = callbacksRef.current.lists[idx];
    if (target) callbacksRef.current.onDelete(target);
  }, []);

  const renderTopCard = (card: NativeTopGridCard) => (
    <ContextMenu key={card.key}>
      <ContextMenu.Items>
        {card.kind === 'smart' ? (
          <Section title={card.label}>
            <Button
              label="Hide"
              systemImage="eye.slash"
              onPress={() => card.onHide?.()}
            />
          </Section>
        ) : (
          <>
            <Button
              label="Unpin"
              systemImage="pin.slash"
              onPress={() => card.onUnpin?.()}
            />
            <Button
              label="Show List Info"
              systemImage="info.circle"
              onPress={() => card.onShowInfo?.()}
            />
            <Button
              label="Share List"
              systemImage="square.and.arrow.up"
              onPress={() => card.onShare?.()}
            />
            <Button
              label="Delete List"
              systemImage="trash"
              role="destructive"
              onPress={() => card.onDelete?.()}
            />
          </>
        )}
      </ContextMenu.Items>
      <ContextMenu.Trigger>
        <Button
          onPress={card.onPress}
          modifiers={[
            buttonStyle('plain'),
            frame({ maxWidth: Infinity }),
            contentShape(shapes.roundedRectangle({ cornerRadius: 16 }), [
              'interaction',
              'contextMenuPreview',
            ]),
          ]}
        >
          <VStack
            alignment="leading"
            modifiers={[
              padding({ horizontal: 13, top: 11, bottom: 10 }),
              frame({ height: 81 }),
              frame({ maxWidth: Infinity }),
              background(
                {
                  type: 'linearGradient',
                  colors: card.gradientColors,
                  startPoint: { x: 0.12, y: 0.0 },
                  endPoint: { x: 0.88, y: 1.0 },
                },
                shapes.roundedRectangle({ cornerRadius: 16 })
              ),
              clipShape('roundedRectangle', 16),
            ]}
          >
            <HStack>
              <Image
                systemName={card.symbolName}
                color="#FFFFFF"
                modifiers={[
                  font({
                    size: card.symbolName === 'checkmark' ? 26 : 28,
                    weight: 'semibold',
                  }),
                ]}
              />
              <Spacer />
              <Text
                modifiers={[
                  font({ size: 29, weight: 'bold', design: 'rounded' }),
                  foregroundStyle({ type: 'color', color: '#FFFFFF' }),
                ]}
              >
                {String(card.count)}
              </Text>
            </HStack>
            <Spacer />
            <Text
              modifiers={[
                font({ size: 17, weight: 'semibold' }),
                foregroundStyle({ type: 'color', color: '#FFFFFF' }),
              ]}
            >
              {card.label}
            </Text>
          </VStack>
        </Button>
      </ContextMenu.Trigger>
    </ContextMenu>
  );

  const renderEditTopRow = useCallback(
    ({ item }: { item: NativeEditTopItem }) => {
      const isSmart = item.kind === 'smart';
      return (
        <Button
          onPress={() => {
            if (isSmart) item.onToggle?.();
            else item.onShowInfo?.();
          }}
          modifiers={[buttonStyle('plain'), contentShape(shapes.rectangle())]}
        >
          <HStack spacing={16}>
            {isSmart ? (
              <Image
                systemName={item.enabled ? 'checkmark.circle.fill' : 'circle'}
                color={item.enabled ? p.blue : p.checkbox}
                modifiers={[font({ size: 22, weight: 'regular' })]}
              />
            ) : (
              <Image
                systemName="minus.circle.fill"
                color={p.danger}
                onPress={() => item.onUnpin?.()}
                modifiers={[font({ size: 22, weight: 'regular' })]}
              />
            )}
            <Image
              systemName={item.symbolName}
              color="#FFFFFF"
              modifiers={[
                font({
                  size: 17,
                  weight: item.symbolName === 'checkmark' ? 'bold' : 'semibold',
                }),
                frame({ width: 33, height: 33 }),
                background(item.badgeColor),
                clipShape('circle'),
              ]}
            />
            <Text
              modifiers={[
                font({ size: 17, weight: 'regular' }),
                foregroundStyle({ type: 'color', color: p.ink }),
              ]}
            >
              {item.label}
            </Text>
            <Spacer />
            {!isSmart ? (
              <Image
                systemName="info.circle"
                size={21}
                color={p.blue}
                onPress={() => item.onShowInfo?.()}
              />
            ) : null}
          </HStack>
        </Button>
      );
    },
    [p.blue, p.checkbox, p.danger, p.ink, shapes]
  );

  const renderListRow = useCallback(
    ({ item: list }: { item: ListItem }) => {
      const count = listCounts.get(list.id) ?? 0;
      const rowContent = (
        <HStack
          spacing={16}
          modifiers={[
            contentShape(shapes.rectangle()),
            onTapGesture(() =>
              editing
                ? callbacksRef.current.onShowInfo(list)
                : callbacksRef.current.onOpenList(list)
            ),
          ]}
        >
          <Image
            systemName={resolveIconName(list.icon, DEFAULT_LIST_ICON)}
            color="#FFFFFF"
            modifiers={[
              font({ size: 17, weight: 'semibold' }),
              frame({ width: 33, height: 33 }),
              background(list.color ?? p.blue),
              clipShape('circle'),
            ]}
          />
          <Text
            modifiers={[
              font({ size: 17, weight: 'regular' }),
              foregroundStyle({ type: 'color', color: p.ink }),
            ]}
          >
            {list.name}
          </Text>
          <Spacer />
          {editing ? (
            <Image
              systemName="info.circle"
              size={21}
              color={p.blue}
              onPress={() => callbacksRef.current.onShowInfo(list)}
            />
          ) : (
            <HStack spacing={10}>
              <Text
                modifiers={[
                  font({ size: 17, weight: 'regular' }),
                  foregroundStyle({
                    type: 'color',
                    color: p.scheme === 'light' ? '#8E8E93' : p.inkSecondary,
                  }),
                ]}
              >
                {String(count)}
              </Text>
              <Image
                systemName="chevron.right"
                color={p.scheme === 'light' ? '#C4C4C6' : p.inkTertiary}
                modifiers={[font({ size: 14, weight: 'semibold' })]}
              />
            </HStack>
          )}
        </HStack>
      );

      if (editing) {
        return rowContent;
      }

      return (
        <ContextMenu>
          <ContextMenu.Items>
            <Button
              label="Pin"
              systemImage="pin"
              onPress={() => callbacksRef.current.onPin(list)}
            />
            <Button
              label="Show List Info"
              systemImage="info.circle"
              onPress={() => callbacksRef.current.onShowInfo(list)}
            />
            <Button
              label="Share List"
              systemImage="square.and.arrow.up"
              onPress={() => callbacksRef.current.onShare(list)}
            />
            <Button
              label="Delete List"
              systemImage="trash"
              role="destructive"
              onPress={() => callbacksRef.current.onDelete(list)}
            />
          </ContextMenu.Items>
          <ContextMenu.Trigger>{rowContent}</ContextMenu.Trigger>
        </ContextMenu>
      );
    },
    [editing, listCounts, p.blue, p.ink, p.inkSecondary, p.inkTertiary, p.scheme, shapes]
  );

  const listModifiers = useMemo(
    () => [
      listStyle('insetGrouped'),
      listSectionSpacing(editing ? 18 : 12),
      scrollContentBackground('hidden'),
      scrollIndicators('hidden'),
      headerProminence('increased'),
      ...(editing ? [environment('editMode', 'active')] : []),
    ],
    [editing]
  );

  return (
    <Host style={{ flex: 1 }} colorScheme={p.scheme}>
      <List modifiers={listModifiers}>
        {editing ? (
          <Section
            modifiers={[listSectionMargins({ edges: 'top', length: 6 })]}
          >
            <List.ForEach
              data={editTopItems}
              keyExtractor={(item) => item.key}
              estimatedItemSize={44}
              onMove={handleTopMove}
            >
              {renderEditTopRow}
            </List.ForEach>
          </Section>
        ) : (
          <Section
            modifiers={[
              listSectionMargins({ edges: 'horizontal', length: 0 }),
              listSectionMargins({ edges: 'top', length: 0 }),
            ]}
            header={
              <VStack
                spacing={8}
                modifiers={[
                  padding({ horizontal: 16, top: 6, bottom: 6 }),
                  listRowInsets({ top: 0, leading: 0, bottom: 0, trailing: 0 }),
                ]}
              >
                {alarmTrayContent ? (
                  <RNHostView matchContents={{ vertical: true }}>
                    {alarmTrayContent}
                  </RNHostView>
                ) : null}
                {cardRows.map(([left, right]) => (
                  <HStack key={left.key} spacing={8}>
                    {renderTopCard(left)}
                    {right ? (
                      renderTopCard(right)
                    ) : (
                      <VStack
                        modifiers={[
                          frame({ height: 81 }),
                          frame({ maxWidth: Infinity }),
                        ]}
                      >
                        <Spacer />
                      </VStack>
                    )}
                  </HStack>
                ))}
              </VStack>
            }
          >
            {null}
          </Section>
        )}

        <Section
          header={
            <Text
              modifiers={[
                font({ size: 22, weight: 'bold' }),
                foregroundStyle({ type: 'color', color: p.ink }),
              ]}
            >
              My Lists
            </Text>
          }
        >
          {lists.length > 0 ? (
            <List.ForEach
              data={lists}
              keyExtractor={(item) => item.id}
              estimatedItemSize={44}
              onMove={handleMove}
              onDelete={handleDelete}
            >
              {renderListRow}
            </List.ForEach>
          ) : (
            <Button
              onPress={onNewList}
              modifiers={[buttonStyle('plain')]}
            >
              <HStack spacing={16}>
                <Image
                  systemName="plus"
                  color={p.blue}
                  modifiers={[
                    font({ size: 17, weight: 'semibold' }),
                    frame({ width: 33, height: 33 }),
                    background(p.blueSoft),
                    clipShape('circle'),
                  ]}
                />
                <Text
                  modifiers={[
                    font({ size: 17, weight: 'medium' }),
                    foregroundStyle({
                      type: 'color',
                      color: editing ? p.blue : p.inkSecondary,
                    }),
                  ]}
                >
                  {editing
                    ? totalListCount > 0
                      ? 'Add another list'
                      : 'Create your first list'
                    : 'New List'}
                </Text>
                <Spacer />
                {!editing ? (
                  <Image
                    systemName="chevron.right"
                    color={p.scheme === 'light' ? '#C4C4C6' : p.inkTertiary}
                    modifiers={[font({ size: 14, weight: 'semibold' })]}
                  />
                ) : null}
              </HStack>
            </Button>
          )}
        </Section>
      </List>
    </Host>
  );
}
