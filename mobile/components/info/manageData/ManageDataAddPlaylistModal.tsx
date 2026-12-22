import React from 'react';
import { FlatList, Image, Modal, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getPlaylistFirstArt, getPlaylistSongs } from '../../../utils/playlistEvaluator';
import { t } from '../../../utils/i18n';
import { DEFAULT_ICON } from './manageDataUtils';

interface ManageDataAddPlaylistModalProps {
  visible: boolean;
  targetSongs: any[] | null;
  availablePlaylists: any[];
  selectedPlaylistIds: Set<string>;
  setSelectedPlaylistIds: (next: Set<string>) => void;
  confirmingSmartConvert: boolean;
  setConfirmingSmartConvert: (v: boolean) => void;
  onClose: () => void;
  onPressAdd: () => void;
  onExecuteAdd: () => void;
  localLibrary: any[];
  showPlaylistTypeIcon: boolean;
  dynamicStyles: any;
  themeColor: string;
  isDark: boolean;
  isLandscape: boolean;
  width: number;
  insets: any;
  language: string;
}

export const ManageDataAddPlaylistModal: React.FC<ManageDataAddPlaylistModalProps> = ({
  visible,
  targetSongs,
  availablePlaylists,
  selectedPlaylistIds,
  setSelectedPlaylistIds,
  confirmingSmartConvert,
  setConfirmingSmartConvert,
  onClose,
  onPressAdd,
  onExecuteAdd,
  localLibrary,
  showPlaylistTypeIcon,
  dynamicStyles,
  themeColor,
  isDark,
  isLandscape,
  width,
  insets,
  language,
}) => (
  <Modal visible={visible} transparent animationType="none" supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
    <View
      style={{
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.65)',
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: Math.max(insets?.top || 0, 20),
        paddingBottom: Math.max(insets?.bottom || 0, 20),
      }}
    >
      <View
        style={{
          width: isLandscape ? Math.min(width * 0.9, 600) : '90%',
          maxHeight: isLandscape ? '85%' : '70%',
          flexShrink: 1,
          backgroundColor: dynamicStyles.card,
          borderRadius: 24,
          padding: 22,
          borderWidth: 1.5,
          borderColor: dynamicStyles.border,
          overflow: 'hidden',
        }}
      >
        {confirmingSmartConvert ? (
          <View style={{ paddingVertical: 10, alignItems: 'center' }}>
            <Ionicons name="warning-outline" size={50} color="#f59e0b" style={{ marginBottom: 12 }} />
            <Text style={{ color: dynamicStyles.text, fontSize: 17, fontWeight: 'bold', marginBottom: 10, textAlign: 'center' }}>
              {t('smart_convert_confirm_title', language)}
            </Text>
            <Text style={{ color: dynamicStyles.subText, fontSize: 13, lineHeight: 20, textAlign: 'center', marginBottom: 20 }}>
              {t('smart_convert_confirm_desc', language)}
            </Text>

            <View style={{ flexDirection: 'row', gap: 10, width: '100%' }}>
              <TouchableOpacity
                style={{ flex: 1, height: 48, borderRadius: 24, backgroundColor: isDark ? '#2c2c2e' : '#e5e7eb', justifyContent: 'center', alignItems: 'center' }}
                onPress={() => setConfirmingSmartConvert(false)}
              >
                <Text style={{ color: dynamicStyles.text, fontWeight: 'bold', fontSize: 14 }}>{t('back', language)}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{ flex: 1.3, height: 48, borderRadius: 24, backgroundColor: '#ef4444', justifyContent: 'center', alignItems: 'center' }}
                onPress={onExecuteAdd}
              >
                <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 14 }}>{t('convert_and_add', language)}</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <View style={{ flex: 1, marginRight: 10 }}>
                <Text style={{ color: dynamicStyles.text, fontSize: 17, fontWeight: 'bold' }} numberOfLines={1}>
                  {t('add_to_playlist', language)}
                </Text>
                <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 3 }} numberOfLines={1}>
                  {targetSongs && targetSongs.length > 1
                    ? t('add_to_playlist_desc_multi', language).replace('{count}', String(targetSongs.length))
                    : `「${targetSongs?.[0]?.title || 'Track'}」${t('add_to_playlist_desc_single', language)}`}
                </Text>
              </View>
              <TouchableOpacity onPress={onClose} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} activeOpacity={0.6}>
                <Ionicons name="close-circle" size={28} color={dynamicStyles.subText} />
              </TouchableOpacity>
            </View>

            <FlatList
              data={availablePlaylists}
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
                const isSelected = selectedPlaylistIds.has(item.id);

                return (
                  <TouchableOpacity
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      padding: 12,
                      borderRadius: 14,
                      backgroundColor: dynamicStyles.bg === '#000000' ? '#2c2c2e' : '#f2f2f7',
                      marginBottom: 10,
                      borderWidth: 1,
                      borderColor: isSelected ? themeColor : dynamicStyles.border,
                    }}
                    onPress={() => {
                      const next = new Set(selectedPlaylistIds);
                      if (next.has(item.id)) next.delete(item.id);
                      else next.add(item.id);
                      setSelectedPlaylistIds(next);
                    }}
                    activeOpacity={0.6}
                  >
                    <View style={{ marginRight: 12 }}>
                      <Ionicons name={isSelected ? 'checkbox' : 'square-outline'} size={22} color={isSelected ? themeColor : dynamicStyles.subText} />
                    </View>
                    <Image source={artSource?.uri ? { uri: artSource.uri } : DEFAULT_ICON} style={{ width: 46, height: 46, borderRadius: 8, marginRight: 12 }} />
                    <View style={{ flex: 1, minWidth: 0, marginRight: 10 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        {showPlaylistTypeIcon && (
                          <Ionicons name={isSmart ? 'flash' : 'musical-notes'} size={14} color={themeColor} style={{ marginRight: 5 }} />
                        )}
                        <Text style={{ color: dynamicStyles.text, fontSize: 15, fontWeight: 'bold', flex: 1 }} numberOfLines={1}>
                          {item.playlistName}
                        </Text>
                      </View>
                      <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 3 }}>
                        {count} {t('songs_count', language)} {isSmart ? `• ${t('smart_playlist_label', language)}` : ''}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              }}
            />

            <TouchableOpacity
              style={{
                height: 50,
                borderRadius: 25,
                backgroundColor: selectedPlaylistIds.size > 0 ? themeColor : '#6b7280',
                justifyContent: 'center',
                alignItems: 'center',
                marginTop: 10,
                opacity: selectedPlaylistIds.size > 0 ? 1 : 0.5,
              }}
              disabled={selectedPlaylistIds.size === 0}
              onPress={onPressAdd}
            >
              <Text style={{ color: '#fff', fontSize: 15, fontWeight: 'bold' }}>
                {selectedPlaylistIds.size > 0
                  ? `${selectedPlaylistIds.size} ${t('add_selected_count', language)}`
                  : t('select_playlist_btn', language)}
              </Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </View>
  </Modal>
);
