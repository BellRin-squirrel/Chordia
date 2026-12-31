import React, { useState, useEffect } from 'react';
import { 
  View, Text, TouchableOpacity, ScrollView, Switch, Modal, useWindowDimensions, TextInput, Platform, StyleSheet,
  Keyboard, KeyboardAvoidingView, InputAccessoryView, Pressable
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Slider from '@react-native-community/slider';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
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
import { styles } from '../../styles/styles';
import { LANGUAGES, LanguageCode, t } from '../../utils/i18n';
import { LanguageSelectModal } from '../LanguageSelectModal';
import { LiquidSegmentedControl } from '../ui/LiquidSegmentedControl';
import { GlassActionButton } from '../ui/GlassActionButton';

const RGB_INPUT_ACCESSORY_ID = 'chordia_rgb_number_pad_done';

const PRESET_COLORS = [
  { r: 79, g: 70, b: 229 }, { r: 0, g: 122, b: 255 }, { r: 52, g: 199, b: 89 },
  { r: 255, g: 45, b: 85 }, { r: 255, g: 149, b: 0 }, { r: 175, g: 82, b: 222 },
  { r: 255, g: 167, b: 255 }, { r: 255, g: 204, b: 0 }, { r: 90, g: 200, b: 250 },
];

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

export const InfoSettingsView = ({
  dynamicStyles, themeColor, textColor, isCustomTheme, isDark, appearanceMode = 'system', changeAppearanceMode,
  bgMixRatio = 12, changeBgMixRatio,
  soundCheckEnabled = false, changeSoundCheckEnabled,
  themeR, themeG, themeB, recentColors,
  showRGBModal, setShowRGBModal, saveColor, applyCustomColor,
  audioEngine, changeAudioEngine, showFocusTab, toggleFocusTab,
  showSyncTab, toggleSyncTab, showPlaylistTypeIcon, toggleShowPlaylistTypeIcon,
  showResetMenu = false, toggleShowResetMenu,
  language = 'ja', changeLanguage,
  renderHeader, safePadding, isLandscape, pushView
}: any) => {
  const { width, height } = useWindowDimensions();
  const modalContentWidth = isLandscape ? Math.min(width * 0.9, 600) : Math.min(width * 0.90, 420);
  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const screenBg = dynamicStyles.screenBg || dynamicStyles.bg;
  const swiftUITextColor = toSwiftUIColor(dynamicStyles.text || (isDark ? '#ffffff' : '#000000'));
  const swiftUISubColor = toSwiftUIColor(dynamicStyles.subText || '#8e8e93');

  const glassBorderColor = isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(255, 255, 255, 0.78)';
  const backdropOverlayColor = isDark ? 'rgba(0, 0, 0, 0.48)' : 'rgba(0, 0, 0, 0.20)';

  const [langModalVisible, setLangModalVisible] = useState(false);
  const [draftR, setDraftR] = useState(themeR);
  const [draftG, setDraftG] = useState(themeG);
  const [draftB, setDraftB] = useState(themeB);

  useEffect(() => {
    if (showRGBModal) {
      setDraftR(themeR);
      setDraftG(themeG);
      setDraftB(themeB);
    }
  }, [showRGBModal]);

  const draftThemeColor = `rgb(${draftR}, ${draftG}, ${draftB})`;
  const draftSwiftUIColor = toSwiftUIColor(draftThemeColor);
  const draftContrastTextColor = (draftR * 299 + draftG * 587 + draftB * 114) / 1000 >= 150 ? '#000000' : '#ffffff';

  const currentLangObj = LANGUAGES.find(l => l.code === language) || LANGUAGES[0];

  const handleCloseRgbModal = () => {
    Keyboard.dismiss();
    setShowRGBModal(false);
  };

  const handleApplyRgbModal = () => {
    Keyboard.dismiss();
    applyCustomColor(draftR, draftG, draftB);
  };

  return (
    <View style={{ flex: 1, backgroundColor: screenBg }}>
      <View style={{ position: 'absolute', top: -100, bottom: -100, left: -100, right: -100, backgroundColor: screenBg, zIndex: -1 }} />
      {renderHeader(t('settings_title', language))}
      
      <ScrollView contentContainerStyle={[safePadding, { paddingTop: 10 }]}>
        <Text style={[styles.recentHeader, { color: dynamicStyles.text, marginLeft: 0 }]}>
          {t('select_theme', language)}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 15 }}>
          {PRESET_COLORS.map((c, i) => (
            <TouchableOpacity 
              key={i} 
              onPress={() => saveColor(c.r, c.g, c.b, false)} 
              style={[styles.colorPreset, { backgroundColor: `rgb(${c.r},${c.g},${c.b})` }, !isCustomTheme && themeR === c.r && themeG === c.g && themeB === c.b && { borderWidth: 3, borderColor: dynamicStyles.text }]} 
            />
          ))}
          <TouchableOpacity 
            onPress={() => setShowRGBModal(true)} 
            style={[styles.colorPreset, isCustomTheme && { borderWidth: 3, borderColor: dynamicStyles.text }]}
          >
            {isCustomTheme ? (
              <View style={{ flex: 1, backgroundColor: themeColor, borderRadius: 25 }} />
            ) : (
              <LinearGradient colors={['#FF9A9E', '#A18CD1', '#84FAB0', '#F6D365']} style={{ flex: 1, borderRadius: 25 }} />
            )}
          </TouchableOpacity>
        </View>

        <Text style={[styles.recentHeader, { color: dynamicStyles.text, marginLeft: 0, marginTop: 30 }]}>
          {t('appearance_setting', language)}
        </Text>
        <LiquidSegmentedControl
          items={[
            { key: 'system', label: t('appearance_mode_system', language) },
            { key: 'light', label: t('appearance_mode_light', language) },
            { key: 'dark', label: t('appearance_mode_dark', language) },
          ]}
          selectedKey={appearanceMode}
          onSelect={(key) => changeAppearanceMode(key as 'system' | 'light' | 'dark')}
          themeColor={themeColor}
          selectedTextColor={textColor}
          unselectedTextColor={dynamicStyles.text}
          cardColor={dynamicStyles.card}
          borderColor={dynamicStyles.border}
          isDark={isDark}
          height={44}
          style={{ marginTop: 12 }}
        />

        {/* 背景カラー割合の調整スライダー */}
        <Text style={[styles.recentHeader, { color: dynamicStyles.text, marginLeft: 0, marginTop: 30 }]}>
          {t('bg_mix_setting', language)}
        </Text>
        <View style={{ backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card, borderRadius: 18, padding: 16, marginTop: 12, borderWidth: 1, borderColor: dynamicStyles.border, overflow: 'hidden' }}>
          {useLiquidGlass && <GlassView pointerEvents="none" glassEffectStyle="regular" colorScheme={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: screenBg, borderWidth: 1, borderColor: dynamicStyles.border }} />
              <Text style={{ color: dynamicStyles.text, fontSize: 15, fontWeight: 'bold', fontVariant: ['tabular-nums'] }}>
                {bgMixRatio}%
              </Text>
            </View>
            {bgMixRatio !== 12 && (
              <TouchableOpacity
                onPress={() => changeBgMixRatio && changeBgMixRatio(12)}
                style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)' }}
              >
                <Text style={{ color: themeColor, fontSize: 12, fontWeight: 'bold' }}>12%</Text>
              </TouchableOpacity>
            )}
          </View>
          <Slider
            style={{ width: '100%', height: 36 }}
            minimumValue={0}
            maximumValue={100}
            step={1}
            value={bgMixRatio}
            onValueChange={(val) => changeBgMixRatio && changeBgMixRatio(val)}
            minimumTrackTintColor={themeColor}
            maximumTrackTintColor={isDark ? '#3a3a3c' : '#e5e5ea'}
            thumbTintColor={themeColor}
          />
          <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 4, lineHeight: 17 }}>
            {t('bg_mix_desc', language)}
          </Text>
        </View>

        <Text style={[styles.recentHeader, { color: dynamicStyles.text, marginLeft: 0, marginTop: 40 }]}>
          {t('audio_engine', language)}
        </Text>
        <LiquidSegmentedControl
          items={[
            { key: 'rntp', label: t('rntp_label', language) },
            { key: 'expo-av', label: t('expo_label', language) },
          ]}
          selectedKey={audioEngine}
          onSelect={(key) => changeAudioEngine(key)}
          themeColor={themeColor}
          selectedTextColor={textColor}
          unselectedTextColor={dynamicStyles.text}
          cardColor={dynamicStyles.card}
          borderColor={dynamicStyles.border}
          isDark={isDark}
          height={48}
          style={{ marginTop: 15 }}
        />
        <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 10, lineHeight: 18 }}>
          {t('audio_engine_desc', language)}
        </Text>

        <Text style={[styles.recentHeader, { color: dynamicStyles.text, marginLeft: 0, marginTop: 40 }]}>
          {t('features_settings', language)}
        </Text>
        <View style={{ backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card, borderRadius: 15, marginTop: 15, overflow: 'hidden', borderWidth: 1, borderColor: dynamicStyles.border }}>
          {useLiquidGlass && (
            <GlassView
              pointerEvents="none"
              glassEffectStyle="regular"
              colorScheme={isDark ? 'dark' : 'light'}
              style={StyleSheet.absoluteFill}
            />
          )}
          {/* 言語設定 */}
          <TouchableOpacity 
            style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20 }}
            onPress={() => setLangModalVisible(true)}
            activeOpacity={0.6}
          >
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: 'bold' }}>
                {t('language_setting', language)}
              </Text>
              <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 4 }}>
                {t('language_setting_desc', language)}
              </Text>
            </View>
            <View style={{ borderRadius: 16, overflow: 'hidden' }}>
              {useLiquidGlass ? (
                <GlassView
                  pointerEvents="none"
                  glassEffectStyle="regular"
                  colorScheme={isDark ? 'dark' : 'light'}
                  style={StyleSheet.absoluteFill}
                />
              ) : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: useLiquidGlass ? 'transparent' : (isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)'), paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16 }}>
                <Text style={{ color: themeColor, fontWeight: 'bold', fontSize: 14 }}>{currentLangObj.label}</Text>
                <Ionicons name="chevron-forward" size={16} color={dynamicStyles.subText} />
              </View>
            </View>
          </TouchableOpacity>

          <View style={{ height: 1, backgroundColor: dynamicStyles.border, marginHorizontal: 20 }} />

          {/* 一定音量 */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20 }}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: 'bold' }}>{t('sound_check_title', language)}</Text>
              <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 4 }}>{t('sound_check_desc', language)}</Text>
            </View>
            <Switch
              value={soundCheckEnabled}
              onValueChange={(enabled) => changeSoundCheckEnabled(enabled)}
              trackColor={{ false: '#767577', true: themeColor }}
              thumbColor="#f4f3f4"
            />
          </View>

          <View style={{ height: 1, backgroundColor: dynamicStyles.border, marginHorizontal: 20 }} />

          {/* 同期タブ */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20 }}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: 'bold' }}>
                {t('sync_tab', language)}
              </Text>
              <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 4 }}>
                {t('sync_tab_desc', language)}
              </Text>
            </View>
            <Switch 
              value={showSyncTab} 
              onValueChange={(val) => toggleSyncTab(val)} 
              trackColor={{ false: "#767577", true: themeColor }}
              thumbColor={"#f4f3f4"}
            />
          </View>

          <View style={{ height: 1, backgroundColor: dynamicStyles.border, marginHorizontal: 20 }} />

          {/* 作業(Focus)モード */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20 }}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: 'bold' }}>
                {t('focus_tab', language)}
              </Text>
              <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 4 }}>
                {t('focus_tab_desc', language)}
              </Text>
            </View>
            <Switch 
              value={showFocusTab} 
              onValueChange={(val) => toggleFocusTab(val)} 
              trackColor={{ false: "#767577", true: themeColor }}
              thumbColor={"#f4f3f4"}
            />
          </View>

          <View style={{ height: 1, backgroundColor: dynamicStyles.border, marginHorizontal: 20 }} />

          {/* プレイリストの種類を明記 */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20 }}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: 'bold' }}>
                {t('playlist_type', language)}
              </Text>
              <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 4 }}>
                {t('playlist_type_desc', language)}
              </Text>
            </View>
            <Switch 
              value={showPlaylistTypeIcon} 
              onValueChange={(val) => toggleShowPlaylistTypeIcon(val)} 
              trackColor={{ false: "#767577", true: themeColor }}
              thumbColor={"#f4f3f4"}
            />
          </View>

          <View style={{ height: 1, backgroundColor: dynamicStyles.border, marginHorizontal: 20 }} />

          {/* イコライザ設定 */}
          <TouchableOpacity 
            style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20 }}
            onPress={() => pushView && pushView('EQUALIZER')}
            activeOpacity={0.6}
          >
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: 'bold' }}>
                {t('menu_equalizer', language)}
              </Text>
              <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 4 }}>
                {t('menu_equalizer_sub', language)}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={dynamicStyles.subText} />
          </TouchableOpacity>

          <View style={{ height: 1, backgroundColor: dynamicStyles.border, marginHorizontal: 20 }} />

          {/* 初期化機能有効化スイッチ（デフォルト無効） */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20 }}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: 'bold' }}>
                {t('reset_menu_toggle', language)}
              </Text>
              <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 4 }}>
                {t('reset_menu_toggle_desc', language)}
              </Text>
            </View>
            <Switch 
              value={showResetMenu} 
              onValueChange={(val) => toggleShowResetMenu && toggleShowResetMenu(val)} 
              trackColor={{ false: "#767577", true: themeColor }}
              thumbColor={"#f4f3f4"}
            />
          </View>
        </View>
      </ScrollView>

      {/* カスタムRGBモーダル */}
      {showRGBModal && (
        <Modal visible={true} transparent animationType="fade" supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']} onRequestClose={handleCloseRgbModal}>
          <KeyboardAvoidingView
            style={{ flex: 1, backgroundColor: backdropOverlayColor, justifyContent: 'center', alignItems: 'center', padding: 16 }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <Pressable style={StyleSheet.absoluteFill} onPress={Keyboard.dismiss} />

            <View
              style={[
                styles.rgbModalContent,
                {
                  width: modalContentWidth,
                  maxHeight: height * 0.9,
                  padding: 20,
                  backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card,
                  borderRadius: 24,
                  borderWidth: useLiquidGlass ? StyleSheet.hairlineWidth : 1.5,
                  borderColor: useLiquidGlass ? glassBorderColor : dynamicStyles.border,
                  overflow: 'hidden',
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: 10 },
                  shadowOpacity: isDark ? 0.35 : 0.14,
                  shadowRadius: 20,
                  elevation: 12,
                },
              ]}
            >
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

              {/* ヘッダー（タイトル＋右上のバツボタン） */}
              <Pressable
                onPress={Keyboard.dismiss}
                style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: isLandscape ? 10 : 18 }}
              >
                <Text style={[styles.modalTitle, { color: dynamicStyles.text, marginBottom: 0, fontSize: isLandscape ? 16 : 18 }]}>
                  {t('custom_color_title', language)}
                </Text>
                {Platform.OS === 'ios' ? (
                  <SwiftUIHost matchContents colorScheme={isDark ? 'dark' : 'light'}>
                    <SwiftUIButton
                      label={t('close', language)}
                      systemImage="xmark"
                      onPress={handleCloseRgbModal}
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
                    onPress={handleCloseRgbModal}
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
                )}
              </Pressable>

              <View style={{ flexDirection: isLandscape ? 'row' : 'column', alignItems: 'center', justifyContent: 'center' }}>
                <Pressable
                  onPress={Keyboard.dismiss}
                  style={{ alignItems: 'center', marginRight: isLandscape ? 22 : 0, marginBottom: isLandscape ? 0 : 16 }}
                >
                  <View style={[styles.colorBoxBig, { backgroundColor: draftThemeColor, width: isLandscape ? 92 : 108, height: isLandscape ? 92 : 108 }]} />
                  <Text style={[styles.rgbText, { color: dynamicStyles.text, marginTop: 8, fontSize: 13 }]}>{draftThemeColor}</Text>
                </Pressable>

                <View style={isLandscape ? { flex: 1, minWidth: 0 } : { width: '100%' }}>
                  {[{ l: 'R', v: draftR, s: setDraftR, c: '#ef4444' }, { l: 'G', v: draftG, s: setDraftG, c: '#10b981' }, { l: 'B', v: draftB, s: setDraftB, c: '#3b82f6' }].map((item, i) => (
                    <View key={i} style={[styles.sliderRow, { marginBottom: isLandscape ? 4 : 8, alignItems: 'center', minHeight: 40 }]}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', width: 76, marginRight: 8 }}>
                        <Text style={[styles.sliderLabel, { color: item.c, width: 20, fontWeight: 'bold', fontSize: 16 }]}>{item.l}</Text>
                        <TextInput
                          style={{
                            width: 50,
                            height: 34,
                            borderRadius: 10,
                            backgroundColor: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.72)',
                            borderWidth: StyleSheet.hairlineWidth,
                            borderColor: isDark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.12)',
                            color: dynamicStyles.text,
                            fontSize: 14,
                            fontWeight: 'bold',
                            textAlign: 'center',
                            paddingVertical: 0,
                          }}
                          keyboardType="number-pad"
                          returnKeyType="done"
                          inputAccessoryViewID={Platform.OS === 'ios' ? RGB_INPUT_ACCESSORY_ID : undefined}
                          onSubmitEditing={Keyboard.dismiss}
                          maxLength={3}
                          value={String(item.v)}
                          onChangeText={(text) => {
                            const num = parseInt(text.replace(/[^0-9]/g, ''), 10);
                            if (isNaN(num)) {
                              item.s(0);
                            } else {
                              item.s(Math.min(255, Math.max(0, num)));
                            }
                          }}
                          selectTextOnFocus
                        />
                      </View>
                      <Slider 
                        style={{ flex: 1, height: 40 }} 
                        minimumValue={0} 
                        maximumValue={255} 
                        step={1} 
                        value={item.v} 
                        onValueChange={item.s} 
                        minimumTrackTintColor={item.c}
                        maximumTrackTintColor={isDark ? '#3a3a3c' : '#e5e5ea'}
                      />
                    </View>
                  ))}
                  {recentColors.length > 0 && (
                    <View style={{ marginTop: isLandscape ? 6 : 10 }}>
                      <Text style={[styles.subLabel, { color: dynamicStyles.subText, fontSize: 12 }]}>
                        {t('recent_settings', language)}
                      </Text>
                      <View style={styles.recentRow}>
                        {recentColors.map((rc: any, idx: number) => (
                          <TouchableOpacity key={idx} onPress={() => { Keyboard.dismiss(); setDraftR(rc.r); setDraftG(rc.g); setDraftB(rc.b); }} style={[styles.recentCircle, { backgroundColor: `rgb(${rc.r},${rc.g},${rc.b})`, width: 24, height: 24 }]} />
                        ))}
                      </View>
                    </View>
                  )}
                </View>
              </View>

              {/* 下部：キャンセルボタン ＋ 設定ボタン */}
              <View style={{ flexDirection: 'row', gap: 12, marginTop: isLandscape ? 12 : 20 }}>
                {Platform.OS === 'ios' ? (
                  <>
                    <SwiftUIHost style={{ flex: 1, height: 48 }} colorScheme={isDark ? 'dark' : 'light'}>
                      <SwiftUIButton
                        label={t('cancel', language)}
                        onPress={handleCloseRgbModal}
                        modifiers={[
                          buttonStyle(useLiquidGlass ? 'glass' : 'bordered'),
                          buttonBorderShape('capsule'),
                          controlSize('large'),
                          foregroundStyle(swiftUITextColor),
                          frame({ maxWidth: Infinity, maxHeight: Infinity }),
                        ]}
                      />
                    </SwiftUIHost>
                    <SwiftUIHost style={{ flex: 1, height: 48 }} colorScheme={isDark ? 'dark' : 'light'}>
                      <SwiftUIButton
                        label={t('apply_color', language)}
                        onPress={handleApplyRgbModal}
                        modifiers={[
                          buttonStyle(useLiquidGlass ? 'glass' : 'bordered'),
                          buttonBorderShape('capsule'),
                          controlSize('large'),
                          foregroundStyle(draftSwiftUIColor),
                          frame({ maxWidth: Infinity, maxHeight: Infinity }),
                        ]}
                      />
                    </SwiftUIHost>
                  </>
                ) : (
                  <>
                    <GlassActionButton
                      isDark={isDark}
                      onPress={handleCloseRgbModal}
                      style={{ flex: 1, height: 48, borderRadius: 24, backgroundColor: isDark ? '#2c2c2e' : '#e5e7eb', justifyContent: 'center', alignItems: 'center' }}
                    >
                      <Text style={{ color: dynamicStyles.text, fontWeight: 'bold', fontSize: 15 }}>{t('cancel', language)}</Text>
                    </GlassActionButton>
                    <GlassActionButton
                      isDark={isDark}
                      glassTintColor={draftThemeColor}
                      onPress={handleApplyRgbModal}
                      style={{ flex: 1, height: 48, borderRadius: 24, backgroundColor: draftThemeColor, justifyContent: 'center', alignItems: 'center' }}
                    >
                      <Text style={{ color: draftContrastTextColor, fontWeight: 'bold', fontSize: 15 }}>{t('apply_color', language)}</Text>
                    </GlassActionButton>
                  </>
                )}
              </View>
            </View>

            {/* iOS テンキー上部「完了」アクセサリバー */}
            {Platform.OS === 'ios' && (
              <InputAccessoryView nativeID={RGB_INPUT_ACCESSORY_ID}>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'flex-end',
                    alignItems: 'center',
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    backgroundColor: isDark ? 'rgba(28,28,30,0.92)' : 'rgba(242,242,247,0.94)',
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: isDark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.12)',
                  }}
                >
                  <TouchableOpacity
                    onPress={Keyboard.dismiss}
                    activeOpacity={0.7}
                    style={{
                      paddingHorizontal: 16,
                      paddingVertical: 7,
                      borderRadius: 16,
                      backgroundColor: draftThemeColor,
                    }}
                  >
                    <Text style={{ color: draftContrastTextColor, fontWeight: '700', fontSize: 14 }}>
                      {t('done_btn', language)}
                    </Text>
                  </TouchableOpacity>
                </View>
              </InputAccessoryView>
            )}
          </KeyboardAvoidingView>
        </Modal>
      )}

      {/* 言語選択モーダル */}
      <LanguageSelectModal 
        visible={langModalVisible}
        currentLanguage={language}
        onSelectLanguage={(newLang: LanguageCode) => {
          changeLanguage(newLang);
          setLangModalVisible(false);
        }}
        onClose={() => setLangModalVisible(false)}
        dynamicStyles={dynamicStyles}
        themeColor={themeColor}
        textColor={textColor}
        isDark={isDark}
        canClose={true}
      />
    </View>
  );
};