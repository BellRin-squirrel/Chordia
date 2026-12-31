import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { 
  View, Text, FlatList, Image, TouchableOpacity, Modal, TouchableWithoutFeedback,
  Keyboard, Platform, StyleSheet, Animated, Easing, useWindowDimensions
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import {
  Button as SwiftUIButton,
  Divider as SwiftUIDivider,
  Host as SwiftUIHost,
  HStack,
  Image as SwiftUIImage,
  Menu as SwiftUIMenu,
  Text as SwiftUIText,
} from '@expo/ui/swift-ui';
import {
  buttonBorderShape,
  buttonStyle,
  controlSize,
  disabled,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
} from '@expo/ui/swift-ui/modifiers';
import { styles } from '../../styles/styles';
import { MarqueeText } from '../MarqueeText';
import { t, LanguageCode } from '../../utils/i18n';
import { GlassActionButton } from '../ui/GlassActionButton';
import { getAudioDurationSeconds } from '../../utils/id3Parser';
import { getPlaylistSongs } from '../../utils/playlistEvaluator';
import { MeasurableView } from './category/categoryTypes';
import { LiquidSearchHeaderControl } from './LiquidSearchHeaderControl';
import { PlaylistSwiftUIMenu } from './PlaylistSwiftUIMenu';
import NativeMenuButton, { NativeContextMenu, NativeMenuItem } from '../../modules/chordia-native-menu';

const DEFAULT_ICON = require('../../assets/images/icon.png');
const DURATION_CACHE_KEY = 'chordia_song_durations_cache';
const COLLECTION_DURATION_CACHE_KEY = 'chordia_collection_total_durations_cache';
const SONG_ROW_HEIGHT = 72;

const memorySongDurationCache: Record<string, number> = {};
const memoryCollectionDurationCache: Record<string, number> = {};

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

const formatCollectionTotalDuration = (totalSeconds: number, language: LanguageCode): string => {
  const safeSec = Math.max(0, totalSeconds);

  if (safeSec < 3600) {
    const mins = Math.min(59, Math.floor(safeSec / 60));
    return t('duration_minutes', language).replace('{value}', String(mins));
  }

  if (safeSec < 86400) {
    const hours = (Math.floor((safeSec / 3600) * 10) / 10).toFixed(1);
    return t('duration_hours', language).replace('{value}', hours);
  }

  const days = (Math.floor((safeSec / 86400) * 10) / 10).toFixed(1);
  return t('duration_days', language).replace('{value}', days);
};

interface PlaylistCandidateInfo {
  id: string;
  name: string;
  isSmart: boolean;
  fnames: Set<string>;
}

interface SongListRowProps {
  item: any;
  rowKey: string;
  isHidden: boolean;
  isSelectionMode: boolean;
  isSelected: boolean;
  themeColor: string;
  isDark: boolean;
  textColor: string;
  subTextColor: string;
  previewCardBgColor: string;
  baseMenuItems: NativeMenuItem[];
  playlistCandidates: PlaylistCandidateInfo[];
  bulkAddLabel: string;
  addToPlaylistLabel: string;
  AnimatedMenuButton: any;
  onPressRow: (item: any) => void;
  onToggleSelect: (uri: string) => void;
  onLongPressRow: (
    item: any,
    layout: { x: number; y: number; width: number; height: number } | undefined,
    rowKey: string
  ) => void;
  onPressMenuButton: (
    item: any,
    origin: { x: number; y: number; width: number; height: number } | null
  ) => void;
  onNativeMenuAction: (item: any, key: string) => void;
}

const SongListRow = React.memo<SongListRowProps>(({
  item,
  rowKey,
  isHidden,
  isSelectionMode,
  isSelected,
  themeColor,
  isDark,
  textColor,
  subTextColor,
  previewCardBgColor,
  baseMenuItems,
  playlistCandidates,
  bulkAddLabel,
  addToPlaylistLabel,
  AnimatedMenuButton,
  onPressRow,
  onToggleSelect,
  onLongPressRow,
  onPressMenuButton,
  onNativeMenuAction,
}) => {
  const chargeScale = useRef(new Animated.Value(1)).current;
  const rowRef = useRef<MeasurableView | null>(null);
  const menuBtnRef = useRef<MeasurableView | null>(null);
  const initialLayoutRef = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  const isLongPressedRef = useRef(false);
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

  const handlePressIn = () => {
    if (isSelectionMode) return;
    isLongPressedRef.current = false;
    chargeScale.stopAnimation();
    chargeScale.setValue(1);

    if (rowRef.current) {
      rowRef.current.measureInWindow((x, y, measuredWidth, measuredHeight) => {
        if (measuredWidth > 0 && measuredHeight > 0) {
          initialLayoutRef.current = { x, y, width: measuredWidth, height: measuredHeight };
        }
      });
    }

    Animated.timing(chargeScale, {
      toValue: 1.04,
      duration: 300,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    if (isSelectionMode) return;
    if (!isLongPressedRef.current) {
      Animated.timing(chargeScale, {
        toValue: 1,
        duration: 150,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    }
  };

  const handlePress = () => {
    if (isSelectionMode) {
      Keyboard.dismiss();
      if (itemRef.current?.localMusicUri) {
        onToggleSelect(itemRef.current.localMusicUri);
      }
      return;
    }
    handlePressOut();
    Keyboard.dismiss();
    onPressRow(itemRef.current);
  };

  const handleLongPress = () => {
    if (isSelectionMode) return;
    isLongPressedRef.current = true;
    Keyboard.dismiss();
    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); } catch (_) {}

    const triggerOpen = (layout?: { x: number; y: number; width: number; height: number }) => {
      chargeScale.setValue(1);
      onLongPressRow(itemRef.current, layout, rowKey);
    };

    const cached = initialLayoutRef.current;
    if (cached) {
      triggerOpen(cached);
    } else if (!rowRef.current) {
      triggerOpen(undefined);
    } else {
      rowRef.current.measureInWindow((x, y, measuredWidth, measuredHeight) => {
        triggerOpen({ x, y, width: measuredWidth, height: measuredHeight });
      });
    }
  };

  const handleMenuPress = () => {
    Keyboard.dismiss();
    if (!menuBtnRef.current) {
      onPressMenuButton(itemRef.current, null);
      return;
    }
    menuBtnRef.current.measureInWindow((x, y, measuredWidth, measuredHeight) => {
      if (measuredWidth > 0 && measuredHeight > 0) {
        onPressMenuButton(itemRef.current, { x, y, width: measuredWidth, height: measuredHeight });
      } else {
        onPressMenuButton(itemRef.current, null);
      }
    });
  };

  const handleNativeSelect = useCallback(
    (event: { nativeEvent: { key: string } }) => {
      const actionKey = event?.nativeEvent?.key;
      if (actionKey) {
        onNativeMenuAction(itemRef.current, actionKey);
      }
    },
    [onNativeMenuAction]
  );

  const handleNativePreviewPress = useCallback(() => {
    Keyboard.dismiss();
    onPressRow(itemRef.current);
  }, [onPressRow]);

  if (isSelectionMode) {
    return (
      <TouchableOpacity
        style={[
          styles.songRow,
          {
            height: SONG_ROW_HEIGHT,
            paddingVertical: 6,
            paddingLeft: 18,
            paddingRight: 20,
            borderBottomWidth: 0,
            backgroundColor: isSelected
              ? (isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)')
              : 'transparent',
          },
        ]}
        onPress={handlePress}
        activeOpacity={0.6}
      >
        <View style={{ marginRight: 14 }}>
          <Ionicons
            name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
            size={24}
            color={isSelected ? themeColor : subTextColor}
          />
        </View>
        <Image
          source={item.localImageUri ? { uri: item.localImageUri } : DEFAULT_ICON}
          style={styles.smallArt}
        />
        <View style={{ flex: 1, minWidth: 0, overflow: 'hidden', marginRight: 4 }}>
          <MarqueeText text={item.title} style={[styles.songTitle, { color: textColor }]} />
          <MarqueeText text={item.artist} style={[styles.songSub, { color: subTextColor, marginTop: 2 }]} />
        </View>
      </TouchableOpacity>
    );
  }

  if (Platform.OS === 'ios') {
    return (
      <View
        collapsable={false}
        style={[
          styles.songRow,
          {
            height: SONG_ROW_HEIGHT,
            paddingVertical: 6,
            paddingLeft: 14,
            paddingRight: 20,
            borderBottomWidth: 0,
            backgroundColor: 'transparent',
          },
        ]}
      >
        <NativeContextMenu
          style={{ flex: 1, minWidth: 0 }}
          items={rowMenuItems}
          previewBackgroundColor={previewCardBgColor}
          onMenuItemSelected={handleNativeSelect}
          onPreviewPress={handleNativePreviewPress}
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
            onPress={() => {
              Keyboard.dismiss();
              onPressRow(itemRef.current);
            }}
            activeOpacity={0.6}
          >
            <Image
              source={item.localImageUri ? { uri: item.localImageUri } : DEFAULT_ICON}
              style={styles.smallArt}
            />
            <View style={{ flex: 1, minWidth: 0, overflow: 'hidden', marginRight: 4 }}>
              <MarqueeText text={item.title} style={[styles.songTitle, { color: textColor }]} />
              <MarqueeText text={item.artist} style={[styles.songSub, { color: subTextColor, marginTop: 2 }]} />
            </View>
          </TouchableOpacity>
        </NativeContextMenu>

        <View collapsable={false} style={{ width: 38, height: 38, marginLeft: 8, flexShrink: 0 }}>
          <NativeMenuButton
            items={rowMenuItems}
            iconName="ellipsis"
            iconSize={16}
            iconColor={textColor}
            buttonBackgroundColor={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)'}
            style={{ width: 38, height: 38 }}
            onMenuItemSelected={handleNativeSelect}
          />
        </View>
      </View>
    );
  }

  return (
    <Animated.View
      style={{
        backgroundColor: 'transparent',
        opacity: isHidden ? 0 : 1,
        transform: [{ scale: chargeScale }],
      }}
    >
      <View
        ref={rowRef}
        collapsable={false}
        style={[
          styles.songRow,
          { height: SONG_ROW_HEIGHT, borderBottomWidth: 0, backgroundColor: 'transparent' },
        ]}
      >
        <TouchableOpacity
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', minWidth: 0 }}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          onPress={handlePress}
          onLongPress={handleLongPress}
          delayLongPress={300}
          activeOpacity={0.6}
        >
          <Image
            source={item.localImageUri ? { uri: item.localImageUri } : DEFAULT_ICON}
            style={styles.smallArt}
          />
          <View style={{ flex: 1, minWidth: 0, overflow: 'hidden', marginRight: 8 }}>
            <MarqueeText text={item.title} style={[styles.songTitle, { color: textColor }]} />
            <MarqueeText text={item.artist} style={[styles.songSub, { color: subTextColor, marginTop: 2 }]} />
          </View>
        </TouchableOpacity>

        <View ref={menuBtnRef} collapsable={false}>
          <AnimatedMenuButton
            onPress={handleMenuPress}
            isDark={isDark}
            textStyle={textColor}
          />
        </View>
      </View>
    </Animated.View>
  );
});

export const LibrarySongListView = ({
  dynamicStyles, themeColor, isDark, isLandscape, height, insets,
  songs, heroArtSource, heroTitle, hasBlurBackground,
  currentSelectionType, currentPlaylist, showPlaylistTypeIcon,
  searchQuery, setSearchQuery, isSearching, setIsSearching,
  startQueue, onPlayCollectionPress,
  renderFloatingBackButton, flatListRefPortrait, flatListRefLandscape,
  AnimatedMenuButton, language = 'ja', collectionContext = null,
  playlistMenuActions, onOpenPlaylistRowActionSheet,
  isCurrentPlaylistPinned = false, onTogglePinPlaylist,
  songRowActions, activeMorphSongKey, onOpenSongRowActionSheet,
  localPlaylists = [], localLibrary = [], allSongsCoverUri = null,
  selectionStartTrigger = 0, selectionResetTrigger = 0,
  paneWidth, isTabletSplit = false,
}: any) => {

  const isPlaylist = currentSelectionType === 'PLAYLIST';
  const isSmartPlaylist = isPlaylist && currentPlaylist?.type === 'smart';
  const showPlaylistHeaderMenu = isPlaylist && !!currentPlaylist;
  const showRemove = isPlaylist && !currentPlaylist?.isAll;
  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const isPad = Platform.OS === 'ios' && Platform.isPad;
  const { width } = useWindowDimensions();
  const effectiveWidth = paneWidth || width;
  const screenBg = dynamicStyles.screenBg || dynamicStyles.bg;
  const collectionBtnColor = isDark ? '#ffffff' : '#000000';
  const previewCardBgColor = dynamicStyles.card || (isDark ? '#1c1c1e' : '#ffffff');
  const swiftUIColor = toSwiftUIColor(themeColor);
  const swiftUISubColor = toSwiftUIColor(dynamicStyles.subText || '#8e8e93');

  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedSongUris, setSelectedSongUris] = useState<Set<string>>(new Set());
  const [androidSelectionSheetVisible, setAndroidSelectionSheetVisible] = useState(false);

  useEffect(() => {
    if (selectionStartTrigger > 0 && showPlaylistHeaderMenu) {
      setIsSelectionMode(true);
      setSelectedSongUris(new Set());
    }
  }, [selectionStartTrigger, showPlaylistHeaderMenu]);

  useEffect(() => {
    if (selectionResetTrigger > 0) {
      setIsSelectionMode(false);
      setSelectedSongUris(new Set());
      setAndroidSelectionSheetVisible(false);
    }
  }, [selectionResetTrigger]);

  useEffect(() => {
    setIsSelectionMode(false);
    setSelectedSongUris(new Set());
    setAndroidSelectionSheetVisible(false);
  }, [currentSelectionType, currentPlaylist?.id]);

  const topButtonOffset = (insets?.top || 0) + (isPad ? 22 : 12);
  const rightBaseMargin = (isTabletSplit || isLandscape) ? Math.max(insets?.right || 0, 16) : 16;
  const leftBackReservedWidth = isSelectionMode
    ? 100
    : isTabletSplit
      ? 16 + 48 + 8
      : (isLandscape ? Math.max(insets?.left || 0, 16) : 16) + 48 + 12;

  const collectionCacheKey = useMemo(() => {
    if (searchQuery && searchQuery.trim().length > 0) return null;
    if (currentSelectionType === 'PLAYLIST') {
      return `PLAYLIST:::${currentPlaylist?.id || currentPlaylist?.playlistName || 'all_songs'}`;
    }
    if (currentSelectionType === 'ALBUM') {
      return `ALBUM:::${heroTitle}`;
    }
    if (currentSelectionType === 'ARTIST') {
      return `ARTIST:::${heroTitle}`;
    }
    return null;
  }, [searchQuery, currentSelectionType, currentPlaylist?.id, currentPlaylist?.playlistName, heroTitle]);

  const [cachedCollectionSeconds, setCachedCollectionSeconds] = useState<number | null>(() => {
    if (collectionCacheKey && memoryCollectionDurationCache[collectionCacheKey] !== undefined) {
      return memoryCollectionDurationCache[collectionCacheKey];
    }
    return null;
  });
  const [calculatedTotalSeconds, setCalculatedTotalSeconds] = useState<number | null>(null);

  const playlistCandidates = useMemo<PlaylistCandidateInfo[]>(() => {
    if (!Array.isArray(localPlaylists)) return [];
    return localPlaylists
      .filter((pl: any) => pl && !pl.isAll && pl.id !== 'all_songs')
      .map((pl: any) => {
        const fnames = new Set<string>();
        if (pl.type === 'smart') {
          getPlaylistSongs(pl, localLibrary).forEach((s: any) => {
            const fn = s?.musicFilename?.split(/[\\/]/).pop()?.toLowerCase();
            if (fn) fnames.add(fn);
          });
        } else if (Array.isArray(pl.music)) {
          pl.music.forEach((m: any) => {
            const raw = typeof m === 'string' ? m : (m?.musicFilename || m?.path || '');
            const fn = raw.split(/[\\/]/).pop()?.toLowerCase();
            if (fn) fnames.add(fn);
          });
        }
        return {
          id: pl.id,
          name: pl.playlistName || 'Playlist',
          isSmart: pl.type === 'smart',
          fnames,
        };
      });
  }, [localPlaylists, localLibrary]);

  const selectedSongs = useMemo(
    () => (Array.isArray(songs) ? songs.filter((s: any) => s?.localMusicUri && selectedSongUris.has(s.localMusicUri)) : []),
    [songs, selectedSongUris]
  );

  const availablePlaylistsForSelected = useMemo(() => {
    if (selectedSongs.length === 0) return [];
    const targetFnames = selectedSongs
      .map((s: any) => s?.musicFilename?.split(/[\\/]/).pop()?.toLowerCase())
      .filter(Boolean);
    if (targetFnames.length === 0) return [];
    return playlistCandidates.filter((pl) => targetFnames.some((fn: string) => !pl.fnames.has(fn)));
  }, [selectedSongs, playlistCandidates]);

  const baseMenuItems: NativeMenuItem[] = useMemo(
    () => [
      {
        key: 'edit',
        title: t('edit_song_info', language),
        icon: 'pencil',
      },
      {
        key: 'info',
        title: t('view_song_info', language),
        icon: 'info.circle',
      },
      ...(showRemove
        ? [
            {
              key: 'remove_pl',
              title: t('remove_from_this_playlist', language),
              icon: 'minus.circle',
              destructive: 'true' as const,
              dividerBefore: 'true' as const,
            },
          ]
        : []),
      {
        key: 'del_lib',
        title: t('delete_from_library_permanently', language),
        icon: 'trash',
        destructive: 'true',
        dividerBefore: showRemove ? 'false' : 'true',
      },
    ],
    [language, showRemove]
  );

  const bulkAddLabel = t('bulk_add_to_playlist', language);
  const addToPlaylistLabel = t('add_to_playlist', language);

  const hasCurrentPlaylistSongCovers = useMemo(() => {
    if (!showPlaylistHeaderMenu) return false;
    return Array.isArray(songs) && songs.some((s: any) => Boolean(s?.localImageUri));
  }, [showPlaylistHeaderMenu, songs]);

  const hasCurrentPlaylistCustomCover = Boolean(
    currentPlaylist?.isAll ? allSongsCoverUri : currentPlaylist?.localCoverImageUri
  );

  const songsRef = useRef(songs);
  songsRef.current = songs;
  const selectedSongsRef = useRef(selectedSongs);
  selectedSongsRef.current = selectedSongs;
  const collectionContextRef = useRef(collectionContext);
  collectionContextRef.current = collectionContext;
  const startQueueRef = useRef(startQueue);
  startQueueRef.current = startQueue;
  const onOpenSongRowActionSheetRef = useRef(onOpenSongRowActionSheet);
  onOpenSongRowActionSheetRef.current = onOpenSongRowActionSheet;
  const songRowActionsRef = useRef(songRowActions);
  songRowActionsRef.current = songRowActions;

  const onFocusSearch = useCallback(() => setIsSearching(true), [setIsSearching]);
  const onCancelSearch = useCallback(() => {
    setIsSearching(false);
    setSearchQuery('');
    Keyboard.dismiss();
  }, [setIsSearching, setSearchQuery]);

  const exitSelectionMode = useCallback(() => {
    setIsSelectionMode(false);
    setSelectedSongUris(new Set());
    setAndroidSelectionSheetVisible(false);
  }, []);

  const handleToggleSelect = useCallback((uri: string) => {
    setSelectedSongUris((prev) => {
      const next = new Set(prev);
      if (next.has(uri)) next.delete(uri);
      else next.add(uri);
      return next;
    });
  }, []);

  const handleToggleSelectAll = useCallback(() => {
    const visibleUris = (Array.isArray(songs) ? songs : []).map((s: any) => s?.localMusicUri).filter(Boolean);
    if (visibleUris.length === 0) return;
    const allSelected = visibleUris.every((u: string) => selectedSongUris.has(u));
    if (allSelected) {
      setSelectedSongUris(new Set());
    } else {
      setSelectedSongUris(new Set(visibleUris));
    }
  }, [songs, selectedSongUris]);

  useEffect(() => {
    let cancelled = false;

    const initialMemCache =
      collectionCacheKey && memoryCollectionDurationCache[collectionCacheKey] !== undefined
        ? memoryCollectionDurationCache[collectionCacheKey]
        : null;
    setCachedCollectionSeconds(initialMemCache);
    setCalculatedTotalSeconds(null);

    const loadAndRecalculateDurations = async () => {
      if (!Array.isArray(songs) || songs.length === 0) {
        if (!cancelled) {
          setCalculatedTotalSeconds(0);
        }
        return;
      }

      let cachedColSec: number | null = initialMemCache;
      let storedCollectionCache: Record<string, number> = {};
      try {
        const rawCol = await AsyncStorage.getItem(COLLECTION_DURATION_CACHE_KEY);
        if (rawCol) {
          storedCollectionCache = JSON.parse(rawCol);
          Object.assign(memoryCollectionDurationCache, storedCollectionCache);
          if (collectionCacheKey && typeof storedCollectionCache[collectionCacheKey] === 'number') {
            cachedColSec = storedCollectionCache[collectionCacheKey];
          }
        }
      } catch (e) {}

      if (!cancelled && cachedColSec !== null) {
        setCachedCollectionSeconds(cachedColSec);
      }

      let storedSongCache: Record<string, number> = { ...memorySongDurationCache };
      try {
        const rawSong = await AsyncStorage.getItem(DURATION_CACHE_KEY);
        if (rawSong) {
          const parsed = JSON.parse(rawSong);
          storedSongCache = { ...parsed, ...storedSongCache };
          Object.assign(memorySongDurationCache, storedSongCache);
        }
      } catch (e) {}

      let hasNewSongEntries = false;
      let computedSum = 0;

      for (const s of songs) {
        if (cancelled) return;
        const directDur = Number(s?.duration) || 0;
        if (directDur > 0) {
          computedSum += directDur;
          continue;
        }
        const cacheKey = s?.musicFilename?.split(/[\\/]/).pop() || s?.localMusicUri || '';
        let dur = Number(storedSongCache[cacheKey]) || 0;
        if (dur <= 0 && s?.localMusicUri) {
          dur = await getAudioDurationSeconds(s.localMusicUri);
          if (dur > 0 && cacheKey) {
            storedSongCache[cacheKey] = dur;
            memorySongDurationCache[cacheKey] = dur;
            hasNewSongEntries = true;
          }
        }
        if (dur > 0) {
          computedSum += dur;
        }
      }

      if (cancelled) return;

      if (hasNewSongEntries) {
        try {
          await AsyncStorage.setItem(DURATION_CACHE_KEY, JSON.stringify(storedSongCache));
        } catch (e) {}
      }

      const roundedComputed = Math.round(computedSum * 10) / 10;
      if (collectionCacheKey) {
        const isDifferent =
          cachedColSec === null || Math.abs(roundedComputed - cachedColSec) >= 0.5;
        if (isDifferent) {
          setCalculatedTotalSeconds(roundedComputed);
          setCachedCollectionSeconds(roundedComputed);
          memoryCollectionDurationCache[collectionCacheKey] = roundedComputed;
          try {
            const updatedColCache = {
              ...storedCollectionCache,
              ...memoryCollectionDurationCache,
              [collectionCacheKey]: roundedComputed,
            };
            await AsyncStorage.setItem(
              COLLECTION_DURATION_CACHE_KEY,
              JSON.stringify(updatedColCache)
            );
          } catch (e) {}
        }
      } else {
        setCalculatedTotalSeconds(roundedComputed);
      }
    };

    void loadAndRecalculateDurations();
    return () => { cancelled = true; };
  }, [songs, collectionCacheKey]);

  const fallbackDirectDurationSeconds = useMemo(() => {
    if (!Array.isArray(songs) || songs.length === 0) return 0;
    return songs.reduce((sum: number, s: any) => {
      const directDur = Number(s?.duration) || 0;
      if (directDur > 0) return sum + directDur;
      const cacheKey = s?.musicFilename?.split(/[\\/]/).pop() || s?.localMusicUri || '';
      const cached = Number(memorySongDurationCache[cacheKey]) || 0;
      return sum + cached;
    }, 0);
  }, [songs]);

  const totalDurationSeconds =
    calculatedTotalSeconds !== null
      ? calculatedTotalSeconds
      : cachedCollectionSeconds !== null
        ? cachedCollectionSeconds
        : fallbackDirectDurationSeconds;

  const collectionMetaText = useMemo(() => {
    const count = Array.isArray(songs) ? songs.length : 0;
    const countPart = (language === 'ja' || language === 'ko')
      ? `${count}${t('songs_count', language)}`
      : `${count} ${t('songs_count', language)}`;
    const durationPart = formatCollectionTotalDuration(totalDurationSeconds, language as LanguageCode);
    return `${countPart} • ${durationPart}`;
  }, [songs, totalDurationSeconds, language]);

  const handlePressRow = useCallback((item: any) => {
    startQueueRef.current(songsRef.current, item, undefined, collectionContextRef.current);
  }, []);

  const handleLongPressRow = useCallback(
    (
      item: any,
      layout: { x: number; y: number; width: number; height: number } | undefined,
      rowKey: string
    ) => {
      onOpenSongRowActionSheetRef.current?.(item, layout, rowKey);
    },
    []
  );

  const handleNativeMenuAction = useCallback((item: any, key: string) => {
    setTimeout(() => {
      if (key === 'add_pl_bulk' || key === 'add_pl') {
        songRowActionsRef.current?.onAddToPlaylist?.(item);
      } else if (key.startsWith('add_pl_single:::')) {
        const playlistId = key.slice('add_pl_single:::'.length);
        songRowActionsRef.current?.onAddToSinglePlaylist?.(item, playlistId);
      } else if (key === 'edit') {
        songRowActionsRef.current?.onEditSong?.(item);
      } else if (key === 'info') {
        songRowActionsRef.current?.onViewInfo?.(item);
      } else if (key === 'remove_pl') {
        songRowActionsRef.current?.onRemoveFromPlaylist?.(item);
      } else if (key === 'del_lib') {
        songRowActionsRef.current?.onDeletePermanently?.(item);
      }
    }, 100);
  }, []);

  const keyExtractor = useCallback((item: any) => item.localMusicUri, []);

  const getItemLayout = useCallback(
    (_: any, index: number) => ({
      length: SONG_ROW_HEIGHT,
      offset: SONG_ROW_HEIGHT * index,
      index,
    }),
    []
  );

  const renderSongItem = useCallback(
    ({ item, index }: { item: any; index: number }) => {
      const rowKey = String(item.localMusicUri || item.musicFilename || index);
      const isSelected = Boolean(item?.localMusicUri && selectedSongUris.has(item.localMusicUri));
      return (
        <SongListRow
          item={item}
          rowKey={rowKey}
          isHidden={activeMorphSongKey === rowKey}
          isSelectionMode={isSelectionMode}
          isSelected={isSelected}
          themeColor={themeColor}
          isDark={isDark}
          textColor={dynamicStyles.text}
          subTextColor={dynamicStyles.subText}
          previewCardBgColor={previewCardBgColor}
          baseMenuItems={baseMenuItems}
          playlistCandidates={playlistCandidates}
          bulkAddLabel={bulkAddLabel}
          addToPlaylistLabel={addToPlaylistLabel}
          AnimatedMenuButton={AnimatedMenuButton}
          onPressRow={handlePressRow}
          onToggleSelect={handleToggleSelect}
          onLongPressRow={handleLongPressRow}
          onPressMenuButton={() => {}}
          onNativeMenuAction={handleNativeMenuAction}
        />
      );
    },
    [
      activeMorphSongKey,
      isSelectionMode,
      selectedSongUris,
      themeColor,
      isDark,
      dynamicStyles.text,
      dynamicStyles.subText,
      previewCardBgColor,
      baseMenuItems,
      playlistCandidates,
      bulkAddLabel,
      addToPlaylistLabel,
      AnimatedMenuButton,
      handlePressRow,
      handleToggleSelect,
      handleLongPressRow,
      handleNativeMenuAction,
    ]
  );

  const selectionMenuItems = [
    <SwiftUIMenu key="sel_add_pl" label={t('add_to_playlist', language)} systemImage="plus.circle">
      {availablePlaylistsForSelected.map((pl) => (
        <SwiftUIButton
          key={`sel_pl_${pl.id}`}
          label={pl.name}
          systemImage={pl.isSmart ? 'bolt' : 'music.note.list'}
          onPress={() =>
            setTimeout(() => {
              songRowActionsRef.current?.onAddMultipleToSinglePlaylist?.(selectedSongsRef.current, pl.id);
            }, 100)
          }
        />
      ))}
      {availablePlaylistsForSelected.length > 0 && <SwiftUIDivider key="sel_pl_div" />}
      <SwiftUIButton
        key="sel_pl_bulk"
        label={t('bulk_add_to_playlist', language)}
        systemImage="checklist"
        onPress={() =>
          setTimeout(() => {
            songRowActionsRef.current?.onAddMultipleToPlaylist?.(selectedSongsRef.current);
          }, 100)
        }
      />
    </SwiftUIMenu>,
    ...(showRemove
      ? [
          <SwiftUIButton
            key="sel_remove_pl"
            label={t('remove_from_this_playlist', language)}
            systemImage="minus.circle"
            role="destructive"
            onPress={() =>
              setTimeout(() => {
                songRowActionsRef.current?.onRemoveMultipleFromPlaylist?.(selectedSongsRef.current);
              }, 100)
            }
          />,
        ]
      : []),
    <SwiftUIDivider key="sel_div_del" />,
    <SwiftUIButton
      key="sel_del_lib"
      label={t('delete_from_library_permanently', language)}
      systemImage="trash"
      role="destructive"
      onPress={() =>
        setTimeout(() => {
          songRowActionsRef.current?.onDeleteMultiplePermanently?.(selectedSongsRef.current);
        }, 100)
      }
    />,
  ];

  const renderRightCapsulePlaylistMenu = () => {
    if (!showPlaylistHeaderMenu || !playlistMenuActions) return null;

    if (isSelectionMode) {
      if (Platform.OS === 'ios') {
        if (selectedSongs.length === 0) {
          return (
            <SwiftUIButton
              key="sel_capsule_disabled"
              label=""
              onPress={() => {}}
              modifiers={[
                buttonStyle('plain'),
                frame({ width: 42, height: 44, alignment: 'center' }),
                disabled(true),
              ]}
            >
              <HStack modifiers={[frame({ width: 42, height: 44, alignment: 'center' })]}>
                <SwiftUIImage systemName="ellipsis" size={18} color={swiftUISubColor} />
              </HStack>
            </SwiftUIButton>
          );
        }
        return (
          <SwiftUIMenu
            key="sel_capsule_active"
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
            {selectionMenuItems}
          </SwiftUIMenu>
        );
      }

      return (
        <TouchableOpacity
          onPress={() => {
            if (selectedSongs.length > 0) setAndroidSelectionSheetVisible(true);
          }}
          disabled={selectedSongs.length === 0}
          style={{
            width: 42,
            height: 44,
            justifyContent: 'center',
            alignItems: 'center',
            opacity: selectedSongs.length === 0 ? 0.38 : 1,
          }}
          activeOpacity={0.7}
        >
          <Ionicons name="ellipsis-horizontal" size={20} color={themeColor} />
        </TouchableOpacity>
      );
    }

    return (
      <PlaylistSwiftUIMenu
        playlist={currentPlaylist}
        isDark={isDark}
        themeColor={themeColor}
        language={language}
        compactPlain
        isPinned={isCurrentPlaylistPinned}
        hasSongCovers={hasCurrentPlaylistSongCovers}
        hasCustomCover={hasCurrentPlaylistCustomCover}
        onSelectSongs={() => setIsSelectionMode(true)}
        onTogglePin={!currentPlaylist?.isAll ? () => onTogglePinPlaylist?.(currentPlaylist.id) : undefined}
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
        onAndroidPress={() => onOpenPlaylistRowActionSheet?.(currentPlaylist)}
      />
    );
  };

  const renderRightSplitPlaylistMenu = () => {
    if (!showPlaylistHeaderMenu || !playlistMenuActions) return null;

    if (isSelectionMode) {
      if (Platform.OS === 'ios') {
        if (selectedSongs.length === 0) {
          return (
            <View style={{ opacity: 0.38 }}>
              <SwiftUIHost key="sel_split_disabled" matchContents colorScheme={isDark ? 'dark' : 'light'}>
                <SwiftUIButton
                  label={t('multiple_selection', language)}
                  systemImage="ellipsis"
                  onPress={() => {}}
                  modifiers={[
                    buttonStyle(useLiquidGlass ? 'glass' : 'bordered'),
                    controlSize('extraLarge'),
                    labelStyle('iconOnly'),
                    buttonBorderShape('circle'),
                    foregroundStyle(swiftUIColor),
                    disabled(true),
                  ]}
                />
              </SwiftUIHost>
            </View>
          );
        }
        return (
          <SwiftUIHost key="sel_split_active" matchContents colorScheme={isDark ? 'dark' : 'light'}>
            <SwiftUIMenu
              label={t('multiple_selection', language)}
              systemImage="ellipsis"
              modifiers={[
                buttonStyle(useLiquidGlass ? 'glass' : 'bordered'),
                controlSize('extraLarge'),
                labelStyle('iconOnly'),
                buttonBorderShape('circle'),
                foregroundStyle(swiftUIColor),
              ]}
            >
              {selectionMenuItems}
            </SwiftUIMenu>
          </SwiftUIHost>
        );
      }

      return (
        <TouchableOpacity
          onPress={() => {
            if (selectedSongs.length > 0) setAndroidSelectionSheetVisible(true);
          }}
          disabled={selectedSongs.length === 0}
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            justifyContent: 'center',
            alignItems: 'center',
            backgroundColor: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.07)',
            opacity: selectedSongs.length === 0 ? 0.38 : 1,
          }}
          activeOpacity={0.7}
        >
          <Ionicons name="ellipsis-horizontal" size={20} color={themeColor} />
        </TouchableOpacity>
      );
    }

    return (
      <PlaylistSwiftUIMenu
        playlist={currentPlaylist}
        isDark={isDark}
        themeColor={themeColor}
        language={language}
        controlSizeMode="extraLarge"
        isPinned={isCurrentPlaylistPinned}
        hasSongCovers={hasCurrentPlaylistSongCovers}
        hasCustomCover={hasCurrentPlaylistCustomCover}
        onSelectSongs={() => setIsSelectionMode(true)}
        onTogglePin={!currentPlaylist?.isAll ? () => onTogglePinPlaylist?.(currentPlaylist.id) : undefined}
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
        onAndroidPress={() => onOpenPlaylistRowActionSheet?.(currentPlaylist)}
      />
    );
  };

  const renderTopLeftControl = () => {
    if (!isSelectionMode) {
      return renderFloatingBackButton();
    }

    return (
      <View style={{
        position: 'absolute',
        top: topButtonOffset,
        left: isTabletSplit ? 16 : (isLandscape ? Math.max(insets?.left || 0, 16) : 16),
        zIndex: 45,
      }}>
        {Platform.OS === 'ios' ? (
          <SwiftUIHost matchContents colorScheme={isDark ? 'dark' : 'light'}>
            <SwiftUIButton
              label={t('done_btn', language)}
              onPress={exitSelectionMode}
              modifiers={[
                buttonStyle(useLiquidGlass ? 'glass' : 'bordered'),
                buttonBorderShape('capsule'),
                controlSize('large'),
                foregroundStyle(swiftUIColor),
              ]}
            />
          </SwiftUIHost>
        ) : (
          <GlassActionButton
            isDark={isDark}
            glassTintColor={themeColor}
            onPress={exitSelectionMode}
            style={{
              height: 40,
              paddingHorizontal: 16,
              borderRadius: 20,
              backgroundColor: themeColor,
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 14 }}>{t('done_btn', language)}</Text>
          </GlassActionButton>
        )}
      </View>
    );
  };

  const allVisibleSelected = Array.isArray(songs) && songs.length > 0 && songs.every((s: any) => s?.localMusicUri && selectedSongUris.has(s.localMusicUri));
  const selectionToolbar = isSelectionMode ? (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 10,
        marginHorizontal: 16,
        marginBottom: 8,
        borderRadius: 16,
        overflow: 'hidden',
        backgroundColor: useLiquidGlass ? 'transparent' : (isDark ? 'rgba(44,44,46,0.9)' : 'rgba(242,242,247,0.92)'),
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: isDark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.08)',
      }}
    >
      {useLiquidGlass && (
        <GlassView
          pointerEvents="none"
          glassEffectStyle="regular"
          colorScheme={isDark ? 'dark' : 'light'}
          tintColor={isDark ? 'rgba(28,28,32,0.58)' : 'rgba(255,255,255,0.64)'}
          style={StyleSheet.absoluteFill}
        />
      )}
      <TouchableOpacity onPress={handleToggleSelectAll} activeOpacity={0.7}>
        <Text style={{ color: themeColor, fontWeight: 'bold', fontSize: 13 }}>
          {allVisibleSelected ? t('deselect_all', language) : t('select_all', language)}
        </Text>
      </TouchableOpacity>
      <Text style={{ color: dynamicStyles.subText, fontSize: 13, fontWeight: '600' }}>
        {t('selected_count', language)}: <Text style={{ color: themeColor, fontWeight: 'bold' }}>{selectedSongs.length}</Text> / {Array.isArray(songs) ? songs.length : 0} {t('songs_count', language)}
      </Text>
    </View>
  ) : null;

  const landscapeArtSize = height * 0.4;
  const heroSectionElement = isSearching ? null : (
    <View style={(isLandscape && !isTabletSplit) ? { padding: 10, alignItems: 'center', width: '100%' } : styles.plHero}>
      <Image 
        source={heroArtSource} 
        style={(isLandscape && !isTabletSplit) ? { width: landscapeArtSize, height: landscapeArtSize, borderRadius: 12 } : styles.plHeroArt} 
      />
      <View style={{ width: '100%', paddingHorizontal: 20, alignItems: 'center', marginTop: (isLandscape && !isTabletSplit) ? 10 : 15, minWidth: 0, overflow: 'hidden' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', maxWidth: '100%' }}>
          {showPlaylistTypeIcon && isPlaylist && (
            <Ionicons name={isSmartPlaylist ? "flash" : "musical-notes"} size={(isLandscape && !isTabletSplit) ? 18 : 22} color={themeColor} style={{ marginRight: 8 }} />
          )}
          <View style={{ flexShrink: 1, minWidth: 0 }}>
            <MarqueeText text={heroTitle} align="center" style={[styles.plHeroTitle, { color: dynamicStyles.text, marginTop: 0, paddingHorizontal: 0 }, (isLandscape && !isTabletSplit) && { fontSize: 18 }]} />
          </View>
        </View>
        <Text
          style={{
            color: dynamicStyles.subText,
            fontSize: (isLandscape && !isTabletSplit) ? 12 : 13,
            fontWeight: '600',
            marginTop: 6,
            textAlign: 'center',
            fontVariant: ['tabular-nums'],
          }}
          numberOfLines={1}
        >
          {collectionMetaText}
        </Text>
      </View>
      
      {!isSelectionMode && (
        <View style={{ flexDirection: 'row', width: '100%', justifyContent: 'center', gap: 10, marginTop: 15, paddingHorizontal: 10 }}>
          {Platform.OS === 'ios' ? (
            <>
              <SwiftUIHost
                style={{ flex: 1, maxWidth: 165, height: 50 }}
                colorScheme={isDark ? 'dark' : 'light'}
              >
                <SwiftUIButton
                  onPress={() => onPlayCollectionPress(songs, false)}
                  modifiers={[
                    buttonStyle(useLiquidGlass ? 'glass' : 'bordered'),
                    buttonBorderShape('capsule'),
                    controlSize('large'),
                    foregroundStyle(collectionBtnColor),
                  ]}
                >
                  <HStack
                    spacing={8}
                    modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity })]}
                  >
                    <SwiftUIImage systemName="play.fill" size={16} color={collectionBtnColor} />
                    <SwiftUIText modifiers={[font({ size: 15, weight: 'bold' }), lineLimit(1), minimumScaleFactor(0.75)]}>
                      {t('play_btn', language)}
                    </SwiftUIText>
                  </HStack>
                </SwiftUIButton>
              </SwiftUIHost>

              <SwiftUIHost
                style={{ flex: 1, maxWidth: 165, height: 50 }}
                colorScheme={isDark ? 'dark' : 'light'}
              >
                <SwiftUIButton
                  onPress={() => onPlayCollectionPress(songs, true)}
                  modifiers={[
                    buttonStyle(useLiquidGlass ? 'glass' : 'bordered'),
                    buttonBorderShape('capsule'),
                    controlSize('large'),
                    foregroundStyle(collectionBtnColor),
                  ]}
                >
                  <HStack
                    spacing={8}
                    modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity })]}
                  >
                    <SwiftUIImage systemName="shuffle" size={16} color={collectionBtnColor} />
                    <SwiftUIText modifiers={[font({ size: 15, weight: 'bold' }), lineLimit(1), minimumScaleFactor(0.75)]}>
                      {t('shuffle_btn', language)}
                    </SwiftUIText>
                  </HStack>
                </SwiftUIButton>
              </SwiftUIHost>
            </>
          ) : (
            <>
              <GlassActionButton
                isDark={isDark}
                onPress={() => onPlayCollectionPress(songs, false)}
                style={[styles.plMainBtn, { maxWidth: 160, backgroundColor: hasBlurBackground ? 'transparent' : dynamicStyles.card, overflow: 'hidden' }, hasBlurBackground && { shadowOpacity: 0, elevation: 0, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' }]}
                contentStyle={{ flexDirection: 'row', gap: 8 }}
              >
                {hasBlurBackground && <BlurView intensity={isDark ? 30 : 80} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />}
                <Ionicons name="play" size={20} color={isDark ? '#fff' : '#000'} />
                <Text style={[styles.plMainBtnText, { color: isDark ? '#fff' : '#000', fontSize: 14 }]}>{t('play_btn', language)}</Text>
              </GlassActionButton>
              <GlassActionButton
                isDark={isDark}
                onPress={() => onPlayCollectionPress(songs, true)}
                style={[styles.plMainBtn, { maxWidth: 160, backgroundColor: hasBlurBackground ? 'transparent' : dynamicStyles.card, overflow: 'hidden' }, hasBlurBackground && { shadowOpacity: 0, elevation: 0, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' }]}
                contentStyle={{ flexDirection: 'row', gap: 8 }}
              >
                {hasBlurBackground && <BlurView intensity={isDark ? 30 : 80} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />}
                <Ionicons name="shuffle" size={20} color={isDark ? '#fff' : '#000'} />
                <Text style={[styles.plMainBtnText, { color: isDark ? '#fff' : '#000', fontSize: 14 }]}>{t('shuffle_btn', language)}</Text>
              </GlassActionButton>
            </>
          )}
        </View>
      )}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: screenBg }}>
      {hasBlurBackground ? (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: -100, bottom: -100, left: -100, right: -100 }}
        >
          <Image
            source={heroArtSource}
            style={StyleSheet.absoluteFill}
            blurRadius={80}
            resizeMode="cover"
          />
          <BlurView
            intensity={isDark ? 70 : 85}
            tint={isDark ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
        </View>
      ) : (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: -100, bottom: -100, left: -100, right: -100, backgroundColor: screenBg }}
        />
      )}

      {renderTopLeftControl()}

      <LiquidSearchHeaderControl
        isSearching={isSearching}
        onOpenSearch={onFocusSearch}
        onCloseSearch={onCancelSearch}
        searchQuery={searchQuery}
        onChangeSearchQuery={setSearchQuery}
        placeholder={t('search_song_artist_placeholder', language)}
        isDark={isDark}
        themeColor={themeColor}
        dynamicStyles={dynamicStyles}
        topOffset={topButtonOffset}
        rightBaseMargin={rightBaseMargin}
        leftReservedWidth={leftBackReservedWidth}
        screenWidth={effectiveWidth}
        hasRightMenu={showPlaylistHeaderMenu && !!playlistMenuActions}
        renderRightCapsuleMenu={renderRightCapsulePlaylistMenu}
        renderRightSplitMenu={renderRightSplitPlaylistMenu}
      />
      
      {(isLandscape && !isTabletSplit) ? (
        <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
          {!isSearching && (
            <View style={{ flex: 1, justifyContent: 'center', paddingTop: 10, paddingLeft: Math.max(insets?.left || 0, 16) }}>
              {heroSectionElement}
            </View>
          )}
          <View style={{ flex: isSearching ? 1 : 1.5, paddingTop: (insets?.top || 0) + (isPad ? 80 : 64) }}>
            {selectionToolbar}
            <FlatList
              ref={flatListRefLandscape} 
              data={songs}
              extraData={{ isSelectionMode, selectedSongUris }}
              keyExtractor={keyExtractor}
              getItemLayout={getItemLayout}
              initialNumToRender={15}
              maxToRenderPerBatch={12}
              updateCellsBatchingPeriod={16}
              windowSize={21}
              removeClippedSubviews={false}
              style={{ flex: 1 }}
              keyboardShouldPersistTaps="handled"
              renderItem={renderSongItem}
              contentContainerStyle={{ paddingBottom: 40 + (insets?.bottom || 0), paddingRight: Math.max(insets?.right || 0, 16) }}
            />
          </View>
        </View>
      ) : (
        <View style={StyleSheet.absoluteFill}>
          {isSelectionMode && (
            <View style={{ paddingTop: topButtonOffset + 54, zIndex: 20 }}>
              {selectionToolbar}
            </View>
          )}
          <FlatList
            ref={flatListRefPortrait} 
            data={songs}
            extraData={{ isSelectionMode, selectedSongUris }}
            keyExtractor={keyExtractor}
            getItemLayout={getItemLayout}
            initialNumToRender={15}
            maxToRenderPerBatch={12}
            updateCellsBatchingPeriod={16}
            windowSize={21}
            removeClippedSubviews={false}
            style={StyleSheet.absoluteFill}
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={
              isSelectionMode
                ? null
                : <View style={{ paddingTop: (insets?.top || 0) + (isPad ? 80 : 64) }}>{heroSectionElement}</View>
            }
            snapToOffsets={isSelectionMode ? undefined : [0, 70]} 
            snapToEnd={false} 
            renderItem={renderSongItem}
            contentContainerStyle={{ paddingBottom: 180 + (insets?.bottom || 0) }}
          />
        </View>
      )}

      {Platform.OS !== 'ios' && (
        <Modal visible={androidSelectionSheetVisible} transparent animationType="fade" onRequestClose={() => setAndroidSelectionSheetVisible(false)}>
          <TouchableWithoutFeedback onPress={() => setAndroidSelectionSheetVisible(false)}>
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end', paddingHorizontal: 15, paddingBottom: Math.max(insets?.bottom || 0, 20) + 15 }}>
              <TouchableWithoutFeedback>
                <View style={{ gap: 10 }}>
                  <View style={{ backgroundColor: dynamicStyles.card, borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: dynamicStyles.border }}>
                    <TouchableOpacity
                      style={{ flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12, borderBottomWidth: 1, borderBottomColor: dynamicStyles.border }}
                      onPress={() => {
                        setAndroidSelectionSheetVisible(false);
                        songRowActionsRef.current?.onAddMultipleToPlaylist?.(selectedSongsRef.current);
                      }}
                    >
                      <Ionicons name="add-circle-outline" size={22} color={themeColor} />
                      <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: '600' }}>{t('add_to_playlist', language)}</Text>
                    </TouchableOpacity>
                    {showRemove && (
                      <TouchableOpacity
                        style={{ flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12, borderBottomWidth: 1, borderBottomColor: dynamicStyles.border }}
                        onPress={() => {
                          setAndroidSelectionSheetVisible(false);
                          songRowActionsRef.current?.onRemoveMultipleFromPlaylist?.(selectedSongsRef.current);
                        }}
                      >
                        <Ionicons name="remove-circle-outline" size={22} color="#ef4444" />
                        <Text style={{ color: '#ef4444', fontSize: 16, fontWeight: '600' }}>{t('remove_from_this_playlist', language)}</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      style={{ flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 }}
                      onPress={() => {
                        setAndroidSelectionSheetVisible(false);
                        songRowActionsRef.current?.onDeleteMultiplePermanently?.(selectedSongsRef.current);
                      }}
                    >
                      <Ionicons name="trash-outline" size={22} color="#ef4444" />
                      <Text style={{ color: '#ef4444', fontSize: 16, fontWeight: '600' }}>{t('delete_from_library_permanently', language)}</Text>
                    </TouchableOpacity>
                  </View>
                  <TouchableOpacity
                    style={{ backgroundColor: dynamicStyles.card, borderRadius: 16, height: 50, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: dynamicStyles.border }}
                    onPress={() => setAndroidSelectionSheetVisible(false)}
                  >
                    <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: 'bold' }}>{t('cancel', language)}</Text>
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