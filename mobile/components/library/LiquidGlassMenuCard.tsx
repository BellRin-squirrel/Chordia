import React from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import {
  Button as SwiftUIButton,
  Divider as SwiftUIDivider,
  GlassEffectContainer,
  Host as SwiftUIHost,
  HStack,
  Image as SwiftUIImage,
  Spacer,
  Text as SwiftUIText,
  VStack,
} from '@expo/ui/swift-ui';
import {
  background,
  buttonStyle,
  font,
  foregroundStyle,
  frame,
  glassEffect,
  lineLimit,
  padding,
} from '@expo/ui/swift-ui/modifiers';

export type LiquidGlassMenuItem = {
  key: string;
  label: string;
  sfSymbol: string;
  ionicon: string;
  role?: 'default' | 'destructive';
  onPress: () => void;
  rightChevron?: boolean;
  isSubItem?: boolean;
  fullWidth?: boolean;
};

interface LiquidGlassMenuCardProps {
  items: LiquidGlassMenuItem[];
  cardWidth: number;
  maxHeight: number;
  isDark: boolean;
  isLandscape: boolean;
  columns: number;
  themeColor: string;
  dynamicStyles: any;
}

export const LiquidGlassMenuCard: React.FC<LiquidGlassMenuCardProps> = ({
  items,
  cardWidth,
  maxHeight,
  isDark,
  dynamicStyles,
}) => {
  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const menuWidth = Math.min(256, cardWidth);
  const primaryColor = isDark ? '#FFFFFF' : '#000000';
  const subTextColor = isDark ? '#EBEBF5' : '#1C1C1E';
  const destructiveColor = '#EF4444';

  if (Platform.OS === 'ios' && useLiquidGlass) {
    const firstDestructiveIndex = items.findIndex((it) => it.role === 'destructive');

    return (
      <ScrollView
        bounces={false}
        showsVerticalScrollIndicator={false}
        style={{
          flexGrow: 0,
          maxHeight: maxHeight + 12,
          width: menuWidth + 12,
          alignSelf: 'flex-start',
          marginLeft: -6,
        }}
        contentContainerStyle={{
          paddingVertical: 6,
          paddingHorizontal: 6,
          alignItems: 'flex-start',
        }}
      >
        <SwiftUIHost matchContents colorScheme={isDark ? 'dark' : 'light'}>
          <GlassEffectContainer spacing={0}>
            <VStack
              alignment="leading"
              spacing={0}
              modifiers={[
                frame({ width: menuWidth }),
                glassEffect({
                  shape: 'roundedRectangle',
                  cornerRadius: 22,
                  glass: { variant: 'regular', interactive: true },
                }),
              ]}
            >
              {items.map((item, index) => {
                const isDestructive = item.role === 'destructive';
                const isLast = index === items.length - 1;
                const isStartOfDestructiveGroup =
                  firstDestructiveIndex > 0 && index === firstDestructiveIndex;

                const itemColor = isDestructive
                  ? destructiveColor
                  : item.isSubItem
                    ? subTextColor
                    : primaryColor;

                return (
                  <React.Fragment key={item.key}>
                    {isStartOfDestructiveGroup && (
                      <VStack
                        modifiers={[
                          frame({ width: menuWidth, height: 7 }),
                          background(isDark ? '#FFFFFF14' : '#0000000C'),
                        ]}
                      />
                    )}
                    <SwiftUIButton
                      onPress={item.onPress}
                      modifiers={[
                        buttonStyle('borderless'),
                        frame({ width: menuWidth, alignment: 'leading' }),
                      ]}
                    >
                      <HStack
                        alignment="center"
                        spacing={8}
                        modifiers={[
                          frame({ width: menuWidth, alignment: 'leading' }),
                          padding({
                            leading: item.isSubItem ? 24 : 16,
                            trailing: 16,
                            top: item.isSubItem ? 10 : 11,
                            bottom: item.isSubItem ? 10 : 11,
                          }),
                          background('#00000001'),
                        ]}
                      >
                        <SwiftUIText
                          modifiers={[
                            font({
                              size: item.isSubItem ? 15 : 16,
                              weight: 'regular',
                            }),
                            foregroundStyle(itemColor),
                            lineLimit(1),
                          ]}
                        >
                          {item.label}
                        </SwiftUIText>
                        <Spacer />
                        <SwiftUIImage
                          systemName={item.sfSymbol}
                          size={item.isSubItem ? 14 : 16}
                          color={itemColor}
                        />
                      </HStack>
                    </SwiftUIButton>
                    {!isLast && index + 1 !== firstDestructiveIndex && <SwiftUIDivider />}
                  </React.Fragment>
                );
              })}
            </VStack>
          </GlassEffectContainer>
        </SwiftUIHost>
      </ScrollView>
    );
  }

  // Android / iOS 26未満のフォールバック
  const borderColor = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)';
  const firstDestructiveIndex = items.findIndex((it) => it.role === 'destructive');

  return (
    <View
      style={{
        width: menuWidth,
        alignSelf: 'flex-start',
        borderRadius: 20,
        overflow: 'hidden',
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: isDark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.08)',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: isDark ? 0.45 : 0.18,
        shadowRadius: 20,
        elevation: 12,
      }}
    >
      <BlurView
        intensity={isDark ? 80 : 95}
        tint={isDark ? 'dark' : 'light'}
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: isDark ? 'rgba(28,28,32,0.82)' : 'rgba(255,255,255,0.88)' },
        ]}
      />
      <ScrollView
        bounces={false}
        showsVerticalScrollIndicator={false}
        style={{ flexGrow: 0, maxHeight }}
      >
        {items.map((item, idx) => {
          const isDestructive = item.role === 'destructive';
          const isLast = idx === items.length - 1;
          const isStartOfDestructiveGroup =
            firstDestructiveIndex > 0 && idx === firstDestructiveIndex;
          const itemColor = isDestructive ? destructiveColor : dynamicStyles.text;

          return (
            <React.Fragment key={item.key}>
              {isStartOfDestructiveGroup && (
                <View
                  style={{
                    height: 6,
                    backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)',
                  }}
                />
              )}
              <TouchableOpacity
                activeOpacity={0.6}
                onPress={item.onPress}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingVertical: item.isSubItem ? 10 : 12,
                  paddingHorizontal: 16,
                  paddingLeft: item.isSubItem ? 24 : 16,
                  borderBottomWidth:
                    !isLast && idx + 1 !== firstDestructiveIndex ? StyleSheet.hairlineWidth : 0,
                  borderBottomColor: borderColor,
                }}
              >
                <Text
                  style={{
                    color: itemColor,
                    fontSize: item.isSubItem ? 15 : 16,
                    fontWeight: '400',
                    flex: 1,
                    marginRight: 10,
                  }}
                  numberOfLines={1}
                >
                  {item.label}
                </Text>
                <Ionicons
                  name={item.ionicon as any}
                  size={item.isSubItem ? 16 : 18}
                  color={itemColor}
                />
              </TouchableOpacity>
            </React.Fragment>
          );
        })}
      </ScrollView>
    </View>
  );
};