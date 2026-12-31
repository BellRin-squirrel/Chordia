import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, TextInput,
  useWindowDimensions, Platform, StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import {
  Button as SwiftUIButton,
  Divider as SwiftUIDivider,
  Host as SwiftUIHost,
  Menu as SwiftUIMenu,
} from '@expo/ui/swift-ui';
import {
  buttonBorderShape,
  buttonStyle,
  controlSize,
  disabled,
  foregroundStyle,
  labelStyle,
} from '@expo/ui/swift-ui/modifiers';
import { getPlaylistSongs } from '../../utils/playlistEvaluator';
import { t } from '../../utils/i18n';
import { syncMusicAndPlaylistsToCloud } from '../../utils/chordiaSync';
import { NativeMenuItem, showNativeAlert } from '../../modules/chordia-native-menu';
import { toSwiftUIColor } from './manageData/manageDataUtils';
import { ManageDataRow, ManagePlaylistCandidateInfo } from './manageData/ManageDataRow';
import { ManageDataActionModals } from './manageData/ManageDataActionModals';
import { ManageDataAddPlaylistModal } from './manageData/ManageDataAddPlaylistModal';

export const InfoManageDataView = ({
  dynamicStyles, themeColor, textColor, isDark, isLandscape, safePadding, insets,
  localLibrary = [], setLocalLibrary, localPlaylists = [], setLocalPlaylists,
  showPlaylistTypeIcon, openEditSongs, renderHeader,
  AnimatedMenuButton, AnimatedCancelButton, sheetAnim, openActionSheet, closeActionSheet,
  actionSheetTargetSongs, songInfoModalTargetSongs, setSongInfoModalTargetSongs,
  addToPlaylistTargetSongs, setAddToPlaylistTargetSongs, getCommonValue, language = 'ja'
}: any) => {
  const { width } = useWindowDimensions();
  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const screenBg = dynamicStyles.screenBg || dynamicStyles.bg;
  const swiftUIColor = toSwiftUIColor(themeColor);
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedSongUris, setSelectedSongUris] = useState<Set<string>>(new Set());
  const [searchSongQuery, setSearchSongQuery] = useState('');
  const [selectedPlaylistsForTarget, setSelectedPlaylistsForTarget] = useState<Set<string>>(new Set());

  const filteredLibrary = useMemo(() => {
    if (!searchSongQuery.trim()) return localLibrary;
    const q = searchSongQuery.toLowerCase();
    return localLibrary.filter((s: any) =>
      s.title?.toLowerCase().includes(q) || s.artist?.toLowerCase().includes(q) || s.album?.toLowerCase().includes(q)
    );
  }, [localLibrary, searchSongQuery]);

  const playlistCandidates = useMemo<ManagePlaylistCandidateInfo[]>(() => {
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

  const availablePlaylistsForTarget = useMemo(() => {
    if (!addToPlaylistTargetSongs || addToPlaylistTargetSongs.length === 0 || !localPlaylists) return [];
    const targetFnames = addToPlaylistTargetSongs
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
  }, [addToPlaylistTargetSongs, localPlaylists, localLibrary]);

  const baseMenuItems: NativeMenuItem[] = useMemo(
    () => [
      { key: 'edit', title: t('edit_song_info', language), icon: 'pencil' },
      { key: 'info', title: t('view_song_info', language), icon: 'info.circle' },
      { key: 'del_lib', title: t('delete_from_library', language), icon: 'trash', destructive: 'true', dividerBefore: 'true' },
    ],
    [language]
  );

  const addToPlaylistLabel = t('add_to_playlist', language);
  const bulkAddLabel = t('bulk_add_to_playlist', language);

  const closeAddToPlaylistModal = () => {
    setAddToPlaylistTargetSongs(null);
    setSelectedPlaylistsForTarget(new Set());
  };

  const addSongsToPlaylistsByIds = async (songsArray: any[], targetIds: Set<string>, fromModal: boolean) => {
    if (!songsArray?.length || targetIds.size === 0) return;
    const targetPlaylists = localPlaylists.filter((pl: any) => targetIds.has(pl.id));
    if (targetPlaylists.length === 0) return;

    const songFnames = songsArray
      .map((s: any) => s?.musicFilename?.split(/[\\/]/).pop())
      .filter(Boolean);
    if (songFnames.length === 0) return;

    const performAdd = async () => {
      try {
        let updatedPlaylists = [...localPlaylists];
        for (const pl of targetPlaylists) {
          const currentMusicList: string[] = pl.type === 'smart'
            ? getPlaylistSongs(pl, localLibrary).map((s: any) => s.musicFilename?.split(/[\\/]/).pop()).filter(Boolean)
            : Array.isArray(pl.music) ? pl.music : [];
          const newMusicList = Array.from(new Set([...currentMusicList, ...songFnames]));
          updatedPlaylists = updatedPlaylists.map((p) => {
            if (p.id === pl.id) {
              const { conditions, ...rest } = p;
              return { ...rest, type: 'normal', music: newMusicList };
            }
            return p;
          });
        }
        await AsyncStorage.setItem('local_playlists', JSON.stringify(updatedPlaylists));
        if (setLocalPlaylists) setLocalPlaylists(updatedPlaylists);
        syncMusicAndPlaylistsToCloud();
        if (fromModal) {
          closeAddToPlaylistModal();
        }
        setSelectedSongUris(new Set());
        setIsSelectionMode(false);
        setTimeout(() => {
          showNativeAlert(t('confirm', language), t('added_to_playlists_done', language));
        }, 120);
      } catch (e: any) {
        console.error('[PlaylistAdd Error]', e);
        if (fromModal) closeAddToPlaylistModal();
        showNativeAlert(t('alert_timer_error_title', language), e?.message || 'Error');
      }
    };

    if (targetPlaylists.some((pl: any) => pl.type === 'smart')) {
      showNativeAlert(
        t('smart_convert_confirm_title', language),
        t('smart_convert_confirm_desc', language),
        [
          { text: t('cancel', language), style: 'cancel' },
          { text: t('convert_and_add', language), style: 'destructive', onPress: () => { void performAdd(); } },
        ]
      );
    } else {
      await performAdd();
    }
  };

  const handlePressAddBtn = () => {
    if (selectedPlaylistsForTarget.size === 0 || !addToPlaylistTargetSongs?.length) return;
    void addSongsToPlaylistsByIds(addToPlaylistTargetSongs, selectedPlaylistsForTarget, true);
  };

  const executeDeleteSongs = async (urisToDelete: string[]) => {
    if (urisToDelete.length === 0) return;
    try {
      const uriSet = new Set(urisToDelete);
      const remainingLibrary = localLibrary.filter((s: any) => !uriSet.has(s.localMusicUri));
      for (const uri of urisToDelete) {
        try {
          const info = await FileSystem.getInfoAsync(uri);
          if (info.exists) await FileSystem.deleteAsync(uri, { idempotent: true });
        } catch (e) {}
      }
      const deletedFilenames = new Set(
        localLibrary.filter((s: any) => uriSet.has(s.localMusicUri)).map((s: any) => s.musicFilename?.split(/[\\/]/).pop()).filter(Boolean)
      );
      const updatedPlaylists = localPlaylists.map((pl: any) =>
        pl.isAll || !pl.music ? pl : { ...pl, music: pl.music.filter((m: string) => !deletedFilenames.has(m.split(/[\\/]/).pop())) }
      );
      await AsyncStorage.setItem('local_library', JSON.stringify(remainingLibrary));
      await AsyncStorage.setItem('local_playlists', JSON.stringify(updatedPlaylists));
      if (setLocalLibrary) setLocalLibrary(remainingLibrary);
      if (setLocalPlaylists) setLocalPlaylists(updatedPlaylists);
      syncMusicAndPlaylistsToCloud();
      setSelectedSongUris(new Set());
      setIsSelectionMode(false);
    } catch (e) {
      console.error('Delete error:', e);
    }
  };

  const confirmDeleteSongs = (songs: any[]) => {
    if (!songs?.length) return;
    const isMulti = songs.length > 1;
    const desc = isMulti
      ? t('delete_selected_songs_permanently_desc', language).replace('{count}', String(songs.length))
      : t('delete_song_permanently_desc', language).replace('{name}', songs[0]?.title || 'Track');

    showNativeAlert(
      t('delete_song_permanently_title', language),
      desc,
      [
        { text: t('cancel', language), style: 'cancel' },
        {
          text: t('delete_confirm_btn', language),
          style: 'destructive',
          onPress: () => {
            void executeDeleteSongs(songs.map((s: any) => s.localMusicUri).filter(Boolean));
          },
        },
      ]
    );
  };

  const setAddToPlaylistTargetSongsRef = useRef(setAddToPlaylistTargetSongs);
  setAddToPlaylistTargetSongsRef.current = setAddToPlaylistTargetSongs;
  const openEditSongsRef = useRef(openEditSongs);
  openEditSongsRef.current = openEditSongs;
  const setSongInfoModalTargetSongsRef = useRef(setSongInfoModalTargetSongs);
  setSongInfoModalTargetSongsRef.current = setSongInfoModalTargetSongs;
  const confirmDeleteSongsRef = useRef(confirmDeleteSongs);
  confirmDeleteSongsRef.current = confirmDeleteSongs;
  const openActionSheetRef = useRef(openActionSheet);
  openActionSheetRef.current = openActionSheet;
  const addSongsToPlaylistsByIdsRef = useRef(addSongsToPlaylistsByIds);
  addSongsToPlaylistsByIdsRef.current = addSongsToPlaylistsByIds;

  const handleNativeMenuAction = useCallback((targets: any[], key: string) => {
    if (!targets?.length) return;
    setTimeout(() => {
      if (key === 'add_pl_bulk' || key === 'add_pl') {
        setAddToPlaylistTargetSongsRef.current?.(targets);
      } else if (key.startsWith('add_pl_single:::')) {
        const plId = key.slice('add_pl_single:::'.length);
        void addSongsToPlaylistsByIdsRef.current(targets, new Set([plId]), false);
      } else if (key === 'edit') {
        openEditSongsRef.current?.(targets);
      } else if (key === 'info') {
        setSongInfoModalTargetSongsRef.current?.(targets);
      } else if (key === 'del_lib') {
        confirmDeleteSongsRef.current?.(targets);
      }
    }, 100);
  }, []);

  const handleToggleSelect = useCallback((uri: string) => {
    setSelectedSongUris((prev) => {
      const next = new Set(prev);
      if (next.has(uri)) next.delete(uri);
      else next.add(uri);
      return next;
    });
  }, []);

  const handleOpenAndroidActionSheet = useCallback((songs: any[]) => openActionSheetRef.current?.(songs), []);

  const toggleSelectAll = () => {
    if (selectedSongUris.size === filteredLibrary.length) setSelectedSongUris(new Set());
    else setSelectedSongUris(new Set(filteredLibrary.map((s: any) => s.localMusicUri)));
  };

  const selectedSongs = localLibrary.filter((s: any) => selectedSongUris.has(s.localMusicUri));
  const selectedSongsRef = useRef(selectedSongs);
  selectedSongsRef.current = selectedSongs;

  const availablePlaylistsForSelected = useMemo(() => {
    if (selectedSongs.length === 0) return [];
    const targetFnames = selectedSongs
      .map((s: any) => s?.musicFilename?.split(/[\\/]/).pop()?.toLowerCase())
      .filter(Boolean);
    if (targetFnames.length === 0) return [];
    return playlistCandidates.filter((pl) => targetFnames.some((fn: string) => !pl.fnames.has(fn)));
  }, [selectedSongs, playlistCandidates]);

  const headerLeftBtn = isSelectionMode ? (
    Platform.OS === 'ios' ? (
      <SwiftUIHost matchContents colorScheme={isDark ? 'dark' : 'light'}>
        <SwiftUIButton
          label={t('done_btn', language)}
          onPress={() => { setIsSelectionMode(false); setSelectedSongUris(new Set()); }}
          modifiers={[buttonStyle(useLiquidGlass ? 'glass' : 'bordered'), buttonBorderShape('capsule'), controlSize('large'), foregroundStyle(swiftUIColor)]}
        />
      </SwiftUIHost>
    ) : (
      <TouchableOpacity
        onPress={() => { setIsSelectionMode(false); setSelectedSongUris(new Set()); }}
        style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 18, backgroundColor: themeColor }}
      >
        <Text style={{ color: textColor, fontWeight: 'bold', fontSize: 13 }}>{t('done_btn', language)}</Text>
      </TouchableOpacity>
    )
  ) : undefined;

  const headerRightBtn = isSelectionMode ? (
    Platform.OS === 'ios' ? (
      selectedSongs.length > 0 ? (
        <SwiftUIHost key="manage_menu_active" matchContents colorScheme={isDark ? 'dark' : 'light'}>
          <SwiftUIMenu
            label={t('multiple_selection', language)}
            systemImage="ellipsis"
            modifiers={[buttonStyle(useLiquidGlass ? 'glass' : 'bordered'), controlSize('extraLarge'), labelStyle('iconOnly'), buttonBorderShape('circle'), foregroundStyle(swiftUIColor)]}
          >
            <SwiftUIMenu key="add_pl_sub" label={t('add_to_playlist', language)} systemImage="plus.circle">
              {availablePlaylistsForSelected.map((pl) => (
                <SwiftUIButton
                  key={`manage_sel_pl_${pl.id}`}
                  label={pl.name}
                  systemImage={pl.isSmart ? 'bolt' : 'music.note.list'}
                  onPress={() => handleNativeMenuAction(selectedSongsRef.current, `add_pl_single:::${pl.id}`)}
                />
              ))}
              {availablePlaylistsForSelected.length > 0 && <SwiftUIDivider key="manage_sel_pl_div" />}
              <SwiftUIButton
                key="manage_sel_pl_bulk"
                label={t('bulk_add_to_playlist', language)}
                systemImage="checklist"
                onPress={() => handleNativeMenuAction(selectedSongsRef.current, 'add_pl_bulk')}
              />
            </SwiftUIMenu>
            <SwiftUIButton label={t('edit_song_info', language)} systemImage="pencil" onPress={() => handleNativeMenuAction(selectedSongsRef.current, 'edit')} />
            <SwiftUIButton label={t('view_song_info', language)} systemImage="info.circle" onPress={() => handleNativeMenuAction(selectedSongsRef.current, 'info')} />
            <SwiftUIDivider />
            <SwiftUIButton label={t('delete_from_library', language)} systemImage="trash" role="destructive" onPress={() => handleNativeMenuAction(selectedSongsRef.current, 'del_lib')} />
          </SwiftUIMenu>
        </SwiftUIHost>
      ) : (
        <View style={{ opacity: 0.38 }}>
          <SwiftUIHost key="manage_menu_disabled" matchContents colorScheme={isDark ? 'dark' : 'light'}>
            <SwiftUIButton
              label={t('multiple_selection', language)}
              systemImage="ellipsis"
              onPress={() => {}}
              modifiers={[buttonStyle(useLiquidGlass ? 'glass' : 'bordered'), controlSize('extraLarge'), labelStyle('iconOnly'), buttonBorderShape('circle'), foregroundStyle(swiftUIColor), disabled(true)]}
            />
          </SwiftUIHost>
        </View>
      )
    ) : (
      <AnimatedMenuButton
        onPress={() => { if (selectedSongs.length > 0) openActionSheet(selectedSongs); }}
        isDark={isDark}
        textStyle={selectedSongs.length === 0 ? dynamicStyles.subText : dynamicStyles.text}
        disabled={selectedSongs.length === 0}
      />
    )
  ) : Platform.OS === 'ios' ? (
    <SwiftUIHost matchContents colorScheme={isDark ? 'dark' : 'light'}>
      <SwiftUIButton
        label={t('select_btn', language)}
        onPress={() => setIsSelectionMode(true)}
        modifiers={[buttonStyle(useLiquidGlass ? 'glass' : 'bordered'), buttonBorderShape('capsule'), controlSize('large'), foregroundStyle(swiftUIColor)]}
      />
    </SwiftUIHost>
  ) : (
    <TouchableOpacity onPress={() => setIsSelectionMode(true)} style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 18, backgroundColor: isDark ? '#2c2c2e' : '#e5e7eb' }}>
      <Text style={{ color: dynamicStyles.text, fontWeight: 'bold', fontSize: 13 }}>{t('select_btn', language)}</Text>
    </TouchableOpacity>
  );

  const keyExtractor = useCallback((item: any) => item.localMusicUri, []);
  const renderItem = useCallback(
    ({ item }: { item: any }) => (
      <ManageDataRow
        item={item}
        isSelected={selectedSongUris.has(item.localMusicUri)}
        isSelectionMode={isSelectionMode}
        isDark={isDark}
        useLiquidGlass={useLiquidGlass}
        themeColor={themeColor}
        textColor={textColor}
        dynamicStyles={dynamicStyles}
        baseMenuItems={baseMenuItems}
        playlistCandidates={playlistCandidates}
        addToPlaylistLabel={addToPlaylistLabel}
        bulkAddLabel={bulkAddLabel}
        AnimatedMenuButton={AnimatedMenuButton}
        language={language}
        onToggleSelect={handleToggleSelect}
        onNativeMenuAction={handleNativeMenuAction}
        onOpenAndroidActionSheet={handleOpenAndroidActionSheet}
      />
    ),
    [selectedSongUris, isSelectionMode, isDark, useLiquidGlass, themeColor, textColor, dynamicStyles, baseMenuItems, playlistCandidates, addToPlaylistLabel, bulkAddLabel, AnimatedMenuButton, language, handleToggleSelect, handleNativeMenuAction, handleOpenAndroidActionSheet]
  );

  return (
    <View style={{ flex: 1, backgroundColor: screenBg }}>
      <View style={{ position: 'absolute', top: -100, bottom: -100, left: -100, right: -100, backgroundColor: screenBg, zIndex: -1 }} />
      {renderHeader(t('manage_data_title', language), headerRightBtn, headerLeftBtn)}

      <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', height: 40, borderRadius: 12, paddingHorizontal: 12, backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card, borderWidth: 1, borderColor: dynamicStyles.border, overflow: 'hidden' }}>
          {useLiquidGlass && <GlassView pointerEvents="none" glassEffectStyle="regular" colorScheme={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />}
          <Ionicons name="search" size={16} color={dynamicStyles.subText} style={{ marginRight: 8 }} />
          <TextInput style={{ flex: 1, color: dynamicStyles.text, fontSize: 14 }} placeholder={t('search_song_placeholder', language)} placeholderTextColor={dynamicStyles.subText} value={searchSongQuery} onChangeText={setSearchSongQuery} clearButtonMode="while-editing" />
          {searchSongQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchSongQuery('')}>
              <Ionicons name="close-circle-sharp" size={16} color={dynamicStyles.subText} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {isSelectionMode && (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 10, backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)', borderBottomWidth: 1, borderBottomColor: dynamicStyles.border }}>
          <TouchableOpacity onPress={toggleSelectAll}>
            <Text style={{ color: themeColor, fontWeight: 'bold', fontSize: 13 }}>
              {selectedSongUris.size === filteredLibrary.length ? t('deselect_all', language) : t('select_all', language)}
            </Text>
          </TouchableOpacity>
          <Text style={{ color: dynamicStyles.subText, fontSize: 13 }}>
            {t('selected_count', language)}: <Text style={{ color: themeColor, fontWeight: 'bold' }}>{selectedSongUris.size}</Text> / {filteredLibrary.length} {t('songs_count', language)}
          </Text>
        </View>
      )}

      <FlatList
        data={filteredLibrary}
        extraData={{ isSelectionMode, selectedSongUris }}
        keyExtractor={keyExtractor}
        contentContainerStyle={safePadding}
        ListEmptyComponent={
          <View style={{ alignItems: 'center', marginTop: 80 }}>
            <Ionicons name="musical-notes-outline" size={70} color={dynamicStyles.border} />
            <Text style={{ color: dynamicStyles.subText, marginTop: 15, fontSize: 15, fontWeight: 'bold' }}>
              {searchSongQuery ? t('no_songs_found', language) : t('no_saved_songs', language)}
            </Text>
          </View>
        }
        renderItem={renderItem}
      />

      <ManageDataActionModals
        dynamicStyles={dynamicStyles}
        themeColor={themeColor}
        isDark={isDark}
        isLandscape={isLandscape}
        insets={insets}
        language={language}
        AnimatedCancelButton={AnimatedCancelButton}
        sheetAnim={sheetAnim}
        actionSheetTargetSongs={actionSheetTargetSongs}
        closeActionSheet={closeActionSheet}
        setAddToPlaylistTargetSongs={setAddToPlaylistTargetSongs}
        openEditSongs={openEditSongs}
        songInfoModalTargetSongs={songInfoModalTargetSongs}
        setSongInfoModalTargetSongs={setSongInfoModalTargetSongs}
        confirmDeleteSongs={confirmDeleteSongs}
        getCommonValue={getCommonValue}
      />

      <ManageDataAddPlaylistModal
        visible={!!addToPlaylistTargetSongs}
        targetSongs={addToPlaylistTargetSongs}
        availablePlaylists={availablePlaylistsForTarget}
        selectedPlaylistIds={selectedPlaylistsForTarget}
        setSelectedPlaylistIds={setSelectedPlaylistsForTarget}
        onClose={closeAddToPlaylistModal}
        onPressAdd={handlePressAddBtn}
        localLibrary={localLibrary}
        showPlaylistTypeIcon={showPlaylistTypeIcon}
        dynamicStyles={dynamicStyles}
        themeColor={themeColor}
        isDark={isDark}
        isLandscape={isLandscape}
        width={width}
        insets={insets}
        language={language}
      />
    </View>
  );
};