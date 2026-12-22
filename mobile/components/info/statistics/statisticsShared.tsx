import React, { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GlassView } from 'expo-glass-effect';
import { LanguageCode, t } from '../../../utils/i18n';
import { DeletePeriod } from '../../../utils/chordiaSync';

export const DEFAULT_ICON = require('../../../assets/images/icon.png');
export const GRAPH_HEIGHT = 180;
export const ACCOUNT_STORAGE_KEY = 'chordia_sync_account';

export const toSwiftUIColor = (color: string) => {
  if (!color) return '#007AFF';
  const rgbMatch = color.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    const hex = [rgbMatch[1], rgbMatch[2], rgbMatch[3]]
      .map((n) => Math.max(0, Math.min(255, parseInt(n, 10))).toString(16).padStart(2, '0'))
      .join('');
    return `#${hex}`;
  }
  return color;
};

export const WEEKDAY_SHORT: Record<LanguageCode, string[]> = {
  ja: ['日', '月', '火', '水', '木', '金', '土'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  ko: ['일', '월', '화', '수', '목', '금', '토'],
  es: ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'],
  fr: ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'],
  de: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'],
};

export const formatSecToHMS = (sec: number) => {
  const total = Math.round(sec);
  if (total <= 0) return '0s';
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
};

export const AnimatedMenuButton = ({ onPress, isDark, textStyle, useLiquidGlass = false }: any) => {
  const scale = useRef(new Animated.Value(1)).current;
  const handlePressIn = () => Animated.spring(scale, { toValue: 0.82, useNativeDriver: true, speed: 30, bounciness: 4 }).start();
  const handlePressOut = () => Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 30, bounciness: 8 }).start();

  return (
    <TouchableWithoutFeedback onPressIn={handlePressIn} onPressOut={handlePressOut} onPress={onPress} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
      <Animated.View style={{ width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center', backgroundColor: useLiquidGlass ? 'transparent' : (isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)'), overflow: 'hidden', transform: [{ scale }] }}>
        {useLiquidGlass && (
          <GlassView
            pointerEvents="none"
            glassEffectStyle="regular"
            isInteractive
            colorScheme={isDark ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
        )}
        <Ionicons name="ellipsis-horizontal" size={18} color={textStyle} />
      </Animated.View>
    </TouchableWithoutFeedback>
  );
};

export const AnimatedCancelButton = ({ onPress, dynamicStyles, label }: any) => {
  const scale = useRef(new Animated.Value(1)).current;
  const handlePressIn = () => Animated.spring(scale, { toValue: 0.94, useNativeDriver: true, speed: 30, bounciness: 4 }).start();
  const handlePressOut = () => Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 30, bounciness: 8 }).start();

  return (
    <TouchableWithoutFeedback onPressIn={handlePressIn} onPressOut={handlePressOut} onPress={onPress}>
      <Animated.View style={{ backgroundColor: dynamicStyles.card, borderRadius: 16, height: 52, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: dynamicStyles.border, transform: [{ scale }] }}>
        <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: 'bold' }}>{label || 'キャンセル'}</Text>
      </Animated.View>
    </TouchableWithoutFeedback>
  );
};

export const HistoryDeleteMenuModal = ({ visible, onClose, onSelectPeriod, dynamicStyles, language }: any) => {
  const sheetAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      sheetAnim.setValue(0);
      Animated.spring(sheetAnim, { toValue: 1, useNativeDriver: true, damping: 24, mass: 0.8, stiffness: 300 }).start();
    }
  }, [visible]);

  const closeWithAnim = (cb?: () => void) => {
    Animated.timing(sheetAnim, { toValue: 0, duration: 180, easing: Easing.in(Easing.ease), useNativeDriver: true }).start(() => {
      onClose();
      if (cb) cb();
    });
  };

  const options: { period: DeletePeriod; labelKey: string }[] = [
    { period: '1day', labelKey: 'delete_keep_1day' },
    { period: '1week', labelKey: 'delete_keep_1week' },
    { period: '1month', labelKey: 'delete_keep_1month' },
    { period: '1year', labelKey: 'delete_keep_1year' },
    { period: 'all', labelKey: 'delete_all_history' },
  ];

  return (
    <Modal visible={visible} transparent animationType="none">
      <TouchableWithoutFeedback onPress={() => closeWithAnim()}>
        <Animated.View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', opacity: sheetAnim, justifyContent: 'flex-end', paddingHorizontal: 15, paddingBottom: 25 }}>
          <TouchableWithoutFeedback>
            <Animated.View style={{ gap: 10, transform: [{ translateY: sheetAnim.interpolate({ inputRange: [0, 1], outputRange: [300, 0] }) }] }}>
              <View style={{ backgroundColor: dynamicStyles.card, borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: dynamicStyles.border }}>
                <View style={{ padding: 16, borderBottomWidth: 1, borderBottomColor: dynamicStyles.border, alignItems: 'center' }}>
                  <Text style={{ color: dynamicStyles.text, fontSize: 15, fontWeight: 'bold' }}>{t('delete_history_menu_title', language)}</Text>
                  <Text style={{ color: dynamicStyles.subText, fontSize: 12, marginTop: 4 }}>{t('delete_history_menu_subtitle', language)}</Text>
                </View>

                {options.map((opt, i) => (
                  <TouchableOpacity
                    key={opt.period}
                    style={{ flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12, borderBottomWidth: i !== options.length - 1 ? 1 : 0, borderBottomColor: dynamicStyles.border }}
                    onPress={() => closeWithAnim(() => onSelectPeriod(opt.period))}
                    activeOpacity={0.6}
                  >
                    <Ionicons name="trash-outline" size={20} color="#ef4444" />
                    <Text style={{ color: '#ef4444', fontSize: 15, fontWeight: '600' }}>{t(opt.labelKey, language)}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <AnimatedCancelButton onPress={() => closeWithAnim()} dynamicStyles={dynamicStyles} label={t('cancel', language)} />
            </Animated.View>
          </TouchableWithoutFeedback>
        </Animated.View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

export const DeletingBlockOverlay = ({ visible, dynamicStyles, themeColor, language }: any) => {
  if (!visible) return null;
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', alignItems: 'center', zIndex: 9999, elevation: 20 },
      ]}
      pointerEvents="auto"
    >
      <View
        style={{
          backgroundColor: dynamicStyles.card,
          paddingVertical: 24,
          paddingHorizontal: 28,
          borderRadius: 22,
          alignItems: 'center',
          gap: 14,
          borderWidth: 1.5,
          borderColor: dynamicStyles.border,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.25,
          shadowRadius: 16,
          elevation: 10,
        }}
      >
        <ActivityIndicator size="large" color={themeColor} />
        <Text style={{ color: dynamicStyles.text, fontSize: 15, fontWeight: 'bold' }}>
          {t('deleting_history_progress', language)}
        </Text>
      </View>
    </View>
  );
};
