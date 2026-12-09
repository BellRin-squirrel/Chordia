import React from 'react';
import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

interface ThemeGradientBackgroundProps {
  dynamicStyles?: any;
  themeR?: number;
  themeG?: number;
  themeB?: number;
  isDark?: boolean;
  expandBeyondBounds?: boolean;
}

const blendWithBase = (r: number, g: number, b: number, base: number, ratio: number): string => {
  const nr = Math.round(base * (1 - ratio) + r * ratio);
  const ng = Math.round(base * (1 - ratio) + g * ratio);
  const nb = Math.round(base * (1 - ratio) + b * ratio);
  return `rgb(${nr}, ${ng}, ${nb})`;
};

export const ThemeGradientBackground: React.FC<ThemeGradientBackgroundProps> = ({
  dynamicStyles,
  themeR,
  themeG,
  themeB,
  isDark,
  expandBeyondBounds = false,
}) => {
  const r = themeR ?? dynamicStyles?.themeR ?? 79;
  const g = themeG ?? dynamicStyles?.themeG ?? 70;
  const b = themeB ?? dynamicStyles?.themeB ?? 229;
  const dark =
    isDark !== undefined
      ? isDark
      : dynamicStyles?.isDark !== undefined
      ? !!dynamicStyles.isDark
      : dynamicStyles?.bg === '#000000';

  const base = dark ? 0 : 255;
  const baseHex = dark ? '#000000' : '#ffffff';

  // 下層レイヤーが透けない完全不透明のグラデーション（テーマカラー → 黒 / 白）
  const colors: [string, string, string, string] = dark
    ? [
        blendWithBase(r, g, b, base, 0.36),
        blendWithBase(r, g, b, base, 0.15),
        blendWithBase(r, g, b, base, 0.04),
        baseHex,
      ]
    : [
        blendWithBase(r, g, b, base, 0.24),
        blendWithBase(r, g, b, base, 0.10),
        blendWithBase(r, g, b, base, 0.03),
        baseHex,
      ];

  return (
    <LinearGradient
      pointerEvents="none"
      colors={colors}
      locations={[0, 0.28, 0.62, 1]}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={
        expandBeyondBounds
          ? { position: 'absolute', top: -100, bottom: -100, left: -100, right: -100, zIndex: -1 }
          : [StyleSheet.absoluteFill, { zIndex: -1 }]
      }
    />
  );
};
