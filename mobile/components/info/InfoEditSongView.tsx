import React from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  Image, KeyboardAvoidingView, Platform, StyleSheet,
} from 'react-native';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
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
} from '@expo/ui/swift-ui/modifiers';
import { t } from '../../utils/i18n';
import { GlassTextInput } from '../ui/GlassTextInput';
import { SongCustomEqSection } from './SongCustomEqSection';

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

export const InfoEditSongView = ({
  dynamicStyles, themeColor, textColor, isDark, safePadding,
  editingTargetSongs = [],
  editTitle, setEditTitle, editArtist, setEditArtist, editAlbum, setEditAlbum,
  editTrack, setEditTrack, editDisc, setEditDisc, editYear, setEditYear,
  editIsrc, setEditIsrc,
  editCustomEq, setEditCustomEq,
  editLyric, setEditLyric, saveEditedSongs, renderHeader, language = 'ja',
}: any) => {
  const isMulti = editingTargetSongs.length > 1;
  const firstSong = editingTargetSongs[0];
  const previewArt = isMulti ? DEFAULT_ICON : (firstSong?.localImageUri ? { uri: firstSong.localImageUri } : DEFAULT_ICON);
  const keepStr = t('keep_label', language);
  const screenBg = dynamicStyles.screenBg || dynamicStyles.bg;
  const resolvedIsDark = isDark !== undefined ? isDark : dynamicStyles.bg === '#000000';
  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const swiftUIColor = toSwiftUIColor(themeColor);

  // 右上の保存ボタン（iOS は Liquid Glass ネイティブカプセルボタン）
  const saveHeaderBtn = Platform.OS === 'ios' ? (
    <SwiftUIHost matchContents colorScheme={resolvedIsDark ? 'dark' : 'light'}>
      <SwiftUIButton
        label={t('save', language)}
        onPress={saveEditedSongs}
        modifiers={[
          buttonStyle(useLiquidGlass ? 'glass' : 'bordered'),
          buttonBorderShape('capsule'),
          controlSize('large'),
          foregroundStyle(swiftUIColor),
        ]}
      />
    </SwiftUIHost>
  ) : (
    <TouchableOpacity
      onPress={saveEditedSongs}
      style={{
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderRadius: 14,
        backgroundColor: themeColor,
      }}
    >
      <Text style={{ color: textColor, fontWeight: 'bold', fontSize: 13 }}>
        {t('save', language)}
      </Text>
    </TouchableOpacity>
  );

  const inputContainerStyle = {
    height: 48,
    borderRadius: 14,
    borderWidth: useLiquidGlass ? 0 : 1,
    borderColor: dynamicStyles.border,
    overflow: 'hidden' as const,
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: screenBg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={{ position: 'absolute', top: -100, bottom: -100, left: -100, right: -100, backgroundColor: screenBg, zIndex: -1 }} />
      {renderHeader(isMulti ? t('edit_song_multi_title', language) : t('edit_song_title', language), saveHeaderBtn)}

      <ScrollView contentContainerStyle={[safePadding, { paddingTop: 15 }]}>
        <View style={{ alignItems: 'center', marginBottom: 20 }}>
          <Image
            source={previewArt}
            style={{ width: 110, height: 110, borderRadius: 16, shadowOpacity: 0.15, shadowRadius: 8, marginBottom: 10 }}
          />
          <Text style={{ color: dynamicStyles.text, fontSize: 15, fontWeight: 'bold' }}>
            {isMulti ? `${t('multiple_selection', language)} (${editingTargetSongs.length} ${t('songs_count', language)})` : (firstSong?.title || 'Untitled')}
          </Text>
          {isMulti && (
            <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 4 }}>
              {t('keep_tag_note', language)}
            </Text>
          )}
        </View>

        <View style={{ gap: 15 }}>
          {/* 曲名 */}
          <View>
            <Text style={{ color: dynamicStyles.subText, fontSize: 12, fontWeight: 'bold', marginBottom: 6, marginLeft: 4 }}>
              {t('song_title', language)}
            </Text>
            <GlassTextInput
              isDark={resolvedIsDark}
              backgroundColor={dynamicStyles.card}
              containerStyle={inputContainerStyle}
              inputStyle={{
                color: editTitle === keepStr ? dynamicStyles.subText : dynamicStyles.text,
                fontSize: 15,
                fontWeight: '600',
                paddingHorizontal: 14,
              }}
              value={editTitle}
              onChangeText={setEditTitle}
              placeholder={t('song_title_placeholder', language)}
              placeholderTextColor={dynamicStyles.subText}
            />
          </View>

          {/* アーティスト */}
          <View>
            <Text style={{ color: dynamicStyles.subText, fontSize: 12, fontWeight: 'bold', marginBottom: 6, marginLeft: 4 }}>
              {t('artist', language)}
            </Text>
            <GlassTextInput
              isDark={resolvedIsDark}
              backgroundColor={dynamicStyles.card}
              containerStyle={inputContainerStyle}
              inputStyle={{
                color: editArtist === keepStr ? dynamicStyles.subText : dynamicStyles.text,
                fontSize: 15,
                paddingHorizontal: 14,
              }}
              value={editArtist}
              onChangeText={setEditArtist}
              placeholder={t('artist_placeholder', language)}
              placeholderTextColor={dynamicStyles.subText}
            />
          </View>

          {/* アルバム */}
          <View>
            <Text style={{ color: dynamicStyles.subText, fontSize: 12, fontWeight: 'bold', marginBottom: 6, marginLeft: 4 }}>
              {t('album', language)}
            </Text>
            <GlassTextInput
              isDark={resolvedIsDark}
              backgroundColor={dynamicStyles.card}
              containerStyle={inputContainerStyle}
              inputStyle={{
                color: editAlbum === keepStr ? dynamicStyles.subText : dynamicStyles.text,
                fontSize: 15,
                paddingHorizontal: 14,
              }}
              value={editAlbum}
              onChangeText={setEditAlbum}
              placeholder={t('album_placeholder', language)}
              placeholderTextColor={dynamicStyles.subText}
            />
          </View>

          {/* トラック / ディスク / リリース年 */}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: dynamicStyles.subText, fontSize: 12, fontWeight: 'bold', marginBottom: 6, marginLeft: 4 }}>
                {t('track_number', language)}
              </Text>
              <GlassTextInput
                isDark={resolvedIsDark}
                backgroundColor={dynamicStyles.card}
                containerStyle={inputContainerStyle}
                inputStyle={{
                  color: editTrack === keepStr ? dynamicStyles.subText : dynamicStyles.text,
                  fontSize: 15,
                  paddingHorizontal: 14,
                }}
                value={editTrack}
                onChangeText={setEditTrack}
                placeholder="1"
                placeholderTextColor={dynamicStyles.subText}
                keyboardType={editTrack === keepStr ? 'default' : 'number-pad'}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: dynamicStyles.subText, fontSize: 12, fontWeight: 'bold', marginBottom: 6, marginLeft: 4 }}>
                {t('disc_number', language)}
              </Text>
              <GlassTextInput
                isDark={resolvedIsDark}
                backgroundColor={dynamicStyles.card}
                containerStyle={inputContainerStyle}
                inputStyle={{
                  color: editDisc === keepStr ? dynamicStyles.subText : dynamicStyles.text,
                  fontSize: 15,
                  paddingHorizontal: 14,
                }}
                value={editDisc}
                onChangeText={setEditDisc}
                placeholder="1"
                placeholderTextColor={dynamicStyles.subText}
                keyboardType={editDisc === keepStr ? 'default' : 'number-pad'}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: dynamicStyles.subText, fontSize: 12, fontWeight: 'bold', marginBottom: 6, marginLeft: 4 }}>
                {t('release_year', language)}
              </Text>
              <GlassTextInput
                isDark={resolvedIsDark}
                backgroundColor={dynamicStyles.card}
                containerStyle={inputContainerStyle}
                inputStyle={{
                  color: editYear === keepStr ? dynamicStyles.subText : dynamicStyles.text,
                  fontSize: 15,
                  paddingHorizontal: 14,
                }}
                value={editYear}
                onChangeText={setEditYear}
                placeholder="2026"
                placeholderTextColor={dynamicStyles.subText}
                keyboardType={editYear === keepStr ? 'default' : 'number-pad'}
              />
            </View>
          </View>

          {/* ISRC */}
          <View>
            <Text style={{ color: dynamicStyles.subText, fontSize: 12, fontWeight: 'bold', marginBottom: 6, marginLeft: 4 }}>
              {t('isrc_code', language)}
            </Text>
            <GlassTextInput
              isDark={resolvedIsDark}
              backgroundColor={dynamicStyles.card}
              containerStyle={inputContainerStyle}
              inputStyle={{
                color: editIsrc === keepStr ? dynamicStyles.subText : dynamicStyles.text,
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

          {/* 曲ごとのカスタムイコライザ設定（SwiftUI ネイティブ選択肢） */}
          {setEditCustomEq && (
            <SongCustomEqSection
              value={editCustomEq}
              onChange={setEditCustomEq}
              dynamicStyles={dynamicStyles}
              themeColor={themeColor}
              textColor={textColor}
              isDark={resolvedIsDark}
              isMulti={isMulti}
              language={language}
            />
          )}

          {/* 歌詞 */}
          <View style={{ marginTop: 5 }}>
            <Text style={{ color: dynamicStyles.subText, fontSize: 12, fontWeight: 'bold', marginBottom: 6, marginLeft: 4 }}>
              {t('lyrics', language)}
            </Text>
            <GlassTextInput
              isDark={resolvedIsDark}
              backgroundColor={dynamicStyles.card}
              containerStyle={{
                minHeight: 120,
                maxHeight: 200,
                borderRadius: 14,
                borderWidth: useLiquidGlass ? 0 : 1,
                borderColor: dynamicStyles.border,
                overflow: 'hidden' as const,
              }}
              inputStyle={{
                color: editLyric === keepStr ? dynamicStyles.subText : dynamicStyles.text,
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

          {/* 一番下の変更を保存ボタン（iOS は SwiftUI Liquid Glass カプセル） */}
          {Platform.OS === 'ios' ? (
            <SwiftUIHost
              style={{ width: '100%', height: 52, marginTop: 15 }}
              colorScheme={resolvedIsDark ? 'dark' : 'light'}
            >
              <SwiftUIButton
                label={t('save_changes_btn', language)}
                onPress={saveEditedSongs}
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
            <TouchableOpacity
              style={{
                height: 52,
                borderRadius: 26,
                backgroundColor: themeColor,
                justifyContent: 'center',
                alignItems: 'center',
                marginTop: 15,
                shadowColor: themeColor,
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.3,
                shadowRadius: 6,
                elevation: 3,
              }}
              onPress={saveEditedSongs}
            >
              <Text style={{ color: textColor, fontSize: 16, fontWeight: 'bold' }}>
                {t('save_changes_btn', language)}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};