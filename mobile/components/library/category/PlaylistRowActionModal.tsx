import React from 'react';
import { 
  View, Text, Image, TouchableOpacity, Modal, StyleSheet,
  TouchableWithoutFeedback, Animated, Platform
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { t } from '../../../utils/i18n';
import { getPlaylistFirstArt } from '../../../utils/playlistEvaluator';
import { LiquidGlassMenuCard, LiquidGlassMenuItem } from '../LiquidGlassMenuCard';

interface PlaylistRowActionModalProps {
  target: any;
  isPinned?: boolean;
  onSelectSongs?: (target: any) => void;
  onTogglePin?: (target: any) => void;
  originLayout: { x: number; y: number; width: number; height: number } | null;
  morphProgress: Animated.Value;
  onClose: (callback?: () => void) => void;
  onOpen?: (target: any) => void;
  onRename: (target: any) => void;
  onChangeCover: (target: any) => void;
  onEditRules: (target: any) => void;
  onConvertToNormal: (target: any) => void;
  onEditSongs: (target: any) => void;
  onDuplicate: (target: any) => void;
  onDelete: (target: any) => void;
  localLibrary: any[];
  dynamicStyles: any;
  themeColor: string;
  isDark: boolean;
  isLandscape: boolean;
  menuTopOffset: number;
  width: number;
  height: number;
  insets: any;
  language?: string;
}

export const PlaylistRowActionModal: React.FC<PlaylistRowActionModalProps> = ({
  target,
  isPinned = false,
  onSelectSongs,
  onTogglePin,
  originLayout,
  morphProgress,
  onClose,
  onOpen,
  onRename,
  onChangeCover,
  onEditRules,
  onConvertToNormal,
  onEditSongs,
  onDuplicate,
  onDelete,
  localLibrary,
  dynamicStyles,
  themeColor,
  isDark,
  isLandscape,
  menuTopOffset,
  width,
  height,
  insets,
  language = 'ja',
}) => {
  if (!target) return null;

  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const landscapeMenuColumns = width >= 900 ? 3 : 2;
  const rowMenuColumns = target.isAll ? 2 : landscapeMenuColumns;

  const targetCardWidth = Math.min(isLandscape ? 900 : 500, width - 24);
  const targetCardHeight = 96;

  const targetCenterX = width / 2;
  const targetCenterY = menuTopOffset + targetCardHeight / 2;

  const originCenterX = (originLayout?.x ?? (width / 2 - targetCardWidth / 2)) + (originLayout?.width ?? targetCardWidth) / 2;
  const originCenterY = (originLayout?.y ?? menuTopOffset) + (originLayout?.height ?? targetCardHeight) / 2;

  const startTranslateX = originCenterX - targetCenterX;
  const startTranslateY = originCenterY - targetCenterY;
  const startScaleX = (originLayout?.width ?? targetCardWidth) / targetCardWidth;
  const startScaleY = (originLayout?.height ?? targetCardHeight) / targetCardHeight;

  const headerTransform = [
    {
      translateX: morphProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [startTranslateX, 0],
      }),
    },
    {
      translateY: morphProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [startTranslateY, 0],
      }),
    },
    {
      scaleX: morphProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [startScaleX, 1],
      }),
    },
    {
      scaleY: morphProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [startScaleY, 1],
      }),
    },
  ];

  const menuOpacity = morphProgress.interpolate({
    inputRange: [0, 0.4, 1],
    outputRange: [0, 0.2, 1],
  });

  const handlePreviewPress = () => {
    onClose(() => {
      onOpen?.(target);
    });
  };

  const selectSongsMenuItem: LiquidGlassMenuItem[] = onSelectSongs
    ? [
        {
          key: 'select_songs',
          label: t('select_songs', language),
          sfSymbol: 'checkmark.circle',
          ionicon: 'checkmark-circle-outline',
          onPress: () => onClose(() => onSelectSongs(target)),
        },
      ]
    : [];

  const menuItems: LiquidGlassMenuItem[] = target.isAll
    ? [
        ...selectSongsMenuItem,
        {
          key: 'cover',
          label: t('change_cover_image', language),
          sfSymbol: 'photo',
          ionicon: 'image-outline',
          onPress: () => onClose(() => onChangeCover(target)),
        },
        {
          key: 'dup',
          label: t('duplicate_playlist', language),
          sfSymbol: 'doc.on.doc',
          ionicon: 'copy-outline',
          onPress: () => onClose(() => onDuplicate(target)),
        },
      ]
    : [
        ...selectSongsMenuItem,
        ...(onTogglePin
          ? [
              {
                key: 'pin',
                label: isPinned ? t('unpin_item', language) : t('pin_item', language),
                sfSymbol: isPinned ? 'pin.slash' : 'pin',
                ionicon: isPinned ? 'pin' : 'pin-outline',
                onPress: () => onClose(() => onTogglePin(target)),
              },
            ]
          : []),
        {
          key: 'rename',
          label: t('rename_playlist', language),
          sfSymbol: 'pencil',
          ionicon: 'create-outline',
          onPress: () => onClose(() => onRename(target)),
        },
        {
          key: 'cover',
          label: t('change_cover_image', language),
          sfSymbol: 'photo',
          ionicon: 'image-outline',
          onPress: () => onClose(() => onChangeCover(target)),
        },
        ...(target.type === 'smart'
          ? [
              {
                key: 'rules',
                label: t('edit_rules', language),
                sfSymbol: 'slider.horizontal.3',
                ionicon: 'options-outline',
                onPress: () => onClose(() => onEditRules(target)),
              },
              {
                key: 'convert',
                label: t('convert_to_normal_playlist', language),
                sfSymbol: 'arrow.left.arrow.right',
                ionicon: 'swap-horizontal-outline',
                onPress: () => onClose(() => onConvertToNormal(target)),
              },
            ]
          : [
              {
                key: 'songs',
                label: t('edit_playlist_songs', language),
                sfSymbol: 'music.note.list',
                ionicon: 'musical-notes-outline',
                onPress: () => onClose(() => onEditSongs(target)),
              },
            ]),
        {
          key: 'dup',
          label: t('duplicate_playlist', language),
          sfSymbol: 'doc.on.doc',
          ionicon: 'copy-outline',
          onPress: () => onClose(() => onDuplicate(target)),
        },
        {
          key: 'del',
          label: t('delete_playlist', language),
          sfSymbol: 'trash',
          ionicon: 'trash-outline',
          role: 'destructive',
          onPress: () => onClose(() => onDelete(target)),
        },
      ];

  const maxMenuHeight = Math.max(120, height - menuTopOffset - Math.max(insets?.bottom || 0, 12) - 180);

  return (
    <Modal visible={!!target} transparent animationType="none" supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
      <TouchableWithoutFeedback onPress={() => onClose()}>
        <Animated.View style={{ 
          flex: 1,
          opacity: morphProgress,
          justifyContent: 'flex-start',
          paddingHorizontal: 12,
          paddingTop: menuTopOffset,
          paddingBottom: Math.max(insets?.bottom || 0, 12) + 12,
        }}>
          <BlurView
            intensity={Platform.OS === 'ios' ? 35 : 45}
            tint={isDark ? 'dark' : 'light'}
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: isDark ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0.18)' }
            ]}
          />

          <TouchableWithoutFeedback>
            <View style={{
              width: targetCardWidth,
              maxWidth: Math.min(isLandscape ? 900 : 500, width - 24),
              maxHeight: '100%',
              alignSelf: 'center',
              gap: 10,
            }}>
              <Animated.View style={{ transform: headerTransform }}>
                <TouchableOpacity
                  activeOpacity={0.88}
                  onPress={handlePreviewPress}
                  style={{
                    borderRadius: 26,
                    overflow: useLiquidGlass ? 'visible' : 'hidden',
                    borderWidth: useLiquidGlass ? 0 : StyleSheet.hairlineWidth,
                    borderColor: isDark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.08)',
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: 10 },
                    shadowOpacity: isDark ? 0.4 : 0.18,
                    shadowRadius: 20,
                    elevation: 10,
                  }}
                >
                  {useLiquidGlass ? (
                    <GlassView
                      pointerEvents="none"
                      glassEffectStyle="regular"
                      isInteractive
                      colorScheme={isDark ? 'dark' : 'light'}
                      style={[StyleSheet.absoluteFill, { borderRadius: 26 }]}
                    />
                  ) : (
                    <BlurView
                      intensity={isDark ? 80 : 95}
                      tint={isDark ? 'dark' : 'light'}
                      style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? 'rgba(28,28,32,0.72)' : 'rgba(255,255,255,0.75)' }]}
                    />
                  )}
                  <View style={{ flexDirection: 'row', alignItems: 'center', padding: 12, height: targetCardHeight }}>
                    <Image source={getPlaylistFirstArt(target, localLibrary)} style={{ width: 72, height: 72, borderRadius: 16, marginRight: 12 }} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ color: dynamicStyles.text, fontWeight: '700', fontSize: 17 }} numberOfLines={2}>{target.playlistName}</Text>
                      <Text style={{ color: dynamicStyles.subText, fontSize: 13, marginTop: 4 }}>
                        {target.isAll ? t('all_songs_item', language) : (target.type === 'smart' ? t('smart_playlist_label', language) : t('normal_playlist_label', language))}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={22} color={dynamicStyles.subText} style={{ marginLeft: 8 }} />
                  </View>
                </TouchableOpacity>
              </Animated.View>

              <Animated.View style={{ opacity: menuOpacity, flexShrink: 1 }}>
                <LiquidGlassMenuCard
                  items={menuItems}
                  cardWidth={targetCardWidth}
                  maxHeight={maxMenuHeight}
                  isDark={isDark}
                  isLandscape={isLandscape}
                  columns={rowMenuColumns}
                  themeColor={themeColor}
                  dynamicStyles={dynamicStyles}
                />
              </Animated.View>
            </View>
          </TouchableWithoutFeedback>
        </Animated.View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};