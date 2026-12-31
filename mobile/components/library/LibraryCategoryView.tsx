import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { 
  View, FlatList, Image, TouchableOpacity, Alert,
  Animated, Easing, Platform, useWindowDimensions, Keyboard
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import {
  Button as SwiftUIButton,
  Divider as SwiftUIDivider,
  Host as SwiftUIHost,
  HStack,
  Image as SwiftUIImage,
  Menu as SwiftUIMenu,
} from '@expo/ui/swift-ui';
import {
  buttonBorderShape,
  buttonStyle,
  controlSize,
  disabled,
  foregroundStyle,
  frame,
  labelStyle,
} from '@expo/ui/swift-ui/modifiers';
import { styles } from '../../styles/styles';
import { MarqueeText } from '../MarqueeText';
import { getPlaylistFirstArt, getPlaylistSongs } from '../../utils/playlistEvaluator';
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
  pinnedPlaylists = [], pinnedAlbums = [], pinnedArtists = [],
  onTogglePinPlaylist, onTogglePinAlbum, onTogglePinArtist,
  onUnpinAllInCategory,
  paneWidth, isTabletSplit = false,
}: any) => {
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const effectiveWidth = paneWidth || width;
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
  const headerRightMargin = (isTabletSplit || isLandscape) ? Math.max(insets?.right || 0, 15) : 15;
  const headerLeftReserved = isTabletSplit
    ? 16
    : (isLandscape ? Math.max(insets?.left || 0, 15) : 15) + 48 + 12;

  useEffect(() => {
    setIsCategorySearching(false);
    setCategorySearchQuery('');
  }, [category]);

  const pinnedPlaylistSet = useMemo(() => new Set<string>(pinnedPlaylists), [pinnedPlaylists]);
  const pinnedAlbumSet = useMemo(() => new Set<string>(pinnedAlbums), [pinnedAlbums]);
  const pinnedArtistSet = useMemo(() => new Set<string>(pinnedArtists), [pinnedArtists]);

  const hasPinnedInCurrentCategory =
    category === 'PLAYLISTS'
      ? pinnedPlaylists.length > 0
      : category === 'ALBUMS'
        ? pinnedAlbums.length > 0
        : pinnedArtists.length > 0;

  const compareNames = useCallback(
    (a: string, b: string) =>
      (a || '').localeCompare(b || '', language === 'ja' ? 'ja' : language, {
        sensitivity: 'base',
        numeric: true,
      }),
    [language]
  );

  const baseData = useMemo(() => {
    if (isPlaylistsTab) {
      const sortedPlaylists = [...localPlaylists].sort((a: any, b: any) => {
        const aPinned = pinnedPlaylistSet.has(a.id);
        const bPinned = pinnedPlaylistSet.has(b.id);
        if (aPinned !== bPinned) return aPinned ? -1 : 1;
        return compareNames(a.playlistName, b.playlistName);
      });
      return [
        {
          playlistName: t('all_songs_item', language),
          isAll: true,
          id: 'all_songs',
          type: 'normal',
          localCoverImageUri: allSongsCoverUri,
        },
        ...sortedPlaylists,
      ];
    }

    if (category === 'ALBUMS') {
      return [...(albumsList || [])].sort((a: any, b: any) => {
        const aKey = `${a.album}:::${a.artist}`;
        const bKey = `${b.album}:::${b.artist}`;
        const aPinned = pinnedAlbumSet.has(aKey);
        const bPinned = pinnedAlbumSet.has(bKey);
        if (aPinned !== bPinned) return aPinned ? -1 : 1;
        const albumCmp = compareNames(a.album, b.album);
        return albumCmp !== 0 ? albumCmp : compareNames(a.artist, b.artist);
      });
    }

    return [...(artistsList || [])].sort((a: any, b: any) => {
      const aPinned = pinnedArtistSet.has(a.artistName);
      const bPinned = pinnedArtistSet.has(b.artistName);
      if (aPinned !== bPinned) return aPinned ? -1 : 1;
      return compareNames(a.artistName, b.artistName);
    });
  }, [
    isPlaylistsTab,
    category,
    localPlaylists,
    albumsList,
    artistsList,
    allSongsCoverUri,
    language,
    pinnedPlaylistSet,
    pinnedAlbumSet,
    pinnedArtistSet,
    compareNames,
  ]);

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

  const playlistHasSongCoversMap = useMemo(() => {
    const map = new Map<string, boolean>();
    if (!isPlaylistsTab) return map;
    const allSongsHasCover = Array.isArray(localLibrary) && localLibrary.some((s: any) => Boolean(s?.localImageUri));
    map.set('all_songs', allSongsHasCover);
    if (Array.isArray(localPlaylists)) {
      for (const pl of localPlaylists) {
        if (!pl?.id) continue;
        const hasCover = getPlaylistSongs(pl, localLibrary).some((s: any) => Boolean(s?.localImageUri));
        map.set(pl.id, hasCover);
      }
    }
    return map;
  }, [isPlaylistsTab, localPlaylists, localLibrary]);

  const buildCoverSubmenuItems = useCallback(
    (hasSongCovers: boolean, hasCustomCover: boolean): NativeMenuItem[] => [
      { key: 'cover', title: t('change_cover_image', language), icon: 'photo', isSubmenu: 'true' },
      { key: 'cover_photos', title: t('pick_from_photos', language), icon: 'photo.on.rectangle', parentKey: 'cover' },
      { key: 'cover_camera', title: t('take_photo', language), icon: 'camera', parentKey: 'cover' },
      { key: 'cover_files', title: t('pick_from_files', language), icon: 'folder', parentKey: 'cover' },
      ...(hasSongCovers
        ? [{ key: 'cover_songs', title: t('pick_cover_from_songs', language), icon: 'music.note.list', parentKey: 'cover' }]
        : []),
      ...(hasCustomCover
        ? [{ key: 'cover_reset', title: t('reset_cover_image', language), icon: 'arrow.counterclockwise', destructive: 'true' as const, dividerBefore: 'true' as const, parentKey: 'cover' }]
        : []),
    ],
    [language]
  );

  const buildAllSongsMenuItems = useCallback(
    (hasSongCovers: boolean, hasCustomCover: boolean): NativeMenuItem[] => [
      ...buildCoverSubmenuItems(hasSongCovers, hasCustomCover),
      { key: 'dup', title: t('duplicate_playlist', language), icon: 'doc.on.doc' },
    ],
    [buildCoverSubmenuItems, language]
  );

  const buildPlaylistMenuItems = useCallback(
    (isSmart: boolean, isPinned: boolean, hasSongCovers: boolean, hasCustomCover: boolean): NativeMenuItem[] => [
      {
        key: 'pin',
        title: isPinned ? t('unpin_item', language) : t('pin_item', language),
        icon: isPinned ? 'pin.slash' : 'pin',
      },
      { key: 'rename', title: t('rename_playlist', language), icon: 'pencil' },
      ...buildCoverSubmenuItems(hasSongCovers, hasCustomCover),
      ...(isSmart
        ? [
            { key: 'rules', title: t('edit_rules', language), icon: 'slider.horizontal.3' },
            { key: 'convert', title: t('convert_to_normal_playlist', language), icon: 'arrow.left.arrow.right' },
          ]
        : [{ key: 'songs', title: t('edit_playlist_songs', language), icon: 'music.note.list' }]),
      { key: 'dup', title: t('duplicate_playlist', language), icon: 'doc.on.doc' },
      { key: 'del', title: t('delete_playlist', language), icon: 'trash', destructive: 'true', dividerBefore: 'true' },
    ],
    [buildCoverSubmenuItems, language]
  );

  const pinMenuItem: NativeMenuItem[] = useMemo(
    () => [{ key: 'toggle_pin', title: t('pin_item', language), icon: 'pin' }],
    [language]
  );
  const unpinMenuItem: NativeMenuItem[] = useMemo(
    () => [{ key: 'toggle_pin', title: t('unpin_item', language), icon: 'pin.slash' }],
    [language]
  );

  const handleNativePlaylistAction = useCallback(
    (item: any, actionKey: string) => {
      if (actionKey === 'pin') onTogglePinPlaylist?.(item.id);
      else if (actionKey === 'rename') playlistMenuActions?.onRename?.(item);
      else if (actionKey === 'cover') playlistMenuActions?.onChangeCover?.(item);
      else if (actionKey === 'cover_photos') playlistMenuActions?.onPickCoverFromPhotos?.(item);
      else if (actionKey === 'cover_camera') playlistMenuActions?.onPickCoverFromCamera?.(item);
      else if (actionKey === 'cover_files') playlistMenuActions?.onPickCoverFromFiles?.(item);
      else if (actionKey === 'cover_songs') playlistMenuActions?.onPickCoverFromSongs?.(item);
      else if (actionKey === 'cover_reset') playlistMenuActions?.onResetCover?.(item);
      else if (actionKey === 'rules') playlistMenuActions?.onEditRules?.(item);
      else if (actionKey === 'convert') playlistMenuActions?.onConvertToNormal?.(item);
      else if (actionKey === 'songs') playlistMenuActions?.onEditSongs?.(item);
      else if (actionKey === 'dup') playlistMenuActions?.onDuplicate?.(item);
      else if (actionKey === 'del') playlistMenuActions?.onDelete?.(item);
    },
    [playlistMenuActions, onTogglePinPlaylist]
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

  const openAlbumItem = useCallback(
    (item: any) => {
      Keyboard.dismiss();
      setCurrentSelectionType('ALBUM');
      setCurrentAlbum(item);
      pushView('SONG_LIST');
    },
    [setCurrentSelectionType, setCurrentAlbum, pushView]
  );

  const openArtistItem = useCallback(
    (item: any) => {
      Keyboard.dismiss();
      setCurrentSelectionType('ARTIST');
      setCurrentArtist(item.artistName);
      pushView('SONG_LIST');
    },
    [setCurrentSelectionType, setCurrentArtist, pushView]
  );

  const handleAndroidPinPrompt = (title: string, isPinned: boolean, onToggle: () => void) => {
    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); } catch (_) {}
    Alert.alert(title, undefined, [
      { text: t('cancel', language), style: 'cancel' },
      { text: isPinned ? t('unpin_item', language) : t('pin_item', language), onPress: onToggle },
    ]);
  };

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

  const getHeaderTitle = () => {
    if (category === 'PLAYLISTS') return t('cat_playlists', language);
    if (category === 'ALBUMS') return t('cat_albums', language);
    return t('cat_artists', language);
  };

  const headerMenuButtons = [
    ...(isPlaylistsTab
      ? [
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
          <SwiftUIDivider key="div_unpin" />,
        ]
      : []),
    <SwiftUIButton
      key="unpin_all"
      label={t('unpin_all_items', language)}
      systemImage="pin.slash"
      role="destructive"
      modifiers={[disabled(!hasPinnedInCurrentCategory)]}
      onPress={() => {
        setTimeout(() => {
          onUnpinAllInCategory?.(category, getHeaderTitle());
        }, 100);
      }}
    />,
  ];

  const renderCapsuleHeaderMenu = () => {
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
          {headerMenuButtons}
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

  const renderSplitHeaderMenu = () => {
    if (Platform.OS === 'ios') {
      const useLiquidGlass = isLiquidGlassAvailable();
      return (
        <SwiftUIHost matchContents colorScheme={isDark ? 'dark' : 'light'}>
          <SwiftUIMenu
            label={getHeaderTitle()}
            systemImage="ellipsis"
            modifiers={[
              buttonStyle(useLiquidGlass ? 'glass' : 'bordered'),
              controlSize('extraLarge'),
              labelStyle('iconOnly'),
              buttonBorderShape('circle'),
              foregroundStyle(swiftUIColor),
            ]}
          >
            {headerMenuButtons}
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

  const renderRowMenuButton = (
    item: any,
    rowKey: string,
    isPinned: boolean,
    hasSongCovers: boolean,
    hasCustomCover: boolean
  ) => (
    <PlaylistSwiftUIMenu
      playlist={item}
      isDark={isDark}
      themeColor={themeColor}
      language={language}
      controlSizeMode="extraLarge"
      isPinned={isPinned}
      hasSongCovers={hasSongCovers}
      hasCustomCover={hasCustomCover}
      onTogglePin={!item.isAll ? () => onTogglePinPlaylist?.(item.id) : undefined}
      onRename={playlistMenuActions.onRename}
      onChangeCover={playlistMenuActions.onChangeCover}
      onPickCoverFromPhotos={playlistMenuActions.onPickCoverFromPhotos}
      onPickCoverFromCamera={playlistMenuActions.onPickCoverFromCamera}
      onPickCoverFromFiles={playlistMenuActions.onPickCoverFromFiles}
      onPickCoverFromSongs={playlistMenuActions.onPickCoverFromSongs}
      onResetCover={playlistMenuActions.onResetCover}
      onEditRules={playlistMenuActions.onEditRules}
      onConvertToNormal={playlistMenuActions.onConvertToNormal}
      onEditSongs={playlistMenuActions.onEditSongs}
      onDuplicate={playlistMenuActions.onDuplicate}
      onDelete={playlistMenuActions.onDelete}
      onAndroidPress={() => onOpenPlaylistRowActionSheet?.(item, undefined, rowKey)}
    />
  );

  const keyExtractor = useCallback(
    (item: any, index: number) => {
      if (category === 'PLAYLISTS') {
        return item?.isAll ? 'pl_all_songs' : `pl_${String(item?.id || item?.playlistName || index)}`;
      }
      if (category === 'ALBUMS') {
        return `alb_${String(item?.album || '')}:::${String(item?.artist || '')}`;
      }
      return `art_${String(item?.artistName || index)}`;
    },
    [category]
  );

  return (
    <View style={{ flex: 1, backgroundColor: libraryBgColor }}>
      <View style={{ position: 'absolute', top: -100, bottom: -100, left: -100, right: -100, backgroundColor: libraryBgColor, zIndex: -1 }} />

      <FlatList
        key={`${category}_${isTabletSplit ? 'split' : 'stack'}`}
        data={data}
        numColumns={category === 'ALBUMS' ? 2 : 1}
        keyExtractor={keyExtractor}
        style={{ flex: 1, backgroundColor: 'transparent' }}
        scrollIndicatorInsets={{ top: headerHeight }}
        contentContainerStyle={[safePadding, { paddingTop: headerHeight }]}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item, index }) => {
          if (category === 'ALBUMS') {
            const albumKey = `${item.album}:::${item.artist}`;
            const isPinned = pinnedAlbumSet.has(albumKey);

            const albumCard = (
              <TouchableOpacity
                style={Platform.OS === 'ios' ? { padding: 6 } : styles.albumGridItem}
                onPress={() => openAlbumItem(item)}
                onLongPress={
                  Platform.OS !== 'ios'
                    ? () => handleAndroidPinPrompt(item.album, isPinned, () => onTogglePinAlbum?.(albumKey))
                    : undefined
                }
                delayLongPress={300}
                activeOpacity={0.7}
              >
                <Image source={item.coverArt ? { uri: item.coverArt } : DEFAULT_ICON} style={styles.albumGridImage} />
                <View style={{ width: '100%', minWidth: 0, overflow: 'hidden' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    {isPinned && (
                      <Ionicons name="pin" size={13} color={themeColor} style={{ marginRight: 4, flexShrink: 0 }} />
                    )}
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <MarqueeText text={item.album} style={[styles.albumGridTitle, { color: dynamicStyles.text }]} />
                    </View>
                  </View>
                  <MarqueeText text={item.artist} style={[styles.albumGridArtist, { color: dynamicStyles.subText, marginTop: 2 }]} />
                </View>
              </TouchableOpacity>
            );

            if (Platform.OS === 'ios') {
              return (
                <View collapsable={false} style={[styles.albumGridItem, { margin: 0, padding: 0 }]}>
                  <NativeContextMenu
                    style={{ width: '100%' }}
                    items={isPinned ? unpinMenuItem : pinMenuItem}
                    previewBackgroundColor={dynamicStyles.card}
                    onMenuItemSelected={() => onTogglePinAlbum?.(albumKey)}
                    onPreviewPress={() => openAlbumItem(item)}
                  >
                    {albumCard}
                  </NativeContextMenu>
                </View>
              );
            }

            return albumCard;
          }

          const title = isPlaylistsTab ? item.playlistName : item.artistName;
          const artSource = isPlaylistsTab ? getPlaylistFirstArt(item, localLibrary) : (item.coverArt ? { uri: item.coverArt } : DEFAULT_ICON);
          const isSmart = isPlaylistsTab && item.type === 'smart';
          const isLast = index === data.length - 1;
          const rowKey = String(item.id ?? index);

          if (!isPlaylistsTab) {
            const isPinned = pinnedArtistSet.has(item.artistName);
            const artistRowContent = (
              <TouchableOpacity
                style={[
                  styles.checkRow,
                  Platform.OS === 'ios'
                    ? { borderBottomWidth: 0, paddingVertical: 10, paddingHorizontal: 10 }
                    : { borderBottomWidth: 0, paddingVertical: 14 },
                ]}
                onPress={() => openArtistItem(item)}
                onLongPress={
                  Platform.OS !== 'ios'
                    ? () => handleAndroidPinPrompt(item.artistName, isPinned, () => onTogglePinArtist?.(item.artistName))
                    : undefined
                }
                delayLongPress={300}
                activeOpacity={0.6}
              >
                <Image source={artSource} style={[styles.playlistIconArt, { borderRadius: 35 }]} />
                <View style={{ flex: 1, marginLeft: 15, marginRight: 10, minWidth: 0, overflow: 'hidden' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    {isPinned && (
                      <Ionicons name="pin" size={14} color={themeColor} style={{ marginRight: 6, flexShrink: 0 }} />
                    )}
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <MarqueeText text={title} style={[styles.rowTitle, { color: dynamicStyles.text, marginLeft: 0 }]} />
                    </View>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={20} color={dynamicStyles.subText} />
              </TouchableOpacity>
            );

            if (Platform.OS === 'ios') {
              return (
                <View collapsable={false} style={{ backgroundColor: 'transparent', paddingHorizontal: 6, paddingVertical: 4 }}>
                  <NativeContextMenu
                    style={{ width: '100%' }}
                    items={isPinned ? unpinMenuItem : pinMenuItem}
                    previewBackgroundColor={dynamicStyles.card}
                    onMenuItemSelected={() => onTogglePinArtist?.(item.artistName)}
                    onPreviewPress={() => openArtistItem(item)}
                  >
                    {artistRowContent}
                  </NativeContextMenu>
                </View>
              );
            }

            return <Animated.View style={{ backgroundColor: 'transparent' }}>{artistRowContent}</Animated.View>;
          }

          const isPinned = !item.isAll && pinnedPlaylistSet.has(item.id);
          const isRowPressing = pressingPlaylistKey === rowKey;
          const isRowHidden = activeMorphRowKey === rowKey;
          const hasSongCovers = Boolean(playlistHasSongCoversMap.get(item.isAll ? 'all_songs' : item.id));
          const hasCustomCover = Boolean(item.isAll ? allSongsCoverUri : item.localCoverImageUri);

          const rowMenuItems = item.isAll
            ? buildAllSongsMenuItems(hasSongCovers, hasCustomCover)
            : buildPlaylistMenuItems(isSmart, isPinned, hasSongCovers, hasCustomCover);

          if (Platform.OS === 'ios') {
            return (
              <View collapsable={false} style={{ backgroundColor: 'transparent' }}>
                <View
                  collapsable={false}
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
                          {isPinned && (
                            <Ionicons name="pin" size={14} color={themeColor} style={{ marginRight: 5, flexShrink: 0 }} />
                          )}
                          {showPlaylistTypeIcon && (
                            <Ionicons name={isSmart ? "flash" : "musical-notes"} size={16} color={themeColor} style={{ marginRight: 6, flexShrink: 0 }} />
                          )}
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <MarqueeText text={title} style={[styles.rowTitle, { color: dynamicStyles.text, marginLeft: 0 }]} />
                          </View>
                        </View>
                      </View>
                    </TouchableOpacity>
                  </NativeContextMenu>

                  {renderRowMenuButton(item, rowKey, isPinned, hasSongCovers, hasCustomCover)}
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
                      {isPinned && (
                        <Ionicons name="pin" size={14} color={themeColor} style={{ marginRight: 5, flexShrink: 0 }} />
                      )}
                      {showPlaylistTypeIcon && (
                        <Ionicons name={isSmart ? "flash" : "musical-notes"} size={16} color={themeColor} style={{ marginRight: 6, flexShrink: 0 }} />
                      )}
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <MarqueeText text={title} style={[styles.rowTitle, { color: dynamicStyles.text, marginLeft: 0 }]} />
                      </View>
                    </View>
                  </View>
                </TouchableOpacity>
                
                {renderRowMenuButton(item, rowKey, isPinned, hasSongCovers, hasCustomCover)}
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
        screenWidth={effectiveWidth}
        hasRightMenu={true}
        renderRightCapsuleMenu={renderCapsuleHeaderMenu}
        renderRightSplitMenu={renderSplitHeaderMenu}
      />
    </View>
  );
};