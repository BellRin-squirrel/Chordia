import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireNativeModule } from 'expo-modules-core';

let NativeModule: any = null;
let detectedModuleName: string | null = null;
let rawErrorDetails: any = {};

const candidateNames = ['ChordiaEqualizer', 'chordia-equalizer'];

for (const name of candidateNames) {
  try {
    const mod = requireNativeModule(name);
    if (mod) {
      NativeModule = mod;
      detectedModuleName = name;
      break;
    }
  } catch (e: any) {
    rawErrorDetails[name] = e?.message || String(e);
  }
}

export const getNativeModule = () => NativeModule;

export interface SongCustomEqualizer {
  name?: string;
  preamp: number;
  gains: number[];
}

export const normalizeISRC = (raw: any): string | undefined => {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return cleaned.length > 0 ? cleaned.slice(0, 12) : undefined;
};

export const normalizeCustomEqualizer = (raw: any): SongCustomEqualizer | undefined => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;

  let rawGains: any[] | null = null;
  if (Array.isArray(raw.gains)) {
    rawGains = raw.gains;
  } else if (Array.isArray(raw.bands)) {
    rawGains = raw.bands.map((b: any) => (typeof b === 'object' && b !== null ? b.gain : b));
  }

  if (!rawGains || rawGains.length === 0) return undefined;

  let hasValidNumber = false;
  const gains: number[] = [];
  for (let i = 0; i < 10; i++) {
    const num = Number(rawGains[i]);
    if (i < rawGains.length && Number.isFinite(num)) {
      hasValidNumber = true;
      gains.push(Math.max(-12, Math.min(12, Math.round(num * 2) / 2)));
    } else {
      gains.push(0);
    }
  }

  if (!hasValidNumber) return undefined;

  const rawPreamp = Number(raw.preamp);
  const preamp = Number.isFinite(rawPreamp)
    ? Math.max(-12, Math.min(12, Math.round(rawPreamp * 2) / 2))
    : 0;

  const name = typeof raw.name === 'string' && raw.name.trim().length > 0
    ? raw.name.trim()
    : undefined;

  return name ? { name, preamp, gains } : { preamp, gains };
};

export const areCustomEqualizersEqual = (a?: SongCustomEqualizer | null, b?: SongCustomEqualizer | null): boolean => {
  const normA = normalizeCustomEqualizer(a);
  const normB = normalizeCustomEqualizer(b);
  if (!normA && !normB) return true;
  if (!normA || !normB) return false;
  if ((normA.name || '') !== (normB.name || '')) return false;
  if (normA.preamp !== normB.preamp) return false;
  for (let i = 0; i < 10; i++) {
    if ((normA.gains[i] || 0) !== (normB.gains[i] || 0)) return false;
  }
  return true;
};

export const analyzeAudioLoudness = async (source: string): Promise<number> => {
  if (!NativeModule?.analyzeAudioLoudness) {
    throw new Error('Native audio analysis is unavailable. Rebuild the app with the current native module.');
  }
  const gainDb = await NativeModule.analyzeAudioLoudness(source);
  if (typeof gainDb !== 'number' || !Number.isFinite(gainDb)) {
    throw new Error('Native audio analysis returned an invalid gain value.');
  }
  return Math.max(-12, Math.min(12, gainDb));
};

export const setSoundCheckGain = (gainDb: number): void => {
  if (!NativeModule?.setSoundCheckGain) return;
  try {
    NativeModule.setSoundCheckGain(Math.max(-24, Math.min(24, gainDb)));
  } catch (error) {
    console.error('[SoundCheck] Failed to apply native gain:', error);
  }
};

export const setAppVolumeMultiplierNative = (multiplier: number): boolean => {
  if (!NativeModule?.setAppVolumeMultiplier) return false;
  try {
    NativeModule.setAppVolumeMultiplier(Math.max(0.01, Math.min(10.0, multiplier)));
    return true;
  } catch (error) {
    console.error('[AppVolume] Failed to apply native volume multiplier:', error);
    return false;
  }
};

export interface EqualizerApplyPayload {
  enabled: boolean;
  preamp: number;
  gains: number[];
}

type EqualizerChangeListener = (payload: EqualizerApplyPayload) => void;
const equalizerListeners: EqualizerChangeListener[] = [];

export const addEqualizerChangeListener = (fn: EqualizerChangeListener) => {
  equalizerListeners.push(fn);
  return () => {
    const idx = equalizerListeners.indexOf(fn);
    if (idx !== -1) equalizerListeners.splice(idx, 1);
  };
};

export const notifyEqualizerChange = (payload: EqualizerApplyPayload) => {
  equalizerListeners.forEach((fn) => {
    try { fn(payload); } catch (e) {}
  });
};

type SongLibraryUpdateListener = (updatedSongs: any[]) => void;
const songLibraryListeners: SongLibraryUpdateListener[] = [];

export const addSongLibraryUpdateListener = (fn: SongLibraryUpdateListener) => {
  songLibraryListeners.push(fn);
  return () => {
    const idx = songLibraryListeners.indexOf(fn);
    if (idx !== -1) songLibraryListeners.splice(idx, 1);
  };
};

