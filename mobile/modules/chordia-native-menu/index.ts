import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

export { default } from './src/NativeMenuButton';
export type { NativeMenuButtonProps, NativeMenuItem } from './src/NativeMenuButton.ios';
export { default as NativeContextMenu } from './src/NativeContextMenu';
export type { NativeContextMenuProps } from './src/NativeContextMenu.ios';

type NativeTextPromptOptions = {
  title: string;
  message?: string;
  placeholder?: string;
  defaultValue?: string;
  confirmTitle: string;
  cancelTitle: string;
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
