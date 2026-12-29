import React from 'react';
import { Platform, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import {
  Button as SwiftUIButton,
  Divider as SwiftUIDivider,
  Host as SwiftUIHost,
  HStack,
  Image as SwiftUIImage,
  Menu as SwiftUIMenu,
} from '@expo/ui/swift-ui';
import {
  buttonBorderShape,
  buttonStyle,
  controlSize,
  foregroundStyle,
  frame,
  labelStyle,
} from '@expo/ui/swift-ui/modifiers';
import { t } from '../../utils/i18n';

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

interface PlaylistSwiftUIMenuProps {
  playlist: any;
  isDark: boolean;
  themeColor: string;
  language?: string;
  controlSizeMode?: 'regular' | 'small' | 'large' | 'mini' | 'extraLarge';
  compactPlain?: boolean;
  isPinned?: boolean;
  hasSongCovers?: boolean;
  hasCustomCover?: boolean;
  onSelectSongs?: (pl: any) => void;
  onTogglePin?: (pl: any) => void;
  onRename: (pl: any) => void;
  onChangeCover: (pl: any) => void;
  onPickCoverFromPhotos?: (pl: any) => void;
  onPickCoverFromCamera?: (pl: any) => void;
  onPickCoverFromFiles?: (pl: any) => void;
  onPickCoverFromSongs?: (pl: any) => void;
  onResetCover?: (pl: any) => void;
  onEditRules: (pl: any) => void;
  onConvertToNormal: (pl: any) => void;
  onEditSongs: (pl: any) => void;
  onDuplicate: (pl: any) => void;
  onDelete: (pl: any) => void;
  onAndroidPress: () => void;
}

export const PlaylistSwiftUIMenu: React.FC<PlaylistSwiftUIMenuProps> = ({
  playlist,
  isDark,
  themeColor,
  language = 'ja',
  controlSizeMode = 'extraLarge',
  compactPlain = false,
  isPinned = false,
  hasSongCovers = false,
  hasCustomCover = false,
  onSelectSongs,
  onTogglePin,
  onRename,
  onChangeCover,
  onPickCoverFromPhotos,
  onPickCoverFromCamera,
  onPickCoverFromFiles,
  onPickCoverFromSongs,
  onResetCover,
  onEditRules,
  onConvertToNormal,
  onEditSongs,
  onDuplicate,
  onDelete,
  onAndroidPress,
}) => {
  if (!playlist) return null;

  if (Platform.OS === 'ios') {
    const useLiquidGlass = isLiquidGlassAvailable();
    const swiftUIColor = toSwiftUIColor(themeColor);
    const hasInlineCoverSubmenu = Boolean(
      onPickCoverFromPhotos && onPickCoverFromCamera && onPickCoverFromFiles
    );

    const coverMenuElement = hasInlineCoverSubmenu ? (
      <SwiftUIMenu
        key="cover"
        label={t('change_cover_image', language)}
        systemImage="photo"
      >
        <SwiftUIButton
          key="cover_photos"
          label={t('pick_from_photos', language)}
          systemImage="photo.on.rectangle"
          onPress={() => setTimeout(() => onPickCoverFromPhotos?.(playlist), 160)}
        />
        <SwiftUIButton
          key="cover_camera"
          label={t('take_photo', language)}
          systemImage="camera"
          onPress={() => setTimeout(() => onPickCoverFromCamera?.(playlist), 160)}
        />
        <SwiftUIButton
          key="cover_files"
          label={t('pick_from_files', language)}
          systemImage="folder"
          onPress={() => setTimeout(() => onPickCoverFromFiles?.(playlist), 160)}
        />
        {hasSongCovers && onPickCoverFromSongs && (
          <SwiftUIButton
            key="cover_songs"
            label={t('pick_cover_from_songs', language)}
            systemImage="music.note.list"
            onPress={() => setTimeout(() => onPickCoverFromSongs(playlist), 160)}
          />
        )}
        {hasCustomCover && onResetCover && (
          <>
            <SwiftUIDivider key="cover_div" />
            <SwiftUIButton
              key="cover_reset"
              label={t('reset_cover_image', language)}
              systemImage="arrow.counterclockwise"
              role="destructive"
              onPress={() => setTimeout(() => onResetCover(playlist), 160)}
            />
          </>
        )}
      </SwiftUIMenu>
    ) : (
      <SwiftUIButton
        key="cover"
        label={t('change_cover_image', language)}
        systemImage="photo"
        onPress={() => setTimeout(() => onChangeCover(playlist), 100)}
      />
    );

    const selectSongsItem = onSelectSongs
      ? [
          <SwiftUIButton
            key="select_songs"
            label={t('select_songs', language)}
            systemImage="checkmark.circle"
            onPress={() => setTimeout(() => onSelectSongs(playlist), 100)}
          />,
          <SwiftUIDivider key="div_select" />,
        ]
      : [];

    const menuItems = playlist.isAll
      ? [
          ...selectSongsItem,
          coverMenuElement,
          <SwiftUIButton
            key="dup"
            label={t('duplicate_playlist', language)}
            systemImage="doc.on.doc"
            onPress={() => setTimeout(() => onDuplicate(playlist), 100)}
          />,
        ]
      : [
          ...selectSongsItem,
          ...(onTogglePin
            ? [
                <SwiftUIButton
                  key="pin"
                  label={isPinned ? t('unpin_item', language) : t('pin_item', language)}
                  systemImage={isPinned ? 'pin.slash' : 'pin'}
                  onPress={() => setTimeout(() => onTogglePin(playlist), 100)}
                />,
              ]
            : []),
          <SwiftUIButton
            key="rename"
            label={t('rename_playlist', language)}
            systemImage="pencil"
            onPress={() => setTimeout(() => onRename(playlist), 100)}
          />,
          coverMenuElement,
          ...(playlist.type === 'smart'
            ? [
                <SwiftUIButton
                  key="rules"
                  label={t('edit_rules', language)}
                  systemImage="slider.horizontal.3"
                  onPress={() => setTimeout(() => onEditRules(playlist), 100)}
                />,
                <SwiftUIButton
                  key="convert"
                  label={t('convert_to_normal_playlist', language)}
                  systemImage="arrow.left.arrow.right"
                  onPress={() => setTimeout(() => onConvertToNormal(playlist), 100)}
                />,
              ]
            : [
                <SwiftUIButton
                  key="songs"
                  label={t('edit_playlist_songs', language)}
                  systemImage="music.note.list"
                  onPress={() => setTimeout(() => onEditSongs(playlist), 100)}
                />,
              ]),
          <SwiftUIButton
            key="dup"
            label={t('duplicate_playlist', language)}
            systemImage="doc.on.doc"
            onPress={() => setTimeout(() => onDuplicate(playlist), 100)}
          />,
          <SwiftUIDivider key="div" />,
          <SwiftUIButton
            key="del"
            label={t('delete_playlist', language)}
            systemImage="trash"
            role="destructive"
            onPress={() => setTimeout(() => onDelete(playlist), 100)}
          />,
        ];

    if (compactPlain) {
      return (
        <SwiftUIMenu
          label={
            <HStack modifiers={[frame({ width: 42, height: 44, alignment: 'center' })]}>
              <SwiftUIImage systemName="ellipsis" size={18} color={swiftUIColor} />
            </HStack>
          }
          modifiers={[
            buttonStyle('plain'),
            frame({ width: 42, height: 44, alignment: 'center' }),
          ]}
        >
          {menuItems}
        </SwiftUIMenu>
      );
    }

    return (
      <SwiftUIHost matchContents colorScheme={isDark ? 'dark' : 'light'}>
        <SwiftUIMenu
          label={playlist.playlistName || 'Menu'}
          systemImage="ellipsis"
          modifiers={[
            buttonStyle(useLiquidGlass ? 'glass' : 'bordered'),
            controlSize(controlSizeMode),
            labelStyle('iconOnly'),
            buttonBorderShape('circle'),
            foregroundStyle(swiftUIColor),
          ]}
        >
          {menuItems}
        </SwiftUIMenu>
      </SwiftUIHost>
    );
  }

  return (
    <TouchableOpacity
      onPress={onAndroidPress}
      style={
        compactPlain
          ? {
              width: 42,
              height: 44,
              justifyContent: 'center',
              alignItems: 'center',
            }
          : {
              width: 44,
              height: 44,
              borderRadius: 22,
              justifyContent: 'center',
              alignItems: 'center',
              backgroundColor: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.07)',
            }
      }
      activeOpacity={0.7}
    >
      <Ionicons name="ellipsis-horizontal" size={20} color={themeColor} />
    </TouchableOpacity>
  );
};