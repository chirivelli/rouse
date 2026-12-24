import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  ActionSheetIOS,
  Alert,
  Animated,
  Dimensions,
  ImageBackground,
  Keyboard,
  KeyboardAvoidingView,
  LayoutAnimation,
  PanResponder,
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
import { QuickAddModal } from './QuickAddModal';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

const grain = require('../../assets/textures/grain.png');

interface ScrollEnsureContextValue {
  ensureVisible: (node: React.ComponentRef<typeof View> | null) => void;
}

const ScrollEnsureContext = createContext<ScrollEnsureContextValue | null>(null);

export function useEnsureVisible() {
  return useContext(ScrollEnsureContext)?.ensureVisible;
}

interface DropRowRegistration {
  id: string;
  kind?: 'task' | 'heading';
  getNode: () => React.ComponentRef<typeof View> | null;
  headingId?: string;
  shiftY: Animated.Value;
}

interface DropRegistryContextValue {
  registerRow: (reg: DropRowRegistration) => () => void;
}

const DropRegistryContext = createContext<DropRegistryContextValue | null>(null);

export function useDropRowRegistration(
  id: string,
  nodeRef: React.RefObject<React.ComponentRef<typeof View> | null>,
  headingId?: string
): Animated.Value {
  const ctx = useContext(DropRegistryContext);
  const shiftY = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!ctx) return;
    return ctx.registerRow({
      id,
      kind: 'task',
      getNode: () => nodeRef.current,
      headingId,
      shiftY,
    });
  }, [ctx, id, nodeRef, headingId, shiftY]);
  return shiftY;
}

export function useDropHeadingRegistration(
  headingId: string,
  nodeRef: React.RefObject<React.ComponentRef<typeof View> | null>
): Animated.Value {
  const ctx = useContext(DropRegistryContext);
  const shiftY = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!ctx) return;
    return ctx.registerRow({
      id: `heading:${headingId}`,
      kind: 'heading',
      getNode: () => nodeRef.current,
      headingId,
      shiftY,
    });
  }, [ctx, headingId, nodeRef, shiftY]);
  return shiftY;
}

/** ScrollView that keeps expanded inline task cards (including "More options") above the keyboard. */
export function TaskScrollView({
  children,
  contentContainerStyle,
  ...rest
}: ScrollViewProps) {
  const { expandedTaskId, setExpandedTaskId } = useTasks();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const scrollYRef = useRef(0);
  const containerBottomRef = useRef(0);
  const containerRef = useRef<React.ComponentRef<typeof View>>(null);

  const dismissActive = useCallback(() => {
    if (expandedTaskId) {
      Keyboard.dismiss();
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setExpandedTaskId(null);
    }
  }, [expandedTaskId, setExpandedTaskId]);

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
          <Pressable
            style={styles.flex}
            onPress={dismissActive}
            accessible={false}
          >
            {children}
          </Pressable>
        </ScrollView>
      </View>
    </ScrollEnsureContext.Provider>
  );
}

interface MeasuredRow {
  id: string;
  kind: 'task' | 'heading';
  top: number;
  bottom: number;
  midY: number;
  headingId?: string;
  shiftY: Animated.Value;
}

const DROP_SLOT_SHIFT = 46;

interface DropSlot {
  lineY: number;
  insertBeforeTaskId?: string;
  insertAfterTaskId?: string;
  headingId?: string;
}

