import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  GestureDetector,
  usePanGesture,
} from 'react-native-gesture-handler';

import { usePalette } from '../theme/theme';
import { AppIcon } from './AppIcon';

// Lightweight coordinator so only one swipeable row stays open at a time,
// and scrolling or expanding a task closes any open row.
let activeRowId: string | null = null;
let activeRowClose: (() => void) | null = null;

export function closeActiveSwipeRow(exceptId?: string) {
  if (activeRowId && activeRowId !== exceptId) {
    const close = activeRowClose;
    activeRowId = null;
    activeRowClose = null;
    close?.();
  }
}

const PILL_COMPACT_WIDTH = 68;
const RIGHT_MARGIN = 16;
const PILL_TO_ROW_GAP = 10;
const OPEN_WIDTH = RIGHT_MARGIN + PILL_COMPACT_WIDTH + PILL_TO_ROW_GAP; // 94
const ICON_SIZE = 18;
const ICON_CENTER_PAD = (PILL_COMPACT_WIDTH - ICON_SIZE) / 2; // 25
const ICON_EXPANDED_PAD = 20;
const DISARM_HYSTERESIS = 18;
const SCREEN_WIDTH = Dimensions.get('window').width;

interface SwipeToDeleteRowProps {
  id: string;
  children: React.ReactNode;
  onDelete: () => void;
  disabled?: boolean;
  /** Horizontal inset matching the row's rounded surface (default 6 for Reminders rows). */
  surfaceInsetHorizontal?: number;
  surfaceBorderRadius?: number;
}

