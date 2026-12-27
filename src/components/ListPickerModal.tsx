import { requireOptionalNativeModule } from 'expo-modules-core';
import * as Haptics from 'expo-haptics';
import React from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { usePalette } from '../theme/theme';
import type { ListItem } from '../types/task';
import { AppIcon, resolveIconName } from './AppIcon';
import { DEFAULT_LIST_ICON, ListIcon } from './ListIcon';

const HAS_SWIFT_UI =
  Platform.OS === 'ios' && Boolean(requireOptionalNativeModule('ExpoUI'));

const SwiftUI = HAS_SWIFT_UI
  ? (require('@expo/ui/swift-ui') as typeof import('@expo/ui/swift-ui'))
  : null;
const SwiftUIModifiers = HAS_SWIFT_UI
  ? (require('@expo/ui/swift-ui/modifiers') as typeof import('@expo/ui/swift-ui/modifiers'))
  : null;

interface ListPickerModalProps {
  visible: boolean;
  lists: ListItem[];
  selectedListId: string | undefined;
  onSelect: (listId: string | undefined) => void;
  onClose: () => void;
}

export function ListPickerModal({
  visible,
  lists,
  selectedListId,
  onSelect,
  onClose,
}: ListPickerModalProps) {
  const p = usePalette();
  const isDark = p.scheme === 'dark';
  const accentBlue = isDark ? '#0A84FF' : '#007AFF';
  const bg = isDark ? '#1C1C1E' : '#F2F2F7';
  const primaryInk = isDark ? '#FFFFFF' : '#000000';
  const headerMuted = isDark ? '#98989F' : '#6E6E73';
  const backBtnBg = isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(60, 60, 67, 0.08)';
  const backBtnBorder = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(60, 60, 67, 0.1)';

  const handlePick = (listId: string | undefined) => {
    void Haptics.selectionAsync();
    onSelect(listId);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={[styles.container, { backgroundColor: bg }]}>
        {/* Header matching Apple Reminders List sheet */}
        <View style={[styles.header, { backgroundColor: bg }]}>
          <View style={styles.headerSide}>
            <Pressable
              onPress={() => {
                void Haptics.selectionAsync();
                onClose();
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Back"
              style={({ pressed }) => [
                styles.backBtn,
                { backgroundColor: backBtnBg, borderColor: backBtnBorder },
                pressed && { opacity: 0.65 },
              ]}
            >
              <AppIcon name="chevron.left" size={18} color={primaryInk} weight="semibold" />
            </Pressable>
          </View>
          <Text style={[styles.headerTitle, { color: primaryInk }]}>List</Text>
          <View style={styles.headerSide} />
        </View>

        {SwiftUI && SwiftUIModifiers ? (
          <SwiftUIListPicker
            colorScheme={p.scheme}
            primaryInk={primaryInk}
            headerMuted={headerMuted}
            accentBlue={accentBlue}
            lists={lists}
            selectedListId={selectedListId}
            onPick={handlePick}
          />
        ) : (
          <ScrollView contentContainerStyle={styles.fallbackScroll}>
            <Text style={[styles.sectionTitle, { color: headerMuted }]}>Move To</Text>
            <View
              style={[
                styles.fallbackCard,
                { backgroundColor: isDark ? '#2C2C2E' : '#FFFFFF' },
              ]}
            >
              <Pressable onPress={() => handlePick(undefined)} style={styles.fallbackRow}>
                <ListIcon icon="tray.fill" color={accentBlue} size={32} />
                <Text style={[styles.rowLabel, { color: primaryInk }]}>Inbox</Text>
                {selectedListId === undefined ? (
                  <AppIcon name="checkmark" size={17} color={accentBlue} weight="semibold" />
                ) : null}
              </Pressable>
              {lists.map((l) => {
                const selected = selectedListId === l.id;
                return (
                  <React.Fragment key={l.id}>
                    <View
                      style={[
                        styles.divider,
                        {
                          backgroundColor: isDark
                            ? 'rgba(255,255,255,0.09)'
                            : 'rgba(60,60,67,0.12)',
                        },
                      ]}
                    />
                    <Pressable onPress={() => handlePick(l.id)} style={styles.fallbackRow}>
                      <ListIcon
                        icon={resolveIconName(l.icon, DEFAULT_LIST_ICON)}
                        color={l.color ?? accentBlue}
                        size={32}
                      />
                      <Text style={[styles.rowLabel, { color: primaryInk }]}>{l.name}</Text>
                      {selected ? (
                        <AppIcon
                          name="checkmark"
                          size={17}
                          color={accentBlue}
                          weight="semibold"
                        />
                      ) : null}
                    </Pressable>
                  </React.Fragment>
                );
              })}
            </View>
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

function SwiftUIListPicker({
  colorScheme,
  primaryInk,
  headerMuted,
  accentBlue,
  lists,
  selectedListId,
  onPick,
}: {
  colorScheme: 'light' | 'dark';
  primaryInk: string;
  headerMuted: string;
  accentBlue: string;
  lists: ListItem[];
  selectedListId: string | undefined;
  onPick: (listId: string | undefined) => void;
}) {
  const { Host, HStack, Image, List, Section, Spacer, Text: SwiftUIText } = SwiftUI!;
  const {
    background,
    clipShape,
    contentShape,
    font,
    foregroundStyle,
    frame,
    headerProminence,
    listRowInsets,
    listSectionMargins,
    listStyle,
    onTapGesture,
    scrollContentBackground,
    shapes,
  } = SwiftUIModifiers!;

  const rowInsets = listRowInsets({ top: 10, bottom: 10, leading: 20, trailing: 20 });

  const renderRow = (
    key: string,
    label: string,
    iconName: string,
    badgeColor: string,
    selected: boolean,
    onPress: () => void
  ) => (
    <HStack
      key={key}
      spacing={14}
      modifiers={[rowInsets, contentShape(shapes.rectangle()), onTapGesture(onPress)]}
    >
      <HStack
        modifiers={[
          frame({ width: 32, height: 32, alignment: 'center' }),
          background(badgeColor),
          clipShape('circle'),
        ]}
      >
        <Image
          systemName={resolveIconName(iconName, DEFAULT_LIST_ICON)}
          color="#FFFFFF"
          modifiers={[font({ size: 15, weight: 'semibold' })]}
        />
      </HStack>
      <SwiftUIText
        modifiers={[
          font({ size: 17, weight: 'regular' }),
          foregroundStyle({ type: 'color', color: primaryInk }),
        ]}
      >
        {label}
      </SwiftUIText>
      <Spacer />
      {selected ? (
        <Image
          systemName="checkmark"
          color={accentBlue}
          modifiers={[font({ size: 16, weight: 'semibold' })]}
        />
      ) : null}
    </HStack>
  );

  return (
    <Host style={styles.flex} colorScheme={colorScheme}>
      <List modifiers={[listStyle('insetGrouped'), scrollContentBackground('hidden')]}>
        <Section
          modifiers={[
            headerProminence('increased'),
            listSectionMargins({ edges: 'top', length: 6 }),
          ]}
          header={
            <SwiftUIText
              modifiers={[
                font({ size: 17, weight: 'semibold' }),
                foregroundStyle({ type: 'color', color: headerMuted }),
              ]}
            >
              Move To
            </SwiftUIText>
          }
        >
          {renderRow(
            '__inbox__',
            'Inbox',
            'tray.fill',
            accentBlue,
            selectedListId === undefined,
            () => onPick(undefined)
          )}
          {lists.map((l) =>
            renderRow(
              l.id,
              l.name,
              l.icon ?? DEFAULT_LIST_ICON,
              l.color ?? accentBlue,
              selectedListId === l.id,
              () => onPick(l.id)
            )
          )}
        </Section>
      </List>
    </Host>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 10,
  },
  headerSide: {
    width: 44,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '600',
  },
  fallbackScroll: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 40,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '600',
    paddingHorizontal: 16,
  },
  fallbackCard: {
    borderRadius: 24,
    overflow: 'hidden',
  },
  fallbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 54,
    paddingHorizontal: 20,
    gap: 14,
  },
  rowLabel: {
    flex: 1,
    fontSize: 17,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 66,
  },
});
