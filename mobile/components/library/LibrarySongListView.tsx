import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { 
  View, Text, FlatList, Image, TouchableOpacity, TouchableWithoutFeedback, Modal,
  Keyboard, Platform, StyleSheet, Animated, Easing, useWindowDimensions
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BlurView } from 'expo-blur';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import {
  Button as SwiftUIButton,
  Host as SwiftUIHost,
  HStack,
  Image as SwiftUIImage,
  Text as SwiftUIText,
} from '@expo/ui/swift-ui';
import {
  buttonBorderShape,
  buttonStyle,
  controlSize,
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
import { MeasurableView } from './category/categoryTypes';
import { LiquidSearchHeaderControl } from './LiquidSearchHeaderControl';
import { PlaylistSwiftUIMenu } from './PlaylistSwiftUIMenu';
import { LiquidGlassMenuCard, LiquidGlassMenuItem } from './LiquidGlassMenuCard';
import NativeMenuButton, { NativeContextMenu, NativeMenuItem } from '../../modules/chordia-native-menu';

const DEFAULT_ICON = require('../../assets/images/icon.png');
const DURATION_CACHE_KEY = 'chordia_song_durations_cache';
const COLLECTION_DURATION_CACHE_KEY = 'chordia_collection_total_durations_cache';
const SONG_ROW_HEIGHT = 72;

// 画面を閉じて再び開いた際に 0ms でキャッシュ値を表示するためのメモリキャッシュ
const memorySongDurationCache: Record<string, number> = {};
const memoryCollectionDurationCache: Record<string, number> = {};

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

interface SongListRowProps {
  item: any;
  rowKey: string;
  isHidden: boolean;
  isDark: boolean;
  textColor: string;
  subTextColor: string;
  previewCardBgColor: string;
  nativeMenuItems: NativeMenuItem[];
  AnimatedMenuButton: any;
  onPressRow: (item: any) => void;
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
  isDark,
  textColor,
  subTextColor,
  previewCardBgColor,
  nativeMenuItems,
  AnimatedMenuButton,
  onPressRow,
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

  const handlePressIn = () => {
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
    handlePressOut();
    Keyboard.dismiss();
    onPressRow(itemRef.current);
  };

  const handleLongPress = () => {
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
          items={nativeMenuItems}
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
            items={nativeMenuItems}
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
}: any) => {

  const isPlaylist = currentSelectionType === 'PLAYLIST';
  const isSmartPlaylist = isPlaylist && currentPlaylist?.type === 'smart';
  const showPlaylistHeaderMenu = isPlaylist && !!currentPlaylist;
  const showRemove = isPlaylist && !currentPlaylist?.isAll;
  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const isPad = Platform.OS === 'ios' && Platform.isPad;
  const { width } = useWindowDimensions();
  const screenBg = dynamicStyles.screenBg || dynamicStyles.bg;
  const collectionBtnColor = isDark ? '#ffffff' : '#000000';
  const previewCardBgColor = dynamicStyles.card || (isDark ? '#1c1c1e' : '#ffffff');

  const topButtonOffset = (insets?.top || 0) + (isPad ? 22 : 12);
  const rightBaseMargin = Math.max(insets?.right || 0, 16);
  const leftBackReservedWidth = (isLandscape ? Math.max(insets?.left || 0, 16) : 16) + 48 + 12;

  // Androidフォールバック用の軽量ポップアップメニュー
  const [popoverState, setPopoverState] = useState<{
    song: any;
    origin: { x: number; y: number; width: number; height: number } | null;
  } | null>(null);
  const popoverAnim = useRef(new Animated.Value(0)).current;
  const isPopoverClosingRef = useRef(false);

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

  // iOS UIKit UIMenu に渡すメニュー項目配列（全行で同じ参照を共有して再生成を防ぐ）
  const nativeMenuItems: NativeMenuItem[] = useMemo(
    () => [
      {
        key: 'add_pl',
        title: t('add_to_playlist', language),
        icon: 'plus.circle',
      },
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

  // コールバック参照を安定化して SongListRow の React.memo を維持する
  const songsRef = useRef(songs);
  songsRef.current = songs;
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

      // 1. コレクション単位のキャッシュを読み込み、最初はそのキャッシュを表示する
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

      // 2. 各楽曲キャッシュを読み込む
      let storedSongCache: Record<string, number> = { ...memorySongDurationCache };
      try {
        const rawSong = await AsyncStorage.getItem(DURATION_CACHE_KEY);
        if (rawSong) {
          const parsed = JSON.parse(rawSong);
          storedSongCache = { ...parsed, ...storedSongCache };
          Object.assign(memorySongDurationCache, storedSongCache);
        }
      } catch (e) {}

      // 3. 再生時間の計算を開始する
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

      // 4. 計算結果がキャッシュと異なる（または未保存の）場合のみ表示を修正し、キャッシュも更新する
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
      if (key === 'add_pl') songRowActionsRef.current?.onAddToPlaylist?.(item);
      else if (key === 'edit') songRowActionsRef.current?.onEditSong?.(item);
      else if (key === 'info') songRowActionsRef.current?.onViewInfo?.(item);
      else if (key === 'remove_pl') songRowActionsRef.current?.onRemoveFromPlaylist?.(item);
      else if (key === 'del_lib') songRowActionsRef.current?.onDeletePermanently?.(item);
    }, 100);
  }, []);

  const openPopoverMenu = useCallback(
    (
      song: any,
      origin: { x: number; y: number; width: number; height: number } | null
    ) => {
      isPopoverClosingRef.current = false;
      setPopoverState({ song, origin });
      popoverAnim.setValue(0);
      Animated.spring(popoverAnim, {
        toValue: 1,
        damping: 22,
        stiffness: 320,
        mass: 0.7,
        useNativeDriver: true,
      }).start();
    },
    [popoverAnim]
  );

  const closePopoverMenu = useCallback(
    (callback?: () => void) => {
      if (isPopoverClosingRef.current) return;
      isPopoverClosingRef.current = true;
      Animated.timing(popoverAnim, {
        toValue: 0,
        duration: 130,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(() => {
        setPopoverState(null);
        isPopoverClosingRef.current = false;
        if (callback) {
          setTimeout(callback, 50);
        }
      });
    },
    [popoverAnim]
  );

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
      return (
        <SongListRow
          item={item}
          rowKey={rowKey}
          isHidden={activeMorphSongKey === rowKey}
          isDark={isDark}
          textColor={dynamicStyles.text}
          subTextColor={dynamicStyles.subText}
          previewCardBgColor={previewCardBgColor}
          nativeMenuItems={nativeMenuItems}
          AnimatedMenuButton={AnimatedMenuButton}
          onPressRow={handlePressRow}
          onLongPressRow={handleLongPressRow}
          onPressMenuButton={openPopoverMenu}
          onNativeMenuAction={handleNativeMenuAction}
        />
      );
    },
    [
      activeMorphSongKey,
      isDark,
      dynamicStyles.text,
      dynamicStyles.subText,
      previewCardBgColor,
      nativeMenuItems,
      AnimatedMenuButton,
      handlePressRow,
      handleLongPressRow,
      openPopoverMenu,
      handleNativeMenuAction,
    ]
  );

    const renderRightCapsulePlaylistMenu = () => {
    if (!showPlaylistHeaderMenu || !playlistMenuActions) return null;
    return (
      <PlaylistSwiftUIMenu
        playlist={currentPlaylist}
        isDark={isDark}
        themeColor={themeColor}
        language={language}
        compactPlain
        isPinned={isCurrentPlaylistPinned}
        onTogglePin={!currentPlaylist?.isAll ? () => onTogglePinPlaylist?.(currentPlaylist.id) : undefined}
        onRename={playlistMenuActions.onRename}
        onChangeCover={playlistMenuActions.onChangeCover}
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
    return (
      <PlaylistSwiftUIMenu
        playlist={currentPlaylist}
        isDark={isDark}
        themeColor={themeColor}
        language={language}
        controlSizeMode="extraLarge"
        isPinned={isCurrentPlaylistPinned}
        onTogglePin={!currentPlaylist?.isAll ? () => onTogglePinPlaylist?.(currentPlaylist.id) : undefined}
        onRename={playlistMenuActions.onRename}
        onChangeCover={playlistMenuActions.onChangeCover}
        onEditRules={playlistMenuActions.onEditRules}
        onConvertToNormal={playlistMenuActions.onConvertToNormal}
        onEditSongs={playlistMenuActions.onEditSongs}
        onDuplicate={playlistMenuActions.onDuplicate}
        onDelete={playlistMenuActions.onDelete}
        onAndroidPress={() => onOpenPlaylistRowActionSheet?.(currentPlaylist)}
      />
    );
  };

  const popoverMenuWidth = Math.min(256, width - 32);
  const safeTop = (insets?.top || 0) + 16;
  const safeBottom = height - (insets?.bottom || 0) - 16;
  const maxPopoverHeight = Math.max(140, safeBottom - safeTop);

  const popoverItems: LiquidGlassMenuItem[] = popoverState?.song
    ? [
        {
          key: 'add_pl',
          label: t('add_to_playlist', language),
          sfSymbol: 'plus.circle',
          ionicon: 'add-circle-outline',
          onPress: () => {
            const target = popoverState.song;
            closePopoverMenu(() => songRowActionsRef.current?.onAddToPlaylist?.(target));
          },
        },
        {
          key: 'edit',
          label: t('edit_song_info', language),
          sfSymbol: 'pencil',
          ionicon: 'create-outline',
          onPress: () => {
            const target = popoverState.song;
            closePopoverMenu(() => songRowActionsRef.current?.onEditSong?.(target));
          },
        },
        {
          key: 'info',
          label: t('view_song_info', language),
          sfSymbol: 'info.circle',
          ionicon: 'information-circle-outline',
          onPress: () => {
            const target = popoverState.song;
            closePopoverMenu(() => songRowActionsRef.current?.onViewInfo?.(target));
          },
        },
        ...(showRemove
          ? [
              {
                key: 'remove_pl',
                label: t('remove_from_this_playlist', language),
                sfSymbol: 'minus.circle',
                ionicon: 'remove-circle-outline',
                role: 'destructive' as const,
                onPress: () => {
                  const target = popoverState.song;
                  closePopoverMenu(() => songRowActionsRef.current?.onRemoveFromPlaylist?.(target));
                },
              },
            ]
          : []),
        {
          key: 'del_lib',
          label: t('delete_from_library_permanently', language),
          sfSymbol: 'trash',
          ionicon: 'trash-outline',
          role: 'destructive',
          onPress: () => {
            const target = popoverState.song;
            closePopoverMenu(() => songRowActionsRef.current?.onDeletePermanently?.(target));
          },
        },
      ]
    : [];

  const getPopoverAnchorStyle = () => {
    const origin = popoverState?.origin;
    if (!origin) {
      return {
        top: Math.max(safeTop, (height - 220) / 2),
        right: Math.max(16, (width - popoverMenuWidth) / 2),
      };
    }

    const estimatedMenuHeight = showRemove ? 236 : 192;
    const rawRight = Math.max(16, width - (origin.x + origin.width));
    const rightPos = Math.min(rawRight, Math.max(16, width - 16 - popoverMenuWidth));
    const btnBottom = origin.y + origin.height;

    if (btnBottom + 6 + estimatedMenuHeight <= safeBottom) {
      return { top: Math.max(safeTop, btnBottom + 6), right: rightPos };
    }
    return {
      bottom: Math.max(16, height - origin.y + 6),
      right: rightPos,
    };
  };

  const landscapeArtSize = height * 0.4;
  const heroSectionElement = isSearching ? null : (
    <View style={isLandscape ? { padding: 10, alignItems: 'center', width: '100%' } : styles.plHero}>
      <Image 
        source={heroArtSource} 
        style={isLandscape ? { width: landscapeArtSize, height: landscapeArtSize, borderRadius: 12 } : styles.plHeroArt} 
      />
      <View style={{ width: '100%', paddingHorizontal: 20, alignItems: 'center', marginTop: isLandscape ? 10 : 15, minWidth: 0, overflow: 'hidden' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', maxWidth: '100%' }}>
          {showPlaylistTypeIcon && isPlaylist && (
            <Ionicons name={isSmartPlaylist ? "flash" : "musical-notes"} size={isLandscape ? 18 : 22} color={themeColor} style={{ marginRight: 8 }} />
          )}
          <View style={{ flexShrink: 1, minWidth: 0 }}>
            <MarqueeText text={heroTitle} align="center" style={[styles.plHeroTitle, { color: dynamicStyles.text, marginTop: 0, paddingHorizontal: 0 }, isLandscape && { fontSize: 18 }]} />
          </View>
        </View>
        <Text
          style={{
            color: dynamicStyles.subText,
            fontSize: isLandscape ? 12 : 13,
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
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      {hasBlurBackground ? (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: -100, bottom: -100, left: -100, right: -100 }}
        >
          <Image
            source={heroArtSource}
            style={StyleSheet.absoluteFill}
            blurRadius={Platform.OS === 'ios' ? 75 : 50}
            resizeMode="cover"
          />
          <View
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: isDark
                  ? 'rgba(12, 12, 14, 0.58)'
                  : 'rgba(255, 255, 255, 0.68)',
              },
            ]}
          />
        </View>
      ) : (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: -100, bottom: -100, left: -100, right: -100, backgroundColor: screenBg }}
        />
      )}

      {renderFloatingBackButton()}

      {/* 検索＋プレイリストメニュー統合カプセル */}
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
        screenWidth={width}
        hasRightMenu={showPlaylistHeaderMenu && !!playlistMenuActions}
        renderRightCapsuleMenu={renderRightCapsulePlaylistMenu}
        renderRightSplitMenu={renderRightSplitPlaylistMenu}
      />
      
      {isLandscape ? (
        <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
          {!isSearching && (
            <View style={{ flex: 1, justifyContent: 'center', paddingTop: 10, paddingLeft: Math.max(insets?.left || 0, 16) }}>
              {heroSectionElement}
            </View>
          )}
          <View style={{ flex: isSearching ? 1 : 1.5 }}>
            <FlatList
              ref={flatListRefLandscape} 
              data={songs}
              keyExtractor={keyExtractor}
              getItemLayout={getItemLayout}
              initialNumToRender={15}
              maxToRenderPerBatch={12}
              updateCellsBatchingPeriod={16}
              windowSize={21}
              removeClippedSubviews={false}
              style={{ flex: 1 }}
              keyboardShouldPersistTaps="handled"
              ListHeaderComponent={<View style={{ paddingTop: (insets?.top || 0) + (isPad ? 80 : 64) }} />}
              snapToOffsets={[0, 70]} 
              snapToEnd={false} 
              renderItem={renderSongItem}
              contentContainerStyle={{ paddingBottom: 40 + (insets?.bottom || 0), paddingRight: Math.max(insets?.right || 0, 16) }}
            />
          </View>
        </View>
      ) : (
        <FlatList
          ref={flatListRefPortrait} 
          data={songs}
          keyExtractor={keyExtractor}
          getItemLayout={getItemLayout}
          initialNumToRender={15}
          maxToRenderPerBatch={12}
          updateCellsBatchingPeriod={16}
          windowSize={21}
          removeClippedSubviews={false}
          style={StyleSheet.absoluteFill}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={<View style={{ paddingTop: (insets?.top || 0) + (isPad ? 80 : 64) }}>{heroSectionElement}</View>}
          snapToOffsets={[0, 70]} 
          snapToEnd={false} 
          renderItem={renderSongItem}
          contentContainerStyle={{ paddingBottom: 180 + (insets?.bottom || 0) }}
        />
      )}

      {/* Androidフォールバック用のポップアップメニュー */}
      {Platform.OS !== 'ios' && (
        <Modal
          visible={!!popoverState}
          transparent
          animationType="none"
          supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}
        >
          <TouchableWithoutFeedback onPress={() => closePopoverMenu()}>
            <View style={StyleSheet.absoluteFill}>
              {popoverState && (
                <TouchableWithoutFeedback>
                  <Animated.View
                    style={[
                      {
                        position: 'absolute',
                        width: popoverMenuWidth,
                        opacity: popoverAnim,
                        transform: [
                          {
                            scale: popoverAnim.interpolate({
                              inputRange: [0, 1],
                              outputRange: [0.9, 1],
                            }),
                          },
                        ],
                      },
                      getPopoverAnchorStyle(),
                    ]}
                  >
                    <LiquidGlassMenuCard
                      items={popoverItems}
                      cardWidth={popoverMenuWidth}
                      maxHeight={maxPopoverHeight}
                      isDark={isDark}
                      isLandscape={isLandscape}
                      columns={1}
                      themeColor={themeColor}
                      dynamicStyles={dynamicStyles}
                    />
                  </Animated.View>
                </TouchableWithoutFeedback>
              )}
            </View>
          </TouchableWithoutFeedback>
        </Modal>
      )}
    </View>
  );
};