export const notifySongLibraryUpdated = (updatedSongs: any[]) => {
  songLibraryListeners.forEach((fn) => {
    try { fn(updatedSongs); } catch (e) {}
  });
};

export const initEqualizer = async (audioSessionId: number = 0): Promise<boolean> => {
  if (!NativeModule?.initEqualizer) return false;
  try {
    const res = await NativeModule.initEqualizer(audioSessionId);
    return res !== false;
  } catch (e) {
    return false;
  }
};

export const setEqualizerEnabled = (enabled: boolean): void => {
  if (!NativeModule?.setEnabled) return;
  try {
    NativeModule.setEnabled(enabled);
  } catch (e) {}
};

export const setEqualizerBands = (gains: number[], preamp: number = 0): void => {
  if (!NativeModule?.setBands) return;
  try {
    NativeModule.setBands(gains, preamp);
  } catch (e) {}
};

export const applyEqualizerSettings = (payload: EqualizerApplyPayload, notify: boolean = true): void => {
  if (NativeModule) {
    try {
      if (NativeModule.applySettings) {
        NativeModule.applySettings(payload.enabled, payload.preamp, payload.gains);
      } else {
        NativeModule.setEnabled?.(payload.enabled);
        NativeModule.setBands?.(payload.gains, payload.preamp);
      }
    } catch (e) {}
  }
  if (notify) {
    notifyEqualizerChange(payload);
  }
};

export const getStoredEqualizerBaseSettings = async (): Promise<EqualizerApplyPayload> => {
  try {
    const eqRaw = await AsyncStorage.getItem('chordia_equalizer_settings');
    if (eqRaw) {
      const parsed = JSON.parse(eqRaw);
      const gains = Array.isArray(parsed.bands)
        ? parsed.bands.map((b: any) => Number(b?.gain) || 0)
        : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      return {
        enabled: !!parsed.isEnabled,
        preamp: Number(parsed.preamp) || 0,
        gains,
      };
    }
  } catch (e) {}
  return {
    enabled: false,
    preamp: 0,
    gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  };
};

export const resolveEffectiveEqualizer = (
  baseSettings: EqualizerApplyPayload,
  song?: any
): EqualizerApplyPayload => {
  if (!baseSettings.enabled) {
    return {
      enabled: false,
      preamp: 0,
      gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    };
  }

  const customEq = normalizeCustomEqualizer(song?.customEqualizer);
  if (customEq) {
    return {
      enabled: true,
      preamp: customEq.preamp,
      gains: customEq.gains,
    };
  }

  return {
    enabled: true,
    preamp: baseSettings.preamp,
    gains: baseSettings.gains,
  };
};

export const applyEffectiveEqualizerForSong = async (
  song?: any,
  baseOverride?: EqualizerApplyPayload
): Promise<EqualizerApplyPayload> => {
  const base = baseOverride || (await getStoredEqualizerBaseSettings());
  const effective = resolveEffectiveEqualizer(base, song);
  applyEqualizerSettings(effective, false);
  return effective;
};

export const setIosEqualizerEngineMode = (mode: 'rntp' | 'expo-av'): void => {
  if (Platform.OS !== 'ios' || !NativeModule?.setEngineMode) return;
  try {
    NativeModule.setEngineMode(mode);
  } catch (e) {}
};

export const updateIosNowPlaying = (
  title: string,
  artist: string,
  album: string,
  artworkUri: string | null,
  duration: number,
  position: number,
  isPlaying: boolean
): void => {
  if (Platform.OS !== 'ios' || !NativeModule?.updateNowPlaying) return;
  try {
    NativeModule.updateNowPlaying(title, artist, album, artworkUri, duration, position, isPlaying);
  } catch (e) {}
};

export const setIosTrackISRC = (isrc?: string | null): void => {
  if (Platform.OS !== 'ios' || !NativeModule?.setTrackISRC) return;
  try {
    NativeModule.setTrackISRC(isrc || null);
  } catch (e) {}
};

export const getEqualizerDebugInfo = (): any => {
  if (!NativeModule) {
    return {
      isNativeConnected: false,
      platform: Platform.OS,
      detectedModuleName: null,
      attemptedModuleNames: candidateNames,
      connectionErrors: rawErrorDetails,
      note: 'Waiting for ExpoModulesProvider registration',
    };
  }

  try {
    const info = NativeModule.getDebugInfo ? NativeModule.getDebugInfo() : {};
    return {
      isNativeConnected: true,
      platform: Platform.OS,
      detectedModuleName,
      ...info,
    };
  } catch (e: any) {
    return {
      isNativeConnected: true,
      platform: Platform.OS,
      detectedModuleName,
      errorCallingDebug: e?.message || String(e),
    };
  }
};

