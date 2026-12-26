import React, { useEffect, useState } from 'react';
import { LifeOSMascotChatFab } from '../../../components/lifeos/LifeOSMascotChatFab';
import {
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNinjaBack } from '../../../hooks/use-ninja-back';
import {
  buildNotificationDailySummary,
  getClassifiedNotifications,
  getNotificationIntelSettings,
  restoreSuppressedNotification,
  saveNotificationIntelSettings,
  whitelistPackageInNotificationIntel,
  type ClassifiedNotification,
  type NotificationIntelligenceSettings,
} from '../../../services/notifications/notification-intelligence';
import type { NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

export default function NotificationIntelligenceScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { handleSmartBack } = useNinjaBack({ fallbackRoute: '/lifeos/ai' });
  const [settings, setSettings] = useState<NotificationIntelligenceSettings | null>(null);
  const [items, setItems] = useState<ClassifiedNotification[]>([]);
  const [summaryText, setSummaryText] = useState('');

  const loadAll = async () => {
    const [cfg, list, sum] = await Promise.all([
      getNotificationIntelSettings(),
      getClassifiedNotifications(),
      buildNotificationDailySummary(),
    ]);
    setSettings(cfg);
    setItems(list);
    setSummaryText(sum.summaryText);
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      const [cfg, list, sum] = await Promise.all([
        getNotificationIntelSettings(),
        getClassifiedNotifications(),
        buildNotificationDailySummary(),
      ]);
      if (!active) return;
      setSettings(cfg);
      setItems(list);
      setSummaryText(sum.summaryText);
    })();
    return () => {
      active = false;
    };
  }, []);

  const toggleSetting = async (
    key: 'enabled' | 'suppressPromotional' | 'suppressLowPriority' | 'studyModeActive',
    val: boolean
  ) => {
    if (!settings) return;
    const updated = await saveNotificationIntelSettings({ [key]: val });
    setSettings(updated);
  };

  const handleRestore = async (item: ClassifiedNotification) => {
    await restoreSuppressedNotification(item.id);
    await whitelistPackageInNotificationIntel(item.packageName);
    await loadAll();
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.iconBtn} onPress={handleSmartBack}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Notification Intelligence</Text>
          <Text style={styles.sub}>10-Category Triage • OTP &amp; Emergency Safety Lock</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.safetyBanner}>
          <Ionicons name="shield-checkmark" size={20} color="#10B981" />
          <Text style={styles.safetyText}>
            Critical Safety Lock: OTPs, 2FA codes, bank fraud alerts, incoming calls, and emergency warnings can never be suppressed.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Daily Digest Summary</Text>
          <Text style={styles.cardBody}>{summaryText}</Text>
        </View>

        {settings && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Smart Filtering Rules</Text>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Notification Intelligence Active</Text>
              <Switch
                value={settings.enabled}
                onValueChange={(v) => void toggleSetting('enabled', v)}
                trackColor={{ true: '#10B981' }}
              />
            </View>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Hold Promotional Deals in Vault</Text>
              <Switch
                value={settings.suppressPromotional}
                onValueChange={(v) => void toggleSetting('suppressPromotional', v)}
                trackColor={{ true: '#10B981' }}
              />
            </View>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Hold Low-Priority Social Alerts</Text>
              <Switch
                value={settings.suppressLowPriority}
                onValueChange={(v) => void toggleSetting('suppressLowPriority', v)}
                trackColor={{ true: '#10B981' }}
              />
            </View>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Study Mode Deep Filter</Text>
              <Switch
                value={settings.studyModeActive}
                onValueChange={(v) => void toggleSetting('studyModeActive', v)}
                trackColor={{ true: '#10B981' }}
              />
            </View>
          </View>
        )}

        <Text style={styles.sectionLabel}>RECENT CLASSIFIED ALERTS ({items.length})</Text>
        {items.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.cardBody}>
              No notifications captured yet. When notifications arrive, NeuroNinja classifies them into 10 categories and protects critical alerts.
            </Text>
          </View>
        ) : (
          items.map((item) => (
            <View key={item.id} style={styles.itemCard}>
              <View style={styles.itemHeader}>
                <Text style={styles.itemApp}>{item.appName}</Text>
                <Text style={[styles.catBadge, item.safetyLocked && styles.criticalBadge]}>
                  {item.category}
                </Text>
              </View>
              <Text style={styles.itemTitle}>{item.title}</Text>
              <Text style={styles.itemBody} numberOfLines={2}>
                {item.body}
              </Text>
              {item.suppressed && (
                <TouchableOpacity style={styles.restoreBtn} onPress={() => void handleRestore(item)}>
                  <Text style={styles.restoreText}>Restore &amp; Whitelist App</Text>
                </TouchableOpacity>
              )}
            </View>
          ))
        )}
      </ScrollView>
      <LifeOSMascotChatFab buddy="kaval" domain="Smart Notifications" />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: theme.textPrimary, fontSize: 16, fontWeight: '800' },
  sub: { color: theme.textSecondary, fontSize: 11, marginTop: 2 },
  body: { padding: 16, gap: 12 },
  safetyBanner: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    backgroundColor: '#064E3B',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.primary,
  },
  safetyText: { color: '#ECFDF5', fontSize: 12, flex: 1, lineHeight: 18 },
  card: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 10,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  cardTitle: { color: theme.textPrimary, fontSize: 14, fontWeight: '800' },
  cardBody: { color: theme.textSecondary, fontSize: 13, lineHeight: 19 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  switchLabel: { color: theme.textPrimary, fontSize: 13, flex: 1 },
  sectionLabel: { color: theme.textSecondary, fontSize: 11, fontWeight: '800', letterSpacing: 0.8, marginTop: 4 },
  itemCard: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 24,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 4,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  itemHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  itemApp: { color: theme.textSecondary, fontSize: 11, fontWeight: '700' },
  catBadge: {
    color: theme.info,
    fontSize: 10,
    fontWeight: '800',
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  criticalBadge: { color: theme.primary, backgroundColor: '#064E3B' },
  itemTitle: { color: theme.textPrimary, fontSize: 13, fontWeight: '700' },
  itemBody: { color: theme.textSecondary, fontSize: 12 },
  restoreBtn: {
    marginTop: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: theme.cardBorder,
  },
  restoreText: { color: theme.info, fontSize: 11, fontWeight: '700' },
});
