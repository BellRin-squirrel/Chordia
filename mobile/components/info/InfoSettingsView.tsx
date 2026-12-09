import React, { useState } from 'react';
import { 
  View, Text, TouchableOpacity, ScrollView, Switch, Modal, useWindowDimensions, TextInput, Platform, StyleSheet
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Slider from '@react-native-community/slider';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { styles } from '../../styles/styles';
import { LANGUAGES, LanguageCode, t } from '../../utils/i18n';
import { LanguageSelectModal } from '../LanguageSelectModal';

const PRESET_COLORS = [
  { r: 79, g: 70, b: 229 }, { r: 0, g: 122, b: 255 }, { r: 52, g: 199, b: 89 },
  { r: 255, g: 45, b: 85 }, { r: 255, g: 149, b: 0 }, { r: 175, g: 82, b: 222 },
  { r: 255, g: 167, b: 255 }, { r: 255, g: 204, b: 0 }, { r: 90, g: 200, b: 250 },
];

export const InfoSettingsView = ({
  dynamicStyles, themeColor, textColor, isCustomTheme, isDark, appearanceMode = 'system', changeAppearanceMode,
  bgMixRatio = 12, changeBgMixRatio,
  soundCheckEnabled = false, changeSoundCheckEnabled,
  themeR, themeG, themeB, recentColors, setThemeR, setThemeG, setThemeB,
  showRGBModal, setShowRGBModal, saveColor, applyCustomColor,
  audioEngine, changeAudioEngine, showFocusTab, toggleFocusTab,
  showSyncTab, toggleSyncTab, showPlaylistTypeIcon, toggleShowPlaylistTypeIcon,
  language = 'ja', changeLanguage,
  renderHeader, safePadding, isLandscape, pushView
}: any) => {
  const { width } = useWindowDimensions();
  const modalContentWidth = isLandscape ? Math.min(width * 0.9, 600) : width * 0.85;
  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const screenBg = dynamicStyles.screenBg || dynamicStyles.bg;

  const [langModalVisible, setLangModalVisible] = useState(false);
  const currentLangObj = LANGUAGES.find(l => l.code === language) || LANGUAGES[0];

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
              style={[styles.colorPreset, { backgroundColor: `rgb(${c.r},${c.g},${c.b})` }, !isCustomTheme && themeR === c.r && themeG === c.g && { borderWidth: 3, borderColor: dynamicStyles.text }]} 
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
        <View style={{ flexDirection: 'row', backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card, borderRadius: 18, overflow: 'hidden', marginTop: 12, borderWidth: useLiquidGlass ? 0 : 1, borderColor: dynamicStyles.border }}>
          {useLiquidGlass && <GlassView pointerEvents="none" glassEffectStyle="regular" colorScheme={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />}
          {(['system', 'light', 'dark'] as const).map((mode) => {
            const selected = appearanceMode === mode;
            const label = mode === 'system' ? 'appearance_mode_system' : mode === 'light' ? 'appearance_mode_light' : 'appearance_mode_dark';
            return (
              <TouchableOpacity
                key={mode}
                onPress={() => changeAppearanceMode(mode)}
                style={{ flex: 1, paddingVertical: 13, alignItems: 'center', backgroundColor: selected && !useLiquidGlass ? themeColor : 'transparent' }}
              >
                {useLiquidGlass && selected && <GlassView pointerEvents="none" glassEffectStyle="regular" colorScheme={isDark ? 'dark' : 'light'} tintColor={themeColor} style={StyleSheet.absoluteFill} />}
                <Text style={{ color: selected ? textColor : dynamicStyles.text, fontSize: 13, fontWeight: '600' }}>{t(label, language)}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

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
        <View style={{ flexDirection: 'row', backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card, borderRadius: 25, overflow: 'hidden', marginTop: 15, borderWidth: useLiquidGlass ? 0 : 1, borderColor: dynamicStyles.border }}>
          {useLiquidGlass && (
            <GlassView
              pointerEvents="none"
              glassEffectStyle="regular"
              colorScheme={isDark ? 'dark' : 'light'}
              style={StyleSheet.absoluteFill}
            />
          )}
          <TouchableOpacity 
            style={{ flex: 1, padding: 15, alignItems: 'center', backgroundColor: audioEngine === 'rntp' && !useLiquidGlass ? themeColor : 'transparent', borderRadius: 25, overflow: 'hidden' }}
            onPress={() => changeAudioEngine('rntp')}
          >
            {useLiquidGlass && audioEngine === 'rntp' && (
              <GlassView
                pointerEvents="none"
                glassEffectStyle="regular"
                colorScheme={isDark ? 'dark' : 'light'}
                tintColor={themeColor}
                style={StyleSheet.absoluteFill}
              />
            )}
            <Text style={{ color: audioEngine === 'rntp' ? textColor : dynamicStyles.text, fontWeight: 'bold' }}>
              {t('rntp_label', language)}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={{ flex: 1, padding: 15, alignItems: 'center', backgroundColor: audioEngine === 'expo-av' && !useLiquidGlass ? themeColor : 'transparent', borderRadius: 25, overflow: 'hidden' }}
            onPress={() => changeAudioEngine('expo-av')}
          >
            {useLiquidGlass && audioEngine === 'expo-av' && (
              <GlassView
                pointerEvents="none"
                glassEffectStyle="regular"
                colorScheme={isDark ? 'dark' : 'light'}
                tintColor={themeColor}
                style={StyleSheet.absoluteFill}
              />
            )}
            <Text style={{ color: audioEngine === 'expo-av' ? textColor : dynamicStyles.text, fontWeight: 'bold' }}>
              {t('expo_label', language)}
            </Text>
          </TouchableOpacity>
        </View>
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

          {/* 音量ブースト・微調整設定 */}
          <TouchableOpacity 
            style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20 }}
            onPress={() => pushView && pushView('VOLUME_BOOST')}
            activeOpacity={0.6}
          >
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: 'bold' }}>
                {t('menu_volume_boost', language)}
              </Text>
              <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 4 }}>
                {t('menu_volume_boost_sub', language)}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={dynamicStyles.subText} />
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* カスタムRGBモーダル */}
      <Modal visible={showRGBModal} transparent animationType="fade" supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
        <View style={styles.modalOverlay}>
          <View style={[styles.rgbModalContent, { width: modalContentWidth, padding: 20, backgroundColor: isDark ? '#000000' : '#ffffff' }]}>
            <Text style={[styles.modalTitle, { color: dynamicStyles.text, marginBottom: isLandscape ? 10 : 20, fontSize: isLandscape ? 16 : 18 }]}>
              {t('custom_color_title', language)}
            </Text>
            <View style={{ flexDirection: isLandscape ? 'row' : 'column', alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ alignItems: 'center', marginRight: isLandscape ? 25 : 0, marginBottom: isLandscape ? 0 : 20 }}>
                <View style={[styles.colorBoxBig, { backgroundColor: themeColor, width: isLandscape ? 100 : 120, height: isLandscape ? 100 : 120 }]} />
                <Text style={[styles.rgbText, { color: dynamicStyles.text, marginTop: 8, fontSize: 14 }]}>{themeColor}</Text>
              </View>
              <View style={{ flex: isLandscape ? 1 : 0, width: '100%' }}>
                {[{ l: 'R', v: themeR, s: setThemeR, c: '#ef4444' }, { l: 'G', v: themeG, s: setThemeG, c: '#10b981' }, { l: 'B', v: themeB, s: setThemeB, c: '#3b82f6' }].map((item, i) => (
                  <View key={i} style={[styles.sliderRow, { marginBottom: isLandscape ? 6 : 10, alignItems: 'center' }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', width: 72, marginRight: 8 }}>
                      <Text style={[styles.sliderLabel, { color: item.c, width: 20, fontWeight: 'bold', fontSize: 16 }]}>{item.l}</Text>
                      <TextInput
                        style={{
                          width: 48,
                          height: 32,
                          borderRadius: 8,
                          backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)',
                          borderWidth: 1,
                          borderColor: isDark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.12)',
                          color: dynamicStyles.text,
                          fontSize: 14,
                          fontWeight: 'bold',
                          textAlign: 'center',
                          paddingVertical: 0,
                        }}
                        keyboardType="number-pad"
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
                      style={{ flex: 1 }} 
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
                  <View style={{ marginTop: isLandscape ? 10 : 15 }}>
                    <Text style={[styles.subLabel, { color: dynamicStyles.subText, fontSize: 12 }]}>
                      {t('recent_settings', language)}
                    </Text>
                    <View style={styles.recentRow}>
                      {recentColors.map((rc: any, idx: number) => (
                        <TouchableOpacity key={idx} onPress={() => { setThemeR(rc.r); setThemeG(rc.g); setThemeB(rc.b); }} style={[styles.recentCircle, { backgroundColor: `rgb(${rc.r},${rc.g},${rc.b})`, width: 24, height: 24 }]} />
                      ))}
                    </View>
                  </View>
                )}
              </View>
            </View>
            <View style={[styles.modalBtnRow, { marginTop: isLandscape ? 15 : 25 }]}>
              <TouchableOpacity
                onPress={() => setShowRGBModal(false)}
                style={[styles.modalBtnCancel, useLiquidGlass && { backgroundColor: 'transparent', borderRadius: 20, overflow: 'hidden' }]}
              >
                {useLiquidGlass && (
                  <GlassView
                    pointerEvents="none"
                    glassEffectStyle="regular"
                    colorScheme={isDark ? 'dark' : 'light'}
                    style={StyleSheet.absoluteFill}
                  />
                )}
                <Text style={{ color: '#8e8e93' }}>{t('cancel', language)}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={applyCustomColor}
                style={[styles.modalBtnApply, { backgroundColor: useLiquidGlass ? 'transparent' : themeColor }, useLiquidGlass && { overflow: 'hidden' }]}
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
                <Text style={{ color: textColor, fontWeight: 'bold' }}>{t('apply_color', language)}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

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