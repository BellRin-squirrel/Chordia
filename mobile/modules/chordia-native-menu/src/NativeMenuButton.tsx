import { requireNativeView } from 'expo';
import type { ColorValue, NativeSyntheticEvent, ViewProps } from 'react-native';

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
  tintColor?: ColorValue;
  buttonBackgroundColor?: ColorValue;
  onMenuItemSelected?: (event: NativeMenuItemSelectedEvent) => void;
};

export default requireNativeView<NativeMenuButtonProps>('ChordiaNativeMenu', 'NativeMenuButton');