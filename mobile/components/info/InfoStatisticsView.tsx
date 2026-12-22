import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { MarqueeText } from '../MarqueeText';
import { LanguageCode, t } from '../../utils/i18n';
import {
  loadAllPlayHistoryApi,
  loadAllWorkHistoryApi,
  parseDurationToSeconds,
  parseSyncDate,
} from '../../utils/chordiaSync';
import {
  ACCOUNT_STORAGE_KEY,
  DEFAULT_ICON,
  GRAPH_HEIGHT,
  WEEKDAY_SHORT,
  formatSecToHMS,
} from './statistics/statisticsShared';

export { formatSecToHMS } from './statistics/statisticsShared';
export { InfoRanking7DaysView } from './statistics/InfoRanking7DaysView';
export { InfoAllHistoryView } from './statistics/InfoAllHistoryView';
export { InfoPlaybackHistoryView } from './statistics/InfoPlaybackHistoryView';

export const InfoStatisticsView = ({
  dynamicStyles, themeColor, isDark, isLandscape, safePadding,
  focusHistory = [], pushView, renderHeader, language = 'ja', localLibrary = []
}: any) => {
  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const screenBg = dynamicStyles.screenBg || dynamicStyles.bg;
  const [selectedDayIndex, setSelectedDayIndex] = useState<number | null>(6);
  const [playbackHistory, setPlaybackHistory] = useState<any[]>([]);
  const [activeFocusHistory, setActiveFocusHistory] = useState<any[]>(focusHistory);
  const [isSyncAccount, setIsSyncAccount] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const libraryArtMap = useMemo(() => {
    const map = new Map<string, string>();
    localLibrary.forEach((s: any) => {
      const key = `${(s.title || '').trim().toLowerCase()}:::${(s.artist || '').trim().toLowerCase()}`;
      if (s.localImageUri && !map.has(key)) map.set(key, s.localImageUri);
    });
    return map;
  }, [localLibrary]);

  useEffect(() => {
    (async () => {
      try {
        setIsLoading(true);
        const accountJson = await AsyncStorage.getItem(ACCOUNT_STORAGE_KEY);
        if (accountJson) {
          const account = JSON.parse(accountJson);
          if (account.sid) {
            setIsSyncAccount(true);
            const [playRes, workRes] = await Promise.all([
              loadAllPlayHistoryApi(account.sid),
              loadAllWorkHistoryApi(account.sid),
            ]);

            if (playRes.success && playRes.history) setPlaybackHistory(playRes.history);
            if (workRes.success && workRes.history) {
              const formattedWork = workRes.history.map((item, idx) => ({
                id: `sync_${item.end}_${idx}`,
                date: parseSyncDate(item.end).toISOString(),
                duration: parseDurationToSeconds(item.time),
                device: item.device,
                rawEnd: item.end,
                rawTime: item.time,
              }));
              formattedWork.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
              setActiveFocusHistory(formattedWork);
            }
            setIsLoading(false);
            return;
          }
        }

        setIsSyncAccount(false);
        const ph = await AsyncStorage.getItem('chordia_playback_history');
        if (ph) setPlaybackHistory(JSON.parse(ph));
        setActiveFocusHistory([...focusHistory].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
      } catch (e) {
      } finally {
        setIsLoading(false);
      }
    })();
  }, [language, focusHistory]);

  const getLast7DaysData = () => {
    const days = [];
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      d.setHours(0, 0, 0, 0);
      days.push(d);
    }

    const dayNames = WEEKDAY_SHORT[language as LanguageCode] || WEEKDAY_SHORT.ja;

    return days.map((d) => {
      const nextDay = new Date(d);
      nextDay.setDate(d.getDate() + 1);
      const totalSec = activeFocusHistory
        .filter((h: any) => {
          const hd = new Date(h.date);
          return hd >= d && hd < nextDay;
        })
        .reduce((sum: number, h: any) => sum + (h.duration || 0), 0);

      return {
        date: d,
        totalSec,
        label: `${d.getMonth() + 1}/${d.getDate()}`,
        dayName: dayNames[d.getDay()],
        fullDateLabel: `${d.getMonth() + 1}/${d.getDate()} (${dayNames[d.getDay()]})`,
      };
    });
  };

  const allRankingSongsLast7Days = useMemo(() => {
    if (!playbackHistory || playbackHistory.length === 0) return [];
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const countsMap = new Map<string, { song: any; count: number }>();

    for (const item of playbackHistory) {
      const playedDate = item.date ? parseSyncDate(item.date) : (item.playedAt ? new Date(item.playedAt) : new Date(0));
      if (playedDate >= sevenDaysAgo) {
        const title = item.title || 'Untitled';
        const artist = item.artist || 'Unknown Artist';
        const key = `${title.trim().toLowerCase()}:::${artist.trim().toLowerCase()}`;
        if (!countsMap.has(key)) {
          const artUri = item.localImageUri || libraryArtMap.get(key);
          countsMap.set(key, { song: { ...item, localImageUri: artUri }, count: 0 });
        }
        countsMap.get(key)!.count += 1;
      }
    }

    return Array.from(countsMap.values()).sort((a, b) => b.count - a.count);
  }, [playbackHistory, libraryArtMap]);

  const topPlayedSongsLast7Days = useMemo(() => allRankingSongsLast7Days.slice(0, 5), [allRankingSongsLast7Days]);

  const graphData = getLast7DaysData();
  const maxSec = Math.max(...graphData.map((d) => d.totalSec));
  const weekTotalSec = graphData.reduce((sum, d) => sum + d.totalSec, 0);
  const selectedDayData = selectedDayIndex !== null ? graphData[selectedDayIndex] : null;

  const getRankBadgeColor = (index: number) => {
    switch (index) {
      case 0: return '#f59e0b';
      case 1: return '#94a3b8';
      case 2: return '#b45309';
      default: return dynamicStyles.subText;
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: screenBg }}>
      <View style={{ position: 'absolute', top: -100, bottom: -100, left: -100, right: -100, backgroundColor: screenBg, zIndex: -1 }} />
      {renderHeader(t('stats_title', language))}

      <ScrollView contentContainerStyle={[safePadding, { paddingTop: 10 }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
          <View style={{ flex: 1, marginRight: 10 }}>
            <Text style={{ color: dynamicStyles.text, fontSize: 22, fontWeight: 'bold' }}>{t('activity_record', language)}</Text>
            <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 4 }}>
              {isSyncAccount ? t('stats_source_sync', language) : t('stats_source_local', language)}
            </Text>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: useLiquidGlass ? 'transparent' : (isSyncAccount ? 'rgba(79, 70, 229, 0.12)' : (isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)')), paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, borderWidth: 1, borderColor: isSyncAccount ? themeColor : dynamicStyles.border, overflow: 'hidden' }}>
            {useLiquidGlass && (
              <GlassView pointerEvents="none" glassEffectStyle="regular" colorScheme={isDark ? 'dark' : 'light'} tintColor={isSyncAccount ? themeColor : undefined} style={StyleSheet.absoluteFill} />
            )}
            <Ionicons name={isSyncAccount ? 'cloud-done' : 'phone-portrait-outline'} size={13} color={isSyncAccount ? (useLiquidGlass ? '#ffffff' : themeColor) : dynamicStyles.subText} />
            <Text style={{ color: isSyncAccount ? (useLiquidGlass ? '#ffffff' : themeColor) : dynamicStyles.subText, fontSize: 11, fontWeight: 'bold' }}>
              {isSyncAccount ? 'Sync' : 'Local'}
            </Text>
          </View>
        </View>

        <View style={{ backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: dynamicStyles.border, marginBottom: 25, overflow: 'hidden' }}>
          {useLiquidGlass && <GlassView pointerEvents="none" glassEffectStyle="regular" colorScheme={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <Text style={{ color: dynamicStyles.subText, fontSize: 14, fontWeight: 'bold' }}>{t('last_7_days_focus', language)}</Text>
            {selectedDayData && (
              <View style={{ backgroundColor: useLiquidGlass ? 'transparent' : (isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)'), paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, borderWidth: 1, borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)', overflow: 'hidden' }}>
                {useLiquidGlass && <GlassView pointerEvents="none" glassEffectStyle="regular" colorScheme={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />}
                <Text style={{ color: themeColor, fontSize: 12, fontWeight: 'bold' }}>{selectedDayData.fullDateLabel}: {formatSecToHMS(selectedDayData.totalSec)}</Text>
              </View>
            )}
          </View>

          <View style={{ flexDirection: 'row', height: GRAPH_HEIGHT }}>
            <View style={{ justifyContent: 'space-between', paddingRight: 15, alignItems: 'flex-end', width: 75 }}>
              <Text style={{ color: dynamicStyles.subText, fontSize: 10, fontWeight: '600' }}>{formatSecToHMS(maxSec)}</Text>
              <Text style={{ color: dynamicStyles.subText, fontSize: 10, fontWeight: '600' }}>{formatSecToHMS(Math.round(maxSec / 2))}</Text>
              <Text style={{ color: dynamicStyles.subText, fontSize: 10, fontWeight: '600' }}>0s</Text>
            </View>
            <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', borderBottomWidth: 1.5, borderBottomColor: dynamicStyles.border, paddingBottom: 5 }}>
              {graphData.map((d, i) => {
                const barHeight = maxSec > 0 ? (d.totalSec / maxSec) * (GRAPH_HEIGHT - 25) : 0;
                const isSelected = selectedDayIndex === i;
                return (
                  <TouchableOpacity key={i} style={{ alignItems: 'center', flex: 1, height: '100%', justifyContent: 'flex-end' }} onPress={() => setSelectedDayIndex(i)} activeOpacity={0.7}>
                    <View style={{ height: barHeight, width: isLandscape ? 32 : 18, backgroundColor: isSelected ? themeColor : (d.totalSec > 0 ? (isDark ? '#48484a' : '#c7c7cc') : (isDark ? '#2c2c2e' : '#e5e5ea')), borderTopLeftRadius: 6, borderTopRightRadius: 6, minHeight: d.totalSec > 0 ? 6 : 0, borderWidth: isSelected ? 1.5 : 0, borderColor: '#ffffff' }} />
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={{ flexDirection: 'row', marginLeft: 75, marginTop: 10 }}>
            {graphData.map((d, i) => {
              const isSelected = selectedDayIndex === i;
              return (
                <TouchableOpacity key={i} style={{ alignItems: 'center', flex: 1 }} onPress={() => setSelectedDayIndex(i)}>
                  <Text style={{ color: isSelected ? themeColor : dynamicStyles.subText, fontSize: 12, fontWeight: isSelected ? 'bold' : 'normal' }}>{d.dayName}</Text>
                  <Text style={{ color: isSelected ? themeColor : dynamicStyles.subText, fontSize: 10, marginTop: 2, fontWeight: isSelected ? '600' : 'normal' }}>{d.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <TouchableOpacity style={{ backgroundColor: useLiquidGlass ? 'transparent' : (isDark ? '#1c1c1e' : '#f2f2f7'), paddingVertical: 16, borderRadius: 16, alignItems: 'center', marginBottom: 25, borderWidth: 1, borderColor: dynamicStyles.border, flexDirection: 'row', justifyContent: 'center', gap: 8, overflow: 'hidden' }} onPress={() => pushView('STATS_ALL')} activeOpacity={0.7}>
          {useLiquidGlass && <GlassView pointerEvents="none" glassEffectStyle="regular" colorScheme={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />}
          <Ionicons name="time-outline" size={18} color={themeColor} />
          <Text style={{ color: themeColor, fontSize: 15, fontWeight: 'bold' }}>{t('view_all_focus_history', language)}</Text>
        </TouchableOpacity>

        <View style={{ backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: dynamicStyles.border, marginBottom: 25, overflow: 'hidden' }}>
          {useLiquidGlass && <GlassView pointerEvents="none" glassEffectStyle="regular" colorScheme={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="trophy-outline" size={20} color="#f59e0b" />
              <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: 'bold' }}>{t('ranking_last_7_days', language)}</Text>
            </View>
          </View>

          {isLoading ? (
            <ActivityIndicator color={themeColor} style={{ paddingVertical: 20 }} />
          ) : topPlayedSongsLast7Days.length > 0 ? (
            <View style={{ gap: 10 }}>
              {topPlayedSongsLast7Days.map((item, idx) => (
                <View key={idx} style={{ flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: 12, backgroundColor: useLiquidGlass ? 'transparent' : (dynamicStyles.bg === '#000000' ? '#2c2c2e' : '#f2f2f7'), borderWidth: 1, borderColor: dynamicStyles.border, overflow: 'hidden' }}>
                  {useLiquidGlass && <GlassView pointerEvents="none" glassEffectStyle="regular" colorScheme={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />}
                  <View style={{ width: 26, alignItems: 'center', justifyContent: 'center', marginRight: 6 }}>
                    <Text style={{ color: getRankBadgeColor(idx), fontSize: 15, fontWeight: '900' }}>{idx + 1}</Text>
                  </View>
                  <Image source={item.song.localImageUri ? { uri: item.song.localImageUri } : DEFAULT_ICON} style={{ width: 38, height: 38, borderRadius: 8, marginRight: 10 }} />
                  <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                    <MarqueeText text={item.song.title || 'Untitled'} style={{ color: dynamicStyles.text, fontSize: 14, fontWeight: 'bold' }} />
                    <Text style={{ color: dynamicStyles.subText, fontSize: 11, marginTop: 1 }} numberOfLines={1}>{item.song.artist || 'Unknown Artist'}</Text>
                  </View>
                  <View style={{ backgroundColor: useLiquidGlass ? 'transparent' : (isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)'), paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, overflow: 'hidden' }}>
                    {useLiquidGlass && <GlassView pointerEvents="none" glassEffectStyle="regular" colorScheme={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />}
                    <Text style={{ color: themeColor, fontSize: 12, fontWeight: 'bold' }}>{item.count} {t('times', language)}</Text>
                  </View>
                </View>
              ))}

              {allRankingSongsLast7Days.length > 5 && (
                <TouchableOpacity
                  style={{ marginTop: 8, paddingVertical: 12, borderRadius: 14, backgroundColor: useLiquidGlass ? 'transparent' : (isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)'), borderWidth: 1, borderColor: dynamicStyles.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, overflow: 'hidden' }}
                  onPress={() => pushView('RANKING_ALL')}
                  activeOpacity={0.7}
                >
                  {useLiquidGlass && <GlassView pointerEvents="none" glassEffectStyle="regular" colorScheme={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />}
                  <Text style={{ color: themeColor, fontSize: 13, fontWeight: 'bold' }}>
                    {t('view_more_ranking', language)} ({allRankingSongsLast7Days.length} {t('songs_count', language)})
                  </Text>
                  <Ionicons name="chevron-forward" size={14} color={themeColor} />
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <View style={{ alignItems: 'center', paddingVertical: 20 }}>
              <Ionicons name="musical-notes-outline" size={36} color={dynamicStyles.subText} style={{ marginBottom: 6 }} />
              <Text style={{ color: dynamicStyles.subText, fontSize: 13 }}>{t('no_ranking_data', language)}</Text>
            </View>
          )}
        </View>

        <TouchableOpacity style={{ backgroundColor: useLiquidGlass ? 'transparent' : (isDark ? '#1c1c1e' : '#f2f2f7'), paddingVertical: 16, borderRadius: 16, alignItems: 'center', marginBottom: 35, borderWidth: 1, borderColor: dynamicStyles.border, flexDirection: 'row', justifyContent: 'center', gap: 8, overflow: 'hidden' }} onPress={() => pushView('PLAY_HISTORY')} activeOpacity={0.7}>
          {useLiquidGlass && <GlassView pointerEvents="none" glassEffectStyle="regular" colorScheme={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />}
          <Ionicons name="list-outline" size={18} color={themeColor} />
          <Text style={{ color: themeColor, fontSize: 15, fontWeight: 'bold' }}>{t('view_all_playback_history', language)}</Text>
        </TouchableOpacity>

        <View style={{ alignItems: 'center', padding: 20, borderRadius: 20, backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card, borderWidth: 1, borderColor: dynamicStyles.border, overflow: 'hidden' }}>
          {useLiquidGlass && <GlassView pointerEvents="none" glassEffectStyle="regular" colorScheme={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />}
          <Text style={{ color: dynamicStyles.subText, fontSize: 14, fontWeight: 'bold', marginBottom: 8 }}>{t('total_focus_week', language)}</Text>
          <Text style={{ color: themeColor, fontSize: 40, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{formatSecToHMS(weekTotalSec)}</Text>
        </View>
      </ScrollView>
    </View>
  );
};
