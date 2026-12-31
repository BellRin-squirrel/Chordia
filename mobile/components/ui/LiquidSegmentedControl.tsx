import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  View,
  type ColorValue,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from 'react-native';
import { requireNativeView } from 'expo';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';

export type SegmentedItem = {
  key: string;
  label: string;
};

type NativeSegmentedItem = {
  key: string;
  title: string;
};

type NativeSegmentSelectedEvent = NativeSyntheticEvent<{ key: string }>;

type NativeSegmentedControlProps = ViewProps & {
  items: NativeSegmentedItem[];
  selectedKey: string;
  tintColor: ColorValue;
  selectedTextColor: ColorValue;
  unselectedTextColor: ColorValue;
  colorScheme: 'light' | 'dark';
  apportionsByContent?: boolean;
  onSegmentSelected: (event: NativeSegmentSelectedEvent) => void;
};

let cachedNativeSegmentedView: React.ComponentType<NativeSegmentedControlProps> | null | undefined = undefined;
let cachedSupportsApportions: boolean = false;

const getNativeSegmentedControl = (): {
  Component: React.ComponentType<NativeSegmentedControlProps> | null;
  supportsApportions: boolean;
} => {
  if (cachedNativeSegmentedView !== undefined) {
    return { Component: cachedNativeSegmentedView, supportsApportions: cachedSupportsApportions };
  }
  if (Platform.OS !== 'ios') {
    cachedNativeSegmentedView = null;
    cachedSupportsApportions = false;
    return { Component: null, supportsApportions: false };
  }
  try {
    const mod = requireOptionalNativeModule<any>('ChordiaNativeTabBar');
    if (!mod?.supportsSegmentedControl) {
      cachedNativeSegmentedView = null;
      cachedSupportsApportions = false;
      return { Component: null, supportsApportions: false };
    }
    cachedSupportsApportions = Boolean(mod?.supportsApportionsByContent);
    cachedNativeSegmentedView = requireNativeView<NativeSegmentedControlProps>(
      'ChordiaNativeTabBar',
      'NativeSegmentedControl'
    );
  } catch (e) {
    cachedNativeSegmentedView = null;
    cachedSupportsApportions = false;
  }
  return { Component: cachedNativeSegmentedView, supportsApportions: cachedSupportsApportions };
};

interface LiquidSegmentedControlProps {
  items: SegmentedItem[];
  selectedKey: string;
  onSelect: (key: string) => void;
  themeColor: string;
  selectedTextColor: string;
  unselectedTextColor: string;
  cardColor: string;
  borderColor: string;
  isDark: boolean;
  height?: number;
  apportionsByContent?: boolean;
  style?: StyleProp<ViewStyle>;
}

const PILL_PADDING = 4;
const EXPANDED_SCALE = 1.12;
const CONTAINER_MAX_SCALE = 1.015;
const DRAG_THRESHOLD = 5;
const DRAG_LERP = 0.40;
const SNAP_LERP = 0.18;
const SCALE_LERP = 0.48;

