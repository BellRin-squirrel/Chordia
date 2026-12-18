import React, { useRef, useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  Animated,
  Easing,
  StyleSheet,
  StyleProp,
  TextStyle,
  ViewStyle,
  AppState,
} from 'react-native';

interface MarqueeTextProps {
  text: string;
  style?: StyleProp<TextStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  speed?: number;
  delay?: number;
  spacing?: number;
  align?: 'left' | 'center' | 'right';
}

// アプリ全体で AppState リスナーを1つだけ共有する
let sharedIsAppActive = AppState.currentState === 'active';
const appStateSubscribers = new Set<(active: boolean) => void>();
let isAppStateListenerRegistered = false;

const ensureSharedAppStateListener = () => {
  if (isAppStateListenerRegistered) return;
  isAppStateListenerRegistered = true;
  AppState.addEventListener('change', (next) => {
    const nextActive = next === 'active';
    if (sharedIsAppActive !== nextActive) {
      sharedIsAppActive = nextActive;
      appStateSubscribers.forEach((cb) => {
        try {
          cb(nextActive);
        } catch (_) {}
      });
    }
  });
};

const shallowEqualObject = (a: any, b: any): boolean => {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (let i = 0; i < keysA.length; i++) {
    const k = keysA[i];
    if (a[k] !== b[k]) return false;
  }
  return true;
};

const areStylesEqual = (a: any, b: any): boolean => {
  if (a === b) return true;
  if (!a && !b) return true;
  if (!a || !b) return false;
  return shallowEqualObject(StyleSheet.flatten(a), StyleSheet.flatten(b));
};

const MarqueeTextInner: React.FC<MarqueeTextProps> = ({
  text,
  style,
  containerStyle,
  speed = 30,
  delay = 2000,
  spacing = 40,
  align = 'left',
}) => {
  const [dims, setDims] = useState({ containerWidth: 0, textWidth: 0 });
  const scrollAnim = useRef(new Animated.Value(0)).current;
  const [isAppActive, setIsAppActive] = useState(sharedIsAppActive);

  const isOverflow = dims.containerWidth > 0 && dims.textWidth > dims.containerWidth + 2;

  // スクロールが必要なテキストのみ共有 AppState を購読する
  useEffect(() => {
    if (!isOverflow) return;
    ensureSharedAppStateListener();
    setIsAppActive(sharedIsAppActive);

    const listener = (active: boolean) => setIsAppActive(active);
    appStateSubscribers.add(listener);
    return () => {
      appStateSubscribers.delete(listener);
    };
  }, [isOverflow]);

  useEffect(() => {
    scrollAnim.setValue(0);

    // アプリがバックグラウンドにいる間、または溢れていない時はアニメーションを開始しない
    if (!isAppActive || !isOverflow || dims.textWidth <= 0) return;

    const totalDistance = dims.textWidth + spacing;
    const duration = (totalDistance / speed) * 1000;

    const animation = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(scrollAnim, {
          toValue: -totalDistance,
          duration: duration,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
        Animated.timing(scrollAnim, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );

    animation.start();

    return () => {
      animation.stop();
    };
  }, [isAppActive, isOverflow, dims.textWidth, dims.containerWidth, text, speed, delay, spacing, scrollAnim]);

  const { measureStyle, contentTextStyle } = useMemo(() => {
    const flattenedStyle = StyleSheet.flatten(style) || {};
    const mStyle: TextStyle = {
      ...flattenedStyle,
      flex: 0,
      flexGrow: 0,
      flexShrink: 0,
      width: undefined,
      minWidth: undefined,
      maxWidth: undefined,
      margin: 0,
      marginLeft: 0,
      marginRight: 0,
      marginHorizontal: 0,
      padding: 0,
      paddingLeft: 0,
      paddingRight: 0,
      paddingHorizontal: 0,
    };
    const cStyle: TextStyle = {
      ...flattenedStyle,
      flex: 0,
      flexGrow: 0,
      flexShrink: 0,
      width: isOverflow ? dims.textWidth : undefined,
      minWidth: undefined,
      maxWidth: undefined,
    };
    return { measureStyle: mStyle, contentTextStyle: cStyle };
  }, [style, isOverflow, dims.textWidth]);

  if (!text) return null;

  const alignSelfValue = isOverflow
    ? 'flex-start'
    : align === 'center'
      ? 'center'
      : align === 'right'
        ? 'flex-end'
        : 'flex-start';

  return (
    <View
      style={[{ overflow: 'hidden', width: '100%', minWidth: 0, justifyContent: 'center' }, containerStyle]}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 0) {
          setDims((prev) => (prev.containerWidth === w ? prev : { ...prev, containerWidth: w }));
        }
      }}
    >
      <View
        style={{ position: 'absolute', opacity: 0, top: 0, left: 0, width: 10000, flexDirection: 'row', flexWrap: 'nowrap' }}
        pointerEvents="none"
      >
        <Text
          style={measureStyle}
          numberOfLines={1}
          onLayout={(e) => {
            const w = Math.ceil(e.nativeEvent.layout.width);
            if (w > 0) {
              setDims((prev) => (prev.textWidth === w ? prev : { ...prev, textWidth: w }));
            }
          }}
        >
          {text}
        </Text>
      </View>

      {isOverflow ? (
        <Animated.View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexWrap: 'nowrap',
            alignSelf: alignSelfValue,
            transform: [{ translateX: scrollAnim }],
          }}
        >
          <Text style={contentTextStyle} numberOfLines={1} ellipsizeMode="clip">
            {text}
          </Text>
          <Text style={[contentTextStyle, { marginLeft: spacing }]} numberOfLines={1} ellipsizeMode="clip">
            {text}
          </Text>
        </Animated.View>
      ) : (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexWrap: 'nowrap',
            alignSelf: alignSelfValue,
          }}
        >
          <Text style={contentTextStyle} numberOfLines={1} ellipsizeMode="clip">
            {text}
          </Text>
        </View>
      )}
    </View>
  );
};

export const MarqueeText = React.memo(MarqueeTextInner, (prev, next) => {
  return (
    prev.text === next.text &&
    prev.speed === next.speed &&
    prev.delay === next.delay &&
    prev.spacing === next.spacing &&
    prev.align === next.align &&
    areStylesEqual(prev.style, next.style) &&
    areStylesEqual(prev.containerStyle, next.containerStyle)
  );
});