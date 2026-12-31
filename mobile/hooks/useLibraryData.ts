import { useState, useEffect } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { LanguageCode } from '../utils/i18n';

export const useLibraryData = () => {
  const colorScheme = useColorScheme();
  const [appearanceMode, setAppearanceMode] = useState<'system' | 'light' | 'dark'>('system');
  const isDark = appearanceMode === 'system' ? colorScheme === 'dark' : appearanceMode === 'dark';
  const [themeR, setThemeR] = useState(79);
  const [themeG, setThemeG] = useState(70);
  const [themeB, setThemeB] = useState(229);
  const [bgMixRatio, setBgMixRatio] = useState<number>(12);
  const [isCustomTheme, setIsCustomTheme] = useState(false);
  const [showRGBModal, setShowRGBModal] = useState(false);
  const [recentColors, setRecentColors] = useState<any[]>([]);
  const [localLibrary, setLocalLibrary] = useState<any[]>([]);
  const [localPlaylists, setLocalPlaylists] = useState<any[]>([]);
  
  const [showFocusTab, setShowFocusTab] = useState(true);
  const [showSyncTab, setShowSyncTab] = useState(true);
  const [showPlaylistTypeIcon, setShowPlaylistTypeIcon] = useState(true);
  const [soundCheckEnabled, setSoundCheckEnabled] = useState(false);
  const [showResetMenu, setShowResetMenu] = useState(false);

  const [language, setLanguage] = useState<LanguageCode>('ja');
  const [isLanguageSelected, setIsLanguageSelected] = useState<boolean | null>(null);

  const themeColor = `rgb(${themeR}, ${themeG}, ${themeB})`;
  const themeTextColor = (themeR * 299 + themeG * 587 + themeB * 114) / 1000 >= 150 ? '#000000' : '#ffffff';

  const mixFactor = Math.max(0, Math.min(100, bgMixRatio)) / 100;
  const baseChannel = isDark ? 0 : 255;
  const screenBg = `rgb(${Math.round(baseChannel * (1 - mixFactor) + themeR * mixFactor)}, ${Math.round(baseChannel * (1 - mixFactor) + themeG * mixFactor)}, ${Math.round(baseChannel * (1 - mixFactor) + themeB * mixFactor)})`;

  const dynamicStyles = {
    bg: isDark ? '#000000' : '#f2f2f7',
    screenBg,
    card: isDark ? '#1c1c1e' : '#ffffff',
    text: isDark ? '#ffffff' : '#000000',
    subText: '#8e8e93',
    border: isDark ? '#38383a' : '#d1d1d6',
    blur: isDark ? 'dark' as const : 'light' as const,
  };

  useEffect(() => {
    (async () => {
      try {
        const lib = await AsyncStorage.getItem('local_library');
        const pls = await AsyncStorage.getItem('local_playlists');
        const r = await AsyncStorage.getItem('theme_r');
        const g = await AsyncStorage.getItem('theme_g');
        const b = await AsyncStorage.getItem('theme_b');
        const savedBgMix = await AsyncStorage.getItem('bg_mix_ratio');
        const custom = await AsyncStorage.getItem('is_custom_theme');
        const recent = await AsyncStorage.getItem('recent_colors');
        const focusState = await AsyncStorage.getItem('show_focus_tab');
        const syncState = await AsyncStorage.getItem('show_sync_tab');
        const iconState = await AsyncStorage.getItem('show_playlist_type_icon');
        const resetState = await AsyncStorage.getItem('show_reset_menu');
        const savedLang = await AsyncStorage.getItem('app_language');
        const savedAppearanceMode = await AsyncStorage.getItem('appearance_mode');
        const savedSoundCheck = await AsyncStorage.getItem('chordia_sound_check_enabled');
        
        const baseDir = (FileSystem.documentDirectory || '') + 'chordia/';
        const fixUri = (uri: string | null | undefined) => {
            if (!uri) return uri;
            const fname = uri.split(/[\\/]/).pop();
            return fname ? baseDir + fname : uri;
        };

        if (lib) {
            const parsedLib = JSON.parse(lib).map((song: any) => ({
                ...song,
                localMusicUri: fixUri(song.localMusicUri),
                localImageUri: fixUri(song.localImageUri),
            }));
            setLocalLibrary(parsedLib);
        }
        
        if (pls) {
            const parsedPls = JSON.parse(pls).map((pl: any) => ({
                ...pl,
                localCoverImageUri: fixUri(pl.localCoverImageUri),
            }));
            setLocalPlaylists(parsedPls);
        }
        
        if (r) setThemeR(parseInt(r, 10));
        if (g) setThemeG(parseInt(g, 10));
        if (b) setThemeB(parseInt(b, 10));
        if (savedBgMix !== null) {
          const parsedMix = parseInt(savedBgMix, 10);
          if (!isNaN(parsedMix)) setBgMixRatio(Math.max(0, Math.min(100, parsedMix)));
        }
        if (custom === 'true') setIsCustomTheme(true);
        if (recent) setRecentColors(JSON.parse(recent));
        
        if (focusState !== null) setShowFocusTab(focusState === 'true');
        if (syncState !== null) setShowSyncTab(syncState === 'true');
        if (iconState !== null) setShowPlaylistTypeIcon(iconState === 'true');
        if (resetState !== null) setShowResetMenu(resetState === 'true');
        if (savedAppearanceMode === 'system' || savedAppearanceMode === 'light' || savedAppearanceMode === 'dark') {
          setAppearanceMode(savedAppearanceMode);
        }
        if (savedSoundCheck !== null) setSoundCheckEnabled(savedSoundCheck === 'true');

        if (savedLang) {
          setLanguage(savedLang as LanguageCode);
          setIsLanguageSelected(true);
        } else {
          setIsLanguageSelected(false);
        }
      } catch (e) {
        console.error("Storage Load Error:", e);
        setIsLanguageSelected(false);
      }
    })();
  }, []);

  const saveColor = async (r: number, g: number, b: number, isCustom = false) => {
    setThemeR(r); setThemeG(g); setThemeB(b); setIsCustomTheme(isCustom);
    await AsyncStorage.setItem('theme_r', r.toString());
    await AsyncStorage.setItem('theme_g', g.toString());
    await AsyncStorage.setItem('theme_b', b.toString());
    await AsyncStorage.setItem('is_custom_theme', isCustom ? 'true' : 'false');
  };

  const changeBgMixRatio = async (ratio: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(ratio)));
    setBgMixRatio(clamped);
    await AsyncStorage.setItem('bg_mix_ratio', clamped.toString());
  };

  const applyCustomColor = async (customR?: number, customG?: number, customB?: number) => {
    const targetR = typeof customR === 'number' ? Math.max(0, Math.min(255, Math.round(customR))) : themeR;
    const targetG = typeof customG === 'number' ? Math.max(0, Math.min(255, Math.round(customG))) : themeG;
    const targetB = typeof customB === 'number' ? Math.max(0, Math.min(255, Math.round(customB))) : themeB;
    const newRecent = [
      { r: targetR, g: targetG, b: targetB },
      ...recentColors.filter(c => !(c.r === targetR && c.g === targetG && c.b === targetB)),
    ].slice(0, 5);
    setRecentColors(newRecent);
    await AsyncStorage.setItem('recent_colors', JSON.stringify(newRecent));
    await saveColor(targetR, targetG, targetB, true);
    setShowRGBModal(false);
  };

  const toggleFocusTab = async (newValue: boolean) => {
    setShowFocusTab(newValue);
    await AsyncStorage.setItem('show_focus_tab', newValue ? 'true' : 'false');
  };

  const toggleSyncTab = async (newValue: boolean) => {
    setShowSyncTab(newValue);
    await AsyncStorage.setItem('show_sync_tab', newValue ? 'true' : 'false');
  };

  const toggleShowPlaylistTypeIcon = async (newValue: boolean) => {
    setShowPlaylistTypeIcon(newValue);
    await AsyncStorage.setItem('show_playlist_type_icon', newValue ? 'true' : 'false');
  };

  const toggleShowResetMenu = async (newValue: boolean) => {
    setShowResetMenu(newValue);
    await AsyncStorage.setItem('show_reset_menu', newValue ? 'true' : 'false');
  };

  const changeLanguage = async (newLang: LanguageCode) => {
    setLanguage(newLang);
    setIsLanguageSelected(true);
    await AsyncStorage.setItem('app_language', newLang);
  };

  const changeAppearanceMode = async (mode: 'system' | 'light' | 'dark') => {
    setAppearanceMode(mode);
    await AsyncStorage.setItem('appearance_mode', mode);
  };

  const changeSoundCheckEnabled = async (enabled: boolean) => {
    setSoundCheckEnabled(enabled);
    await AsyncStorage.setItem('chordia_sound_check_enabled', enabled ? 'true' : 'false');
  };

  const resetAllSettingsToDefault = async () => {
    setThemeR(79);
    setThemeG(70);
    setThemeB(229);
    setIsCustomTheme(false);
    setBgMixRatio(12);
    setAppearanceMode('system');
    setSoundCheckEnabled(false);
    setShowFocusTab(true);
    setShowSyncTab(true);
    setShowPlaylistTypeIcon(true);
    setShowResetMenu(false);
    setRecentColors([]);
    setIsLanguageSelected(false);

    const keysToRemove = [
      'app_language',
      'theme_r',
      'theme_g',
      'theme_b',
      'is_custom_theme',
      'recent_colors',
      'bg_mix_ratio',
      'appearance_mode',
      'chordia_sound_check_enabled',
      'show_focus_tab',
      'show_sync_tab',
      'show_playlist_type_icon',
      'show_reset_menu',
      'audioEngine',
      'chordia_equalizer_settings',
    ];

    for (const key of keysToRemove) {
      try {
        await AsyncStorage.removeItem(key);
      } catch (e) {}
    }
  };

  return { 
    isDark, appearanceMode, changeAppearanceMode, soundCheckEnabled, changeSoundCheckEnabled, dynamicStyles, themeColor, themeTextColor, themeR, themeG, themeB, bgMixRatio, changeBgMixRatio, isCustomTheme,
    recentColors, showRGBModal, setShowRGBModal, setThemeR, setThemeG, setThemeB, 
    setIsCustomTheme, localLibrary, setLocalLibrary, localPlaylists, setLocalPlaylists, 
    saveColor, applyCustomColor, showFocusTab, toggleFocusTab, showSyncTab, toggleSyncTab,
    showPlaylistTypeIcon, toggleShowPlaylistTypeIcon,
    showResetMenu, setShowResetMenu, toggleShowResetMenu,
    language, isLanguageSelected, changeLanguage, resetAllSettingsToDefault,
  };
};