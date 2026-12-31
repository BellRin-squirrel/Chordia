import React, { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Slider from '@react-native-community/slider';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import {
  Button as SwiftUIButton,
  Divider as SwiftUIDivider,
  Host as SwiftUIHost,
  Menu as SwiftUIMenu,
  RNHostView,
} from '@expo/ui/swift-ui';
import { t } from '../../utils/i18n';
import { SongCustomEqualizer, normalizeCustomEqualizer } from '../../utils/equalizer';
import { BUILTIN_PRESETS, BuiltInPreset, CustomPreset } from './InfoEqualizerView';

export const CUSTOM_EQ_KEEP_SENTINEL = '__KEEP__';
const STORAGE_CUSTOM_PRESETS_KEY = 'chordia_custom_equalizer_presets';

const FREQ_LABELS = ['32Hz', '64Hz', '125Hz', '250Hz', '500Hz', '1kHz', '2kHz', '4kHz', '8kHz', '16kHz'];
const ZERO_GAINS = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

interface SongCustomEqSectionProps {
  value: SongCustomEqualizer | null | undefined | typeof CUSTOM_EQ_KEEP_SENTINEL;
  onChange: (next: SongCustomEqualizer | null | undefined | typeof CUSTOM_EQ_KEEP_SENTINEL) => void;
  dynamicStyles: any;
  themeColor: string;
  textColor: string;
  isDark: boolean;
  isMulti: boolean;
  language: string;
  disableGlassBackground?: boolean;
}

export const SongCustomEqSection: React.FC<SongCustomEqSectionProps> = ({
  value,
  onChange,
  dynamicStyles,
  themeColor,
  textColor,
  isDark,
  isMulti,
  language,
  disableGlassBackground = false,
}) => {
  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const showGlass = useLiquidGlass && !disableGlassBackground;
  const [pickerVisible, setPickerVisible] = useState(false);
  const [isAdjustExpanded, setIsAdjustExpanded] = useState(false);
  const [customPresets, setCustomPresets] = useState<CustomPreset[]>([]);
  const [sliderVersion, setSliderVersion] = useState(0);

  const isKeep = value === CUSTOM_EQ_KEEP_SENTINEL;
  const activeEq = isKeep ? undefined : normalizeCustomEqualizer(value);

  const loadCustomPresets = async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_CUSTOM_PRESETS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setCustomPresets(parsed);
      }
    } catch (e) {}
  };

  useEffect(() => {
    void loadCustomPresets();
  }, []);

  const getBuiltInLabel = (preset: BuiltInPreset) => {
    const key = `eq_preset_${preset.id}`;
    const label = t(key, language);
    return label !== key ? label : preset.name;
  };

  const displaySummary = isKeep
    ? t('keep_label', language)
    : activeEq
      ? activeEq.name || t('custom_eq_custom', language)
      : t('custom_eq_none', language);

  const handleSelectPreset = (name: string, preamp: number, gains: number[]) => {
    const safeGains = FREQ_LABELS.map((_, i) => {
      const n = Number(gains[i]);
      return Number.isFinite(n) ? Math.max(-12, Math.min(12, Math.round(n * 2) / 2)) : 0;
    });
    const safePreamp = Number.isFinite(Number(preamp))
      ? Math.max(-12, Math.min(12, Math.round(Number(preamp) * 2) / 2))
      : 0;
    onChange({ name, preamp: safePreamp, gains: safeGains });
    setSliderVersion((v) => v + 1);
    setPickerVisible(false);
  };

  const handleSelectCustomAsset = (preset: CustomPreset) => {
    let gains: number[] = [...ZERO_GAINS];
    if (Array.isArray(preset.bands) && preset.bands.length > 0) {
      if (typeof preset.bands[0] === 'number') {
        gains = FREQ_LABELS.map((_, i) => Number((preset.bands as any)[i]) || 0);
      } else {
        gains = FREQ_LABELS.map((freq, i) => {
          const matched = preset.bands.find((b) => b.freq === freq) || preset.bands[i];
          return Number(matched?.gain) || 0;
        });
      }
    }
    handleSelectPreset(preset.name, Number(preset.preamp) || 0, gains);
  };

  const handleBandGainChange = (index: number, rawVal: number) => {
    const rounded = Math.round(rawVal * 2) / 2;
    const baseGains = activeEq ? [...activeEq.gains] : [...ZERO_GAINS];
    if (baseGains[index] === rounded) return;
    baseGains[index] = rounded;
    onChange({
      name: t('custom_eq_custom', language),
      preamp: activeEq ? activeEq.preamp : 0,
      gains: baseGains,
    });
  };

  const handlePreampChange = (rawVal: number) => {
    const rounded = Math.round(rawVal * 2) / 2;
    const basePreamp = activeEq ? activeEq.preamp : 0;
    if (basePreamp === rounded) return;
    onChange({
      name: t('custom_eq_custom', language),
      preamp: rounded,
      gains: activeEq ? [...activeEq.gains] : [...ZERO_GAINS],
    });
  };

  const formatDb = (val: number) => {
    const str = Number.isInteger(val) ? String(val) : val.toFixed(1);
    return val > 0 ? `+${str}dB` : `${str}dB`;
  };

  const flatSurfaceBg = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.72)';
  const flatBorderColor = isDark ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.10)';

  const renderSelectorButtonContent = () => (
    <>
      {showGlass && (
        <GlassView
          pointerEvents="none"
          glassEffectStyle="regular"
          isInteractive
          colorScheme={isDark ? 'dark' : 'light'}
          style={StyleSheet.absoluteFill}
        />
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
        <Ionicons name="options-outline" size={18} color={activeEq ? themeColor : dynamicStyles.subText} />
        <Text
          style={{
            color: isKeep ? dynamicStyles.subText : activeEq ? themeColor : dynamicStyles.text,
            fontSize: 15,
            fontWeight: activeEq ? '700' : '500',
            flex: 1,
          }}
          numberOfLines={1}
        >
          {displaySummary}
        </Text>
      </View>
      <Ionicons name="chevron-down" size={18} color={dynamicStyles.subText} />
    </>
  );

  return (
    <View>
      <Text style={[s.label, { color: dynamicStyles.subText }]}>
        {t('custom_equalizer', language)}
      </Text>

      {/* iOS: SwiftUI 純正のプルダウンメニュー */}
      {Platform.OS === 'ios' ? (
        <SwiftUIHost matchContents colorScheme={isDark ? 'dark' : 'light'}>
          <SwiftUIMenu
            label={
              <RNHostView matchContents>
                <TouchableOpacity
                  style={[
                    s.selectorBtn,
                    {
                      backgroundColor: showGlass
                        ? 'transparent'
                        : disableGlassBackground
                          ? flatSurfaceBg
                          : dynamicStyles.card,
                      borderColor: activeEq
                        ? themeColor
                        : disableGlassBackground
                          ? flatBorderColor
                          : dynamicStyles.border,
                      borderWidth: showGlass ? 0 : StyleSheet.hairlineWidth,
                    },
                  ]}
                  activeOpacity={0.7}
                  onPress={() => void loadCustomPresets()}
                >
                  {renderSelectorButtonContent()}
                </TouchableOpacity>
              </RNHostView>
            }
          >
            {isMulti && (
              <SwiftUIButton
                label={t('keep_label', language)}
                systemImage={isKeep ? 'checkmark' : undefined}
                onPress={() => {
                  onChange(CUSTOM_EQ_KEEP_SENTINEL);
                  setIsAdjustExpanded(false);
                }}
              />
            )}
            <SwiftUIButton
              label={t('custom_eq_none', language)}
              systemImage={!isKeep && !activeEq ? 'checkmark' : undefined}
              onPress={() => {
                onChange(null);
                setIsAdjustExpanded(false);
              }}
            />
            <SwiftUIDivider />

            {customPresets.map((preset) => {
              const selected = !isKeep && activeEq?.name === preset.name;
              return (
                <SwiftUIButton
                  key={preset.id}
                  label={preset.name}
                  systemImage={selected ? 'checkmark' : undefined}
                  onPress={() => handleSelectCustomAsset(preset)}
                />
              );
            })}
            {customPresets.length > 0 && <SwiftUIDivider />}

            {BUILTIN_PRESETS.map((preset) => {
              const label = getBuiltInLabel(preset);
              const selected = !isKeep && activeEq?.name === label;
              return (
                <SwiftUIButton
                  key={preset.id}
                  label={label}
                  systemImage={selected ? 'checkmark' : undefined}
                  onPress={() => handleSelectPreset(label, preset.preamp, preset.gains)}
                />
              );
            })}
          </SwiftUIMenu>
        </SwiftUIHost>
      ) : (
        /* Android: 従来のタップ選択ボタン */
        <TouchableOpacity
          style={[
            s.selectorBtn,
            {
              backgroundColor: dynamicStyles.card,
              borderColor: activeEq ? themeColor : dynamicStyles.border,
            },
          ]}
          onPress={() => {
            void loadCustomPresets();
            setPickerVisible(true);
          }}
          activeOpacity={0.7}
        >
          {renderSelectorButtonContent()}
        </TouchableOpacity>
      )}

      <View style={s.actionRow}>
        <TouchableOpacity
          onPress={() => {
            if (!activeEq) {
              onChange({ name: t('custom_eq_custom', language), preamp: 0, gains: [...ZERO_GAINS] });
              setSliderVersion((v) => v + 1);
            }
            setIsAdjustExpanded((prev) => !prev);
          }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6 }}
        >
          <Ionicons name={isAdjustExpanded ? 'chevron-up' : ('sliders-outline' as any)} size={15} color={themeColor} />
          <Text style={{ color: themeColor, fontSize: 13, fontWeight: '600' }}>
            {t('custom_eq_adjust_toggle', language)}
          </Text>
        </TouchableOpacity>

        {activeEq && (
          <TouchableOpacity
            onPress={() => {
              onChange(null);
              setIsAdjustExpanded(false);
              setSliderVersion((v) => v + 1);
            }}
            style={{ paddingVertical: 6 }}
          >
            <Text style={{ color: '#ef4444', fontSize: 13, fontWeight: '600' }}>
              {t('custom_eq_clear_btn', language)}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* 個別微調整スライダーコンテナ */}
      {isAdjustExpanded && activeEq && (
        <View
          style={[
            s.sliderBox,
            {
              backgroundColor: showGlass
                ? 'transparent'
                : disableGlassBackground
                  ? flatSurfaceBg
                  : dynamicStyles.card,
              borderColor: disableGlassBackground ? flatBorderColor : dynamicStyles.border,
              borderWidth: showGlass ? 0 : StyleSheet.hairlineWidth,
            },
          ]}
        >
          {showGlass && (
            <GlassView
              pointerEvents="none"
              glassEffectStyle="regular"
              colorScheme={isDark ? 'dark' : 'light'}
              style={StyleSheet.absoluteFill}
            />
          )}

          <View style={[s.bandRow, { paddingBottom: 10, marginBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: dynamicStyles.border }]}>
            <Text style={[s.bandLabel, { color: themeColor }]}>{t('equalizer_preamp', language)}</Text>
            <Slider
              key={`song-eq-preamp-${sliderVersion}`}
              style={{ flex: 1 }}
              minimumValue={-12}
              maximumValue={12}
              step={0.5}
              value={activeEq.preamp}
              onValueChange={handlePreampChange}
              minimumTrackTintColor={themeColor}
              maximumTrackTintColor={isDark ? '#3a3a3c' : '#e5e5ea'}
              thumbTintColor={themeColor}
            />
            <Text style={[s.gainText, { color: activeEq.preamp !== 0 ? themeColor : dynamicStyles.subText }]}>
              {formatDb(activeEq.preamp)}
            </Text>
          </View>

          {FREQ_LABELS.map((freq, idx) => (
            <View key={freq} style={s.bandRow}>
              <Text style={[s.bandLabel, { color: dynamicStyles.text }]}>{freq}</Text>
              <Slider
                key={`song-eq-${freq}-${sliderVersion}`}
                style={{ flex: 1 }}
                minimumValue={-12}
                maximumValue={12}
                step={0.5}
                value={activeEq.gains[idx] || 0}
                onValueChange={(v) => handleBandGainChange(idx, v)}
                minimumTrackTintColor={themeColor}
                maximumTrackTintColor={isDark ? '#3a3a3c' : '#e5e5ea'}
                thumbTintColor={themeColor}
              />
              <Text style={[s.gainText, { color: (activeEq.gains[idx] || 0) !== 0 ? themeColor : dynamicStyles.subText }]}>
                {formatDb(activeEq.gains[idx] || 0)}
              </Text>
            </View>
          ))}
        </View>
      )}

      {/* Android フォールバック用の選択モーダル */}
      {Platform.OS !== 'ios' && (
        <Modal visible={pickerVisible} transparent animationType="fade">
          <TouchableWithoutFeedback onPress={() => setPickerVisible(false)}>
            <View style={s.modalOverlay}>
              <TouchableWithoutFeedback>
                <View style={[s.modalCard, { backgroundColor: dynamicStyles.card, borderColor: dynamicStyles.border }]}>
                  <View style={s.modalHeader}>
                    <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: 'bold' }}>
                      {t('custom_eq_select_title', language)}
                    </Text>
                    <TouchableOpacity onPress={() => setPickerVisible(false)} hitSlop={8}>
                      <Ionicons name="close-circle" size={24} color={dynamicStyles.subText} />
                    </TouchableOpacity>
                  </View>

                  <ScrollView style={{ maxHeight: 360 }} showsVerticalScrollIndicator={false}>
                    {isMulti && (
                      <TouchableOpacity
                        style={[s.optionRow, { borderBottomColor: dynamicStyles.border }]}
                        onPress={() => { onChange(CUSTOM_EQ_KEEP_SENTINEL); setIsAdjustExpanded(false); setPickerVisible(false); }}
                      >
                        <Text style={{ color: isKeep ? themeColor : dynamicStyles.subText, fontSize: 15, fontWeight: isKeep ? 'bold' : 'normal' }}>
                          {t('keep_label', language)}
                        </Text>
                        {isKeep && <Ionicons name="checkmark" size={18} color={themeColor} />}
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      style={[s.optionRow, { borderBottomColor: dynamicStyles.border }]}
                      onPress={() => { onChange(null); setIsAdjustExpanded(false); setPickerVisible(false); }}
                    >
                      <Text style={{ color: !isKeep && !activeEq ? themeColor : dynamicStyles.text, fontSize: 15, fontWeight: !isKeep && !activeEq ? 'bold' : 'normal' }}>
                        {t('custom_eq_none', language)}
                      </Text>
                      {!isKeep && !activeEq && <Ionicons name="checkmark" size={18} color={themeColor} />}
                    </TouchableOpacity>

                    {customPresets.length > 0 && (
                      <>
                        <Text style={[s.sectionHeader, { color: dynamicStyles.subText }]}>
                          {t('equalizer_custom_assets_subtitle', language)}
                        </Text>
                        {customPresets.map((preset) => {
                          const selected = !isKeep && activeEq?.name === preset.name;
                          return (
                            <TouchableOpacity
                              key={preset.id}
                              style={[s.optionRow, { borderBottomColor: dynamicStyles.border }]}
                              onPress={() => handleSelectCustomAsset(preset)}
                            >
                              <Text style={{ color: selected ? themeColor : dynamicStyles.text, fontSize: 15, fontWeight: selected ? 'bold' : 'normal', flex: 1 }} numberOfLines={1}>
                                {preset.name}
                              </Text>
                              {selected && <Ionicons name="checkmark" size={18} color={themeColor} />}
                            </TouchableOpacity>
                          );
                        })}
                      </>
                    )}

                    <Text style={[s.sectionHeader, { color: dynamicStyles.subText }]}>
                      {t('equalizer_builtin_presets_subtitle', language)}
                    </Text>
                    {BUILTIN_PRESETS.map((preset) => {
                      const label = getBuiltInLabel(preset);
                      const selected = !isKeep && activeEq?.name === label;
                      return (
                        <TouchableOpacity
                          key={preset.id}
                          style={[s.optionRow, { borderBottomColor: dynamicStyles.border }]}
                          onPress={() => handleSelectPreset(label, preset.preamp, preset.gains)}
                        >
                          <Text style={{ color: selected ? themeColor : dynamicStyles.text, fontSize: 15, fontWeight: selected ? 'bold' : 'normal', flex: 1 }} numberOfLines={1}>
                            {label}
                          </Text>
                          {selected && <Ionicons name="checkmark" size={18} color={themeColor} />}
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>

                  <TouchableOpacity
                    style={[s.closeBtn, { backgroundColor: themeColor }]}
                    onPress={() => setPickerVisible(false)}
                  >
                    <Text style={{ color: textColor, fontWeight: 'bold', fontSize: 14 }}>{t('close', language)}</Text>
                  </TouchableOpacity>
                </View>
              </TouchableWithoutFeedback>
            </View>
          </TouchableWithoutFeedback>
        </Modal>
      )}
    </View>
  );
};

const s = StyleSheet.create({
  label: { fontSize: 12, fontWeight: 'bold', marginBottom: 6, marginLeft: 4 },
  selectorBtn: {
    height: 48,
    borderRadius: 14,
    paddingHorizontal: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  actionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 4, marginTop: 4 },
  sliderBox: { borderRadius: 14, padding: 14, borderWidth: 1, marginTop: 6, gap: 6, overflow: 'hidden' },
  bandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bandLabel: { width: 64, fontSize: 12, fontWeight: 'bold' },
  gainText: { width: 52, fontSize: 11, fontWeight: 'bold', textAlign: 'right', fontVariant: ['tabular-nums'] },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalCard: { width: '100%', maxWidth: 380, borderRadius: 22, padding: 18, borderWidth: 1.5 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  sectionHeader: { fontSize: 11, fontWeight: 'bold', marginTop: 14, marginBottom: 4, marginLeft: 4 },
  optionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  closeBtn: { height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center', marginTop: 14 },
});