import { Ionicons } from '@expo/vector-icons';
import {
  GlassContainer,
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from 'expo-glass-effect';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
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
import type { TaskItem } from '../types/task';
import { QuickAddModal } from './QuickAddModal';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function supportsLiquidGlass(): boolean {
  return (
    Platform.OS === 'ios' &&
    isGlassEffectAPIAvailable() &&
    isLiquidGlassAvailable()
  );
}

export function GlassActionGroup({
  children,
  spacing = 8,
  style,
}: {
  children: React.ReactNode;
  spacing?: number;
  style?: React.ComponentProps<typeof View>['style'];
}) {
  if (supportsLiquidGlass()) {
    return (
      <GlassContainer spacing={spacing} style={[{ flexDirection: 'row', alignItems: 'center', gap: spacing }, style]}>
        {children}
      </GlassContainer>
    );
  }
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: spacing }, style]}>
      {children}
    </View>
  );
}

const grain = require('../../assets/textures/grain.png');

export interface GlassMenuItem {
  label: string;
  icon?: IconName;
  destructive?: boolean;
  onPress: () => void;
}

interface GlassMenuAnchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ActiveGlassMenu {
  id: string;
  anchor: GlassMenuAnchor;
  items: GlassMenuItem[];
}

interface GlassMenuContextValue {
  activeMenuId: string | null;
  openMenu: (id: string, anchor: GlassMenuAnchor, items: GlassMenuItem[]) => void;
  closeMenu: () => void;
}

const GlassMenuContext = createContext<GlassMenuContextValue | null>(null);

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
  canDragTask: boolean;
  draggingTaskId: string | null;
  beginTaskDrag: (
    task: TaskItem,
    node: React.ComponentRef<typeof View> | null,
    subtitle?: string
  ) => void;
  endTaskDragIfUnclaimed: () => void;
}

const DropRegistryContext = createContext<DropRegistryContextValue | null>(null);

export function useTaskDrag() {
  const ctx = useContext(DropRegistryContext);
  return {
    canDragTask: ctx?.canDragTask ?? false,
    draggingTaskId: ctx?.draggingTaskId ?? null,
    beginTaskDrag: ctx?.beginTaskDrag,
    endTaskDragIfUnclaimed: ctx?.endTaskDragIfUnclaimed,
  };
}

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
  const dropCtx = useContext(DropRegistryContext);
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
          scrollEnabled={!dropCtx?.draggingTaskId && rest.scrollEnabled !== false}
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

export interface ScreenLeftTarget {
  icon: IconName;
  label: string;
  onDrop: () => void;
}

export interface ScreenDropSlot {
  lineY: number;
  insertBeforeTaskId?: string;
  insertAfterTaskId?: string;
  headingId?: string;
}

interface DragTaskOverlayState {
  task: TaskItem;
  top: number;
  height: number;
  subtitle?: string;
}

