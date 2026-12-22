import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Platform, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { MarqueeText } from '../../MarqueeText';
import { t } from '../../../utils/i18n';
import { loadAllPlayHistoryApi, parseSyncDate } from '../../../utils/chordiaSync';
import { ACCOUNT_STORAGE_KEY, DEFAULT_ICON } from './statisticsShared';

export const InfoRanking7DaysView = ({
  dynamicStyles, themeColor, safePadding, renderHeader, language = 'ja', localLibrary = []
}: any) => {
  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const screenBg = dynamicStyles.screenBg || dynamicStyles.bg;
  const [playbackHistory, setPlaybackHistory] = useState<any[]>([]);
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
            const playRes = await loadAllPlayHistoryApi(account.sid);
            if (playRes.success && playRes.history) {
              setPlaybackHistory(playRes.history);
              setIsLoading(false);
              return;
            }
          }
        }
        const ph = await AsyncStorage.getItem('chordia_playback_history');
        if (ph) setPlaybackHistory(JSON.parse(ph));
      } catch (e) {
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  const rankingList = useMemo(() => {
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
      {renderHeader(t('ranking_last_7_days', language))}

      {isLoading ? (
        <ActivityIndicator color={themeColor} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={rankingList}
          keyExtractor={(item, index) => `${item.song.title}-${item.song.artist}-${index}`}
          contentContainerStyle={[safePadding, { paddingTop: 10 }]}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', marginTop: 80 }}>
              <Ionicons name="trophy-outline" size={70} color={dynamicStyles.border} />
              <Text style={{ color: dynamicStyles.subText, marginTop: 15, fontSize: 15, fontWeight: 'bold' }}>
                {t('no_ranking_data', language)}
              </Text>
            </View>
          }
          renderItem={({ item, index }) => (
            <View style={{ flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 16, backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card, marginBottom: 8, borderWidth: 1, borderColor: dynamicStyles.border, overflow: 'hidden' }}>
              {useLiquidGlass && (
                <GlassView pointerEvents="none" glassEffectStyle="regular" colorScheme={dynamicStyles.bg === '#000000' ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
              )}
              <View style={{ width: 30, alignItems: 'center', justifyContent: 'center', marginRight: 6 }}>
                <Text style={{ color: getRankBadgeColor(index), fontSize: 16, fontWeight: '900' }}>{index + 1}</Text>
              </View>
              <Image source={item.song.localImageUri ? { uri: item.song.localImageUri } : DEFAULT_ICON} style={{ width: 44, height: 44, borderRadius: 10, marginRight: 12 }} />
              <View style={{ flex: 1, minWidth: 0, marginRight: 10 }}>
                <MarqueeText text={item.song.title || 'Untitled'} style={{ color: dynamicStyles.text, fontSize: 15, fontWeight: 'bold' }} />
                <View style={{ height: 2 }} />
                <Text style={{ color: dynamicStyles.subText, fontSize: 12 }} numberOfLines={1}>
                  {item.song.artist || 'Unknown Artist'} • {item.song.album || 'Unknown Album'}
                </Text>
              </View>
              <View style={{ backgroundColor: useLiquidGlass ? 'transparent' : (dynamicStyles.bg === '#000000' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)'), paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14, overflow: 'hidden' }}>
                {useLiquidGlass && (
                  <GlassView pointerEvents="none" glassEffectStyle="regular" colorScheme={dynamicStyles.bg === '#000000' ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
                )}
                <Text style={{ color: themeColor, fontSize: 13, fontWeight: 'bold' }}>
                  {item.count} {t('times', language)}
                </Text>
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
};
