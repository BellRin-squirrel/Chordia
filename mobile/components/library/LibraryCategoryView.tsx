import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { 
  View, FlatList, Image, TouchableOpacity,
  Animated, Easing, Platform, useWindowDimensions, Keyboard
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import {
  Button as SwiftUIButton,
  Host as SwiftUIHost,
  HStack,
  Image as SwiftUIImage,
  Menu as SwiftUIMenu,
} from '@expo/ui/swift-ui';
import {
  buttonBorderShape,
  buttonStyle,
  controlSize,
  foregroundStyle,
  frame,
  labelStyle,
} from '@expo/ui/swift-ui/modifiers';
import { styles } from '../../styles/styles';
import { MarqueeText } from '../MarqueeText';
import { getPlaylistFirstArt } from '../../utils/playlistEvaluator';
import { t } from '../../utils/i18n';

import { MeasurableView } from './category/categoryTypes';
import { LiquidSearchHeaderControl } from './LiquidSearchHeaderControl';
import { PlaylistSwiftUIMenu } from './PlaylistSwiftUIMenu';
import { NativeContextMenu, NativeMenuItem } from '../../modules/chordia-native-menu';

const DEFAULT_ICON = require('../../assets/images/icon.png');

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

export const LibraryCategoryView = ({
  category, dynamicStyles, themeColor, safePadding, insets,
  localPlaylists = [], albumsList, artistsList, localLibrary = [],
  allSongsCoverUri = null,
  showPlaylistTypeIcon, setCurrentSelectionType, setCurrentPlaylist,
  setCurrentAlbum, setCurrentArtist, pushView, renderHeader, isDark, language = 'ja',
  playlistMenuActions, activeMorphRowKey, onOpenPlaylistRowActionSheet,
}: any) => {
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const libraryBgColor = dynamicStyles.screenBg || (isDark ? '#000000' : '#ffffff');
  const swiftUIColor = toSwiftUIColor(themeColor);

  const [isCategorySearching, setIsCategorySearching] = useState(false);
  const [categorySearchQuery, setCategorySearchQuery] = useState('');

  const [pressingPlaylistKey, setPressingPlaylistKey] = useState<string | null>(null);
  const initialRowLayoutRef = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  const isLongPressedRef = useRef(false);
  const playlistPressChargeScale = useRef(new Animated.Value(1)).current;
  const playlistRowRefs = useRef<Record<string, MeasurableView | null>>({});

  const isPlaylistsTab = category === 'PLAYLISTS';
  const isPad = Platform.OS === 'ios' && Platform.isPad;
  const padTopOffset = isPad ? 36 : 8;
  const headerTopOffset = (insets?.top || 0) + padTopOffset;
  const headerHeight = 44 + headerTopOffset;
  const headerRightMargin = isLandscape ? Math.max(insets?.right || 0, 15) : 15;
  const headerLeftReserved = (isLandscape ? Math.max(insets?.left || 0, 15) : 15) + 48 + 12;

  useEffect(() => {
    setIsCategorySearching(false);
    setCategorySearchQuery('');
  }, [category]);

  const baseData = useMemo(() => {
    if (isPlaylistsTab) {
      return [
        {
          playlistName: t('all_songs_item', language),
          isAll: true,
          id: 'all_songs',
          type: 'normal',
          localCoverImageUri: allSongsCoverUri,
        },
        ...localPlaylists,
      ];
    }
    return category === 'ALBUMS' ? albumsList : artistsList;
  }, [isPlaylistsTab, category, localPlaylists, albumsList, artistsList, allSongsCoverUri, language]);

  const data = useMemo(() => {
    const q = categorySearchQuery.trim().toLowerCase();
    if (!q) return baseData;
    if (category === 'PLAYLISTS') {
      return baseData.filter((item: any) => (item?.playlistName || '').toLowerCase().includes(q));
    }
    if (category === 'ALBUMS') {
      return baseData.filter((item: any) => (item?.album || '').toLowerCase().includes(q));
    }
    return baseData.filter((item: any) => (item?.artistName || '').toLowerCase().includes(q));
  }, [baseData, category, categorySearchQuery]);

  // プレイリスト種別ごとの純正 UIMenu 項目（再利用用にメモ化）
  const allSongsMenuItems: NativeMenuItem[] = useMemo(
    () => [
      { key: 'cover', title: t('change_cover_image', language), icon: 'photo' },
      { key: 'dup', title: t('duplicate_playlist', language), icon: 'doc.on.doc' },
    ],
    [language]
  );

  const smartPlaylistMenuItems: NativeMenuItem[] = useMemo(
    () => [
      { key: 'rename', title: t('rename_playlist', language), icon: 'pencil' },
      { key: 'cover', title: t('change_cover_image', language), icon: 'photo' },
      { key: 'rules', title: t('edit_rules', language), icon: 'slider.horizontal.3' },
      { key: 'convert', title: t('convert_to_normal_playlist', language), icon: 'arrow.left.arrow.right' },
      { key: 'dup', title: t('duplicate_playlist', language), icon: 'doc.on.doc' },
      { key: 'del', title: t('delete_playlist', language), icon: 'trash', destructive: 'true', dividerBefore: 'true' },
    ],
    [language]
  );

  const normalPlaylistMenuItems: NativeMenuItem[] = useMemo(
    () => [
      { key: 'rename', title: t('rename_playlist', language), icon: 'pencil' },
      { key: 'cover', title: t('change_cover_image', language), icon: 'photo' },
      { key: 'songs', title: t('edit_playlist_songs', language), icon: 'music.note.list' },
      { key: 'dup', title: t('duplicate_playlist', language), icon: 'doc.on.doc' },
      { key: 'del', title: t('delete_playlist', language), icon: 'trash', destructive: 'true', dividerBefore: 'true' },
    ],
    [language]
  );

  const handleNativePlaylistAction = useCallback(
    (item: any, actionKey: string) => {
      setTimeout(() => {
        if (actionKey === 'rename') playlistMenuActions?.onRename?.(item);
        else if (actionKey === 'cover') playlistMenuActions?.onChangeCover?.(item);
        else if (actionKey === 'rules') playlistMenuActions?.onEditRules?.(item);
        else if (actionKey === 'convert') playlistMenuActions?.onConvertToNormal?.(item);
        else if (actionKey === 'songs') playlistMenuActions?.onEditSongs?.(item);
        else if (actionKey === 'dup') playlistMenuActions?.onDuplicate?.(item);
        else if (actionKey === 'del') playlistMenuActions?.onDelete?.(item);
      }, 100);
    },
    [playlistMenuActions]
  );

  const openPlaylistItem = useCallback(
    (item: any) => {
      Keyboard.dismiss();
      setCurrentSelectionType('PLAYLIST');
      setCurrentPlaylist(item);
      pushView('SONG_LIST');
    },
    [setCurrentSelectionType, setCurrentPlaylist, pushView]
  );

  const startPlaylistPressPreview = (rowKey: string) => {
    isLongPressedRef.current = false;
    setPressingPlaylistKey(rowKey);
    playlistPressChargeScale.stopAnimation();
    playlistPressChargeScale.setValue(1);

    const row = playlistRowRefs.current[rowKey];
    if (row) {
      row.measureInWindow((x, y, measuredWidth, measuredHeight) => {
        if (measuredWidth > 0 && measuredHeight > 0) {
          initialRowLayoutRef.current = { x, y, width: measuredWidth, height: measuredHeight };
        }
      });
    }

    Animated.timing(playlistPressChargeScale, {
      toValue: 1.04,
      duration: 300,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  };

  const resetPlaylistPressPreview = () => {
    if (!isLongPressedRef.current) {
      Animated.timing(playlistPressChargeScale, {
        toValue: 1,
        duration: 150,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setPressingPlaylistKey(null);
      });
    }
  };

  const handlePlaylistLongPress = (item: any, rowKey: string) => {
    isLongPressedRef.current = true;
    Keyboard.dismiss();
    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); } catch (_) {}

    const triggerOpen = (x: number, y: number, measuredWidth: number, measuredHeight: number) => {
      playlistPressChargeScale.setValue(1);
      setPressingPlaylistKey(null);
      onOpenPlaylistRowActionSheet?.(item, { x, y, width: measuredWidth, height: measuredHeight }, rowKey);
    };

    const cached = initialRowLayoutRef.current;
    if (cached) {
      triggerOpen(cached.x, cached.y, cached.width, cached.height);
    } else {
      const rowRef = playlistRowRefs.current[rowKey];
      if (!rowRef) {
        onOpenPlaylistRowActionSheet?.(item, undefined, rowKey);
        return;
      }
      rowRef.measureInWindow((x, y, measuredWidth, measuredHeight) => {
        triggerOpen(x, y, measuredWidth, measuredHeight);
      });
    }
  };

  const createMenuButtons = [
    <SwiftUIButton
      key="new"
      label={t('create_new_playlist', language)}
      systemImage="plus.circle"
      onPress={() => {
        setTimeout(() => {
          playlistMenuActions?.onOpenCreatePlaylistName?.();
        }, 100);
      }}
    />,
    <SwiftUIButton
      key="smart"
      label={t('create_smart_playlist', language)}
      systemImage="bolt"
      onPress={() => {
        setTimeout(() => {
          playlistMenuActions?.onOpenCreateSmartPlaylist?.();
        }, 100);
      }}
    />,
  ];

  const renderCapsuleCreateMenu = () => {
    if (Platform.OS === 'ios') {
      return (
        <SwiftUIMenu
          label={
            <HStack modifiers={[frame({ width: 42, height: 44, alignment: 'center' })]}>
              <SwiftUIImage systemName="ellipsis" size={18} color={swiftUIColor} />
            </HStack>
          }
          modifiers={[
            buttonStyle('plain'),
            frame({ width: 42, height: 44, alignment: 'center' }),
          ]}
        >
          {createMenuButtons}
        </SwiftUIMenu>
      );
    }

    return (
      <TouchableOpacity
        onPress={() => playlistMenuActions?.onOpenHeaderCreateMenu?.()}
        style={{ width: 42, height: 44, justifyContent: 'center', alignItems: 'center' }}
        activeOpacity={0.6}
      >
        <Ionicons name="ellipsis-horizontal" size={20} color={themeColor} />
      </TouchableOpacity>
    );
  };

  const renderSplitCreateMenu = () => {
    if (Platform.OS === 'ios') {
      const useLiquidGlass = isLiquidGlassAvailable();
      return (
        <SwiftUIHost matchContents colorScheme={isDark ? 'dark' : 'light'}>
          <SwiftUIMenu
            label={t('create_new_playlist', language)}
            systemImage="ellipsis"
            modifiers={[
              buttonStyle(useLiquidGlass ? 'glass' : 'bordered'),
              controlSize('extraLarge'),
              labelStyle('iconOnly'),
              buttonBorderShape('circle'),
              foregroundStyle(swiftUIColor),
            ]}
          >
            {createMenuButtons}
          </SwiftUIMenu>
        </SwiftUIHost>
      );
    }

    return (
      <TouchableOpacity
        onPress={() => playlistMenuActions?.onOpenHeaderCreateMenu?.()}
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: isDark ? 'rgba(38,38,42,0.92)' : 'rgba(255,255,255,0.92)',
        }}
        activeOpacity={0.6}
      >
        <Ionicons name="ellipsis-horizontal" size={20} color={themeColor} />
      </TouchableOpacity>
    );
  };

  const renderRowMenuButton = (item: any, rowKey: string) => (
    <PlaylistSwiftUIMenu
      playlist={item}
      isDark={isDark}
      themeColor={themeColor}
      language={language}
      controlSizeMode="extraLarge"
      onRename={playlistMenuActions.onRename}
      onChangeCover={playlistMenuActions.onChangeCover}
      onEditRules={playlistMenuActions.onEditRules}
      onConvertToNormal={playlistMenuActions.onConvertToNormal}
      onEditSongs={playlistMenuActions.onEditSongs}
      onDuplicate={playlistMenuActions.onDuplicate}
      onDelete={playlistMenuActions.onDelete}
      onAndroidPress={() => onOpenPlaylistRowActionSheet?.(item, undefined, rowKey)}
    />
  );

  const getHeaderTitle = () => {
    if (category === 'PLAYLISTS') return t('cat_playlists', language);
    if (category === 'ALBUMS') return t('cat_albums', language);
    return t('cat_artists', language);
  };

  return (
    <View style={{ flex: 1, backgroundColor: libraryBgColor }}>
      <View style={{ position: 'absolute', top: -100, bottom: -100, left: -100, right: -100, backgroundColor: libraryBgColor, zIndex: -1 }} />

      <FlatList
        key={category}
        data={data}
        numColumns={category === 'ALBUMS' ? 2 : 1}
        keyExtractor={(item, index) => String(item?.id ?? `${item?.album || item?.artistName || 'item'}_${index}`)}
        style={{ flex: 1, backgroundColor: 'transparent' }}
        scrollIndicatorInsets={{ top: headerHeight }}
        contentContainerStyle={[safePadding, { paddingTop: headerHeight }]}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item, index }) => {
          if (category === 'ALBUMS') {
            return (
              <TouchableOpacity style={styles.albumGridItem} onPress={() => { Keyboard.dismiss(); setCurrentSelectionType('ALBUM'); setCurrentAlbum(item); pushView('SONG_LIST'); }}>
                <Image source={item.coverArt ? { uri: item.coverArt } : DEFAULT_ICON} style={styles.albumGridImage} />
                <View style={{ width: '100%', minWidth: 0, overflow: 'hidden' }}>
                  <MarqueeText text={item.album} style={[styles.albumGridTitle, { color: dynamicStyles.text }]} />
                  <MarqueeText text={item.artist} style={[styles.albumGridArtist, { color: dynamicStyles.subText, marginTop: 2 }]} />
                </View>
              </TouchableOpacity>
            );
          }

          const title = isPlaylistsTab ? item.playlistName : item.artistName;
          const artSource = isPlaylistsTab ? getPlaylistFirstArt(item, localLibrary) : (item.coverArt ? { uri: item.coverArt } : DEFAULT_ICON);
          const isSmart = isPlaylistsTab && item.type === 'smart';
          const isLast = index === data.length - 1;
          const rowKey = String(item.id ?? index);

          const isRowPressing = pressingPlaylistKey === rowKey;
          const isRowHidden = activeMorphRowKey === rowKey;

          if (!isPlaylistsTab) {
            return (
              <Animated.View style={{ backgroundColor: 'transparent' }}>
                <TouchableOpacity
                  style={[styles.checkRow, { borderBottomWidth: 0, paddingVertical: 14 }]}
                  onPress={() => {
                    Keyboard.dismiss();
                    setCurrentSelectionType('ARTIST');
                    setCurrentArtist(item.artistName);
                    pushView('SONG_LIST');
                  }}
                >
                  <Image source={artSource} style={[styles.playlistIconArt, { borderRadius: 35 }]} />
                  <View style={{ flex: 1, marginLeft: 15, marginRight: 10, minWidth: 0, overflow: 'hidden' }}>
                    <MarqueeText text={title} style={[styles.rowTitle, { color: dynamicStyles.text, marginLeft: 0 }]} />
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={dynamicStyles.subText} />
                </TouchableOpacity>
              </Animated.View>
            );
          }

          const rowMenuItems = item.isAll
            ? allSongsMenuItems
            : isSmart
              ? smartPlaylistMenuItems
              : normalPlaylistMenuItems;

          if (Platform.OS === 'ios') {
            return (
              <View style={{ backgroundColor: 'transparent' }}>
                <View
                  style={[
                    styles.checkRow,
                    {
                      borderBottomWidth: 0,
                      paddingVertical: 8,
                      paddingLeft: 10,
                      paddingRight: 16,
                    },
                  ]}
                >
                  <NativeContextMenu
                    style={{ flex: 1, minWidth: 0 }}
                    items={rowMenuItems}
                    previewBackgroundColor={dynamicStyles.card}
                    onMenuItemSelected={(e) => {
                      const key = e?.nativeEvent?.key;
                      if (key) handleNativePlaylistAction(item, key);
                    }}
                    onPreviewPress={() => openPlaylistItem(item)}
                  >
                    <TouchableOpacity
                      style={{
                        flex: 1,
                        flexDirection: 'row',
                        alignItems: 'center',
                        minWidth: 0,
                        paddingVertical: 6,
                        paddingHorizontal: 6,
                      }}
                      onPress={() => openPlaylistItem(item)}
                      activeOpacity={0.6}
                    >
                      <Image source={artSource} style={styles.playlistIconArt} />
                      <View style={{ flex: 1, marginLeft: 15, marginRight: 10, minWidth: 0, overflow: 'hidden' }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          {showPlaylistTypeIcon && (
                            <Ionicons name={isSmart ? "flash" : "musical-notes"} size={16} color={themeColor} style={{ marginRight: 6 }} />
                          )}
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <MarqueeText text={title} style={[styles.rowTitle, { color: dynamicStyles.text, marginLeft: 0 }]} />
                          </View>
                        </View>
                      </View>
                    </TouchableOpacity>
                  </NativeContextMenu>

                  {renderRowMenuButton(item, rowKey)}
                </View>

                {!isLast && (
                  <View style={{ height: 1, backgroundColor: dynamicStyles.border, marginLeft: 95, marginRight: 20 }} />
                )}
              </View>
            );
          }

          return (
            <Animated.View style={{
              backgroundColor: 'transparent',
              opacity: isRowHidden ? 0 : 1,
              transform: [{ scale: isRowPressing ? playlistPressChargeScale : 1 }],
            }}>
              <View
                ref={(ref) => { playlistRowRefs.current[rowKey] = ref; }}
                collapsable={false}
                style={[styles.checkRow, { borderBottomWidth: 0, paddingVertical: 14 }]}
              >
                <TouchableOpacity 
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', minWidth: 0 }}
                  onPressIn={() => startPlaylistPressPreview(rowKey)}
                  onPressOut={resetPlaylistPressPreview}
                  onPress={() => { 
                    resetPlaylistPressPreview();
                    openPlaylistItem(item);
                  }}
                  onLongPress={() => handlePlaylistLongPress(item, rowKey)}
                  delayLongPress={300}
                  activeOpacity={0.6}
                >
                  <Image source={artSource} style={styles.playlistIconArt} />
                  <View style={{ flex: 1, marginLeft: 15, marginRight: 10, minWidth: 0, overflow: 'hidden' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      {showPlaylistTypeIcon && (
                        <Ionicons name={isSmart ? "flash" : "musical-notes"} size={16} color={themeColor} style={{ marginRight: 6 }} />
                      )}
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <MarqueeText text={title} style={[styles.rowTitle, { color: dynamicStyles.text, marginLeft: 0 }]} />
                      </View>
                    </View>
                  </View>
                </TouchableOpacity>
                
                {renderRowMenuButton(item, rowKey)}
              </View>

              {!isLast && (
                <View style={{ height: 1, backgroundColor: dynamicStyles.border, marginLeft: 95, marginRight: 20 }} />
              )}
            </Animated.View>
          );
        }}
      />

      {renderHeader(getHeaderTitle(), undefined, isCategorySearching)}

      <LiquidSearchHeaderControl
        isSearching={isCategorySearching}
        onOpenSearch={() => setIsCategorySearching(true)}
        onCloseSearch={() => {
          setIsCategorySearching(false);
          setCategorySearchQuery('');
        }}
        searchQuery={categorySearchQuery}
        onChangeSearchQuery={setCategorySearchQuery}
        placeholder={t('search_placeholder', language)}
        isDark={isDark}
        themeColor={themeColor}
        dynamicStyles={dynamicStyles}
        topOffset={headerTopOffset}
        rightBaseMargin={headerRightMargin}
        leftReservedWidth={headerLeftReserved}
        screenWidth={width}
        hasRightMenu={isPlaylistsTab}
        renderRightCapsuleMenu={isPlaylistsTab ? renderCapsuleCreateMenu : undefined}
        renderRightSplitMenu={isPlaylistsTab ? renderSplitCreateMenu : undefined}
      />
    </View>
  );
};