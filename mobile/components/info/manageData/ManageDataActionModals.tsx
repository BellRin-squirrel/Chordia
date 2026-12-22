import React from 'react';
import {
  Animated,
  Image,
  Modal,
  ScrollView,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { t } from '../../../utils/i18n';
import { areCustomEqualizersEqual, normalizeCustomEqualizer } from '../../../utils/equalizer';
import { DEFAULT_ICON } from './manageDataUtils';

interface ManageDataActionModalsProps {
  dynamicStyles: any;
  themeColor: string;
  isLandscape: boolean;
  insets: any;
  language: string;
  AnimatedCancelButton: any;
  sheetAnim: Animated.Value;
  actionSheetTargetSongs: any[] | null;
  closeActionSheet: (cb?: () => void) => void;
  setAddToPlaylistTargetSongs: (songs: any[] | null) => void;
  openEditSongs: (songs: any[]) => void;
  songInfoModalTargetSongs: any[] | null;
  setSongInfoModalTargetSongs: (songs: any[] | null) => void;
  confirmDeleteSongs: (songs: any[]) => void;
  getCommonValue: (songs: any[], key: string, fallback: string) => any;
}

export const ManageDataActionModals: React.FC<ManageDataActionModalsProps> = ({
  dynamicStyles,
  themeColor,
  isLandscape,
  insets,
  language,
  AnimatedCancelButton,
  sheetAnim,
  actionSheetTargetSongs,
  closeActionSheet,
  setAddToPlaylistTargetSongs,
  openEditSongs,
  songInfoModalTargetSongs,
  setSongInfoModalTargetSongs,
  confirmDeleteSongs,
  getCommonValue,
}) => {
  const isMultiAction = actionSheetTargetSongs && actionSheetTargetSongs.length > 1;
  const firstAction = actionSheetTargetSongs && actionSheetTargetSongs[0];
  const actionPreviewArt = isMultiAction
    ? DEFAULT_ICON
    : firstAction?.localImageUri
      ? { uri: firstAction.localImageUri }
      : DEFAULT_ICON;
  const actionPreviewTitle = isMultiAction
    ? `${t('multiple_selection', language)} (${actionSheetTargetSongs?.length} ${t('songs_count', language)})`
    : firstAction?.title || 'Untitled';
  const actionPreviewSub = isMultiAction
    ? t('multiple_selection', language)
    : firstAction?.artist || 'Unknown Artist';

  const infoSongs = songInfoModalTargetSongs || [];
  const isMultiInfo = infoSongs.length > 1;
  const firstInfo = infoSongs[0];
  const infoPreviewArt = isMultiInfo
    ? DEFAULT_ICON
    : firstInfo?.localImageUri
      ? { uri: firstInfo.localImageUri }
      : DEFAULT_ICON;
  const infoTitleText = isMultiInfo
    ? `${t('multiple_selection', language)} (${infoSongs.length} ${t('songs_count', language)})`
    : firstInfo?.title || 'Unknown';
  const infoSubText = isMultiInfo
    ? t('multiple_selection', language)
    : firstInfo?.artist || 'Unknown';

  const getCustomEqSummary = (songs: any[]) => {
    if (!songs || songs.length === 0) return '—';
    const normalized = songs.map((s) => normalizeCustomEqualizer(s?.customEqualizer));
    const first = normalized[0];
    const allSame = normalized.every((n) => areCustomEqualizersEqual(n, first));
    if (!allSame) return t('keep_label', language);
    if (!first) return t('custom_eq_none', language);
    return first.name || t('custom_eq_custom', language);
  };

  return (
    <>
      <Modal visible={!!actionSheetTargetSongs} transparent animationType="none">
        <TouchableWithoutFeedback onPress={() => closeActionSheet()}>
          <Animated.View
            style={{
              flex: 1,
              backgroundColor: 'rgba(0,0,0,0.6)',
              opacity: sheetAnim,
              justifyContent: 'flex-end',
              paddingHorizontal: 15,
              paddingTop: Math.max(insets?.top || 0, 20) + 10,
              paddingBottom: Math.max(insets?.bottom || 0, 20) + 15,
            }}
          >
            <TouchableWithoutFeedback>
              <Animated.View
                style={{
                  gap: 10,
                  transform: [{ translateY: sheetAnim.interpolate({ inputRange: [0, 1], outputRange: [300, 0] }) }],
                }}
              >
                <View style={{ backgroundColor: dynamicStyles.card, borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: dynamicStyles.border }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', padding: 15, borderBottomWidth: 1, borderBottomColor: dynamicStyles.border }}>
                    <Image source={actionPreviewArt} style={{ width: 40, height: 40, borderRadius: 8, marginRight: 12 }} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ color: dynamicStyles.text, fontWeight: 'bold', fontSize: 14 }} numberOfLines={1}>{actionPreviewTitle}</Text>
                      <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 2 }} numberOfLines={1}>{actionPreviewSub}</Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    style={{ flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12, borderBottomWidth: 1, borderBottomColor: dynamicStyles.border }}
                    onPress={() => {
                      const targets = actionSheetTargetSongs;
                      closeActionSheet(() => setAddToPlaylistTargetSongs(targets));
                    }}
                    activeOpacity={0.6}
                  >
                    <Ionicons name="add-circle-outline" size={22} color={themeColor} />
                    <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: '600' }}>{t('add_to_playlist', language)}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={{ flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12, borderBottomWidth: 1, borderBottomColor: dynamicStyles.border }}
                    onPress={() => {
                      const targets = actionSheetTargetSongs;
                      closeActionSheet(() => openEditSongs(targets || []));
                    }}
                    activeOpacity={0.6}
                  >
                    <Ionicons name="create-outline" size={22} color={themeColor} />
                    <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: '600' }}>{t('edit_song_info', language)}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={{ flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12, borderBottomWidth: 1, borderBottomColor: dynamicStyles.border }}
                    onPress={() => {
                      const targets = actionSheetTargetSongs;
                      closeActionSheet(() => setSongInfoModalTargetSongs(targets));
                    }}
                    activeOpacity={0.6}
                  >
                    <Ionicons name="information-circle-outline" size={22} color={themeColor} />
                    <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: '600' }}>{t('view_song_info', language)}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={{ flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 }}
                    onPress={() => {
                      const targets = actionSheetTargetSongs;
                      closeActionSheet(() => confirmDeleteSongs(targets || []));
                    }}
                    activeOpacity={0.6}
                  >
                    <Ionicons name="trash-outline" size={22} color="#ef4444" />
                    <Text style={{ color: '#ef4444', fontSize: 16, fontWeight: '600' }}>{t('delete_from_library', language)}</Text>
                  </TouchableOpacity>
                </View>

                <AnimatedCancelButton onPress={() => closeActionSheet()} dynamicStyles={dynamicStyles} label={t('cancel', language)} />
              </Animated.View>
            </TouchableWithoutFeedback>
          </Animated.View>
        </TouchableWithoutFeedback>
      </Modal>

      <Modal visible={!!songInfoModalTargetSongs} transparent animationType="none">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
          <View style={{ width: '100%', maxWidth: 440, maxHeight: isLandscape ? '85%' : '70%', flexShrink: 1, backgroundColor: dynamicStyles.card, borderRadius: 24, padding: 22, borderWidth: 1.5, borderColor: dynamicStyles.border, overflow: 'hidden' }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="information-circle" size={22} color={themeColor} />
                <Text style={{ color: dynamicStyles.text, fontSize: 18, fontWeight: 'bold' }}>{t('tag_info_title', language)}</Text>
              </View>
              <TouchableOpacity onPress={() => setSongInfoModalTargetSongs(null)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <Ionicons name="close-circle" size={26} color={dynamicStyles.subText} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 15 }}>
              <View style={{ alignItems: 'center', marginBottom: 18 }}>
                <Image source={infoPreviewArt} style={{ width: 90, height: 90, borderRadius: 14, marginBottom: 8 }} />
                <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: 'bold', textAlign: 'center' }}>{infoTitleText}</Text>
                <Text style={{ color: dynamicStyles.subText, fontSize: 13, marginTop: 2, textAlign: 'center' }}>{infoSubText}</Text>
              </View>

              <View style={{ gap: 10, backgroundColor: dynamicStyles.bg === '#000000' ? '#2c2c2e' : '#f2f2f7', padding: 14, borderRadius: 16 }}>
                {[
                  { l: t('selected_tracks_count', language), v: isMultiInfo ? `${infoSongs.length} ${t('songs_count', language)}` : undefined },
                  { l: t('album', language), v: getCommonValue(infoSongs, 'album', t('multiple_albums', language)) },
                  { l: t('artist', language), v: getCommonValue(infoSongs, 'artist', t('multiple_artists', language)) },
                  { l: t('composer', language), v: getCommonValue(infoSongs, 'composer', t('multiple_composers', language)) },
                  { l: t('genre', language), v: getCommonValue(infoSongs, 'genre', t('multiple_genres', language)) },
                  { l: t('track_number', language), v: isMultiInfo ? getCommonValue(infoSongs, 'track', t('various_numbers', language)) : firstInfo?.track },
                  { l: t('disc_number', language), v: isMultiInfo ? getCommonValue(infoSongs, 'disc', t('various_numbers', language)) : firstInfo?.disc },
                  { l: t('release_year', language), v: getCommonValue(infoSongs, 'year', t('multiple_years', language)) },
                  { l: t('isrc_code', language), v: isMultiInfo ? getCommonValue(infoSongs, 'isrc', '<維持>') : firstInfo?.isrc },
                  { l: t('custom_equalizer', language), v: getCustomEqSummary(infoSongs) },
                  { l: t('bpm', language), v: getCommonValue(infoSongs, 'bpm', t('various_bpm', language)) },
                  { l: t('filename', language), v: isMultiInfo ? undefined : firstInfo?.musicFilename?.split(/[\\/]/).pop() },
                  { l: t('lyrics', language), v: isMultiInfo ? (infoSongs.filter((s: any) => !!s.lyric).length > 0 ? `${infoSongs.filter((s: any) => !!s.lyric).length} ${t('lyrics_registered_count', language)}` : t('none', language)) : (firstInfo?.lyric ? t('registered', language) : t('none', language)) },
                ]
                  .filter((item) => item.v !== undefined)
                  .map((item, idx) => (
                    <View key={idx} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                      <Text style={{ color: dynamicStyles.subText, fontSize: 13, width: 120 }}>{item.l}</Text>
                      <Text style={{ color: dynamicStyles.text, fontSize: 13, fontWeight: '600', flex: 1, textAlign: 'right' }} numberOfLines={2}>
                        {item.v !== null && item.v !== '' ? String(item.v) : '—'}
                      </Text>
                    </View>
                  ))}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
};