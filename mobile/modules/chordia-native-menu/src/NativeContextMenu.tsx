import React from 'react';
import { View } from 'react-native';
import type { NativeContextMenuProps } from './NativeContextMenu.ios';

export default function NativeContextMenu({ children, style }: NativeContextMenuProps) {
  return <View style={style}>{children}</View>;
}