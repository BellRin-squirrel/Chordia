import React, { useState, useEffect, useRef } from 'react';
import { 
  View, Text, FlatList, TouchableOpacity, Animated, StyleSheet, 
  TouchableWithoutFeedback, useWindowDimensions, Easing, Platform
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import {
  Button as SwiftUIButton,
  Host as SwiftUIHost,
} from '@expo/ui/swift-ui';
import {
  buttonBorderShape,
  buttonStyle,
  controlSize,
  foregroundStyle,
  labelStyle,
} from '@expo/ui/swift-ui/modifiers';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PanGestureHandler, State, GestureHandlerRootView } from 'react-native-gesture-handler';
import { styles } from '../styles/styles';
import { t } from '../utils/i18n';
import { verifyChordiaSyncSession } from '../utils/chordiaSync';
import {
  SongCustomEqualizer,
  areCustomEqualizersEqual,
  normalizeCustomEqualizer,
  normalizeISRC,
  notifySongLibraryUpdated,
} from '../utils/equalizer';

import { InfoSettingsView } from './info/InfoSettingsView';
import { InfoAccountView } from './info/InfoAccountView';
import { InfoStatisticsView, InfoAllHistoryView, InfoPlaybackHistoryView, InfoRanking7DaysView } from './info/InfoStatisticsView';
import { InfoManageDataView } from './info/InfoManageDataView';
import { InfoResetView } from './info/InfoResetView';
import { InfoEditSongView } from './info/InfoEditSongView';
import { InfoLicenseView } from './info/InfoLicenseView';
import { InfoEqualizerView } from './info/InfoEqualizerView';
import { CUSTOM_EQ_KEEP_SENTINEL } from './info/SongCustomEqSection';

const HISTORY_KEY = 'chordia_focus_history';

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

const AnimatedMenuButton = ({ onPress, isDark, textStyle, disabled = false }: any) => {
  const scale = useRef(new Animated.Value(1)).current;
  const handlePressIn = () => { if (!disabled) Animated.spring(scale, { toValue: 0.82, useNativeDriver: true, speed: 30, bounciness: 4 }).start(); };
  const handlePressOut = () => { if (!disabled) Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 30, bounciness: 8 }).start(); };

  return (
    <TouchableWithoutFeedback onPressIn={handlePressIn} onPressOut={handlePressOut} onPress={onPress} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} disabled={disabled}>
      <Animated.View style={{ width: 38, height: 38, borderRadius: 19, justifyContent: 'center', alignItems: 'center', backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)', opacity: disabled ? 0.4 : 1, transform: [{ scale }] }}>
        <Ionicons name="ellipsis-horizontal" size={18} color={textStyle} />
      </Animated.View>
    </TouchableWithoutFeedback>
  );
};

const AnimatedCancelButton = ({ onPress, dynamicStyles, label }: any) => {
  const scale = useRef(new Animated.Value(1)).current;
  const handlePressIn = () => Animated.spring(scale, { toValue: 0.94, useNativeDriver: true, speed: 30, bounciness: 4 }).start();
  const handlePressOut = () => Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 30, bounciness: 8 }).start();

  return (
    <TouchableWithoutFeedback onPressIn={handlePressIn} onPressOut={handlePressOut} onPress={onPress}>
      <Animated.View style={{ backgroundColor: dynamicStyles.card, borderRadius: 16, height: 52, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: dynamicStyles.border, transform: [{ scale }] }}>
        <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: 'bold' }}>{label || 'キャンセル'}</Text>
      </Animated.View>
    </TouchableWithoutFeedback>
  );
};

