import React, { useRef, useEffect } from 'react';
import { 
  View, Text, FlatList, Image, TouchableOpacity, Modal, StyleSheet,
  TouchableWithoutFeedback, TextInput, Animated, Easing, 
  KeyboardAvoidingView, Platform, type StyleProp, type ViewStyle 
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
  foregroundStyle,
  frame,
  labelStyle,
} from '@expo/ui/swift-ui/modifiers';
import { t } from '../../../utils/i18n';
import { GlassActionButton } from '../../ui/GlassActionButton';

const DEFAULT_ICON = require('../../../assets/images/icon.png');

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

type LiquidGlassMenuOptionProps = {
  children: React.ReactNode;
  onPress: () => void;
  isDark: boolean;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
};

const LiquidGlassMenuOption = ({ children, onPress, style, disabled }: LiquidGlassMenuOptionProps) => {
  return (
    <TouchableOpacity style={style} onPress={onPress} activeOpacity={0.6} disabled={disabled}>
      {children}
    </TouchableOpacity>
  );
};

const AnimatedCancelButton = ({ onPress, dynamicStyles, label }: any) => {
  const scale = useRef(new Animated.Value(1)).current;
  const handlePressIn = () => Animated.spring(scale, { toValue: 0.94, useNativeDriver: true, speed: 30, bounciness: 4 }).start();
  const handlePressOut = () => Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 30, bounciness: 8 }).start();

  return (
    <TouchableWithoutFeedback onPressIn={handlePressIn} onPressOut={handlePressOut} onPress={onPress}>
      <Animated.View style={{
        backgroundColor: dynamicStyles.card,
        borderRadius: 16,
        height: 52,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: dynamicStyles.border,
        transform: [{ scale }]
      }}>
        <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: 'bold' }}>{label || 'キャンセル'}</Text>
      </Animated.View>
    </TouchableWithoutFeedback>
  );
};

interface PlaylistEditModalsProps {
  headerMenuVisible: boolean;
  headerMenuCategory?: string;
  hasPinnedInCategory?: boolean;
  onCloseHeaderMenu: (callback?: () => void) => void;
  onOpenCreatePlaylistName: () => void;
  onOpenCreateSmartPlaylist: () => void;
  onUnpinAllInCategory?: () => void;

  createNameModalVisible: boolean;
  createNameMode?: 'normal' | 'smart';
  newPlaylistName: string;
  setNewPlaylistName: (name: string) => void;
  onCloseCreateNameModal: () => void;
  onProceedToSongSelection: () => void;

  selectSongsModalVisible: boolean;
  filteredSongsForCreate: any[];
  selectedSongFilenames: Set<string>;
  setSelectedSongFilenames: (set: Set<string>) => void;
  songSearchQuery: string;
  setSongSearchQuery: (q: string) => void;
  onCloseSelectSongsModal: () => void;
  onCreatePlaylistSave: () => void;

  editSongsTargetPl: any;
  filteredSongsForEdit: any[];
  editSongsSelectedFilenames: Set<string>;
  setEditSongsSelectedFilenames: (set: Set<string>) => void;
  editSongsSearchQuery: string;
  setEditSongsSearchQuery: (q: string) => void;
  onCloseEditSongsModal: () => void;
  onSaveEditPlaylistSongs: () => void;

  renameTarget: any;
  renameInput: string;
  setRenameInput: (name: string) => void;
  onCloseRenameModal: () => void;
  onSaveRename: () => void;

  dynamicStyles: any;
  themeColor: string;
  isDark: boolean;
  isLandscape: boolean;
  width: number;
  insets: any;
  language?: string;
}

