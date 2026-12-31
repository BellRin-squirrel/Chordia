import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  View, Text, FlatList, TouchableOpacity, Modal, Platform,
  TouchableWithoutFeedback, StyleSheet, Alert, AppState, ActivityIndicator, ScrollView
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { styles } from '../../styles/styles';
import { RecentSection } from '../RecentSection';
import { getPlaylistSongs } from '../../utils/playlistEvaluator';
import { t } from '../../utils/i18n';
import { 
  getNowPlayingApi, 
  loadAllPlayHistoryApi,
  RelayDeviceItem, 
  ACCOUNT_STORAGE_KEY 
} from '../../utils/chordiaSync';
import { PlayCollectionContext } from '../../hooks/useAudioPlayer';

const WEEKDAYS_MAP: Record<string, string[]> = {
  ja: ['日曜日', '月曜日', '火曜日', '水曜日', '木曜日', '金曜日', '土曜日'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  ko: ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'],
  es: ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'],
  fr: ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'],
  de: ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'],
};

const useMostPlayedSongs = (recentlyPlayedSongs: any[], localLibrary: any[]) => {
  const [rawPlayHistory, setRawPlayHistory] = useState<any[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const rawAccount = await AsyncStorage.getItem(ACCOUNT_STORAGE_KEY);
        if (rawAccount) {
          const account = JSON.parse(rawAccount);
          if (account?.sid) {
            const res = await loadAllPlayHistoryApi(account.sid);
            if (res.success && Array.isArray(res.history)) {
              setRawPlayHistory(res.history);
              return;
            }
          }
        }

        const localPh = await AsyncStorage.getItem('chordia_playback_history');
        if (localPh) {
          setRawPlayHistory(JSON.parse(localPh));
        }
      } catch (e) {}
    })();
  }, [recentlyPlayedSongs]);

  return useMemo(() => {
    if (!rawPlayHistory || rawPlayHistory.length === 0) return [];

    const countsMap = new Map<string, { song: any; count: number }>();

    for (const item of rawPlayHistory) {
      const title = item.title || 'Untitled';
      const artist = item.artist || 'Unknown Artist';
      const key = `${title.trim().toLowerCase()}:::${artist.trim().toLowerCase()}`;

      if (!countsMap.has(key)) {
        const hit = localLibrary.find(
          (s: any) =>
            (s.title || '').trim().toLowerCase() === title.trim().toLowerCase() &&
            (s.artist || '').trim().toLowerCase() === artist.trim().toLowerCase()
        );
        const resolvedSong = hit || item;
        countsMap.set(key, { song: resolvedSong, count: 0 });
      }
      countsMap.get(key)!.count += 1;
    }

    return Array.from(countsMap.values())
      .filter((item) => item.song?.localMusicUri)
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [rawPlayHistory, localLibrary]);
};

