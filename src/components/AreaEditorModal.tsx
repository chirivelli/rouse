import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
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

import { type Palette, usePalette } from '../theme/theme';
import { AREA_COLORS, AREA_ICONS, AreaIcon, DEFAULT_AREA_ICON } from './AreaIcon';
import type { IconName } from './Chrome';

interface AreaEditorModalProps {
  visible: boolean;
  mode: 'create' | 'edit';
  initialName?: string;
  initialIcon?: string;
  initialColor?: string;
  onClose: () => void;
  onSave: (value: { name: string; icon: string; color: string }) => void;
}

export function AreaEditorModal({
  visible,
  mode,
  initialName = '',
  initialIcon,
  initialColor,
  onClose,
  onSave,
}: AreaEditorModalProps) {
  const p = usePalette();
  const s = useMemo(() => makeStyles(p), [p]);

  const [name, setName] = useState(initialName);
  const [icon, setIcon] = useState<string>(initialIcon || DEFAULT_AREA_ICON);
  const [color, setColor] = useState<string>(initialColor || AREA_COLORS[0]);

  useEffect(() => {
    if (visible) {
      setName(initialName);
      setIcon(initialIcon || DEFAULT_AREA_ICON);
      setColor(initialColor || AREA_COLORS[0]);
    }
  }, [visible, initialName, initialIcon, initialColor]);

  const canSave = name.trim().length > 0;

  const handleSave = () => {
    if (!canSave) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onSave({ name: name.trim(), icon, color });
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={s.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={s.header}>
          <Pressable onPress={onClose} hitSlop={10} style={s.headerBtn}>
            <Text style={s.cancelText}>Cancel</Text>
          </Pressable>
          <Text style={s.headerTitle}>
            {mode === 'create' ? 'New Area' : 'Customize Area'}
          </Text>
          <Pressable
            onPress={handleSave}
            disabled={!canSave}
            hitSlop={10}
            style={[s.headerBtn, s.headerBtnRight]}
          >
            <Text style={[s.saveText, !canSave && s.saveTextDisabled]}>
              {mode === 'create' ? 'Create' : 'Done'}
            </Text>
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={s.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Preview + Name card */}
          <View style={s.card}>
            <View style={s.previewWrap}>
              <View style={[s.previewHalo, { shadowColor: color }]}>
                <AreaIcon icon={icon} color={color} size={74} />
              </View>
            </View>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Area Name"
              placeholderTextColor={p.inkTertiary}
              style={s.nameInput}
              autoFocus={mode === 'create'}
              returnKeyType="done"
              onSubmitEditing={handleSave}
              clearButtonMode="while-editing"
            />
          </View>

          {/* Color swatches */}
          <View style={s.card}>
            <Text style={s.sectionLabel}>Color</Text>
            <View style={s.swatchGrid}>
              {AREA_COLORS.map((swatch) => {
                const selected = swatch === color;
                return (
                  <Pressable
                    key={swatch}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setColor(swatch);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    style={[
                      s.swatchRing,
                      selected && { borderColor: swatch },
                    ]}
                  >
                    <View style={[s.swatchDot, { backgroundColor: swatch }]} />
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Icon grid */}
          <View style={s.card}>
            <Text style={s.sectionLabel}>Icon</Text>
            <View style={s.iconGrid}>
              {AREA_ICONS.map((item) => {
                const selected = item === icon;
                return (
                  <Pressable
                    key={item}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setIcon(item);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    style={[
                      s.iconCell,
                      selected && {
                        backgroundColor: color,
                        borderColor: color,
                      },
                    ]}
                  >
                    <Ionicons
                      name={item as IconName}
                      size={22}
                      color={selected ? '#FFFFFF' : p.inkSecondary}
                    />
                  </Pressable>
                );
              })}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: p.canvas,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
      paddingTop: 16,
      paddingBottom: 14,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: p.hairline,
    },
    headerBtn: {
      minWidth: 64,
    },
    headerBtnRight: {
      alignItems: 'flex-end',
    },
    headerTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: p.ink,
    },
    cancelText: {
      fontSize: 16,
      color: p.inkSecondary,
    },
    saveText: {
      fontSize: 16,
      fontWeight: '700',
      color: p.blue,
    },
    saveTextDisabled: {
      opacity: 0.35,
    },
    scroll: {
      padding: 16,
      gap: 14,
      paddingBottom: 48,
    },
    card: {
      backgroundColor: p.card,
      borderRadius: 16,
      padding: 16,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.hairline,
    },
    previewWrap: {
      alignItems: 'center',
      paddingTop: 6,
      paddingBottom: 18,
    },
    previewHalo: {
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.35,
      shadowRadius: 16,
    },
    nameInput: {
      backgroundColor: p.sunken,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 13,
      fontSize: 18,
      fontWeight: '700',
      color: p.ink,
      textAlign: 'center',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.sunkenEdge,
    },
    sectionLabel: {
      fontSize: 13,
      fontWeight: '600',
      color: p.inkTertiary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      marginBottom: 12,
    },
    swatchGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      rowGap: 12,
    },
    swatchRing: {
      width: '16.6%',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 3,
      borderRadius: 24,
      borderWidth: 2,
      borderColor: 'transparent',
    },
    swatchDot: {
      width: 34,
      height: 34,
      borderRadius: 17,
    },
    iconGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
      justifyContent: 'space-between',
    },
    iconCell: {
      width: 46,
      height: 46,
      borderRadius: 23,
      backgroundColor: p.sunken,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.sunkenEdge,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
}
