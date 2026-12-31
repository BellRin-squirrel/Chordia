import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  View, Text, Animated, StyleSheet, TouchableWithoutFeedback,
  useWindowDimensions, Easing, Keyboard, Platform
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
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { styles } from '../styles/styles';
import { getPlaylistFirstArt, getPlaylistSongs } from '../utils/playlistEvaluator';
import { PanGestureHandler, State, GestureHandlerRootView } from 'react-native-gesture-handler';
import { t } from '../utils/i18n';
import { syncMusicAndPlaylistsToCloud } from '../utils/chordiaSync';
import { PlayCollectionContext } from '../hooks/useAudioPlayer';
import {
  SongCustomEqualizer,
  normalizeCustomEqualizer,
  normalizeISRC,
  notifySongLibraryUpdated,
} from '../utils/equalizer';

import { LibraryMenuView, LibraryTabletSidebar, LibraryTabletHomeView } from './library/LibraryMenuView';
import { LibraryCategoryView } from './library/LibraryCategoryView';
import { LibrarySongListView } from './library/LibrarySongListView';
import { LibraryModals } from './library/LibraryModals';
import { SmartPlaylistEditorModal } from './library/SmartPlaylistEditorModal';
import { PlaylistRowActionModal } from './library/category/PlaylistRowActionModal';
import { PlaylistCoverModals } from './library/category/PlaylistCoverModals';
import { PlaylistEditModals } from './library/category/PlaylistEditModals';
import { SongRowActionModal } from './library/SongRowActionModal';
import { showNativeAlert, showNativeTextPrompt } from '../modules/chordia-native-menu';

const DEFAULT_ICON = require('../assets/images/icon.png');
const PINNED_PLAYLISTS_KEY = 'chordia_pinned_playlists';
const PINNED_ALBUMS_KEY = 'chordia_pinned_albums';
const PINNED_ARTISTS_KEY = 'chordia_pinned_artists';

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

const getContrastTextColor = (color: string): string => {
  if (!color) return '#ffffff';
  const rgbMatch = color.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    const r = parseInt(rgbMatch[1], 10);
    const g = parseInt(rgbMatch[2], 10);
    const b = parseInt(rgbMatch[3], 10);
    return (r * 299 + g * 587 + b * 114) / 1000 >= 150 ? '#000000' : '#ffffff';
  }
  return '#ffffff';
};