const useChordiaRelayControl = ({
  localLibrary,
  localPlaylists,
  startQueue,
  openCollectionSongList,
  showToast,
  language,
}: any) => {
  const [relayModalVisible, setRelayModalVisible] = useState(false);
  const [relayDevices, setRelayDevices] = useState<RelayDeviceItem[]>([]);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isFetchingRelay, setIsFetchingRelay] = useState(false);
  const [lastUpdatedTime, setLastUpdatedTime] = useState<Date | null>(null);

  const [, setTick] = useState(0);
  const pollingTimerRef = useRef<NodeJS.Timeout | null>(null);

  const fetchRelayDevices = async (showLoading = false) => {
    if (AppState.currentState !== 'active') return;

    if (showLoading) {
      setIsFetchingRelay(true);
    }

    try {
      const rawAccount = await AsyncStorage.getItem(ACCOUNT_STORAGE_KEY);
      if (!rawAccount) {
        setIsLoggedIn(false);
        setRelayDevices([]);
        if (showLoading) setIsFetchingRelay(false);
        return;
      }
      const account = JSON.parse(rawAccount);
      if (!account?.sid) {
        setIsLoggedIn(false);
        setRelayDevices([]);
        if (showLoading) setIsFetchingRelay(false);
        return;
      }

      setIsLoggedIn(true);
      const res = await getNowPlayingApi(account.sid);
      if (res.success && res.response) {
        setRelayDevices(res.response);
        setLastUpdatedTime(new Date());
      }
    } catch (e) {
      setIsLoggedIn(false);
      setRelayDevices([]);
    } finally {
      if (showLoading) {
        setIsFetchingRelay(false);
      }
    }
  };

  useEffect(() => {
    fetchRelayDevices(false);
    pollingTimerRef.current = setInterval(() => fetchRelayDevices(false), 3500);

    return () => {
      if (pollingTimerRef.current) {
        clearInterval(pollingTimerRef.current);
        pollingTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    let clockTimer: NodeJS.Timeout | null = null;
    if (relayModalVisible) {
      clockTimer = setInterval(() => {
        setTick((tVal) => tVal + 1);
      }, 5000);
    }
    return () => {
      if (clockTimer) clearInterval(clockTimer);
    };
  }, [relayModalVisible]);

  const handleOpenRelayModal = () => {
    setRelayModalVisible(true);
    fetchRelayDevices(true);
  };

  const getFormattedRelativeTime = (date: Date): string => {
    const now = new Date();
    const diffSec = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 1000));

    if (diffSec < 15) return t('time_just_now', language);
    if (diffSec < 60) return t('time_seconds_ago', language).replace('{count}', String(diffSec));
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return t('time_minutes_ago', language).replace('{count}', String(diffMin));
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return t('time_hours_ago', language).replace('{count}', String(diffHours));
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) {
      const weekdays = WEEKDAYS_MAP[language] || WEEKDAYS_MAP.ja;
      return weekdays[date.getDay()];
    }
    const diffWeeks = Math.floor(diffDays / 7);
    if (diffWeeks < 5) return t('time_weeks_ago', language).replace('{count}', String(diffWeeks));
    const diffMonths = Math.floor(diffDays / 30);
    if (diffMonths < 12) return t('time_months_ago', language).replace('{count}', String(diffMonths));
    const diffYears = Math.floor(diffDays / 365);
    return t('time_years_ago', language).replace('{count}', String(diffYears));
  };

  const getPlaylistTypeLabel = (playlistID?: string) => {
    if (playlistID === 'album') return t('relay_type_album', language);
    if (playlistID === 'artist') return t('relay_type_artist', language);
    return t('relay_type_playlist', language);
  };

  const handleDevicePress = (device: RelayDeviceItem) => {
    const np = device.nowPlaying;
    if (!np) {
      setRelayModalVisible(false);
      return;
    }

    const {
      playlistID,
      playlistName,
      shuffle = false,
      loop = false,
      musiclist = [],
      nowPlayingTitle = 'Untitled',
      nowPlayingArtist = 'Unknown Artist',
      nowPlayingAlbum = '',
      nowPlayingTime = 0
    } = np;

    let targetSongs: any[] = [];
    let category: 'PLAYLISTS' | 'ALBUMS' | 'ARTISTS' = 'PLAYLISTS';
    let selectionType: 'PLAYLIST' | 'ALBUM' | 'ARTIST' = 'PLAYLIST';
    let targetCollectionData: any = null;
    let context: PlayCollectionContext | null = null;

    if (playlistID === 'album') {
      category = 'ALBUMS';
      selectionType = 'ALBUM';

      targetSongs = localLibrary.filter((s: any) => 
        (s.album || '').trim().toLowerCase() === (nowPlayingAlbum || playlistName || '').trim().toLowerCase()
      );
      if (targetSongs.length === 0 && nowPlayingArtist) {
        targetSongs = localLibrary.filter((s: any) => 
          (s.artist || '').trim().toLowerCase() === nowPlayingArtist.trim().toLowerCase() &&
          (s.album || '').trim().toLowerCase() === (nowPlayingAlbum || '').trim().toLowerCase()
        );
      }
      targetSongs.sort((a: any, b: any) => (a.track || 0) - (b.track || 0));

      const firstCover = targetSongs.find(s => !!s.localImageUri)?.localImageUri;
      targetCollectionData = {
        album: nowPlayingAlbum || playlistName,
        artist: nowPlayingArtist,
        coverArt: firstCover
      };
      context = {
        type: 'ALBUM',
        playlistID: 'album',
        playlistName: targetCollectionData.album,
      };
    } else if (playlistID === 'artist') {
      category = 'ARTISTS';
      selectionType = 'ARTIST';
      const artistName = nowPlayingArtist || playlistName || '';

      targetSongs = localLibrary.filter((s: any) => 
        (s.artist || '').trim().toLowerCase() === artistName.trim().toLowerCase()
      );
      targetSongs.sort((a: any, b: any) => (a.title || '').localeCompare(b.title || '', 'ja'));
      targetCollectionData = artistName;
      context = {
        type: 'ARTIST',
        playlistID: 'artist',
        playlistName: artistName,
      };
    } else {
      category = 'PLAYLISTS';
      selectionType = 'PLAYLIST';

      if (playlistID === 'all_songs' || playlistName === t('all_songs_item', language)) {
        targetCollectionData = { playlistName: t('all_songs_item', language), isAll: true, id: 'all_songs', type: 'normal' };
        targetSongs = getPlaylistSongs(targetCollectionData, localLibrary);
      } else {
        let foundPl = (localPlaylists || []).find((p: any) => p.id === playlistID);
        if (!foundPl && playlistName) {
          foundPl = (localPlaylists || []).find((p: any) => p.playlistName === playlistName);
        }

        if (foundPl) {
          targetCollectionData = foundPl;
          targetSongs = getPlaylistSongs(foundPl, localLibrary);
        } else {
          targetCollectionData = {
            id: playlistID || 'pl_relay_' + Date.now(),
            playlistName: playlistName || 'Playlist',
            type: 'normal',
            music: []
          };
          targetSongs = localLibrary;
        }
      }

      context = {
        type: 'PLAYLIST',
        playlistID: targetCollectionData.id || 'all_songs',
        playlistName: targetCollectionData.playlistName || 'Playlist',
      };
    }

    const customQueue: any[] = [];
    const matchedUris = new Set<string>();

    if (Array.isArray(musiclist) && musiclist.length > 0) {
      for (const m of musiclist) {
        const hit = localLibrary.find((s: any) => 
          (s.title || '').trim().toLowerCase() === (m.title || '').trim().toLowerCase() &&
          (!m.artist || (s.artist || '').trim().toLowerCase() === (m.artist || '').trim().toLowerCase())
        );
        if (hit) {
          customQueue.push(hit);
          matchedUris.add(hit.localMusicUri);
        }
      }
    }

    let selectedSong = customQueue.find((s: any) => 
      (s.title || '').trim().toLowerCase() === nowPlayingTitle.trim().toLowerCase() &&
      (!nowPlayingArtist || (s.artist || '').trim().toLowerCase() === nowPlayingArtist.trim().toLowerCase())
    );

    if (!selectedSong) {
      selectedSong = localLibrary.find((s: any) => 
        (s.title || '').trim().toLowerCase() === nowPlayingTitle.trim().toLowerCase() &&
        (!nowPlayingArtist || (s.artist || '').trim().toLowerCase() === nowPlayingArtist.trim().toLowerCase())
      );
      if (selectedSong && !matchedUris.has(selectedSong.localMusicUri)) {
        customQueue.unshift(selectedSong);
      }
    }

    if (!selectedSong && customQueue.length > 0) {
      selectedSong = customQueue[0];
    } else if (!selectedSong && targetSongs.length > 0) {
      selectedSong = targetSongs[0];
    }

    setRelayModalVisible(false);

    const queueToPlay = customQueue.length > 0 ? customQueue : targetSongs;

    if (queueToPlay.length > 0 && selectedSong) {
      const loopModeToSet: 'OFF' | 'ALL' = loop ? 'ALL' : 'OFF';

      let nowPlayingTimeSec = 0;
      if (nowPlayingTime !== undefined && nowPlayingTime !== null) {
        const parsedTime = typeof nowPlayingTime === 'number' 
          ? nowPlayingTime 
          : parseFloat(String(nowPlayingTime));
        if (!isNaN(parsedTime) && parsedTime > 0) {
          nowPlayingTimeSec = parsedTime;
        }
      }
      const startPosMs = Math.round(nowPlayingTimeSec * 1000);

      startQueue(
        targetSongs,
        selectedSong,
        shuffle,
        context,
        startPosMs,
        loopModeToSet,
        queueToPlay
      );

      const songName = selectedSong.title || nowPlayingTitle || 'Track';
      const toastMsg = t('relay_synced_toast', language)
        .replace('{device}', device.name)
        .replace('{title}', songName);
      if (showToast) {
        showToast(toastMsg);
      }

      if (openCollectionSongList) {
        openCollectionSongList(category, selectionType, targetCollectionData);
      }
    } else {
      Alert.alert(
        t('alert_timer_error_title', language),
        t('relay_song_not_found', language)
      );
    }
  };

  return {
    relayModalVisible,
    setRelayModalVisible,
    relayDevices,
    isLoggedIn,
    isFetchingRelay,
    lastUpdatedTime,
    fetchRelayDevices,
    handleOpenRelayModal,
    getFormattedRelativeTime,
    getPlaylistTypeLabel,
    handleDevicePress,
  };
};

