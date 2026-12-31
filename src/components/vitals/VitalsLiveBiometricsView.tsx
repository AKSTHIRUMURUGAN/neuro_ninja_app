import React, { useEffect, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Animated,
  Easing,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { CuteIcon } from '../ui/CuteIcon';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import {
  getVitalReadings,
  saveVitalReading,
} from '../../services/health/vitals-service';
import type { VitalReading, VitalReadingKind } from '../../services/health/vitals-types';
import {
  computeStressEstimate,
  type HealthSyncMeta,
} from '../../services/health/health-sync-orchestrator';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

interface VitalsLiveBiometricsViewProps {
  syncMeta: HealthSyncMeta;
  sourceLabel: string;
  onPressDevices: () => void;
  onSyncNow: () => void;
}

const LOG_KINDS: { id: VitalReadingKind; label: string; unit: string; placeholder: string; placeholder2?: string }[] = [
  { id: 'hr', label: 'Heart Rate', unit: 'bpm', placeholder: 'e.g. 72' },
  { id: 'resting_hr', label: 'Resting HR', unit: 'bpm', placeholder: 'e.g. 58' },
  { id: 'spo2', label: 'SpO₂', unit: '%', placeholder: 'e.g. 98' },
  { id: 'bp', label: 'Blood Pressure', unit: 'mmHg', placeholder: 'Systolic (120)', placeholder2: 'Diastolic (80)' },
  { id: 'hrv', label: 'HRV', unit: 'ms', placeholder: 'e.g. 64' },
  { id: 'vo2_max', label: 'VO₂ Max', unit: 'mL/kg', placeholder: 'e.g. 42' },
  { id: 'temp_c', label: 'Body Temp', unit: '°C', placeholder: 'e.g. 36.6' },
  { id: 'resp_rate', label: 'Resp. Rate', unit: 'br/m', placeholder: 'e.g. 14' },
];

export function VitalsLiveBiometricsView({
  syncMeta,
  sourceLabel,
  onPressDevices,
  onSyncNow,
}: VitalsLiveBiometricsViewProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const [readings, setReadings] = useState<VitalReading[]>([]);
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [logKind, setLogKind] = useState<VitalReadingKind>('hr');
  const [val1, setVal1] = useState('');
  const [val2, setVal2] = useState('');
  const [heartPulse] = useState(() => new Animated.Value(1));

  const loadReadings = async () => {
    const list = await getVitalReadings().catch(() => []);
    setReadings(list);
  };

  useEffect(() => {
    const t = setTimeout(() => {
      void loadReadings();
    }, 0);
    return () => clearTimeout(t);
  }, [syncMeta.lastSyncedAt]);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(heartPulse, {
          toValue: 1.12,
          duration: 520,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(heartPulse, {
          toValue: 1,
          duration: 580,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.delay(350),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [heartPulse]);

  const latestOf = (kind: VitalReadingKind) => readings.find((r) => r.kind === kind);

  const hrValue = syncMeta.latestHr ?? latestOf('hr')?.valuePrimary;
  const rhrValue = syncMeta.restingHr ?? latestOf('resting_hr')?.valuePrimary;
  const spo2Value = syncMeta.spo2Pct ?? latestOf('spo2')?.valuePrimary;
  const bpReading = latestOf('bp');
  const hrvValue = syncMeta.hrvMs ?? latestOf('hrv')?.valuePrimary;
  const vo2Value = syncMeta.vo2Max ?? latestOf('vo2_max')?.valuePrimary;
  const tempValue = syncMeta.bodyTempC ?? latestOf('temp_c')?.valuePrimary;
  const respValue = syncMeta.respRate ?? latestOf('resp_rate')?.valuePrimary;
  const stressEst = computeStressEstimate({
    latestHr: hrValue,
    restingHr: rhrValue,
    hrvMs: hrvValue,
    sleepScore: syncMeta.sleepScore,
  });

  const sleepMin = syncMeta.sleepMinutes ?? 0;
  const sleepHoursText =
    sleepMin > 0 ? `${Math.floor(sleepMin / 60)}h ${sleepMin % 60}m` : 'No data yet';
  const sleepScore = syncMeta.sleepScore;
  const sleepBand =
    sleepScore == null
      ? 'Connect Watch'
      : sleepScore >= 85
        ? 'Restorative'
        : sleepScore >= 70
          ? 'Good Sleep'
          : 'Needs Rest';

  const spo2Color =
    spo2Value == null ? theme.textMuted : spo2Value >= 95 ? '#10B981' : spo2Value >= 90 ? '#F59E0B' : '#EF4444';
  const hrColor = '#F43F5E';

  const activeKindMeta = LOG_KINDS.find((k) => k.id === logKind) ?? LOG_KINDS[0];

  const handleSaveLog = async () => {
    const v1 = Number(val1);
    if (!Number.isFinite(v1) || v1 <= 0) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await saveVitalReading({
      kind: logKind,
      valuePrimary: v1,
      valueSecondary: logKind === 'bp' && val2 ? Number(val2) : undefined,
      unit: activeKindMeta.unit,
      source: 'manual',
    });
    setVal1('');
    setVal2('');
    setLogModalOpen(false);
    await loadReadings();
  };

  const openLogFor = (kind: VitalReadingKind) => {
    void Haptics.selectionAsync();
    setLogKind(kind);
    setVal1('');
    setVal2('');
    setLogModalOpen(true);
  };

  const isSyncedFromDevice =
    syncMeta.bridgeStatus === 'synced' ||
    syncMeta.primarySource === 'ble_watch' ||
    Boolean(hrValue || spo2Value);
  const isWaitingForBridge =
    syncMeta.bridgeStatus === 'empty_source' && !hrValue && !spo2Value;

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.container}>
      {/* Truthful Watch / Health Connect Sync Banner */}
      <TouchableOpacity
        style={[
          styles.syncBanner,
          {
            borderColor: isSyncedFromDevice
              ? hexToRgba('#10B981', 0.4)
              : hexToRgba('#38BDF8', 0.35),
            backgroundColor: isSyncedFromDevice
              ? hexToRgba('#10B981', theme.isDark ? 0.12 : 0.08)
              : hexToRgba('#38BDF8', theme.isDark ? 0.12 : 0.08),
          },
        ]}
        activeOpacity={0.8}
        onPress={onPressDevices}
      >
        <View style={styles.syncIconWrap}>
          <Ionicons
            name={
              isSyncedFromDevice
                ? 'checkmark-circle'
                : isWaitingForBridge
                  ? 'time-outline'
                  : 'watch-outline'
            }
            size={20}
            color={isSyncedFromDevice ? '#10B981' : isWaitingForBridge ? '#F59E0B' : '#38BDF8'}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.syncTitle}>
            {isSyncedFromDevice
              ? `Synced via ${sourceLabel}`
              : isWaitingForBridge
                ? 'Health Connect Ready · Waiting for watch data'
                : 'Connect Watch or Health Connect'}
          </Text>
          <Text style={styles.syncSub}>
            {isSyncedFromDevice && syncMeta.lastSyncedAt
              ? `Synced ${new Date(syncMeta.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · Tap to manage`
              : isWaitingForBridge
                ? 'Tap to open boAt Crest → Google Fit → Sync bridge'
                : 'Auto-sync live Heart Rate, SpO₂, Sleep Score & HRV'}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.syncRefreshBtn}
          onPress={(e) => {
            e.stopPropagation();
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onSyncNow();
          }}
        >
          <Ionicons name="refresh" size={16} color={theme.textPrimary} />
        </TouchableOpacity>
      </TouchableOpacity>

      {/* Hero Heart Rate (BPM) Card */}
      <TouchableOpacity style={styles.heroCard} activeOpacity={0.85} onPress={() => openLogFor('hr')}>
        <View style={styles.heroRow}>
          <View style={[styles.pulseCircle, { backgroundColor: hexToRgba(hrColor, theme.isDark ? 0.16 : 0.12) }]}>
            <Animated.View style={{ transform: [{ scale: heartPulse }] }}>
              <CuteIcon name="heart_pulse" size={28} color={hrColor} animated />
            </Animated.View>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroLabel}>HEART RATE</Text>
            <View style={styles.bigValueRow}>
              <Text style={styles.bigValue}>{hrValue ?? '—'}</Text>
              <Text style={styles.bigUnit}>bpm</Text>
            </View>
            <Text style={styles.heroMeta}>
              {rhrValue ? `Resting ${rhrValue} bpm` : 'Tap to log or sync watch'}
              {isSyncedFromDevice ? ` · ${sourceLabel}` : ''}
            </Text>
          </View>
          <View style={[styles.statusPill, { backgroundColor: hexToRgba(hrColor, 0.14) }]}>
            <Text style={[styles.statusPillText, { color: hrColor }]}>
              {hrValue == null ? 'Log +' : hrValue <= 100 ? 'Normal' : 'Elevated'}
            </Text>
          </View>
        </View>
      </TouchableOpacity>

      {/* Side-by-Side: SpO2 & Sleep Score */}
      <View style={styles.twoColRow}>
        <TouchableOpacity
          style={styles.halfCard}
          activeOpacity={0.85}
          onPress={() => openLogFor('spo2')}
        >
          <View style={styles.halfTopRow}>
            <MaterialCommunityIcons name="water-percent" size={20} color={spo2Color} />
            <Text style={styles.halfLabel}>SpO₂</Text>
          </View>
          <View style={styles.midValueRow}>
            <Text style={[styles.midValue, { color: theme.textPrimary }]}>
              {spo2Value ?? '—'}
            </Text>
            <Text style={styles.midUnit}>%</Text>
          </View>
          <Text style={[styles.halfBadge, { color: spo2Color }]}>
            {spo2Value == null ? 'boAt private · Tap to log' : spo2Value >= 95 ? 'Optimal O₂' : 'Monitor'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.halfCard}
          activeOpacity={0.85}
          onPress={() => router.push('/lifeos/sleep' as any)}
        >
          <View style={styles.halfTopRow}>
            <CuteIcon name="moon" size={18} color="#818CF8" accentColor="#FDE047" />
            <Text style={styles.halfLabel}>Sleep Score</Text>
          </View>
          <View style={styles.midValueRow}>
            <Text style={[styles.midValue, { color: theme.textPrimary }]}>
              {sleepScore ?? '—'}
            </Text>
            <Text style={styles.midUnit}>/100</Text>
          </View>
          <Text style={[styles.halfBadge, { color: '#818CF8' }]}>
            {sleepScore != null ? `${sleepBand} · ${sleepHoursText}` : sleepHoursText}
          </Text>
        </TouchableOpacity>
      </View>

      {/* 2×2 Secondary Biometrics Grid */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>More Biometrics</Text>
        <TouchableOpacity style={styles.logCtaPill} onPress={() => openLogFor('bp')}>
          <Ionicons name="add" size={14} color={theme.primary} />
          <Text style={styles.logCtaText}>Log Vital</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.twoColRow}>
        <TouchableOpacity style={styles.miniCard} onPress={() => openLogFor('bp')}>
          <MaterialCommunityIcons name="gauge" size={18} color="#F59E0B" />
          <Text style={styles.miniLabel}>Blood Pressure</Text>
          <Text style={styles.miniValue}>
            {bpReading
              ? `${bpReading.valuePrimary}/${bpReading.valueSecondary ?? 80}`
              : '— / —'}
          </Text>
          <Text style={styles.miniUnit}>mmHg</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.miniCard} onPress={() => openLogFor('hrv')}>
          <MaterialCommunityIcons name="waveform" size={18} color="#10B981" />
          <Text style={styles.miniLabel}>HRV</Text>
          <Text style={styles.miniValue}>{hrvValue ?? '—'}</Text>
          <Text style={styles.miniUnit}>ms</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.twoColRow}>
        <TouchableOpacity style={styles.miniCard} onPress={() => openLogFor('temp_c')}>
          <MaterialCommunityIcons name="thermometer" size={18} color="#FB7185" />
          <Text style={styles.miniLabel}>Body Temp</Text>
          <Text style={styles.miniValue}>{tempValue != null ? tempValue.toFixed(1) : '—'}</Text>
          <Text style={styles.miniUnit}>°C</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.miniCard} onPress={() => openLogFor('resp_rate')}>
          <MaterialCommunityIcons name="lungs" size={18} color="#38BDF8" />
          <Text style={styles.miniLabel}>Resp. Rate</Text>
          <Text style={styles.miniValue}>{respValue ?? '—'}</Text>
          <Text style={styles.miniUnit}>br/min</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.twoColRow}>
        <TouchableOpacity style={styles.miniCard} onPress={() => openLogFor('vo2_max')}>
          <MaterialCommunityIcons name="run-fast" size={18} color="#8B5CF6" />
          <Text style={styles.miniLabel}>VO₂ Max</Text>
          <Text style={styles.miniValue}>{vo2Value != null ? vo2Value : '—'}</Text>
          <Text style={styles.miniUnit}>
            {vo2Value != null ? 'mL/kg/min' : 'boAt private · Tap to log'}
          </Text>
        </TouchableOpacity>

        <View
          style={[
            styles.miniCard,
            stressEst && {
              borderColor: hexToRgba(stressEst.color, 0.45),
              backgroundColor: hexToRgba(stressEst.color, theme.isDark ? 0.12 : 0.08),
            },
          ]}
        >
          <MaterialCommunityIcons
            name="brain"
            size={18}
            color={stressEst?.color ?? theme.textMuted}
          />
          <Text style={styles.miniLabel}>Stress Est.</Text>
          <Text style={[styles.miniValue, stressEst && { color: stressEst.color }]}>
            {stressEst ? `${stressEst.score} · ${stressEst.label}` : '—'}
          </Text>
          <Text style={styles.miniUnit}>
            {stressEst ? `Est. (${stressEst.basis})` : 'Sync HR to estimate'}
          </Text>
        </View>
      </View>

      {/* Clean Cross-Links (Zero Duplicates) */}
      <Text style={styles.sectionTitle}>Connected Health Hubs</Text>
      <View style={styles.linksRow}>
        <TouchableOpacity
          style={styles.linkCard}
          onPress={() => router.push('/lifeos/body' as any)}
        >
          <Text style={styles.linkEmoji}>⚡</Text>
          <Text style={styles.linkTitle}>Body OS</Text>
          <Text style={styles.linkSub}>Fuel &amp; Cycle</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.linkCard}
          onPress={() => router.push('/lifeos/medicine' as any)}
        >
          <Text style={styles.linkEmoji}>💊</Text>
          <Text style={styles.linkTitle}>Medicine</Text>
          <Text style={styles.linkSub}>Doses &amp; Refill</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.linkCard}
          onPress={() => router.push('/lifeos/health-records' as any)}
        >
          <Text style={styles.linkEmoji}>🗂️</Text>
          <Text style={styles.linkTitle}>Records</Text>
          <Text style={styles.linkSub}>Lab Vault</Text>
        </TouchableOpacity>
      </View>

      {/* Quick Manual Vital Log Modal */}
      <Modal
        visible={logModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setLogModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setLogModalOpen(false)}
          />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Log Vital Reading</Text>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 7, paddingVertical: 6 }}
            >
              {LOG_KINDS.map((k) => {
                const active = logKind === k.id;
                return (
                  <TouchableOpacity
                    key={k.id}
                    style={[styles.kindChip, active && styles.kindChipActive]}
                    onPress={() => setLogKind(k.id)}
                  >
                    <Text style={[styles.kindChipText, active && styles.kindChipTextActive]}>
                      {k.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                value={val1}
                onChangeText={setVal1}
                placeholder={activeKindMeta.placeholder}
                placeholderTextColor={theme.textMuted}
                keyboardType="decimal-pad"
                autoFocus
              />
              {activeKindMeta.placeholder2 && (
                <TextInput
                  style={styles.input}
                  value={val2}
                  onChangeText={setVal2}
                  placeholder={activeKindMeta.placeholder2}
                  placeholderTextColor={theme.textMuted}
                  keyboardType="decimal-pad"
                />
              )}
            </View>

            <TouchableOpacity style={styles.saveBtn} onPress={() => void handleSaveLog()}>
              <Text style={styles.saveBtnText}>Save {activeKindMeta.label}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    container: { paddingHorizontal: 16, paddingBottom: 40, gap: 12 },
    syncBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      borderRadius: 18,
      borderWidth: 1,
      paddingHorizontal: 13,
      paddingVertical: 11,
    },
    syncIconWrap: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    syncTitle: { fontSize: 13, fontWeight: '800', color: theme.textPrimary },
    syncSub: { fontSize: 11, color: theme.textSecondary, marginTop: 1 },
    syncRefreshBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroCard: {
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 24,
      padding: 16,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
      shadowColor: theme.ambientGlow ?? theme.primarySoft,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: theme.isDark ? 0.45 : 0.85,
      shadowRadius: 14,
      elevation: theme.isDark ? 3 : 2,
    },
    heroRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    pulseCircle: {
      width: 60,
      height: 60,
      borderRadius: 30,
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroLabel: { fontSize: 10.5, fontWeight: '800', color: theme.textMuted, letterSpacing: 0.9 },
    bigValueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: 1 },
    bigValue: { fontSize: 30, fontWeight: '900', color: theme.textPrimary },
    bigUnit: { fontSize: 13, fontWeight: '700', color: theme.textSecondary },
    heroMeta: { fontSize: 11.5, color: theme.textSecondary, marginTop: 2 },
    statusPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
    statusPillText: { fontSize: 11, fontWeight: '800' },
    twoColRow: { flexDirection: 'row', gap: 10 },
    halfCard: {
      flex: 1,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 22,
      padding: 14,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 4,
    },
    halfTopRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    halfLabel: { fontSize: 12, fontWeight: '800', color: theme.textSecondary },
    midValueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 3, marginTop: 4 },
    midValue: { fontSize: 26, fontWeight: '900' },
    midUnit: { fontSize: 12, fontWeight: '700', color: theme.textMuted },
    halfBadge: { fontSize: 11, fontWeight: '700' },
    sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
    sectionTitle: { fontSize: 13.5, fontWeight: '900', color: theme.textPrimary },
    logCtaPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 11,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: theme.primarySoft,
      borderWidth: 1,
      borderColor: theme.primaryGlow,
    },
    logCtaText: { fontSize: 11.5, fontWeight: '800', color: theme.primary },
    miniCard: {
      flex: 1,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 20,
      padding: 13,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 3,
    },
    miniLabel: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary, marginTop: 2 },
    miniValue: { fontSize: 20, fontWeight: '900', color: theme.textPrimary },
    miniUnit: { fontSize: 10.5, fontWeight: '700', color: theme.textMuted },
    linksRow: { flexDirection: 'row', gap: 8 },
    linkCard: {
      flex: 1,
      alignItems: 'center',
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 18,
      paddingVertical: 12,
      paddingHorizontal: 6,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 2,
    },
    linkEmoji: { fontSize: 20 },
    linkTitle: { fontSize: 12, fontWeight: '800', color: theme.textPrimary },
    linkSub: { fontSize: 10, color: theme.textMuted },
    modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
    sheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 28,
      gap: 12,
    },
    handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: theme.cardBorder },
    sheetTitle: { fontSize: 18, fontWeight: '900', color: theme.textPrimary },
    kindChip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    kindChipActive: { backgroundColor: theme.primarySoft, borderColor: theme.primary },
    kindChipText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
    kindChipTextActive: { color: theme.primary, fontWeight: '800' },
    inputRow: { flexDirection: 'row', gap: 10 },
    input: {
      flex: 1,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 15,
      fontWeight: '700',
      color: theme.textPrimary,
    },
    saveBtn: {
      backgroundColor: theme.primary,
      borderRadius: 16,
      paddingVertical: 14,
      alignItems: 'center',
    },
    saveBtnText: { fontSize: 14.5, fontWeight: '900', color: theme.primaryText },
  });
