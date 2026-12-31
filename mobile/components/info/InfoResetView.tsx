import React, { useState } from 'react';
import { 
  View, Text, ScrollView, TouchableOpacity, StyleSheet, 
  ActivityIndicator, Platform 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { t } from '../../utils/i18n';
import { showNativeAlert } from '../../modules/chordia-native-menu';
import { 
  logoutApi, 
  syncMusicAndPlaylistsToCloud, 
  ACCOUNT_STORAGE_KEY, 
  OFFLINE_API_QUEUE_KEY 
} from '../../utils/chordiaSync';
import { notifySongLibraryUpdated } from '../../utils/equalizer';

interface InfoResetViewProps {
  dynamicStyles: any;
  themeColor: string;
  isDark: boolean;
  safePadding: any;
  renderHeader: (title: string, rightElement?: React.ReactNode, leftElement?: React.ReactNode) => React.ReactNode;
  language?: string;
  localLibrary: any[];
  setLocalLibrary: (lib: any[]) => void;
  localPlaylists: any[];
  setLocalPlaylists: (pls: any[]) => void;
  stopPlayback?: () => Promise<void>;
  resetAllSettingsToDefault: () => Promise<void>;
  onRestartApp?: () => Promise<void>;
  popView?: () => void;
}

export const InfoResetView: React.FC<InfoResetViewProps> = ({
  dynamicStyles,
  themeColor,
  isDark,
  safePadding,
  renderHeader,
  language = 'ja',
  localLibrary = [],
  setLocalLibrary,
  localPlaylists = [],
  setLocalPlaylists,
  stopPlayback,
  resetAllSettingsToDefault,
  onRestartApp,
  popView,
}) => {
  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const screenBg = dynamicStyles.screenBg || dynamicStyles.bg;
  const [isProcessing, setIsProcessing] = useState(false);

  const baseDir = (FileSystem.documentDirectory || '') + 'chordia/';

  const clearChordiaDirectory = async () => {
    try {
      const info = await FileSystem.getInfoAsync(baseDir);
      if (info.exists) {
        await FileSystem.deleteAsync(baseDir, { idempotent: true });
        await FileSystem.makeDirectoryAsync(baseDir, { intermediates: true });
      }
    } catch (e) {}
  };

  const triggerRestart = async () => {
    if (onRestartApp) {
      await onRestartApp();
    }
  };

  // 1. 楽曲をすべて削除
  const handleDeleteAllSongs = () => {
    showNativeAlert(
      t('reset_delete_songs_title', language),
      t('reset_delete_songs_desc', language),
      [
        { text: t('cancel', language), style: 'cancel' },
        {
          text: t('delete_confirm_btn', language),
          style: 'destructive',
          onPress: async () => {
            try {
              setIsProcessing(true);
              if (stopPlayback) await stopPlayback();

              for (const song of localLibrary) {
                if (song?.localMusicUri) {
                  try {
                    await FileSystem.deleteAsync(song.localMusicUri, { idempotent: true });
                  } catch (e) {}
                }
                if (song?.localImageUri) {
                  try {
                    await FileSystem.deleteAsync(song.localImageUri, { idempotent: true });
                  } catch (e) {}
                }
              }

              const updatedPlaylists = (localPlaylists || []).map((pl: any) =>
                pl.isAll || !pl.music ? pl : { ...pl, music: [] }
              );

              await AsyncStorage.setItem('local_library', JSON.stringify([]));
              await AsyncStorage.setItem('local_playlists', JSON.stringify(updatedPlaylists));

              if (setLocalLibrary) setLocalLibrary([]);
              if (setLocalPlaylists) setLocalPlaylists(updatedPlaylists);

              notifySongLibraryUpdated([]);
              syncMusicAndPlaylistsToCloud();
              await triggerRestart();
            } catch (e: any) {
              showNativeAlert(t('alert_timer_error_title', language), e?.message || 'Error');
            } finally {
              setIsProcessing(false);
            }
          },
        },
      ]
    );
  };

  // 2. プレイリストをすべて削除
  const handleDeleteAllPlaylists = () => {
    showNativeAlert(
      t('reset_delete_playlists_title', language),
      t('reset_delete_playlists_desc', language),
      [
        { text: t('cancel', language), style: 'cancel' },
        {
          text: t('delete_confirm_btn', language),
          style: 'destructive',
          onPress: async () => {
            try {
              setIsProcessing(true);

              for (const pl of localPlaylists) {
                if (pl?.localCoverImageUri) {
                  try {
                    await FileSystem.deleteAsync(pl.localCoverImageUri, { idempotent: true });
                  } catch (e) {}
                }
              }

              await AsyncStorage.setItem('local_playlists', JSON.stringify([]));
              await AsyncStorage.removeItem('chordia_pinned_playlists');

              if (setLocalPlaylists) setLocalPlaylists([]);

              syncMusicAndPlaylistsToCloud();
              await triggerRestart();
            } catch (e: any) {
              showNativeAlert(t('alert_timer_error_title', language), e?.message || 'Error');
            } finally {
              setIsProcessing(false);
            }
          },
        },
      ]
    );
  };

  // 3. 設定をすべてデフォルトに戻す
  const handleResetSettings = () => {
    showNativeAlert(
      t('reset_settings_title', language),
      t('reset_settings_desc', language),
      [
        { text: t('cancel', language), style: 'cancel' },
        {
          text: t('confirm', language),
          style: 'destructive',
          onPress: async () => {
            try {
              setIsProcessing(true);
              await resetAllSettingsToDefault();
              await triggerRestart();
            } catch (e: any) {
              showNativeAlert(t('alert_timer_error_title', language), e?.message || 'Error');
            } finally {
              setIsProcessing(false);
            }
          },
        },
      ]
    );
  };

  // 4. Chordiaアカウントのリセット
  const handleResetAccount = () => {
    showNativeAlert(
      t('account_logout_confirm_title', language),
      t('account_logout_confirm_desc', language),
      [
        { text: t('cancel', language), style: 'cancel' },
        {
          text: t('account_logout_btn', language),
          style: 'destructive',
          onPress: async () => {
            try {
              setIsProcessing(true);
              const saved = await AsyncStorage.getItem(ACCOUNT_STORAGE_KEY);
              if (saved) {
                const parsed = JSON.parse(saved);
                if (parsed.sid && parsed.username && parsed.deviceName) {
                  try {
                    await logoutApi(parsed.sid, parsed.username, parsed.deviceName);
                  } catch (e) {}
                }
              }

              const accountKeys = [
                ACCOUNT_STORAGE_KEY,
                'chordia_focus_history',
                'chordia_temp_work_seconds',
                'chordia_playback_history',
                'chordia_pending_play_history',
                'chordia_pending_work_history',
                OFFLINE_API_QUEUE_KEY,
              ];
              for (const k of accountKeys) {
                await AsyncStorage.removeItem(k);
              }
              await triggerRestart();
            } catch (e: any) {
              showNativeAlert(t('alert_timer_error_title', language), e?.message || 'Error');
            } finally {
              setIsProcessing(false);
            }
          },
        },
      ]
    );
  };

  // 5. 統計のリセット（ローカル）
  const handleResetLocalStats = () => {
    showNativeAlert(
      t('reset_stats_title', language),
      t('reset_stats_desc', language),
      [
        { text: t('cancel', language), style: 'cancel' },
        {
          text: t('delete_confirm_btn', language),
          style: 'destructive',
          onPress: async () => {
            try {
              setIsProcessing(true);
              const localKeys = [
                'chordia_focus_history',
                'chordia_temp_work_seconds',
                'chordia_playback_history',
                'recently_played_songs',
                'recently_played_collections',
              ];
              for (const k of localKeys) {
                await AsyncStorage.removeItem(k);
              }
              await triggerRestart();
            } catch (e: any) {
              showNativeAlert(t('alert_timer_error_title', language), e?.message || 'Error');
            } finally {
              setIsProcessing(false);
            }
          },
        },
      ]
    );
  };

  // 6. すべてリセット
  const handleResetEverything = () => {
    showNativeAlert(
      t('reset_everything_title', language),
      t('reset_everything_desc', language),
      [
        { text: t('cancel', language), style: 'cancel' },
        {
          text: t('reset_everything_confirm_btn', language),
          style: 'destructive',
          onPress: async () => {
            try {
              setIsProcessing(true);
              if (stopPlayback) await stopPlayback();

              try {
                const saved = await AsyncStorage.getItem(ACCOUNT_STORAGE_KEY);
                if (saved) {
                  const parsed = JSON.parse(saved);
                  if (parsed.sid && parsed.username && parsed.deviceName) {
                    await logoutApi(parsed.sid, parsed.username, parsed.deviceName);
                  }
                }
              } catch (e) {}

              await clearChordiaDirectory();
              await AsyncStorage.clear();

              if (setLocalLibrary) setLocalLibrary([]);
              if (setLocalPlaylists) setLocalPlaylists([]);
              notifySongLibraryUpdated([]);

              await resetAllSettingsToDefault();
              await triggerRestart();
            } catch (e: any) {
              showNativeAlert(t('alert_timer_error_title', language), e?.message || 'Error');
            } finally {
              setIsProcessing(false);
            }
          },
        },
      ]
    );
  };

  const resetItems = [
    {
      title: t('reset_item_delete_songs', language),
      desc: t('reset_item_delete_songs_desc', language),
      icon: 'musical-notes',
      iconColor: '#ef4444',
      onPress: handleDeleteAllSongs,
    },
    {
      title: t('reset_item_delete_playlists', language),
      desc: t('reset_item_delete_playlists_desc', language),
      icon: 'list',
      iconColor: '#f97316',
      onPress: handleDeleteAllPlaylists,
    },
    {
      title: t('reset_item_default_settings', language),
      desc: t('reset_item_default_settings_desc', language),
      icon: 'options',
      iconColor: themeColor,
      onPress: handleResetSettings,
    },
    {
      title: t('reset_item_account', language),
      desc: t('reset_item_account_desc', language),
      icon: 'person-circle',
      iconColor: '#8b5cf6',
      onPress: handleResetAccount,
    },
    {
      title: t('reset_item_stats', language),
      desc: t('reset_item_stats_desc', language),
      icon: 'stats-chart',
      iconColor: '#06b6d4',
      onPress: handleResetLocalStats,
    },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: screenBg }}>
      <View style={{ position: 'absolute', top: -100, bottom: -100, left: -100, right: -100, backgroundColor: screenBg, zIndex: -1 }} />
      {renderHeader(t('menu_reset', language))}

      <ScrollView contentContainerStyle={[safePadding, { paddingTop: 14 }]} showsVerticalScrollIndicator={false}>
        {/* 注意喚起バナー */}
        <View style={[
          s.card,
          {
            backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card,
            borderColor: isDark ? 'rgba(239, 68, 68, 0.35)' : 'rgba(239, 68, 68, 0.25)',
            marginBottom: 20,
            overflow: 'hidden',
          }
        ]}>
          {useLiquidGlass && (
            <GlassView pointerEvents="none" glassEffectStyle="regular" colorScheme={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <Ionicons name="warning-outline" size={24} color="#ef4444" />
            <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: 'bold' }}>
              {t('reset_warning_title', language)}
            </Text>
          </View>
          <Text style={{ color: dynamicStyles.subText, fontSize: 13, lineHeight: 19 }}>
            {t('reset_warning_desc', language)}
          </Text>
        </View>

        {/* 個別初期化リスト */}
        <View style={[
          s.card,
          {
            backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card,
            borderColor: dynamicStyles.border,
            padding: 0,
            overflow: 'hidden',
            marginBottom: 24,
          }
        ]}>
          {useLiquidGlass && (
            <GlassView pointerEvents="none" glassEffectStyle="regular" colorScheme={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
          )}
          {resetItems.map((item, index) => {
            const isLast = index === resetItems.length - 1;
            return (
              <TouchableOpacity
                key={index}
                style={[
                  s.row,
                  !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: dynamicStyles.border },
                ]}
                onPress={item.onPress}
                activeOpacity={0.65}
                disabled={isProcessing}
              >
                <View style={[s.iconBox, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.04)' }]}>
                  <Ionicons name={item.icon as any} size={22} color={item.iconColor} />
                </View>
                <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                  <Text style={{ color: dynamicStyles.text, fontSize: 15, fontWeight: '700' }}>
                    {item.title}
                  </Text>
                  <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 3, lineHeight: 17 }}>
                    {item.desc}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={dynamicStyles.subText} />
              </TouchableOpacity>
            );
          })}
        </View>

        {/* すべてリセット（完全初期化） */}
        <TouchableOpacity
          style={[
            s.everythingCard,
            {
              backgroundColor: useLiquidGlass ? 'transparent' : (isDark ? 'rgba(239, 68, 68, 0.12)' : 'rgba(239, 68, 68, 0.08)'),
              borderColor: '#ef4444',
              overflow: 'hidden',
            }
          ]}
          onPress={handleResetEverything}
          activeOpacity={0.7}
          disabled={isProcessing}
        >
          {useLiquidGlass && (
            <GlassView
              pointerEvents="none"
              glassEffectStyle="regular"
              isInteractive
              colorScheme={isDark ? 'dark' : 'light'}
              tintColor="rgba(239, 68, 68, 0.35)"
              style={StyleSheet.absoluteFill}
            />
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={[s.iconBox, { backgroundColor: '#ef4444' }]}>
              <Ionicons name="trash" size={22} color="#ffffff" />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: '#ef4444', fontSize: 16, fontWeight: 'bold' }}>
                {t('reset_item_everything', language)}
              </Text>
              <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 4, lineHeight: 17 }}>
                {t('reset_item_everything_desc', language)}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#ef4444" />
          </View>
        </TouchableOpacity>

        {isProcessing && (
          <View style={{ alignItems: 'center', marginTop: 20 }}>
            <ActivityIndicator size="small" color={themeColor} />
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const s = StyleSheet.create({
  card: { borderRadius: 20, padding: 18, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', padding: 16 },
  iconBox: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center', marginRight: 14 },
  everythingCard: { borderRadius: 20, padding: 18, borderWidth: 1.5 },
});