const RelayHeaderButtonAndModal = ({
  relay,
  dynamicStyles,
  themeColor,
  isDark,
  useLiquidGlass,
  language,
}: any) => (
  <>
    <TouchableOpacity 
      style={s.cloudHeaderBtn}
      onPress={relay.handleOpenRelayModal}
      activeOpacity={0.7}
    >
      <Ionicons name="cloud-outline" size={24} color={themeColor} />

      {!relay.isLoggedIn ? (
        <View style={[s.headerBadge, { backgroundColor: '#ef4444' }]}>
          <Ionicons name="close" size={11} color="#ffffff" />
        </View>
      ) : (
        relay.relayDevices.length > 0 && (
          <View style={[s.headerBadge, { backgroundColor: themeColor }]}>
            <Text style={s.headerBadgeText}>{relay.relayDevices.length}</Text>
          </View>
        )
      )}
    </TouchableOpacity>

    <Modal
      visible={relay.relayModalVisible}
      transparent
      animationType="fade"
      supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}
    >
      <TouchableWithoutFeedback onPress={() => relay.setRelayModalVisible(false)}>
        <View style={s.modalOverlay}>
          <TouchableWithoutFeedback>
            <View style={[s.modalCard, { backgroundColor: dynamicStyles.card, borderColor: dynamicStyles.border, overflow: 'hidden' }]}>
              <View style={s.modalHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name="cloud-outline" size={22} color={themeColor} />
                  <Text style={[s.modalTitle, { color: dynamicStyles.text }]}>Chordia Relay</Text>
                </View>
                <TouchableOpacity
                  onPress={() => relay.setRelayModalVisible(false)}
                  style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'transparent', overflow: 'hidden' }}
                >
                  {useLiquidGlass && (
                    <GlassView
                      pointerEvents="none"
                      glassEffectStyle="regular"
                      isInteractive
                      colorScheme={isDark ? 'dark' : 'light'}
                      style={StyleSheet.absoluteFill}
                    />
                  )}
                  <Ionicons name="close" size={20} color={dynamicStyles.subText} />
                </TouchableOpacity>
              </View>

              <Text style={[s.modalDesc, { color: dynamicStyles.subText }]}>
                {t('relay_modal_desc', language)}
              </Text>

              {relay.isLoggedIn && (
                <View style={[s.statusRow, { borderColor: dynamicStyles.border, backgroundColor: useLiquidGlass ? 'transparent' : (isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)'), overflow: 'hidden' }]}>
                  {useLiquidGlass && (
                    <GlassView
                      pointerEvents="none"
                      glassEffectStyle="regular"
                      colorScheme={isDark ? 'dark' : 'light'}
                      style={StyleSheet.absoluteFill}
                    />
                  )}
                  {relay.isFetchingRelay ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <ActivityIndicator size="small" color={themeColor} />
                      <Text style={{ color: themeColor, fontSize: 12, fontWeight: '700' }}>
                        {t('relay_updating', language)}
                      </Text>
                    </View>
                  ) : (
                    relay.lastUpdatedTime ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Ionicons name="time-outline" size={13} color={dynamicStyles.subText} />
                        <Text style={{ color: dynamicStyles.subText, fontSize: 12, fontWeight: '500' }}>
                          {t('relay_last_updated', language)}{relay.getFormattedRelativeTime(relay.lastUpdatedTime)}
                        </Text>
                      </View>
                    ) : (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <ActivityIndicator size="small" color={themeColor} />
                        <Text style={{ color: themeColor, fontSize: 12, fontWeight: '600' }}>
                          {t('relay_updating', language)}
                        </Text>
                      </View>
                    )
                  )}

                  <TouchableOpacity 
                    onPress={() => relay.fetchRelayDevices(true)}
                    disabled={relay.isFetchingRelay}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    style={{ padding: 2 }}
                  >
                    <Ionicons 
                      name="refresh" 
                      size={15} 
                      color={relay.isFetchingRelay ? dynamicStyles.border : dynamicStyles.subText} 
                    />
                  </TouchableOpacity>
                </View>
              )}

              {!relay.isLoggedIn ? (
                <View style={s.emptyBox}>
                  <Ionicons name="cloud-offline-outline" size={44} color="#ef4444" />
                  <Text style={{ color: dynamicStyles.text, fontSize: 15, fontWeight: 'bold', marginTop: 12, textAlign: 'center' }}>
                    {t('relay_not_logged_in_title', language)}
                  </Text>
                  <Text style={{ color: dynamicStyles.subText, fontSize: 13, marginTop: 6, textAlign: 'center', lineHeight: 18 }}>
                    {t('relay_not_logged_in_desc', language)}
                  </Text>
                </View>
              ) : relay.isFetchingRelay && relay.relayDevices.length === 0 ? (
                <View style={s.emptyBox}>
                  <ActivityIndicator size="large" color={themeColor} />
                  <Text style={{ color: dynamicStyles.text, fontSize: 14, fontWeight: 'bold', marginTop: 14, textAlign: 'center' }}>
                    {t('relay_updating', language)}
                  </Text>
                </View>
              ) : relay.relayDevices.length === 0 ? (
                <View style={s.emptyBox}>
                  <Ionicons name="radio-outline" size={44} color={dynamicStyles.subText} />
                  <Text style={{ color: dynamicStyles.subText, fontSize: 13, marginTop: 8, textAlign: 'center' }}>
                    {t('relay_no_devices', language)}
                  </Text>
                </View>
              ) : (
                <FlatList
                  data={relay.relayDevices}
                  keyExtractor={(item, index) => `${item.name}-${index}`}
                  style={{ maxHeight: 320 }}
                  renderItem={({ item }) => (
                    <TouchableOpacity
                      style={[s.deviceCard, { backgroundColor: dynamicStyles.bg === '#000000' ? '#2c2c2e' : '#f2f2f7', borderColor: dynamicStyles.border }]}
                      onPress={() => relay.handleDevicePress(item)}
                      activeOpacity={0.7}
                    >
                      <View style={s.deviceHeader}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Ionicons name="phone-portrait-outline" size={17} color={themeColor} />
                          <Text style={[s.deviceNameText, { color: dynamicStyles.text }]}>
                            {item.name}
                          </Text>
                        </View>

                        <View style={[s.typeBadge, { backgroundColor: themeColor }]}>
                          <Text style={s.typeBadgeText}>
                            {relay.getPlaylistTypeLabel(item.nowPlaying?.playlistID)}
                          </Text>
                        </View>
                      </View>

                      <Text style={[s.playlistNameText, { color: dynamicStyles.text }]} numberOfLines={1}>
                        {item.nowPlaying?.playlistName || 'Untitled'}
                      </Text>

                      {item.nowPlaying?.nowPlayingTitle && (
                        <Text style={[s.nowPlayingSongText, { color: dynamicStyles.subText }]} numberOfLines={1}>
                          ♪ {item.nowPlaying.nowPlayingTitle} - {item.nowPlaying.nowPlayingArtist}
                        </Text>
                      )}
                    </TouchableOpacity>
                  )}
                />
              )}
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  </>
);

