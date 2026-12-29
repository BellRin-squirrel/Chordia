import React, { useState, useEffect, useMemo } from 'react';
import { 
  View, Text, TouchableOpacity, ScrollView, Modal, 
  TouchableWithoutFeedback, StyleSheet, useWindowDimensions, KeyboardAvoidingView, Platform 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import {
  Button as SwiftUIButton,
  Host as SwiftUIHost,
  Menu as SwiftUIMenu,
  RNHostView,
} from '@expo/ui/swift-ui';
import {
  buttonBorderShape,
  buttonStyle,
  controlSize,
  foregroundStyle,
  frame,
  labelStyle,
} from '@expo/ui/swift-ui/modifiers';
import { t } from '../../utils/i18n';
import { GlassActionButton } from '../ui/GlassActionButton';
import { GlassTextInput } from '../ui/GlassTextInput';
import { showNativeAlert, showNativeTextPrompt } from '../../modules/chordia-native-menu';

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

const createDefaultFilter = (tag: string = 'artist'): any => {
  const isNum = ['year', 'track', 'disc', 'bpm'].includes(tag);
  return {
    type: 'filter',
    tag,
    op: isNum ? 'equals' : 'contains',
    val: '',
  };
};

const createDefaultGroup = (): any => ({
  type: 'group',
  match: 'all',
  items: [createDefaultFilter('artist')],
});

export const SmartPlaylistEditorModal = ({
  visible, mode = 'CREATE', initialPlaylist = null, initialName = '',
  onClose, onSave, dynamicStyles, themeColor, isDark, insets, language = 'ja'
}: any) => {
  const { width } = useWindowDimensions();
  const isLandscape = width > 500;
  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const swiftUIColor = toSwiftUIColor(themeColor);
  const swiftUITextColor = toSwiftUIColor(dynamicStyles.text || '#ffffff');
  const swiftUISubColor = toSwiftUIColor(dynamicStyles.subText || '#8e8e93');

  const glassTint = isDark ? 'rgba(28, 28, 32, 0.58)' : 'rgba(255, 255, 255, 0.64)';
  const glassReadabilityOverlay = isDark ? 'rgba(22, 22, 26, 0.24)' : 'rgba(255, 255, 255, 0.30)';
  const glassBorderColor = isDark ? 'rgba(255, 255, 255, 0.20)' : 'rgba(255, 255, 255, 0.78)';
  const backdropOverlayColor = isDark ? 'rgba(0, 0, 0, 0.42)' : 'rgba(0, 0, 0, 0.16)';
  const controlBg = isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(255, 255, 255, 0.62)';
  const controlBorderColor = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(0, 0, 0, 0.10)';

  const [playlistName, setPlaylistName] = useState('');
  const [rootGroup, setRootGroup] = useState<any>(createDefaultGroup());

  const hasPresetName = mode === 'CREATE' && typeof initialName === 'string' && initialName.trim().length > 0;

  const tagOptions = useMemo(() => [
    { key: 'title', label: t('smart_title_rule', language), type: 'string' },
    { key: 'artist', label: t('smart_artist_rule', language), type: 'string' },
    { key: 'album', label: t('smart_album_rule', language), type: 'string' },
    { key: 'genre', label: t('smart_genre_rule', language), type: 'string' },
    { key: 'album_artist', label: t('smart_album_artist_rule', language), type: 'string' },
    { key: 'composer', label: t('smart_composer_rule', language), type: 'string' },
    { key: 'year', label: t('smart_year_rule', language), type: 'number' },
    { key: 'track', label: t('smart_track_rule', language), type: 'number' },
    { key: 'disc', label: t('smart_disc_rule', language), type: 'number' },
    { key: 'bpm', label: t('smart_bpm_rule', language), type: 'number' },
    { key: 'lyric', label: t('smart_lyric_rule', language), type: 'string' },
    { key: 'comment', label: t('smart_comment_rule', language), type: 'string' },
  ], [language]);

  const stringOperators = useMemo(() => [
    { key: 'contains', label: t('op_contains', language) },
    { key: 'not_contains', label: t('op_not_contains', language) },
    { key: 'equals', label: t('op_equals', language) },
    { key: 'not_equals', label: t('op_not_equals', language) },
    { key: 'startswith', label: t('op_startswith', language) },
    { key: 'endswith', label: t('op_endswith', language) },
  ], [language]);

  const numberOperators = useMemo(() => [
    { key: 'equals', label: t('op_equals', language) },
    { key: 'not_equals', label: t('op_not_equals', language) },
    { key: 'greater', label: t('op_greater', language) },
    { key: 'less', label: t('op_less', language) },
    { key: 'range', label: t('op_range', language) },
  ], [language]);

  const [pickerConfig, setPickerConfig] = useState<{
    visible: boolean;
    title: string;
    options: { key: string; label: string }[];
    onSelect: (key: string) => void;
  }>({ visible: false, title: '', options: [], onSelect: () => {} });

  useEffect(() => {
    if (visible) {
      if (mode === 'EDIT' && initialPlaylist) {
        setPlaylistName(initialPlaylist.playlistName || '');
        if (initialPlaylist.conditions) {
          setRootGroup(JSON.parse(JSON.stringify(initialPlaylist.conditions)));
        } else {
          setRootGroup(createDefaultGroup());
        }
      } else {
        setPlaylistName(initialName ? initialName.trim() : '');
        setRootGroup(createDefaultGroup());
      }
    }
  }, [visible, mode, initialPlaylist, initialName]);

  const openPicker = (title: string, options: { key: string; label: string }[], onSelect: (key: string) => void) => {
    setPickerConfig({ visible: true, title, options, onSelect });
  };

  const handleSave = () => {
    const finalName = (hasPresetName ? initialName : playlistName).trim();
    if (mode === 'CREATE' && !finalName) {
      showNativeAlert(t('alert_timer_error_title', language), t('new_playlist_modal_desc', language));
      return;
    }
    onSave(finalName, rootGroup);
  };

  const updateItemInGroup = (group: any, path: number[], updater: (item: any) => any): any => {
    if (path.length === 0) return group;
    const [index, ...rest] = path;
    const newItems = [...group.items];
    if (rest.length === 0) {
      const updated = updater(newItems[index]);
      if (updated === null) {
        newItems.splice(index, 1);
      } else {
        newItems[index] = updated;
      }
    } else {
      newItems[index] = updateItemInGroup(newItems[index], rest, updater);
    }
    return { ...group, items: newItems };
  };

  const handleAddFilter = (path: number[]) => {
    const parentPath = path.slice(0, -1);
    const targetIdx = path[path.length - 1];

    if (path.length === 0) {
      setRootGroup((prev: any) => ({ ...prev, items: [...prev.items, createDefaultFilter()] }));
      return;
    }

    setRootGroup((prev: any) => {
      if (parentPath.length === 0) {
        const items = [...prev.items];
        items.splice(targetIdx + 1, 0, createDefaultFilter());
        return { ...prev, items };
      }
      return updateItemInGroup(prev, parentPath, (group) => {
        const items = [...group.items];
        items.splice(targetIdx + 1, 0, createDefaultFilter());
        return { ...group, items };
      });
    });
  };

  const handleAddSubGroup = (path: number[]) => {
    const parentPath = path.slice(0, -1);
    const targetIdx = path[path.length - 1];

    setRootGroup((prev: any) => {
      if (parentPath.length === 0) {
        const items = [...prev.items];
        items.splice(targetIdx + 1, 0, createDefaultGroup());
        return { ...prev, items };
      }
      return updateItemInGroup(prev, parentPath, (group) => {
        const items = [...group.items];
        items.splice(targetIdx + 1, 0, createDefaultGroup());
        return { ...group, items };
      });
    });
  };

  const handleRemoveItem = (path: number[]) => {
    const parentPath = path.slice(0, -1);
    const targetIdx = path[path.length - 1];

    setRootGroup((prev: any) => {
      if (parentPath.length === 0) {
        if (prev.items.length <= 1) return prev;
        const items = [...prev.items];
        items.splice(targetIdx, 1);
        return { ...prev, items };
      }
      return updateItemInGroup(prev, parentPath, (group) => {
        const items = [...group.items];
        items.splice(targetIdx, 1);
        return { ...group, items };
      });
    });
  };

  const handleFilterChange = (path: number[], key: string, value: any) => {
    setRootGroup((prev: any) => updateItemInGroup(prev, path, (filter) => {
      const updated = { ...filter, [key]: value };
      if (key === 'tag') {
        const isNum = ['year', 'track', 'disc', 'bpm'].includes(value);
        updated.op = isNum ? 'equals' : 'contains';
        updated.val = '';
      }
      if (key === 'op' && value === 'range' && !Array.isArray(updated.val)) {
        updated.val = ['', ''];
      } else if (key === 'op' && value !== 'range' && Array.isArray(updated.val)) {
        updated.val = updated.val[0] || '';
      }
      return updated;
    }));
  };

  const handleGroupMatchChange = (path: number[], match: 'all' | 'any') => {
    if (path.length === 0) {
      setRootGroup((prev: any) => ({ ...prev, match }));
      return;
    }
    setRootGroup((prev: any) => updateItemInGroup(prev, path, (group) => ({ ...group, match })));
  };

  const handleNativeValuePrompt = async (
    title: string,
    placeholder: string,
    currentValue: string,
    isNumeric: boolean,
    onConfirm: (nextVal: string) => void
  ) => {
    const res = await showNativeTextPrompt({
      title,
      placeholder,
      defaultValue: currentValue,
      confirmTitle: t('confirm', language),
      cancelTitle: t('cancel', language),
      allowEmpty: true,
      keyboardType: isNumeric ? 'number-pad' : 'default',
    });
    if (res !== null) {
      onConfirm(res);
    }
  };

  const renderNativeSelectButton = (
    currentKey: string,
    currentLabel: string,
    pickerTitle: string,
    options: { key: string; label: string }[],
    onSelect: (key: string) => void,
    minWidth: number = 80
  ) => {
    const buttonVisual = (
      <View
        style={[
          s.selectBtn,
          {
            borderColor: useLiquidGlass ? controlBorderColor : dynamicStyles.border,
            borderWidth: useLiquidGlass ? StyleSheet.hairlineWidth : 1,
            backgroundColor: useLiquidGlass ? controlBg : dynamicStyles.bg,
            minWidth,
            overflow: 'hidden',
          },
        ]}
      >
        {useLiquidGlass && (
          <GlassView
            pointerEvents="none"
            glassEffectStyle="regular"
            isInteractive
            colorScheme={isDark ? 'dark' : 'light'}
            tintColor={glassTint}
            style={StyleSheet.absoluteFill}
          />
        )}
        <Text style={[s.selectBtnText, { color: dynamicStyles.text }]} numberOfLines={1}>
          {currentLabel}
        </Text>
        <Ionicons name="chevron-down" size={12} color={dynamicStyles.subText} />
      </View>
    );

    if (Platform.OS === 'ios') {
      return (
        <SwiftUIHost matchContents colorScheme={isDark ? 'dark' : 'light'}>
          <SwiftUIMenu label={<RNHostView matchContents>{buttonVisual}</RNHostView>}>
            {options.map((opt) => (
              <SwiftUIButton
                key={opt.key}
                label={opt.label}
                systemImage={opt.key === currentKey ? 'checkmark' : undefined}
                onPress={() => onSelect(opt.key)}
              />
            ))}
          </SwiftUIMenu>
        </SwiftUIHost>
      );
    }

    return (
      <TouchableOpacity onPress={() => openPicker(pickerTitle, options, onSelect)} activeOpacity={0.7}>
        {buttonVisual}
      </TouchableOpacity>
    );
  };

  const renderFilterRow = (filter: any, path: number[], canDelete: boolean) => {
    const tagObj = tagOptions.find(tObj => tObj.key === filter.tag) || tagOptions[0];
    const isNum = tagObj.type === 'number';
    const ops = isNum ? numberOperators : stringOperators;
    const currentOp = ops.find(o => o.key === filter.op) || ops[0];
    const isRange = filter.op === 'range';
    const inputBg = isDark ? 'rgba(44,44,46,0.7)' : 'rgba(242,242,247,0.9)';

    const singleVal = filter.val !== undefined && filter.val !== null ? String(filter.val) : '';
    const minVal = Array.isArray(filter.val) ? String(filter.val[0] ?? '') : '';
    const maxVal = Array.isArray(filter.val) ? String(filter.val[1] ?? '') : '';

    return (
      <View
        key={path.join('-')}
        style={[
          s.filterRow,
          {
            borderColor: useLiquidGlass ? controlBorderColor : dynamicStyles.border,
            borderWidth: useLiquidGlass ? StyleSheet.hairlineWidth : 1,
            backgroundColor: useLiquidGlass
              ? (isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.56)')
              : dynamicStyles.card,
            overflow: 'hidden',
          },
        ]}
      >
        {renderNativeSelectButton(
          tagObj.key,
          tagObj.label,
          t('smart_select_field', language),
          tagOptions,
          (k) => handleFilterChange(path, 'tag', k),
          80
        )}

        {t('smart_particle_ga', language).trim() !== '' && (
          <Text style={[s.particleText, { color: dynamicStyles.subText }]}>{t('smart_particle_ga', language)}</Text>
        )}

        {isRange ? (
          <View style={s.rangeInputGroup}>
            {Platform.OS === 'ios' ? (
              <>
                <TouchableOpacity
                  style={[
                    s.textInputSmall,
                    {
                      borderColor: useLiquidGlass ? controlBorderColor : dynamicStyles.border,
                      borderWidth: useLiquidGlass ? StyleSheet.hairlineWidth : 1,
                      backgroundColor: useLiquidGlass ? controlBg : inputBg,
                      justifyContent: 'center',
                      overflow: 'hidden',
                    },
                  ]}
                  activeOpacity={0.7}
                  onPress={() =>
                    void handleNativeValuePrompt(
                      `${tagObj.label} (${t('smart_placeholder_min', language)})`,
                      t('smart_placeholder_min', language),
                      minVal,
                      isNum,
                      (next) => {
                        const current = Array.isArray(filter.val) ? [...filter.val] : ['', ''];
                        current[0] = next;
                        handleFilterChange(path, 'val', current);
                      }
                    )
                  }
                >
                  {useLiquidGlass && (
                    <GlassView
                      pointerEvents="none"
                      glassEffectStyle="regular"
                      isInteractive
                      colorScheme={isDark ? 'dark' : 'light'}
                      tintColor={glassTint}
                      style={StyleSheet.absoluteFill}
                    />
                  )}
                  <Text
                    style={{
                      color: minVal ? dynamicStyles.text : dynamicStyles.subText,
                      fontSize: 12,
                      textAlign: 'center',
                    }}
                    numberOfLines={1}
                  >
                    {minVal || t('smart_placeholder_min', language)}
                  </Text>
                </TouchableOpacity>
                <Text style={{ color: dynamicStyles.subText, fontSize: 11 }}>{t('smart_particle_to', language)}</Text>
                <TouchableOpacity
                  style={[
                    s.textInputSmall,
                    {
                      borderColor: useLiquidGlass ? controlBorderColor : dynamicStyles.border,
                      borderWidth: useLiquidGlass ? StyleSheet.hairlineWidth : 1,
                      backgroundColor: useLiquidGlass ? controlBg : inputBg,
                      justifyContent: 'center',
                      overflow: 'hidden',
                    },
                  ]}
                  activeOpacity={0.7}
                  onPress={() =>
                    void handleNativeValuePrompt(
                      `${tagObj.label} (${t('smart_placeholder_max', language)})`,
                      t('smart_placeholder_max', language),
                      maxVal,
                      isNum,
                      (next) => {
                        const current = Array.isArray(filter.val) ? [...filter.val] : ['', ''];
                        current[1] = next;
                        handleFilterChange(path, 'val', current);
                      }
                    )
                  }
                >
                  {useLiquidGlass && (
                    <GlassView
                      pointerEvents="none"
                      glassEffectStyle="regular"
                      isInteractive
                      colorScheme={isDark ? 'dark' : 'light'}
                      tintColor={glassTint}
                      style={StyleSheet.absoluteFill}
                    />
                  )}
                  <Text
                    style={{
                      color: maxVal ? dynamicStyles.text : dynamicStyles.subText,
                      fontSize: 12,
                      textAlign: 'center',
                    }}
                    numberOfLines={1}
                  >
                    {maxVal || t('smart_placeholder_max', language)}
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <GlassTextInput
                  isDark={isDark}
                  backgroundColor={inputBg}
                  containerStyle={[s.textInputSmall, { borderColor: dynamicStyles.border }]}
                  inputStyle={{ color: dynamicStyles.text, fontSize: 12, textAlign: 'center', paddingHorizontal: 6 }}
                  value={minVal}
                  onChangeText={(textVal) => {
                    const current = Array.isArray(filter.val) ? [...filter.val] : ['', ''];
                    current[0] = textVal;
                    handleFilterChange(path, 'val', current);
                  }}
                  placeholder={t('smart_placeholder_min', language)}
                  placeholderTextColor={dynamicStyles.subText}
                  keyboardType={isNum ? 'number-pad' : 'default'}
                />
                <Text style={{ color: dynamicStyles.subText, fontSize: 11 }}>{t('smart_particle_to', language)}</Text>
                <GlassTextInput
                  isDark={isDark}
                  backgroundColor={inputBg}
                  containerStyle={[s.textInputSmall, { borderColor: dynamicStyles.border }]}
                  inputStyle={{ color: dynamicStyles.text, fontSize: 12, textAlign: 'center', paddingHorizontal: 6 }}
                  value={maxVal}
                  onChangeText={(textVal) => {
                    const current = Array.isArray(filter.val) ? [...filter.val] : ['', ''];
                    current[1] = textVal;
                    handleFilterChange(path, 'val', current);
                  }}
                  placeholder={t('smart_placeholder_max', language)}
                  placeholderTextColor={dynamicStyles.subText}
                  keyboardType={isNum ? 'number-pad' : 'default'}
                />
              </>
            )}
          </View>
        ) : Platform.OS === 'ios' ? (
          <TouchableOpacity
            style={[
              s.textInput,
              {
                borderColor: useLiquidGlass ? controlBorderColor : dynamicStyles.border,
                borderWidth: useLiquidGlass ? StyleSheet.hairlineWidth : 1,
                backgroundColor: useLiquidGlass ? controlBg : inputBg,
                justifyContent: 'center',
                overflow: 'hidden',
              },
            ]}
            activeOpacity={0.7}
            onPress={() =>
              void handleNativeValuePrompt(
                tagObj.label,
                t('smart_placeholder_val', language),
                singleVal,
                isNum,
                (next) => handleFilterChange(path, 'val', next)
              )
            }
          >
            {useLiquidGlass && (
              <GlassView
                pointerEvents="none"
                glassEffectStyle="regular"
                isInteractive
                colorScheme={isDark ? 'dark' : 'light'}
                tintColor={glassTint}
                style={StyleSheet.absoluteFill}
              />
            )}
            <Text
              style={{
                color: singleVal ? dynamicStyles.text : dynamicStyles.subText,
                fontSize: 12,
              }}
              numberOfLines={1}
            >
              {singleVal || t('smart_placeholder_val', language)}
            </Text>
          </TouchableOpacity>
        ) : (
          <GlassTextInput
            isDark={isDark}
            backgroundColor={inputBg}
            containerStyle={[s.textInput, { borderColor: dynamicStyles.border }]}
            inputStyle={{ color: dynamicStyles.text, fontSize: 12, paddingHorizontal: 8 }}
            value={singleVal}
            onChangeText={(textVal) => handleFilterChange(path, 'val', textVal)}
            placeholder={t('smart_placeholder_val', language)}
            placeholderTextColor={dynamicStyles.subText}
            keyboardType={isNum ? 'number-pad' : 'default'}
          />
        )}

        {renderNativeSelectButton(
          currentOp.key,
          currentOp.label,
          t('smart_select_condition', language),
          ops,
          (k) => handleFilterChange(path, 'op', k),
          85
        )}

        <View style={s.actionBtnGroup}>
          <TouchableOpacity 
            style={[s.iconBtn, !canDelete && { opacity: 0.3 }]}
            onPress={() => canDelete && handleRemoveItem(path)}
            disabled={!canDelete}
          >
            <Ionicons name="remove-circle-outline" size={20} color="#ef4444" />
          </TouchableOpacity>

          <TouchableOpacity style={s.iconBtn} onPress={() => handleAddFilter(path)}>
            <Ionicons name="add-circle-outline" size={20} color={themeColor} />
          </TouchableOpacity>

          <TouchableOpacity style={s.iconBtn} onPress={() => handleAddSubGroup(path)}>
            <Ionicons name="ellipsis-horizontal-circle-outline" size={20} color={themeColor} />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderGroup = (group: any, path: number[] = [], isRoot: boolean = true) => {
    const isAll = group.match === 'all';

    return (
      <View
        key={path.join('-') || 'root'}
        style={[
          s.groupBox,
          {
            borderColor: isRoot ? themeColor : dynamicStyles.border,
            backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)',
          },
        ]}
      >
        <View style={s.groupHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <GlassActionButton
              isDark={isDark}
              glassTintColor={themeColor}
              style={[s.matchToggleBtn, { backgroundColor: themeColor }]}
              onPress={() => handleGroupMatchChange(path, isAll ? 'any' : 'all')}
            >
              <Text style={{ color: useLiquidGlass ? themeColor : '#fff', fontWeight: 'bold', fontSize: 12 }}>
                {isAll ? t('smart_all_rules', language) : t('smart_any_rules', language)}
              </Text>
            </GlassActionButton>
            <Text style={[s.groupLabel, { color: dynamicStyles.text }]}>{t('smart_match_suffix', language)}</Text>
          </View>

          {!isRoot && (
            <TouchableOpacity onPress={() => handleRemoveItem(path)}>
              <Ionicons name="trash-outline" size={18} color="#ef4444" />
            </TouchableOpacity>
          )}
        </View>

        <View style={{ gap: 8, marginTop: 10 }}>
          {group.items.map((item: any, idx: number) => {
            const currentPath = [...path, idx];
            if (item.type === 'group') {
              return renderGroup(item, currentPath, false);
            }
            return renderFilterRow(item, currentPath, isRoot ? group.items.length > 1 : true);
          })}
        </View>
      </View>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="fade" supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 15, paddingTop: Math.max(insets?.top || 0, 20), paddingBottom: Math.max(insets?.bottom || 0, 20) }}>
        <BlurView
          pointerEvents="none"
          intensity={Platform.OS === 'ios' ? 30 : 45}
          tint={isDark ? 'dark' : 'light'}
          style={[StyleSheet.absoluteFill, { backgroundColor: backdropOverlayColor }]}
        />
        <KeyboardAvoidingView 
          style={{ width: isLandscape ? Math.min(width * 0.95, 760) : '100%', maxHeight: '90%', flexShrink: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View
            style={[
              s.modalCard,
              {
                backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card,
                borderColor: useLiquidGlass ? glassBorderColor : dynamicStyles.border,
                borderWidth: useLiquidGlass ? StyleSheet.hairlineWidth : 1.5,
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 10 },
                shadowOpacity: isDark ? 0.35 : 0.14,
                shadowRadius: 20,
                elevation: 12,
              },
            ]}
          >
            {useLiquidGlass && (
              <>
                <GlassView
                  pointerEvents="none"
                  glassEffectStyle="regular"
                  colorScheme={isDark ? 'dark' : 'light'}
                  tintColor={glassTint}
                  style={StyleSheet.absoluteFill}
                />
                <View
                  pointerEvents="none"
                  style={[StyleSheet.absoluteFill, { backgroundColor: glassReadabilityOverlay }]}
                />
              </>
            )}

            <View style={s.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0, marginRight: 10 }}>
                <Ionicons name="flash" size={20} color={themeColor} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[s.modalTitle, { color: dynamicStyles.text }]} numberOfLines={1}>
                    {mode === 'CREATE' ? t('smart_create_title', language) : t('smart_edit_title', language)}
                  </Text>
                  {hasPresetName && (
                    <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 2 }} numberOfLines={1}>
                      {initialName.trim()}
                    </Text>
                  )}
                </View>
              </View>

              {Platform.OS === 'ios' ? (
                <SwiftUIHost matchContents colorScheme={isDark ? 'dark' : 'light'}>
                  <SwiftUIButton
                    label={t('close', language)}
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
              )}
            </View>

            {mode === 'CREATE' && !hasPresetName && (
              <View style={{ marginBottom: 14 }}>
                <Text style={{ color: dynamicStyles.subText, fontSize: 12, fontWeight: 'bold', marginBottom: 4 }}>
                  {t('smart_name_label', language)}
                </Text>
                {Platform.OS === 'ios' ? (
                  <TouchableOpacity
                    style={[
                      s.nameInput,
                      {
                        borderColor: useLiquidGlass ? controlBorderColor : dynamicStyles.border,
                        borderWidth: useLiquidGlass ? StyleSheet.hairlineWidth : 1,
                        backgroundColor: useLiquidGlass ? controlBg : (isDark ? '#2c2c2e' : '#f2f2f7'),
                        justifyContent: 'center',
                        overflow: 'hidden',
                      },
                    ]}
                    activeOpacity={0.7}
                    onPress={() =>
                      void handleNativeValuePrompt(
                        t('smart_name_label', language),
                        t('smart_name_placeholder', language),
                        playlistName,
                        false,
                        (next) => setPlaylistName(next)
                      )
                    }
                  >
                    {useLiquidGlass && (
                      <GlassView
                        pointerEvents="none"
                        glassEffectStyle="regular"
                        isInteractive
                        colorScheme={isDark ? 'dark' : 'light'}
                        tintColor={glassTint}
                        style={StyleSheet.absoluteFill}
                      />
                    )}
                    <Text
                      style={{
                        color: playlistName ? dynamicStyles.text : dynamicStyles.subText,
                        fontSize: 14,
                      }}
                      numberOfLines={1}
                    >
                      {playlistName || t('smart_name_placeholder', language)}
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <GlassTextInput
                    isDark={isDark}
                    backgroundColor={isDark ? '#2c2c2e' : '#f2f2f7'}
                    containerStyle={[s.nameInput, { borderColor: dynamicStyles.border }]}
                    inputStyle={{ color: dynamicStyles.text, fontSize: 14, paddingHorizontal: 12 }}
                    value={playlistName}
                    onChangeText={setPlaylistName}
                    placeholder={t('smart_name_placeholder', language)}
                    placeholderTextColor={dynamicStyles.subText}
                    autoFocus
                  />
                )}
              </View>
            )}

            <ScrollView showsVerticalScrollIndicator={false} style={{ flexShrink: 1, marginVertical: 4 }}>
              {renderGroup(rootGroup, [], true)}
            </ScrollView>

            <View style={s.modalFooter}>
              {Platform.OS === 'ios' ? (
                <>
                  <SwiftUIHost
                    style={{ height: 46, minWidth: 112 }}
                    colorScheme={isDark ? 'dark' : 'light'}
                  >
                    <SwiftUIButton
                      label={t('cancel', language)}
                      onPress={onClose}
                      modifiers={[
                        buttonStyle(useLiquidGlass ? 'glass' : 'bordered'),
                        buttonBorderShape('capsule'),
                        controlSize('large'),
                        foregroundStyle(swiftUITextColor),
                        frame({ maxWidth: Infinity, maxHeight: Infinity }),
                      ]}
                    />
                  </SwiftUIHost>

                  <SwiftUIHost
                    style={{ height: 46, minWidth: 112 }}
                    colorScheme={isDark ? 'dark' : 'light'}
                  >
                    <SwiftUIButton
                      label={mode === 'CREATE' ? t('create_btn', language) : t('save', language)}
                      onPress={handleSave}
                      modifiers={[
                        buttonStyle(useLiquidGlass ? 'glass' : 'bordered'),
                        buttonBorderShape('capsule'),
                        controlSize('large'),
                        foregroundStyle(swiftUIColor),
                        frame({ maxWidth: Infinity, maxHeight: Infinity }),
                      ]}
                    />
                  </SwiftUIHost>
                </>
              ) : (
                <>
                  <GlassActionButton
                    isDark={isDark}
                    style={[s.footerBtn, { backgroundColor: isDark ? '#2c2c2e' : '#e5e7eb' }]}
                    onPress={onClose}
                  >
                    <Text style={{ color: dynamicStyles.text, fontWeight: 'bold', fontSize: 14 }}>{t('cancel', language)}</Text>
                  </GlassActionButton>

                  <GlassActionButton
                    isDark={isDark}
                    glassTintColor={themeColor}
                    style={[s.footerBtn, { backgroundColor: themeColor }]}
                    onPress={handleSave}
                  >
                    <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 14 }}>
                      {mode === 'CREATE' ? t('create_btn', language) : t('save', language)}
                    </Text>
                  </GlassActionButton>
                </>
              )}
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>

      {/* Android フォールバック用の選択モーダル */}
      <Modal visible={pickerConfig.visible} transparent animationType="none">
        <TouchableWithoutFeedback onPress={() => setPickerConfig(prev => ({ ...prev, visible: false }))}>
          <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 25 }}>
            <View style={[s.pickerCard, { backgroundColor: dynamicStyles.card, borderColor: dynamicStyles.border }]}>
              <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: 'bold', marginBottom: 12, textAlign: 'center' }}>
                {pickerConfig.title}
              </Text>
              <ScrollView style={{ maxHeight: 300 }}>
                {pickerConfig.options.map(opt => (
                  <TouchableOpacity 
                    key={opt.key}
                    style={[s.pickerItem, { borderBottomColor: dynamicStyles.border }]}
                    onPress={() => {
                      pickerConfig.onSelect(opt.key);
                      setPickerConfig(prev => ({ ...prev, visible: false }));
                    }}
                  >
                    <Text style={{ color: dynamicStyles.text, fontSize: 14 }}>{opt.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </Modal>
  );
};

const s = StyleSheet.create({
  modalCard: { borderRadius: 24, padding: 20, borderWidth: 1.5, overflow: 'hidden' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { fontSize: 16, fontWeight: 'bold' },
  nameInput: { height: 42, borderRadius: 12, paddingHorizontal: 12, fontSize: 14, borderWidth: 1 },
  groupBox: { borderRadius: 16, padding: 12, borderWidth: 1.5, marginBottom: 8 },
  groupHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  matchToggleBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  groupLabel: { fontSize: 13, fontWeight: 'bold' },
  filterRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, padding: 8, borderRadius: 12, borderWidth: 1 },
  selectBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 34, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, minWidth: 80, justifyContent: 'space-between' },
  selectBtnText: { fontSize: 12, fontWeight: 'bold' },
  particleText: { fontSize: 12, fontWeight: 'bold' },
  textInput: { flex: 1, minWidth: 90, height: 34, borderRadius: 10, paddingHorizontal: 10, fontSize: 12, borderWidth: 1 },
  rangeInputGroup: { flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1, minWidth: 120 },
  textInputSmall: { flex: 1, height: 34, borderRadius: 10, paddingHorizontal: 6, fontSize: 12, borderWidth: 1 },
  actionBtnGroup: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconBtn: { padding: 2 },
  modalFooter: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 14 },
  footerBtn: { paddingHorizontal: 18, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  pickerCard: { width: '85%', maxWidth: 320, borderRadius: 20, padding: 16, borderWidth: 1.5 },
  pickerItem: { paddingVertical: 12, borderBottomWidth: 0.5 },
});