/** Textured paper canvas with safe-area padding and the draggable Magic Plus button. */
export function Screen({
  children,
  fab = true,
  avoidKeyboard = true,
  onAdd,
  dropDefaults,
  leftTarget,
  hideLeftTarget = false,
  onListDrop,
  onTaskDrop,
  allowDropAboveFirstHeading = false,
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
  leftTarget?: ScreenLeftTarget;
  hideLeftTarget?: boolean;
  onListDrop?: (slot: ScreenDropSlot) => void;
  onTaskDrop?: (task: TaskItem, slot: ScreenDropSlot) => void;
  allowDropAboveFirstHeading?: boolean;
}) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { expandedTaskId, setExpandedTaskId, startDraftTask } = useTasks();
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [taskDragOverlay, setTaskDragOverlay] = useState<DragTaskOverlayState | null>(null);
  const [activeGlassMenu, setActiveGlassMenu] = useState<ActiveGlassMenu | null>(null);
  const glassMenuMorph = useRef(new Animated.Value(0)).current;
  const glassMenuClosingRef = useRef(false);

  const openGlassMenu = useCallback(
    (id: string, anchor: GlassMenuAnchor, items: GlassMenuItem[]) => {
      glassMenuClosingRef.current = false;
      glassMenuMorph.stopAnimation();
      glassMenuMorph.setValue(0);
      setActiveGlassMenu({ id, anchor, items });
      Animated.spring(glassMenuMorph, {
        toValue: 1,
        damping: 22,
        stiffness: 290,
        mass: 0.85,
        useNativeDriver: false,
      }).start();
    },
    [glassMenuMorph]
  );

  const closeGlassMenu = useCallback(
    (afterClose?: () => void) => {
      if (glassMenuClosingRef.current) return;
      glassMenuClosingRef.current = true;
      glassMenuMorph.stopAnimation();
      Animated.timing(glassMenuMorph, {
        toValue: 0,
        duration: 160,
        useNativeDriver: false,
      }).start(() => {
        glassMenuClosingRef.current = false;
        setActiveGlassMenu(null);
        afterClose?.();
      });
    },
    [glassMenuMorph]
  );

  const glassMenuCtx = React.useMemo(
    () => ({
      activeMenuId: activeGlassMenu?.id ?? null,
      openMenu: openGlassMenu,
      closeMenu: () => closeGlassMenu(),
    }),
    [activeGlassMenu?.id, openGlassMenu, closeGlassMenu]
  );

  // Drop target registry for positional Magic Plus & task drag-and-drop
  const registeredRowsRef = useRef<Map<string, DropRowRegistration>>(new Map());
  const measuredRowsRef = useRef<MeasuredRow[]>([]);

  const registerRow = useCallback((reg: DropRowRegistration) => {
    registeredRowsRef.current.set(reg.id, reg);
    return () => {
      registeredRowsRef.current.delete(reg.id);
    };
  }, []);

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
  const leftTargetRef = useRef(leftTarget);
  leftTargetRef.current = leftTarget;
  const hideLeftTargetRef = useRef(hideLeftTarget);
  hideLeftTargetRef.current = hideLeftTarget;
  const onListDropRef = useRef(onListDrop);
  onListDropRef.current = onListDrop;
  const onTaskDropRef = useRef(onTaskDrop);
  onTaskDropRef.current = onTaskDrop;
  const allowDropAboveFirstHeadingRef = useRef(allowDropAboveFirstHeading);
  allowDropAboveFirstHeadingRef.current = allowDropAboveFirstHeading;
  const expandedTaskIdRef = useRef(expandedTaskId);
  expandedTaskIdRef.current = expandedTaskId;
  const insetsBottomRef = useRef(insets.bottom);
  insetsBottomRef.current = insets.bottom;

  // Task drag-and-drop refs & animated values
  const taskDragActiveRef = useRef(false);
  const taskDragClaimedRef = useRef(false);
  const taskDragTaskRef = useRef<TaskItem | null>(null);
  const taskDragTopRef = useRef(0);
  const taskDragHeightRef = useRef(40);
  const taskDragStartYRef = useRef<number | null>(null);
  const taskDragSlotRef = useRef<DropSlot | null>(null);
  const taskDragLastInsertPosRef = useRef<number | null>(null);
  const taskDragOffsetY = useRef(new Animated.Value(0)).current;
  const taskDragScale = useRef(new Animated.Value(1)).current;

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

      if (!hasLeftOriginRef.current && distCancel > 54) {
        hasLeftOriginRef.current = true;
      }

      // Generous hysteresis for left target; tight corner-only zone for Cancel so it never hijacks lower list rows
      const inboxThreshold = hoverTargetRef.current === 'inbox' ? 115 : 68;
      const cancelThreshold = hoverTargetRef.current === 'cancel' ? 60 : 44;
      const inCancelCorner = moveY >= bottomY - 38;
      let nextHover: 'none' | 'inbox' | 'cancel' = 'none';
      if (!hideLeftTargetRef.current && distInbox < inboxThreshold) {
        nextHover = 'inbox';
      } else if (
        hasLeftOriginRef.current &&
        distCancel < cancelThreshold &&
        (hoverTargetRef.current === 'cancel' || inCancelCorner)
      ) {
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
        let splitIdx: number | null = idx === -1 ? null : idx;

        if (idx === -1) {
          const last = rows[rows.length - 1];
          nextSlot =
            last.kind === 'heading'
              ? {
                  lineY: last.bottom + 2,
                  headingId: last.headingId,
                }
              : {
                  lineY: last.bottom + 2,
                  insertAfterTaskId: last.id,
                  headingId: last.headingId,
                };
        } else {
          const targetRow = rows[idx];
          if (targetRow.kind === 'heading') {
            const prev = idx > 0 ? rows[idx - 1] : undefined;
            if (prev?.kind === 'heading') {
              nextSlot = {
                lineY: prev.bottom + 2,
                headingId: prev.headingId,
              };
            } else if (prev?.kind === 'task') {
              nextSlot = {
                lineY: prev.bottom + 2,
                insertAfterTaskId: prev.id,
                headingId: prev.headingId,
              };
            } else {
              // Topmost heading/area: place slot directly below it so placeholder never sits above the area
              splitIdx = idx + 1 < rows.length ? idx + 1 : null;
              nextSlot = {
                lineY: targetRow.bottom + 2,
                headingId: targetRow.headingId,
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
          shiftRowsForSplitIndex(splitIdx);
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
        if (leftTargetRef.current) {
          leftTargetRef.current.onDrop();
        } else {
          setQuickAddOpen(true);
        }
        return;
      }

      // Released over the list -> reset FAB immediately before unmounting for the new draft card
      resetDragVisuals(true);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      dismissActiveRef.current();
      if (slot && onListDropRef.current) {
        onListDropRef.current(slot);
      } else if (slot) {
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

  const pendingCommitResetRef = useRef(false);

  const resetTaskDragState = useCallback(
    (immediateRowReset: boolean) => {
      taskDragActiveRef.current = false;
      taskDragClaimedRef.current = false;
      taskDragTaskRef.current = null;
      taskDragStartYRef.current = null;
      taskDragSlotRef.current = null;
      taskDragLastInsertPosRef.current = null;
      hasSlotPosRef.current = false;
      hasSlotPosRef.current = false;

      if (immediateRowReset) {
        // Defer shiftY reset to useLayoutEffect so it commits in the exact same
        // frame as React's reordered tasks & unmounted overlay (zero snap-back flash).
        pendingCommitResetRef.current = true;
      } else {
        shiftRowsForSplitIndex(null);
        Animated.timing(slotVisibleAnim, {
          toValue: 0,
          duration: 120,
          useNativeDriver: true,
        }).start();
      }

      setTaskDragOverlay(null);
    },
    [shiftRowsForSplitIndex, slotVisibleAnim]
  );

  useLayoutEffect(() => {
    if (taskDragOverlay === null && pendingCommitResetRef.current) {
      pendingCommitResetRef.current = false;
      for (const r of measuredRowsRef.current) {
        r.shiftY.stopAnimation();
        r.shiftY.setValue(0);
      }
      slotVisibleAnim.stopAnimation();
      slotVisibleAnim.setValue(0);
      taskDragOffsetY.stopAnimation();
      taskDragScale.stopAnimation();
      taskDragOffsetY.setValue(0);
      taskDragScale.setValue(1);
    }
  }, [taskDragOverlay, slotVisibleAnim, taskDragOffsetY, taskDragScale]);

  const beginTaskDrag = useCallback(
    (
      task: TaskItem,
      node: React.ComponentRef<typeof View> | null,
      subtitle?: string
    ) => {
      if (!onTaskDropRef.current || !node || expandedTaskIdRef.current) return;
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

      taskDragActiveRef.current = true;
      taskDragClaimedRef.current = false;
      taskDragTaskRef.current = task;
      taskDragStartYRef.current = null;
      taskDragSlotRef.current = null;
      taskDragLastInsertPosRef.current = null;
      hasSlotPosRef.current = false;

      measureRegisteredRows();

      node.measureInWindow((_x, y, _w, h) => {
        if (!taskDragActiveRef.current || taskDragTaskRef.current?.id !== task.id) return;
        const measuredH = h > 0 ? h : 40;
        taskDragTopRef.current = y;
        taskDragHeightRef.current = measuredH;
        taskDragOffsetY.setValue(0);
        taskDragScale.setValue(1);
        setTaskDragOverlay({ task, top: y, height: measuredH, subtitle });
        Animated.spring(taskDragScale, {
          toValue: 1.025,
          damping: 22,
          stiffness: 340,
          useNativeDriver: true,
        }).start();
      });
    },
    [measureRegisteredRows, taskDragOffsetY, taskDragScale]
  );

  const endTaskDragIfUnclaimed = useCallback(() => {
    setTimeout(() => {
      if (taskDragActiveRef.current && !taskDragClaimedRef.current) {
        resetTaskDragState(false);
      }
    }, 0);
  }, [resetTaskDragState]);

  const taskDragLogicRef = useRef({
    onGrant: (_pageY: number) => {},
    onMove: (_pageY: number) => {},
    onRelease: () => {},
    onCancel: () => {},
  });

  taskDragLogicRef.current = {
    onGrant: (pageY: number) => {
      taskDragClaimedRef.current = true;
      taskDragStartYRef.current = pageY;
    },
    onMove: (pageY: number) => {
      if (!taskDragActiveRef.current || !taskDragTaskRef.current) return;
      if (taskDragStartYRef.current === null) {
        taskDragStartYRef.current = pageY;
      }
      const offset = pageY - taskDragStartYRef.current;
      taskDragOffsetY.setValue(offset);

      const rows = measuredRowsRef.current;
      const draggedId = taskDragTaskRef.current.id;
      const origIdx = rows.findIndex((r) => r.id === draggedId);
      if (origIdx === -1 || rows.length <= 1) return;

      const H = taskDragHeightRef.current;
      const cardCenterY = taskDragTopRef.current + offset + H / 2;
      const otherRows = rows.filter((_, i) => i !== origIdx);

      let insertPos = otherRows.findIndex((r) => cardCenterY < r.midY);
      if (insertPos === -1) insertPos = otherRows.length;
      if (
        !allowDropAboveFirstHeadingRef.current &&
        insertPos === 0 &&
        otherRows[0]?.kind === 'heading'
      ) {
        insertPos = 1;
      }

      let nextSlot: DropSlot;
      if (insertPos === 0) {
        const first = otherRows[0];
        nextSlot =
          first.kind === 'heading'
            ? { lineY: first.top, headingId: undefined }
            : {
                lineY: first.top,
                insertBeforeTaskId: first.id,
                headingId: first.headingId,
              };
      } else if (insertPos === otherRows.length) {
        const last = otherRows[otherRows.length - 1];
        nextSlot =
          last.kind === 'heading'
            ? { lineY: last.bottom, headingId: last.headingId }
            : {
                lineY: last.bottom,
                insertAfterTaskId: last.id,
                headingId: last.headingId,
              };
      } else {
        const prev = otherRows[insertPos - 1];
        const next = otherRows[insertPos];
        if (next.kind === 'heading') {
          nextSlot =
            prev.kind === 'heading'
              ? { lineY: prev.bottom, headingId: prev.headingId }
              : {
                  lineY: prev.bottom,
                  insertAfterTaskId: prev.id,
                  headingId: prev.headingId,
                };
        } else {
          nextSlot = {
            lineY: next.top,
            insertBeforeTaskId: next.id,
            headingId: next.headingId,
          };
        }
      }

      // Exact landing Y for the floating card in the shifted gap
      if (insertPos === origIdx) {
        nextSlot.lineY = rows[origIdx].top;
      } else if (insertPos < origIdx) {
        nextSlot.lineY = otherRows[insertPos].top;
      } else {
        nextSlot.lineY = otherRows[insertPos - 1].bottom - H;
      }

      if (taskDragLastInsertPosRef.current !== insertPos) {
        if (taskDragLastInsertPosRef.current !== null) {
          void Haptics.selectionAsync();
        }
        taskDragLastInsertPosRef.current = insertPos;

        for (let k = 0; k < otherRows.length; k += 1) {
          let shift = 0;
          if (insertPos < origIdx && k >= insertPos && k < origIdx) {
            shift = H;
          } else if (insertPos > origIdx && k >= origIdx && k < insertPos) {
            shift = -H;
          }
          Animated.spring(otherRows[k].shiftY, {
            toValue: shift,
            damping: 26,
            stiffness: 420,
            useNativeDriver: true,
          }).start();
        }

        if (hasSlotPosRef.current) {
          Animated.spring(slotYAnim, {
            toValue: nextSlot.lineY,
            damping: 26,
            stiffness: 420,
            useNativeDriver: true,
          }).start();
        } else {
          hasSlotPosRef.current = true;
          slotYAnim.setValue(nextSlot.lineY);
          Animated.timing(slotVisibleAnim, {
            toValue: 1,
            duration: 110,
            useNativeDriver: true,
          }).start();
        }
      }

      taskDragSlotRef.current = nextSlot;
    },
    onRelease: () => {
      const draggedTask = taskDragTaskRef.current;
      const slot = taskDragSlotRef.current;
      const onDrop = onTaskDropRef.current;
      const origIdx = draggedTask
        ? measuredRowsRef.current.findIndex((r) => r.id === draggedTask.id)
        : -1;
      const insertPos = taskDragLastInsertPosRef.current;
      const moved = Boolean(
        draggedTask && slot && onDrop && insertPos !== null && insertPos !== origIdx
      );

      if (moved && draggedTask && slot && onDrop) {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        // Commit state update and unmount overlay in the exact same React batch
        onDrop(draggedTask, slot);
        resetTaskDragState(true);
      } else {
        resetTaskDragState(false);
      }
    },
    onCancel: () => {
      resetTaskDragState(false);
    },
  };

  const taskDragPanResponder = React.useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponderCapture: () => false,
        onMoveShouldSetPanResponderCapture: () => taskDragActiveRef.current,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (evt) =>
          taskDragLogicRef.current.onGrant(evt.nativeEvent.pageY),
        onPanResponderMove: (evt) =>
          taskDragLogicRef.current.onMove(evt.nativeEvent.pageY),
        onPanResponderRelease: () => taskDragLogicRef.current.onRelease(),
        onPanResponderTerminate: () => taskDragLogicRef.current.onCancel(),
      }),
    []
  );

  const canDragTask = Boolean(onTaskDrop);
  const draggingTaskId = taskDragOverlay?.task.id ?? null;

  const dropRegistryCtx = React.useMemo(
    () => ({
      registerRow,
      canDragTask,
      draggingTaskId,
      beginTaskDrag,
      endTaskDragIfUnclaimed,
    }),
    [registerRow, canDragTask, draggingTaskId, beginTaskDrag, endTaskDragIfUnclaimed]
  );

  const inner = (
    <GlassMenuContext.Provider value={glassMenuCtx}>
      <DropRegistryContext.Provider value={dropRegistryCtx}>
        <View style={styles.flex} {...taskDragPanResponder.panHandlers}>
          <Pressable
            style={[styles.flex, { paddingTop: insets.top }]}
            onPress={dismissActive}
            accessible={false}
          >
            {children}
          </Pressable>
        </View>
      </DropRegistryContext.Provider>
    </GlassMenuContext.Provider>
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

      {/* Floating lifted task card while dragging an existing task */}
      {taskDragOverlay ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.dragTaskCard,
            {
              top: taskDragOverlay.top,
              backgroundColor: p.card,
              borderColor: p.hairline,
              boxShadow: depth(p).card,
              transform: [
                { translateY: taskDragOffsetY },
                { scale: taskDragScale },
              ],
            },
          ]}
        >
          <View
            style={[
              styles.dragTaskCheck,
              {
                borderColor: taskDragOverlay.task.completed ? p.blue : p.checkbox,
                backgroundColor: taskDragOverlay.task.completed ? p.blue : 'transparent',
              },
            ]}
          >
            {taskDragOverlay.task.completed ? (
              <Ionicons name="checkmark" size={13} color="#FFFFFF" />
            ) : null}
          </View>
          <View style={styles.dragTaskBody}>
            <Text
              style={[
                styles.dragTaskTitle,
                { color: taskDragOverlay.task.completed ? p.inkTertiary : p.ink },
              ]}
              numberOfLines={1}
            >
              {taskDragOverlay.task.title}
            </Text>
            {taskDragOverlay.subtitle ? (
              <Text
                style={[styles.dragTaskSubtitle, { color: p.inkTertiary }]}
                numberOfLines={1}
              >
                {taskDragOverlay.subtitle}
              </Text>
            ) : null}
          </View>
        </Animated.View>
      ) : null}

      {/* Expanding dark "Add to Inbox" dome (Things 3 reference) */}
      {!hideLeftTarget && (
        <>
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
            <Text style={styles.inboxDomeLabel}>
              {leftTarget?.label ?? 'Add to\nInbox'}
            </Text>
          </Animated.View>

          {/* Bottom-left compact target circle (fades out as dome blooms) */}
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
              <Ionicons
                name={leftTarget?.icon ?? 'file-tray-outline'}
                size={22}
                color="#FFFFFF"
              />
            </View>
          </Animated.View>
        </>
      )}

      {/* Expanding dark "Cancel" dome (tucked tightly in bottom-right corner) */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.cancelDome,
          {
            bottom: insets.bottom - 68,
            backgroundColor:
              p.scheme === 'dark' ? '#363C4A' : '#4A515E',
            opacity: cancelHoverAnim,
            transform: [
              {
                scale: cancelHoverAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.24, 1],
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
            bottom: insets.bottom + 72,
            opacity: cancelHoverAnim,
            transform: [
              {
                translateY: cancelHoverAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [10, 0],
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

      {activeGlassMenu ? (
        <GlassMenuOverlay
          menu={activeGlassMenu}
          morph={glassMenuMorph}
          bottomInset={insets.bottom}
          onDismiss={() => closeGlassMenu()}
          onSelect={(item) => {
            void Haptics.selectionAsync();
            closeGlassMenu();
            item.onPress();
          }}
        />
      ) : null}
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

  const glassAvailable = supportsLiquidGlass();
  const pillBg = p.scheme === 'dark' ? '#323846' : '#2B303B';
  const iconInk = glassAvailable ? p.ink : '#EDF0F4';

  const barContent = (
    <>
      <Pressable
        onPress={handleMove}
        hitSlop={6}
        style={({ pressed }) => [styles.actionBarBtn, pressed && { opacity: 0.6 }]}
      >
        <Ionicons name="arrow-forward" size={16} color={iconInk} />
        <Text style={[styles.actionBarText, { color: iconInk }]}>Move</Text>
      </Pressable>

      <View
        style={[
          styles.actionBarDivider,
          { backgroundColor: glassAvailable ? p.hairline : 'rgba(255,255,255,0.16)' },
        ]}
      />

      <Pressable
        onPress={handleDelete}
        hitSlop={6}
        accessibilityLabel="Delete to-do"
        style={({ pressed }) => [styles.actionBarIconBtn, pressed && { opacity: 0.6 }]}
      >
        <Ionicons name="trash-outline" size={18} color={p.danger} />
      </Pressable>

      <View
        style={[
          styles.actionBarDivider,
          { backgroundColor: glassAvailable ? p.hairline : 'rgba(255,255,255,0.16)' },
        ]}
      />

      <Pressable
        onPress={handleMore}
        hitSlop={6}
        accessibilityLabel="More actions"
        style={({ pressed }) => [styles.actionBarIconBtn, pressed && { opacity: 0.6 }]}
      >
        <Ionicons name="ellipsis-horizontal" size={18} color={iconInk} />
      </Pressable>
    </>
  );

  return (
    <View style={[styles.actionBarSlot, { bottom: bottomOffset }]} pointerEvents="box-none">
      {glassAvailable ? (
        <GlassView
          glassEffectStyle="regular"
          isInteractive
          style={styles.actionBarGlassPill}
        >
          {barContent}
        </GlassView>
      ) : (
        <View
          style={[
            styles.actionBarPill,
            {
              backgroundColor: pillBg,
              boxShadow: depth(p).card,
            },
          ]}
        >
          {barContent}
        </View>
      )}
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
  size = 38,
  tint,
}: {
  icon: IconName;
  onPress: () => void;
  label: string;
  size?: number;
  tint?: string;
}) {
  const p = usePalette();
  const iconSize = Math.round(size * 0.52);

  if (supportsLiquidGlass()) {
    return (
      <Pressable
        onPress={onPress}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <GlassView
          glassEffectStyle="regular"
          isInteractive
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name={icon} size={iconSize} color={tint ?? p.ink} />
        </GlassView>
      </Pressable>
    );
  }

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
      <Ionicons name={icon} size={iconSize} color={tint ?? p.ink} />
    </Pressable>
  );
}

const GLASS_MENU_WIDTH = 216;
const GLASS_MENU_ROW_HEIGHT = 46;

function GlassMenuOverlay({
  menu,
  morph,
  bottomInset,
  onDismiss,
  onSelect,
}: {
  menu: ActiveGlassMenu;
  morph: Animated.Value;
  bottomInset: number;
  onDismiss: () => void;
  onSelect: (item: GlassMenuItem) => void;
}) {
  const p = usePalette();
  const { width: screenW, height: screenH } = Dimensions.get('window');
  const { anchor, items } = menu;
  const menuHeight = items.length * GLASS_MENU_ROW_HEIGHT + 12;

  const openUpward = anchor.y + menuHeight > screenH - bottomInset - 24;
  const rightOffset = Math.max(12, screenW - (anchor.x + anchor.width));
  const topOffset = anchor.y;
  const bottomOffset = Math.max(bottomInset + 16, screenH - (anchor.y + anchor.height));

  const animatedWidth = morph.interpolate({
    inputRange: [0, 1],
    outputRange: [anchor.width, GLASS_MENU_WIDTH],
  });
  const animatedHeight = morph.interpolate({
    inputRange: [0, 1],
    outputRange: [anchor.height, menuHeight],
  });
  const animatedRadius = morph.interpolate({
    inputRange: [0, 1],
    outputRange: [anchor.height / 2, 20],
  });
  const itemsOpacity = morph.interpolate({
    inputRange: [0.22, 0.9],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const itemsScale = morph.interpolate({
    inputRange: [0.2, 1],
    outputRange: [0.92, 1],
    extrapolate: 'clamp',
  });
  const dotsOpacity = morph.interpolate({
    inputRange: [0, 0.22],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  const useGlass = supportsLiquidGlass();

  const innerContent = (
    <>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.glassMenuDotsOverlay,
          { opacity: dotsOpacity },
        ]}
      >
        <Ionicons
          name="ellipsis-horizontal"
          size={Math.round(anchor.height * 0.52)}
          color={p.ink}
        />
      </Animated.View>

      <Animated.View
        style={[
          styles.glassMenuItemsWrap,
          {
            width: GLASS_MENU_WIDTH,
            opacity: itemsOpacity,
            transform: [{ scale: itemsScale }],
          },
        ]}
      >
        {items.map((item, idx) => (
          <React.Fragment key={item.label}>
            {idx > 0 && (
              <View
                style={[
                  styles.glassMenuDivider,
                  {
                    backgroundColor:
                      p.scheme === 'dark'
                        ? 'rgba(255,255,255,0.1)'
                        : 'rgba(17,27,45,0.09)',
                  },
                ]}
              />
            )}
            <Pressable
              onPress={() => onSelect(item)}
              style={({ pressed }) => [
                styles.glassMenuRow,
                pressed && {
                  backgroundColor:
                    p.scheme === 'dark'
                      ? 'rgba(255,255,255,0.08)'
                      : 'rgba(17,27,45,0.06)',
                },
              ]}
            >
              <Text
                style={[
                  styles.glassMenuLabel,
                  { color: item.destructive ? p.danger : p.ink },
                ]}
                numberOfLines={1}
              >
                {item.label}
              </Text>
              {item.icon ? (
                <Ionicons
                  name={item.icon}
                  size={18}
                  color={item.destructive ? p.danger : p.inkSecondary}
                />
              ) : null}
            </Pressable>
          </React.Fragment>
        ))}
      </Animated.View>
    </>
  );

  return (
    <View style={styles.glassMenuBackdrop} pointerEvents="box-none">
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onDismiss}
        accessibilityLabel="Close menu"
      />
      <Animated.View
        style={[
          styles.glassMenuShell,
          openUpward
            ? { bottom: bottomOffset, right: rightOffset }
            : { top: topOffset, right: rightOffset },
          {
            width: animatedWidth,
            height: animatedHeight,
            borderRadius: animatedRadius,
          },
          !useGlass && {
            backgroundColor: p.card,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: p.hairline,
            boxShadow: depth(p).card,
          },
        ]}
      >
        {useGlass ? (
          <GlassView
            glassEffectStyle="regular"
            isInteractive
            style={styles.glassMenuFill}
          >
            {innerContent}
          </GlassView>
        ) : (
          <View style={styles.glassMenuFill}>{innerContent}</View>
        )}
      </Animated.View>
    </View>
  );
}

/** Liquid Glass circular menu button that morphs directly into a glass menu without a modal. */
export function GlassMenuButton({
  items,
  icon = 'ellipsis-horizontal',
  label = 'More options',
  size = 38,
  tint,
  iconSize,
}: {
  items: GlassMenuItem[];
  icon?: IconName;
  label?: string;
  size?: number;
  tint?: string;
  iconSize?: number;
}) {
  const p = usePalette();
  const menuCtx = useContext(GlassMenuContext);
  const btnRef = useRef<React.ComponentRef<typeof View>>(null);
  const menuId = useRef(`gmenu-${Math.random().toString(36).slice(2, 9)}`).current;
  const resolvedIconSize = iconSize ?? Math.round(size * 0.52);
  const isOpen = menuCtx?.activeMenuId === menuId;

  const handlePress = () => {
    void Haptics.selectionAsync();
    if (!menuCtx || !btnRef.current) return;
    Keyboard.dismiss();
    btnRef.current.measureInWindow((x, y, width, height) => {
      if (width > 0 && height > 0) {
        menuCtx.openMenu(menuId, { x, y, width, height }, items);
      }
    });
  };

  if (supportsLiquidGlass()) {
    return (
      <View
        ref={btnRef}
        collapsable={false}
        style={{ opacity: isOpen ? 0 : 1 }}
        pointerEvents={isOpen ? 'none' : 'auto'}
      >
        <Pressable
          onPress={handlePress}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={label}
        >
          <GlassView
            glassEffectStyle="regular"
            isInteractive
            style={{
              width: size,
              height: size,
              borderRadius: size / 2,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name={icon} size={resolvedIconSize} color={tint ?? p.ink} />
          </GlassView>
        </Pressable>
      </View>
    );
  }

  return (
    <View
      ref={btnRef}
      collapsable={false}
      style={{ opacity: isOpen ? 0 : 1 }}
      pointerEvents={isOpen ? 'none' : 'auto'}
    >
      <Pressable
        onPress={handlePress}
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
        <Ionicons name={icon} size={resolvedIconSize} color={tint ?? p.ink} />
      </Pressable>
    </View>
  );
}

export function ScreenHeader({
  title,
  icon,
  iconColor,
  leading,
  subtitle,
  onMore,
  moreMenu,
  moreIcon = 'ellipsis-horizontal',
  back = true,
}: {
  title: string;
  icon?: IconName;
  iconColor?: string;
  leading?: React.ReactNode;
  subtitle?: string;
  onMore?: () => void;
  moreMenu?: GlassMenuItem[];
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
        {moreMenu && moreMenu.length > 0 ? (
          <GlassMenuButton icon={moreIcon} label="More options" items={moreMenu} />
        ) : onMore ? (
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
  const headingRef = useRef<React.ComponentRef<typeof View>>(null);
  const shiftY = useDropHeadingRegistration(`section:${title}`, headingRef);

  return (
    <Animated.View
      ref={headingRef}
      collapsable={false}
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
        transform: [{ translateY: shiftY }],
      }}
    >
      {icon && <Ionicons name={icon} size={17} color={iconColor ?? p.ink} />}
      <Text style={{ flex: 1, fontSize: 17, fontWeight: '700', color: color ?? p.ink }}>
        {title}
      </Text>
      {trailing}
    </Animated.View>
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
  dragTaskCard: {
    position: 'absolute',
    left: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    zIndex: 55,
  },
  dragTaskCheck: {
    width: 20,
    height: 20,
    marginTop: 2,
    borderRadius: 5,
    borderWidth: 1.75,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dragTaskBody: {
    flex: 1,
    gap: 2,
  },
  dragTaskTitle: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '500',
  },
  dragTaskSubtitle: {
    fontSize: 13,
    fontWeight: '600',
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
    right: -64,
    width: 200,
    height: 200,
    borderRadius: 100,
    zIndex: 38,
  },
  cancelDomeLabelWrap: {
    position: 'absolute',
    right: 22,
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
  actionBarGlassPill: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    paddingHorizontal: 6,
    borderRadius: 22,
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
  glassMenuBackdrop: {
    ...StyleSheet.absoluteFill,
    zIndex: 90,
  },
  glassMenuShell: {
    position: 'absolute',
    overflow: 'hidden',
  },
  glassMenuFill: {
    flex: 1,
    justifyContent: 'center',
  },
  glassMenuDotsOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glassMenuItemsWrap: {
    paddingVertical: 6,
  },
  glassMenuRow: {
    height: GLASS_MENU_ROW_HEIGHT,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  glassMenuLabel: {
    fontSize: 16,
    fontWeight: '500',
    flexShrink: 1,
  },
  glassMenuDivider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 14,
  },
});
