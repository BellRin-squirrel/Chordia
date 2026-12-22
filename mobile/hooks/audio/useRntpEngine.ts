import { useEffect, useRef } from 'react';
import { Platform, NativeModules } from 'react-native';
import TrackPlayer, { 
  usePlaybackState, 
  useProgress, 
  Capability, 
  AppKilledPlaybackBehavior,
  Event 
} from 'react-native-track-player';
import {
  initEqualizer,
  applyEffectiveEqualizerForSong,
  setAppVolumeMultiplierNative,
} from '../../utils/equalizer';
import { getAppVolumeSetting } from '../../utils/appVolume';
import { isStatePlaying } from './types';

let rntpSetupPromise: Promise<void> | null = null;

const ensureRNTPInitialized = () => {
  if (!rntpSetupPromise) {
    rntpSetupPromise = TrackPlayer.setupPlayer({ autoHandleInterruptions: true }).catch((error) => {
      rntpSetupPromise = null;
      throw error;
    });
  }
  return rntpSetupPromise;
};

interface UseRntpEngineHandlers {
  onPlay?: () => void;
  onPause?: () => void;
  onTogglePlayPause?: () => void;
  onNext?: (fromRemote: boolean) => void;
  onPrev?: (fromRemote: boolean) => void;
  onSeek?: (seconds: number) => void;
}

export const useRntpEngine = (handlers?: UseRntpEngineHandlers) => {
  const rntpState = usePlaybackState();
  const rntpProgress = useProgress(250);
  const isRNTPPlaying = isStatePlaying(rntpState);
  const lastAndroidEqSongRef = useRef<any>(null);

  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  }, [handlers]);

  const syncAndroidEqualizerSession = async (targetSong?: any) => {
    if (targetSong !== undefined) {
      lastAndroidEqSongRef.current = targetSong;
    }
    const songForEq = targetSong !== undefined ? targetSong : lastAndroidEqSongRef.current;

    if (Platform.OS === 'android') {
      try {
        const TrackPlayerModule = NativeModules.TrackPlayerModule || NativeModules.TrackPlayer;
        if (TrackPlayerModule?.getAudioSessionId) {
          const sid = await TrackPlayerModule.getAudioSessionId();
          if (sid && sid > 0) {
            await initEqualizer(sid);
            await applyEffectiveEqualizerForSong(songForEq);

            const volSetting = await getAppVolumeSetting();
            setAppVolumeMultiplierNative(volSetting.multiplier);
          }
        }
      } catch (e) {}
    }
  };

  const clearRNTPNotification = async () => {
    try {
      await ensureRNTPInitialized();
      await TrackPlayer.stop();
      await TrackPlayer.reset();
      await TrackPlayer.updateOptions({
        capabilities: [],
        compactCapabilities: [],
        notificationCapabilities: [],
      });
    } catch (error) {
      console.error('[RNTP] Failed to clear playback controls:', error);
    }
  };

  const restoreRNTPNotification = async () => {
    try {
      await TrackPlayer.updateOptions({
        android: { appKilledBehavior: AppKilledPlaybackBehavior.ContinuePlayback, alwaysPauseOnInterruption: false },
        capabilities: [
          Capability.Play, 
          Capability.Pause, 
          Capability.SkipToNext, 
          Capability.SkipToPrevious, 
          Capability.SeekTo, 
          Capability.Stop
        ],
        compactCapabilities: [Capability.Play, Capability.Pause, Capability.SkipToNext],
        notificationCapabilities: [
          Capability.Play, 
          Capability.Pause, 
          Capability.SkipToNext, 
          Capability.SkipToPrevious, 
          Capability.SeekTo
        ],
      });
    } catch (error) {
      console.error('[RNTP] Failed to restore playback controls:', error);
    }
  };

  useEffect(() => {
    const initRNTP = async () => {
      try {
        await ensureRNTPInitialized();
        const activeTrack = await TrackPlayer.getActiveTrack();
        if (activeTrack) {
          await restoreRNTPNotification();
        } else {
          await clearRNTPNotification();
        }
      } catch (error) {
        console.error('[RNTP] Failed to initialize playback:', error);
      }
    };
    initRNTP();
  }, []);

  useEffect(() => {
    const subscriptions: any[] = [];

    const safeAddListener = (eventName: any, callback: (event: any) => void) => {
      if (!eventName || typeof eventName !== 'string') return;
      try {
        const sub = TrackPlayer.addEventListener(eventName, callback);
        if (sub) subscriptions.push(sub);
      } catch (e) {}
    };

    safeAddListener(Event.RemotePlay, () => {
      handlersRef.current?.onPlay?.();
    });
    safeAddListener(Event.RemotePause, () => {
      handlersRef.current?.onPause?.();
    });
    safeAddListener(Event.RemoteTogglePlayPause, () => {
      handlersRef.current?.onTogglePlayPause?.();
    });
    safeAddListener(Event.RemoteNext, () => {
      handlersRef.current?.onNext?.(true);
    });
    safeAddListener(Event.RemotePrevious, () => {
      handlersRef.current?.onPrev?.(true);
    });
    safeAddListener(Event.RemoteSeek, (event) => {
      handlersRef.current?.onSeek?.(event.position);
    });

    return () => {
      subscriptions.forEach((sub) => {
        try {
          if (sub && typeof sub.remove === 'function') sub.remove();
        } catch (e) {}
      });
    };
  }, []);

  return {
    rntpState,
    rntpProgress,
    isRNTPPlaying,
    ensureRNTPInitialized,
    syncAndroidEqualizerSession,
    clearRNTPNotification,
    restoreRNTPNotification,
  };
};