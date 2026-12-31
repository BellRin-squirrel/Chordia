import React, { useState, useEffect, useRef } from 'react';
import { 
  View, Text, TouchableOpacity, Modal, Animated, StyleSheet, ScrollView,
  useWindowDimensions, Platform 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import {
  Button as SwiftUIButton,
  GlassEffectContainer,
  Host as SwiftUIHost,
  Spacer,
  VStack,
} from '@expo/ui/swift-ui';
import {
  background,
  buttonBorderShape,
  buttonStyle,
  controlSize,
  foregroundStyle,
  frame,
  glassEffect,
  labelStyle,
} from '@expo/ui/swift-ui/modifiers';
import { 
  LANGUAGES, LANGUAGE_SELECTION_TITLES, t 
} from '../utils/i18n';
import { GlassActionButton } from './ui/GlassActionButton';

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

export const LanguageSelectModal = ({
  visible, currentLanguage = 'ja', onSelectLanguage, onClose,
  dynamicStyles, themeColor, textColor, isDark, canClose = false
}: any) => {
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const swiftUISubColor = toSwiftUIColor(dynamicStyles.subText || '#8e8e93');

  const glassBorderColor = isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(255, 255, 255, 0.78)';
  const backdropOverlayColor = isDark ? 'rgba(0, 0, 0, 0.48)' : 'rgba(0, 0, 0, 0.20)';

  const [titleIndex, setTitleIndex] = useState(0);
  const fadeAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!visible) return;

    const interval = setInterval(() => {
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }).start(() => {
        setTitleIndex((prev) => (prev + 1) % LANGUAGE_SELECTION_TITLES.length);
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 350,
          useNativeDriver: true,
        }).start();
      });
    }, 2800);

    return () => clearInterval(interval);
  }, [visible]);

  const currentTitleObj = LANGUAGE_SELECTION_TITLES[titleIndex];

  if (!visible) return null;

  return (
    <Modal
      visible={true}
      transparent
      animationType="fade"
      supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}
      onRequestClose={canClose ? onClose : undefined}
    >
      <View style={[s.overlay, { backgroundColor: backdropOverlayColor }]}>
        <View style={[
          s.card, 
          {
            backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card, 
            borderColor: useLiquidGlass ? glassBorderColor : dynamicStyles.border,
            borderWidth: useLiquidGlass ? StyleSheet.hairlineWidth : 1.5,
            width: isLandscape ? Math.min(width * 0.9, 520) : '90%',
            maxHeight: height * 0.92,
            overflow: 'hidden',
          }
        ]}>
          {useLiquidGlass && (
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <SwiftUIHost style={StyleSheet.absoluteFill} colorScheme={isDark ? 'dark' : 'light'}>
                <GlassEffectContainer spacing={0}>
                  <VStack
                    modifiers={[
                      frame({ maxWidth: Infinity, maxHeight: Infinity }),
                      glassEffect({
                        shape: 'roundedRectangle',
                        cornerRadius: 24,
                        glass: { variant: 'regular', interactive: false },
                      }),
                    ]}
                  >
                    <VStack
                      modifiers={[
                        frame({ maxWidth: Infinity, maxHeight: Infinity }),
                        background(isDark ? '#1C1C1E8A' : '#FFFFFFAA'),
                      ]}
                    >
                      <Spacer />
                    </VStack>
                  </VStack>
                </GlassEffectContainer>
              </SwiftUIHost>
            </View>
          )}

          {/* ヘッダー */}
          <View style={s.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="globe-outline" size={22} color={themeColor} />
              <Text style={[s.headerTitle, { color: dynamicStyles.text }]}>Language</Text>
            </View>
            {canClose && (
              Platform.OS === 'ios' ? (
                <SwiftUIHost matchContents colorScheme={isDark ? 'dark' : 'light'}>
                  <SwiftUIButton
                    label={t('close', currentLanguage)}
                    systemImage="xmark"
                    onPress={onClose}
                    modifiers={[
                      buttonStyle(useLiquidGlass ? 'glass' : 'bordered'),
                      controlSize('regular'),
                      labelStyle('iconOnly'),
                      buttonBorderShape('circle'),
                      foregroundStyle(swiftUISubColor),
                    ]}
                  />
                </SwiftUIHost>
              ) : (
                <GlassActionButton
                  isDark={isDark}
                  onPress={onClose}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)',
                    justifyContent: 'center',
                    alignItems: 'center',
                  }}
                >
                  <Ionicons name="close" size={18} color={dynamicStyles.subText} />
                </GlassActionButton>
              )
            )}
          </View>

          <ScrollView style={{ flexShrink: 1 }} bounces={false} contentContainerStyle={{ paddingBottom: 2 }}>
            <View style={[s.titleContainer, isLandscape && { height: 34, marginBottom: 8 }]}>
              <Animated.Text style={[s.animatedText, { color: dynamicStyles.text, opacity: fadeAnim }]}>
                {currentTitleObj.text}
              </Animated.Text>
            </View>

            <View style={[s.gridContainer, isLandscape && { gap: 8 }]}>
              {LANGUAGES.map((lang) => {
                const isSelected = currentLanguage === lang.code;
                const itemBg = isSelected
                  ? themeColor
                  : useLiquidGlass
                    ? (isDark ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.72)')
                    : (isDark ? '#2c2c2e' : '#f2f2f7');
                const itemBorder = isSelected
                  ? themeColor
                  : useLiquidGlass
                    ? (isDark ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.10)')
                    : dynamicStyles.border;

                return (
                  <TouchableOpacity
                    key={lang.code}
                    style={[
                      s.langBtn,
                      isLandscape && { height: 52 },
                      {
                        backgroundColor: itemBg,
                        borderColor: itemBorder,
                        borderWidth: isSelected ? 1.5 : (useLiquidGlass ? StyleSheet.hairlineWidth : 1.5),
                      }
                    ]}
                    onPress={() => onSelectLanguage(lang.code)}
                    activeOpacity={0.7}
                  >
                    <Text style={[s.langLabel, { color: isSelected ? textColor : dynamicStyles.text }]}>
                      {lang.label}
                    </Text>
                    <Text style={[s.langEnglish, { color: isSelected ? textColor : dynamicStyles.subText }]}>
                      {lang.englishLabel}
                    </Text>

                    {isSelected && (
                      <Ionicons
                        name="checkmark-circle"
                        size={18}
                        color={textColor}
                        style={s.checkIcon}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  card: { borderRadius: 24, padding: 22, shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.3, shadowRadius: 20, elevation: 10 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  headerTitle: { fontSize: 18, fontWeight: 'bold' },
  titleContainer: { height: 48, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  animatedText: { fontSize: 14, fontWeight: 'bold', textAlign: 'center', lineHeight: 22, paddingHorizontal: 10 },
  gridContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between' },
  langBtn: { width: '48%', height: 60, borderRadius: 16, justifyContent: 'center', alignItems: 'center', position: 'relative' },
  langLabel: { fontSize: 16, fontWeight: 'bold', marginBottom: 2 },
  langEnglish: { fontSize: 11, opacity: 0.8 },
  checkIcon: { position: 'absolute', top: 6, right: 6 },
});