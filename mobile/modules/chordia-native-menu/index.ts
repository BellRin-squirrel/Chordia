import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

export { default } from './src/NativeMenuButton';
export type { NativeMenuButtonProps, NativeMenuItem } from './src/NativeMenuButton.ios';
export { default as NativeContextMenu } from './src/NativeContextMenu';
export type { NativeContextMenuProps } from './src/NativeContextMenu.ios';

export type LocalNetworkPermissionStatus = 'granted' | 'denied' | 'inactive' | 'unknown';

type NativeTextPromptOptions = {
  title: string;
  message?: string;
  placeholder?: string;
  defaultValue?: string;
  confirmTitle: string;
  cancelTitle: string;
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

export const showNativeTextPrompt = async (
  options: NativeTextPromptOptions
): Promise<string | null> => {
  if (Platform.OS !== 'ios') return null;
  const mod = requireOptionalNativeModule<any>('ChordiaNativeMenu');
  if (!mod?.showTextPrompt) return null;
  try {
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