const createCollectionPlayHandler = (localLibrary: any[], startQueue: any, saveCollectionToHistory: any, language: string) => (item: any) => {
  let songs: any[] = [];
  let context: PlayCollectionContext | null = null;

  if (item.type === 'PLAYLIST') {
    songs = getPlaylistSongs(item.data, localLibrary);
    context = {
      type: 'PLAYLIST',
      playlistID: item.data?.id || item.id || 'all_songs',
      playlistName: item.data?.playlistName || item.title || 'Playlist',
    };
  } else if (item.type === 'ALBUM') {
    songs = localLibrary.filter((sVal: any) => sVal.album === item.data?.album && sVal.artist === item.data?.artist);
    context = {
      type: 'ALBUM',
      playlistID: 'album',
      playlistName: item.data?.album || item.title || 'Album',
    };
  } else if (item.type === 'ARTIST') {
    songs = localLibrary.filter((sVal: any) => sVal.artist === item.data?.artistName);
    context = {
      type: 'ARTIST',
      playlistID: 'artist',
      playlistName: item.data?.artistName || item.title || 'Artist',
    };
  }

  if (songs.length > 0) {
    startQueue(songs, undefined, false, context);
    saveCollectionToHistory(item);
  }
};

export const LibraryTabletSidebar = ({
  dynamicStyles, themeColor, insets, safePadding,
  activeSection, onSelectSection,
  localLibrary = [], localPlaylists = [], startQueue,
  openCollectionSongList, showToast, language = 'ja'
}: any) => {
  const isDark = dynamicStyles.bg === '#000000';
  const isPad = Platform.OS === 'ios' && Platform.isPad;
  const padTopOffset = isPad ? 36 : 8;
  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const libraryBgColor = dynamicStyles.screenBg || (isDark ? '#000000' : '#ffffff');

  const relay = useChordiaRelayControl({
    localLibrary,
    localPlaylists,
    startQueue,
    openCollectionSongList,
    showToast,
    language,
  });

  const sidebarItems = [
    { title: t('menu_home', language), icon: 'home-outline' as const, activeIcon: 'home' as const, view: 'HOME' },
    { title: t('menu_playlists', language), icon: 'musical-notes-outline' as const, activeIcon: 'musical-notes' as const, view: 'PLAYLISTS' },
    { title: t('menu_albums', language), icon: 'disc-outline' as const, activeIcon: 'disc' as const, view: 'ALBUMS' },
    { title: t('menu_artists', language), icon: 'mic-outline' as const, activeIcon: 'mic' as const, view: 'ARTISTS' },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: libraryBgColor }}>
      <View style={[
        styles.headerBar,
        {
          backgroundColor: 'transparent',
          borderBottomColor: 'transparent',
          paddingTop: (insets?.top || 0) + padTopOffset,
          height: 44 + (insets?.top || 0) + padTopOffset,
          paddingLeft: Math.max(insets?.left || 0, 20),
          paddingRight: 16,
          justifyContent: 'space-between',
        }
      ]}>
        <View style={{ width: 36 }} />
        <Text style={[styles.headerTitle, { color: dynamicStyles.text }]}>{t('tab_player', language)}</Text>
        <RelayHeaderButtonAndModal
          relay={relay}
          dynamicStyles={dynamicStyles}
          themeColor={themeColor}
          isDark={isDark}
          useLiquidGlass={useLiquidGlass}
          language={language}
        />
      </View>

      <FlatList
        data={sidebarItems}
        keyExtractor={item => item.view}
        renderItem={({ item, index }) => {
          const isSelected = activeSection === item.view;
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
                !isSelected && index !== sidebarItems.length - 1 && { borderBottomWidth: 0.5, borderBottomColor: dynamicStyles.border },
              ]}
              onPress={() => onSelectSection(item.view)}
              activeOpacity={0.7}
            >
              <Ionicons
                name={isSelected ? item.activeIcon : item.icon}
                size={24}
                color={themeColor}
                style={styles.menuIcon}
              />
              <Text style={[styles.menuRowTitle, { color: isSelected ? themeColor : dynamicStyles.text, fontWeight: isSelected ? '700' : '600' }]}>
                {item.title}
              </Text>
              <Ionicons name="chevron-forward" size={18} color={isSelected ? themeColor : dynamicStyles.subText} />
            </TouchableOpacity>
          );
        }}
        contentContainerStyle={safePadding}
      />
    </View>
  );
};