export const InfoScreen = ({ 
  dynamicStyles, themeColor, themeTextColor, isCustomTheme, 
  appearanceMode, changeAppearanceMode, soundCheckEnabled, changeSoundCheckEnabled,
  themeR, themeG, themeB, bgMixRatio, changeBgMixRatio,
  recentColors, setThemeR, setThemeG, setThemeB, 
  showRGBModal, setShowRGBModal, saveColor, applyCustomColor, 
  insets, audioEngine, changeAudioEngine, showFocusTab, toggleFocusTab, 
  showSyncTab, toggleSyncTab, showPlaylistTypeIcon = true, toggleShowPlaylistTypeIcon,
  showResetMenu = false, toggleShowResetMenu, resetAllSettingsToDefault, stopPlayback,
  onRestartApp,
  language = 'ja', changeLanguage,
  localLibrary = [], setLocalLibrary, localPlaylists = [], setLocalPlaylists,
  isDark, isLandscape, resetTrigger
}: any) => {
  const { width, height } = useWindowDimensions();
  const textColor = themeTextColor || '#ffffff';
  const isPad = Platform.OS === 'ios' && Platform.isPad;
  const isTabletSplit = (Platform.OS === 'ios' ? Platform.isPad : Math.min(width, height) >= 600) && width >= 680;
  const leftPaneBaseWidth = isTabletSplit ? Math.min(360, Math.max(280, Math.round(width * 0.34))) : width;
  const leftPaneTotalWidth = isTabletSplit ? leftPaneBaseWidth + (insets?.left || 0) : width;
  const detailPaneWidth = isTabletSplit ? Math.max(300, width - leftPaneTotalWidth) : width;

  const padTopOffset = isPad ? 36 : 8;
  const screenBg = dynamicStyles.screenBg || dynamicStyles.bg;

  const [navStack, setNavStack] = useState<string[]>(() => (isTabletSplit ? ['MENU', 'SETTINGS'] : ['MENU']));
  const navAnim = useRef(new Animated.Value(isTabletSplit ? 1 : 0)).current;
  const isNavAnimating = useRef(false);
  const backButtonScale = useRef(new Animated.Value(1)).current;
  const panX = useRef(new Animated.Value(0)).current;

  const [focusHistory, setFocusHistory] = useState<any[]>([]);

  const [actionSheetTargetSongs, setActionSheetTargetSongs] = useState<any[] | null>(null);
  const [songInfoModalTargetSongs, setSongInfoModalTargetSongs] = useState<any[] | null>(null);
  const [addToPlaylistTargetSongs, setAddToPlaylistTargetSongs] = useState<any[] | null>(null);
  const sheetAnim = useRef(new Animated.Value(0)).current;

  const [editingTargetSongs, setEditingTargetSongs] = useState<any[]>([]);
  const [editTitle, setEditTitle] = useState('');
  const [editArtist, setEditArtist] = useState('');
  const [editAlbum, setEditAlbum] = useState('');
  const [editTrack, setEditTrack] = useState('');
  const [editDisc, setEditDisc] = useState('');
  const [editYear, setEditYear] = useState('');
  const [editIsrc, setEditIsrc] = useState('');
  const [editCustomEq, setEditCustomEq] = useState<SongCustomEqualizer | null | undefined>(null);
  const [editLyric, setEditLyric] = useState('');

  const menuItems = [
    { title: t('menu_settings', language), icon: 'options-outline' as const, view: 'SETTINGS', sub: t('menu_settings_sub', language) },
    { title: t('menu_account', language), icon: 'person-circle-outline' as const, view: 'ACCOUNT', sub: t('menu_account_sub', language) },
    { title: t('menu_statistics', language), icon: 'stats-chart-outline' as const, view: 'STATISTICS', sub: t('menu_statistics_sub', language) },
    { title: t('menu_manage_data', language), icon: 'server-outline' as const, view: 'MANAGE_DATA', sub: t('menu_manage_data_sub', language) },
    ...(showResetMenu ? [{ title: t('menu_reset', language), icon: 'refresh-circle-outline' as const, view: 'RESET', sub: t('menu_reset_sub', language) }] : []),
    { title: t('menu_license', language), icon: 'document-text-outline' as const, view: 'LICENSE', sub: t('menu_license_sub', language) },
  ];

  useEffect(() => {
    if (isTabletSplit && navStack.length === 1) {
      setNavStack(['MENU', 'SETTINGS']);
      navAnim.setValue(1);
      panX.setValue(0);
    }
  }, [isTabletSplit, navStack.length]);

  useEffect(() => {
    if (!showResetMenu && navStack.includes('RESET')) {
      if (isTabletSplit) {
        setNavStack(['MENU', 'SETTINGS']);
        navAnim.setValue(1);
      } else {
        setNavStack(['MENU']);
        navAnim.setValue(0);
      }
    }
  }, [showResetMenu, isTabletSplit, navStack]);

  useEffect(() => {
    if (resetTrigger && resetTrigger > 0) {
      const targetStack = isTabletSplit ? ['MENU', 'SETTINGS'] : ['MENU'];
      const targetVal = isTabletSplit ? 1 : 0;
      if (navStack.length > targetStack.length || (isTabletSplit && navStack[1] !== 'SETTINGS')) {
        panX.setValue(0);
        isNavAnimating.current = true;
        Animated.spring(navAnim, { 
          toValue: targetVal, 
          useNativeDriver: true, 
          stiffness: 300, 
          damping: 30, 
          mass: 0.8, 
          overshootClamping: true 
        }).start(() => {
          setNavStack(targetStack);
          isNavAnimating.current = false;
        });
      }
    }
  }, [resetTrigger, isTabletSplit]);

  useEffect(() => {
    const currentView = navStack[navStack.length - 1];
    if (['ACCOUNT', 'STATISTICS', 'STATS_ALL', 'PLAY_HISTORY', 'RANKING_ALL'].includes(currentView)) {
      verifyChordiaSyncSession(true, language);
    }
  }, [navStack, language]);

  const openActionSheet = (songs: any[]) => {
    if (!songs || songs.length === 0) return;
    setActionSheetTargetSongs(songs);
    sheetAnim.setValue(0);
    Animated.spring(sheetAnim, { toValue: 1, useNativeDriver: true, damping: 24, mass: 0.8, stiffness: 300 }).start();
  };

  const closeActionSheet = (callback?: () => void) => {
    Animated.timing(sheetAnim, { toValue: 0, duration: 180, easing: Easing.in(Easing.ease), useNativeDriver: true }).start(() => {
      setActionSheetTargetSongs(null);
      if (callback) callback();
    });
  };

  const loadHistory = async () => {
    try {
      const res = await AsyncStorage.getItem(HISTORY_KEY);
      if (res) setFocusHistory(JSON.parse(res));
    } catch (e) {}
  };

  useEffect(() => { loadHistory(); }, []);

  const getCommonValue = (songs: any[], key: string, fallback: string = '<維持>') => {
    if (!songs || songs.length === 0) return '';
    if (songs.length === 1) {
      const val = songs[0][key];
      return val !== undefined && val !== null ? String(val) : '';
    }
    const firstVal = songs[0][key] ?? '';
    const allSame = songs.every(s => (s[key] ?? '') === firstVal);
    return allSame ? (firstVal !== '' ? String(firstVal) : '') : fallback;
  };

  const openEditSongs = (songs: any[]) => {
    setEditingTargetSongs(songs);
    const isMulti = songs.length > 1;
    const keepStr = t('keep_label', language);
    setEditTitle(getCommonValue(songs, 'title', isMulti ? keepStr : ''));
    setEditArtist(getCommonValue(songs, 'artist', isMulti ? keepStr : ''));
    setEditAlbum(getCommonValue(songs, 'album', isMulti ? keepStr : ''));
    setEditTrack(getCommonValue(songs, 'track', isMulti ? keepStr : ''));
    setEditDisc(getCommonValue(songs, 'disc', isMulti ? keepStr : ''));
    setEditYear(getCommonValue(songs, 'year', isMulti ? keepStr : ''));
    setEditIsrc(getCommonValue(songs, 'isrc', isMulti ? keepStr : ''));
    setEditLyric(getCommonValue(songs, 'lyric', isMulti ? keepStr : ''));

    const normalizedEqList = songs.map((s) => normalizeCustomEqualizer(s?.customEqualizer));
    const firstEq = normalizedEqList[0];
    const allSameEq = normalizedEqList.every((eq) => areCustomEqualizersEqual(eq, firstEq));
    setEditCustomEq(allSameEq ? (firstEq || null) : CUSTOM_EQ_KEEP_SENTINEL);

    pushView('EDIT_SONG');
  };

  const saveEditedSongs = async () => {
    if (!editingTargetSongs || editingTargetSongs.length === 0) return;
    const targetUriSet = new Set(editingTargetSongs.map(s => s.localMusicUri));
    const keepStr = t('keep_label', language);

    const updatedLibrary = localLibrary.map((s: any) => {
      if (targetUriSet.has(s.localMusicUri)) {
        const updated = { ...s };
        if (editTitle !== keepStr) updated.title = editTitle.trim() || 'Untitled';
        if (editArtist !== keepStr) updated.artist = editArtist.trim() || 'Unknown Artist';
        if (editAlbum !== keepStr) updated.album = editAlbum.trim() || 'Unknown Album';
        if (editTrack !== keepStr) updated.track = editTrack.trim() ? parseInt(editTrack.trim(), 10) : undefined;
        if (editDisc !== keepStr) updated.disc = editDisc.trim() ? parseInt(editDisc.trim(), 10) : undefined;
        if (editYear !== keepStr) updated.year = editYear.trim() ? parseInt(editYear.trim(), 10) : undefined;
        if (editIsrc !== keepStr) updated.isrc = normalizeISRC(editIsrc);
        if (editCustomEq !== CUSTOM_EQ_KEEP_SENTINEL) {
          updated.customEqualizer = normalizeCustomEqualizer(editCustomEq);
        }
        if (editLyric !== keepStr) updated.lyric = editLyric;
        return updated;
      }
      return s;
    });

    try {
      await AsyncStorage.setItem('local_library', JSON.stringify(updatedLibrary));
      if (setLocalLibrary) setLocalLibrary(updatedLibrary);

      notifySongLibraryUpdated(updatedLibrary);
      popView();
    } catch (e: any) {}
  };

  const currentProgress = Animated.subtract(navAnim, Animated.divide(panX, detailPaneWidth));
  const layerBorderStyle = { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.15)' };
  const layer1Translate = currentProgress.interpolate({ inputRange: [0, 1, 2], outputRange: [0, -detailPaneWidth * 0.25, -detailPaneWidth * 0.25], extrapolate: 'clamp' });
  const layer1Darken = currentProgress.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 0.4, 0.4], extrapolate: 'clamp' });
  const layer2Translate = currentProgress.interpolate({ inputRange: [0, 1, 2], outputRange: [detailPaneWidth, 0, -detailPaneWidth * 0.25], extrapolate: 'clamp' });
  const layer2Darken = currentProgress.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 0, 0.4], extrapolate: 'clamp' });
  const layer3Translate = currentProgress.interpolate({ inputRange: [1, 2], outputRange: [detailPaneWidth, 0], extrapolate: 'clamp' });

  const pushView = (view: string) => {
    if (isNavAnimating.current) return;
    isNavAnimating.current = true;
    const baseStack = isTabletSplit && navStack.length < 2 ? ['MENU', 'SETTINGS'] : navStack;
    const nextStack = [...baseStack, view];
    const next = nextStack.length - 1;
    setNavStack(nextStack);
    Animated.spring(navAnim, { toValue: next, useNativeDriver: true, stiffness: 300, damping: 30, mass: 0.8, overshootClamping: true }).start(() => { isNavAnimating.current = false; });
  };

  const selectRootMenuInTablet = (view: string) => {
    if (isNavAnimating.current) return;
    panX.setValue(0);
    setNavStack(['MENU', view]);
    navAnim.setValue(1);
  };

  const popView = () => {
    const minStackLen = isTabletSplit ? 2 : 1;
    if (isNavAnimating.current || navStack.length <= minStackLen) return;
    isNavAnimating.current = true;
    panX.setValue(0);
    const prev = navStack.length - 2;
    Animated.spring(navAnim, { toValue: prev, useNativeDriver: true, stiffness: 300, damping: 30, mass: 0.8, overshootClamping: true }).start(() => {
      setNavStack(navStack.slice(0, -1));
      isNavAnimating.current = false;
    });
  };

  const onGestureEvent = (event: any) => {
    if (event?.nativeEvent?.translationX !== undefined) {
      panX.setValue(event.nativeEvent.translationX);
    }
  };

  const onHandlerStateChange = (event: any) => {
    const { state, translationX, velocityX } = event.nativeEvent;
    if (state === State.END || state === State.CANCELLED) {
      if (translationX > detailPaneWidth / 4 || velocityX > 300) {
        if (isNavAnimating.current) return;
        isNavAnimating.current = true;
        Animated.timing(panX, { toValue: detailPaneWidth, duration: 250, easing: Easing.out(Easing.poly(4)), useNativeDriver: true }).start(() => {
          const nextStack = navStack.slice(0, -1);
          setNavStack(nextStack);
          panX.setValue(0);
          navAnim.setValue(nextStack.length - 1);
          isNavAnimating.current = false;
        });
      } else {
        Animated.spring(panX, { toValue: 0, useNativeDriver: true, stiffness: 300, damping: 30, mass: 0.8, overshootClamping: true }).start();
      }
    }
  };

  const handlePressIn = () => { Animated.spring(backButtonScale, { toValue: 1.85, useNativeDriver: true, bounciness: 15, speed: 20 }).start(); };
  const handlePressOut = () => { Animated.spring(backButtonScale, { toValue: 1, useNativeDriver: true, bounciness: 15, speed: 20 }).start(); };

  const renderBackButton = () => {
    if (Platform.OS === 'ios' && isLiquidGlassAvailable()) {
      const swiftUIColor = toSwiftUIColor(themeColor);
      return (
        <SwiftUIHost matchContents colorScheme={isDark ? 'dark' : 'light'}>
          <SwiftUIButton
            label={t('back', language)}
            systemImage="chevron.backward"
            onPress={popView}
            modifiers={[
              buttonStyle('glass'),
              controlSize('extraLarge'),
              labelStyle('iconOnly'),
              buttonBorderShape('circle'),
              foregroundStyle(swiftUIColor),
            ]}
          />
        </SwiftUIHost>
      );
    }

    return (
      <TouchableWithoutFeedback onPressIn={handlePressIn} onPressOut={handlePressOut} onPress={popView}>
        <Animated.View style={{ transform: [{ scale: backButtonScale }] }}>
          <View style={[styles.liquidGlassBackButton, { backgroundColor: isDark ? 'rgba(30,30,30,0.4)' : 'rgba(255,255,255,0.4)', borderColor: isDark ? 'rgba(255,255,255,0.15)' : 'rgba(255,255,255,0.6)' }]}>
            <BlurView intensity={isDark ? 50 : 80} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
            <Ionicons name="chevron-back" size={24} color={themeColor} style={{ marginLeft: -2 }} />
          </View>
        </Animated.View>
      </TouchableWithoutFeedback>
    );
  };

  const renderHeader = (title: string, rightElement?: React.ReactNode, leftElement?: React.ReactNode) => {
    const showDefaultBack = isTabletSplit ? navStack.length > 2 : navStack.length > 1;
    return (
      <View style={[styles.navHeader, { 
        backgroundColor: 'transparent',
        paddingTop: (insets?.top || 0) + padTopOffset, 
        height: 44 + (insets?.top || 0) + padTopOffset, 
        paddingLeft: isTabletSplit ? 15 : (isLandscape ? Math.max(insets?.left || 0, 15) : 15), 
        paddingRight: isLandscape ? Math.max(insets?.right || 0, 15) : 15 
      }]}>
        <View style={[styles.navHeaderLeft, { width: undefined, minWidth: 60, alignItems: 'flex-start', justifyContent: 'center' }]}>
          {leftElement !== undefined ? leftElement : (showDefaultBack && renderBackButton())}
        </View>
        <Text style={[styles.navHeaderTitle, { color: dynamicStyles.text }]} numberOfLines={1}>{title}</Text>
        <View style={[styles.navHeaderRight, { width: undefined, minWidth: 60, alignItems: 'flex-end', justifyContent: 'center' }]}>
          {rightElement}
        </View>
      </View>
    );
  };

  const safePadding = {
    paddingBottom: (isLandscape ? 50 : 180) + (insets?.bottom || 0),
    paddingLeft: isTabletSplit ? 20 : (isLandscape ? Math.max(insets?.left || 0, 20) : 20),
    paddingRight: isLandscape ? Math.max(insets?.right || 0, 20) : 20,
  };

  const leftSafePadding = {
    paddingBottom: (isLandscape ? 50 : 180) + (insets?.bottom || 0),
    paddingLeft: isLandscape ? Math.max(insets?.left || 0, 16) : 16,
    paddingRight: 16,
  };

  const activeLayer2View = navStack[1] || (isTabletSplit ? 'SETTINGS' : undefined);
  const canSwipeBack = isTabletSplit ? navStack.length > 2 : navStack.length > 1;
  const detailIsLandscape = isTabletSplit ? detailPaneWidth > 540 : isLandscape;

  const renderDetailLayers = () => (
    <>
      {activeLayer2View && (
        <Animated.View style={[
          StyleSheet.absoluteFill,
          !isTabletSplit && layerBorderStyle,
          { zIndex: 2, backgroundColor: screenBg, transform: [{ translateX: isTabletSplit && navStack.length <= 2 ? 0 : layer2Translate }] }
        ]}>
          {activeLayer2View === 'SETTINGS' && (
            <InfoSettingsView 
              dynamicStyles={dynamicStyles} themeColor={themeColor} textColor={textColor} isCustomTheme={isCustomTheme} isDark={isDark}
              appearanceMode={appearanceMode} changeAppearanceMode={changeAppearanceMode}
              bgMixRatio={bgMixRatio} changeBgMixRatio={changeBgMixRatio}
              soundCheckEnabled={soundCheckEnabled} changeSoundCheckEnabled={changeSoundCheckEnabled}
              themeR={themeR} themeG={themeG} themeB={themeB} recentColors={recentColors}
              showRGBModal={showRGBModal} setShowRGBModal={setShowRGBModal} saveColor={saveColor} applyCustomColor={applyCustomColor}
              audioEngine={audioEngine} changeAudioEngine={changeAudioEngine} showFocusTab={showFocusTab} toggleFocusTab={toggleFocusTab}
              showSyncTab={showSyncTab} toggleSyncTab={toggleSyncTab} showPlaylistTypeIcon={showPlaylistTypeIcon} toggleShowPlaylistTypeIcon={toggleShowPlaylistTypeIcon}
              showResetMenu={showResetMenu} toggleShowResetMenu={toggleShowResetMenu}
              language={language} changeLanguage={changeLanguage}
              renderHeader={renderHeader} safePadding={safePadding} isLandscape={detailIsLandscape} pushView={pushView}
            />
          )}
          {activeLayer2View === 'ACCOUNT' && (
            <InfoAccountView 
              dynamicStyles={dynamicStyles} themeColor={themeColor} textColor={textColor} isDark={isDark}
              safePadding={safePadding} renderHeader={renderHeader} language={language}
            />
          )}
          {activeLayer2View === 'STATISTICS' && (
            <InfoStatisticsView 
              dynamicStyles={dynamicStyles} themeColor={themeColor} isDark={isDark} isLandscape={detailIsLandscape} safePadding={safePadding}
              focusHistory={focusHistory} pushView={pushView} renderHeader={renderHeader}
              language={language} localLibrary={localLibrary}
            />
          )}
          {activeLayer2View === 'MANAGE_DATA' && (
            <InfoManageDataView 
              dynamicStyles={dynamicStyles} themeColor={themeColor} textColor={textColor} isDark={isDark} isLandscape={detailIsLandscape} safePadding={safePadding} insets={insets}
              localLibrary={localLibrary} setLocalLibrary={setLocalLibrary} localPlaylists={localPlaylists} setLocalPlaylists={setLocalPlaylists}
              showPlaylistTypeIcon={showPlaylistTypeIcon} openEditSongs={openEditSongs} renderHeader={renderHeader}
              AnimatedMenuButton={AnimatedMenuButton} AnimatedCancelButton={AnimatedCancelButton}
              sheetAnim={sheetAnim} openActionSheet={openActionSheet} closeActionSheet={closeActionSheet}
              actionSheetTargetSongs={actionSheetTargetSongs} songInfoModalTargetSongs={songInfoModalTargetSongs} setSongInfoModalTargetSongs={setSongInfoModalTargetSongs}
              addToPlaylistTargetSongs={addToPlaylistTargetSongs} setAddToPlaylistTargetSongs={setAddToPlaylistTargetSongs} getCommonValue={getCommonValue}
              language={language}
            />
          )}
          {activeLayer2View === 'RESET' && (
            <InfoResetView 
              dynamicStyles={dynamicStyles} themeColor={themeColor} isDark={isDark}
              safePadding={safePadding} renderHeader={renderHeader} language={language}
              localLibrary={localLibrary} setLocalLibrary={setLocalLibrary}
              localPlaylists={localPlaylists} setLocalPlaylists={setLocalPlaylists}
              stopPlayback={stopPlayback} resetAllSettingsToDefault={resetAllSettingsToDefault}
              onRestartApp={onRestartApp}
              popView={popView}
            />
          )}
          {activeLayer2View === 'LICENSE' && (
            <InfoLicenseView dynamicStyles={dynamicStyles} themeColor={themeColor} isDark={isDark} isLandscape={detailIsLandscape} safePadding={safePadding} renderHeader={renderHeader} language={language} />
          )}
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: layer2Darken }]} />
        </Animated.View>
      )}

      {navStack.length > 2 && (
        <Animated.View style={[StyleSheet.absoluteFill, layerBorderStyle, { zIndex: 3, backgroundColor: screenBg, transform: [{ translateX: layer3Translate }] }]}>
          {navStack[2] === 'EQUALIZER' && (
            <InfoEqualizerView 
              dynamicStyles={dynamicStyles} themeColor={themeColor} textColor={textColor} isDark={isDark}
              safePadding={safePadding} renderHeader={renderHeader} language={language}
            />
          )}
          {navStack[2] === 'STATS_ALL' && (
            <InfoAllHistoryView dynamicStyles={dynamicStyles} themeColor={themeColor} isDark={isDark} safePadding={safePadding} renderHeader={renderHeader} language={language} />
          )}
          {navStack[2] === 'PLAY_HISTORY' && (
            <InfoPlaybackHistoryView dynamicStyles={dynamicStyles} themeColor={themeColor} isDark={isDark} safePadding={safePadding} renderHeader={renderHeader} language={language} localLibrary={localLibrary} />
          )}
          {navStack[2] === 'RANKING_ALL' && (
            <InfoRanking7DaysView dynamicStyles={dynamicStyles} themeColor={themeColor} safePadding={safePadding} renderHeader={renderHeader} language={language} localLibrary={localLibrary} />
          )}
          {navStack[2] === 'EDIT_SONG' && (
            <InfoEditSongView 
              dynamicStyles={dynamicStyles} themeColor={themeColor} textColor={textColor} isDark={isDark} safePadding={safePadding}
              editingTargetSongs={editingTargetSongs} editTitle={editTitle} setEditTitle={setEditTitle} editArtist={editArtist} setEditArtist={setEditArtist}
              editAlbum={editAlbum} setEditAlbum={setEditAlbum} editTrack={editTrack} setEditTrack={setEditTrack} editDisc={editDisc} setEditDisc={setEditDisc}
              editYear={editYear} setEditYear={setEditYear} editIsrc={editIsrc} setEditIsrc={setEditIsrc}
              editCustomEq={editCustomEq} setEditCustomEq={setEditCustomEq}
              editLyric={editLyric} setEditLyric={setEditLyric} saveEditedSongs={saveEditedSongs} renderHeader={renderHeader}
              language={language}
            />
          )}
        </Animated.View>
      )}
    </>
  );

  if (isTabletSplit) {
    return (
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: screenBg }}>
        <View style={{ position: 'absolute', top: -100, bottom: -100, left: -100, right: -100, backgroundColor: screenBg, zIndex: -1 }} />
        <View style={{ flex: 1, flexDirection: 'row' }}>
          {/* 左ペイン：情報トップ画面 */}
          <View
            style={{
              width: leftPaneTotalWidth,
              borderRightWidth: StyleSheet.hairlineWidth,
              borderRightColor: dynamicStyles.border,
              backgroundColor: screenBg,
            }}
          >
            <View style={[styles.headerBar, { 
              backgroundColor: 'transparent',
              borderBottomColor: 'transparent', 
              paddingTop: (insets?.top || 0) + padTopOffset, 
              height: 44 + (insets?.top || 0) + padTopOffset, 
              paddingLeft: Math.max(insets?.left || 0, 20), 
              paddingRight: 16,
            }]}>
              <Text style={[styles.headerTitle, { color: dynamicStyles.text }]}>{t('tab_info', language)}</Text>
            </View>
            <FlatList
              data={menuItems}
              keyExtractor={item => item.view}
              renderItem={({ item, index }) => {
                const isSelected = activeLayer2View === item.view;
                return (
                  <TouchableOpacity
                    style={[
                      styles.menuRow,
                      {
                        borderRadius: 16,
                        paddingHorizontal: 14,
                        marginVertical: 2,
                        backgroundColor: isSelected
                          ? (isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.06)')
                          : 'transparent',
                      },
                      !isSelected && index !== menuItems.length - 1 && { borderBottomWidth: 0.5, borderBottomColor: dynamicStyles.border },
                    ]}
                    onPress={() => selectRootMenuInTablet(item.view)}
                    activeOpacity={0.7}
                  >
                    <Ionicons name={item.icon} size={24} color={item.view === 'RESET' ? '#ef4444' : themeColor} style={styles.menuIcon} />
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={[styles.menuRowTitle, { color: isSelected ? (item.view === 'RESET' ? '#ef4444' : themeColor) : dynamicStyles.text, fontWeight: isSelected ? '700' : '600' }]}>
                        {item.title}
                      </Text>
                      <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 2 }}>{item.sub}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={isSelected ? (item.view === 'RESET' ? '#ef4444' : themeColor) : dynamicStyles.subText} />
                  </TouchableOpacity>
                );
              }}
              contentContainerStyle={leftSafePadding}
            />
          </View>

          {/* 右ペイン：選択メニューの詳細画面 */}
          <PanGestureHandler
            activeOffsetX={[-500, 10]}
            failOffsetY={[-15, 15]}
            enabled={canSwipeBack}
            onGestureEvent={onGestureEvent}
            onHandlerStateChange={onHandlerStateChange}
          >
            <View style={{ flex: 1, overflow: 'hidden', backgroundColor: screenBg }}>
              {renderDetailLayers()}
            </View>
          </PanGestureHandler>
        </View>
      </GestureHandlerRootView>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: screenBg }}>
      <View style={{ position: 'absolute', top: -100, bottom: -100, left: -100, right: -100, backgroundColor: screenBg, zIndex: -1 }} />

      <PanGestureHandler activeOffsetX={[-500, 10]} failOffsetY={[-15, 15]} enabled={canSwipeBack} onGestureEvent={onGestureEvent} onHandlerStateChange={onHandlerStateChange}>
        <View style={{ flex: 1 }}>
          <Animated.View style={[StyleSheet.absoluteFill, { zIndex: 1, backgroundColor: screenBg, transform: [{ translateX: layer1Translate }] }]}>
            <View style={[styles.headerBar, { 
              backgroundColor: 'transparent',
              borderBottomColor: 'transparent', 
              paddingTop: (insets?.top || 0) + padTopOffset, 
              height: 44 + (insets?.top || 0) + padTopOffset, 
              paddingLeft: isLandscape ? Math.max(insets?.left || 0, 20) : 20, 
              paddingRight: isLandscape ? Math.max(insets?.right || 0, 20) : 20 
            }]}>
              <Text style={[styles.headerTitle, { color: dynamicStyles.text }]}>{t('tab_info', language)}</Text>
            </View>
            <FlatList
              data={menuItems}
              keyExtractor={item => item.view}
              renderItem={({ item, index }) => (
                <TouchableOpacity style={[styles.menuRow, index !== menuItems.length - 1 && { borderBottomWidth: 0.5, borderBottomColor: dynamicStyles.border }]} onPress={() => pushView(item.view)}>
                  <Ionicons name={item.icon} size={26} color={item.view === 'RESET' ? '#ef4444' : themeColor} style={styles.menuIcon} />
                  <View style={{ flex: 1, marginRight: 10 }}>
                    <Text style={[styles.menuRowTitle, { color: item.view === 'RESET' ? '#ef4444' : dynamicStyles.text }]}>{item.title}</Text>
                    <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 2 }}>{item.sub}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={dynamicStyles.subText} />
                </TouchableOpacity>
              )}
              contentContainerStyle={safePadding}
            />
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: layer1Darken }]} />
          </Animated.View>

          {renderDetailLayers()}
        </View>
      </PanGestureHandler>
    </GestureHandlerRootView>
  );
};