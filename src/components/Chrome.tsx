import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  ImageBackground,
  Keyboard,
  KeyboardAvoidingView,
  LayoutAnimation,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewProps,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTasks } from '../store/taskStore';
import { blueGradient, depth, type Palette, usePalette } from '../theme/theme';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

const grain = require('../../assets/textures/grain.png');

interface ScrollEnsureContextValue {
  ensureVisible: (node: React.ComponentRef<typeof View> | null) => void;
}

const ScrollEnsureContext = createContext<ScrollEnsureContextValue | null>(null);

export function useEnsureVisible() {
  return useContext(ScrollEnsureContext)?.ensureVisible;
}

/** ScrollView that keeps expanded inline task cards (including "More options") above the keyboard. */
export function TaskScrollView({
  children,
  contentContainerStyle,
  ...rest
}: ScrollViewProps) {
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const scrollYRef = useRef(0);
  const containerBottomRef = useRef(0);
  const containerRef = useRef<React.ComponentRef<typeof View>>(null);

  const ensureVisible = useCallback((node: React.ComponentRef<typeof View> | null) => {
    if (!node || !scrollRef.current || !containerRef.current) return;
    containerRef.current.measureInWindow((_cx, cy, _cw, ch) => {
      const visibleBottom = cy + ch;
      containerBottomRef.current = visibleBottom;
      node.measureInWindow((_nx, ny, _nw, nh) => {
        const cardBottom = ny + nh + 16;
        if (cardBottom > visibleBottom) {
          const delta = cardBottom - visibleBottom;
          scrollRef.current?.scrollTo({
            y: Math.max(0, scrollYRef.current + delta),
            animated: true,
          });
        } else if (ny < cy + 8) {
          const delta = cy + 8 - ny;
          scrollRef.current?.scrollTo({
            y: Math.max(0, scrollYRef.current - delta),
            animated: true,
          });
        }
      });
    });
  }, []);

  const ctx = React.useMemo(() => ({ ensureVisible }), [ensureVisible]);

  return (
    <ScrollEnsureContext.Provider value={ctx}>
      <View ref={containerRef} style={styles.flex} collapsable={false}>
        <ScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={(e) => {
            scrollYRef.current = e.nativeEvent.contentOffset.y;
            rest.onScroll?.(e);
          }}
          contentContainerStyle={[styles.defaultScroll, contentContainerStyle]}
          {...rest}
        >
          {children}
        </ScrollView>
      </View>
    </ScrollEnsureContext.Provider>
  );
}

/** Textured paper canvas with safe-area padding and the floating add button. */
export function Screen({
  children,
  fab = true,
  avoidKeyboard = true,
  onAdd,
}: {
  children: React.ReactNode;
  fab?: boolean;
  avoidKeyboard?: boolean;
  onAdd?: () => void;
}) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { expandedTaskId, setExpandedTaskId } = useTasks();
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const s1 = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const s2 = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
    return () => {
      s1.remove();
      s2.remove();
    };
  }, []);

  const dismissActive = () => {
    if (expandedTaskId) {
      Keyboard.dismiss();
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setExpandedTaskId(null);
    }
  };

  const inner = (
    <Pressable
      style={[styles.flex, { paddingTop: insets.top }]}
      onPress={dismissActive}
      accessible={false}
    >
      {children}
    </Pressable>
  );

  return (
    <ImageBackground
      source={grain}
      resizeMode="repeat"
      style={[styles.flex, { backgroundColor: p.canvas }]}
      imageStyle={{ opacity: p.grainOpacity }}
    >
      {avoidKeyboard ? (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {inner}
        </KeyboardAvoidingView>
      ) : (
        inner
      )}
      {fab && !keyboardVisible && (
        <View style={[styles.fabSlot, { bottom: insets.bottom + 18 }]}>
          <MagicPlus
            onPress={() => {
              dismissActive();
              if (onAdd) onAdd();
              else router.push('/new');
            }}
          />
        </View>
      )}
    </ImageBackground>
  );
}

export function MagicPlus({ onPress }: { onPress?: () => void }) {
  const p = usePalette();
  return (
    <Pressable
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        if (onPress) onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel="Add to-do"
      style={({ pressed }) => ({
        width: 58,
        height: 58,
        borderRadius: 29,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: p.blue,
        backgroundImage: blueGradient(p),
        boxShadow: depth(p).fab,
        transform: [{ scale: pressed ? 0.93 : 1 }],
      })}
    >
      <Ionicons name="add" size={34} color="#FFFFFF" />
    </Pressable>
  );
}

export function CircleButton({
  icon,
  onPress,
  label,
  size = 36,
  tint,
}: {
  icon: IconName;
  onPress: () => void;
  label: string;
  size?: number;
  tint?: string;
}) {
  const p = usePalette();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: p.circleButton,
        boxShadow: depth(p).circle,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Ionicons name={icon} size={Math.round(size * 0.52)} color={tint ?? p.ink} />
    </Pressable>
  );
}

export function ScreenHeader({
  title,
  icon,
  iconColor,
  subtitle,
  onMore,
  moreIcon = 'ellipsis-horizontal',
  back = true,
}: {
  title: string;
  icon?: IconName;
  iconColor?: string;
  subtitle?: string;
  onMore?: () => void;
  moreIcon?: IconName;
  back?: boolean;
}) {
  const p = usePalette();
  const s = makeHeaderStyles(p);
  return (
    <View>
      <View style={s.topBar}>
        {back ? (
          <CircleButton icon="chevron-back" label="Back" onPress={() => router.back()} />
        ) : (
          <View style={s.spacer} />
        )}
        {onMore ? (
          <CircleButton icon={moreIcon} label="More options" onPress={onMore} />
        ) : (
          <View style={s.spacer} />
        )}
      </View>
      <View style={s.titleRow}>
        {icon && <Ionicons name={icon} size={28} color={iconColor ?? p.ink} />}
        <Text style={s.title} accessibilityRole="header">
          {title}
        </Text>
      </View>
      {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

export function SectionHeading({
  title,
  icon,
  iconColor,
  color,
  trailing,
}: {
  title: string;
  icon?: IconName;
  iconColor?: string;
  color?: string;
  trailing?: React.ReactNode;
}) {
  const p = usePalette();
  return (
    <View
      style={{
        marginTop: 30,
        marginBottom: 6,
        marginHorizontal: 20,
        paddingBottom: 7,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: p.hairline,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
      }}
    >
      {icon && <Ionicons name={icon} size={17} color={iconColor ?? p.ink} />}
      <Text style={{ flex: 1, fontSize: 17, fontWeight: '700', color: color ?? p.ink }}>
        {title}
      </Text>
      {trailing}
    </View>
  );
}

function makeHeaderStyles(p: Palette) {
  return StyleSheet.create({
    topBar: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingTop: 6,
    },
    spacer: { width: 36, height: 36 },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 20,
      marginTop: 18,
    },
    title: {
      fontSize: 30,
      fontWeight: '700',
      letterSpacing: 0.2,
      color: p.ink,
    },
    subtitle: {
      paddingHorizontal: 20,
      marginTop: 4,
      fontSize: 15,
      color: p.inkTertiary,
    },
  });
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  defaultScroll: { flexGrow: 1, paddingBottom: 140 },
  fabSlot: { position: 'absolute', right: 20 },
});