export const loadAndPlayIOS = (filePath: string, startSeconds: number, autoPlay: boolean = true): boolean => {
  if (Platform.OS !== 'ios' || !NativeModule?.loadAndPlay) return false;
  try {
    return NativeModule.loadAndPlay(filePath, startSeconds, autoPlay);
  } catch (e) {
    return false;
  }
};

export const startFocusQueueIOS = (
  filePaths: string[],
  initialGains: number[],
  startIndex: number,
  startSeconds: number,
  loopMode: 'OFF' | 'ALL' | 'ONE',
  shuffle: boolean
): boolean => {
  if (Platform.OS !== 'ios' || !NativeModule?.startFocusQueue) return false;
  try {
    return NativeModule.startFocusQueue(filePaths, initialGains, startIndex, startSeconds, loopMode, shuffle);
  } catch (e) {
    return false;
  }
};

export const getFocusStateIOS = (): { index: number; position: number; paths: string[] } | null => {
  if (Platform.OS !== 'ios' || !NativeModule?.getFocusState) return null;
  try {
    const state = NativeModule.getFocusState();
    if (!state) return null;
    return {
      index: typeof state.index === 'number' ? state.index : 0,
      position: typeof state.position === 'number' ? state.position : 0,
      paths: Array.isArray(state.paths) ? state.paths : [],
    };
  } catch (e) {
    return null;
  }
};

export const updateFocusTrackSoundCheckIOS = (filePath: string, gainDb: number): void => {
  if (Platform.OS !== 'ios' || !NativeModule?.updateFocusTrackSoundCheck) return;
  try {
    NativeModule.updateFocusTrackSoundCheck(filePath, Math.max(-24, Math.min(24, gainDb)));
  } catch (e) {}
};

export const setFocusFadeVolumeIOS = (volume: number): void => {
  if (Platform.OS !== 'ios' || !NativeModule?.setFocusFadeVolume) return;
  try {
    NativeModule.setFocusFadeVolume(Math.max(0, Math.min(1, volume)));
  } catch (e) {}
};

export const playAlarmBeepIOS = (dataUriOrBase64: string): boolean => {
  if (Platform.OS !== 'ios' || !NativeModule?.playAlarmBeep) return false;
  try {
    return NativeModule.playAlarmBeep(dataUriOrBase64);
  } catch (e) {
    return false;
  }
};

export const stopFocusModeIOS = (): boolean => {
  if (Platform.OS !== 'ios' || !NativeModule?.stopFocusMode) return false;
  try {
    return NativeModule.stopFocusMode();
  } catch (e) {
    return false;
  }
};

export const pauseIOS = (): boolean => {
  if (Platform.OS !== 'ios' || !NativeModule?.pause) return false;
  try {
    return NativeModule.pause();
  } catch (e) {
    return false;
  }
};

export const playIOS = (): boolean => {
  if (Platform.OS !== 'ios' || !NativeModule?.play) return false;
  try {
    return NativeModule.play();
  } catch (e) {
    return false;
  }
};

export const stopIOS = (): boolean => {
  if (Platform.OS !== 'ios' || !NativeModule?.stop) return false;
  try {
    return NativeModule.stop();
  } catch (e) {
    return false;
  }
};

export const seekToIOS = (seconds: number): boolean => {
  if (Platform.OS !== 'ios' || !NativeModule?.seekTo) return false;
  try {
    return NativeModule.seekTo(seconds);
  } catch (e) {
    return false;
  }
};

export const getPositionIOS = (): number => {
  if (Platform.OS !== 'ios' || !NativeModule?.getPosition) return 0;
  try {
    return NativeModule.getPosition();
  } catch (e) {
    return 0;
  }
};

export const getDurationIOS = (): number => {
  if (Platform.OS !== 'ios' || !NativeModule?.getDuration) return 0;
  try {
    return NativeModule.getDuration();
  } catch (e) {
    return 0;
  }
};

export const isPlayingIOS = (): boolean => {
  if (Platform.OS !== 'ios' || !NativeModule?.isPlaying) return false;
  try {
    return NativeModule.isPlaying();
  } catch (e) {
    return false;
  }
};

export default {
  initEqualizer,
  setEqualizerEnabled,
  setEqualizerBands,
  applyEqualizerSettings,
  getStoredEqualizerBaseSettings,
  resolveEffectiveEqualizer,
  applyEffectiveEqualizerForSong,
  normalizeCustomEqualizer,
  normalizeISRC,
  areCustomEqualizersEqual,
  setAppVolumeMultiplierNative,
  setIosEqualizerEngineMode,
  updateIosNowPlaying,
  getNativeModule,
  getEqualizerDebugInfo,
  loadAndPlayIOS,
  startFocusQueueIOS,
  getFocusStateIOS,
  updateFocusTrackSoundCheckIOS,
  setFocusFadeVolumeIOS,
  playAlarmBeepIOS,
  stopFocusModeIOS,
  pauseIOS,
  playIOS,
  stopIOS,
  seekToIOS,
  getPositionIOS,
  getDurationIOS,
  isPlayingIOS,
  addEqualizerChangeListener,
  addSongLibraryUpdateListener,
  notifySongLibraryUpdated,
};