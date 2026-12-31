import React, { useCallback, useMemo, useRef } from 'react';
import { Image, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GlassView } from 'expo-glass-effect';
import { MarqueeText } from '../../MarqueeText';
import { t } from '../../../utils/i18n';
import { normalizeCustomEqualizer } from '../../../utils/equalizer';
import NativeMenuButton, { NativeMenuItem } from '../../../modules/chordia-native-menu';
import { DEFAULT_ICON } from './manageDataUtils';

export interface ManagePlaylistCandidateInfo {
  id: string;
  name: string;
  isSmart: boolean;
  fnames: Set<string>;
}

interface ManageDataRowProps {
  item: any;
  isSelected: boolean;
  isSelectionMode: boolean;
  isDark: boolean;
  useLiquidGlass: boolean;
  themeColor: string;
  textColor: string;
  dynamicStyles: any;
  baseMenuItems: NativeMenuItem[];
  playlistCandidates: ManagePlaylistCandidateInfo[];
  addToPlaylistLabel: string;
  bulkAddLabel: string;
  AnimatedMenuButton: any;
  language?: string;
  onToggleSelect: (uri: string) => void;
  onNativeMenuAction: (targets: any[], key: string) => void;
  onOpenAndroidActionSheet: (songs: any[]) => void;
}

export const ManageDataRow = React.memo<ManageDataRowProps>(({
  item,
  isSelected,
  isSelectionMode,
  isDark,
  useLiquidGlass,
  themeColor,
  textColor,
  dynamicStyles,
  baseMenuItems,
  playlistCandidates,
  addToPlaylistLabel,
  bulkAddLabel,
  AnimatedMenuButton,
  language = 'ja',
  onToggleSelect,
  onNativeMenuAction,
  onOpenAndroidActionSheet,
}) => {
  const itemRef = useRef(item);
  itemRef.current = item;

  const rowMenuItems = useMemo<NativeMenuItem[]>(() => {
    if (Platform.OS !== 'ios' || isSelectionMode) return baseMenuItems;
    const songFname = item?.musicFilename?.split(/[\\/]/).pop()?.toLowerCase() || '';
    const subPlaylistItems: NativeMenuItem[] = [];

    if (songFname) {
      for (const pl of playlistCandidates) {
        if (!pl.fnames.has(songFname)) {
          subPlaylistItems.push({
            key: `add_pl_single:::${pl.id}`,
            title: pl.name,
            icon: pl.isSmart ? 'bolt' : 'music.note.list',
            parentKey: 'add_pl',
          });
        }
      }
    }

    subPlaylistItems.push({
      key: 'add_pl_bulk',
      title: bulkAddLabel,
      icon: 'checklist',
      dividerBefore: subPlaylistItems.length > 0 ? 'true' : 'false',
      parentKey: 'add_pl',
    });

    return [
      {
        key: 'add_pl',
        title: addToPlaylistLabel,
        icon: 'plus.circle',
        isSubmenu: 'true',
      },
      ...subPlaylistItems,
      ...baseMenuItems,
    ];
  }, [isSelectionMode, item?.musicFilename, playlistCandidates, bulkAddLabel, addToPlaylistLabel, baseMenuItems]);

  const handleNativeSelect = useCallback(
    (e: { nativeEvent: { key: string } }) => {
      const key = e?.nativeEvent?.key;
      if (key) {
        onNativeMenuAction([itemRef.current], key);
      }
    },
    [onNativeMenuAction]
  );

  const checkboxBg = isSelected
    ? (useLiquidGlass ? textColor : themeColor)
    : 'transparent';
  const checkboxBorder = isSelected
    ? (useLiquidGlass ? textColor : themeColor)
    : dynamicStyles.subText;
  const checkmarkColor = useLiquidGlass ? themeColor : textColor;

  const customEq = normalizeCustomEqualizer(item?.customEqualizer);
  const customEqLabel = customEq
    ? customEq.name || t('custom_eq_custom', language)
    : t('custom_eq_none', language);

  return (
    <TouchableOpacity
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        padding: 12,
        borderRadius: 16,
        backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card,
        marginBottom: 8,
        borderWidth: 1,
        overflow: 'hidden',
        borderColor: isSelected ? themeColor : dynamicStyles.border,
      }}
      onPress={() => {
        if (isSelectionMode) {
          onToggleSelect(itemRef.current.localMusicUri);
        }
      }}
      activeOpacity={isSelectionMode ? 0.7 : 1}
    >
      {useLiquidGlass && (
        <GlassView
          pointerEvents="none"
          glassEffectStyle="regular"
          isInteractive={isSelectionMode}
          colorScheme={isDark ? 'dark' : 'light'}
          tintColor={isSelected ? themeColor : undefined}
          style={StyleSheet.absoluteFill}
        />
      )}
      {isSelectionMode && (
        <View
          style={{
            marginRight: 12,
            width: 22,
            height: 22,
            borderRadius: 11,
            borderWidth: 1.8,
            borderColor: checkboxBorder,
            backgroundColor: checkboxBg,
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          {isSelected && (
            <Ionicons name="checkmark" size={14} color={checkmarkColor} />
          )}
        </View>
      )}

      <Image
        source={item.localImageUri ? { uri: item.localImageUri } : DEFAULT_ICON}
        style={{ width: 44, height: 44, borderRadius: 8, marginRight: 12 }}
      />

      <View style={{ flex: 1, minWidth: 0, marginRight: 10, overflow: 'hidden' }}>
        <MarqueeText
          text={item.title || 'Untitled'}
          style={{ color: dynamicStyles.text, fontSize: 15, fontWeight: 'bold' }}
        />
        <View style={{ height: 2 }} />
        <MarqueeText
          text={`${item.artist || 'Unknown'} • ${item.album || 'Unknown Album'}`}
          style={{ color: dynamicStyles.subText, fontSize: 12 }}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3, gap: 4 }}>
          <Ionicons
            name="options-outline"
            size={11}
            color={customEq ? themeColor : dynamicStyles.subText}
          />
          <Text
            style={{
              color: customEq ? themeColor : dynamicStyles.subText,
              fontSize: 11,
              fontWeight: customEq ? '700' : '400',
              opacity: customEq ? 1 : 0.8,
            }}
            numberOfLines={1}
          >
            {`${t('custom_equalizer', language)}: ${customEqLabel}`}
          </Text>
        </View>
      </View>

      {!isSelectionMode && (
        Platform.OS === 'ios' ? (
          <View collapsable={false} style={{ width: 38, height: 38, flexShrink: 0 }}>
            <NativeMenuButton
              items={rowMenuItems}
              iconName="ellipsis"
              iconSize={16}
              iconColor={dynamicStyles.text}
              buttonBackgroundColor={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)'}
              style={{ width: 38, height: 38 }}
              onMenuItemSelected={handleNativeSelect}
            />
          </View>
        ) : (
          <AnimatedMenuButton
            onPress={() => onOpenAndroidActionSheet([itemRef.current])}
            isDark={isDark}
            textStyle={dynamicStyles.text}
          />
        )
      )}
    </TouchableOpacity>
  );
});