export const LiquidSegmentedControl: React.FC<LiquidSegmentedControlProps> = ({
  items,
  selectedKey,
  onSelect,
  themeColor,
  selectedTextColor,
  unselectedTextColor,
  cardColor,
  borderColor,
  isDark,
  height = 46,
  apportionsByContent = false,
  style,
}) => {
  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const { Component: NativeSegmentedControl, supportsApportions } = useLiquidGlass
    ? getNativeSegmentedControl()
    : { Component: null, supportsApportions: false };

  const nativeItems = useMemo(
    () => items.map((item) => ({ key: item.key, title: item.label })),
    [items]
  );

  const containerRef = useRef<View>(null);
  const barMetricsRef = useRef({ pageX: 0, pageY: 0, width: 0, height: 0 });
  const [containerWidth, setContainerWidth] = useState(0);

  const currentPosRef = useRef(0);
  const prevPosRef = useRef(0);
  const targetPosRef = useRef(0);
  const currentScaleRef = useRef(1.0);
  const targetScaleRef = useRef(1.0);
  const isDraggingRef = useRef(false);
  const isPointerDownRef = useRef(false);
  const startCoordRef = useRef(0);
  const animationFrameIdRef = useRef<number | null>(null);
  const hasInitializedPosRef = useRef(false);

  const wobbleTimeRef = useRef(0);
  const wobbleIntensityRef = useRef(0);

  const pillPosAnim = useRef(new Animated.Value(0)).current;
  const pillScaleAnim = useRef(new Animated.Value(1.0)).current;
  const pillWobbleXAnim = useRef(new Animated.Value(0)).current;
  const pillWobbleYAnim = useRef(new Animated.Value(0)).current;
  const pillWobbleRotateAnim = useRef(new Animated.Value(0)).current;
  const containerScaleAnim = useRef(new Animated.Value(1.0)).current;
  const prismOpacityAnim = useRef(new Animated.Value(0)).current;

  const itemCount = items.length;
  const activeIndex = useMemo(() => {
    const idx = items.findIndex((i) => i.key === selectedKey);
    return idx >= 0 ? idx : 0;
  }, [items, selectedKey]);

  const slotSize = useMemo(() => {
    const usable = Math.max(0, containerWidth - PILL_PADDING * 2);
    return itemCount > 0 ? usable / itemCount : 0;
  }, [containerWidth, itemCount]);

  const pillWidth = slotSize > 0 ? slotSize : 90;
  const pillHeight = Math.max(24, height - PILL_PADDING * 2);
  const containerRadius = height / 2;
  const pillRadius = pillHeight / 2;

  const slotSizeRef = useRef(slotSize);
  slotSizeRef.current = slotSize;
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const measureBar = useCallback(() => {
    if (containerRef.current) {
      containerRef.current.measureInWindow((x, y, w, h) => {
        if (w > 0 && h > 0) {
          barMetricsRef.current = { pageX: x, pageY: y, width: w, height: h };
          setContainerWidth(w);
        }
      });
    }
  }, []);

  const updatePhysics = useCallback(() => {
    const lerpRate = isDraggingRef.current ? DRAG_LERP : SNAP_LERP;

    currentPosRef.current += (targetPosRef.current - currentPosRef.current) * lerpRate;
    currentScaleRef.current += (targetScaleRef.current - currentScaleRef.current) * SCALE_LERP;

    const instantVelocity = Math.abs(currentPosRef.current - prevPosRef.current);
    prevPosRef.current = currentPosRef.current;

    const scaleProgress = Math.max(0, Math.min(1, (currentScaleRef.current - 1.0) / (EXPANDED_SCALE - 1.0)));
    prismOpacityAnim.setValue(Math.pow(scaleProgress, 2.0) * 0.14);

    const targetWobble = instantVelocity > 0.20
      ? Math.min(Math.pow(instantVelocity / 5.5, 0.85), 1.4)
      : 0.0;

    wobbleIntensityRef.current += (targetWobble - wobbleIntensityRef.current) * 0.20;

    let wobbleX = 0;
    let wobbleY = 0;
    let wobbleRotate = 0;

    if (wobbleIntensityRef.current > 0.005) {
      const freqStep = 0.11 + Math.min(instantVelocity * 0.008, 0.12);
      wobbleTimeRef.current += freqStep;
      wobbleY = Math.sin(wobbleTimeRef.current * 2.3) * (1.8 * wobbleIntensityRef.current);
      wobbleX = Math.cos(wobbleTimeRef.current * 1.7) * (1.1 * wobbleIntensityRef.current);
      wobbleRotate = Math.sin(wobbleTimeRef.current * 1.9) * (1.1 * wobbleIntensityRef.current);
    }

    pillPosAnim.setValue(currentPosRef.current);
    pillScaleAnim.setValue(currentScaleRef.current);
    pillWobbleXAnim.setValue(wobbleX);
    pillWobbleYAnim.setValue(wobbleY);
    pillWobbleRotateAnim.setValue(wobbleRotate);

    const containerScale = 1.0 + scaleProgress * (CONTAINER_MAX_SCALE - 1.0);
    containerScaleAnim.setValue(containerScale);

    const dist = Math.abs(targetPosRef.current - currentPosRef.current);
    const scaleDiff = Math.abs(targetScaleRef.current - currentScaleRef.current);

    if (isPointerDownRef.current || dist > 0.1 || scaleDiff > 0.005 || wobbleIntensityRef.current > 0.005) {
      animationFrameIdRef.current = requestAnimationFrame(updatePhysics);
    } else {
      currentPosRef.current = targetPosRef.current;
      prevPosRef.current = targetPosRef.current;
      currentScaleRef.current = targetScaleRef.current;
      wobbleIntensityRef.current = 0;
      pillPosAnim.setValue(currentPosRef.current);
      pillScaleAnim.setValue(currentScaleRef.current);
      pillWobbleXAnim.setValue(0);
      pillWobbleYAnim.setValue(0);
      pillWobbleRotateAnim.setValue(0);
      containerScaleAnim.setValue(targetScaleRef.current === 1.0 ? 1.0 : CONTAINER_MAX_SCALE);
      animationFrameIdRef.current = null;
    }
  }, [pillPosAnim, pillScaleAnim, pillWobbleXAnim, pillWobbleYAnim, pillWobbleRotateAnim, containerScaleAnim, prismOpacityAnim]);

  const startPhysicsLoop = useCallback(() => {
    if (!animationFrameIdRef.current) {
      animationFrameIdRef.current = requestAnimationFrame(updatePhysics);
    }
  }, [updatePhysics]);

  useEffect(() => {
    if (slotSize > 0) {
      const nextTarget = activeIndex * slotSize;
      if (!hasInitializedPosRef.current) {
        hasInitializedPosRef.current = true;
        currentPosRef.current = nextTarget;
        prevPosRef.current = nextTarget;
        targetPosRef.current = nextTarget;
        pillPosAnim.setValue(nextTarget);
      } else {
        targetPosRef.current = nextTarget;
        targetScaleRef.current = 1.0;
        startPhysicsLoop();
      }
    }
  }, [activeIndex, slotSize, pillPosAnim, startPhysicsLoop]);

  useEffect(() => {
    return () => {
      if (animationFrameIdRef.current) {
        cancelAnimationFrame(animationFrameIdRef.current);
        animationFrameIdRef.current = null;
      }
    };
  }, []);

  const getRelativeCoord = (evt: any): number => {
    const metrics = barMetricsRef.current;
    const { pageX, locationX } = evt.nativeEvent;
    if (metrics.width > 0 && metrics.pageX > 0) {
      return pageX - metrics.pageX;
    }
    return locationX;
  };

  const getClosestIndexFromRelative = (rel: number): number => {
    const currentSlot = slotSizeRef.current;
    const currentItems = itemsRef.current;
    if (currentSlot <= 0 || currentItems.length <= 0) return 0;
    const innerCoord = rel - PILL_PADDING;
    const idx = Math.floor(innerCoord / currentSlot);
    return Math.max(0, Math.min(currentItems.length - 1, idx));
  };

  const getPillPosFromRelative = (rel: number): number => {
    const currentSlot = slotSizeRef.current;
    const currentItems = itemsRef.current;
    if (currentSlot <= 0 || currentItems.length <= 0) return 0;
    const innerCoord = rel - PILL_PADDING;
    const rawPos = innerCoord - currentSlot / 2;
    const maxPos = (currentItems.length - 1) * currentSlot;
    return Math.max(0, Math.min(maxPos, rawPos));
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => Math.abs(gestureState.dx) > 4,
      onMoveShouldSetPanResponderCapture: (_, gestureState) => Math.abs(gestureState.dx) > 4,
      onPanResponderTerminationRequest: () => !isDraggingRef.current,

      onPanResponderGrant: (evt) => {
        isPointerDownRef.current = true;
        isDraggingRef.current = false;
        measureBar();

        const rel = getRelativeCoord(evt);
        startCoordRef.current = rel;

        const targetIdx = getClosestIndexFromRelative(rel);
        const currentSlot = slotSizeRef.current;
        const currentItems = itemsRef.current;

        targetPosRef.current = targetIdx * currentSlot;
        targetScaleRef.current = EXPANDED_SCALE;

        if (currentItems[targetIdx]) {
          onSelectRef.current(currentItems[targetIdx].key);
        }
        startPhysicsLoop();
      },

      onPanResponderMove: (evt) => {
        const rel = getRelativeCoord(evt);
        const moveDist = Math.abs(rel - startCoordRef.current);

        if (moveDist > DRAG_THRESHOLD) {
          isDraggingRef.current = true;
          const pos = getPillPosFromRelative(rel);
          targetPosRef.current = pos;
          targetScaleRef.current = EXPANDED_SCALE;

          const hoverIdx = getClosestIndexFromRelative(rel);
          const currentItems = itemsRef.current;
          if (currentItems[hoverIdx]) {
            onSelectRef.current(currentItems[hoverIdx].key);
          }
          startPhysicsLoop();
        }
      },

      onPanResponderRelease: (evt) => {
        isPointerDownRef.current = false;

        const rel = getRelativeCoord(evt);
        const finalIdx = getClosestIndexFromRelative(rel);
        const currentSlot = slotSizeRef.current;
        const currentItems = itemsRef.current;

        targetPosRef.current = finalIdx * currentSlot;
        targetScaleRef.current = 1.0;
        isDraggingRef.current = false;

        if (currentItems[finalIdx]) {
          onSelectRef.current(currentItems[finalIdx].key);
        }
        startPhysicsLoop();
      },

      onPanResponderTerminate: () => {
        isPointerDownRef.current = false;
        isDraggingRef.current = false;
        targetScaleRef.current = 1.0;
        startPhysicsLoop();
      },
    })
  ).current;

  if (NativeSegmentedControl) {
    return (
      <NativeSegmentedControl
        style={[{ width: '100%', height }, style]}
        items={nativeItems}
        selectedKey={selectedKey}
        tintColor={themeColor}
        selectedTextColor={selectedTextColor}
        unselectedTextColor={unselectedTextColor}
        colorScheme={isDark ? 'dark' : 'light'}
        {...(supportsApportions ? { apportionsByContent } : {})}
        onSegmentSelected={({ nativeEvent }) => {
          if (nativeEvent?.key) {
            onSelect(nativeEvent.key);
          }
        }}
      />
    );
  }

  const pillTransform = [
    { translateX: Animated.add(pillPosAnim, pillWobbleXAnim) },
    { translateY: pillWobbleYAnim },
    { scale: pillScaleAnim },
    { rotate: pillWobbleRotateAnim.interpolate({ inputRange: [-5, 5], outputRange: ['-5deg', '5deg'] }) },
  ];

  return (
    <Animated.View
      ref={containerRef}
      style={[
        {
          width: '100%',
          height,
          borderRadius: containerRadius,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: useLiquidGlass ? 'transparent' : cardColor,
          borderWidth: useLiquidGlass ? 0 : 1,
          borderColor,
          transform: [{ scale: containerScaleAnim }],
          overflow: 'visible',
        },
        style,
      ]}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 0) setContainerWidth(w);
        measureBar();
      }}
      {...panResponder.panHandlers}
    >
      {useLiquidGlass && (
        <GlassView
          pointerEvents="none"
          glassEffectStyle="regular"
          colorScheme={isDark ? 'dark' : 'light'}
          style={[StyleSheet.absoluteFill, { borderRadius: containerRadius, overflow: 'hidden' }]}
        />
      )}

      {slotSize > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            s.activePill,
            {
              width: pillWidth,
              height: pillHeight,
              borderRadius: pillRadius,
              top: PILL_PADDING,
              left: PILL_PADDING,
              transform: pillTransform,
              backgroundColor: useLiquidGlass ? 'transparent' : themeColor,
              borderColor: isDark ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.75)',
            },
          ]}
        >
          {useLiquidGlass && (
            <GlassView
              pointerEvents="none"
              glassEffectStyle="regular"
              colorScheme={isDark ? 'dark' : 'light'}
              tintColor={themeColor}
              style={StyleSheet.absoluteFill}
            />
          )}
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { opacity: prismOpacityAnim, borderRadius: pillRadius },
            ]}
          >
            <LinearGradient
              colors={[
                'rgba(255,255,255,0.35)',
                'rgba(0,240,255,0.08)',
                'rgba(255,255,255,0.55)',
                'rgba(255,120,180,0.08)',
                'rgba(255,255,255,0.35)',
              ]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[StyleSheet.absoluteFill, { borderRadius: pillRadius }]}
            />
          </Animated.View>
        </Animated.View>
      )}

      {items.map((item) => {
        const isSelected = selectedKey === item.key;
        return (
          <View
            key={item.key}
            pointerEvents="none"
            style={{
              width: slotSize > 0 ? slotSize : undefined,
              flex: slotSize > 0 ? undefined : 1,
              height: '100%',
              justifyContent: 'center',
              alignItems: 'center',
              zIndex: 2,
              paddingHorizontal: 6,
              marginLeft: item.key === items[0]?.key && slotSize > 0 ? PILL_PADDING : 0,
            }}
          >
            <Text
              style={{
                color: isSelected ? selectedTextColor : unselectedTextColor,
                fontSize: 13,
                fontWeight: isSelected ? '700' : '600',
              }}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.72}
            >
              {item.label}
            </Text>
          </View>
        );
      })}
    </Animated.View>
  );
};

const s = StyleSheet.create({
  activePill: {
    position: 'absolute',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    zIndex: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 6,
  },
});