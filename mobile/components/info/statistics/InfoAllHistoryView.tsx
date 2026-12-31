import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, StyleSheet, Text, View } from 'react-native';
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
import { t } from '../../../utils/i18n';
import { showNativeAlert } from '../../../modules/chordia-native-menu';
import {
  DeletePeriod,
  WorkHistoryItem,
  deleteWorkHistoryBatchApi,
  formatWorkDuration,
  formatWorkSessionEndTime,
  getCutoffDate,
  loadAllWorkHistoryApi,
  parseDurationToSeconds,
  parseSyncDate,
} from '../../../utils/chordiaSync';
import {
  ACCOUNT_STORAGE_KEY,
  AnimatedMenuButton,
  DeletingBlockOverlay,
  HistoryDeleteMenuModal,
  formatSecToHMS,
  toSwiftUIColor,
} from './statisticsShared';

export const InfoAllHistoryView = ({
  dynamicStyles, themeColor, isDark, safePadding, renderHeader, language = 'ja'
}: any) => {
  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const screenBg = dynamicStyles.screenBg || dynamicStyles.bg;
  const swiftUIColor = toSwiftUIColor(themeColor);
  const [historyList, setHistoryList] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [accountSid, setAccountSid] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setIsLoading(true);
      const accountJson = await AsyncStorage.getItem(ACCOUNT_STORAGE_KEY);
      if (accountJson) {
        const account = JSON.parse(accountJson);
        if (account.sid) {
          setAccountSid(account.sid);
          const res = await loadAllWorkHistoryApi(account.sid);
          if (res.success && res.history) {
            const formatted = res.history.map((item, idx) => ({
              id: `sync_all_${item.end}_${idx}`,
              date: parseSyncDate(item.end).toISOString(),
              duration: parseDurationToSeconds(item.time),
              device: item.device,
              rawEnd: item.end,
              rawTime: item.time,
            }));
            formatted.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
            setHistoryList(formatted);
            setIsLoading(false);
            return;
          }
        }
      }
      const local = await AsyncStorage.getItem('chordia_focus_history');
      if (local) {
        const parsed = JSON.parse(local);
        parsed.sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime());
        setHistoryList(parsed);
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
              const toDeleteFromCloud: WorkHistoryItem[] = historyList
                .filter((item) => (period === 'all' ? true : new Date(item.date) < cutoff))
                .map((item) => ({
                  end: item.rawEnd || formatWorkSessionEndTime(new Date(item.date)),
                  time: item.rawTime || formatWorkDuration(item.duration),
                  device: item.device || '',
                }));
              if (toDeleteFromCloud.length > 0) {
                await deleteWorkHistoryBatchApi(accountSid, toDeleteFromCloud);
              }
            }

            if (period === 'all') {
              await AsyncStorage.setItem('chordia_focus_history', JSON.stringify([]));
              setHistoryList([]);
            } else {
              const localRaw = await AsyncStorage.getItem('chordia_focus_history');
              let localList: any[] = localRaw ? JSON.parse(localRaw) : [];
              localList = localList.filter((item: any) => new Date(item.date) >= cutoff);
              await AsyncStorage.setItem('chordia_focus_history', JSON.stringify(localList));
              setHistoryList((prev) => prev.filter((item) => new Date(item.date) >= cutoff));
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
      {renderHeader(t('focus_history_title', language), headerRight)}
      {isLoading ? (
        <ActivityIndicator color={themeColor} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={historyList}
          keyExtractor={(item, index) => `${item.id || index}`}
          contentContainerStyle={safePadding}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', marginTop: 80 }}>
              <Ionicons name="time-outline" size={80} color={dynamicStyles.border} />
              <Text style={{ color: dynamicStyles.subText, marginTop: 15, fontSize: 16, fontWeight: 'bold' }}>{t('no_focus_history', language)}</Text>
            </View>
          }
          renderItem={({ item }) => {
            const d = new Date(item.date);
            const dateStr = `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
            return (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card, padding: 16, borderRadius: 16, marginBottom: 12, borderWidth: 1, borderColor: dynamicStyles.border, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 2, overflow: 'hidden' }}>
                {useLiquidGlass && <GlassView pointerEvents="none" glassEffectStyle="regular" colorScheme={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />}
                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 10 }}>
                  <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(79, 70, 229, 0.12)', justifyContent: 'center', alignItems: 'center', marginRight: 15 }}>
                    <Ionicons name="checkmark-done-circle" size={26} color={themeColor} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ color: dynamicStyles.text, fontSize: 15, fontWeight: 'bold' }} numberOfLines={1}>{dateStr}</Text>
                    {item.device && <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 2, opacity: 0.8 }} numberOfLines={1}>{item.device}</Text>}
                  </View>
                </View>
                <Text style={{ color: themeColor, fontSize: 17, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{formatSecToHMS(item.duration)}</Text>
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