export const LibraryTabletHomeView = ({
  dynamicStyles, themeColor, safePadding, renderHeader,
  recentlyPlayedSongs, recentlyPlayedCollections,
  localLibrary = [], startQueue, saveCollectionToHistory, language = 'ja'
}: any) => {
  const isDark = dynamicStyles.bg === '#000000';
  const libraryBgColor = dynamicStyles.screenBg || (isDark ? '#000000' : '#ffffff');
  const mostPlayedSongs = useMostPlayedSongs(recentlyPlayedSongs, localLibrary);
  const handlePlayCollection = createCollectionPlayHandler(localLibrary, startQueue, saveCollectionToHistory, language);

  const hasContent =
    (recentlyPlayedSongs && recentlyPlayedSongs.length > 0) ||
    (recentlyPlayedCollections && recentlyPlayedCollections.length > 0) ||
    (mostPlayedSongs && mostPlayedSongs.length > 0);

  return (
    <View style={{ flex: 1, backgroundColor: libraryBgColor }}>
      <View style={{ position: 'absolute', top: -100, bottom: -100, left: -100, right: -100, backgroundColor: libraryBgColor, zIndex: -1 }} />
      {renderHeader(t('menu_home', language))}

      <ScrollView
        contentContainerStyle={[
          safePadding,
          { paddingTop: (safePadding?.headerHeight || 64) + 10 },
        ]}
      >
        {hasContent ? (
          <RecentSection 
            recentlyPlayedSongs={recentlyPlayedSongs} 
            recentlyPlayedCollections={recentlyPlayedCollections} 
            mostPlayedSongs={mostPlayedSongs}
            dynamicStyles={dynamicStyles} 
            themeColor={themeColor}
            onPlaySong={(sVal: any) => startQueue([sVal], sVal, undefined, {
              type: 'RECENT',
              playlistID: 'recent_songs',
              playlistName: t('recent_played_songs', language)
            })}
            onPlayMostPlayed={(sVal: any) => startQueue([sVal], sVal, undefined, {
              type: 'RECENT',
              playlistID: 'recent_songs',
              playlistName: t('recent_played_songs', language)
            })}
            onPlayCollection={handlePlayCollection}
            language={language}
            localLibrary={localLibrary}
          />
        ) : (
          <View style={{ alignItems: 'center', justifyContent: 'center', marginTop: 90, paddingHorizontal: 24 }}>
            <Ionicons name="musical-notes-outline" size={72} color={dynamicStyles.border} />
            <Text style={{ color: dynamicStyles.subText, marginTop: 16, fontSize: 15, fontWeight: '600', textAlign: 'center', lineHeight: 22 }}>
              {t('home_empty_desc', language)}
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
};

export const LibraryMenuView = ({
  dynamicStyles, themeColor, insets, isLandscape, safePadding,
  pushView, recentlyPlayedSongs, recentlyPlayedCollections,
  localLibrary = [], localPlaylists = [], startQueue, saveCollectionToHistory,
  openCollectionSongList, showToast, language = 'ja'
}: any) => {

  const isDark = dynamicStyles.bg === '#000000';
  const isPad = Platform.OS === 'ios' && Platform.isPad;
  const padTopOffset = isPad ? 36 : 8;
  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const libraryBgColor = dynamicStyles.screenBg || (isDark ? '#000000' : '#ffffff');

  const mostPlayedSongs = useMostPlayedSongs(recentlyPlayedSongs, localLibrary);
  const relay = useChordiaRelayControl({
    localLibrary,
    localPlaylists,
    startQueue,
    openCollectionSongList,
    showToast,
    language,
  });
  const handlePlayCollection = createCollectionPlayHandler(localLibrary, startQueue, saveCollectionToHistory, language);

  const menuItems = [
    { title: t('menu_playlists', language), icon: 'musical-notes-outline' as const, view: 'PLAYLISTS' },
    { title: t('menu_albums', language), icon: 'disc-outline' as const, view: 'ALBUMS' },
    { title: t('menu_artists', language), icon: 'mic-outline' as const, view: 'ARTISTS' },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: libraryBgColor }}>
      <View style={{ position: 'absolute', top: -100, bottom: -100, left: -100, right: -100, backgroundColor: libraryBgColor, zIndex: -1 }} />
      
      <View style={[
        styles.headerBar, 
        { 
          backgroundColor: 'transparent',
          borderBottomColor: 'transparent', 
          paddingTop: (insets?.top || 0) + padTopOffset, 
          height: 44 + (insets?.top || 0) + padTopOffset,
          paddingLeft: isLandscape ? Math.max(insets?.left || 0, 20) : 20,
          paddingRight: isLandscape ? Math.max(insets?.right || 0, 20) : 20,
          justifyContent: 'space-between',
        }
      ]}>
        <View style={{ width: 36 }} />
        <Text style={[styles.headerTitle, { color: dynamicStyles.text }]}>{t('tab_player', language)}</Text>
        <RelayHeaderButtonAndModal
          relay={relay}
          dynamicStyles={dynamicStyles}
          themeColor={themeColor}
          isDark={isDark}
          useLiquidGlass={useLiquidGlass}
          language={language}
        />
      </View>

      <FlatList
        data={menuItems}
        keyExtractor={item => item.view}
        renderItem={({ item, index }) => (
          <TouchableOpacity 
            style={[styles.menuRow, index !== menuItems.length - 1 && { borderBottomWidth: 0.5, borderBottomColor: dynamicStyles.border }]} 
            onPress={() => pushView(item.view)}
          >
            <Ionicons name={item.icon} size={26} color={themeColor} style={styles.menuIcon} />
            <Text style={[styles.menuRowTitle, { color: dynamicStyles.text }]}>{item.title}</Text>
            <Ionicons name="chevron-forward" size={20} color={dynamicStyles.subText} />
          </TouchableOpacity>
        )}
        ListFooterComponent={
          <RecentSection 
            recentlyPlayedSongs={recentlyPlayedSongs} 
            recentlyPlayedCollections={recentlyPlayedCollections} 
            mostPlayedSongs={mostPlayedSongs}
            dynamicStyles={dynamicStyles} 
            themeColor={themeColor}
            onPlaySong={(sVal: any) => startQueue([sVal], sVal, undefined, {
              type: 'RECENT',
              playlistID: 'recent_songs',
              playlistName: t('recent_played_songs', language)
            })}
            onPlayMostPlayed={(sVal: any) => startQueue([sVal], sVal, undefined, {
              type: 'RECENT',
              playlistID: 'recent_songs',
              playlistName: t('recent_played_songs', language)
            })}
            onPlayCollection={handlePlayCollection}
            language={language}
            localLibrary={localLibrary}
          />
        }
        contentContainerStyle={safePadding}
      />
    </View>
  );
};

const s = StyleSheet.create({
  cloudHeaderBtn: { width: 36, height: 36, justifyContent: 'center', alignItems: 'center', position: 'relative' },
  headerBadge: { position: 'absolute', top: 2, right: 2, minWidth: 16, height: 16, borderRadius: 8, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 3 },
  headerBadgeText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalCard: { width: '100%', maxWidth: 400, borderRadius: 24, padding: 20, borderWidth: 1.5, shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3, shadowRadius: 18, elevation: 12 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  modalTitle: { fontSize: 18, fontWeight: 'bold' },
  modalDesc: { fontSize: 12, marginBottom: 12, lineHeight: 18 },
  statusRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1, marginBottom: 12 },
  emptyBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 35 },
  deviceCard: { borderRadius: 16, padding: 14, borderWidth: 1, marginBottom: 10 },
  deviceHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  deviceNameText: { fontSize: 15, fontWeight: 'bold' },
  typeBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  typeBadgeText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },
  playlistNameText: { fontSize: 14, fontWeight: '600', marginBottom: 2 },
  nowPlayingSongText: { fontSize: 12 },
});