export function SwipeToDeleteRow({
  id,
  children,
  onDelete,
  disabled = false,
  surfaceInsetHorizontal = 6,
  surfaceBorderRadius = 22,
}: SwipeToDeleteRowProps) {
  const p = usePalette();
  const [isOpen, setIsOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [rowHeight, setRowHeight] = useState(0);

  const rowWidthRef = useRef(SCREEN_WIDTH);
  const rowHeightRef = useRef(0);
  const offsetXRef = useRef(0);
  const currentXRef = useRef(0);
  const armedRef = useRef(false);
  const pillSpringSettledRef = useRef(true);
  const deletingRef = useRef(false);
  const onDeleteRef = useRef(onDelete);
  onDeleteRef.current = onDelete;

  const translateX = useRef(new Animated.Value(0)).current;
  const pillWidth = useRef(new Animated.Value(PILL_COMPACT_WIDTH)).current;
  const fullSwipeProgress = useRef(new Animated.Value(0)).current;
  const collapseHeight = useRef(new Animated.Value(1)).current;
  const deleteOpacity = useRef(new Animated.Value(1)).current;

  const pillHeight = rowHeight > 0 && rowHeight < 54 ? 32 : 38;
  const deleteRed = p.scheme === 'dark' ? '#FF453A' : '#FF3B30';
  const swipeCardBg = p.scheme === 'dark' ? '#2C2C2E' : '#F2F2F7';

  const getFullSwipeThreshold = () => {
    const w = rowWidthRef.current || SCREEN_WIDTH;
    return Math.max(170, Math.min(230, w * 0.46));
  };

  const resetFullSwipeState = useCallback(
    (animate: boolean) => {
      armedRef.current = false;
      pillSpringSettledRef.current = true;
      if (animate) {
        Animated.parallel([
          Animated.spring(fullSwipeProgress, {
            toValue: 0,
            stiffness: 420,
            damping: 34,
            mass: 0.85,
            useNativeDriver: false,
          }),
          Animated.spring(pillWidth, {
            toValue: PILL_COMPACT_WIDTH,
            stiffness: 420,
            damping: 34,
            mass: 0.85,
            useNativeDriver: false,
          }),
        ]).start();
      } else {
        fullSwipeProgress.setValue(0);
        pillWidth.setValue(PILL_COMPACT_WIDTH);
      }
    },
    [fullSwipeProgress, pillWidth]
  );

  const close = useCallback(() => {
    if (deletingRef.current) return;
    offsetXRef.current = 0;
    currentXRef.current = 0;
    setIsOpen(false);
    if (activeRowId === id) {
      activeRowId = null;
      activeRowClose = null;
    }
    resetFullSwipeState(true);
    Animated.spring(translateX, {
      toValue: 0,
      stiffness: 380,
      damping: 34,
      mass: 0.9,
      useNativeDriver: true,
    }).start();
  }, [id, resetFullSwipeState, translateX]);

  const snapOpen = useCallback(() => {
    if (deletingRef.current) return;
    offsetXRef.current = -OPEN_WIDTH;
    currentXRef.current = -OPEN_WIDTH;
    setIsOpen(true);
    activeRowId = id;
    activeRowClose = close;
    resetFullSwipeState(true);
    Animated.spring(translateX, {
      toValue: -OPEN_WIDTH,
      stiffness: 380,
      damping: 34,
      mass: 0.9,
      useNativeDriver: true,
    }).start();
  }, [close, id, resetFullSwipeState, translateX]);

  const triggerDelete = useCallback(
    (fromFullSwipe: boolean) => {
      if (deletingRef.current) return;
      deletingRef.current = true;
      setIsDeleting(true);
      setIsOpen(false);
      if (activeRowId === id) {
        activeRowId = null;
        activeRowClose = null;
      }

      if (!fromFullSwipe) {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }

      const w = rowWidthRef.current || SCREEN_WIDTH;
      const measuredH = rowHeightRef.current || 56;
      collapseHeight.setValue(measuredH);

      Animated.parallel([
        Animated.timing(translateX, {
          toValue: -w - 24,
          duration: 210,
          useNativeDriver: true,
        }),
        Animated.timing(pillWidth, {
          toValue: w - RIGHT_MARGIN * 2,
          duration: 180,
          useNativeDriver: false,
        }),
        Animated.timing(fullSwipeProgress, {
          toValue: 1,
          duration: 140,
          useNativeDriver: false,
        }),
        Animated.timing(deleteOpacity, {
          toValue: 0,
          duration: 200,
          delay: 40,
          useNativeDriver: false,
        }),
        Animated.timing(collapseHeight, {
          toValue: 0,
          duration: 220,
          delay: 40,
          useNativeDriver: false,
        }),
      ]).start(() => {
        onDeleteRef.current();
      });
    },
    [collapseHeight, deleteOpacity, fullSwipeProgress, id, pillWidth, translateX]
  );

  // Close if disabled becomes true (e.g., row expands or begins drag-to-reorder)
  useEffect(() => {
    if (disabled && (isOpen || offsetXRef.current !== 0)) {
      close();
    }
  }, [disabled, isOpen, close]);

  useEffect(() => {
    return () => {
      if (activeRowId === id) {
        activeRowId = null;
        activeRowClose = null;
      }
    };
  }, [id]);

  const panGesture = usePanGesture({
    enabled: !disabled && !isDeleting,
    disableReanimated: true,
    activeOffsetX: [-12, 12],
    failOffsetY: [-10, 10],
    onActivate: () => {
      closeActiveSwipeRow(id);
      translateX.stopAnimation((val) => {
        offsetXRef.current = val;
        currentXRef.current = val;
      });
    },
    onUpdate: (e) => {
      if (deletingRef.current) return;
      const rawX = offsetXRef.current + e.translationX;
      // Clamp right swipe at 0 so row doesn't detach to the right
      const nextX = rawX > 0 ? 0 : rawX;
      currentXRef.current = nextX;
      translateX.setValue(nextX);

      const threshold = getFullSwipeThreshold();
      const absX = -nextX;
      const targetExpandedWidth = Math.max(
        PILL_COMPACT_WIDTH,
        absX - RIGHT_MARGIN - PILL_TO_ROW_GAP
      );

      if (!armedRef.current && absX >= threshold) {
        armedRef.current = true;
        pillSpringSettledRef.current = false;
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

        Animated.parallel([
          Animated.spring(fullSwipeProgress, {
            toValue: 1,
            stiffness: 420,
            damping: 32,
            mass: 0.8,
            useNativeDriver: false,
          }),
          Animated.spring(pillWidth, {
            toValue: targetExpandedWidth,
            stiffness: 420,
            damping: 32,
            mass: 0.8,
            useNativeDriver: false,
          }),
        ]).start(({ finished }) => {
          if (finished && armedRef.current) {
            pillSpringSettledRef.current = true;
          }
        });
      } else if (armedRef.current && absX < threshold - DISARM_HYSTERESIS) {
        armedRef.current = false;
        pillSpringSettledRef.current = false;
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

        Animated.parallel([
          Animated.spring(fullSwipeProgress, {
            toValue: 0,
            stiffness: 420,
            damping: 32,
            mass: 0.8,
            useNativeDriver: false,
          }),
          Animated.spring(pillWidth, {
            toValue: PILL_COMPACT_WIDTH,
            stiffness: 420,
            damping: 32,
            mass: 0.8,
            useNativeDriver: false,
          }),
        ]).start(({ finished }) => {
          if (finished) {
            pillSpringSettledRef.current = true;
          }
        });
      } else if (armedRef.current && pillSpringSettledRef.current) {
        pillWidth.setValue(targetExpandedWidth);
      }
    },
    onDeactivate: (e) => {
      if (deletingRef.current) return;
      const absX = -currentXRef.current;

      if (armedRef.current) {
        triggerDelete(true);
        return;
      }

      const fastSwipeLeft = e.velocityX < -550 && absX > 28;
      const fastSwipeRight = e.velocityX > 450;

      if (!fastSwipeRight && (fastSwipeLeft || absX >= OPEN_WIDTH * 0.45)) {
        snapOpen();
      } else {
        close();
      }
    },
  });

  const surfaceOpacity = useMemo(
    () =>
      translateX.interpolate({
        inputRange: [-24, -4, 0],
        outputRange: [1, 0.25, 0],
        extrapolate: 'clamp',
      }),
    [translateX]
  );

  const actionRevealOpacity = useMemo(
    () =>
      translateX.interpolate({
        inputRange: [-64, -18, 0],
        outputRange: [1, 0.25, 0],
        extrapolate: 'clamp',
      }),
    [translateX]
  );

  const actionRevealScale = useMemo(
    () =>
      translateX.interpolate({
        inputRange: [-OPEN_WIDTH, -24, 0],
        outputRange: [1, 0.72, 0.55],
        extrapolate: 'clamp',
      }),
    [translateX]
  );

  const labelOpacity = useMemo(
    () =>
      fullSwipeProgress.interpolate({
        inputRange: [0, 0.45, 1],
        outputRange: [1, 0, 0],
      }),
    [fullSwipeProgress]
  );

  const iconPadLeft = useMemo(
    () =>
      fullSwipeProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [ICON_CENTER_PAD, ICON_EXPANDED_PAD],
      }),
    [fullSwipeProgress]
  );

  return (
    <Animated.View
      style={[
        styles.clipWrap,
        isDeleting
          ? {
              overflow: 'hidden' as const,
              height: collapseHeight,
              opacity: deleteOpacity,
            }
          : null,
      ]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width > 0) rowWidthRef.current = width;
        if (!deletingRef.current && height > 0) {
          rowHeightRef.current = height;
          if (Math.abs(height - rowHeight) > 2) {
            setRowHeight(height);
          }
        }
      }}
    >
      {/* Trailing Reminders-style Delete pill */}
      <Animated.View
        pointerEvents={isOpen && !isDeleting ? 'auto' : 'none'}
        style={[
          styles.actionsLayer,
          {
            opacity: actionRevealOpacity,
            transform: [{ scale: actionRevealScale }],
          },
        ]}
      >
        <View style={styles.deleteColumn}>
          <Pressable
            onPress={() => triggerDelete(false)}
            accessibilityRole="button"
            accessibilityLabel="Delete reminder"
            style={({ pressed }) => [pressed && { opacity: 0.8 }]}
          >
            <Animated.View
              style={[
                styles.deletePill,
                {
                  width: pillWidth,
                  height: pillHeight,
                  backgroundColor: deleteRed,
                  paddingLeft: iconPadLeft,
                },
              ]}
            >
              <AppIcon
                name="trash.fill"
                size={ICON_SIZE}
                color="#FFFFFF"
                weight="medium"
              />
            </Animated.View>
          </Pressable>

          <Animated.Text
            pointerEvents="none"
            style={[styles.deleteLabel, { opacity: labelOpacity }]}
          >
            Delete
          </Animated.Text>
        </View>
      </Animated.View>

      {/* Foreground row */}
      <GestureDetector gesture={panGesture}>
        <Animated.View
          style={{
            transform: [{ translateX }],
          }}
        >
          {/* Subtle rounded card background that appears while swiping (matching iOS 26 Reminders) */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.swipeSurface,
              {
                left: surfaceInsetHorizontal,
                right: surfaceInsetHorizontal,
                borderRadius: surfaceBorderRadius,
                backgroundColor: swipeCardBg,
                opacity: surfaceOpacity,
              },
            ]}
          />

          {children}

          {/* Tapping the swiped-open row closes it instead of expanding inline edit */}
          {isOpen && !isDeleting ? (
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={close}
              accessibilityRole="button"
              accessibilityLabel="Close swipe actions"
            />
          ) : null}
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clipWrap: {
    position: 'relative',
  },
  actionsLayer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: RIGHT_MARGIN,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  deleteColumn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  deletePill: {
    borderRadius: 999,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  deleteLabel: {
    marginTop: 3,
    fontSize: 12,
    lineHeight: 14,
    fontWeight: '500',
    color: '#8E8E93',
    textAlign: 'center',
    width: PILL_COMPACT_WIDTH,
    alignSelf: 'flex-end',
  },
  swipeSurface: {
    position: 'absolute',
    top: 0,
    bottom: 0,
  },
});