const AnimatedMenuButton = ({ onPress, isDark, textStyle }: any) => {
  const scale = useRef(new Animated.Value(1)).current;
  const handlePressIn = () => Animated.spring(scale, { toValue: 0.82, useNativeDriver: true, speed: 30, bounciness: 4 }).start();
  const handlePressOut = () => Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 30, bounciness: 8 }).start();

  return (
    <TouchableWithoutFeedback onPressIn={handlePressIn} onPressOut={handlePressOut} onPress={onPress} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
      <Animated.View style={{ width: 38, height: 38, borderRadius: 19, justifyContent: 'center', alignItems: 'center', backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)', marginLeft: 8, transform: [{ scale }] }}>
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

export const Library = ({ 
  dynamicStyles, themeColor, startQueue, currentSong, 
  localLibrary = [], setLocalLibrary, localPlaylists = [], setLocalPlaylists,
  setNavStackLength, insets, isDark, showPlaylistTypeIcon = true, language = 'ja',
  showToast, resetTrigger, libraryNavigateTarget
}: any) => {
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const isPad = Platform.OS === 'ios' && Platform.isPad;
  const isTabletSplit = (Platform.OS === 'ios' ? Platform.isPad : Math.min(width, height) >= 600) && width >= 680;
  const leftPaneBaseWidth = isTabletSplit ? Math.min(340, Math.max(260, Math.round(width * 0.32))) : width;
  const leftPaneTotalWidth = isTabletSplit ? leftPaneBaseWidth + (insets?.left || 0) : width;
  const detailPaneWidth = isTabletSplit ? Math.max(300, width - leftPaneTotalWidth) : width;

  const padTopOffset = isPad ? 36 : 8;
  const libraryBgColor = dynamicStyles.screenBg || (isDark ? '#000000' : '#ffffff');
  const contrastTextColor = getContrastTextColor(themeColor);

  const menuTopOffset = isLandscape 
    ? Math.max(insets?.top || 0, 20) + (isPad ? 28 : 16)
    : Math.max((insets?.top || 0) + (isPad ? 95 : 75), height * 0.16);

  const [tabletSection, setTabletSection] = useState<'HOME' | 'PLAYLISTS' | 'ALBUMS' | 'ARTISTS'>('HOME');
  const [navStack, setNavStack] = useState<string[]>(['MENU']);
  const navAnim = useRef(new Animated.Value(0)).current;
  const isNavAnimating = useRef(false);
  const backButtonScale = useRef(new Animated.Value(1)).current;
  const panX = useRef(new Animated.Value(0)).current;

  const [recentlyPlayedSongs, setRecentlyPlayedSongs] = useState<any[]>([]);
  const [recentlyPlayedCollections, setRecentlyPlayedCollections] = useState<any[]>([]);
  
  const [currentSelectionType, setCurrentSelectionType] = useState<string | null>(null);
  const [currentPlaylist, setCurrentPlaylist] = useState<any>(null);
  const [currentAlbum, setCurrentAlbum] = useState<any>(null);
  const [currentArtist, setCurrentArtist] = useState<string | null>(null);
  const [albumsList, setAlbumsList] = useState<any[]>([]);
  const [artistsList, setArtistsList] = useState<any[]>([]);

  const [pinnedPlaylists, setPinnedPlaylists] = useState<string[]>([]);
  const [pinnedAlbums, setPinnedAlbums] = useState<string[]>([]);
  const [pinnedArtists, setPinnedArtists] = useState<string[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  const [actionSheetSong, setActionSheetSong] = useState<any>(null);
  const [songInfoModalTarget, setSongInfoModalTarget] = useState<any>(null);
  const [addToPlaylistSongs, setAddToPlaylistSongs] = useState<any[]>([]);
  const [selectedPlaylistsForAdd, setSelectedPlaylistsForAdd] = useState<Set<string>>(new Set());
  const [editingSong, setEditingSong] = useState<any>(null);
  const sheetAnim = useRef(new Animated.Value(0)).current;

  const [songListSelectionStartTrigger, setSongListSelectionStartTrigger] = useState(0);
  const [songListSelectionResetTrigger, setSongListSelectionResetTrigger] = useState(0);

  const [editTitle, setEditTitle] = useState('');
  const [editArtist, setEditArtist] = useState('');
  const [editAlbum, setEditAlbum] = useState('');
  const [editTrack, setEditTrack] = useState('');
  const [editDisc, setEditDisc] = useState('');
  const [editYear, setEditYear] = useState('');
  const [editIsrc, setEditIsrc] = useState('');
  const [editCustomEq, setEditCustomEq] = useState<SongCustomEqualizer | null | undefined>(null);
  const [editLyric, setEditLyric] = useState('');

  const [allSongsCoverUri, setAllSongsCoverUri] = useState<string | null>(null);
  const [headerMenuVisible, setHeaderMenuVisible] = useState(false);
  const [coverPickerTarget, setCoverPickerTarget] = useState<any>(null);
  const [songCoverPickerTarget, setSongCoverPickerTarget] = useState<any>(null);

  const [createNameModalVisible, setCreateNameModalVisible] = useState(false);
  const [createNameMode, setCreateNameMode] = useState<'normal' | 'smart'>('normal');
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [selectSongsModalVisible, setSelectSongsModalVisible] = useState(false);
  const [selectedSongFilenames, setSelectedSongFilenames] = useState<Set<string>>(new Set());
  const [songSearchQuery, setSongSearchQuery] = useState('');

  const [editSongsTargetPl, setEditSongsTargetPl] = useState<any>(null);
  const [editSongsSelectedFilenames, setEditSongsSelectedFilenames] = useState<Set<string>>(new Set());
  const [editSongsSearchQuery, setEditSongsSearchQuery] = useState('');

  const [renameTarget, setRenameTarget] = useState<any>(null);
  const [renameInput, setRenameInput] = useState('');

  const [smartEditorConfig, setSmartEditorConfig] = useState<{
    visible: boolean; mode: 'CREATE' | 'EDIT'; targetPlaylist: any | null; initialName?: string;
  }>({ visible: false, mode: 'CREATE', targetPlaylist: null, initialName: '' });

  const [playlistRowActionTarget, setPlaylistRowActionTarget] = useState<any>(null);
  const [activeMorphPlaylistKey, setActiveMorphPlaylistKey] = useState<string | null>(null);
  const playlistRowActionOriginRef = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  const playlistMorphProgress = useRef(new Animated.Value(0)).current;
  const isPlaylistModalClosingRef = useRef(false);

  const [songRowActionTarget, setSongRowActionTarget] = useState<any>(null);
  const [activeMorphSongKey, setActiveMorphSongKey] = useState<string | null>(null);
  const songRowActionOriginRef = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  const songMorphProgress = useRef(new Animated.Value(0)).current;
  const isSongModalClosingRef = useRef(false);

  const flatListRefPortrait = useRef<any>(null);
  const flatListRefLandscape = useRef<any>(null);

  const safePadding = {
    paddingBottom: (isLandscape ? 50 : 180) + (insets?.bottom || 0),
    paddingLeft: isTabletSplit ? 16 : (isLandscape ? Math.max(insets?.left || 0, 16) : 0),
    paddingRight: (isTabletSplit || isLandscape) ? Math.max(insets?.right || 0, 16) : 0,
    headerHeight: 44 + (insets?.top || 0) + padTopOffset,
  };

  const leftSafePadding = {
    paddingBottom: (isLandscape ? 50 : 180) + (insets?.bottom || 0),
    paddingLeft: Math.max(insets?.left || 0, 16),
    paddingRight: 16,
  };

  useEffect(() => {
    (async () => {
      try {
        const savedCover = await AsyncStorage.getItem('all_songs_cover_uri');
        if (savedCover) {
          const baseDir = (FileSystem.documentDirectory || '') + 'chordia/';
          const fname = savedCover.split(/[\\/]/).pop();
          setAllSongsCoverUri(fname ? baseDir + fname : savedCover);
        }
        const [rawPl, rawAlb, rawArt] = await Promise.all([
          AsyncStorage.getItem(PINNED_PLAYLISTS_KEY),
          AsyncStorage.getItem(PINNED_ALBUMS_KEY),
          AsyncStorage.getItem(PINNED_ARTISTS_KEY),
        ]);
        if (rawPl) setPinnedPlaylists(JSON.parse(rawPl));
        if (rawAlb) setPinnedAlbums(JSON.parse(rawAlb));
        if (rawArt) setPinnedArtists(JSON.parse(rawArt));
      } catch (e) {}
    })();
  }, []);

  const togglePinPlaylist = async (id: string) => {
    if (!id || id === 'all_songs') return;
    const targetPl = localPlaylists.find((p: any) => p.id === id);
    const name = targetPl?.playlistName || t('playlist_label', language);
    const wasPinned = pinnedPlaylists.includes(id);
    const next = wasPinned ? pinnedPlaylists.filter((x) => x !== id) : [...pinnedPlaylists, id];
    setPinnedPlaylists(next);
    AsyncStorage.setItem(PINNED_PLAYLISTS_KEY, JSON.stringify(next)).catch(() => {});
    showNativeAlert(
      t('confirm', language),
      t(wasPinned ? 'pin_removed_alert' : 'pin_added_alert', language).replace('{name}', name)
    );
  };

  const togglePinAlbum = async (albumKey: string) => {
    if (!albumKey) return;
    const albumName = albumKey.split(':::')[0] || t('album_label', language);
    const wasPinned = pinnedAlbums.includes(albumKey);
    const next = wasPinned ? pinnedAlbums.filter((x) => x !== albumKey) : [...pinnedAlbums, albumKey];
    setPinnedAlbums(next);
    AsyncStorage.setItem(PINNED_ALBUMS_KEY, JSON.stringify(next)).catch(() => {});
    showNativeAlert(
      t('confirm', language),
      t(wasPinned ? 'pin_removed_alert' : 'pin_added_alert', language).replace('{name}', albumName)
    );
  };

  const togglePinArtist = async (artistName: string) => {
    if (!artistName) return;
    const wasPinned = pinnedArtists.includes(artistName);
    const next = wasPinned ? pinnedArtists.filter((x) => x !== artistName) : [...pinnedArtists, artistName];
    setPinnedArtists(next);
    AsyncStorage.setItem(PINNED_ARTISTS_KEY, JSON.stringify(next)).catch(() => {});
    showNativeAlert(
      t('confirm', language),
      t(wasPinned ? 'pin_removed_alert' : 'pin_added_alert', language).replace('{name}', artistName)
    );
  };

  const handleUnpinAllInCategory = (cat: string, categoryTitle?: string) => {
    const label =
      categoryTitle ||
      (cat === 'PLAYLISTS'
        ? t('cat_playlists', language)
        : cat === 'ALBUMS'
          ? t('cat_albums', language)
          : t('cat_artists', language));

    showNativeAlert(
      t('unpin_all_items', language),
      t('unpin_all_confirm_desc', language).replace('{category}', label),
      [
        { text: t('cancel', language), style: 'cancel' },
        {
          text: t('unpin_all_btn', language),
          style: 'destructive',
          onPress: async () => {
            try {
              if (cat === 'PLAYLISTS') {
                setPinnedPlaylists([]);
                await AsyncStorage.removeItem(PINNED_PLAYLISTS_KEY);
              } else if (cat === 'ALBUMS') {
                setPinnedAlbums([]);
                await AsyncStorage.removeItem(PINNED_ALBUMS_KEY);
              } else if (cat === 'ARTISTS') {
                setPinnedArtists([]);
                await AsyncStorage.removeItem(PINNED_ARTISTS_KEY);
              }
            } catch (e) {}
          },
        },
      ]
    );
  };

  useEffect(() => {
    if (resetTrigger && resetTrigger > 0) {
      if (isTabletSplit) {
        setTabletSection('HOME');
        setNavStack(['MENU']);
        navAnim.setValue(0);
        panX.setValue(0);
        setSearchQuery('');
        setIsSearching(false);
        setSongListSelectionResetTrigger(prev => prev + 1);
      } else if (navStack.length > 1) {
        Keyboard.dismiss();
        setSearchQuery('');
        setIsSearching(false);
        setSongListSelectionResetTrigger(prev => prev + 1);
        panX.setValue(0);
        isNavAnimating.current = true;
        Animated.spring(navAnim, { 
          toValue: 0, 
          useNativeDriver: true, 
          stiffness: 300, 
          damping: 30, 
          mass: 0.8, 
          overshootClamping: true 
        }).start(() => {
          setNavStack(['MENU']);
          isNavAnimating.current = false;
        });
      }
    }
  }, [resetTrigger, isTabletSplit]);

  const openActionSheet = (song: any) => {
    setActionSheetSong(song);
    sheetAnim.setValue(0);
    Animated.spring(sheetAnim, { toValue: 1, useNativeDriver: true, damping: 24, mass: 0.8, stiffness: 300 }).start();
  };

  const closeActionSheet = (callback?: () => void) => {
    Animated.timing(sheetAnim, { toValue: 0, duration: 180, easing: Easing.in(Easing.ease), useNativeDriver: true }).start(() => {
      setActionSheetSong(null);
      if (callback) callback();
    });
  };

  const closeAddToPlaylistModal = () => {
    setAddToPlaylistSongs([]);
    setSelectedPlaylistsForAdd(new Set());
  };

  useEffect(() => { if (setNavStackLength) setNavStackLength(navStack.length); }, [navStack]);

  useEffect(() => {
    if (!localLibrary) return;
    const aMap = new Map();
    const artMap = new Map();
    localLibrary.forEach((s: any) => {
      const ak = `${s.album}:::${s.artist}`;
      if (!aMap.has(ak)) aMap.set(ak, { album: s.album, artist: s.artist, songs: [] });
      aMap.get(ak).songs.push(s);
      if (!artMap.has(s.artist)) artMap.set(s.artist, []);
      artMap.get(s.artist).push(s);
    });
    setAlbumsList(Array.from(aMap.values()).map(a => ({ ...a, coverArt: [...a.songs].sort((x: any, y: any) => (x.title || '').localeCompare(y.title || '', 'ja'))[0]?.localImageUri })));
    setArtistsList(Array.from(artMap.entries()).map(([n, ss]) => ({ artistName: n, coverArt: [...(ss as any[])].sort((x: any, y: any) => (x.title || '').localeCompare(y.title || '', 'ja'))[0]?.localImageUri })));
  }, [localLibrary]);

  useEffect(() => { loadHistory(); }, [currentSong, navStack, tabletSection]);

  const loadHistory = async () => {
    const rs = await AsyncStorage.getItem('recently_played_songs');
    const rc = await AsyncStorage.getItem('recently_played_collections');
    const baseDir = (FileSystem.documentDirectory || '') + 'chordia/';
    const fixUri = (uri: string | null | undefined) => uri ? (uri.split(/[\\/]/).pop() ? baseDir + uri.split(/[\\/]/).pop() : uri) : uri;

    if (rs) setRecentlyPlayedSongs(JSON.parse(rs).map((s: any) => ({ ...s, localMusicUri: fixUri(s.localMusicUri), localImageUri: fixUri(s.localImageUri) })));
    if (rc) setRecentlyPlayedCollections(JSON.parse(rc).map((c: any) => ({ ...c, art: c.art?.uri ? { ...c.art, uri: fixUri(c.art.uri) } : c.art, data: c.data?.localCoverImageUri ? { ...c.data, localCoverImageUri: fixUri(c.data.localCoverImageUri) } : c.data })));
  };

  const saveCollectionToHistory = async (item: any) => {
    try {
      const rc = await AsyncStorage.getItem('recently_played_collections');
      let list = rc ? JSON.parse(rc) : [];
      list = [item, ...list.filter((c: any) => c.id !== item.id)].slice(0, 10);
      await AsyncStorage.setItem('recently_played_collections', JSON.stringify(list));
      setRecentlyPlayedCollections(list);
    } catch (e) {}
  };

  const closePlaylistRowActionSheet = (callback?: () => void) => {
    if (isPlaylistModalClosingRef.current) return;
    isPlaylistModalClosingRef.current = true;

    Animated.timing(playlistMorphProgress, {
      toValue: 0,
      duration: 220,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      setPlaylistRowActionTarget(null);
      setActiveMorphPlaylistKey(null);
      playlistRowActionOriginRef.current = null;
      isPlaylistModalClosingRef.current = false;
      if (callback) setTimeout(callback, Platform.OS === 'ios' ? 400 : 100);
    });
  };

  const openPlaylistRowActionSheet = (
    item: any,
    originLayout?: { x: number; y: number; width: number; height: number },
    rowKey?: string
  ) => {
    isPlaylistModalClosingRef.current = false;
    playlistRowActionOriginRef.current = originLayout || null;
    if (rowKey) setActiveMorphPlaylistKey(rowKey);
    setPlaylistRowActionTarget(item);

    playlistMorphProgress.setValue(0);
    Animated.timing(playlistMorphProgress, {
      toValue: 1,
      duration: 250,
      easing: Easing.bezier(0.16, 1, 0.3, 1),
      useNativeDriver: true,
    }).start();
  };

  const closeSongRowActionSheet = (callback?: () => void) => {
    if (isSongModalClosingRef.current) return;
    isSongModalClosingRef.current = true;

    Animated.timing(songMorphProgress, {
      toValue: 0,
      duration: 220,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      setSongRowActionTarget(null);
      setActiveMorphSongKey(null);
      songRowActionOriginRef.current = null;
      isSongModalClosingRef.current = false;
      if (callback) setTimeout(callback, Platform.OS === 'ios' ? 350 : 100);
    });
  };

  const openSongRowActionSheet = (
    item: any,
    originLayout?: { x: number; y: number; width: number; height: number },
    rowKey?: string
  ) => {
    isSongModalClosingRef.current = false;
    songRowActionOriginRef.current = originLayout || null;
    if (rowKey) setActiveMorphSongKey(rowKey);
    setSongRowActionTarget(item);

    songMorphProgress.setValue(0);
    Animated.timing(songMorphProgress, {
      toValue: 1,
      duration: 250,
      easing: Easing.bezier(0.16, 1, 0.3, 1),
      useNativeDriver: true,
    }).start();
  };

  const applyCoverImage = async (targetPl: any, sourceUri: string | null) => {
    if (!targetPl) return;
    try {
      let finalUri = null;
      if (sourceUri) {
        const baseDir = (FileSystem.documentDirectory || '') + 'chordia/';
        await FileSystem.makeDirectoryAsync(baseDir, { intermediates: true });
        const ext = sourceUri.split('.').pop() || 'jpg';
        const destUri = `${baseDir}cover_custom_${Date.now()}.${ext}`;
        await FileSystem.copyAsync({ from: sourceUri, to: destUri });
        finalUri = destUri;
      }

      if (targetPl.isAll) {
        if (finalUri) await AsyncStorage.setItem('all_songs_cover_uri', finalUri);
        else await AsyncStorage.removeItem('all_songs_cover_uri');
        setAllSongsCoverUri(finalUri);
        if (currentPlaylist?.isAll) {
          setCurrentPlaylist({ playlistName: t('all_songs_item', language), isAll: true, id: 'all_songs', type: 'normal', localCoverImageUri: finalUri });
        }
      } else {
        const updated = localPlaylists.map((pl: any) => pl.id === targetPl.id ? { ...pl, localCoverImageUri: finalUri } : pl);
        await AsyncStorage.setItem('local_playlists', JSON.stringify(updated));
        if (setLocalPlaylists) setLocalPlaylists(updated);
        const updatedCurrent = updated.find((pl: any) => pl.id === targetPl.id);
        if (currentPlaylist?.id === targetPl.id && updatedCurrent) setCurrentPlaylist(updatedCurrent);
        syncMusicAndPlaylistsToCloud();
      }
      showNativeAlert(t('confirm', language), sourceUri ? t('cover_updated', language) : t('cover_reset', language));
    } catch (e: any) { showNativeAlert(t('alert_timer_error_title', language), e.message); }
  };

  const pickFromLibrary = async (targetPl: any) => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') { showNativeAlert(t('permission_required', language), t('permission_photos_desc', language)); return; }
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.85 });
      if (!res.canceled && res.assets?.[0]?.uri) await applyCoverImage(targetPl, res.assets[0].uri);
    } catch (e: any) { showNativeAlert(t('alert_timer_error_title', language), e.message); }
  };

  const pickFromCamera = async (targetPl: any) => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') { showNativeAlert(t('permission_required', language), t('permission_camera_desc', language)); return; }
      const res = await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.85 });
      if (!res.canceled && res.assets?.[0]?.uri) await applyCoverImage(targetPl, res.assets[0].uri);
    } catch (e: any) { showNativeAlert(t('alert_timer_error_title', language), e.message); }
  };

  const pickFromDocuments = async (targetPl: any) => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: 'image/*', copyToCacheDirectory: true });
      if (!res.canceled && res.assets?.[0]?.uri) await applyCoverImage(targetPl, res.assets[0].uri);
    } catch (e: any) { showNativeAlert(t('alert_timer_error_title', language), e.message); }
  };

  const handleCreatePlaylistSave = async () => {
    const name = newPlaylistName.trim();
    if (!name) return;
    const newPl = { id: 'pl_' + Date.now(), playlistName: name, type: 'normal', music: Array.from(selectedSongFilenames), sortBy: 'title', sortDesc: false };
    const updated = [...localPlaylists, newPl];
    await AsyncStorage.setItem('local_playlists', JSON.stringify(updated));
    if (setLocalPlaylists) setLocalPlaylists(updated);
    syncMusicAndPlaylistsToCloud();
    setSelectSongsModalVisible(false);
    setNewPlaylistName('');
    setSelectedSongFilenames(new Set());
    showNativeAlert(t('confirm', language), t('playlist_created_alert', language).replace('{name}', name));
  };

  const handleSaveSmartPlaylist = async (name: string, conditions: any) => {
    if (smartEditorConfig.mode === 'CREATE') {
      const newSmartPl = { id: 'smart_' + Date.now(), playlistName: name, type: 'smart', sortBy: 'title', sortDesc: false, conditions };
      const updated = [...localPlaylists, newSmartPl];
      await AsyncStorage.setItem('local_playlists', JSON.stringify(updated));
      if (setLocalPlaylists) setLocalPlaylists(updated);
      setSmartEditorConfig({ visible: false, mode: 'CREATE', targetPlaylist: null, initialName: '' });
      syncMusicAndPlaylistsToCloud();
      showNativeAlert(t('confirm', language), t('smart_playlist_created_alert', language).replace('{name}', name));
    } else {
      const target = smartEditorConfig.targetPlaylist;
      if (!target) return;
      const updated = localPlaylists.map((pl: any) => pl.id === target.id ? { ...pl, conditions } : pl);
      await AsyncStorage.setItem('local_playlists', JSON.stringify(updated));
      if (setLocalPlaylists) setLocalPlaylists(updated);
      const updatedCurrent = updated.find((pl: any) => pl.id === target.id);
      if (currentPlaylist?.id === target.id && updatedCurrent) setCurrentPlaylist(updatedCurrent);
      setSmartEditorConfig({ visible: false, mode: 'EDIT', targetPlaylist: null, initialName: '' });
      syncMusicAndPlaylistsToCloud();
      showNativeAlert(t('confirm', language), t('rules_saved_alert', language).replace('{name}', target.playlistName));
    }
  };

  const handleConvertToNormalPlaylist = (targetPl: any) => {
    showNativeAlert(t('convert_smart_confirm_title', language), t('convert_smart_confirm_desc', language).replace('{name}', targetPl.playlistName), [
      { text: t('cancel', language), style: 'cancel' },
      {
        text: t('convert_confirm_btn', language), style: 'destructive', onPress: async () => {
          try {
            const currentFilenames = getPlaylistSongs(targetPl, localLibrary).map((sVal: any) => sVal.musicFilename?.split(/[\\/]/).pop()).filter(Boolean);
            const updated = localPlaylists.map((pl: any) => {
              if (pl.id === targetPl.id) {
                const { conditions, ...rest } = pl;
                return { ...rest, type: 'normal', music: currentFilenames };
              }
              return pl;
            });
            await AsyncStorage.setItem('local_playlists', JSON.stringify(updated));
            if (setLocalPlaylists) setLocalPlaylists(updated);
            const updatedCurrent = updated.find((pl: any) => pl.id === targetPl.id);
            if (currentPlaylist?.id === targetPl.id && updatedCurrent) setCurrentPlaylist(updatedCurrent);
            syncMusicAndPlaylistsToCloud();
            showNativeAlert(t('confirm', language), t('convert_smart_done', language).replace('{name}', targetPl.playlistName));
          } catch (e: any) { showNativeAlert(t('alert_timer_error_title', language), e.message); }
        }
      }
    ]);
  };

  const handleSaveEditPlaylistSongs = async () => {
    if (!editSongsTargetPl) return;
    const updated = localPlaylists.map((pl: any) => pl.id === editSongsTargetPl.id ? { ...pl, music: Array.from(editSongsSelectedFilenames) } : pl);
    await AsyncStorage.setItem('local_playlists', JSON.stringify(updated));
    if (setLocalPlaylists) setLocalPlaylists(updated);
    const updatedCurrent = updated.find((pl: any) => pl.id === editSongsTargetPl.id);
    if (currentPlaylist?.id === editSongsTargetPl.id && updatedCurrent) setCurrentPlaylist(updatedCurrent);
    setEditSongsTargetPl(null);
    syncMusicAndPlaylistsToCloud();
    showNativeAlert(t('confirm', language), t('tracks_updated_alert', language).replace('{name}', editSongsTargetPl.playlistName));
  };

  const handleDuplicatePlaylist = async (targetPl: any) => {
    let newPl: any;
    if (targetPl.isAll) {
      newPl = {
        id: 'pl_' + Date.now(),
        playlistName: `${targetPl.playlistName} (${t('keep_label', language).replace(/[<>]/g, '')})`,
        type: 'normal',
        music: localLibrary.map((s: any) => s.musicFilename?.split(/[\\/]/).pop()).filter(Boolean),
        sortBy: 'title', sortDesc: false, localCoverImageUri: allSongsCoverUri || null,
      };
    } else {
      newPl = { ...targetPl, id: 'pl_' + Date.now(), playlistName: `${targetPl.playlistName} (${t('keep_label', language).replace(/[<>]/g, '')})` };
    }
    const updated = [...localPlaylists, newPl];
    await AsyncStorage.setItem('local_playlists', JSON.stringify(updated));
    if (setLocalPlaylists) setLocalPlaylists(updated);
    syncMusicAndPlaylistsToCloud();
    showNativeAlert(t('confirm', language), t('playlist_duplicated_alert', language).replace('{name}', newPl.playlistName));
  };

  const applyPlaylistRename = async (targetPl: any, nextName: string) => {
    const trimmed = nextName.trim();
    if (!targetPl || !trimmed) return;
    const updated = localPlaylists.map((pl: any) => pl.id === targetPl.id ? { ...pl, playlistName: trimmed } : pl);
    await AsyncStorage.setItem('local_playlists', JSON.stringify(updated));
    if (setLocalPlaylists) setLocalPlaylists(updated);
    const updatedCurrent = updated.find((pl: any) => pl.id === targetPl.id);
    if (currentPlaylist?.id === targetPl.id && updatedCurrent) setCurrentPlaylist(updatedCurrent);
    syncMusicAndPlaylistsToCloud();
  };

  const handleSaveRename = async () => {
    if (!renameTarget || !renameInput.trim()) return;
    await applyPlaylistRename(renameTarget, renameInput.trim());
    setRenameTarget(null);
    setRenameInput('');
  };

  const handleDeletePlaylist = (targetPl: any) => {
    showNativeAlert(t('delete_playlist_confirm_title', language), t('delete_playlist_confirm_desc', language).replace('{name}', targetPl.playlistName), [
      { text: t('cancel', language), style: 'cancel' },
      {
        text: t('delete_confirm_btn', language), style: 'destructive', onPress: async () => {
          const updated = localPlaylists.filter((pl: any) => pl.id !== targetPl.id);
          await AsyncStorage.setItem('local_playlists', JSON.stringify(updated));
          if (setLocalPlaylists) setLocalPlaylists(updated);
          if (pinnedPlaylists.includes(targetPl.id)) {
            const nextPins = pinnedPlaylists.filter((x) => x !== targetPl.id);
            setPinnedPlaylists(nextPins);
            AsyncStorage.setItem(PINNED_PLAYLISTS_KEY, JSON.stringify(nextPins)).catch(() => {});
          }
          syncMusicAndPlaylistsToCloud();
          if (navStack.length > (isTabletSplit ? 1 : 2) && currentSelectionType === 'PLAYLIST' && currentPlaylist?.id === targetPl.id) {
            popView();
          }
        }
      }
    ]);
  };

  const openEditPlaylistSongsModal = (pl: any) => {
    const fnames = (Array.isArray(pl.music) ? pl.music : [])
      .map((m: any) => (typeof m === 'string' ? m : (m?.musicFilename || m?.path || '')).split(/[\\/]/).pop())
      .filter(Boolean);
    setEditSongsTargetPl(pl);
    setEditSongsSelectedFilenames(new Set(fnames));
    setEditSongsSearchQuery('');
  };

  const handleStartCreateNormalPlaylist = async () => {
    if (Platform.OS === 'ios') {
      const enteredName = await showNativeTextPrompt({
        title: t('new_playlist_modal_title', language),
        message: t('new_playlist_modal_desc', language),
        placeholder: t('playlist_name_placeholder', language),
        confirmTitle: t('next_select_songs', language),
        cancelTitle: t('cancel', language),
      });
      if (enteredName === null) return;
      const trimmed = enteredName.trim();
      if (!trimmed) {
        showNativeAlert(t('alert_timer_error_title', language), t('new_playlist_modal_desc', language));
        return;
      }
      setNewPlaylistName(trimmed);
      setSelectedSongFilenames(new Set());
      setSongSearchQuery('');
      setSelectSongsModalVisible(true);
      return;
    }

    setCreateNameMode('normal');
    setNewPlaylistName('');
    setCreateNameModalVisible(true);
  };

  const handleStartCreateSmartPlaylist = async () => {
    if (Platform.OS === 'ios') {
      const enteredName = await showNativeTextPrompt({
        title: t('smart_create_title', language),
        message: t('new_playlist_modal_desc', language),
        placeholder: t('smart_name_placeholder', language),
        confirmTitle: t('next_step_btn', language),
        cancelTitle: t('cancel', language),
      });
      if (enteredName === null) return;
      const trimmed = enteredName.trim();
      if (!trimmed) {
        showNativeAlert(t('alert_timer_error_title', language), t('new_playlist_modal_desc', language));
        return;
      }
      setSmartEditorConfig({
        visible: true,
        mode: 'CREATE',
        targetPlaylist: null,
        initialName: trimmed,
      });
      return;
    }

    setCreateNameMode('smart');
    setNewPlaylistName('');
    setCreateNameModalVisible(true);
  };

  const handleRenamePlaylist = async (pl: any) => {
    if (!pl) return;
    if (Platform.OS === 'ios') {
      const enteredName = await showNativeTextPrompt({
        title: t('rename_playlist_modal_title', language),
        placeholder: t('new_name_placeholder', language),
        defaultValue: pl.playlistName || '',
        confirmTitle: t('save_changes_btn', language),
        cancelTitle: t('cancel', language),
      });
      if (enteredName === null) return;
      const trimmed = enteredName.trim();
      if (!trimmed) {
        showNativeAlert(t('alert_timer_error_title', language), t('new_name_placeholder', language));
        return;
      }
      await applyPlaylistRename(pl, trimmed);
      return;
    }

    setRenameTarget(pl);
    setRenameInput(pl.playlistName);
  };

  const playlistMenuActions = {
    onRename: handleRenamePlaylist,
    onChangeCover: (pl: any) => setCoverPickerTarget(pl),
    onPickCoverFromPhotos: (pl: any) => { void pickFromLibrary(pl); },
    onPickCoverFromCamera: (pl: any) => { void pickFromCamera(pl); },
    onPickCoverFromFiles: (pl: any) => { void pickFromDocuments(pl); },
    onPickCoverFromSongs: (pl: any) => setSongCoverPickerTarget(pl),
    onResetCover: (pl: any) => { void applyCoverImage(pl, null); },
    onEditRules: (pl: any) => setSmartEditorConfig({ visible: true, mode: 'EDIT', targetPlaylist: pl, initialName: '' }),
    onConvertToNormal: handleConvertToNormalPlaylist,
    onEditSongs: openEditPlaylistSongsModal,
    onDuplicate: handleDuplicatePlaylist,
    onDelete: handleDeletePlaylist,
    onOpenHeaderCreateMenu: () => setHeaderMenuVisible(true),
    onOpenCreatePlaylistName: handleStartCreateNormalPlaylist,
    onOpenCreateSmartPlaylist: handleStartCreateSmartPlaylist,
  };

  const filteredSongsForCreate = useMemo(() => {
    if (!songSearchQuery.trim()) return localLibrary;
    const q = songSearchQuery.toLowerCase();
    return localLibrary.filter((sVal: any) => sVal.title?.toLowerCase().includes(q) || sVal.artist?.toLowerCase().includes(q) || sVal.album?.toLowerCase().includes(q));
  }, [localLibrary, songSearchQuery]);

  const filteredSongsForEdit = useMemo(() => {
    if (!editSongsSearchQuery.trim()) return localLibrary;
    const q = editSongsSearchQuery.toLowerCase();
    return localLibrary.filter((sVal: any) => sVal.title?.toLowerCase().includes(q) || sVal.artist?.toLowerCase().includes(q) || sVal.album?.toLowerCase().includes(q));
  }, [localLibrary, editSongsSearchQuery]);

  const availablePlaylistsForSong = useMemo(() => {
    if (!addToPlaylistSongs || addToPlaylistSongs.length === 0 || !localPlaylists) return [];
    const targetFnames = addToPlaylistSongs
      .map((s: any) => s?.musicFilename?.split(/[\\/]/).pop()?.toLowerCase())
      .filter(Boolean);
    if (targetFnames.length === 0) return [];

    return localPlaylists.filter((pl: any) => {
      if (pl.isAll || pl.id === 'all_songs') return false;
      const plFnames = new Set<string>(
        pl.type === 'smart'
          ? getPlaylistSongs(pl, localLibrary).map((s: any) => s?.musicFilename?.split(/[\\/]/).pop()?.toLowerCase()).filter(Boolean)
          : (Array.isArray(pl.music) ? pl.music : []).map((m: any) => (typeof m === 'string' ? m : (m?.musicFilename || m?.path || '')).split(/[\\/]/).pop()?.toLowerCase()).filter(Boolean)
      );
      return targetFnames.some((fn: string) => !plFnames.has(fn));
    });
  }, [addToPlaylistSongs, localPlaylists, localLibrary]);

  const handleAddSongsToSinglePlaylist = async (songsArray: any[], playlistId: string) => {
    if (!Array.isArray(songsArray) || songsArray.length === 0 || !playlistId) return;
    const targetPl = localPlaylists.find((pl: any) => pl.id === playlistId);
    const songFnames = songsArray
      .map((s: any) => s?.musicFilename?.split(/[\\/]/).pop())
      .filter(Boolean);
    if (!targetPl || songFnames.length === 0) return;

    const processSingleAdd = async () => {
      try {
        const currentMusicList = targetPl.type === 'smart'
          ? getPlaylistSongs(targetPl, localLibrary).map((s: any) => s.musicFilename?.split(/[\\/]/).pop()).filter(Boolean)
          : (Array.isArray(targetPl.music) ? targetPl.music : []);
        const newMusicList = Array.from(new Set([...currentMusicList, ...songFnames]));
        const updatedPlaylists = localPlaylists.map((p: any) => {
          if (p.id === targetPl.id) {
            const { conditions, ...rest } = p;
            return { ...rest, type: 'normal', music: newMusicList };
          }
          return p;
        });
        await AsyncStorage.setItem('local_playlists', JSON.stringify(updatedPlaylists));
        if (setLocalPlaylists) setLocalPlaylists(updatedPlaylists);
        if (currentPlaylist?.id === targetPl.id) {
          const updatedCurrent = updatedPlaylists.find((p: any) => p.id === targetPl.id);
          if (updatedCurrent) setCurrentPlaylist(updatedCurrent);
        }
        setSongListSelectionResetTrigger(prev => prev + 1);
        syncMusicAndPlaylistsToCloud();
        showNativeAlert(t('confirm', language), t('added_to_playlists_done', language));
      } catch (e: any) {
        showNativeAlert(t('alert_timer_error_title', language), e.message);
      }
    };

    if (targetPl.type === 'smart') {
      showNativeAlert(
        t('smart_convert_confirm_title', language),
        t('smart_convert_confirm_desc', language),
        [
          { text: t('cancel', language), style: 'cancel' },
          { text: t('convert_and_add', language), style: 'destructive', onPress: () => { void processSingleAdd(); } }
        ]
      );
    } else {
      await processSingleAdd();
    }
  };

  const handleAddSongToPlaylists = async () => {
    if (selectedPlaylistsForAdd.size === 0 || addToPlaylistSongs.length === 0) return;
    const targetPlaylists = localPlaylists.filter((pl: any) => selectedPlaylistsForAdd.has(pl.id));
    const hasSmart = targetPlaylists.some((pl: any) => pl.type === 'smart');
    const songFnames = addToPlaylistSongs
      .map((s: any) => s?.musicFilename?.split(/[\\/]/).pop())
      .filter(Boolean);
    if (songFnames.length === 0) return;

    const processAdd = async () => {
      try {
        let updatedPlaylists = [...localPlaylists];
        for (const pl of targetPlaylists) {
          const currentMusicList = pl.type === 'smart' 
            ? getPlaylistSongs(pl, localLibrary).map((s: any) => s.musicFilename?.split(/[\\/]/).pop()).filter(Boolean)
            : (Array.isArray(pl.music) ? pl.music : []);
          const newMusicList = Array.from(new Set([...currentMusicList, ...songFnames]));
          updatedPlaylists = updatedPlaylists.map(p => p.id === pl.id ? { ...p, conditions: undefined, type: 'normal', music: newMusicList } : p);
        }
        await AsyncStorage.setItem('local_playlists', JSON.stringify(updatedPlaylists));
        if (setLocalPlaylists) setLocalPlaylists(updatedPlaylists);
        setAddToPlaylistSongs([]);
        setSelectedPlaylistsForAdd(new Set());
        setSongListSelectionResetTrigger(prev => prev + 1);
        syncMusicAndPlaylistsToCloud();
        showNativeAlert(t('confirm', language), t('added_to_playlists_done', language));
      } catch (e: any) { showNativeAlert(t('alert_timer_error_title', language), e.message); }
    };

    if (hasSmart) {
      showNativeAlert(
        t('smart_convert_confirm_title', language), 
        t('smart_convert_confirm_desc', language), 
        [{ text: t('cancel', language), style: 'cancel' }, { text: t('convert_and_add', language), style: 'destructive', onPress: () => { void processAdd(); } }]
      );
    } else {
      await processAdd();
    }
  };

  const handleRemoveSongsFromCurrentPlaylist = (songsArray: any[]) => {
    if (!currentPlaylist || currentPlaylist.isAll || currentPlaylist.id === 'all_songs') return;
    if (!Array.isArray(songsArray) || songsArray.length === 0) return;
    const targetFnameSet = new Set(
      songsArray
        .map((s: any) => s?.musicFilename?.split(/[\\/]/).pop()?.toLowerCase())
        .filter(Boolean)
    );
    if (targetFnameSet.size === 0) return;

    const isMulti = songsArray.length > 1;

    if (currentPlaylist.type === 'smart') {
      const desc = isMulti
        ? t('delete_selected_from_smart_pl_desc', language)
            .replace('{playlist}', currentPlaylist.playlistName)
            .replace('{count}', String(songsArray.length))
        : t('remove_from_smart_pl_desc', language).replace('{playlist}', currentPlaylist.playlistName);

      showNativeAlert(
        t('remove_from_smart_pl_title', language), 
        desc, 
        [
          { text: t('cancel', language), style: 'cancel' },
          { text: t('convert_confirm_btn', language), style: 'destructive', onPress: async () => {
            const remainingFilenames = getPlaylistSongs(currentPlaylist, localLibrary)
              .filter((s: any) => !targetFnameSet.has(s.musicFilename?.split(/[\\/]/).pop()?.toLowerCase()))
              .map((s: any) => s.musicFilename?.split(/[\\/]/).pop())
              .filter(Boolean);
            const updatedPlaylists = localPlaylists.map((p: any) => p.id === currentPlaylist.id ? { ...p, conditions: undefined, type: 'normal', music: remainingFilenames } : p);
            await AsyncStorage.setItem('local_playlists', JSON.stringify(updatedPlaylists));
            if (setLocalPlaylists) setLocalPlaylists(updatedPlaylists);
            setCurrentPlaylist(updatedPlaylists.find((p: any) => p.id === currentPlaylist.id));
            setSongListSelectionResetTrigger(prev => prev + 1);
            syncMusicAndPlaylistsToCloud();
          }}
        ]
      );
    } else {
      const desc = isMulti
        ? t('delete_selected_from_playlist_desc', language)
            .replace('{playlist}', currentPlaylist.playlistName)
            .replace('{count}', String(songsArray.length))
        : t('remove_from_pl_desc', language)
            .replace('{playlist}', currentPlaylist.playlistName)
            .replace('{song}', songsArray[0]?.title || 'Track');

      showNativeAlert(
        t('remove_from_pl_title', language), 
        desc, 
        [
          { text: t('cancel', language), style: 'cancel' },
          { text: t('delete_confirm_btn', language), style: 'destructive', onPress: async () => {
            const remainingFilenames = (Array.isArray(currentPlaylist.music) ? currentPlaylist.music : []).filter((m: any) => {
              const fn = (typeof m === 'string' ? m : (m?.musicFilename || m?.path || '')).split(/[\\/]/).pop()?.toLowerCase();
              return !targetFnameSet.has(fn);
            });
            const updatedPlaylists = localPlaylists.map((p: any) => p.id === currentPlaylist.id ? { ...p, music: remainingFilenames } : p);
            await AsyncStorage.setItem('local_playlists', JSON.stringify(updatedPlaylists));
            if (setLocalPlaylists) setLocalPlaylists(updatedPlaylists);
            setCurrentPlaylist(updatedPlaylists.find((p: any) => p.id === currentPlaylist.id));
            setSongListSelectionResetTrigger(prev => prev + 1);
            syncMusicAndPlaylistsToCloud();
          }}
        ]
      );
    }
  };

  const handleDeleteSongsPermanently = (songsArray: any[]) => {
    if (!Array.isArray(songsArray) || songsArray.length === 0) return;
    const isMulti = songsArray.length > 1;
    const desc = isMulti
      ? t('delete_selected_songs_permanently_desc', language).replace('{count}', String(songsArray.length))
      : t('delete_song_permanently_desc', language).replace('{name}', songsArray[0]?.title || 'Track');

    showNativeAlert(
      t('delete_song_permanently_title', language), 
      desc, 
      [
        { text: t('cancel', language), style: 'cancel' },
        { text: t('delete_confirm_btn', language), style: 'destructive', onPress: async () => {
          try {
            const uriSet = new Set(songsArray.map((s: any) => s?.localMusicUri).filter(Boolean));
            const targetFnameSet = new Set(
              songsArray
                .map((s: any) => s?.musicFilename?.split(/[\\/]/).pop())
                .filter(Boolean)
            );

            for (const s of songsArray) {
              if (s?.localMusicUri && (await FileSystem.getInfoAsync(s.localMusicUri)).exists) {
                await FileSystem.deleteAsync(s.localMusicUri, { idempotent: true });
              }
            }
            const remainingLibrary = localLibrary.filter((s: any) => !uriSet.has(s.localMusicUri));
            const updatedPlaylists = localPlaylists.map((pl: any) =>
              pl.isAll || !pl.music
                ? pl
                : { ...pl, music: pl.music.filter((m: string) => !targetFnameSet.has(m.split(/[\\/]/).pop())) }
            );
            await AsyncStorage.setItem('local_library', JSON.stringify(remainingLibrary));
            await AsyncStorage.setItem('local_playlists', JSON.stringify(updatedPlaylists));
            if (setLocalLibrary) setLocalLibrary(remainingLibrary);
            if (setLocalPlaylists) setLocalPlaylists(updatedPlaylists);
            if (currentPlaylist && !currentPlaylist.isAll) {
              const updatedCurrent = updatedPlaylists.find((p: any) => p.id === currentPlaylist.id);
              if (updatedCurrent) setCurrentPlaylist(updatedCurrent);
            }
            setSongListSelectionResetTrigger(prev => prev + 1);
            syncMusicAndPlaylistsToCloud();
          } catch (e: any) { showNativeAlert(t('alert_timer_error_title', language), e.message); }
        }}
      ]
    );
  };

  const openEditSongModal = (song: any) => {
    setEditingSong(song);
    setEditTitle(song.title || '');
    setEditArtist(song.artist || '');
    setEditAlbum(song.album || '');
    setEditTrack(song.track ? String(song.track) : '');
    setEditDisc(song.disc ? String(song.disc) : '');
    setEditYear(song.year ? String(song.year) : '');
    setEditIsrc(song.isrc || '');
    setEditCustomEq(normalizeCustomEqualizer(song?.customEqualizer) || null);
    setEditLyric(song.lyric || '');
  };

  const saveEditedSong = async () => {
    if (!editingSong) return;
    try {
      const updatedLibrary = localLibrary.map((s: any) => s.localMusicUri === editingSong.localMusicUri ? {
        ...s,
        title: editTitle.trim() || 'Untitled',
        artist: editArtist.trim() || 'Unknown Artist',
        album: editAlbum.trim() || 'Unknown Album',
        track: editTrack.trim() ? parseInt(editTrack.trim(), 10) : undefined,
        disc: editDisc.trim() ? parseInt(editDisc.trim(), 10) : undefined,
        year: editYear.trim() ? parseInt(editYear.trim(), 10) : undefined,
        isrc: normalizeISRC(editIsrc),
        customEqualizer: normalizeCustomEqualizer(editCustomEq),
        lyric: editLyric,
      } : s);
      await AsyncStorage.setItem('local_library', JSON.stringify(updatedLibrary));
      if (setLocalLibrary) setLocalLibrary(updatedLibrary);
      notifySongLibraryUpdated(updatedLibrary);
      setEditingSong(null);
      syncMusicAndPlaylistsToCloud();
      setTimeout(() => {
        showNativeAlert(t('confirm', language), t('song_info_saved_alert', language));
      }, 100);
    } catch (e: any) {
      showNativeAlert(t('alert_timer_error_title', language), e?.message || 'Error');
    }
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
    const baseStack = isTabletSplit ? [tabletSection] : navStack;
    const nextStack = [...baseStack, view];
    const next = nextStack.length - 1;
    setNavStack(nextStack);
    Animated.spring(navAnim, { toValue: next, useNativeDriver: true, stiffness: 300, damping: 30, mass: 0.8, overshootClamping: true }).start(() => { isNavAnimating.current = false; });
  };

  const selectTabletSection = (sec: 'HOME' | 'PLAYLISTS' | 'ALBUMS' | 'ARTISTS') => {
    if (isNavAnimating.current) return;
    setTabletSection(sec);
    panX.setValue(0);
    setSearchQuery('');
    setIsSearching(false);
    setSongListSelectionResetTrigger(prev => prev + 1);
    setNavStack([sec]);
    navAnim.setValue(0);
  };

  const popView = () => {
    const minLen = isTabletSplit ? 1 : 1;
    if (isNavAnimating.current || navStack.length <= minLen) return;
    isNavAnimating.current = true;
    panX.setValue(0); setSearchQuery(''); setIsSearching(false); Keyboard.dismiss();
    setSongListSelectionResetTrigger(prev => prev + 1);
    const prev = navStack.length - 2;
    Animated.spring(navAnim, { toValue: prev, useNativeDriver: true, stiffness: 300, damping: 30, mass: 0.8, overshootClamping: true }).start(() => {
      setNavStack(navStack.slice(0, -1));
      isNavAnimating.current = false;
    });
  };

  const openCollectionSongList = (category: 'PLAYLISTS' | 'ALBUMS' | 'ARTISTS', type: 'PLAYLIST' | 'ALBUM' | 'ARTIST', data: any) => {
    setCurrentSelectionType(type);
    if (type === 'PLAYLIST') {
      setCurrentPlaylist(data);
    } else if (type === 'ALBUM') {
      setCurrentAlbum(data);
    } else if (type === 'ARTIST') {
      setCurrentArtist(data);
    }

    if (isTabletSplit) {
      setTabletSection(category);
      setNavStack([category, 'SONG_LIST']);
      navAnim.setValue(1);
    } else {
      setNavStack(['MENU', category, 'SONG_LIST']);
      Animated.spring(navAnim, { toValue: 2, useNativeDriver: true, stiffness: 300, damping: 30, mass: 0.8, overshootClamping: true }).start();
    }
  };

  useEffect(() => {
    if (libraryNavigateTarget && libraryNavigateTarget.timestamp) {
      const { category, type, data } = libraryNavigateTarget;
      openCollectionSongList(category, type, data);
    }
  }, [libraryNavigateTarget]);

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
        Keyboard.dismiss(); setSearchQuery(''); setIsSearching(false);
        setSongListSelectionResetTrigger(prev => prev + 1);
        Animated.timing(panX, { toValue: detailPaneWidth, duration: 250, easing: Easing.out(Easing.poly(4)), useNativeDriver: true }).start(() => {
          const nextStack = navStack.slice(0, -1);
          setNavStack(nextStack); panX.setValue(0); navAnim.setValue(nextStack.length - 1);
          isNavAnimating.current = false;
        });
      } else {
        Animated.spring(panX, { toValue: 0, useNativeDriver: true, stiffness: 300, damping: 30, mass: 0.8, overshootClamping: true }).start();
      }
    }
  };

  const handlePressIn = () => { Animated.spring(backButtonScale, { toValue: 1.85, useNativeDriver: true, bounciness: 15, speed: 20 }).start(); };
  const handlePressOut = () => { Animated.spring(backButtonScale, { toValue: 1, useNativeDriver: true, bounciness: 15, speed: 20 }).start(); };

  const renderBackButton = (onPress: () => void) => {
    if (Platform.OS === 'ios' && isLiquidGlassAvailable()) {
      const swiftUIColor = toSwiftUIColor(themeColor);
      return (
        <SwiftUIHost matchContents colorScheme={isDark ? 'dark' : 'light'}>
          <SwiftUIButton
            label={t('back', language)}
            systemImage="chevron.backward"
            onPress={onPress}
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
      <TouchableWithoutFeedback onPressIn={handlePressIn} onPressOut={handlePressOut} onPress={onPress}>
        <Animated.View style={{ transform: [{ scale: backButtonScale }] }}>
          <View style={[styles.liquidGlassBackButton, { backgroundColor: isDark ? 'rgba(30,30,30,0.5)' : 'rgba(255,255,255,0.5)', borderColor: isDark ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.7)' }]}>
            <BlurView intensity={isDark ? 60 : 85} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
            <Ionicons name="chevron-back" size={24} color={themeColor} style={{ marginLeft: -2 }} />
          </View>
        </Animated.View>
      </TouchableWithoutFeedback>
    );
  };

  const renderHeader = (title: string, rightElement?: React.ReactNode, hideTitle?: boolean) => {
    const showBack = isTabletSplit ? navStack.length > 1 : navStack.length > 1;
    return (
      <View
        pointerEvents="box-none"
        style={[
          styles.navHeader,
          {
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            zIndex: 20,
            backgroundColor: 'transparent',
            paddingTop: (insets?.top || 0) + padTopOffset,
            height: 44 + (insets?.top || 0) + padTopOffset,
            paddingLeft: isTabletSplit ? 16 : (isLandscape ? Math.max(insets?.left || 0, 15) : 15),
            paddingRight: (isTabletSplit || isLandscape) ? Math.max(insets?.right || 0, 15) : 15,
          },
        ]}
      >
        <View pointerEvents="box-none" style={[styles.navHeaderLeft, { backgroundColor: 'transparent' }]}>
          {showBack && (
            renderBackButton(popView)
          )}
        </View>
        <View
          pointerEvents="none"
          style={{
            flex: 1,
            minWidth: 0,
            justifyContent: 'center',
            alignItems: 'center',
            backgroundColor: 'transparent',
            paddingHorizontal: 4,
            opacity: hideTitle ? 0 : 1,
          }}
        >
          <Text
            style={[styles.navHeaderTitle, { color: dynamicStyles.text, backgroundColor: 'transparent', flex: 0 }]}
            numberOfLines={1}
          >
            {title}
          </Text>
        </View>
        <View
          pointerEvents="box-none"
          style={[
            styles.navHeaderRight,
            { width: undefined, minWidth: 60, alignItems: 'flex-end', justifyContent: 'center', backgroundColor: 'transparent' },
          ]}
        >
          {rightElement}
        </View>
      </View>
    );
  };

  const renderFloatingBackButton = () => (
    <View style={{ 
      position: 'absolute', 
      top: (insets?.top || 0) + (isPad ? 22 : 12), 
      left: isTabletSplit ? 16 : (isLandscape ? Math.max(insets?.left || 0, 16) : 16), 
      zIndex: 30 
    }}>
      {renderBackButton(popView)}
    </View>
  );

  let songs: any[] = [];
  let heroArtSource: any = DEFAULT_ICON;
  let heroTitle = "";

  let collectionContext: PlayCollectionContext | null = null;

  if (currentSelectionType === 'PLAYLIST') {
    songs = getPlaylistSongs(currentPlaylist, localLibrary);
    heroArtSource = getPlaylistFirstArt(currentPlaylist, localLibrary);
    heroTitle = currentPlaylist?.playlistName || '';
    collectionContext = {
      type: 'PLAYLIST',
      playlistID: currentPlaylist?.id || 'all_songs',
      playlistName: currentPlaylist?.playlistName || 'Playlist',
    };
  } else if (currentSelectionType === 'ALBUM') {
    const matchedWithArtist = localLibrary.filter((s: any) => s.album === currentAlbum?.album && (!currentAlbum?.artist || s.artist === currentAlbum?.artist));
    songs = (matchedWithArtist.length > 0 ? matchedWithArtist : localLibrary.filter((s: any) => s.album === currentAlbum?.album)).sort((a: any, b: any) => (a.track || 0) - (b.track || 0));
    heroArtSource = currentAlbum?.coverArt ? { uri: currentAlbum.coverArt } : DEFAULT_ICON;
    heroTitle = currentAlbum?.album || '';
    collectionContext = {
      type: 'ALBUM',
      playlistID: 'album',
      playlistName: currentAlbum?.album || 'Album',
    };
  } else if (currentSelectionType === 'ARTIST') {
    songs = localLibrary.filter((s: any) => s.artist === currentArtist).sort((a: any, b: any) => (a.title || '').localeCompare(b.title || '', 'ja'));
    heroArtSource = songs.length > 0 && songs[0].localImageUri ? { uri: songs[0].localImageUri } : DEFAULT_ICON;
    heroTitle = currentArtist || '';
    collectionContext = {
      type: 'ARTIST',
      playlistID: 'artist',
      playlistName: currentArtist || 'Artist',
    };
  }

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    songs = songs.filter((song: any) => song.title?.toLowerCase().includes(q) || song.artist?.toLowerCase().includes(q) || song.album?.toLowerCase().includes(q));
  }

  const isInPlaylistSongList = isTabletSplit
    ? (navStack.length > 1 && navStack[1] === 'SONG_LIST' && currentSelectionType === 'PLAYLIST')
    : (navStack.length > 2 && currentSelectionType === 'PLAYLIST');

  const canSwipeBack = isTabletSplit ? navStack.length > 1 : navStack.length > 1;

  const renderTabletDetailContent = () => {
    if (tabletSection === 'HOME') {
      return (
        <LibraryTabletHomeView
          dynamicStyles={dynamicStyles}
          themeColor={themeColor}
          safePadding={safePadding}
          renderHeader={renderHeader}
          recentlyPlayedSongs={recentlyPlayedSongs}
          recentlyPlayedCollections={recentlyPlayedCollections}
          localLibrary={localLibrary}
          startQueue={startQueue}
          saveCollectionToHistory={saveCollectionToHistory}
          language={language}
        />
      );
    }

    const currentCategory = tabletSection;

    return (
      <View style={{ flex: 1, backgroundColor: libraryBgColor }}>
        {/* レイヤー0: カテゴリ一覧 */}
        <Animated.View style={[
          StyleSheet.absoluteFill,
          { zIndex: 1, backgroundColor: libraryBgColor, transform: [{ translateX: navStack.length > 1 ? layer1Translate : 0 }] }
        ]}>
          <LibraryCategoryView 
            category={currentCategory} dynamicStyles={dynamicStyles} themeColor={themeColor} safePadding={safePadding} insets={insets}
            localPlaylists={localPlaylists} setLocalPlaylists={setLocalPlaylists} albumsList={albumsList} artistsList={artistsList} localLibrary={localLibrary}
            allSongsCoverUri={allSongsCoverUri}
            showPlaylistTypeIcon={showPlaylistTypeIcon} setCurrentSelectionType={setCurrentSelectionType} setCurrentPlaylist={setCurrentPlaylist}
            setCurrentAlbum={setCurrentAlbum} setCurrentArtist={setCurrentArtist} pushView={pushView} renderHeader={renderHeader} isDark={isDark}
            language={language}
            playlistMenuActions={playlistMenuActions}
            activeMorphRowKey={activeMorphPlaylistKey}
            onOpenPlaylistRowActionSheet={openPlaylistRowActionSheet}
            pinnedPlaylists={pinnedPlaylists}
            pinnedAlbums={pinnedAlbums}
            pinnedArtists={pinnedArtists}
            onTogglePinPlaylist={togglePinPlaylist}
            onTogglePinAlbum={togglePinAlbum}
            onTogglePinArtist={togglePinArtist}
            onUnpinAllInCategory={handleUnpinAllInCategory}
            paneWidth={detailPaneWidth}
            isTabletSplit={true}
          />
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: navStack.length > 1 ? layer1Darken : 0 }]} />
        </Animated.View>

        {/* レイヤー1: 楽曲一覧 */}
        {navStack.length > 1 && (
          <Animated.View style={[
            StyleSheet.absoluteFill,
            layerBorderStyle,
            { zIndex: 2, backgroundColor: libraryBgColor, transform: [{ translateX: layer2Translate }] }
          ]}>
            <LibrarySongListView 
              dynamicStyles={dynamicStyles} themeColor={themeColor} isDark={isDark} isLandscape={isLandscape} height={height} insets={insets}
              songs={songs} heroArtSource={heroArtSource} heroTitle={heroTitle} hasBlurBackground={heroArtSource !== DEFAULT_ICON}
              currentSelectionType={currentSelectionType} currentPlaylist={currentPlaylist} showPlaylistTypeIcon={showPlaylistTypeIcon}
              searchQuery={searchQuery} setSearchQuery={setSearchQuery} isSearching={isSearching} setIsSearching={setIsSearching}
              startQueue={startQueue} 
              collectionContext={collectionContext}
              onPlayCollectionPress={(s: any[], sh: boolean) => {
                let item: any;
                if (currentSelectionType === 'PLAYLIST') item = { type: 'PLAYLIST', data: currentPlaylist, id: currentPlaylist.id, art: getPlaylistFirstArt(currentPlaylist, localLibrary) };
                else if (currentSelectionType === 'ALBUM') item = { type: 'ALBUM', data: currentAlbum, id: `${currentAlbum.album}:::${currentAlbum.artist}`, art: currentAlbum.coverArt ? { uri: currentAlbum.coverArt } : DEFAULT_ICON };
                else if (currentSelectionType === 'ARTIST') item = { type: 'ARTIST', data: artistsList.find((a: any) => a.artistName === currentArtist), id: currentArtist, art: songs.length > 0 && songs[0].localImageUri ? { uri: songs[0].localImageUri } : DEFAULT_ICON };
                
                if (s && s.length > 0 && item) {
                  saveCollectionToHistory(item);
                }
                startQueue(s, undefined, sh, collectionContext);
              }}
              openActionSheet={openActionSheet} renderFloatingBackButton={renderFloatingBackButton}
              flatListRefPortrait={flatListRefPortrait} flatListRefLandscape={flatListRefLandscape}
              AnimatedMenuButton={AnimatedMenuButton}
              language={language}
              playlistMenuActions={playlistMenuActions}
              onOpenPlaylistRowActionSheet={openPlaylistRowActionSheet}
              isCurrentPlaylistPinned={
                currentSelectionType === 'PLAYLIST' &&
                !!currentPlaylist &&
                !currentPlaylist.isAll &&
                pinnedPlaylists.includes(currentPlaylist.id)
              }
              onTogglePinPlaylist={togglePinPlaylist}
              localPlaylists={localPlaylists}
              localLibrary={localLibrary}
              allSongsCoverUri={allSongsCoverUri}
              selectionStartTrigger={songListSelectionStartTrigger}
              selectionResetTrigger={songListSelectionResetTrigger}
              paneWidth={detailPaneWidth}
              isTabletSplit={true}
              songRowActions={{
                onAddToPlaylist: (s: any) => setAddToPlaylistSongs([s]),
                onAddToSinglePlaylist: (s: any, plId: string) => { void handleAddSongsToSinglePlaylist([s], plId); },
                onAddMultipleToPlaylist: (arr: any[]) => setAddToPlaylistSongs(arr),
                onAddMultipleToSinglePlaylist: (arr: any[], plId: string) => { void handleAddSongsToSinglePlaylist(arr, plId); },
                onEditSong: (s: any) => openEditSongModal(s),
                onViewInfo: (s: any) => setSongInfoModalTarget(s),
                onRemoveFromPlaylist: (s: any) => handleRemoveSongsFromCurrentPlaylist([s]),
                onRemoveMultipleFromPlaylist: (arr: any[]) => handleRemoveSongsFromCurrentPlaylist(arr),
                onDeletePermanently: (s: any) => handleDeleteSongsPermanently([s]),
                onDeleteMultiplePermanently: (arr: any[]) => handleDeleteSongsPermanently(arr),
              }}
              activeMorphSongKey={activeMorphSongKey}
              onOpenSongRowActionSheet={openSongRowActionSheet}
            />
          </Animated.View>
        )}
      </View>
    );
  };

  if (isTabletSplit) {
    return (
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: libraryBgColor }}>
        <View style={{ position: 'absolute', top: -100, bottom: -100, left: -100, right: -100, backgroundColor: libraryBgColor, zIndex: -1 }} />

        <View style={{ flex: 1, flexDirection: 'row' }}>
          {/* 左ペイン：サイドバー（ホーム・プレイリスト・アルバム・アーティスト ＋ 右上 Chordia Relay） */}
          <View style={{
            width: leftPaneTotalWidth,
            borderRightWidth: StyleSheet.hairlineWidth,
            borderRightColor: dynamicStyles.border,
            backgroundColor: libraryBgColor,
          }}>
            <LibraryTabletSidebar
              dynamicStyles={dynamicStyles}
              themeColor={themeColor}
              insets={insets}
              safePadding={leftSafePadding}
              activeSection={tabletSection}
              onSelectSection={selectTabletSection}
              localLibrary={localLibrary}
              localPlaylists={localPlaylists}
              startQueue={startQueue}
              openCollectionSongList={openCollectionSongList}
              showToast={showToast}
              language={language}
            />
          </View>

          {/* 右ペイン：ホーム または カテゴリ一覧／楽曲一覧 */}
          <PanGestureHandler
            activeOffsetX={[-500, 10]}
            failOffsetY={[-15, 15]}
            enabled={canSwipeBack && tabletSection !== 'HOME'}
            onGestureEvent={onGestureEvent}
            onHandlerStateChange={onHandlerStateChange}
          >
            <View style={{ flex: 1, overflow: 'hidden', backgroundColor: libraryBgColor }}>
              {renderTabletDetailContent()}
            </View>
          </PanGestureHandler>
        </View>

        {/* 楽曲用モーダル群 */}
        <LibraryModals 
          dynamicStyles={dynamicStyles} themeColor={themeColor} textColor={contrastTextColor} isDark={isDark} isLandscape={isLandscape} width={detailPaneWidth} insets={insets}
          actionSheetSong={actionSheetSong} closeActionSheet={closeActionSheet} sheetAnim={sheetAnim}
          currentSelectionType={currentSelectionType} currentPlaylist={currentPlaylist}
          handleRemoveFromCurrentPlaylist={(s: any) => handleRemoveSongsFromCurrentPlaylist([s])}
          handleDeleteSongPermanently={(s: any) => handleDeleteSongsPermanently([s])}
          songInfoModalTarget={songInfoModalTarget} setSongInfoModalTarget={setSongInfoModalTarget}
          addToPlaylistSong={addToPlaylistSongs} closeAddToPlaylistModal={closeAddToPlaylistModal} availablePlaylistsForSong={availablePlaylistsForSong}
          selectedPlaylistsForAdd={selectedPlaylistsForAdd} setSelectedPlaylistsForAdd={setSelectedPlaylistsForAdd} handleAddSongToPlaylists={handleAddSongToPlaylists}
          editingSong={editingSong} setEditingSong={setEditingSong} editTitle={editTitle} setEditTitle={setEditTitle} editArtist={editArtist} setEditArtist={setEditArtist}
          editAlbum={editAlbum} setEditAlbum={setEditAlbum} editTrack={editTrack} setEditTrack={setEditTrack} editDisc={editDisc} setEditDisc={setEditDisc}
          editYear={editYear} setEditYear={setEditYear} editIsrc={editIsrc} setEditIsrc={setEditIsrc} editCustomEq={editCustomEq} setEditCustomEq={setEditCustomEq}
          editLyric={editLyric} setEditLyric={setEditLyric} saveEditedSong={saveEditedSong}
          openEditSongModal={openEditSongModal}
          setAddToPlaylistSong={(val: any) => setAddToPlaylistSongs(Array.isArray(val) ? val : (val ? [val] : []))}
          setSongInfoModalTargetSongs={setSongInfoModalTarget}
          showPlaylistTypeIcon={showPlaylistTypeIcon} localLibrary={localLibrary} AnimatedCancelButton={AnimatedCancelButton}
          language={language}
        />

        {/* 楽曲長押しモーフモーダル */}
        <SongRowActionModal
          target={songRowActionTarget}
          originLayout={songRowActionOriginRef.current}
          morphProgress={songMorphProgress}
          onClose={closeSongRowActionSheet}
          onPlay={(song) => startQueue(songs, song, undefined, collectionContext)}
          onAddToPlaylist={(song) => setAddToPlaylistSongs([song])}
          onEditSong={(song) => openEditSongModal(song)}
          onViewInfo={(song) => setSongInfoModalTarget(song)}
          onRemoveFromPlaylist={(song) => handleRemoveSongsFromCurrentPlaylist([song])}
          onDeletePermanently={(song) => handleDeleteSongsPermanently([song])}
          showRemoveFromPlaylist={currentSelectionType === 'PLAYLIST' && !currentPlaylist?.isAll}
          dynamicStyles={dynamicStyles}
          themeColor={themeColor}
          isDark={isDark}
          isLandscape={isLandscape}
          menuTopOffset={menuTopOffset}
          width={detailPaneWidth}
          height={height}
          insets={insets}
          language={language}
        />

        {/* プレイリスト行長押しモーフモーダル */}
        <PlaylistRowActionModal 
          target={playlistRowActionTarget}
          isPinned={
            !!playlistRowActionTarget &&
            !playlistRowActionTarget.isAll &&
            pinnedPlaylists.includes(playlistRowActionTarget.id)
          }
          onSelectSongs={
            isInPlaylistSongList
              ? () => setSongListSelectionStartTrigger(prev => prev + 1)
              : undefined
          }
          onTogglePin={(pl) => togglePinPlaylist(pl.id)}
          originLayout={playlistRowActionOriginRef.current}
          morphProgress={playlistMorphProgress}
          onClose={closePlaylistRowActionSheet}
          onOpen={(pl) => {
            setCurrentSelectionType('PLAYLIST');
            setCurrentPlaylist(pl);
            pushView('SONG_LIST');
          }}
          onRename={playlistMenuActions.onRename}
          onChangeCover={playlistMenuActions.onChangeCover}
          onEditRules={playlistMenuActions.onEditRules}
          onConvertToNormal={playlistMenuActions.onConvertToNormal}
          onEditSongs={playlistMenuActions.onEditSongs}
          onDuplicate={playlistMenuActions.onDuplicate}
          onDelete={playlistMenuActions.onDelete}
          localLibrary={localLibrary}
          dynamicStyles={dynamicStyles}
          themeColor={themeColor}
          isDark={isDark}
          isLandscape={isLandscape}
          menuTopOffset={menuTopOffset}
          width={detailPaneWidth}
          height={height}
          insets={insets}
          language={language}
        />

        {/* プレイリスト カバー画像選択モーダル */}
        <PlaylistCoverModals 
          coverPickerTarget={coverPickerTarget}
          onCloseCoverPicker={() => setCoverPickerTarget(null)}
          songCoverPickerTarget={songCoverPickerTarget}
          onCloseSongCoverPicker={() => setSongCoverPickerTarget(null)}
          onOpenSongCoverPicker={(pl) => setSongCoverPickerTarget(pl)}
          onPickFromLibrary={pickFromLibrary}
          onPickFromCamera={pickFromCamera}
          onPickFromDocuments={pickFromDocuments}
          onApplyCover={applyCoverImage}
          allSongsCoverUri={allSongsCoverUri}
          localLibrary={localLibrary}
          dynamicStyles={dynamicStyles}
          themeColor={themeColor}
          isDark={isDark}
          insets={insets}
          language={language}
        />

        {/* プレイリスト 新規作成・曲編集・リネームモーダル */}
        <PlaylistEditModals 
          headerMenuVisible={headerMenuVisible}
          headerMenuCategory={tabletSection === 'HOME' ? 'PLAYLISTS' : tabletSection}
          hasPinnedInCategory={
            tabletSection === 'ALBUMS'
              ? pinnedAlbums.length > 0
              : tabletSection === 'ARTISTS'
                ? pinnedArtists.length > 0
                : pinnedPlaylists.length > 0
          }
          onCloseHeaderMenu={() => setHeaderMenuVisible(false)}
          onOpenCreatePlaylistName={playlistMenuActions.onOpenCreatePlaylistName}
          onOpenCreateSmartPlaylist={playlistMenuActions.onOpenCreateSmartPlaylist}
          onUnpinAllInCategory={() => handleUnpinAllInCategory(tabletSection === 'HOME' ? 'PLAYLISTS' : tabletSection)}

          createNameModalVisible={createNameModalVisible}
          createNameMode={createNameMode}
          newPlaylistName={newPlaylistName}
          setNewPlaylistName={setNewPlaylistName}
          onCloseCreateNameModal={() => setCreateNameModalVisible(false)}
          onProceedToSongSelection={() => {
            if (!newPlaylistName.trim()) { showNativeAlert(t('alert_timer_error_title', language), t('new_playlist_modal_desc', language)); return; }
            setCreateNameModalVisible(false);
            if (createNameMode === 'smart') {
              setSmartEditorConfig({
                visible: true,
                mode: 'CREATE',
                targetPlaylist: null,
                initialName: newPlaylistName.trim(),
              });
            } else {
              setSelectedSongFilenames(new Set());
              setSongSearchQuery('');
              setSelectSongsModalVisible(true);
            }
          }}

          selectSongsModalVisible={selectSongsModalVisible}
          filteredSongsForCreate={filteredSongsForCreate}
          selectedSongFilenames={selectedSongFilenames}
          setSelectedSongFilenames={setSelectedSongFilenames}
          songSearchQuery={songSearchQuery}
          setSongSearchQuery={setSongSearchQuery}
          onCloseSelectSongsModal={() => setSelectSongsModalVisible(false)}
          onCreatePlaylistSave={handleCreatePlaylistSave}

          editSongsTargetPl={editSongsTargetPl}
          filteredSongsForEdit={filteredSongsForEdit}
          editSongsSelectedFilenames={editSongsSelectedFilenames}
          setEditSongsSelectedFilenames={setEditSongsSelectedFilenames}
          editSongsSearchQuery={editSongsSearchQuery}
          setEditSongsSearchQuery={setEditSongsSearchQuery}
          onCloseEditSongsModal={() => setEditSongsTargetPl(null)}
          onSaveEditPlaylistSongs={handleSaveEditPlaylistSongs}

          renameTarget={renameTarget}
          renameInput={renameInput}
          setRenameInput={setRenameInput}
          onCloseRenameModal={() => setRenameTarget(null)}
          onSaveRename={handleSaveRename}

          dynamicStyles={dynamicStyles}
          themeColor={themeColor}
          isDark={isDark}
          isLandscape={isLandscape}
          width={detailPaneWidth}
          insets={insets}
          language={language}
        />

        {/* スマートプレイリスト編集モーダル */}
        <SmartPlaylistEditorModal 
          visible={smartEditorConfig.visible}
          mode={smartEditorConfig.mode}
          initialPlaylist={smartEditorConfig.targetPlaylist}
          initialName={smartEditorConfig.initialName}
          onClose={() => setSmartEditorConfig({ visible: false, mode: 'CREATE', targetPlaylist: null, initialName: '' })}
          onSave={handleSaveSmartPlaylist}
          dynamicStyles={dynamicStyles}
          themeColor={themeColor}
          isDark={isDark}
          insets={insets}
          language={language}
        />
      </GestureHandlerRootView>
    );
  }

  // スマホ（または小画面）用 1 ペイン表示
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: libraryBgColor }}>
      <View style={{ position: 'absolute', top: -100, bottom: -100, left: -100, right: -100, backgroundColor: libraryBgColor, zIndex: -1 }} />

      <PanGestureHandler activeOffsetX={[-500, 10]} failOffsetY={[-15, 15]} enabled={canSwipeBack} onGestureEvent={onGestureEvent} onHandlerStateChange={onHandlerStateChange}>
        <View style={{ flex: 1 }}>
          <Animated.View style={[StyleSheet.absoluteFill, { zIndex: 1, backgroundColor: libraryBgColor, transform: [{ translateX: layer1Translate }] }]}>
            <LibraryMenuView 
              dynamicStyles={dynamicStyles} themeColor={themeColor} insets={insets} isLandscape={isLandscape} safePadding={safePadding}
              pushView={pushView} recentlyPlayedSongs={recentlyPlayedSongs} recentlyPlayedCollections={recentlyPlayedCollections}
              localLibrary={localLibrary} localPlaylists={localPlaylists} startQueue={startQueue} saveCollectionToHistory={saveCollectionToHistory}
              openCollectionSongList={openCollectionSongList} showToast={showToast}
              language={language}
            />
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: layer1Darken }]} />
          </Animated.View>

          {navStack.length > 1 && (
            <Animated.View style={[StyleSheet.absoluteFill, layerBorderStyle, { zIndex: 2, backgroundColor: libraryBgColor, transform: [{ translateX: layer2Translate }] }]}>
              <LibraryCategoryView 
                category={navStack[1]} dynamicStyles={dynamicStyles} themeColor={themeColor} safePadding={safePadding} insets={insets}
                localPlaylists={localPlaylists} setLocalPlaylists={setLocalPlaylists} albumsList={albumsList} artistsList={artistsList} localLibrary={localLibrary}
                allSongsCoverUri={allSongsCoverUri}
                showPlaylistTypeIcon={showPlaylistTypeIcon} setCurrentSelectionType={setCurrentSelectionType} setCurrentPlaylist={setCurrentPlaylist}
                setCurrentAlbum={setCurrentAlbum} setCurrentArtist={setCurrentArtist} pushView={pushView} renderHeader={renderHeader} isDark={isDark}
                language={language}
                playlistMenuActions={playlistMenuActions}
                activeMorphRowKey={activeMorphPlaylistKey}
                onOpenPlaylistRowActionSheet={openPlaylistRowActionSheet}
                pinnedPlaylists={pinnedPlaylists}
                pinnedAlbums={pinnedAlbums}
                pinnedArtists={pinnedArtists}
                onTogglePinPlaylist={togglePinPlaylist}
                onTogglePinAlbum={togglePinAlbum}
                onTogglePinArtist={togglePinArtist}
                onUnpinAllInCategory={handleUnpinAllInCategory}
                paneWidth={width}
                isTabletSplit={false}
              />
              <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: layer2Darken }]} />
            </Animated.View>
          )}

          {navStack.length > 2 && (
            <Animated.View style={[StyleSheet.absoluteFill, layerBorderStyle, { zIndex: 3, backgroundColor: libraryBgColor, transform: [{ translateX: layer3Translate }] }]}>
              <LibrarySongListView 
                dynamicStyles={dynamicStyles} themeColor={themeColor} isDark={isDark} isLandscape={isLandscape} height={height} insets={insets}
                songs={songs} heroArtSource={heroArtSource} heroTitle={heroTitle} hasBlurBackground={heroArtSource !== DEFAULT_ICON}
                currentSelectionType={currentSelectionType} currentPlaylist={currentPlaylist} showPlaylistTypeIcon={showPlaylistTypeIcon}
                searchQuery={searchQuery} setSearchQuery={setSearchQuery} isSearching={isSearching} setIsSearching={setIsSearching}
                startQueue={startQueue} 
                collectionContext={collectionContext}
                onPlayCollectionPress={(s: any[], sh: boolean) => {
                  let item: any;
                  if (currentSelectionType === 'PLAYLIST') item = { type: 'PLAYLIST', data: currentPlaylist, id: currentPlaylist.id, art: getPlaylistFirstArt(currentPlaylist, localLibrary) };
                  else if (currentSelectionType === 'ALBUM') item = { type: 'ALBUM', data: currentAlbum, id: `${currentAlbum.album}:::${currentAlbum.artist}`, art: currentAlbum.coverArt ? { uri: currentAlbum.coverArt } : DEFAULT_ICON };
                  else if (currentSelectionType === 'ARTIST') item = { type: 'ARTIST', data: artistsList.find((a: any) => a.artistName === currentArtist), id: currentArtist, art: songs.length > 0 && songs[0].localImageUri ? { uri: songs[0].localImageUri } : DEFAULT_ICON };
                  
                  if (s && s.length > 0 && item) {
                    saveCollectionToHistory(item);
                  }
                  startQueue(s, undefined, sh, collectionContext);
                }}
                openActionSheet={openActionSheet} renderFloatingBackButton={renderFloatingBackButton}
                flatListRefPortrait={flatListRefPortrait} flatListRefLandscape={flatListRefLandscape}
                AnimatedMenuButton={AnimatedMenuButton}
                language={language}
                playlistMenuActions={playlistMenuActions}
                onOpenPlaylistRowActionSheet={openPlaylistRowActionSheet}
                isCurrentPlaylistPinned={
                  currentSelectionType === 'PLAYLIST' &&
                  !!currentPlaylist &&
                  !currentPlaylist.isAll &&
                  pinnedPlaylists.includes(currentPlaylist.id)
                }
                onTogglePinPlaylist={togglePinPlaylist}
                localPlaylists={localPlaylists}
                localLibrary={localLibrary}
                allSongsCoverUri={allSongsCoverUri}
                selectionStartTrigger={songListSelectionStartTrigger}
                selectionResetTrigger={songListSelectionResetTrigger}
                paneWidth={width}
                isTabletSplit={false}
                songRowActions={{
                  onAddToPlaylist: (s: any) => setAddToPlaylistSongs([s]),
                  onAddToSinglePlaylist: (s: any, plId: string) => { void handleAddSongsToSinglePlaylist([s], plId); },
                  onAddMultipleToPlaylist: (arr: any[]) => setAddToPlaylistSongs(arr),
                  onAddMultipleToSinglePlaylist: (arr: any[], plId: string) => { void handleAddSongsToSinglePlaylist(arr, plId); },
                  onEditSong: (s: any) => openEditSongModal(s),
                  onViewInfo: (s: any) => setSongInfoModalTarget(s),
                  onRemoveFromPlaylist: (s: any) => handleRemoveSongsFromCurrentPlaylist([s]),
                  onRemoveMultipleFromPlaylist: (arr: any[]) => handleRemoveSongsFromCurrentPlaylist(arr),
                  onDeletePermanently: (s: any) => handleDeleteSongsPermanently([s]),
                  onDeleteMultiplePermanently: (arr: any[]) => handleDeleteSongsPermanently(arr),
                }}
                activeMorphSongKey={activeMorphSongKey}
                onOpenSongRowActionSheet={openSongRowActionSheet}
              />
            </Animated.View>
          )}
        </View>
      </PanGestureHandler>

      {/* 楽曲用モーダル群 */}
      <LibraryModals 
        dynamicStyles={dynamicStyles} themeColor={themeColor} textColor={contrastTextColor} isDark={isDark} isLandscape={isLandscape} width={width} insets={insets}
        actionSheetSong={actionSheetSong} closeActionSheet={closeActionSheet} sheetAnim={sheetAnim}
        currentSelectionType={currentSelectionType} currentPlaylist={currentPlaylist}
        handleRemoveFromCurrentPlaylist={(s: any) => handleRemoveSongsFromCurrentPlaylist([s])}
        handleDeleteSongPermanently={(s: any) => handleDeleteSongsPermanently([s])}
        songInfoModalTarget={songInfoModalTarget} setSongInfoModalTarget={setSongInfoModalTarget}
        addToPlaylistSong={addToPlaylistSongs} closeAddToPlaylistModal={closeAddToPlaylistModal} availablePlaylistsForSong={availablePlaylistsForSong}
        selectedPlaylistsForAdd={selectedPlaylistsForAdd} setSelectedPlaylistsForAdd={setSelectedPlaylistsForAdd} handleAddSongToPlaylists={handleAddSongToPlaylists}
        editingSong={editingSong} setEditingSong={setEditingSong} editTitle={editTitle} setEditTitle={setEditTitle} editArtist={editArtist} setEditArtist={setEditArtist}
        editAlbum={editAlbum} setEditAlbum={setEditAlbum} editTrack={editTrack} setEditTrack={setEditTrack} editDisc={editDisc} setEditDisc={setEditDisc}
        editYear={editYear} setEditYear={setEditYear} editIsrc={editIsrc} setEditIsrc={setEditIsrc} editCustomEq={editCustomEq} setEditCustomEq={setEditCustomEq}
        editLyric={editLyric} setEditLyric={setEditLyric} saveEditedSong={saveEditedSong}
        openEditSongModal={openEditSongModal}
        setAddToPlaylistSong={(val: any) => setAddToPlaylistSongs(Array.isArray(val) ? val : (val ? [val] : []))}
        setSongInfoModalTargetSongs={setSongInfoModalTarget}
        showPlaylistTypeIcon={showPlaylistTypeIcon} localLibrary={localLibrary} AnimatedCancelButton={AnimatedCancelButton}
        language={language}
      />

      {/* 楽曲長押しモーフモーダル */}
      <SongRowActionModal
        target={songRowActionTarget}
        originLayout={songRowActionOriginRef.current}
        morphProgress={songMorphProgress}
        onClose={closeSongRowActionSheet}
        onPlay={(song) => startQueue(songs, song, undefined, collectionContext)}
        onAddToPlaylist={(song) => setAddToPlaylistSongs([song])}
        onEditSong={(song) => openEditSongModal(song)}
        onViewInfo={(song) => setSongInfoModalTarget(song)}
        onRemoveFromPlaylist={(song) => handleRemoveSongsFromCurrentPlaylist([song])}
        onDeletePermanently={(song) => handleDeleteSongsPermanently([song])}
        showRemoveFromPlaylist={currentSelectionType === 'PLAYLIST' && !currentPlaylist?.isAll}
        dynamicStyles={dynamicStyles}
        themeColor={themeColor}
        isDark={isDark}
        isLandscape={isLandscape}
        menuTopOffset={menuTopOffset}
        width={width}
        height={height}
        insets={insets}
        language={language}
      />

      {/* プレイリスト行長押しモーフモーダル */}
      <PlaylistRowActionModal 
        target={playlistRowActionTarget}
        isPinned={
          !!playlistRowActionTarget &&
          !playlistRowActionTarget.isAll &&
          pinnedPlaylists.includes(playlistRowActionTarget.id)
        }
        onSelectSongs={
          isInPlaylistSongList
            ? () => setSongListSelectionStartTrigger(prev => prev + 1)
            : undefined
        }
        onTogglePin={(pl) => togglePinPlaylist(pl.id)}
        originLayout={playlistRowActionOriginRef.current}
        morphProgress={playlistMorphProgress}
        onClose={closePlaylistRowActionSheet}
        onOpen={(pl) => {
          if (navStack.length === 2 && navStack[1] === 'PLAYLISTS') {
            setCurrentSelectionType('PLAYLIST');
            setCurrentPlaylist(pl);
            pushView('SONG_LIST');
          }
        }}
        onRename={playlistMenuActions.onRename}
        onChangeCover={playlistMenuActions.onChangeCover}
        onEditRules={playlistMenuActions.onEditRules}
        onConvertToNormal={playlistMenuActions.onConvertToNormal}
        onEditSongs={playlistMenuActions.onEditSongs}
        onDuplicate={playlistMenuActions.onDuplicate}
        onDelete={playlistMenuActions.onDelete}
        localLibrary={localLibrary}
        dynamicStyles={dynamicStyles}
        themeColor={themeColor}
        isDark={isDark}
        isLandscape={isLandscape}
        menuTopOffset={menuTopOffset}
        width={width}
        height={height}
        insets={insets}
        language={language}
      />

      {/* プレイリスト カバー画像選択モーダル */}
      <PlaylistCoverModals 
        coverPickerTarget={coverPickerTarget}
        onCloseCoverPicker={() => setCoverPickerTarget(null)}
        songCoverPickerTarget={songCoverPickerTarget}
        onCloseSongCoverPicker={() => setSongCoverPickerTarget(null)}
        onOpenSongCoverPicker={(pl) => setSongCoverPickerTarget(pl)}
        onPickFromLibrary={pickFromLibrary}
        onPickFromCamera={pickFromCamera}
        onPickFromDocuments={pickFromDocuments}
        onApplyCover={applyCoverImage}
        allSongsCoverUri={allSongsCoverUri}
        localLibrary={localLibrary}
        dynamicStyles={dynamicStyles}
        themeColor={themeColor}
        isDark={isDark}
        insets={insets}
        language={language}
      />

      {/* プレイリスト 新規作成・曲編集・リネームモーダル */}
      <PlaylistEditModals 
        headerMenuVisible={headerMenuVisible}
        headerMenuCategory={navStack[1] || 'PLAYLISTS'}
        hasPinnedInCategory={
          navStack[1] === 'ALBUMS'
            ? pinnedAlbums.length > 0
            : navStack[1] === 'ARTISTS'
              ? pinnedArtists.length > 0
              : pinnedPlaylists.length > 0
        }
        onCloseHeaderMenu={() => setHeaderMenuVisible(false)}
        onOpenCreatePlaylistName={playlistMenuActions.onOpenCreatePlaylistName}
        onOpenCreateSmartPlaylist={playlistMenuActions.onOpenCreateSmartPlaylist}
        onUnpinAllInCategory={() => handleUnpinAllInCategory(navStack[1] || 'PLAYLISTS')}

        createNameModalVisible={createNameModalVisible}
        createNameMode={createNameMode}
        newPlaylistName={newPlaylistName}
        setNewPlaylistName={setNewPlaylistName}
        onCloseCreateNameModal={() => setCreateNameModalVisible(false)}
        onProceedToSongSelection={() => {
          if (!newPlaylistName.trim()) { showNativeAlert(t('alert_timer_error_title', language), t('new_playlist_modal_desc', language)); return; }
          setCreateNameModalVisible(false);
          if (createNameMode === 'smart') {
            setSmartEditorConfig({
              visible: true,
              mode: 'CREATE',
              targetPlaylist: null,
              initialName: newPlaylistName.trim(),
            });
          } else {
            setSelectedSongFilenames(new Set());
            setSongSearchQuery('');
            setSelectSongsModalVisible(true);
          }
        }}

        selectSongsModalVisible={selectSongsModalVisible}
        filteredSongsForCreate={filteredSongsForCreate}
        selectedSongFilenames={selectedSongFilenames}
        setSelectedSongFilenames={setSelectedSongFilenames}
        songSearchQuery={songSearchQuery}
        setSongSearchQuery={setSongSearchQuery}
        onCloseSelectSongsModal={() => setSelectSongsModalVisible(false)}
        onCreatePlaylistSave={handleCreatePlaylistSave}

        editSongsTargetPl={editSongsTargetPl}
        filteredSongsForEdit={filteredSongsForEdit}
        editSongsSelectedFilenames={editSongsSelectedFilenames}
        setEditSongsSelectedFilenames={setEditSongsSelectedFilenames}
        editSongsSearchQuery={editSongsSearchQuery}
        setEditSongsSearchQuery={setEditSongsSearchQuery}
        onCloseEditSongsModal={() => setEditSongsTargetPl(null)}
        onSaveEditPlaylistSongs={handleSaveEditPlaylistSongs}

        renameTarget={renameTarget}
        renameInput={renameInput}
        setRenameInput={setRenameInput}
        onCloseRenameModal={() => setRenameTarget(null)}
        onSaveRename={handleSaveRename}

        dynamicStyles={dynamicStyles}
        themeColor={themeColor}
        isDark={isDark}
        isLandscape={isLandscape}
        width={width}
        insets={insets}
        language={language}
      />

      {/* スマートプレイリスト編集モーダル */}
      <SmartPlaylistEditorModal 
        visible={smartEditorConfig.visible}
        mode={smartEditorConfig.mode}
        initialPlaylist={smartEditorConfig.targetPlaylist}
        initialName={smartEditorConfig.initialName}
        onClose={() => setSmartEditorConfig({ visible: false, mode: 'CREATE', targetPlaylist: null, initialName: '' })}
        onSave={handleSaveSmartPlaylist}
        dynamicStyles={dynamicStyles}
        themeColor={themeColor}
        isDark={isDark}
        insets={insets}
        language={language}
      />
    </GestureHandlerRootView>
  );
};
