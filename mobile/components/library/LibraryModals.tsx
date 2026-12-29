import React from 'react';
import { 
  View, Text, FlatList, TouchableOpacity, Animated, Image, 
  Modal, TouchableWithoutFeedback, ScrollView, KeyboardAvoidingView, Platform, StyleSheet 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import {
  Button as SwiftUIButton,
  Host as SwiftUIHost,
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
import { getPlaylistFirstArt, getPlaylistSongs } from '../../utils/playlistEvaluator';
import { t } from '../../utils/i18n';
import { GlassActionButton } from '../ui/GlassActionButton';
import { GlassTextInput } from '../ui/GlassTextInput';
import { SongCustomEqSection } from '../info/SongCustomEqSection';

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

export const LibraryModals = ({
  dynamicStyles, themeColor, textColor = '#ffffff', isDark, isLandscape, width, insets,
  actionSheetSong, closeActionSheet, sheetAnim,
  currentSelectionType, currentPlaylist, handleRemoveFromCurrentPlaylist, handleDeleteSongPermanently,
  songInfoModalTarget, setSongInfoModalTarget,
  addToPlaylistSong, closeAddToPlaylistModal, availablePlaylistsForSong,
  selectedPlaylistsForAdd, setSelectedPlaylistsForAdd, handleAddSongToPlaylists,
  editingSong, setEditingSong, editTitle, setEditTitle, editArtist, setEditArtist,
  editAlbum, setEditAlbum, editTrack, setEditTrack, editDisc, setEditDisc,
  editYear, setEditYear, editIsrc, setEditIsrc, editCustomEq, setEditCustomEq,
  editLyric, setEditLyric, saveEditedSong,
  openEditSongModal, setAddToPlaylistSong,
  showPlaylistTypeIcon, localLibrary, AnimatedCancelButton, language = 'ja'
}: any) => {

  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const swiftUIColor = toSwiftUIColor(themeColor);
  const swiftUISubColor = toSwiftUIColor(dynamicStyles.subText || '#8e8e93');
  const inputBgColor = dynamicStyles.bg === '#000000' ? '#2c2c2e' : '#f2f2f7';

  const glassTint = isDark ? 'rgba(28, 28, 32, 0.58)' : 'rgba(255, 255, 255, 0.64)';
  const glassReadabilityOverlay = isDark ? 'rgba(22, 22, 26, 0.24)' : 'rgba(255, 255, 255, 0.30)';
  const glassBorderColor = isDark ? 'rgba(255, 255, 255, 0.20)' : 'rgba(255, 255, 255, 0.78)';
  const backdropOverlayColor = isDark ? 'rgba(0, 0, 0, 0.42)' : 'rgba(0, 0, 0, 0.16)';
  const inputBorderColor = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(0, 0, 0, 0.10)';

  const addToPlaylistSongs = Array.isArray(addToPlaylistSong)
    ? addToPlaylistSong
    : (addToPlaylistSong ? [addToPlaylistSong] : []);
  const isAddModalVisible = addToPlaylistSongs.length > 0;

  const renderModalBackdropBlur = () => (
    <BlurView
      pointerEvents="none"
      intensity={Platform.OS === 'ios' ? 30 : 45}
      tint={isDark ? 'dark' : 'light'}
      style={[StyleSheet.absoluteFill, { backgroundColor: backdropOverlayColor }]}
    />
  );

  const renderLiquidGlassCardBackground = () =>
    useLiquidGlass ? (
      <>
        <GlassView
          pointerEvents="none"
          glassEffectStyle="regular"
          colorScheme={isDark ? 'dark' : 'light'}
          tintColor={glassTint}
          style={StyleSheet.absoluteFill}
        />
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: glassReadabilityOverlay }]}
        />
      </>
    ) : null;

  const renderLiquidCloseButton = (onPress: () => void) => {
    if (Platform.OS === 'ios') {
      return (
        <SwiftUIHost matchContents colorScheme={isDark ? 'dark' : 'light'}>
          <SwiftUIButton
            label={t('close', language)}
            systemImage="xmark"
            onPress={onPress}
            modifiers={[
              buttonStyle(useLiquidGlass ? 'glass' : 'bordered'),
              controlSize('regular'),
              labelStyle('iconOnly'),
              buttonBorderShape('circle'),
              foregroundStyle(swiftUISubColor),
            ]}
          />
        </SwiftUIHost>
      );
    }

    return (
      <GlassActionButton
        isDark={isDark}
        onPress={onPress}
        style={{
          width: 34,
          height: 34,
          borderRadius: 17,
          backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <Ionicons name="close" size={18} color={dynamicStyles.subText} />
      </GlassActionButton>
    );
  };

  const editInputContainerStyle = {
    height: 46,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: useLiquidGlass ? inputBorderColor : dynamicStyles.border,
    overflow: 'hidden' as const,
  };

  return (
    <>
      {/* 1. アクションメニュー */}
      <Modal visible={!!actionSheetSong} transparent animationType="none">
        <TouchableWithoutFeedback onPress={() => closeActionSheet()}>
          <Animated.View style={{ 
            flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', opacity: sheetAnim, 
            justifyContent: 'flex-end', paddingHorizontal: 15, 
            paddingTop: Math.max(insets?.top || 0, 20) + 10,
            paddingBottom: Math.max(insets?.bottom || 0, 20) + 15
          }}>
            <TouchableWithoutFeedback>
              <Animated.View style={{ gap: 10, transform: [{ translateY: sheetAnim.interpolate({ inputRange: [0, 1], outputRange: [300, 0] }) }] }}>
                <View style={{ backgroundColor: dynamicStyles.card, borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: dynamicStyles.border }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', padding: 15, borderBottomWidth: 1, borderBottomColor: dynamicStyles.border }}>
                    <Image source={actionSheetSong?.localImageUri ? { uri: actionSheetSong.localImageUri } : DEFAULT_ICON} style={{ width: 40, height: 40, borderRadius: 8, marginRight: 12 }} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ color: dynamicStyles.text, fontWeight: 'bold', fontSize: 14 }} numberOfLines={1}>{actionSheetSong?.title || 'Untitled'}</Text>
                      <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 2 }} numberOfLines={1}>{actionSheetSong?.artist || 'Unknown Artist'}</Text>
                    </View>
                  </View>

                  <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12, borderBottomWidth: 1, borderBottomColor: dynamicStyles.border }} onPress={() => { const target = actionSheetSong; closeActionSheet(() => setAddToPlaylistSong([target])); }} activeOpacity={0.6}>
                    <Ionicons name="add-circle-outline" size={22} color={themeColor} />
                    <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: '600' }}>{t('add_to_playlist', language)}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12, borderBottomWidth: 1, borderBottomColor: dynamicStyles.border }} onPress={() => { const target = actionSheetSong; closeActionSheet(() => openEditSongModal(target)); }} activeOpacity={0.6}>
                    <Ionicons name="create-outline" size={22} color={themeColor} />
                    <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: '600' }}>{t('edit_song_info', language)}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12, borderBottomWidth: (currentSelectionType === 'PLAYLIST' && !currentPlaylist?.isAll) ? 1 : 0, borderBottomColor: dynamicStyles.border }} onPress={() => { const target = actionSheetSong; closeActionSheet(() => setSongInfoModalTarget(target)); }} activeOpacity={0.6}>
                    <Ionicons name="information-circle-outline" size={22} color={themeColor} />
                    <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: '600' }}>{t('view_song_info', language)}</Text>
                  </TouchableOpacity>

                  {currentSelectionType === 'PLAYLIST' && !currentPlaylist?.isAll && (
                    <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12, borderBottomWidth: 1, borderBottomColor: dynamicStyles.border }} onPress={() => { const target = actionSheetSong; closeActionSheet(() => handleRemoveFromCurrentPlaylist(target)); }} activeOpacity={0.6}>
                      <Ionicons name="remove-circle-outline" size={22} color="#ef4444" />
                      <Text style={{ color: '#ef4444', fontSize: 16, fontWeight: '600' }}>{t('remove_from_this_playlist', language)}</Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 }} onPress={() => { const target = actionSheetSong; closeActionSheet(() => handleDeleteSongPermanently(target)); }} activeOpacity={0.6}>
                    <Ionicons name="trash-outline" size={22} color="#ef4444" />
                    <Text style={{ color: '#ef4444', fontSize: 16, fontWeight: '600' }}>{t('delete_from_library_permanently', language)}</Text>
                  </TouchableOpacity>
                </View>

                <AnimatedCancelButton onPress={() => closeActionSheet()} dynamicStyles={dynamicStyles} label={t('cancel', language)} />
              </Animated.View>
            </TouchableWithoutFeedback>
          </Animated.View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* 2. タグ情報ポップアップ */}
      <Modal visible={!!songInfoModalTarget} transparent animationType="fade" supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
        <View style={{ 
          flex: 1, justifyContent: 'center', alignItems: 'center', 
          paddingHorizontal: 20, paddingTop: Math.max(insets?.top || 0, 20), paddingBottom: Math.max(insets?.bottom || 0, 20) 
        }}>
          {renderModalBackdropBlur()}
          <View style={{
            width: '100%',
            maxWidth: 440,
            maxHeight: isLandscape ? '85%' : '75%',
            flexShrink: 1,
            backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card,
            borderRadius: 24,
            padding: 22,
            borderWidth: useLiquidGlass ? StyleSheet.hairlineWidth : 1.5,
            borderColor: useLiquidGlass ? glassBorderColor : dynamicStyles.border,
            overflow: 'hidden',
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 10 },
            shadowOpacity: isDark ? 0.35 : 0.14,
            shadowRadius: 20,
            elevation: 12,
          }}>
            {renderLiquidGlassCardBackground()}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="information-circle" size={22} color={themeColor} />
                <Text style={{ color: dynamicStyles.text, fontSize: 18, fontWeight: 'bold' }}>{t('tag_info_title', language)}</Text>
              </View>
              {renderLiquidCloseButton(() => setSongInfoModalTarget(null))}
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 15 }}>
              <View style={{ alignItems: 'center', marginBottom: 18 }}>
                <Image source={songInfoModalTarget?.localImageUri ? { uri: songInfoModalTarget.localImageUri } : DEFAULT_ICON} style={{ width: 90, height: 90, borderRadius: 14, marginBottom: 8 }} />
                <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: 'bold', textAlign: 'center' }}>{songInfoModalTarget?.title || 'Unknown'}</Text>
                <Text style={{ color: dynamicStyles.subText, fontSize: 13, marginTop: 2, textAlign: 'center' }}>{songInfoModalTarget?.artist || 'Unknown'}</Text>
              </View>

              <View style={{
                gap: 10,
                backgroundColor: useLiquidGlass
                  ? (isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.56)')
                  : (isDark ? '#2c2c2e' : '#f2f2f7'),
                padding: 14,
                borderRadius: 16,
                borderWidth: useLiquidGlass ? StyleSheet.hairlineWidth : 0,
                borderColor: inputBorderColor,
              }}>
                {[
                  { l: t('album', language), v: songInfoModalTarget?.album },
                  { l: t('album_artist', language), v: songInfoModalTarget?.album_artist || songInfoModalTarget?.albumArtist },
                  { l: t('composer', language), v: songInfoModalTarget?.composer },
                  { l: t('genre', language), v: songInfoModalTarget?.genre },
                  { l: t('track_number', language), v: songInfoModalTarget?.track },
                  { l: t('disc_number', language), v: songInfoModalTarget?.disc },
                  { l: t('release_year', language), v: songInfoModalTarget?.year },
                  { l: t('bpm', language), v: songInfoModalTarget?.bpm },
                  { l: t('isrc_code', language), v: songInfoModalTarget?.isrc },
                  { l: t('custom_equalizer', language), v: songInfoModalTarget?.customEqualizer?.name || (songInfoModalTarget?.customEqualizer ? t('custom_eq_custom', language) : undefined) },
                  { l: t('comment', language), v: songInfoModalTarget?.comment },
                  { l: t('filename', language), v: songInfoModalTarget?.musicFilename?.split(/[\\/]/).pop() },
                  { l: t('lyrics', language), v: songInfoModalTarget?.lyric ? t('registered', language) : t('none', language) },
                ].map((item, idx) => (
                  <View key={idx} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                    <Text style={{ color: dynamicStyles.subText, fontSize: 13, width: 130 }}>{item.l}</Text>
                    <Text style={{ color: dynamicStyles.text, fontSize: 13, fontWeight: '600', flex: 1, textAlign: 'right' }} numberOfLines={2}>
                      {item.v !== undefined && item.v !== null && item.v !== '' ? String(item.v) : '—'}
                    </Text>
                  </View>
                ))}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* 3. プレイリスト一括選択モーダル */}
      <Modal visible={isAddModalVisible} transparent animationType="fade" supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
        <View style={{ 
          flex: 1, justifyContent: 'center', alignItems: 'center',
          paddingHorizontal: 20, paddingTop: Math.max(insets?.top || 0, 20), paddingBottom: Math.max(insets?.bottom || 0, 20)
        }}>
          {renderModalBackdropBlur()}
          <View style={{
            width: isLandscape ? Math.min(width * 0.9, 600) : '90%',
            maxHeight: isLandscape ? '85%' : '70%',
            flexShrink: 1,
            backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card,
            borderRadius: 24,
            padding: 22,
            borderWidth: useLiquidGlass ? StyleSheet.hairlineWidth : 1.5,
            borderColor: useLiquidGlass ? glassBorderColor : dynamicStyles.border,
            overflow: 'hidden',
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 10 },
            shadowOpacity: isDark ? 0.35 : 0.14,
            shadowRadius: 20,
            elevation: 12,
          }}>
            {renderLiquidGlassCardBackground()}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <View style={{ flex: 1, marginRight: 10 }}>
                <Text style={{ color: dynamicStyles.text, fontSize: 17, fontWeight: 'bold' }} numberOfLines={1}>{t('add_to_playlist', language)}</Text>
                <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 3 }} numberOfLines={1}>
                  {addToPlaylistSongs.length > 1
                    ? t('add_to_playlist_desc_multi', language).replace('{count}', String(addToPlaylistSongs.length))
                    : `「${addToPlaylistSongs[0]?.title || 'Track'}」${t('add_to_playlist_desc_single', language)}`}
                </Text>
              </View>
              {renderLiquidCloseButton(closeAddToPlaylistModal)}
            </View>

            <FlatList
              data={availablePlaylistsForSong}
              keyExtractor={(item) => item.id}
              style={{ marginVertical: 8, flexShrink: 1 }}
              contentContainerStyle={{ paddingVertical: 8, paddingBottom: 15 }}
              ListEmptyComponent={
                <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 40 }}>
                  <Ionicons name="information-circle-outline" size={48} color={dynamicStyles.subText} />
                  <Text style={{ color: dynamicStyles.subText, marginTop: 12, fontSize: 14, fontWeight: 'bold', textAlign: 'center', lineHeight: 20 }}>
                    {t('no_available_playlists', language)}
                  </Text>
                </View>
              }
              renderItem={({ item }) => {
                const isSmart = item.type === 'smart';
                const artSource = getPlaylistFirstArt(item, localLibrary);
                const count = getPlaylistSongs(item, localLibrary).length;
                const isSelected = selectedPlaylistsForAdd.has(item.id);

                const rowBg = useLiquidGlass
                  ? (isSelected
                      ? (isDark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.86)')
                      : (isDark ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.60)'))
                  : (isDark ? '#2c2c2e' : '#f2f2f7');

                return (
                  <TouchableOpacity
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      padding: 12,
                      borderRadius: 14,
                      backgroundColor: rowBg,
                      marginBottom: 10,
                      borderWidth: isSelected ? 1.5 : (useLiquidGlass ? StyleSheet.hairlineWidth : 1),
                      borderColor: isSelected ? themeColor : (useLiquidGlass ? inputBorderColor : dynamicStyles.border),
                    }}
                    onPress={() => {
                      const next = new Set(selectedPlaylistsForAdd);
                      if (next.has(item.id)) next.delete(item.id);
                      else next.add(item.id);
                      setSelectedPlaylistsForAdd(next);
                    }}
                    activeOpacity={0.6}
                  >
                    <View style={{ marginRight: 12 }}>
                      <Ionicons name={isSelected ? "checkbox" : "square-outline"} size={22} color={isSelected ? themeColor : dynamicStyles.subText} />
                    </View>
                    <Image source={artSource?.uri ? { uri: artSource.uri } : DEFAULT_ICON} style={{ width: 46, height: 46, borderRadius: 8, marginRight: 12 }} />
                    <View style={{ flex: 1, minWidth: 0, marginRight: 10 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        {showPlaylistTypeIcon && (
                          <Ionicons name={isSmart ? "flash" : "musical-notes"} size={14} color={themeColor} style={{ marginRight: 5 }} />
                        )}
                        <Text style={{ color: dynamicStyles.text, fontSize: 15, fontWeight: 'bold', flex: 1 }} numberOfLines={1}>{item.playlistName}</Text>
                      </View>
                      <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 3 }}>
                        {count} {t('songs_count', language)} {isSmart ? `• ${t('smart_playlist_label', language)}` : ''}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              }}
            />

            {Platform.OS === 'ios' ? (
              <SwiftUIHost
                style={{ width: '100%', height: 50, marginTop: 10 }}
                colorScheme={isDark ? 'dark' : 'light'}
              >
                <SwiftUIButton
                  label={selectedPlaylistsForAdd.size > 0 ? `${selectedPlaylistsForAdd.size} ${t('add_selected_count', language)}` : t('select_playlist_btn', language)}
                  onPress={handleAddSongToPlaylists}
                  modifiers={[
                    buttonStyle(useLiquidGlass ? 'glass' : 'bordered'),
                    buttonBorderShape('capsule'),
                    controlSize('large'),
                    foregroundStyle(selectedPlaylistsForAdd.size > 0 ? swiftUIColor : swiftUISubColor),
                    frame({ maxWidth: Infinity, maxHeight: Infinity }),
                    disabled(selectedPlaylistsForAdd.size === 0),
                  ]}
                />
              </SwiftUIHost>
            ) : (
              <GlassActionButton
                isDark={isDark}
                glassTintColor={selectedPlaylistsForAdd.size > 0 ? themeColor : undefined}
                style={{
                  height: 50,
                  borderRadius: 25,
                  backgroundColor: selectedPlaylistsForAdd.size > 0 ? themeColor : '#6b7280',
                  justifyContent: 'center',
                  alignItems: 'center',
                  marginTop: 10,
                  opacity: selectedPlaylistsForAdd.size > 0 ? 1 : 0.5,
                }}
                disabled={selectedPlaylistsForAdd.size === 0}
                onPress={handleAddSongToPlaylists}
              >
                <Text style={{ color: selectedPlaylistsForAdd.size > 0 ? textColor : '#fff', fontSize: 15, fontWeight: 'bold' }}>
                  {selectedPlaylistsForAdd.size > 0 ? `${selectedPlaylistsForAdd.size} ${t('add_selected_count', language)}` : t('select_playlist_btn', language)}
                </Text>
              </GlassActionButton>
            )}
          </View>
        </View>
      </Modal>

      {/* 4. 楽曲情報編集モーダル */}
      <Modal visible={!!editingSong} transparent animationType="fade" supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
        <KeyboardAvoidingView 
          style={{ 
            flex: 1, justifyContent: 'center', alignItems: 'center', 
            paddingHorizontal: 20, paddingTop: Math.max(insets?.top || 0, 20), paddingBottom: Math.max(insets?.bottom || 0, 20) 
          }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {renderModalBackdropBlur()}
          <View style={{
            width: '100%',
            maxWidth: 460,
            maxHeight: isLandscape ? '88%' : '78%',
            flexShrink: 1,
            backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card,
            borderRadius: 24,
            padding: 22,
            borderWidth: useLiquidGlass ? StyleSheet.hairlineWidth : 1.5,
            borderColor: useLiquidGlass ? glassBorderColor : dynamicStyles.border,
            overflow: 'hidden',
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 10 },
            shadowOpacity: isDark ? 0.35 : 0.14,
            shadowRadius: 20,
            elevation: 12,
          }}>
            {renderLiquidGlassCardBackground()}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 }}>
              <Text style={{ color: dynamicStyles.text, fontSize: 18, fontWeight: 'bold' }}>{t('edit_song_title', language)}</Text>
              {renderLiquidCloseButton(() => setEditingSong(null))}
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 10 }}>
              <View style={{ gap: 12 }}>
                <View>
                  <Text style={{ color: dynamicStyles.subText, fontSize: 12, fontWeight: 'bold', marginBottom: 5, marginLeft: 4 }}>{t('song_title', language)}</Text>
                  <GlassTextInput
                    isDark={isDark}
                    backgroundColor={inputBgColor}
                    containerStyle={editInputContainerStyle}
                    inputStyle={{ color: dynamicStyles.text, fontSize: 15, fontWeight: '600', paddingHorizontal: 14 }}
                    value={editTitle}
                    onChangeText={setEditTitle}
                    placeholder={t('song_title_placeholder', language)}
                    placeholderTextColor={dynamicStyles.subText}
                  />
                </View>

                <View>
                  <Text style={{ color: dynamicStyles.subText, fontSize: 12, fontWeight: 'bold', marginBottom: 5, marginLeft: 4 }}>{t('artist', language)}</Text>
                  <GlassTextInput
                    isDark={isDark}
                    backgroundColor={inputBgColor}
                    containerStyle={editInputContainerStyle}
                    inputStyle={{ color: dynamicStyles.text, fontSize: 15, paddingHorizontal: 14 }}
                    value={editArtist}
                    onChangeText={setEditArtist}
                    placeholder={t('artist_placeholder', language)}
                    placeholderTextColor={dynamicStyles.subText}
                  />
                </View>

                <View>
                  <Text style={{ color: dynamicStyles.subText, fontSize: 12, fontWeight: 'bold', marginBottom: 5, marginLeft: 4 }}>{t('album', language)}</Text>
                  <GlassTextInput
                    isDark={isDark}
                    backgroundColor={inputBgColor}
                    containerStyle={editInputContainerStyle}
                    inputStyle={{ color: dynamicStyles.text, fontSize: 15, paddingHorizontal: 14 }}
                    value={editAlbum}
                    onChangeText={setEditAlbum}
                    placeholder={t('album_placeholder', language)}
                    placeholderTextColor={dynamicStyles.subText}
                  />
                </View>

                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: dynamicStyles.subText, fontSize: 12, fontWeight: 'bold', marginBottom: 5, marginLeft: 4 }}>{t('track_number', language)}</Text>
                    <GlassTextInput
                      isDark={isDark}
                      backgroundColor={inputBgColor}
                      containerStyle={editInputContainerStyle}
                      inputStyle={{ color: dynamicStyles.text, fontSize: 15, paddingHorizontal: 14 }}
                      value={editTrack}
                      onChangeText={setEditTrack}
                      placeholder="1"
                      placeholderTextColor={dynamicStyles.subText}
                      keyboardType="number-pad"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: dynamicStyles.subText, fontSize: 12, fontWeight: 'bold', marginBottom: 5, marginLeft: 4 }}>{t('disc_number', language)}</Text>
                    <GlassTextInput
                      isDark={isDark}
                      backgroundColor={inputBgColor}
                      containerStyle={editInputContainerStyle}
                      inputStyle={{ color: dynamicStyles.text, fontSize: 15, paddingHorizontal: 14 }}
                      value={editDisc}
                      onChangeText={setEditDisc}
                      placeholder="1"
                      placeholderTextColor={dynamicStyles.subText}
                      keyboardType="number-pad"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: dynamicStyles.subText, fontSize: 12, fontWeight: 'bold', marginBottom: 5, marginLeft: 4 }}>{t('release_year', language)}</Text>
                    <GlassTextInput
                      isDark={isDark}
                      backgroundColor={inputBgColor}
                      containerStyle={editInputContainerStyle}
                      inputStyle={{ color: dynamicStyles.text, fontSize: 15, paddingHorizontal: 14 }}
                      value={editYear}
                      onChangeText={setEditYear}
                      placeholder="2026"
                      placeholderTextColor={dynamicStyles.subText}
                      keyboardType="number-pad"
                    />
                  </View>
                </View>

                <View>
                  <Text style={{ color: dynamicStyles.subText, fontSize: 12, fontWeight: 'bold', marginBottom: 5, marginLeft: 4 }}>{t('isrc_code', language)}</Text>
                  <GlassTextInput
                    isDark={isDark}
                    backgroundColor={inputBgColor}
                    containerStyle={editInputContainerStyle}
                    inputStyle={{
                      color: dynamicStyles.text,
                      fontSize: 15,
                      fontWeight: '600',
                      paddingHorizontal: 14,
                      fontVariant: ['tabular-nums'],
                    }}
                    value={editIsrc}
                    onChangeText={(text) => setEditIsrc && setEditIsrc(text.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    placeholder="JPPO02100860"
                    placeholderTextColor={dynamicStyles.subText}
                    maxLength={12}
                    autoCapitalize="characters"
                    autoCorrect={false}
                  />
                </View>

                {setEditCustomEq && (
                  <SongCustomEqSection
                    value={editCustomEq}
                    onChange={setEditCustomEq}
                    dynamicStyles={dynamicStyles}
                    themeColor={themeColor}
                    textColor={textColor}
                    isDark={isDark}
                    isMulti={false}
                    language={language}
                  />
                )}

                <View>
                  <Text style={{ color: dynamicStyles.subText, fontSize: 12, fontWeight: 'bold', marginBottom: 5, marginLeft: 4 }}>{t('lyrics', language)}</Text>
                  <GlassTextInput
                    isDark={isDark}
                    backgroundColor={inputBgColor}
                    containerStyle={{
                      minHeight: 100,
                      maxHeight: 160,
                      borderRadius: 14,
                      borderWidth: StyleSheet.hairlineWidth,
                      borderColor: useLiquidGlass ? inputBorderColor : dynamicStyles.border,
                      overflow: 'hidden',
                    }}
                    inputStyle={{
                      color: dynamicStyles.text,
                      fontSize: 14,
                      lineHeight: 20,
                      padding: 14,
                      textAlignVertical: 'top',
                    }}
                    value={editLyric}
                    onChangeText={setEditLyric}
                    placeholder={t('lyrics_placeholder', language)}
                    placeholderTextColor={dynamicStyles.subText}
                    multiline
                  />
                </View>

                {Platform.OS === 'ios' ? (
                  <SwiftUIHost
                    style={{ width: '100%', height: 50, marginTop: 10 }}
                    colorScheme={isDark ? 'dark' : 'light'}
                  >
                    <SwiftUIButton
                      label={t('save_changes_btn', language)}
                      onPress={saveEditedSong}
                      modifiers={[
                        buttonStyle(useLiquidGlass ? 'glass' : 'bordered'),
                        buttonBorderShape('capsule'),
                        controlSize('large'),
                        foregroundStyle(swiftUIColor),
                        frame({ maxWidth: Infinity, maxHeight: Infinity }),
                      ]}
                    />
                  </SwiftUIHost>
                ) : (
                  <GlassActionButton
                    isDark={isDark}
                    glassTintColor={themeColor}
                    style={{ height: 48, borderRadius: 24, backgroundColor: themeColor, justifyContent: 'center', alignItems: 'center', marginTop: 10 }}
                    onPress={saveEditedSong}
                  >
                    <Text style={{ color: textColor, fontSize: 15, fontWeight: 'bold' }}>{t('save_changes_btn', language)}</Text>
                  </GlassActionButton>
                )}
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
};