import { requireNativeView } from 'expo';
import type { NativeSyntheticEvent, ViewProps } from 'react-native';

export type NativeMenuItem = {
  key: string;
  title: string;
  icon?: string;
  destructive?: 'true' | 'false';
  dividerBefore?: 'true' | 'false';
  isSubmenu?: 'true' | 'false';
  parentKey?: string;
};

type NativeMenuItemSelectedEvent = NativeSyntheticEvent<{ key: string }>;

export type NativeMenuButtonProps = ViewProps & {
  items: NativeMenuItem[];
  iconName?: string;
  iconSize?: number;
  iconColor?: string;
  buttonBackgroundColor?: string;
  onMenuItemSelected?: (event: NativeMenuItemSelectedEvent) => void;
};

export default requireNativeView<NativeMenuButtonProps>('ChordiaNativeMenu', 'NativeMenuButton');