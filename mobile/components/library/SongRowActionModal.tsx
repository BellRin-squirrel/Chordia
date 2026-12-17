import React from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  Modal,
  StyleSheet,
  TouchableWithoutFeedback,
  Animated,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { t } from '../../utils/i18n';
import { LiquidGlassMenuCard, LiquidGlassMenuItem } from './LiquidGlassMenuCard';

const DEFAULT_ICON = require('../../assets/images/icon.png');

interface SongRowActionModalProps {
  target: any;
  originLayout: { x: number; y: number; width: number; height: number } | null;
  morphProgress: Animated.Value;
  onClose: (callback?: () => void) => void;
  onPlay: (song: any) => void;
  onAddToPlaylist: (song: any) => void;
  onEditSong: (song: any) => void;
  onViewInfo: (song: any) => void;
  onRemoveFromPlaylist: (song: any) => void;
  onDeletePermanently: (song: any) => void;
  showRemoveFromPlaylist: boolean;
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

export const SongRowActionModal: React.FC<SongRowActionModalProps> = ({
  target,
  originLayout,
  morphProgress,
  onClose,
  onPlay,
  onAddToPlaylist,
  onEditSong,
  onViewInfo,
  onRemoveFromPlaylist,
  onDeletePermanently,
  showRemoveFromPlaylist,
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

  const targetCardWidth = Math.min(isLandscape ? 900 : 500, width - 24);
  const targetCardHeight = 96;

  const targetCenterX = width / 2;
  const targetCenterY = menuTopOffset + targetCardHeight / 2;

  const originCenterX =
    (originLayout?.x ?? (width / 2 - targetCardWidth / 2)) +
    (originLayout?.width ?? targetCardWidth) / 2;
  const originCenterY =
    (originLayout?.y ?? menuTopOffset) +
    (originLayout?.height ?? targetCardHeight) / 2;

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
      onPlay(target);
    });
  };

  const menuItems: LiquidGlassMenuItem[] = [
    {
      key: 'add_pl',
      label: t('add_to_playlist', language),
      sfSymbol: 'plus.circle',
      ionicon: 'add-circle-outline',
      onPress: () => onClose(() => onAddToPlaylist(target)),
    },
    {
      key: 'edit',
      label: t('edit_song_info', language),
      sfSymbol: 'pencil',
      ionicon: 'create-outline',
      onPress: () => onClose(() => onEditSong(target)),
    },
    {
      key: 'info',
      label: t('view_song_info', language),
      sfSymbol: 'info.circle',
      ionicon: 'information-circle-outline',
      onPress: () => onClose(() => onViewInfo(target)),
    },
    ...(showRemoveFromPlaylist
      ? [
          {
            key: 'remove_pl',
            label: t('remove_from_this_playlist', language),
            sfSymbol: 'minus.circle',
            ionicon: 'remove-circle-outline',
            role: 'destructive' as const,
            onPress: () => onClose(() => onRemoveFromPlaylist(target)),
          },
        ]
      : []),
    {
      key: 'del_lib',
      label: t('delete_from_library_permanently', language),
      sfSymbol: 'trash',
      ionicon: 'trash-outline',
      role: 'destructive',
      onPress: () => onClose(() => onDeletePermanently(target)),
    },
  ];

  const maxMenuHeight = Math.max(120, height - menuTopOffset - Math.max(insets?.bottom || 0, 12) - 180);

  return (
    <Modal
      visible={!!target}
      transparent
      animationType="none"
      supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}
    >
      <TouchableWithoutFeedback onPress={() => onClose()}>
        <Animated.View
          style={{
            flex: 1,
            opacity: morphProgress,
            justifyContent: 'flex-start',
            paddingHorizontal: 12,
            paddingTop: menuTopOffset,
            paddingBottom: Math.max(insets?.bottom || 0, 12) + 12,
          }}
        >
          <BlurView
            intensity={Platform.OS === 'ios' ? 35 : 45}
            tint={isDark ? 'dark' : 'light'}
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: isDark ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0.18)' },
            ]}
          />

          <TouchableWithoutFeedback>
            <View
              style={{
                width: targetCardWidth,
                maxWidth: Math.min(isLandscape ? 900 : 500, width - 24),
                maxHeight: '100%',
                alignSelf: 'center',
                gap: 10,
              }}
            >
              {/* プレビューカード */}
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
                      style={[
                        StyleSheet.absoluteFill,
                        { backgroundColor: isDark ? 'rgba(28,28,32,0.72)' : 'rgba(255,255,255,0.75)' },
                      ]}
                    />
                  )}
                  <View style={{ flexDirection: 'row', alignItems: 'center', padding: 12, height: targetCardHeight }}>
                    <Image
                      source={target.localImageUri ? { uri: target.localImageUri } : DEFAULT_ICON}
                      style={{ width: 72, height: 72, borderRadius: 14, marginRight: 12 }}
                    />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ color: dynamicStyles.text, fontWeight: '700', fontSize: 17 }} numberOfLines={1}>
                        {target.title || 'Untitled'}
                      </Text>
                      <Text style={{ color: dynamicStyles.subText, fontSize: 13, marginTop: 4 }} numberOfLines={1}>
                        {target.artist || 'Unknown Artist'}
                        {target.album ? ` • ${target.album}` : ''}
                      </Text>
                    </View>
                    <Ionicons name="play-circle-outline" size={26} color={themeColor} style={{ marginLeft: 8 }} />
                  </View>
                </TouchableOpacity>
              </Animated.View>

              {/* ネイティブ Liquid Glass メニュー項目一覧 */}
              <Animated.View style={{ opacity: menuOpacity, flexShrink: 1 }}>
                <LiquidGlassMenuCard
                  items={menuItems}
                  cardWidth={targetCardWidth}
                  maxHeight={maxMenuHeight}
                  isDark={isDark}
                  isLandscape={isLandscape}
                  columns={landscapeMenuColumns}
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