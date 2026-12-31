import React from 'react';
import { FlatList, Image, Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import {
  Button as SwiftUIButton,
  GlassEffectContainer,
  Host as SwiftUIHost,
  Spacer,
  VStack,
} from '@expo/ui/swift-ui';
import {
  background,
  buttonBorderShape,
  buttonStyle,
  controlSize,
  disabled,
  foregroundStyle,
  frame,
  glassEffect,
  labelStyle,
} from '@expo/ui/swift-ui/modifiers';
import { getPlaylistFirstArt, getPlaylistSongs } from '../../../utils/playlistEvaluator';
import { t } from '../../../utils/i18n';
import { GlassActionButton } from '../../ui/GlassActionButton';
import { DEFAULT_ICON, toSwiftUIColor } from './manageDataUtils';

interface ManageDataAddPlaylistModalProps {
  visible: boolean;
  targetSongs: any[] | null;
  availablePlaylists: any[];
  selectedPlaylistIds: Set<string>;
  setSelectedPlaylistIds: (next: Set<string>) => void;
  confirmingSmartConvert?: boolean;
  setConfirmingSmartConvert?: (v: boolean) => void;
  onClose: () => void;
  onPressAdd: () => void;
  onExecuteAdd?: () => void;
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
  onClose,
  onPressAdd,
  localLibrary,
  showPlaylistTypeIcon,
  dynamicStyles,
  themeColor,
  isDark,
  isLandscape,
  width,
  insets,
  language,
}) => {
  if (!visible) return null;

  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const swiftUIColor = toSwiftUIColor(themeColor);
  const swiftUISubColor = toSwiftUIColor(dynamicStyles.subText || '#8e8e93');

  const glassBorderColor = isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(255, 255, 255, 0.78)';
  const backdropOverlayColor = isDark ? 'rgba(0, 0, 0, 0.48)' : 'rgba(0, 0, 0, 0.20)';
  const innerInputBorder = useLiquidGlass
    ? (isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(0, 0, 0, 0.10)')
    : dynamicStyles.border;

  return (
    <Modal visible={true} transparent animationType="fade" supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']} onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          backgroundColor: backdropOverlayColor,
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
          }}
        >
          {useLiquidGlass && (
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <SwiftUIHost style={StyleSheet.absoluteFill} colorScheme={isDark ? 'dark' : 'light'}>
                <GlassEffectContainer spacing={0}>
                  <VStack
                    modifiers={[
                      frame({ maxWidth: Infinity, maxHeight: Infinity }),
                      glassEffect({
                        shape: 'roundedRectangle',
                        cornerRadius: 24,
                        glass: { variant: 'regular', interactive: false },
                      }),
                    ]}
                  >
                    <VStack
                      modifiers={[
                        frame({ maxWidth: Infinity, maxHeight: Infinity }),
                        background(isDark ? '#1C1C1E8A' : '#FFFFFFAA'),
                      ]}
                    >
                      <Spacer />
                    </VStack>
                  </VStack>
                </GlassEffectContainer>
              </SwiftUIHost>
            </View>
          )}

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
            {Platform.OS === 'ios' ? (
              <SwiftUIHost matchContents colorScheme={isDark ? 'dark' : 'light'}>
                <SwiftUIButton
                  label={t('close', language)}
                  systemImage="xmark"
                  onPress={onClose}
                  modifiers={[
                    buttonStyle(useLiquidGlass ? 'glass' : 'bordered'),
                    controlSize('regular'),
                    labelStyle('iconOnly'),
                    buttonBorderShape('circle'),
                    foregroundStyle(swiftUISubColor),
                  ]}
                />
              </SwiftUIHost>
            ) : (
              <GlassActionButton
                isDark={isDark}
                onPress={onClose}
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
            )}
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

              const rowBg = useLiquidGlass
                ? (isSelected
                    ? (isDark ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.88)')
                    : (isDark ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.62)'))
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
                    borderColor: isSelected ? themeColor : innerInputBorder,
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

          {Platform.OS === 'ios' ? (
            <SwiftUIHost
              style={{ width: '100%', height: 50, marginTop: 10 }}
              colorScheme={isDark ? 'dark' : 'light'}
            >
              <SwiftUIButton
                label={selectedPlaylistIds.size > 0 ? `${selectedPlaylistIds.size} ${t('add_selected_count', language)}` : t('select_playlist_btn', language)}
                onPress={onPressAdd}
                modifiers={[
                  buttonStyle(useLiquidGlass ? 'glass' : 'bordered'),
                  buttonBorderShape('capsule'),
                  controlSize('large'),
                  foregroundStyle(selectedPlaylistIds.size > 0 ? swiftUIColor : swiftUISubColor),
                  frame({ maxWidth: Infinity, maxHeight: Infinity }),
                  disabled(selectedPlaylistIds.size === 0),
                ]}
              />
            </SwiftUIHost>
          ) : (
            <GlassActionButton
              isDark={isDark}
              glassTintColor={selectedPlaylistIds.size > 0 ? themeColor : undefined}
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
            </GlassActionButton>
          )}
        </View>
      </View>
    </Modal>
  );
};