/** Textured paper canvas with safe-area padding and the draggable Magic Plus button. */
export function Screen({
  children,
  fab = true,
  avoidKeyboard = true,
  onAdd,
  dropDefaults,
}: {
  children: React.ReactNode;
  fab?: boolean;
  avoidKeyboard?: boolean;
  onAdd?: () => void;
  dropDefaults?: {
    projectId?: string;
    areaId?: string;
    dueAt?: number;
  };
}) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { expandedTaskId, setExpandedTaskId, startDraftTask } = useTasks();
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  // Drop target registry for positional Magic Plus drag-and-drop
  const registeredRowsRef = useRef<Map<string, DropRowRegistration>>(new Map());
  const measuredRowsRef = useRef<MeasuredRow[]>([]);

  const registerRow = useCallback((reg: DropRowRegistration) => {
    registeredRowsRef.current.set(reg.id, reg);
    return () => {
      registeredRowsRef.current.delete(reg.id);
    };
  }, []);

  const dropRegistryCtx = React.useMemo(() => ({ registerRow }), [registerRow]);

  const measureRegisteredRows = useCallback(() => {
    const entries = [...registeredRowsRef.current.values()];
    if (entries.length === 0) {
      measuredRowsRef.current = [];
      return;
    }
    const results: MeasuredRow[] = [];
    let pending = entries.length;
    entries.forEach((entry) => {
      const node = entry.getNode();
      if (!node) {
        pending -= 1;
        if (pending === 0) {
          measuredRowsRef.current = results.sort((a, b) => a.top - b.top);
        }
        return;
      }
      node.measureInWindow((_x, y, _w, h) => {
        if (h > 0) {
          results.push({
            id: entry.id,
            kind: entry.kind ?? 'task',
            top: y,
            bottom: y + h,
            midY: y + h / 2,
            headingId: entry.headingId,
            shiftY: entry.shiftY,
          });
        }
        pending -= 1;
        if (pending === 0) {
          measuredRowsRef.current = results.sort((a, b) => a.top - b.top);
        }
      });
    });
  }, []);

  // Pure Animated.Values for 120fps zero-rerender Magic Plus dragging
  const hoverTargetRef = useRef<'none' | 'inbox' | 'cancel'>('none');
  const dropSlotRef = useRef<DropSlot | null>(null);
  const draggingRef = useRef(false);
  const hasLeftOriginRef = useRef(false);
  const onAddRef = useRef(onAdd);
  onAddRef.current = onAdd;
  const dropDefaultsRef = useRef(dropDefaults);
  dropDefaultsRef.current = dropDefaults;
  const insetsBottomRef = useRef(insets.bottom);
  insetsBottomRef.current = insets.bottom;

  const fabPan = useRef(new Animated.ValueXY()).current;
  const fabScale = useRef(new Animated.Value(1)).current;
  const targetsAnim = useRef(new Animated.Value(0)).current;
  const inboxExpandAnim = useRef(new Animated.Value(0)).current;
  const cancelHoverAnim = useRef(new Animated.Value(0)).current;
  const slotYAnim = useRef(new Animated.Value(0)).current;
  const slotVisibleAnim = useRef(new Animated.Value(0)).current;
  const hasSlotPosRef = useRef(false);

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

  const dismissActive = useCallback(() => {
    if (expandedTaskId) {
      Keyboard.dismiss();
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setExpandedTaskId(null);
    }
  }, [expandedTaskId, setExpandedTaskId]);

  const dismissActiveRef = useRef(dismissActive);
  dismissActiveRef.current = dismissActive;

  const shiftRowsForSplitIndex = useCallback((splitIdx: number | null) => {
    const rows = measuredRowsRef.current;
    for (let i = 0; i < rows.length; i += 1) {
      const targetShift = splitIdx !== null && i >= splitIdx ? DROP_SLOT_SHIFT : 0;
      Animated.spring(rows[i].shiftY, {
        toValue: targetShift,
        damping: 24,
        stiffness: 300,
        useNativeDriver: true,
      }).start();
    }
  }, []);

  const resetDragVisuals = useCallback(
    (immediateFabReset = false) => {
      draggingRef.current = false;
      hasLeftOriginRef.current = false;
      hoverTargetRef.current = 'none';
      dropSlotRef.current = null;
      hasSlotPosRef.current = false;

      shiftRowsForSplitIndex(null);

      fabPan.stopAnimation();
      fabScale.stopAnimation();
      targetsAnim.stopAnimation();
      inboxExpandAnim.stopAnimation();
      cancelHoverAnim.stopAnimation();
      slotVisibleAnim.stopAnimation();

      if (immediateFabReset) {
        fabPan.setValue({ x: 0, y: 0 });
        fabScale.setValue(1);
      }

      Animated.parallel(
        [
          ...(immediateFabReset
            ? []
            : [
                Animated.spring(fabPan, {
                  toValue: { x: 0, y: 0 },
                  damping: 22,
                  stiffness: 260,
                  useNativeDriver: true,
                }),
                Animated.spring(fabScale, {
                  toValue: 1,
                  damping: 20,
                  stiffness: 280,
                  useNativeDriver: true,
                }),
              ]),
          Animated.timing(targetsAnim, {
            toValue: 0,
            duration: 180,
            useNativeDriver: true,
          }),
          Animated.spring(inboxExpandAnim, {
            toValue: 0,
            damping: 22,
            stiffness: 240,
            useNativeDriver: true,
          }),
          Animated.spring(cancelHoverAnim, {
            toValue: 0,
            damping: 22,
            stiffness: 240,
            useNativeDriver: true,
          }),
          Animated.timing(slotVisibleAnim, {
            toValue: 0,
            duration: 140,
            useNativeDriver: true,
          }),
        ],
        { stopTogether: false }
      ).start();
    },
    [
      shiftRowsForSplitIndex,
      fabPan,
      fabScale,
      targetsAnim,
      inboxExpandAnim,
      cancelHoverAnim,
      slotVisibleAnim,
    ]
  );

  // Guarantee FAB always returns to resting position when remounted after keyboard/expanded task closes
  useEffect(() => {
    if (!expandedTaskId && !keyboardVisible && !draggingRef.current) {
      fabPan.stopAnimation();
      fabScale.stopAnimation();
      fabPan.setValue({ x: 0, y: 0 });
      fabScale.setValue(1);
    }
  }, [expandedTaskId, keyboardVisible, fabPan, fabScale]);

  const panLogicRef = useRef({
    onGrant: () => {},
    onMove: (_dx: number, _dy: number, _moveX: number, _moveY: number) => {},
    onRelease: () => {},
    onTerminate: () => {},
  });

  panLogicRef.current = {
    onGrant: () => {
      draggingRef.current = false;
      hasLeftOriginRef.current = false;
      hoverTargetRef.current = 'none';
      dropSlotRef.current = null;
      hasSlotPosRef.current = false;
      Animated.spring(fabScale, {
        toValue: 0.94,
        damping: 20,
        stiffness: 320,
        useNativeDriver: true,
      }).start();
    },
    onMove: (dx: number, dy: number, moveX: number, moveY: number) => {
      const dist = Math.hypot(dx, dy);
      if (!draggingRef.current && dist > 8) {
        draggingRef.current = true;
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        measureRegisteredRows();
        Animated.parallel(
          [
            Animated.spring(fabScale, {
              toValue: 1.06,
              damping: 18,
              stiffness: 280,
              useNativeDriver: true,
            }),
            Animated.spring(targetsAnim, {
              toValue: 1,
              damping: 20,
              stiffness: 260,
              useNativeDriver: true,
            }),
          ],
          { stopTogether: false }
        ).start();
      }

      if (!draggingRef.current) return;

      fabPan.setValue({ x: dx, y: dy });

      const { width: screenW, height: screenH } = Dimensions.get('window');
      const bottomY = screenH - (insetsBottomRef.current + 18) - 29;
      const inboxX = 20 + 26;
      const cancelX = screenW - 20 - 29;

      const distInbox = Math.hypot(moveX - inboxX, moveY - bottomY);
      const distCancel = Math.hypot(moveX - cancelX, moveY - bottomY);

      if (!hasLeftOriginRef.current && distCancel > 42) {
        hasLeftOriginRef.current = true;
      }

      // Generous hysteresis when already inside an expanded dome
      const inboxThreshold = hoverTargetRef.current === 'inbox' ? 115 : 68;
      const cancelThreshold = hoverTargetRef.current === 'cancel' ? 115 : 68;
      let nextHover: 'none' | 'inbox' | 'cancel' = 'none';
      if (distInbox < inboxThreshold) {
        nextHover = 'inbox';
      } else if (hasLeftOriginRef.current && distCancel < cancelThreshold) {
        nextHover = 'cancel';
      }

      if (nextHover !== hoverTargetRef.current) {
        const prevHover = hoverTargetRef.current;
        hoverTargetRef.current = nextHover;

        if (nextHover === 'inbox') {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          inboxExpandAnim.stopAnimation();
          Animated.spring(inboxExpandAnim, {
            toValue: 1,
            damping: 20,
            stiffness: 220,
            useNativeDriver: true,
          }).start();
        } else if (prevHover === 'inbox') {
          inboxExpandAnim.stopAnimation();
          Animated.spring(inboxExpandAnim, {
            toValue: 0,
            damping: 22,
            stiffness: 240,
            useNativeDriver: true,
          }).start();
        }

        if (nextHover === 'cancel') {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          cancelHoverAnim.stopAnimation();
          Animated.spring(cancelHoverAnim, {
            toValue: 1,
            damping: 20,
            stiffness: 220,
            useNativeDriver: true,
          }).start();
        } else if (prevHover === 'cancel') {
          cancelHoverAnim.stopAnimation();
          Animated.spring(cancelHoverAnim, {
            toValue: 0,
            damping: 22,
            stiffness: 240,
            useNativeDriver: true,
          }).start();
        }
      }

      if (nextHover !== 'none') {
        if (dropSlotRef.current !== null) {
          dropSlotRef.current = null;
          hasSlotPosRef.current = false;
          shiftRowsForSplitIndex(null);
          Animated.timing(slotVisibleAnim, {
            toValue: 0,
            duration: 120,
            useNativeDriver: true,
          }).start();
        }
        return;
      }

      const rows = measuredRowsRef.current;
      if (rows.length > 0) {
        const idx = rows.findIndex((r) => moveY < r.midY);
        let nextSlot: DropSlot;

        if (idx === -1) {
          const last = rows[rows.length - 1];
          nextSlot =
            last.kind === 'heading'
              ? {
                  lineY: last.bottom + 4,
                  headingId: last.headingId,
                }
              : {
                  lineY: last.bottom + 4,
                  insertAfterTaskId: last.id,
                  headingId: last.headingId,
                };
        } else {
          const targetRow = rows[idx];
          if (targetRow.kind === 'heading') {
            const prev = idx > 0 ? rows[idx - 1] : undefined;
            if (prev?.kind === 'heading') {
              nextSlot = {
                lineY: targetRow.top + 2,
                headingId: prev.headingId,
              };
            } else if (prev?.kind === 'task') {
              nextSlot = {
                lineY: targetRow.top + 2,
                insertAfterTaskId: prev.id,
                headingId: prev.headingId,
              };
            } else {
              nextSlot = {
                lineY: targetRow.top + 2,
                headingId: undefined,
              };
            }
          } else {
            nextSlot = {
              lineY: targetRow.top + 2,
              insertBeforeTaskId: targetRow.id,
              headingId: targetRow.headingId,
            };
          }
        }

        const changed =
          dropSlotRef.current?.insertBeforeTaskId !== nextSlot.insertBeforeTaskId ||
          dropSlotRef.current?.insertAfterTaskId !== nextSlot.insertAfterTaskId ||
          dropSlotRef.current?.headingId !== nextSlot.headingId;

        if (changed) {
          shiftRowsForSplitIndex(idx === -1 ? null : idx);
          if (hasSlotPosRef.current) {
            void Haptics.selectionAsync();
            Animated.spring(slotYAnim, {
              toValue: nextSlot.lineY,
              damping: 24,
              stiffness: 320,
              useNativeDriver: true,
            }).start();
          } else {
            hasSlotPosRef.current = true;
            slotYAnim.setValue(nextSlot.lineY);
            Animated.timing(slotVisibleAnim, {
              toValue: 1,
              duration: 140,
              useNativeDriver: true,
            }).start();
          }
        }
        dropSlotRef.current = nextSlot;
      }
    },
    onRelease: () => {
      const wasDragging = draggingRef.current;
      const leftOrigin = hasLeftOriginRef.current;
      const target = hoverTargetRef.current;
      const slot = dropSlotRef.current;

      if (!wasDragging) {
        resetDragVisuals(false);
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        dismissActiveRef.current();
        if (onAddRef.current) onAddRef.current();
        else setQuickAddOpen(true);
        return;
      }

      if (target === 'cancel' || !leftOrigin) {
        resetDragVisuals(false);
        return;
      }

      if (target === 'inbox') {
        resetDragVisuals(true);
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        dismissActiveRef.current();
        setQuickAddOpen(true);
        return;
      }

      // Released over the list -> reset FAB immediately before unmounting for the new draft card
      resetDragVisuals(true);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      dismissActiveRef.current();
      if (slot) {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        void startDraftTask({
          ...dropDefaultsRef.current,
          insertBeforeTaskId: slot.insertBeforeTaskId,
          insertAfterTaskId: slot.insertAfterTaskId,
          headingId: slot.headingId,
        });
      } else if (onAddRef.current) {
        onAddRef.current();
      } else {
        setQuickAddOpen(true);
      }
    },
    onTerminate: () => {
      resetDragVisuals();
    },
  };

  const panResponder = React.useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => panLogicRef.current.onGrant(),
        onPanResponderMove: (_evt, g) =>
          panLogicRef.current.onMove(g.dx, g.dy, g.moveX, g.moveY),
        onPanResponderRelease: () => panLogicRef.current.onRelease(),
        onPanResponderTerminate: () => panLogicRef.current.onTerminate(),
      }),
    []
  );

  const inner = (
    <DropRegistryContext.Provider value={dropRegistryCtx}>
      <Pressable
        style={[styles.flex, { paddingTop: insets.top }]}
        onPress={dismissActive}
        accessible={false}
      >
        {children}
      </Pressable>
    </DropRegistryContext.Provider>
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
          {expandedTaskId ? (
            <ExpandedTaskActionBar bottomOffset={keyboardVisible ? 10 : insets.bottom + 18} />
          ) : null}
        </KeyboardAvoidingView>
      ) : (
        <>
          {inner}
          {expandedTaskId ? (
            <ExpandedTaskActionBar bottomOffset={insets.bottom + 18} />
          ) : null}
        </>
      )}

      {/* Soft rounded Things 3 insertion slot pill while dragging over a list */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.dropSlotPill,
          {
            backgroundColor:
              p.scheme === 'dark'
                ? 'rgba(255,255,255,0.08)'
                : 'rgba(17,27,45,0.07)',
            opacity: slotVisibleAnim,
            transform: [{ translateY: slotYAnim }],
          },
        ]}
      />

      {/* Expanding dark "Add to Inbox" dome (Things 3 reference) */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.inboxDome,
          {
            bottom: insets.bottom - 90,
            backgroundColor:
              p.scheme === 'dark' ? '#363C4A' : '#4A515E',
            opacity: inboxExpandAnim,
            transform: [
              {
                scale: inboxExpandAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.22, 1],
                }),
              },
            ],
          },
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.inboxDomeLabelWrap,
          {
            bottom: insets.bottom + 94,
            opacity: inboxExpandAnim,
            transform: [
              {
                translateY: inboxExpandAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [12, 0],
                }),
              },
            ],
          },
        ]}
      >
        <Text style={styles.inboxDomeLabel}>{'Add to\nInbox'}</Text>
      </Animated.View>

      {/* Bottom-left compact Inbox circle (fades out as dome blooms) */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.inboxTargetSlot,
          {
            bottom: insets.bottom + 21,
            opacity: Animated.multiply(
              targetsAnim,
              inboxExpandAnim.interpolate({
                inputRange: [0, 0.5, 1],
                outputRange: [1, 0, 0],
              })
            ),
            transform: [
              {
                scale: targetsAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.5, 1],
                }),
              },
            ],
          },
        ]}
      >
        <View
          style={[
            styles.dropTargetCircle,
            {
              backgroundColor:
                p.scheme === 'dark' ? '#3A4150' : '#4A515E',
            },
          ]}
        >
          <Ionicons name="file-tray-outline" size={22} color="#FFFFFF" />
        </View>
      </Animated.View>

      {/* Expanding dark "Cancel" dome (mirrors Add to Inbox dome on bottom-right) */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.cancelDome,
          {
            bottom: insets.bottom - 90,
            backgroundColor:
              p.scheme === 'dark' ? '#363C4A' : '#4A515E',
            opacity: cancelHoverAnim,
            transform: [
              {
                scale: cancelHoverAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.22, 1],
                }),
              },
            ],
          },
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.cancelDomeLabelWrap,
          {
            bottom: insets.bottom + 94,
            opacity: cancelHoverAnim,
            transform: [
              {
                translateY: cancelHoverAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [12, 0],
                }),
              },
            ],
          },
        ]}
      >
        <Text style={styles.cancelDomeLabel}>Cancel</Text>
      </Animated.View>

      {/* Bottom-right compact Cancel X circle (fades out as cancel dome blooms) */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.cancelTargetSlot,
          {
            bottom: insets.bottom + 25,
            opacity: Animated.multiply(
              targetsAnim,
              cancelHoverAnim.interpolate({
                inputRange: [0, 0.5, 1],
                outputRange: [1, 0, 0],
              })
            ),
            transform: [
              {
                scale: targetsAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.5, 1],
                }),
              },
            ],
          },
        ]}
      >
        <View
          style={[
            styles.cancelTargetCircle,
            {
              backgroundColor:
                p.scheme === 'dark' ? '#3A4150' : '#4A515E',
            },
          ]}
        >
          <Ionicons name="close" size={20} color="#FFFFFF" />
        </View>
      </Animated.View>

      {/* Draggable Magic Plus FAB */}
      {fab && !keyboardVisible && !expandedTaskId && (
        <Animated.View
          {...panResponder.panHandlers}
          style={[
            styles.fabSlot,
            {
              bottom: insets.bottom + 18,
              zIndex: 50,
              transform: [
                { translateX: fabPan.x },
                { translateY: fabPan.y },
                { scale: fabScale },
              ],
            },
          ]}
        >
          <View
            accessibilityRole="button"
            accessibilityLabel="Add to-do. Drag to place in list or drop on Inbox."
            style={{
              width: 58,
              height: 58,
              borderRadius: 29,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: p.blue,
              backgroundImage: blueGradient(p),
              boxShadow: depth(p).fab,
            }}
          >
            <Ionicons name="add" size={34} color="#FFFFFF" />
          </View>
        </Animated.View>
      )}

      <QuickAddModal
        visible={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
      />
    </ImageBackground>
  );
}

