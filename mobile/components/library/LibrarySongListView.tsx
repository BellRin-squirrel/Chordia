import React, { useEffect, useMemo, useRef, useState } from 'react';
import { 
  View, Text, FlatList, Image, TouchableOpacity, 
  Keyboard, Platform, StyleSheet, Animated, Easing, useWindowDimensions
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BlurView } from 'expo-blur';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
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
  font,
  foregroundStyle,
  frame,
  labelStyle,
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

const DEFAULT_ICON = require('../../assets/images/icon.png');
const DURATION_CACHE_KEY = 'chordia_song_durations_cache';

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

export const LibrarySongListView = ({
  dynamicStyles, themeColor, isDark, isLandscape, height, insets,
  songs, heroArtSource, heroTitle, hasBlurBackground,
  currentSelectionType, currentPlaylist, showPlaylistTypeIcon,
  searchQuery, setSearchQuery, isSearching, setIsSearching,
  startQueue, onPlayCollectionPress, openActionSheet,
  renderFloatingBackButton, flatListRefPortrait, flatListRefLandscape,
  AnimatedMenuButton, language = 'ja', collectionContext = null,
  playlistMenuActions, onOpenPlaylistRowActionSheet,
  songRowActions, activeMorphSongKey, onOpenSongRowActionSheet,
}: any) => {

  const isPlaylist = currentSelectionType === 'PLAYLIST';
  const isSmartPlaylist = isPlaylist && currentPlaylist?.type === 'smart';
  const showPlaylistHeaderMenu = isPlaylist && !!currentPlaylist;
  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const isPad = Platform.OS === 'ios' && Platform.isPad;
  const { width } = useWindowDimensions();
  const screenBg = dynamicStyles.screenBg || dynamicStyles.bg;
  const swiftUIColor = toSwiftUIColor(themeColor);
  const collectionBtnColor = isDark ? '#ffffff' : '#000000';

  const topButtonOffset = (insets?.top || 0) + (isPad ? 22 : 12);
  const rightBaseMargin = Math.max(insets?.right || 0, 16);
  const leftBackReservedWidth = (isLandscape ? Math.max(insets?.left || 0, 16) : 16) + 48 + 12;

  const [cachedDurations, setCachedDurations] = useState<Record<string, number>>({});

  // 曲行長押しモーフ用ステート
  const [pressingSongKey, setPressingSongKey] = useState<string | null>(null);
  const songPressChargeScale = useRef(new Animated.Value(1)).current;
  const songRowRefs = useRef<Record<string, MeasurableView | null>>({});
  const initialSongRowLayoutRef = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  const isSongLongPressedRef = useRef(false);

  const onFocusSearch = () => setIsSearching(true);
  const onCancelSearch = () => { setIsSearching(false); setSearchQuery(''); Keyboard.dismiss(); };

  useEffect(() => {
    let cancelled = false;

    const resolveMissingDurations = async () => {
      if (!Array.isArray(songs) || songs.length === 0) return;

      let storedCache: Record<string, number> = {};
      try {
        const raw = await AsyncStorage.getItem(DURATION_CACHE_KEY);
        if (raw) storedCache = JSON.parse(raw);
      } catch (e) {}

      if (!cancelled && Object.keys(storedCache).length > 0) {
        setCachedDurations((prev) => ({ ...storedCache, ...prev }));
      }

      const missingSongs = songs.filter((s: any) => {
        if (!s?.localMusicUri) return false;
        const directDur = Number(s.duration) || 0;
        if (directDur > 0) return false;
        const cacheKey = s.musicFilename?.split(/[\\/]/).pop() || s.localMusicUri;
        return !(storedCache[cacheKey] > 0);
      });

      if (missingSongs.length === 0) return;

      const updatedCache = { ...storedCache };
      let hasNewEntries = false;

      for (const s of missingSongs) {
        if (cancelled) break;
        const cacheKey = s.musicFilename?.split(/[\\/]/).pop() || s.localMusicUri;
        const dur = await getAudioDurationSeconds(s.localMusicUri);
        if (dur > 0) {
          updatedCache[cacheKey] = dur;
          hasNewEntries = true;
          if (!cancelled) {
            setCachedDurations((prev) => ({ ...prev, [cacheKey]: dur }));
          }
        }
      }

      if (hasNewEntries) {
        try {
          await AsyncStorage.setItem(DURATION_CACHE_KEY, JSON.stringify(updatedCache));
        } catch (e) {}
      }
    };

    void resolveMissingDurations();
    return () => { cancelled = true; };
  }, [songs]);

  const totalDurationSeconds = useMemo(() => {
    if (!Array.isArray(songs) || songs.length === 0) return 0;
    return songs.reduce((sum: number, s: any) => {
      const directDur = Number(s?.duration) || 0;
      if (directDur > 0) return sum + directDur;
      const cacheKey = s?.musicFilename?.split(/[\\/]/).pop() || s?.localMusicUri || '';
      const cached = Number(cachedDurations[cacheKey]) || 0;
      return sum + cached;
    }, 0);
  }, [songs, cachedDurations]);

  const collectionMetaText = useMemo(() => {
    const count = Array.isArray(songs) ? songs.length : 0;
    const countPart = (language === 'ja' || language === 'ko')
      ? `${count}${t('songs_count', language)}`
      : `${count} ${t('songs_count', language)}`;
    const durationPart = formatCollectionTotalDuration(totalDurationSeconds, language as LanguageCode);
    return `${countPart} • ${durationPart}`;
  }, [songs, totalDurationSeconds, language]);

  const startSongPressPreview = (rowKey: string) => {
    isSongLongPressedRef.current = false;
    setPressingSongKey(rowKey);
    songPressChargeScale.stopAnimation();
    songPressChargeScale.setValue(1);

    const row = songRowRefs.current[rowKey];
    if (row) {
      row.measureInWindow((x, y, measuredWidth, measuredHeight) => {
        if (measuredWidth > 0 && measuredHeight > 0) {
          initialSongRowLayoutRef.current = { x, y, width: measuredWidth, height: measuredHeight };
        }
      });
    }

    Animated.timing(songPressChargeScale, {
      toValue: 1.04,
      duration: 300,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  };

  const resetSongPressPreview = () => {
    if (!isSongLongPressedRef.current) {
      Animated.timing(songPressChargeScale, {
        toValue: 1,
        duration: 150,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setPressingSongKey(null);
      });
    }
  };

  const handleSongLongPress = (item: any, rowKey: string) => {
    isSongLongPressedRef.current = true;
    Keyboard.dismiss();
    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); } catch (_) {}

    const triggerOpen = (x: number, y: number, measuredWidth: number, measuredHeight: number) => {
      songPressChargeScale.setValue(1);
      setPressingSongKey(null);
      onOpenSongRowActionSheet?.(item, { x, y, width: measuredWidth, height: measuredHeight }, rowKey);
    };

    const cached = initialSongRowLayoutRef.current;
    if (cached) {
      triggerOpen(cached.x, cached.y, cached.width, cached.height);
    } else {
      const rowRef = songRowRefs.current[rowKey];
      if (!rowRef) {
        onOpenSongRowActionSheet?.(item, undefined, rowKey);
        return;
      }
      rowRef.measureInWindow((x, y, measuredWidth, measuredHeight) => {
        triggerOpen(x, y, measuredWidth, measuredHeight);
      });
    }
  };

  const renderSongRowMenuButton = (item: any) => {
    if (Platform.OS === 'ios') {
      const showRemove = isPlaylist && !currentPlaylist?.isAll;
      return (
        <SwiftUIHost matchContents colorScheme={isDark ? 'dark' : 'light'}>
          <SwiftUIMenu
            label={item.title || 'Song Menu'}
            systemImage="ellipsis"
            modifiers={[
              buttonStyle(useLiquidGlass ? 'glass' : 'bordered'),
              controlSize('large'),
              labelStyle('iconOnly'),
              buttonBorderShape('circle'),
              foregroundStyle(swiftUIColor),
            ]}
          >
            <SwiftUIButton
              label={t('add_to_playlist', language)}
              systemImage="plus.circle"
              onPress={() => setTimeout(() => songRowActions?.onAddToPlaylist?.(item), 100)}
            />
            <SwiftUIButton
              label={t('edit_song_info', language)}
              systemImage="pencil"
              onPress={() => setTimeout(() => songRowActions?.onEditSong?.(item), 100)}
            />
            <SwiftUIButton
              label={t('view_song_info', language)}
              systemImage="info.circle"
              onPress={() => setTimeout(() => songRowActions?.onViewInfo?.(item), 100)}
            />
            <SwiftUIDivider />
            {showRemove && (
              <SwiftUIButton
                label={t('remove_from_this_playlist', language)}
                systemImage="minus.circle"
                role="destructive"
                onPress={() => setTimeout(() => songRowActions?.onRemoveFromPlaylist?.(item), 100)}
              />
            )}
            <SwiftUIButton
              label={t('delete_from_library_permanently', language)}
              systemImage="trash"
              role="destructive"
              onPress={() => setTimeout(() => songRowActions?.onDeletePermanently?.(item), 100)}
            />
          </SwiftUIMenu>
        </SwiftUIHost>
      );
    }

    return <AnimatedMenuButton onPress={() => openActionSheet(item)} isDark={isDark} textStyle={dynamicStyles.text} />;
  };

  const renderSongItem = ({ item, index }: { item: any; index: number }) => {
    const rowKey = String(item.localMusicUri || item.musicFilename || index);
    const isRowPressing = pressingSongKey === rowKey;
    const isRowHidden = activeMorphSongKey === rowKey;

    return (
      <Animated.View
        style={{
          backgroundColor: 'transparent',
          opacity: isRowHidden ? 0 : 1,
          transform: [{ scale: isRowPressing ? songPressChargeScale : 1 }],
        }}
      >
        <View
          ref={(ref) => { songRowRefs.current[rowKey] = ref; }}
          collapsable={false}
          style={[styles.songRow, { borderBottomWidth: 0, backgroundColor: 'transparent' }]}
        >
          <TouchableOpacity
            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', minWidth: 0 }}
            onPressIn={() => startSongPressPreview(rowKey)}
            onPressOut={resetSongPressPreview}
            onPress={() => {
              resetSongPressPreview();
              Keyboard.dismiss();
              startQueue(songs, item, undefined, collectionContext);
            }}
            onLongPress={() => handleSongLongPress(item, rowKey)}
            delayLongPress={300}
            activeOpacity={0.6}
          >
            <Image source={item.localImageUri ? { uri: item.localImageUri } : DEFAULT_ICON} style={styles.smallArt} />
            <View style={{ flex: 1, minWidth: 0, overflow: 'hidden', marginRight: 8 }}>
              <MarqueeText text={item.title} style={[styles.songTitle, { color: dynamicStyles.text }]} />
              <MarqueeText text={item.artist} style={[styles.songSub, { color: dynamicStyles.subText, marginTop: 2 }]} />
            </View>
          </TouchableOpacity>

          {renderSongRowMenuButton(item)}
        </View>
      </Animated.View>
    );
  };

  const renderRightCapsulePlaylistMenu = () => {
    if (!showPlaylistHeaderMenu || !playlistMenuActions) return null;
    return (
      <PlaylistSwiftUIMenu
        playlist={currentPlaylist}
        isDark={isDark}
        themeColor={themeColor}
        language={language}
        compactPlain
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
        <View style={{ position: 'absolute', top: -100, bottom: -100, left: -100, right: -100 }}>
          <Image source={heroArtSource} style={StyleSheet.absoluteFill} blurRadius={80} />
          <BlurView intensity={isDark ? 80 : 95} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
        </View>
      ) : (
        <View style={{ position: 'absolute', top: -100, bottom: -100, left: -100, right: -100, backgroundColor: screenBg }} />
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
              keyExtractor={(item) => item.localMusicUri}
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
          keyExtractor={(item) => item.localMusicUri}
          style={StyleSheet.absoluteFill}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={<View style={{ paddingTop: (insets?.top || 0) + (isPad ? 80 : 64) }}>{heroSectionElement}</View>}
          snapToOffsets={[0, 70]} 
          snapToEnd={false} 
          renderItem={renderSongItem}
          contentContainerStyle={{ paddingBottom: 180 + (insets?.bottom || 0) }}
        />
      )}
    </View>
  );
};