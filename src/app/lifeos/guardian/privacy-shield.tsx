import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { LifeOSMascotChatFab } from '../../../components/lifeos/LifeOSMascotChatFab';
import {
  ActivityIndicator,
  AppState,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { CozyGlassCard } from '../../../components/ui/CozyGlassKit';
import {
  privacyAuditService,
  type AuditedApp,
  type PrivacyAuditSummary,
} from '../../../services/guardian/privacy-audit-service';
import { resolveMascotSource } from '../../../constants/mascots';
import { hexToRgba, type NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

type FilterKey =
  | 'quick'
  | 'red'
  | 'yellow'
  | 'green'
  | 'camera'
  | 'mic'
  | 'location'
  | 'contacts'
  | 'sms'
  | 'unknown'
  | 'background';

const RISK_META = {
  red: { label: 'High Risk', color: '#E57373', bg: 'rgba(229, 115, 115, 0.16)' },
  yellow: { label: 'Review', color: '#F2B84B', bg: 'rgba(242, 184, 75, 0.16)' },
  green: { label: 'Safe', color: '#10B981', bg: 'rgba(16, 185, 129, 0.16)' },
} as const;

export default function PrivacyShieldScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<PrivacyAuditSummary | null>(null);
  const [filter, setFilter] = useState<FilterKey>('quick');

  const scan = useCallback(async () => {
    setLoading(true);
    try {
      const res = await privacyAuditService.runAudit();
      setSummary(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void scan();
    }, 0);
    return () => clearTimeout(t);
  }, [scan]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void scan();
      }
    });
    return () => sub.remove();
  }, [scan]);

  const filteredApps = useMemo<AuditedApp[]>(() => {
    const list = summary?.apps ?? [];
    switch (filter) {
      case 'quick':
        return list.filter(
          (a) => a.hasCamera || a.hasMic || a.hasLocation || a.isUnknownSource
        );
      case 'red':
      case 'yellow':
      case 'green':
        return list.filter((a) => a.risk === filter);
      case 'camera':
        return list.filter((a) => a.hasCamera);
      case 'mic':
        return list.filter((a) => a.hasMic);
      case 'location':
        return list.filter((a) => a.hasLocation);
      case 'contacts':
        return list.filter((a) => a.hasContacts);
      case 'sms':
        return list.filter((a) => a.hasSms);
      case 'unknown':
        return list.filter((a) => a.isUnknownSource);
      case 'background':
        return list.filter((a) => a.lastUsedMs > 0);
      default:
        return list;
    }
  }, [summary, filter]);

  const score = summary?.score ?? 100;
  const accent = score >= 80 ? '#10B981' : score >= 50 ? '#F2B84B' : '#E57373';

  const sensors: { key: FilterKey; label: string; count: number; icon: string; color: string }[] = [
    { key: 'camera', label: 'Camera', count: summary?.cameraCount ?? 0, icon: 'camera-outline', color: '#E57373' },
    { key: 'mic', label: 'Mic', count: summary?.micCount ?? 0, icon: 'mic-outline', color: '#F2B84B' },
    { key: 'location', label: 'Location', count: summary?.locationCount ?? 0, icon: 'location-outline', color: '#38BDF8' },
    { key: 'contacts', label: 'Contacts', count: summary?.contactsCount ?? 0, icon: 'people-outline', color: '#A78BFA' },
    { key: 'sms', label: 'SMS', count: summary?.smsCount ?? 0, icon: 'chatbox-ellipses-outline', color: '#E58FA8' },
    { key: 'unknown', label: 'Unknown', count: summary?.unknownRiskyCount ?? 0, icon: 'warning-outline', color: '#EF4444' },
  ];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <CozyScreenBackdrop moduleColor={accent} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.iconBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>KAVAL · ON-DEVICE SECURITY</Text>
          <Text style={styles.headerTitle}>Privacy Shield</Text>
        </View>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => {
            void Haptics.selectionAsync();
            void scan();
          }}
        >
          <Ionicons name="refresh-outline" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Companion Hero */}
        <CozyGlassCard moduleColor={accent} style={styles.heroCard}>
          <View style={styles.heroRow}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.scoreKicker, { color: accent }]}>
                {score >= 80 ? 'LOOKING SAFE' : score >= 50 ? 'NEEDS QUICK REVIEW' : 'ACTION RECOMMENDED'}
              </Text>
              <Text style={styles.scoreDigits}>
                {score}
                <Text style={styles.scoreCap}>/100</Text>
              </Text>
              <Text style={styles.heroSub}>
                {summary?.nativeAvailable
                  ? `${summary.redCount} high risk · ${summary.yellowCount} review · ${summary.greenCount} safe`
                  : 'Rebuild Android APK to enable live permission scan.'}
              </Text>
            </View>
            <View style={[styles.mascotWrap, { backgroundColor: hexToRgba(accent, 0.16) }]}>
              <Image
                source={resolveMascotSource('kaval', 78)}
                style={styles.mascot}
                contentFit="contain"
              />
            </View>
          </View>

          <View style={styles.quickActions}>
            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: accent }]}
              onPress={() => void privacyAuditService.openPrivacyDashboard()}
            >
              <Ionicons name="eye-outline" size={16} color="#06120E" />
              <Text style={styles.primaryBtnText}>24h Cam/Mic Log</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.secBtn}
              onPress={() => void privacyAuditService.openPrivacySettings()}
            >
              <Ionicons name="power-outline" size={15} color={theme.textPrimary} />
              <Text style={styles.secBtnText}>Cam/Mic Off</Text>
            </TouchableOpacity>
          </View>
        </CozyGlassCard>

        {/* Sensor Counter Grid */}
        <View style={styles.sensorGrid}>
          {sensors.map((s) => {
            const active = filter === s.key;
            return (
              <TouchableOpacity
                key={s.key}
                activeOpacity={0.82}
                style={[
                  styles.sensorTile,
                  active && {
                    borderColor: s.color,
                    backgroundColor: hexToRgba(s.color, theme.isDark ? 0.2 : 0.12),
                  },
                ]}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setFilter(active ? 'quick' : s.key);
                }}
              >
                <Ionicons name={s.icon as any} size={20} color={s.color} />
                <Text style={styles.sensorCount}>{s.count}</Text>
                <Text style={styles.sensorLbl}>{s.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Filter Chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {([
            { key: 'quick', label: 'Quick Check' },
            { key: 'red', label: `Red (${summary?.redCount ?? 0})` },
            { key: 'yellow', label: `Yellow (${summary?.yellowCount ?? 0})` },
            { key: 'green', label: `Green (${summary?.greenCount ?? 0})` },
            { key: 'background', label: `Active (${summary?.backgroundActiveCount ?? 0})` },
          ] as const).map((chip) => {
            const active = filter === chip.key;
            return (
              <TouchableOpacity
                key={chip.key}
                style={[
                  styles.filterChip,
                  active && {
                    borderColor: theme.primary,
                    backgroundColor: hexToRgba(theme.primary, theme.isDark ? 0.22 : 0.14),
                  },
                ]}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setFilter(chip.key);
                }}
              >
                <Text style={[styles.filterText, active && { color: theme.primary }]}>
                  {chip.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Audited App List */}
        {loading ? (
          <ActivityIndicator color={accent} style={{ marginVertical: 24 }} />
        ) : filteredApps.length === 0 ? (
          <CozyGlassCard style={styles.emptyCard}>
            <Ionicons name="shield-checkmark-outline" size={32} color="#10B981" />
            <Text style={styles.emptyTitle}>All clear in this view</Text>
            <Text style={styles.emptySub}>
              {summary?.nativeAvailable
                ? 'No apps matched this filter. Your privacy stays 100% on-device.'
                : 'Install the updated Android build to audit Camera, Mic & Unknown apps.'}
            </Text>
          </CozyGlassCard>
        ) : (
          <View style={styles.appList}>
            {filteredApps.slice(0, 60).map((app) => {
              const rm = RISK_META[app.risk];
              return (
                <CozyGlassCard key={app.packageName} style={styles.appCard}>
                  <View style={styles.appTop}>
                    <View style={[styles.riskDot, { backgroundColor: rm.color }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.appName} numberOfLines={1}>
                        {app.appName}
                      </Text>
                      <Text style={styles.appReason}>{app.riskReason}</Text>
                    </View>
                    <View style={[styles.riskPill, { backgroundColor: rm.bg }]}>
                      <Text style={[styles.riskPillText, { color: rm.color }]}>{rm.label}</Text>
                    </View>
                  </View>

                  <View style={styles.badgeRow}>
                    {app.hasCamera && <Text style={styles.permBadge}>Camera</Text>}
                    {app.hasMic && <Text style={styles.permBadge}>Mic</Text>}
                    {app.hasLocation && <Text style={styles.permBadge}>Location</Text>}
                    {app.hasContacts && <Text style={styles.permBadge}>Contacts</Text>}
                    {app.hasSms && <Text style={styles.permBadge}>SMS</Text>}
                    {app.hasOverlay && <Text style={styles.permBadge}>Overlay</Text>}
                    {app.isUnknownSource && (
                      <Text style={[styles.permBadge, { color: '#EF4444' }]}>Unknown Source</Text>
                    )}
                  </View>

                  <View style={styles.actionRow}>
                    <TouchableOpacity
                      style={styles.appActionBtn}
                      onPress={() => void privacyAuditService.openAppSettings(app.packageName)}
                    >
                      <Ionicons name="lock-open-outline" size={14} color={theme.textPrimary} />
                      <Text style={styles.appActionText}>Permissions / Stop</Text>
                    </TouchableOpacity>
                    {app.isUnknownSource && (
                      <TouchableOpacity
                        style={[styles.appActionBtn, styles.removeBtn]}
                        onPress={() => void privacyAuditService.promptUninstall(app.packageName)}
                      >
                        <Ionicons name="trash-outline" size={14} color="#E57373" />
                        <Text style={[styles.appActionText, { color: '#E57373' }]}>Remove</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </CozyGlassCard>
              );
            })}
          </View>
        )}

        <Text style={styles.privacyFoot}>
          100% private &amp; offline: your app list is scanned locally on your phone and never uploaded.
        </Text>
      </ScrollView>
      <LifeOSMascotChatFab buddy="kaval" domain="Privacy Shield" />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: theme.bg },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 10,
      gap: 10,
    },
    iconBtn: {
      width: 40,
      height: 40,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.9, color: theme.textMuted },
    headerTitle: { fontSize: 21, fontWeight: '800', color: theme.textPrimary },
    scroll: { paddingHorizontal: 16, paddingBottom: 42, gap: 12 },
    heroCard: { padding: 18, gap: 14 },
    heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    scoreKicker: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.8 },
    scoreDigits: { fontSize: 38, fontWeight: '900', color: theme.textPrimary, letterSpacing: -1 },
    scoreCap: { fontSize: 18, fontWeight: '700', color: theme.textMuted },
    heroSub: { fontSize: 12.5, color: theme.textSecondary, lineHeight: 17 },
    mascotWrap: {
      width: 86,
      height: 86,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
    },
    mascot: { width: 76, height: 76 },
    quickActions: { flexDirection: 'row', gap: 10 },
    primaryBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 12,
      borderRadius: 16,
    },
    primaryBtnText: { fontSize: 13, fontWeight: '800', color: '#06120E' },
    secBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 14,
      borderRadius: 16,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    secBtnText: { fontSize: 12.5, fontWeight: '700', color: theme.textPrimary },
    sensorGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    sensorTile: {
      width: '31%',
      flexGrow: 1,
      alignItems: 'center',
      paddingVertical: 12,
      borderRadius: 18,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderWidth: 1.2,
      borderColor: theme.cardBorder,
      gap: 2,
    },
    sensorCount: { fontSize: 18, fontWeight: '800', color: theme.textPrimary },
    sensorLbl: { fontSize: 11, fontWeight: '600', color: theme.textSecondary },
    filterRow: { gap: 8 },
    filterChip: {
      paddingHorizontal: 13,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1.2,
      borderColor: theme.cardBorder,
    },
    filterText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
    emptyCard: { padding: 22, alignItems: 'center', gap: 8 },
    emptyTitle: { fontSize: 16, fontWeight: '800', color: theme.textPrimary },
    emptySub: { fontSize: 12.5, color: theme.textSecondary, textAlign: 'center', lineHeight: 18 },
    appList: { gap: 10 },
    appCard: { padding: 14, gap: 10 },
    appTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    riskDot: { width: 10, height: 10, borderRadius: 5 },
    appName: { fontSize: 14.5, fontWeight: '800', color: theme.textPrimary },
    appReason: { fontSize: 11.5, color: theme.textSecondary },
    riskPill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
    riskPillText: { fontSize: 10.5, fontWeight: '800' },
    badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    permBadge: {
      fontSize: 11,
      fontWeight: '700',
      color: theme.textSecondary,
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      overflow: 'hidden',
    },
    actionRow: { flexDirection: 'row', gap: 8 },
    appActionBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 9,
      borderRadius: 12,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    removeBtn: {
      flex: 0.65,
      borderColor: 'rgba(229, 115, 115, 0.35)',
      backgroundColor: 'rgba(229, 115, 115, 0.1)',
    },
    appActionText: { fontSize: 12, fontWeight: '700', color: theme.textPrimary },
    privacyFoot: {
      fontSize: 11.5,
      color: theme.textMuted,
      textAlign: 'center',
      lineHeight: 16,
      marginTop: 4,
    },
  });
