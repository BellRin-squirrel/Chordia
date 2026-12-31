import React, { useState, useEffect, useRef } from 'react';
import { 
  View, Text, ScrollView, TouchableOpacity,
  ActivityIndicator, StyleSheet, Keyboard, Platform, Linking
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { t } from '../../utils/i18n';
import { GlassActionButton } from '../ui/GlassActionButton';
import { GlassTextInput } from '../ui/GlassTextInput';
import { showNativeAlert } from '../../modules/chordia-native-menu';
import { 
  generateAuthCode, 
  registerAuthCodeApi, 
  checkAuthStatusApi, 
  logoutApi,
  syncInitialLocalHistory,
  getDeviceModelName,
  OFFLINE_API_QUEUE_KEY
} from '../../utils/chordiaSync';

const ACCOUNT_STORAGE_KEY = 'chordia_sync_account';

type AuthStage = 'IDLE' | 'INPUT' | 'WAITING_CODE' | 'AUTHENTICATED' | 'EXPIRED';

const SyncProgressBlockingOverlay = ({ visible, progressText, dynamicStyles, themeColor, language }: any) => {
  if (!visible) return null;
  return (
    <View 
      style={[
        StyleSheet.absoluteFill, 
        { 
          backgroundColor: 'rgba(0,0,0,0.72)', 
          justifyContent: 'center', 
          alignItems: 'center', 
          zIndex: 99999,
          elevation: 25,
          paddingHorizontal: 25
        }
      ]}
      pointerEvents="auto"
    >
      <View style={{ 
        backgroundColor: dynamicStyles.card, 
        paddingVertical: 28, 
        paddingHorizontal: 24, 
        borderRadius: 24, 
        alignItems: 'center', 
        gap: 14, 
        borderWidth: 1.5, 
        borderColor: dynamicStyles.border,
        width: '100%',
        maxWidth: 380,
        shadowColor: '#000', 
        shadowOffset: { width: 0, height: 12 }, 
        shadowOpacity: 0.35, 
        shadowRadius: 20, 
        elevation: 12 
      }}>
        <ActivityIndicator size="large" color={themeColor} />
        
        <Text style={{ color: dynamicStyles.text, fontSize: 17, fontWeight: 'bold', textAlign: 'center' }}>
          {t('account_syncing_title', language)}
        </Text>
        
        <Text style={{ color: '#ef4444', fontSize: 12, fontWeight: 'bold', textAlign: 'center', lineHeight: 18 }}>
          {t('account_syncing_warning', language)}
        </Text>

        <View style={{ width: '100%', height: 1, backgroundColor: dynamicStyles.border, marginVertical: 4 }} />

        <Text style={{ color: themeColor, fontSize: 13, fontWeight: '700', textAlign: 'center', lineHeight: 19 }}>
          {progressText || t('getting_info', language)}
        </Text>
      </View>
    </View>
  );
};

export const InfoAccountView = ({
  dynamicStyles, themeColor, textColor, isDark, safePadding, renderHeader, language = 'ja'
}: any) => {
  const useLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const screenBg = dynamicStyles.screenBg || dynamicStyles.bg;
  const [authStage, setAuthStage] = useState<AuthStage>('IDLE');
  const [username, setUsername] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [sid, setSid] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState(false);

  const [isSyncingData, setIsSyncingData] = useState(false);
  const [syncProgressText, setSyncProgressText] = useState('');

  const pollingTimerRef = useRef<NodeJS.Timeout | null>(null);
  const consecutiveNetworkErrorCountRef = useRef(0);
  const isResyncingRef = useRef(false);
  const isMountedRef = useRef(true);

  const stopPolling = () => {
    if (pollingTimerRef.current) {
      clearInterval(pollingTimerRef.current);
      pollingTimerRef.current = null;
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(ACCOUNT_STORAGE_KEY);
        if (saved && isMountedRef.current) {
          const parsed = JSON.parse(saved);
          if (parsed.username && parsed.sid) {
            setUsername(parsed.username);
            setDeviceName(parsed.deviceName || '');
            setSid(parsed.sid);
            setAuthStage('AUTHENTICATED');
          }
        }
      } catch (e) {}
    })();

    return () => {
      isMountedRef.current = false;
      stopPolling();
    };
  }, []);

  useEffect(() => {
    if (authStage === 'WAITING_CODE' && sid && username && deviceName) {
      stopPolling();
      consecutiveNetworkErrorCountRef.current = 0;

      pollingTimerRef.current = setInterval(async () => {
        const res = await checkAuthStatusApi(sid, username, deviceName);

        if (res.success) {
          consecutiveNetworkErrorCountRef.current = 0;

          if (res.status === 'authenticated') {
            stopPolling();
            if (!isMountedRef.current) return;
            setAuthStage('AUTHENTICATED');
            await AsyncStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify({
              username,
              deviceName,
              sid,
              authenticatedAt: new Date().toISOString(),
            }));

            if (isResyncingRef.current) return;
            isResyncingRef.current = true;
            if (isMountedRef.current) setIsSyncingData(true);
            try {
              await syncInitialLocalHistory(
                sid,
                (msg) => {
                  if (isMountedRef.current) setSyncProgressText(msg);
                },
                language
              );
            } catch (err) {
              console.warn('[InitialSync Error]', err);
            } finally {
              isResyncingRef.current = false;
              if (isMountedRef.current) {
                setIsSyncingData(false);
                setSyncProgressText('');
              }
            }

          } else if (res.status === 'expired') {
            stopPolling();
            if (isMountedRef.current) setAuthStage('EXPIRED');
          }
        } else {
          consecutiveNetworkErrorCountRef.current += 1;
          if (consecutiveNetworkErrorCountRef.current >= 3) {
            stopPolling();
            showNativeAlert(t('sync_connect_error_title', language), res.error || t('account_auth_failed', language));
          }
        }
      }, 2500);
    } else {
      stopPolling();
    }

    return () => stopPolling();
  }, [authStage, sid, username, deviceName, language]);

  const handleStartAuth = () => {
    const defaultDevName = getDeviceModelName();
    if (!deviceName) setDeviceName(defaultDevName);
    setAuthStage('INPUT');
    setGeneratedCode(null);
    setSid(null);
    setIsCopied(false);
  };

  const isFormValid = username.trim().length > 0 && deviceName.trim().length > 0;
  const renderGlassBackground = () => useLiquidGlass ? (
    <GlassView
      pointerEvents="none"
      glassEffectStyle="regular"
      colorScheme={isDark ? 'dark' : 'light'}
      style={StyleSheet.absoluteFill}
    />
  ) : null;

  const handleRegisterCode = async () => {
    if (!username.trim()) {
      showNativeAlert(t('alert_timer_error_title', language), t('account_enter_username_alert', language));
      return;
    }
    if (!deviceName.trim()) {
      showNativeAlert(t('alert_timer_error_title', language), t('account_enter_device_alert', language));
      return;
    }

    Keyboard.dismiss();
    setIsLoading(true);

    const code = generateAuthCode(8);
    const modelName = getDeviceModelName();
    const result = await registerAuthCodeApi(username, deviceName, code, modelName);

    if (!isMountedRef.current) return;
    setIsLoading(false);

    if (result.success && result.sid) {
      setSid(result.sid);
      setGeneratedCode(code);
      setAuthStage('WAITING_CODE');
      setIsCopied(false);
    } else {
      showNativeAlert(
        t('sync_connect_error_title', language),
        result.error || t('account_auth_failed', language)
      );
    }
  };

  const handleCopyCode = async () => {
    if (!generatedCode) return;

    try {
      const Clipboard = require('expo-clipboard');
      if (Clipboard?.setStringAsync) {
        await Clipboard.setStringAsync(generatedCode);
        setIsCopied(true);
        setTimeout(() => {
          if (isMountedRef.current) setIsCopied(false);
        }, 2500);
        return;
      }
    } catch (e: any) {
      console.warn('[Clipboard Error]', e);
    }

    setIsCopied(false);
    showNativeAlert(
      t('alert_timer_error_title', language),
      t('account_clipboard_rebuild_required', language)
    );
  };

  const handleOpenBrowserAuth = async () => {
    if (!generatedCode) return;

    try {
      const Clipboard = require('expo-clipboard');
      if (Clipboard?.setStringAsync) {
        await Clipboard.setStringAsync(generatedCode);
        setIsCopied(true);
        setTimeout(() => {
          if (isMountedRef.current) setIsCopied(false);
        }, 2500);
      }
    } catch (e) {}

    const encodedCode = encodeURIComponent(generatedCode);
    const targetUrl = `https://chordia.bellrin.f5.si/mypage/accept.app.login.php?authenticationCode=${encodedCode}&anthenticationCode=${encodedCode}`;

    try {
      await Linking.openURL(targetUrl);
    } catch (e: any) {
      showNativeAlert(t('alert_timer_error_title', language), e?.message || 'ブラウザを開けませんでした。');
    }
  };

  const handleResyncAllData = async () => {
    if (!sid || isResyncingRef.current) return;

    isResyncingRef.current = true;
    setIsSyncingData(true);
    setSyncProgressText(t('getting_info', language));

    try {
      await syncInitialLocalHistory(
        sid,
        (msg) => {
          if (isMountedRef.current) setSyncProgressText(msg);
        },
        language
      );
      setTimeout(() => {
        showNativeAlert(t('account_resync_complete_title', language), t('account_resync_complete_desc', language));
      }, 150);
    } catch (err: any) {
      setTimeout(() => {
        showNativeAlert(t('alert_timer_error_title', language), err?.message || t('account_resync_failed', language));
      }, 150);
    } finally {
      isResyncingRef.current = false;
      if (isMountedRef.current) {
        setIsSyncingData(false);
        setSyncProgressText('');
      }
    }
  };

  const handleLogoutPress = () => {
    showNativeAlert(
      t('account_logout_confirm_title', language),
      t('account_logout_confirm_desc', language),
      [
        { text: t('cancel', language), style: 'cancel' },
        {
          text: t('account_logout_btn', language),
          style: 'destructive',
          onPress: async () => {
            setIsLoggingOut(true);
            stopPolling();

            if (sid && username && deviceName) {
              const res = await logoutApi(sid, username, deviceName);
              if (!res.success && res.error) console.warn('[Logout Warning]', res.error);
            }

            await AsyncStorage.removeItem(ACCOUNT_STORAGE_KEY);
            await AsyncStorage.removeItem('chordia_focus_history');
            await AsyncStorage.removeItem('chordia_temp_work_seconds');
            await AsyncStorage.removeItem('chordia_playback_history');
            await AsyncStorage.removeItem('chordia_pending_play_history');
            await AsyncStorage.removeItem('chordia_pending_work_history');
            await AsyncStorage.removeItem(OFFLINE_API_QUEUE_KEY);

            if (!isMountedRef.current) return;
            setSid(null);
            setGeneratedCode(null);
            setUsername('');
            setDeviceName('');
            setIsLoggingOut(false);
            setAuthStage('IDLE');
          }
        }
      ]
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: screenBg }}>
      <View style={{ position: 'absolute', top: -100, bottom: -100, left: -100, right: -100, backgroundColor: screenBg, zIndex: -1 }} />
      {renderHeader(t('menu_account', language))}

      <ScrollView contentContainerStyle={[safePadding, { paddingTop: 20 }]}>
        <View style={[s.card, { backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card, borderColor: dynamicStyles.border, overflow: 'hidden' }]}>
          {renderGlassBackground()}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <View style={[s.iconBox, { backgroundColor: `rgba(79, 70, 229, 0.12)` }]}>
              <Ionicons name="cloud-outline" size={24} color={themeColor} />
            </View>
            <Text style={[s.cardTitle, { color: dynamicStyles.text }]}>Chordia Sync</Text>
          </View>
          <Text style={[s.descText, { color: dynamicStyles.subText }]}>{t('account_sync_desc', language)}</Text>
        </View>

        {authStage === 'AUTHENTICATED' && (
          <View style={[s.card, { backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card, borderColor: themeColor, marginTop: 15, overflow: 'hidden' }]}>
            {renderGlassBackground()}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <Ionicons name="checkmark-circle" size={22} color={themeColor} />
              <Text style={{ color: dynamicStyles.text, fontSize: 16, fontWeight: 'bold' }}>
                {t('account_logged_in_status', language)}
              </Text>
            </View>

            <View style={{ backgroundColor: isDark ? '#2c2c2e' : '#f2f2f7', padding: 14, borderRadius: 14, gap: 6, marginBottom: 15 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: dynamicStyles.subText, fontSize: 13 }}>{t('account_username_label', language)}</Text>
                <Text style={{ color: dynamicStyles.text, fontSize: 13, fontWeight: 'bold' }}>{username}</Text>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: dynamicStyles.subText, fontSize: 13 }}>{t('account_devicename_label', language)}</Text>
                <Text style={{ color: dynamicStyles.text, fontSize: 13, fontWeight: 'bold' }}>{deviceName}</Text>
              </View>
            </View>

            <View style={{ gap: 10 }}>
              <GlassActionButton
                isDark={isDark}
                glassTintColor={themeColor}
                style={[s.primaryBtn, { backgroundColor: useLiquidGlass ? 'transparent' : themeColor, opacity: isSyncingData ? 0.6 : 1 }]}
                disabled={isSyncingData}
                onPress={handleResyncAllData}
              >
                <Ionicons name="cloud-upload-outline" size={19} color={textColor} style={{ marginRight: 8 }} />
                <Text style={[s.primaryBtnText, { color: textColor }]}>
                  {t('account_resync_btn', language)}
                </Text>
              </GlassActionButton>

              <GlassActionButton
                isDark={isDark}
                style={{ height: 46, borderRadius: 23, backgroundColor: useLiquidGlass ? 'transparent' : 'rgba(239, 68, 68, 0.12)', justifyContent: 'center', alignItems: 'center' }}
                onPress={handleLogoutPress}
                disabled={isLoggingOut || isSyncingData}
              >
                {isLoggingOut ? (
                  <ActivityIndicator color="#ef4444" size="small" />
                ) : (
                  <Text style={{ color: dynamicStyles.text, fontWeight: 'bold', fontSize: 14 }}>{t('account_logout_btn', language)}</Text>
                )}
              </GlassActionButton>
            </View>
          </View>
        )}

        {authStage === 'IDLE' && (
          <View style={[s.card, { backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card, borderColor: dynamicStyles.border, marginTop: 15, overflow: 'hidden' }]}>
            {renderGlassBackground()}
            <TouchableOpacity style={[s.primaryBtn, { backgroundColor: useLiquidGlass ? 'transparent' : themeColor, overflow: 'hidden' }]} onPress={handleStartAuth} activeOpacity={0.8}>
              {useLiquidGlass && (
                <GlassView
                  pointerEvents="none"
                  glassEffectStyle="regular"
                  isInteractive
                  colorScheme={isDark ? 'dark' : 'light'}
                  tintColor={themeColor}
                  style={StyleSheet.absoluteFill}
                />
              )}
              <Ionicons name="key-outline" size={20} color={textColor} style={{ marginRight: 8 }} />
              <Text style={[s.primaryBtnText, { color: textColor }]}>{t('account_start_auth_btn', language)}</Text>
            </TouchableOpacity>
          </View>
        )}

        {authStage === 'INPUT' && (
          <View style={[s.card, { backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card, borderColor: dynamicStyles.border, marginTop: 15, overflow: 'hidden' }]}>
            {renderGlassBackground()}
            <View style={{ gap: 16 }}>
              <View>
                <Text style={{ color: dynamicStyles.text, fontSize: 15, fontWeight: 'bold', marginBottom: 6 }}>{t('account_username_label', language)}</Text>
                <GlassTextInput
                  isDark={isDark}
                  backgroundColor={isDark ? '#2c2c2e' : '#f2f2f7'}
                  containerStyle={[s.input, { paddingHorizontal: 0, borderColor: dynamicStyles.border }]}
                  inputStyle={{ color: dynamicStyles.text, fontSize: 15, paddingHorizontal: 14 }}
                  placeholder={t('account_username_placeholder', language)}
                  placeholderTextColor={dynamicStyles.subText}
                  value={username}
                  onChangeText={setUsername}
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!isLoading}
                />
                <Text style={[s.fieldDesc, { color: dynamicStyles.subText }]}>{t('account_username_desc', language)}</Text>
              </View>

              <View>
                <Text style={{ color: dynamicStyles.text, fontSize: 15, fontWeight: 'bold', marginBottom: 6 }}>{t('account_devicename_label', language)}</Text>
                <GlassTextInput
                  isDark={isDark}
                  backgroundColor={isDark ? '#2c2c2e' : '#f2f2f7'}
                  containerStyle={[s.input, { paddingHorizontal: 0, borderColor: dynamicStyles.border }]}
                  inputStyle={{ color: dynamicStyles.text, fontSize: 15, paddingHorizontal: 14 }}
                  placeholder={t('account_devicename_placeholder', language)}
                  placeholderTextColor={dynamicStyles.subText}
                  value={deviceName}
                  onChangeText={setDeviceName}
                  editable={!isLoading}
                />
                <Text style={[s.fieldDesc, { color: dynamicStyles.subText }]}>{t('account_devicename_desc', language)}</Text>
              </View>

              <GlassActionButton
                isDark={isDark}
                glassTintColor={isFormValid ? themeColor : (isDark ? '#3a3a3c' : '#c7c7cc')}
                style={[s.primaryBtn, { backgroundColor: useLiquidGlass ? 'transparent' : (isFormValid ? themeColor : (isDark ? '#3a3a3c' : '#c7c7cc')), opacity: isFormValid && !isLoading ? 1 : 0.6, marginTop: 4 }]}
                disabled={!isFormValid || isLoading}
                onPress={handleRegisterCode}
              >
                {isLoading ? <ActivityIndicator color={textColor} /> : (
                  <>
                    <Ionicons name="globe-outline" size={19} color={isFormValid ? textColor : dynamicStyles.subText} style={{ marginRight: 8 }} />
                    <Text style={[s.primaryBtnText, { color: isFormValid ? textColor : dynamicStyles.subText }]}>{t('account_web_auth_btn', language)}</Text>
                  </>
                )}
              </GlassActionButton>
            </View>
          </View>
        )}

        {authStage === 'WAITING_CODE' && generatedCode && (
          <View style={[s.codeCard, { backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card, borderColor: themeColor, overflow: 'hidden' }]}>
            {renderGlassBackground()}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <Ionicons name="key" size={20} color={themeColor} />
              <Text style={[s.codeCardTitle, { color: dynamicStyles.text }]}>{t('account_code_issued_title', language)}</Text>
            </View>
            <Text style={[s.codeCardDesc, { color: dynamicStyles.subText }]}>{t('account_code_issued_desc', language)}</Text>
            
            <View style={{ 
              width: '100%', 
              backgroundColor: isDark ? '#2c2c2e' : '#f2f2f7', 
              padding: 12, 
              borderRadius: 14, 
              gap: 6, 
              marginBottom: 16 
            }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: dynamicStyles.subText, fontSize: 13 }}>{t('account_username_label', language)}</Text>
                <Text style={{ color: dynamicStyles.text, fontSize: 13, fontWeight: 'bold' }}>{username}</Text>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: dynamicStyles.subText, fontSize: 13 }}>{t('account_devicename_label', language)}</Text>
                <Text style={{ color: dynamicStyles.text, fontSize: 13, fontWeight: 'bold' }}>{deviceName}</Text>
              </View>
            </View>

            <TouchableOpacity 
              style={[
                s.codeBox, 
                { 
                  backgroundColor: isDark ? '#2c2c2e' : '#f2f2f7', 
                  borderColor: isCopied ? '#34c759' : dynamicStyles.border 
                }
              ]}
              onPress={handleCopyCode}
              activeOpacity={0.7}
            >
              <Text 
                style={[s.codeText, { color: isCopied ? '#34c759' : themeColor }]}
                selectable={true}
              >
                {generatedCode}
              </Text>
              
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 }}>
                <Ionicons 
                  name={isCopied ? "checkmark-circle" : "copy-outline"} 
                  size={14} 
                  color={isCopied ? '#34c759' : dynamicStyles.subText} 
                />
                <Text style={{ fontSize: 12, fontWeight: '600', color: isCopied ? '#34c759' : dynamicStyles.subText }}>
                  {isCopied ? t('account_code_copied', language) : t('account_code_tap_to_copy', language)}
                </Text>
              </View>
            </TouchableOpacity>

            <GlassActionButton
              isDark={isDark}
              glassTintColor={themeColor}
              style={[s.primaryBtn, { backgroundColor: useLiquidGlass ? 'transparent' : themeColor, width: '100%', marginTop: 14 }]}
              onPress={handleOpenBrowserAuth}
            >
              <Ionicons name="open-outline" size={18} color={textColor} style={{ marginRight: 8 }} />
              <Text style={[s.primaryBtnText, { color: textColor }]}>
                {t('account_auth_in_browser_btn', language)}
              </Text>
            </GlassActionButton>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18 }}>
              <ActivityIndicator size="small" color={themeColor} />
              <Text style={{ color: dynamicStyles.subText, fontSize: 13, fontWeight: '600' }}>{t('account_polling_waiting', language)}</Text>
            </View>
          </View>
        )}

        {authStage === 'EXPIRED' && (
          <View style={[s.codeCard, { backgroundColor: useLiquidGlass ? 'transparent' : dynamicStyles.card, borderColor: '#ef4444', overflow: 'hidden' }]}>
            {renderGlassBackground()}
            <Ionicons name="alert-circle" size={32} color="#ef4444" style={{ marginBottom: 6 }} />
            <Text style={[s.codeCardTitle, { color: '#ef4444' }]}>{t('account_auth_expired_title', language)}</Text>
            <Text style={[s.codeCardDesc, { color: dynamicStyles.subText, marginVertical: 10 }]}>{t('account_auth_expired_desc', language)}</Text>
            <TouchableOpacity style={[s.primaryBtn, { backgroundColor: themeColor, width: '100%', marginTop: 8 }]} onPress={handleRegisterCode}>
              <Text style={[s.primaryBtnText, { color: textColor }]}>{t('account_reissue_btn', language)}</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      <SyncProgressBlockingOverlay
        visible={isSyncingData}
        progressText={syncProgressText}
        dynamicStyles={dynamicStyles}
        themeColor={themeColor}
        language={language}
      />
    </View>
  );
};

const s = StyleSheet.create({
  card: { borderRadius: 20, padding: 18, borderWidth: 1 },
  iconBox: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  cardTitle: { fontSize: 18, fontWeight: 'bold' },
  descText: { fontSize: 13, lineHeight: 21 },
  fieldDesc: { fontSize: 12, lineHeight: 18, marginTop: 5, paddingHorizontal: 2 },
  input: { height: 48, borderRadius: 14, paddingHorizontal: 14, fontSize: 15, borderWidth: 1 },
  primaryBtn: { height: 50, borderRadius: 25, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  primaryBtnText: { fontSize: 15, fontWeight: 'bold' },
  codeCard: { marginTop: 20, borderRadius: 20, padding: 20, borderWidth: 1.5, alignItems: 'center' },
  codeCardTitle: { fontSize: 16, fontWeight: 'bold' },
  codeCardDesc: { fontSize: 12, textAlign: 'center', marginTop: 4, marginBottom: 15, lineHeight: 18 },
  codeBox: { width: '100%', paddingVertical: 14, borderRadius: 16, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  codeText: { fontSize: 30, fontWeight: '900', letterSpacing: 6, fontVariant: ['tabular-nums'] },
});