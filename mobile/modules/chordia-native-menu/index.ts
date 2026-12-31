import { Alert, Platform, type AlertButton } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

export { default } from './src/NativeMenuButton';
export type { NativeMenuButtonProps, NativeMenuItem } from './src/NativeMenuButton.ios';
export { default as NativeContextMenu } from './src/NativeContextMenu';
export type { NativeContextMenuProps } from './src/NativeContextMenu.ios';

export type LocalNetworkPermissionStatus = 'granted' | 'denied' | 'inactive' | 'unknown';

const originalNativeAlert = Alert.alert;

type NativeTextPromptOptions = {
  title: string;
  message?: string;
  placeholder?: string;
  defaultValue?: string;
  confirmTitle: string;
  cancelTitle: string;
  allowEmpty?: boolean;
  keyboardType?: 'default' | 'number-pad' | 'decimal-pad';
};

export const showNativeAlert = (
  title: string,
  message?: string,
  buttons?: AlertButton[]
): void => {
  if (Platform.OS === 'ios') {
    const mod = requireOptionalNativeModule<any>('ChordiaNativeMenu');
    if (mod?.showAlert) {
      const targetButtons =
        buttons && buttons.length > 0 ? buttons : [{ text: 'OK', style: 'default' as const }];
      const payload = targetButtons.map((b) => ({
        text: b.text || 'OK',
        style: b.style || 'default',
      }));
      void mod
        .showAlert(title, message ?? null, payload)
        .then((pressedIndex: number) => {
          if (typeof pressedIndex === 'number' && pressedIndex >= 0) {
            targetButtons[pressedIndex]?.onPress?.();
          }
        })
        .catch(() => {
          originalNativeAlert(title, message, buttons);
        });
      return;
    }
  }
  originalNativeAlert(title, message, buttons);
};

export const requestLocalNetworkPermission = async (): Promise<LocalNetworkPermissionStatus> => {
  if (Platform.OS !== 'ios') return 'granted';
  const mod = requireOptionalNativeModule<any>('ChordiaNativeMenu');
  if (!mod?.requestLocalNetworkPermission) return 'unknown';
  try {
    const res = await mod.requestLocalNetworkPermission();
    if (res === 'granted' || res === 'denied' || res === 'inactive') {
      return res;
    }
    return 'unknown';
  } catch (e) {
    return 'unknown';
  }
};

export const triggerNativeAppRestart = async (): Promise<void> => {
  if (Platform.OS !== 'ios') return;
  const mod = requireOptionalNativeModule<any>('ChordiaNativeMenu');
  if (!mod?.restartApp) return;
  try {
    await mod.restartApp();
  } catch (e) {}
};

export const showNativeTextPrompt = async (
  options: NativeTextPromptOptions
): Promise<string | null> => {
  if (Platform.OS !== 'ios') return null;
  const mod = requireOptionalNativeModule<any>('ChordiaNativeMenu');
  if (!mod) return null;
  try {
    if (mod.showTextInputAlert) {
      const res = await mod.showTextInputAlert(
        options.title,
        options.message ?? null,
        options.placeholder ?? null,
        options.defaultValue ?? null,
        options.confirmTitle,
        options.cancelTitle,
        Boolean(options.allowEmpty),
        options.keyboardType ?? null
      );
      return typeof res === 'string' ? res : null;
    }
    if (!mod.showTextPrompt) return null;
    const res = await mod.showTextPrompt(
      options.title,
      options.message ?? null,
      options.placeholder ?? null,
      options.defaultValue ?? null,
      options.confirmTitle,
      options.cancelTitle
    );
    return typeof res === 'string' ? res : null;
  } catch (e) {
    return null;
  }
};