export const PlaylistEditModals: React.FC<PlaylistEditModalsProps> = ({
  headerMenuVisible,
  headerMenuCategory = 'PLAYLISTS',
  hasPinnedInCategory = false,
  onCloseHeaderMenu,
  onOpenCreatePlaylistName,
  onOpenCreateSmartPlaylist,
  onUnpinAllInCategory,

  createNameModalVisible,
  createNameMode = 'normal',
  newPlaylistName,
  setNewPlaylistName,
  onCloseCreateNameModal,
  onProceedToSongSelection,

  selectSongsModalVisible,
  filteredSongsForCreate,
  selectedSongFilenames,
  setSelectedSongFilenames,
  songSearchQuery,
  setSongSearchQuery,
  onCloseSelectSongsModal,
  onCreatePlaylistSave,

  editSongsTargetPl,
  filteredSongsForEdit,
  editSongsSelectedFilenames,
  setEditSongsSelectedFilenames,
  editSongsSearchQuery,
  setEditSongsSearchQuery,
  onCloseEditSongsModal,
  onSaveEditPlaylistSongs,

  renameTarget,
  renameInput,
  setRenameInput,
  onCloseRenameModal,
  onSaveRename,

  dynamicStyles,
  themeColor,
  isDark,
  isLandscape,
  width,
  insets,
  language = 'ja',
}) => {
  const sheetAnimHeader = useRef(new Animated.Value(0)).current;
  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const swiftUIColor = toSwiftUIColor(themeColor);
  const swiftUISubColor = toSwiftUIColor(dynamicStyles.subText || '#8e8e93');

  const glassTint = isDark ? 'rgba(28, 28, 32, 0.58)' : 'rgba(255, 255, 255, 0.64)';
  const glassReadabilityOverlay = isDark ? 'rgba(22, 22, 26, 0.24)' : 'rgba(255, 255, 255, 0.30)';
  const glassBorderColor = isDark ? 'rgba(255, 255, 255, 0.20)' : 'rgba(255, 255, 255, 0.78)';
  const backdropOverlayColor = isDark ? 'rgba(0, 0, 0, 0.42)' : 'rgba(0, 0, 0, 0.16)';
  const inputBorderColor = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(0, 0, 0, 0.10)';

  useEffect(() => {
    if (headerMenuVisible) {
      sheetAnimHeader.setValue(0);
      Animated.spring(sheetAnimHeader, { toValue: 1, useNativeDriver: true, damping: 24, mass: 0.8, stiffness: 300 }).start();
    }
  }, [headerMenuVisible]);

  const closeHeaderMenuWithAnim = (cb?: () => void) => {
    Animated.timing(sheetAnimHeader, { toValue: 0, duration: 180, easing: Easing.in(Easing.ease), useNativeDriver: true }).start(() => {
      onCloseHeaderMenu();
      if (cb) setTimeout(cb, Platform.OS === 'ios' ? 350 : 100);
    });
  };

  const isPlaylistsCategory = headerMenuCategory === 'PLAYLISTS';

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

  const renderLiquidSearchBox = (value: string, onChangeText: (q: string) => void) => (
    <View style={{
      flexDirection: 'row',
      alignItems: 'center',
      height: 42,
      borderRadius: 14,
      paddingHorizontal: 12,
      backgroundColor: useLiquidGlass ? 'transparent' : (isDark ? '#2c2c2e' : '#f2f2f7'),
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: useLiquidGlass ? inputBorderColor : dynamicStyles.border,
      marginBottom: 10,
      overflow: 'hidden',
    }}>
      {useLiquidGlass && (
        <GlassView
          pointerEvents="none"
          glassEffectStyle="regular"
          isInteractive
          colorScheme={isDark ? 'dark' : 'light'}
          tintColor={glassTint}
          style={StyleSheet.absoluteFill}
        />
      )}
      <Ionicons name="search" size={16} color={dynamicStyles.subText} style={{ marginRight: 8 }} />
      <TextInput 
        style={{ flex: 1, color: dynamicStyles.text, fontSize: 14, paddingVertical: 0 }}
        placeholder={t('search_song_placeholder', language)}
        placeholderTextColor={dynamicStyles.subText}
        value={value}
        onChangeText={onChangeText}
      />
      {value.length > 0 && (
        <TouchableOpacity onPress={() => onChangeText('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Ionicons name="close-circle" size={17} color={dynamicStyles.subText} />
        </TouchableOpacity>
      )}
    </View>
  );

  return (
    <>
      {/* 1. ヘッダー3点メニュー（Android / フォールバック用） */}
      <Modal visible={headerMenuVisible} transparent animationType="none">
        <TouchableWithoutFeedback onPress={() => closeHeaderMenuWithAnim()}>
          <Animated.View style={{ 
            flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', opacity: sheetAnimHeader, 
            justifyContent: 'flex-end', paddingHorizontal: 15, 
            paddingTop: Math.max(insets?.top || 0, 20) + 10,
            paddingBottom: Math.max(insets?.bottom || 0, 20) + 15
          }}>
            <TouchableWithoutFeedback>
              <Animated.View style={{ gap: 10, transform: [{ translateY: sheetAnimHeader.interpolate({ inputRange: [0, 1], outputRange: [300, 0] }) }] }}>
                <View style={{ backgroundColor: dynamicStyles.card, borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: dynamicStyles.border }}>
                  {isPlaylistsCategory && (
                    <>
                      <LiquidGlassMenuOption
                        isDark={isDark}
                        style={{ flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12, borderBottomWidth: 1, borderBottomColor: dynamicStyles.border }}
                        onPress={() => closeHeaderMenuWithAnim(onOpenCreatePlaylistName)}
                      >
                        <Ionicons name="add-circle-outline" size={22} color={themeColor} />
                        <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: '600' }}>{t('create_new_playlist', language)}</Text>
                      </LiquidGlassMenuOption>

                      <LiquidGlassMenuOption
                        isDark={isDark}
                        style={{ flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12, borderBottomWidth: 1, borderBottomColor: dynamicStyles.border }}
                        onPress={() => closeHeaderMenuWithAnim(onOpenCreateSmartPlaylist)}
                      >
                        <Ionicons name="flash-outline" size={22} color={themeColor} />
                        <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: '600' }}>{t('create_smart_playlist', language)}</Text>
                      </LiquidGlassMenuOption>
                    </>
                  )}

                  <LiquidGlassMenuOption
                    isDark={isDark}
                    disabled={!hasPinnedInCategory}
                    style={{ flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12, opacity: hasPinnedInCategory ? 1 : 0.4 }}
                    onPress={() => closeHeaderMenuWithAnim(onUnpinAllInCategory)}
                  >
                    <Ionicons name="pin-outline" size={22} color="#ef4444" />
                    <Text style={{ color: '#ef4444', fontSize: 16, fontWeight: '600' }}>{t('unpin_all_items', language)}</Text>
                  </LiquidGlassMenuOption>
                </View>

                <AnimatedCancelButton onPress={() => closeHeaderMenuWithAnim()} dynamicStyles={dynamicStyles} label={t('cancel', language)} />
              </Animated.View>
            </TouchableWithoutFeedback>
          </Animated.View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* 2. 新規プレイリスト名 入力モーダル（Android / フォールバック用） */}
      <Modal visible={createNameModalVisible} transparent animationType="none">
        <KeyboardAvoidingView 
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={{ width: '100%', maxWidth: 400, backgroundColor: dynamicStyles.card, borderRadius: 24, padding: 22, borderWidth: 1.5, borderColor: dynamicStyles.border }}>
            <Text style={{ color: dynamicStyles.text, fontSize: 18, fontWeight: 'bold', marginBottom: 6, textAlign: 'center' }}>
              {createNameMode === 'smart' ? t('smart_create_title', language) : t('new_playlist_modal_title', language)}
            </Text>
            <Text style={{ color: dynamicStyles.subText, fontSize: 13, marginBottom: 18, textAlign: 'center' }}>
              {t('new_playlist_modal_desc', language)}
            </Text>

            <TextInput 
              style={{
                height: 48, borderRadius: 14, paddingHorizontal: 14, backgroundColor: dynamicStyles.bg === '#000000' ? '#2c2c2e' : '#f2f2f7',
                color: dynamicStyles.text, fontSize: 15, borderWidth: 1, borderColor: dynamicStyles.border, marginBottom: 20
              }}
              value={newPlaylistName}
              onChangeText={setNewPlaylistName}
              placeholder={createNameMode === 'smart' ? t('smart_name_placeholder', language) : t('playlist_name_placeholder', language)}
              placeholderTextColor={dynamicStyles.subText}
              autoFocus
            />

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity 
                style={{ flex: 1, height: 48, borderRadius: 24, backgroundColor: isDark ? '#2c2c2e' : '#e5e7eb', justifyContent: 'center', alignItems: 'center' }}
                onPress={onCloseCreateNameModal}
              >
                <Text style={{ color: dynamicStyles.text, fontWeight: 'bold', fontSize: 15 }}>{t('cancel', language)}</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={{ flex: 1.2, height: 48, borderRadius: 24, backgroundColor: themeColor, justifyContent: 'center', alignItems: 'center' }}
                onPress={onProceedToSongSelection}
              >
                <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 15 }}>
                  {createNameMode === 'smart' ? t('next_step_btn', language) : t('next_select_songs', language)}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* 3. 新規プレイリストの楽曲選択モーダル */}
      <Modal visible={selectSongsModalVisible} transparent animationType="fade" supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
        <View style={{ 
          flex: 1, justifyContent: 'center', alignItems: 'center',
          paddingHorizontal: 20, paddingTop: Math.max(insets?.top || 0, 20), paddingBottom: Math.max(insets?.bottom || 0, 20)
        }}>
          {renderModalBackdropBlur()}
          <View style={{
            width: isLandscape ? Math.min(width * 0.9, 600) : '90%',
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
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <View style={{ flex: 1, marginRight: 10 }}>
                <Text style={{ color: dynamicStyles.text, fontSize: 17, fontWeight: 'bold' }} numberOfLines={1}>{t('add_songs_title', language)}</Text>
                <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 2 }} numberOfLines={1}>{t('add_songs_desc', language).replace('{name}', newPlaylistName)}</Text>
              </View>
              {renderLiquidCloseButton(onCloseSelectSongsModal)}
            </View>

            {renderLiquidSearchBox(songSearchQuery, setSongSearchQuery)}

            <FlatList
              data={filteredSongsForCreate}
              keyExtractor={(item) => item.localMusicUri}
              style={{ marginVertical: 4, flexShrink: 1 }}
              contentContainerStyle={{ paddingBottom: 15 }}
              renderItem={({ item }) => {
                const fname = item.musicFilename?.split(/[\\/]/).pop();
                const isSelected = fname ? selectedSongFilenames.has(fname) : false;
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
                      padding: 10,
                      borderRadius: 12,
                      backgroundColor: rowBg,
                      marginBottom: 8,
                      borderWidth: isSelected ? 1.5 : (useLiquidGlass ? StyleSheet.hairlineWidth : 1),
                      borderColor: isSelected ? themeColor : (useLiquidGlass ? inputBorderColor : dynamicStyles.border),
                    }}
                    onPress={() => {
                      if (!fname) return;
                      const next = new Set(selectedSongFilenames);
                      if (next.has(fname)) next.delete(fname);
                      else next.add(fname);
                      setSelectedSongFilenames(next);
                    }}
                    activeOpacity={0.6}
                  >
                    <View style={{ marginRight: 10 }}>
                      <Ionicons name={isSelected ? "checkbox" : "square-outline"} size={20} color={isSelected ? themeColor : dynamicStyles.subText} />
                    </View>
                    <Image source={item.localImageUri ? { uri: item.localImageUri } : DEFAULT_ICON} style={{ width: 40, height: 40, borderRadius: 8, marginRight: 10 }} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ color: dynamicStyles.text, fontSize: 14, fontWeight: 'bold' }} numberOfLines={1}>{item.title || 'Untitled'}</Text>
                      <Text style={{ color: dynamicStyles.subText, fontSize: 11, marginTop: 2 }} numberOfLines={1}>{item.artist || 'Unknown'}</Text>
                    </View>
                  </TouchableOpacity>
                );
              }}
            />

            {Platform.OS === 'ios' ? (
              <SwiftUIHost style={{ width: '100%', height: 50, marginTop: 10 }} colorScheme={isDark ? 'dark' : 'light'}>
                <SwiftUIButton
                  label={t('create_playlist_with_count', language).replace('{count}', String(selectedSongFilenames.size))}
                  onPress={onCreatePlaylistSave}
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
                style={{ height: 50, borderRadius: 25, backgroundColor: themeColor, justifyContent: 'center', alignItems: 'center', marginTop: 10 }}
                onPress={onCreatePlaylistSave}
              >
                <Text style={{ color: '#fff', fontSize: 15, fontWeight: 'bold' }}>
                  {t('create_playlist_with_count', language).replace('{count}', String(selectedSongFilenames.size))}
                </Text>
              </GlassActionButton>
            )}
          </View>
        </View>
      </Modal>

      {/* 4. プレイリストの収録曲編集モーダル */}
      <Modal visible={!!editSongsTargetPl} transparent animationType="fade" supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
        <View style={{ 
          flex: 1, justifyContent: 'center', alignItems: 'center',
          paddingHorizontal: 20, paddingTop: Math.max(insets?.top || 0, 20), paddingBottom: Math.max(insets?.bottom || 0, 20)
        }}>
          {renderModalBackdropBlur()}
          <View style={{
            width: isLandscape ? Math.min(width * 0.9, 600) : '90%',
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
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <View style={{ flex: 1, marginRight: 10 }}>
                <Text style={{ color: dynamicStyles.text, fontSize: 17, fontWeight: 'bold' }} numberOfLines={1}>{t('edit_playlist_songs_title', language)}</Text>
                <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 2 }} numberOfLines={1}>{t('edit_playlist_songs_desc', language).replace('{name}', editSongsTargetPl?.playlistName)}</Text>
              </View>
              {renderLiquidCloseButton(onCloseEditSongsModal)}
            </View>

            {renderLiquidSearchBox(editSongsSearchQuery, setEditSongsSearchQuery)}

            <FlatList
              data={filteredSongsForEdit}
              keyExtractor={(item) => item.localMusicUri}
              style={{ marginVertical: 4, flexShrink: 1 }}
              contentContainerStyle={{ paddingBottom: 15 }}
              renderItem={({ item }) => {
                const fname = item.musicFilename?.split(/[\\/]/).pop();
                const isSelected = fname ? editSongsSelectedFilenames.has(fname) : false;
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
                      padding: 10,
                      borderRadius: 12,
                      backgroundColor: rowBg,
                      marginBottom: 8,
                      borderWidth: isSelected ? 1.5 : (useLiquidGlass ? StyleSheet.hairlineWidth : 1),
                      borderColor: isSelected ? themeColor : (useLiquidGlass ? inputBorderColor : dynamicStyles.border),
                    }}
                    onPress={() => {
                      if (!fname) return;
                      const next = new Set(editSongsSelectedFilenames);
                      if (next.has(fname)) next.delete(fname);
                      else next.add(fname);
                      setEditSongsSelectedFilenames(next);
                    }}
                    activeOpacity={0.6}
                  >
                    <View style={{ marginRight: 10 }}>
                      <Ionicons name={isSelected ? "checkbox" : "square-outline"} size={20} color={isSelected ? themeColor : dynamicStyles.subText} />
                    </View>
                    <Image source={item.localImageUri ? { uri: item.localImageUri } : DEFAULT_ICON} style={{ width: 40, height: 40, borderRadius: 8, marginRight: 10 }} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ color: dynamicStyles.text, fontSize: 14, fontWeight: 'bold' }} numberOfLines={1}>{item.title || 'Untitled'}</Text>
                      <Text style={{ color: dynamicStyles.subText, fontSize: 11, marginTop: 2 }} numberOfLines={1}>{item.artist || 'Unknown'}</Text>
                    </View>
                  </TouchableOpacity>
                );
              }}
            />

            {Platform.OS === 'ios' ? (
              <SwiftUIHost style={{ width: '100%', height: 50, marginTop: 10 }} colorScheme={isDark ? 'dark' : 'light'}>
                <SwiftUIButton
                  label={t('save_changes_with_count', language).replace('{count}', String(editSongsSelectedFilenames.size))}
                  onPress={onSaveEditPlaylistSongs}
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
                style={{ height: 50, borderRadius: 25, backgroundColor: themeColor, justifyContent: 'center', alignItems: 'center', marginTop: 10 }}
                onPress={onSaveEditPlaylistSongs}
              >
                <Text style={{ color: '#fff', fontSize: 15, fontWeight: 'bold' }}>
                  {t('save_changes_with_count', language).replace('{count}', String(editSongsSelectedFilenames.size))}
                </Text>
              </GlassActionButton>
            )}
          </View>
        </View>
      </Modal>

      {/* 5. プレイリスト名 変更モーダル（Android / フォールバック用） */}
      <Modal visible={!!renameTarget} transparent animationType="none">
        <KeyboardAvoidingView 
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={{ width: '100%', maxWidth: 400, backgroundColor: dynamicStyles.card, borderRadius: 24, padding: 22, borderWidth: 1.5, borderColor: dynamicStyles.border }}>
            <Text style={{ color: dynamicStyles.text, fontSize: 18, fontWeight: 'bold', marginBottom: 6, textAlign: 'center' }}>
              {t('rename_playlist_modal_title', language)}
            </Text>

            <TextInput 
              style={{
                height: 48, borderRadius: 14, paddingHorizontal: 14, backgroundColor: dynamicStyles.bg === '#000000' ? '#2c2c2e' : '#f2f2f7',
                color: dynamicStyles.text, fontSize: 15, borderWidth: 1, borderColor: dynamicStyles.border, marginVertical: 18
              }}
              value={renameInput}
              onChangeText={setRenameInput}
              placeholder={t('new_name_placeholder', language)}
              placeholderTextColor={dynamicStyles.subText}
              autoFocus
            />

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity 
                style={{ flex: 1, height: 48, borderRadius: 24, backgroundColor: isDark ? '#2c2c2e' : '#e5e7eb', justifyContent: 'center', alignItems: 'center' }}
                onPress={onCloseRenameModal}
              >
                <Text style={{ color: dynamicStyles.text, fontWeight: 'bold', fontSize: 15 }}>{t('cancel', language)}</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={{ flex: 1.2, height: 48, borderRadius: 24, backgroundColor: themeColor, justifyContent: 'center', alignItems: 'center' }}
                onPress={onSaveRename}
              >
                <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 15 }}>{t('save_changes_btn', language)}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
};