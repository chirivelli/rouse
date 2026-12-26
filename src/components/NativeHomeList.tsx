import { requireOptionalNativeModule } from 'expo-modules-core';
import React, { useCallback, useMemo, useRef } from 'react';
import { Platform } from 'react-native';

import { usePalette } from '../theme/theme';
import type { ListItem } from '../types/task';
import { type IconName, resolveIconName } from './AppIcon';
import { DEFAULT_LIST_ICON } from './ListIcon';

export function isExpoUIAvailable(): boolean {
  return Platform.OS === 'ios' && Boolean(requireOptionalNativeModule('ExpoUI'));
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
  onUnpin?: () => void;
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
  lists: ListItem[];
  totalListCount: number;
  listCounts: Map<string, number>;
  editing: boolean;
  onOpenList: (list: ListItem) => void;
  onNewList: () => void;
  onPin: (list: ListItem) => void;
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
export function NativeHomeList({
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
    Group,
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
    listRowBackground,
    listRowInsets,
    listRowSeparator,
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
            contentShape(shapes.roundedRectangle({ cornerRadius: 20 }), [
              'interaction',
              'contextMenuPreview',
            ]),
          ]}
        >
          <VStack
            alignment="leading"
            modifiers={[
              padding({ horizontal: 14, top: 11, bottom: 11 }),
              frame({ height: 84 }),
              frame({ maxWidth: Infinity }),
              background(
                {
                  type: 'linearGradient',
                  colors: card.gradientColors,
                  startPoint: { x: 0.12, y: 0.0 },
                  endPoint: { x: 0.88, y: 1.0 },
                },
                shapes.roundedRectangle({ cornerRadius: 20 })
              ),
              clipShape('roundedRectangle', 20),
            ]}
          >
            <HStack>
              <Image
                systemName={card.symbolName}
                color="#FFFFFF"
                modifiers={[
                  font({
                    size: 25,
                    weight: card.symbolName === 'checkmark' ? 'bold' : 'semibold',
                  }),
                ]}
              />
              <Spacer />
              <Text
                modifiers={[
                  font({ size: 28, weight: 'bold', design: 'rounded' }),
                  foregroundStyle({ type: 'color', color: '#FFFFFF' }),
                ]}
              >
                {String(card.count)}
              </Text>
            </HStack>
            <Spacer />
            <Text
              modifiers={[
                font({ size: 16, weight: 'semibold' }),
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
          <HStack spacing={14} modifiers={[padding({ vertical: 2 })]}>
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
                  size: 15,
                  weight: item.symbolName === 'checkmark' ? 'bold' : 'semibold',
                }),
                frame({ width: 30, height: 30 }),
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
          spacing={14}
          modifiers={[
            padding({ vertical: 2 }),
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
            size={15}
            color="#FFFFFF"
            modifiers={[
              frame({ width: 30, height: 30 }),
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
            <>
              <Text
                modifiers={[
                  font({ size: 17 }),
                  foregroundStyle({ type: 'color', color: p.inkTertiary }),
                ]}
              >
                {String(count)}
              </Text>
              <Image
                systemName="chevron.right"
                size={13}
                color={p.inkTertiary}
              />
            </>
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
    [editing, listCounts, p.blue, p.ink, p.inkTertiary, shapes]
  );

  const listModifiers = useMemo(
    () => [
      listStyle('insetGrouped'),
      listSectionSpacing(15),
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
        <Section modifiers={[listSectionMargins({ edges: 'top', length: 0 })]}>
          {editing ? (
            <List.ForEach
              data={editTopItems}
              keyExtractor={(item) => item.key}
              estimatedItemSize={44}
              onMove={handleTopMove}
            >
              {renderEditTopRow}
            </List.ForEach>
          ) : (
            <Group
              modifiers={[
                listRowInsets({ top: 0, leading: 0, bottom: 0, trailing: 0 }),
                listRowBackground('clear'),
                listRowSeparator('hidden'),
              ]}
            >
              <VStack spacing={12}>
                {alarmTrayContent ? (
                  <RNHostView matchContents={{ vertical: true }}>
                    {alarmTrayContent}
                  </RNHostView>
                ) : null}
                {cardRows.map(([left, right]) => (
                  <HStack key={left.key} spacing={12}>
                    {renderTopCard(left)}
                    {right ? (
                      renderTopCard(right)
                    ) : (
                      <VStack
                        modifiers={[
                          frame({ height: 84 }),
                          frame({ maxWidth: Infinity }),
                        ]}
                      >
                        <Spacer />
                      </VStack>
                    )}
                  </HStack>
                ))}
              </VStack>
            </Group>
          )}
        </Section>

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
              <HStack spacing={14} modifiers={[padding({ vertical: 2 })]}>
                <Image
                  systemName="plus"
                  size={15}
                  color={p.blue}
                  modifiers={[
                    frame({ width: 30, height: 30 }),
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
                    size={13}
                    color={p.inkTertiary}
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
