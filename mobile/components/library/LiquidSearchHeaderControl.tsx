import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Keyboard,
  Platform,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import {
  Button as SwiftUIButton,
  GlassEffectContainer,
  Host as SwiftUIHost,
  HStack,
  Image as SwiftUIImage,
} from '@expo/ui/swift-ui';
import {
  buttonBorderShape,
  buttonStyle,
  controlSize,
  foregroundStyle,
  frame,
  glassEffect,
  labelStyle,
} from '@expo/ui/swift-ui/modifiers';

const toSwiftUIColor = (color: string) => {
  if (!color) return '#007AFF';
  const rgbMatch = color.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    const hex = [rgbMatch[1], rgbMatch[2], rgbMatch[3]]
      .map((n) => Math.max(0, Math.min(255, parseInt(n, 10))).toString(16).padStart(2, '0'))
      .join('');
    return `#${hex}`;
  }
  return color;
};

interface LiquidSearchHeaderControlProps {
  isSearching: boolean;
  onOpenSearch: () => void;
  onCloseSearch: () => void;
  searchQuery: string;
  onChangeSearchQuery: (q: string) => void;
  placeholder: string;
  accessibilityLabel?: string;
  isDark: boolean;
  themeColor: string;
  dynamicStyles: any;
  topOffset: number;
  rightBaseMargin: number;
  leftReservedWidth: number;
  screenWidth: number;
  hasRightMenu?: boolean;
  renderRightCapsuleMenu?: () => React.ReactNode;
  renderRightSplitMenu?: () => React.ReactNode;
}

