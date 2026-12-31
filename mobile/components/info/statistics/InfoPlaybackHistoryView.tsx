import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Platform, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import {
  Button as SwiftUIButton,
  Divider as SwiftUIDivider,
  Host as SwiftUIHost,
  Menu as SwiftUIMenu,
} from '@expo/ui/swift-ui';
import {
  buttonBorderShape,
  buttonStyle,
  controlSize,
  foregroundStyle,
  labelStyle,
} from '@expo/ui/swift-ui/modifiers';
import { MarqueeText } from '../../MarqueeText';
import { t } from '../../../utils/i18n';
import { showNativeAlert } from '../../../modules/chordia-native-menu';
import {
  DeletePeriod,
  PlayHistoryItem,
  deletePlayHistoryBatchApi,
  getCutoffDate,
  loadAllPlayHistoryApi,
  parseSyncDate,
} from '../../../utils/chordiaSync';
import {
  ACCOUNT_STORAGE_KEY,
  AnimatedMenuButton,
  DEFAULT_ICON,
  DeletingBlockOverlay,
  HistoryDeleteMenuModal,
  toSwiftUIColor,
} from './statisticsShared';

export const InfoPlaybackHistoryView = ({
  dynamicStyles, themeColor, isDark, safePadding, renderHeader, language = 'ja', localLibrary = []
}: any) => {
  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const screenBg = dynamicStyles.screenBg || dynamicStyles.bg;
  const swiftUIColor = toSwiftUIColor(themeColor);
  const [playbackList, setPlaybackList] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [accountSid, setAccountSid] = useState<string | null>(null);

  const libraryArtMap = useMemo(() => {
    const map = new Map<string, string>();
    localLibrary.forEach((s: any) => {
      const key = `${(s.title || '').trim().toLowerCase()}:::${(s.artist || '').trim().toLowerCase()}`;
      if (s.localImageUri && !map.has(key)) map.set(key, s.localImageUri);
    });
    return map;
  }, [localLibrary]);

  const loadData = async () => {
    try {
      setIsLoading(true);
      const accountJson = await AsyncStorage.getItem(ACCOUNT_STORAGE_KEY);
      if (accountJson) {
        const account = JSON.parse(accountJson);
        if (account.sid) {
          setAccountSid(account.sid);
          const res = await loadAllPlayHistoryApi(account.sid);
          if (res.success && res.history) {
            const sorted = [...res.history].sort((a, b) => {
              const dateA = a.date ? parseSyncDate(a.date).getTime() : 0;
              const dateB = b.date ? parseSyncDate(b.date).getTime() : 0;
              return dateB - dateA;
            });
            setPlaybackList(sorted);
            setIsLoading(false);
            return;
          }
        }
      }
      const ph = await AsyncStorage.getItem('chordia_playback_history');
      if (ph) {
        const parsed = JSON.parse(ph);
        parsed.sort((a: any, b: any) => new Date(b.playedAt || 0).getTime() - new Date(a.playedAt || 0).getTime());
        setPlaybackList(parsed);
      }
    } catch (e) {
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { loadData(); }, [language]);

  const handleSelectDeletePeriod = (period: DeletePeriod) => {
    const isSync = !!accountSid;
    const title = isSync ? t('delete_history_confirm_sync_title', language) : t('delete_history_confirm_local_title', language);
    const desc = isSync ? t('delete_history_confirm_sync_desc', language) : t('delete_history_confirm_local_desc', language);

    showNativeAlert(title, desc, [
      { text: t('cancel', language), style: 'cancel' },
      {
        text: t('delete_confirm_btn', language),
        style: 'destructive',
        onPress: async () => {
          setIsDeleting(true);
          const cutoff = getCutoffDate(period);
          try {
            if (accountSid) {
              const toDeleteFromCloud = playbackList.filter((item: PlayHistoryItem) => {
                if (period === 'all') return true;
                const itemDate = item.date ? parseSyncDate(item.date) : new Date(0);
                return itemDate < cutoff;
              });
              if (toDeleteFromCloud.length > 0) {
                await deletePlayHistoryBatchApi(accountSid, toDeleteFromCloud);
              }
            }

            if (period === 'all') {
              await AsyncStorage.setItem('chordia_playback_history', JSON.stringify([]));
              setPlaybackList([]);
            } else {
              const localRaw = await AsyncStorage.getItem('chordia_playback_history');
              let localList: any[] = localRaw ? JSON.parse(localRaw) : [];
              localList = localList.filter((item: any) => new Date(item.playedAt || 0) >= cutoff);
              await AsyncStorage.setItem('chordia_playback_history', JSON.stringify(localList));
              setPlaybackList((prev) =>
                prev.filter((item) => {
                  const itemDate = item.date ? parseSyncDate(item.date) : new Date(item.playedAt || 0);
                  return itemDate >= cutoff;
                })
              );
            }

            setIsDeleting(false);
            setTimeout(() => showNativeAlert(t('confirm', language), t('delete_history_success', language)), 100);
          } catch (e: any) {
            setIsDeleting(false);
            setTimeout(() => showNativeAlert(t('alert_timer_error_title', language), e?.message || t('delete_history_failed', language)), 100);
          }
        },
      },
    ]);
  };

  const handleSelectDeletePeriodRef = useRef(handleSelectDeletePeriod);
  handleSelectDeletePeriodRef.current = handleSelectDeletePeriod;

  const headerRight = Platform.OS === 'ios' ? (
    <SwiftUIHost matchContents colorScheme={isDark ? 'dark' : 'light'}>
      <SwiftUIMenu
        label={t('delete_history_menu_title', language)}
        systemImage="ellipsis"
        modifiers={[
          buttonStyle(useLiquidGlass ? 'glass' : 'bordered'),
          controlSize('extraLarge'),
          labelStyle('iconOnly'),
          buttonBorderShape('circle'),
          foregroundStyle(swiftUIColor),
        ]}
      >
        <SwiftUIButton label={t('delete_keep_1day', language)} systemImage="trash" role="destructive" onPress={() => setTimeout(() => handleSelectDeletePeriodRef.current('1day'), 100)} />
        <SwiftUIButton label={t('delete_keep_1week', language)} systemImage="trash" role="destructive" onPress={() => setTimeout(() => handleSelectDeletePeriodRef.current('1week'), 100)} />
        <SwiftUIButton label={t('delete_keep_1month', language)} systemImage="trash" role="destructive" onPress={() => setTimeout(() => handleSelectDeletePeriodRef.current('1month'), 100)} />
        <SwiftUIButton label={t('delete_keep_1year', language)} systemImage="trash" role="destructive" onPress={() => setTimeout(() => handleSelectDeletePeriodRef.current('1year'), 100)} />
        <SwiftUIDivider />
        <SwiftUIButton label={t('delete_all_history', language)} systemImage="trash.fill" role="destructive" onPress={() => setTimeout(() => handleSelectDeletePeriodRef.current('all'), 100)} />
      </SwiftUIMenu>
    </SwiftUIHost>
  ) : (
    <AnimatedMenuButton onPress={() => setMenuVisible(true)} isDark={isDark} textStyle={dynamicStyles.text} useLiquidGlass={useLiquidGlass} />
  );

  return (
    <View style={{ flex: 1, backgroundColor: screenBg }}>
      <View style={{ position: 'absolute', top: -100, bottom: -100, left: -100, right: -100, backgroundColor: screenBg, zIndex: -1 }} />
      {renderHeader(t('playback_history_title', language), headerRight)}
      {isLoading ? (
        <ActivityIndicator color={themeColor} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={playbackList}
          keyExtractor={(item, index) => `${item.id || index}-${item.date || item.playedAt}`}
          contentContainerStyle={safePadding}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', marginTop: 80 }}>
              <Ionicons name="musical-notes-outline" size={80} color={dynamicStyles.border} />
              <Text style={{ color: dynamicStyles.subText, marginTop: 15, fontSize: 16, fontWeight: 'bold' }}>{t('no_playback_history', language)}</Text>
            </View>
          }
          renderItem={({ item }) => {
            const d = item.date ? parseSyncDate(item.date) : (item.playedAt ? new Date(item.playedAt) : new Date());
            const dateStr = `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
            const key = `${(item.title || '').trim().toLowerCase()}:::${(item.artist || '').trim().toLowerCase()}`;
            const artUri = item.localImageUri || libraryArtMap.get(key);

            return (
              <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card, padding: 14, borderRadius: 16, marginBottom: 10, borderWidth: 1, borderColor: dynamicStyles.border, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.04, shadowRadius: 3, elevation: 2, overflow: 'hidden' }}>
                {useLiquidGlass && <GlassView pointerEvents="none" glassEffectStyle="regular" colorScheme={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />}
                <Image source={artUri ? { uri: artUri } : DEFAULT_ICON} style={{ width: 44, height: 44, borderRadius: 8, marginRight: 12 }} />
                <View style={{ flex: 1, minWidth: 0, marginRight: 10 }}>
                  <MarqueeText text={item.title || 'Untitled'} style={{ color: dynamicStyles.text, fontSize: 15, fontWeight: 'bold' }} />
                  <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 2 }} numberOfLines={1}>{item.artist || 'Unknown'} • {item.album || 'Unknown Album'}</Text>
                </View>
                <View style={{ alignItems: 'flex-end', justifyContent: 'center' }}>
                  <Text style={{ color: dynamicStyles.subText, fontSize: 12, fontWeight: '600' }}>{dateStr}</Text>
                  {item.device && <Text style={{ color: dynamicStyles.subText, fontSize: 11, marginTop: 3, opacity: 0.8 }} numberOfLines={1}>{item.device}</Text>}
                </View>
              </View>
            );
          }}
        />
      )}

      {Platform.OS !== 'ios' && (
        <HistoryDeleteMenuModal visible={menuVisible} onClose={() => setMenuVisible(false)} onSelectPeriod={handleSelectDeletePeriod} dynamicStyles={dynamicStyles} language={language} />
      )}
      <DeletingBlockOverlay visible={isDeleting} dynamicStyles={dynamicStyles} themeColor={themeColor} language={language} />
    </View>
  );
};