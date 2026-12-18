import { requireNativeView } from 'expo';
import type { ColorValue, NativeSyntheticEvent, ViewProps } from 'react-native';
import type { NativeMenuItem } from './NativeMenuButton.ios';

type NativeMenuItemSelectedEvent = NativeSyntheticEvent<{ key: string }>;
type NativePreviewPressEvent = NativeSyntheticEvent<Record<string, never>>;

export type NativeContextMenuProps = ViewProps & {
  items: NativeMenuItem[];
  previewBackgroundColor?: ColorValue;
  previewCornerRadius?: number;
  onMenuItemSelected?: (event: NativeMenuItemSelectedEvent) => void;
  onPreviewPress?: (event: NativePreviewPressEvent) => void;
};

export default requireNativeView<NativeContextMenuProps>('ChordiaNativeMenu', 'NativeContextMenu');