export const LiquidSearchHeaderControl: React.FC<LiquidSearchHeaderControlProps> = ({
  isSearching,
  onOpenSearch,
  onCloseSearch,
  searchQuery,
  onChangeSearchQuery,
  placeholder,
  accessibilityLabel,
  isDark,
  themeColor,
  dynamicStyles,
  topOffset,
  rightBaseMargin,
  leftReservedWidth,
  screenWidth,
  hasRightMenu = false,
  renderRightCapsuleMenu,
  renderRightSplitMenu,
}) => {
  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const swiftUIColor = toSwiftUIColor(themeColor);

  const [showExpandedBar, setShowExpandedBar] = useState(isSearching);
  const expandAnim = useRef(new Animated.Value(isSearching ? 1 : 0)).current;
  const inputRef = useRef<TextInput>(null);
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const searchRightPosition = rightBaseMargin + (hasRightMenu ? 54 : 0);
  const expandedWidth = Math.min(
    Math.max(120, screenWidth - leftReservedWidth - searchRightPosition),
    380
  );

  useEffect(() => {
    if (focusTimerRef.current) {
      clearTimeout(focusTimerRef.current);
      focusTimerRef.current = null;
    }

    if (isSearching) {
      setShowExpandedBar(true);
      expandAnim.stopAnimation();
      Animated.spring(expandAnim, {
        toValue: 1,
        damping: 26,
        stiffness: 280,
        mass: 0.85,
        useNativeDriver: false,
      }).start();

      focusTimerRef.current = setTimeout(() => {
        inputRef.current?.focus();
      }, 90);
    } else {
      Keyboard.dismiss();
      expandAnim.stopAnimation();
      Animated.timing(expandAnim, {
        toValue: 0,
        duration: 210,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start(({ finished }) => {
        if (finished) {
          setShowExpandedBar(false);
        }
      });
    }

    return () => {
      if (focusTimerRef.current) {
        clearTimeout(focusTimerRef.current);
        focusTimerRef.current = null;
      }
    };
  }, [isSearching, expandAnim]);

  const animatedWidth = expandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [44, expandedWidth],
  });

  const barOpacity = expandAnim.interpolate({
    inputRange: [0, 0.12, 1],
    outputRange: [0, 1, 1],
  });

  const contentOpacity = expandAnim.interpolate({
    inputRange: [0, 0.35, 1],
    outputRange: [0, 0, 1],
  });

  const idlePillOpacity = expandAnim.interpolate({
    inputRange: [0, 0.2, 1],
    outputRange: [1, 0, 0],
  });

  const splitMenuOpacity = expandAnim.interpolate({
    inputRange: [0, 0.2, 1],
    outputRange: [0, 1, 1],
  });

  const renderIdleControl = () => {
    if (Platform.OS === 'ios') {
      if (hasRightMenu) {
        return (
          <SwiftUIHost matchContents colorScheme={isDark ? 'dark' : 'light'}>
            <GlassEffectContainer spacing={0}>
              <HStack
                alignment="center"
                spacing={0}
                modifiers={[
                  frame({ width: 92, height: 44, alignment: 'center' }),
                  glassEffect({
                    shape: 'capsule',
                    glass: { variant: 'regular', interactive: true },
                  }),
                ]}
              >
                <SwiftUIButton
                  onPress={onOpenSearch}
                  modifiers={[
                    buttonStyle('plain'),
                    frame({ width: 42, height: 44, alignment: 'center' }),
                  ]}
                >
                  <HStack modifiers={[frame({ width: 42, height: 44, alignment: 'center' })]}>
                    <SwiftUIImage systemName="magnifyingglass" size={18} color={swiftUIColor} />
                  </HStack>
                </SwiftUIButton>

                {renderRightCapsuleMenu?.()}
              </HStack>
            </GlassEffectContainer>
          </SwiftUIHost>
        );
      }

      return (
        <SwiftUIHost matchContents colorScheme={isDark ? 'dark' : 'light'}>
          <SwiftUIButton
            label={accessibilityLabel || placeholder}
            systemImage="magnifyingglass"
            onPress={onOpenSearch}
            modifiers={[
              buttonStyle(useLiquidGlass ? 'glass' : 'bordered'),
              controlSize('extraLarge'),
              labelStyle('iconOnly'),
              buttonBorderShape('circle'),
              foregroundStyle(swiftUIColor),
            ]}
          />
        </SwiftUIHost>
      );
    }

    return (
      <View
        style={{
          height: 44,
          width: hasRightMenu ? 92 : 44,
          borderRadius: 22,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: hasRightMenu ? 'space-evenly' : 'center',
          backgroundColor: isDark ? 'rgba(38,38,42,0.92)' : 'rgba(255,255,255,0.92)',
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: isDark ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.09)',
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 3 },
          shadowOpacity: isDark ? 0.35 : 0.1,
          shadowRadius: 8,
          elevation: 5,
        }}
      >
        <TouchableOpacity
          onPress={onOpenSearch}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel || placeholder}
          activeOpacity={0.6}
          style={{ width: 42, height: 44, justifyContent: 'center', alignItems: 'center' }}
        >
          <Ionicons name="search" size={20} color={themeColor} />
        </TouchableOpacity>
        {hasRightMenu && renderRightCapsuleMenu?.()}
      </View>
    );
  };

  return (
    <>
      {/* 1. 待機時：純正 SwiftUI Liquid Glass 統合カプセル（または単体丸ボタン） */}
      <Animated.View
        pointerEvents={showExpandedBar ? 'none' : 'box-none'}
        style={{
          position: 'absolute',
          top: topOffset,
          right: rightBaseMargin,
          zIndex: 43,
          opacity: idlePillOpacity,
        }}
      >
        {renderIdleControl()}
      </Animated.View>

      {/* 2. 検索展開時：右端に残るメニュー丸ボタン（hasRightMenu時のみ） */}
      {hasRightMenu && showExpandedBar && (
        <Animated.View
          pointerEvents={isSearching ? 'box-none' : 'none'}
          style={{
            position: 'absolute',
            top: topOffset,
            right: rightBaseMargin,
            zIndex: 45,
            opacity: splitMenuOpacity,
          }}
        >
          {renderRightSplitMenu?.()}
        </Animated.View>
      )}

      {/* 3. 検索展開時：滑らかに伸び縮みする検索バー */}
      {showExpandedBar && (
        <Animated.View
          style={{
            position: 'absolute',
            top: topOffset,
            right: searchRightPosition,
            zIndex: 44,
            width: animatedWidth,
            height: 44,
            borderRadius: 22,
            opacity: barOpacity,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 3 },
            shadowOpacity: useLiquidGlass ? (isDark ? 0.25 : 0.08) : (isDark ? 0.35 : 0.1),
            shadowRadius: 10,
            elevation: 5,
          }}
        >
          <View
            style={{
              flex: 1,
              borderRadius: 22,
              overflow: 'hidden',
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: 13,
              backgroundColor: useLiquidGlass
                ? 'transparent'
                : isDark
                  ? 'rgba(38,38,42,0.92)'
                  : 'rgba(242,242,247,0.95)',
              borderWidth: useLiquidGlass ? 0 : StyleSheet.hairlineWidth,
              borderColor: isDark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.08)',
            }}
          >
            {useLiquidGlass && (
              <GlassView
                pointerEvents="none"
                glassEffectStyle="regular"
                isInteractive
                colorScheme={isDark ? 'dark' : 'light'}
                style={StyleSheet.absoluteFill}
              />
            )}

            <Ionicons name="search" size={18} color={themeColor} style={{ marginRight: 8 }} />

            <Animated.View
              style={{
                flex: 1,
                minWidth: 0,
                flexDirection: 'row',
                alignItems: 'center',
                opacity: contentOpacity,
              }}
            >
              <TextInput
                ref={inputRef}
                style={{
                  flex: 1,
                  minWidth: 0,
                  color: dynamicStyles.text,
                  fontSize: 15,
                  paddingVertical: 0,
                }}
                placeholder={placeholder}
                placeholderTextColor={dynamicStyles.subText}
                value={searchQuery}
                onChangeText={onChangeSearchQuery}
                returnKeyType="search"
                onBlur={() => {
                  if (!searchQuery) {
                    onCloseSearch();
                  }
                }}
              />
              <TouchableOpacity
                onPress={onCloseSearch}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                activeOpacity={0.6}
              >
                <Ionicons
                  name="close-circle"
                  size={20}
                  color={dynamicStyles.subText}
                  style={{ marginLeft: 6 }}
                />
              </TouchableOpacity>
            </Animated.View>
          </View>
        </Animated.View>
      )}
    </>
  );
};