/** Things 3 floating dark pill action bar shown while a task card is expanded. */
function ExpandedTaskActionBar({ bottomOffset }: { bottomOffset: number }) {
  const p = usePalette();
  const {
    tasks,
    projects,
    areas,
    expandedTaskId,
    draftTaskId,
    setExpandedTaskId,
    clearDraftId,
    updateTask,
    deleteTask,
    toggleComplete,
    addTask,
  } = useTasks();

  const task = tasks.find((t) => t.id === expandedTaskId);
  if (!task) return null;

  const collapse = () => {
    Keyboard.dismiss();
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedTaskId(null);
  };

  const handleMove = () => {
    void Haptics.selectionAsync();
    const activeProjects = projects.filter((pr) => !pr.completed);
    const destinations: { label: string; projectId?: string; areaId?: string }[] = [
      { label: 'Inbox', projectId: undefined, areaId: undefined },
      ...activeProjects.map((pr) => ({
        label: pr.name,
        projectId: pr.id,
        areaId: pr.areaId,
      })),
      ...areas.map((ar) => ({
        label: ar.name,
        projectId: undefined,
        areaId: ar.id,
      })),
    ];

    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: 'Move to…',
          options: ['Cancel', ...destinations.map((d) => d.label)],
          cancelButtonIndex: 0,
        },
        (idx) => {
          if (idx === 0) return;
          const dest = destinations[idx - 1];
          if (!dest) return;
          void updateTask(task.id, {
            projectId: dest.projectId,
            areaId: dest.areaId,
          });
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
      );
    } else {
      Alert.alert(
        'Move to…',
        undefined,
        [
          ...destinations.slice(0, 6).map((dest) => ({
            text: dest.label,
            onPress: () =>
              void updateTask(task.id, {
                projectId: dest.projectId,
                areaId: dest.areaId,
              }),
          })),
          { text: 'Cancel', style: 'cancel' as const },
        ]
      );
    }
  };

  const handleDelete = () => {
    Keyboard.dismiss();
    clearDraftId(task.id);
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedTaskId(null);
    const isEmptyDraft = draftTaskId === task.id && !task.title.trim();
    void deleteTask(task.id, isEmptyDraft ? { permanent: true } : undefined);
  };

  const handleMore = () => {
    void Haptics.selectionAsync();
    const completeLabel = task.completed ? 'Reopen To-Do' : 'Mark Completed';
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ['Cancel', 'Open Details', completeLabel, 'Duplicate'],
          cancelButtonIndex: 0,
        },
        (idx) => {
          if (idx === 1) {
            collapse();
            router.push({ pathname: '/task/[id]', params: { id: task.id } });
          } else if (idx === 2) {
            collapse();
            void toggleComplete(task.id);
          } else if (idx === 3) {
            collapse();
            void addTask({
              title: task.title || 'Untitled To-Do',
              notes: task.notes,
              projectId: task.projectId,
              areaId: task.areaId,
              dueAt: task.dueAt,
              alertMode: task.alertMode,
              snoozeMinutes: task.snoozeMinutes,
            });
          }
        }
      );
    } else {
      collapse();
      router.push({ pathname: '/task/[id]', params: { id: task.id } });
    }
  };

  const pillBg = p.scheme === 'dark' ? '#323846' : '#2B303B';

  return (
    <View style={[styles.actionBarSlot, { bottom: bottomOffset }]} pointerEvents="box-none">
      <View
        style={[
          styles.actionBarPill,
          {
            backgroundColor: pillBg,
            boxShadow: depth(p).card,
          },
        ]}
      >
        <Pressable
          onPress={handleMove}
          hitSlop={6}
          style={({ pressed }) => [styles.actionBarBtn, pressed && { opacity: 0.6 }]}
        >
          <Ionicons name="arrow-forward" size={16} color="#EDF0F4" />
          <Text style={styles.actionBarText}>Move</Text>
        </Pressable>

        <View style={styles.actionBarDivider} />

        <Pressable
          onPress={handleDelete}
          hitSlop={6}
          accessibilityLabel="Delete to-do"
          style={({ pressed }) => [styles.actionBarIconBtn, pressed && { opacity: 0.6 }]}
        >
          <Ionicons name="trash-outline" size={18} color="#F2686C" />
        </Pressable>

        <View style={styles.actionBarDivider} />

        <Pressable
          onPress={handleMore}
          hitSlop={6}
          accessibilityLabel="More actions"
          style={({ pressed }) => [styles.actionBarIconBtn, pressed && { opacity: 0.6 }]}
        >
          <Ionicons name="ellipsis-horizontal" size={18} color="#EDF0F4" />
        </Pressable>
      </View>
    </View>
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
  leading,
  subtitle,
  onMore,
  moreIcon = 'ellipsis-horizontal',
  back = true,
}: {
  title: string;
  icon?: IconName;
  iconColor?: string;
  leading?: React.ReactNode;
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
        {leading ?? (icon ? <Ionicons name={icon} size={28} color={iconColor ?? p.ink} /> : null)}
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
  dropSlotPill: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    height: 42,
    borderRadius: 12,
    zIndex: 35,
  },
  inboxDome: {
    position: 'absolute',
    left: -90,
    width: 270,
    height: 270,
    borderRadius: 135,
    zIndex: 38,
  },
  inboxDomeLabelWrap: {
    position: 'absolute',
    left: 24,
    zIndex: 42,
  },
  inboxDomeLabel: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  cancelDome: {
    position: 'absolute',
    right: -90,
    width: 270,
    height: 270,
    borderRadius: 135,
    zIndex: 38,
  },
  cancelDomeLabelWrap: {
    position: 'absolute',
    right: 28,
    alignItems: 'flex-end',
    zIndex: 42,
  },
  cancelDomeLabel: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    color: '#FFFFFF',
    textAlign: 'right',
  },
  inboxTargetSlot: {
    position: 'absolute',
    left: 20,
    alignItems: 'center',
    zIndex: 40,
  },
  dropTargetCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelTargetSlot: {
    position: 'absolute',
    right: 27,
    zIndex: 40,
  },
  cancelTargetCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBarSlot: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  actionBarPill: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    paddingHorizontal: 6,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  actionBarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: '100%',
  },
  actionBarIconBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    height: '100%',
  },
  actionBarText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#EDF0F4',
  },
  actionBarDivider: {
    width: StyleSheet.hairlineWidth,
    height: 18,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
});
