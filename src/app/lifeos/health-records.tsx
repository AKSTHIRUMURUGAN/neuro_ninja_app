import React, { useEffect, useMemo, useState } from 'react';
import { LifeOSMascotChatFab } from '../../components/lifeos/LifeOSMascotChatFab';
import {
  Alert,
  Linking,
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { CozyScreenBackdrop } from '../../components/ui/CozyScreenBackdrop';
import { useNinjaBack } from '../../hooks/use-ninja-back';
import {
  deleteAllVitalsData,
  deleteHealthVaultItem,
  exportHealthSummaryText,
  getHealthVaultItems,
  getPersonalHealthTimeline,
  getPreventiveReminders,
  saveHealthVaultItem,
  savePreventiveReminder,
} from '../../services/health/vitals-service';
import type {
  HealthRecordKind,
  HealthRecordVaultItem,
  PreventiveReminder,
} from '../../services/health/vitals-types';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

type VaultTab = 'records' | 'care_team' | 'timeline';

const RECORD_KINDS: { id: HealthRecordKind; label: string; color: string; isContact?: boolean }[] = [
  { id: 'lab_report', label: 'Lab Report', color: '#38BDF8' },
  { id: 'prescription', label: 'Prescription', color: '#8B5CF6' },
  { id: 'vaccination', label: 'Vaccination', color: '#10B981' },
  { id: 'allergy', label: 'Allergy', color: '#EF4444' },
  { id: 'doctor', label: 'Doctor Contact', color: '#0EA5E9', isContact: true },
  { id: 'emergency_contact', label: 'Emergency', color: '#F43F5E', isContact: true },
];

export default function HealthRecordsVaultScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { handleSmartBack } = useNinjaBack({ fallbackRoute: '/(tabs)/lifeos' });

  const [tab, setTab] = useState<VaultTab>('records');
  const [records, setRecords] = useState<HealthRecordVaultItem[]>([]);
  const [preventive, setPreventive] = useState<PreventiveReminder[]>([]);
  const [timeline, setTimeline] = useState<
    { id: string; date: string; kind: string; title: string; detail: string }[]
  >([]);

  const [showAddModal, setShowAddModal] = useState(false);
  const [recKind, setRecKind] = useState<HealthRecordKind>('lab_report');
  const [recTitle, setRecTitle] = useState('');
  const [recSubtitle, setRecSubtitle] = useState('');
  const [recUri, setRecUri] = useState('');

  const refresh = async () => {
    const [r, p, tl] = await Promise.all([
      getHealthVaultItems(),
      getPreventiveReminders(),
      getPersonalHealthTimeline(),
    ]);
    setRecords(r);
    setPreventive(p);
    setTimeline(tl);
  };

  useEffect(() => {
    const t = setTimeout(() => {
      void refresh();
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const docRecords = useMemo(
    () => records.filter((r) => r.kind !== 'doctor' && r.kind !== 'emergency_contact'),
    [records]
  );
  const contactRecords = useMemo(
    () => records.filter((r) => r.kind === 'doctor' || r.kind === 'emergency_contact'),
    [records]
  );

  const handleSaveRecord = async () => {
    if (!recTitle.trim()) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await saveHealthVaultItem({
      kind: recKind,
      title: recTitle.trim(),
      subtitle: recSubtitle.trim() || undefined,
      attachmentUri: recUri.trim() || undefined,
    });
    setRecTitle('');
    setRecSubtitle('');
    setRecUri('');
    setShowAddModal(false);
    await refresh();
  };

  const handleExport = async () => {
    const text = await exportHealthSummaryText();
    await Share.share({ message: text, title: 'Health Record Summary' });
  };

  const openAddFor = (kind: HealthRecordKind) => {
    setRecKind(kind);
    setRecTitle('');
    setRecSubtitle('');
    setRecUri('');
    setShowAddModal(true);
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <CozyScreenBackdrop moduleColor="#8B5CF6" />

      <View style={styles.header}>
        <TouchableOpacity style={styles.iconBtn} onPress={handleSmartBack}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Health Record Vault</Text>
          <Text style={styles.sub}>Labs · Prescriptions · Care Team</Text>
        </View>
        <TouchableOpacity style={styles.iconBtn} onPress={() => void handleExport()}>
          <Ionicons name="share-outline" size={19} color={theme.primary} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => openAddFor(tab === 'care_team' ? 'doctor' : 'lab_report')}
        >
          <Ionicons name="add" size={20} color={theme.primaryText} />
        </TouchableOpacity>
      </View>

      {/* Cozy 3-Tab Pill Bar */}
      <View style={styles.tabRow}>
        {(
          [
            { id: 'records', label: `Records (${docRecords.length})` },
            { id: 'care_team', label: `Care Team (${contactRecords.length})` },
            { id: 'timeline', label: 'Timeline' },
          ] as { id: VaultTab; label: string }[]
        ).map((t) => {
          const active = tab === t.id;
          return (
            <TouchableOpacity
              key={t.id}
              style={[styles.tabPill, active && styles.tabPillActive]}
              onPress={() => {
                void Haptics.selectionAsync();
                setTab(t.id);
              }}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {tab === 'records' && (
          <>
            <TouchableOpacity
              style={styles.medBanner}
              onPress={() => router.push('/lifeos/medicine' as any)}
            >
              <Text style={{ fontSize: 18 }}>💊</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.medBannerTitle}>Daily Medicines &amp; Refills</Text>
                <Text style={styles.medBannerSub}>Manage doses in your dedicated Medicine Hub</Text>
              </View>
              <Ionicons name="chevron-forward" size={17} color={theme.textMuted} />
            </TouchableOpacity>

            {docRecords.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="folder-open-outline" size={34} color={theme.textMuted} />
                <Text style={styles.emptyTitle}>No medical records saved</Text>
                <Text style={styles.emptySub}>
                  Store lab reports, prescriptions, vaccinations, and allergies privately on your device.
                </Text>
              </View>
            ) : (
              docRecords.map((r) => {
                const meta = RECORD_KINDS.find((k) => k.id === r.kind) ?? RECORD_KINDS[0];
                return (
                  <View key={r.id} style={styles.recordCard}>
                    <View
                      style={[
                        styles.kindPill,
                        { backgroundColor: hexToRgba(meta.color, theme.isDark ? 0.16 : 0.12) },
                      ]}
                    >
                      <Text style={[styles.kindPillText, { color: meta.color }]}>
                        {meta.label}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.recordTitle}>{r.title}</Text>
                      {r.subtitle ? <Text style={styles.recordSub}>{r.subtitle}</Text> : null}
                      {r.attachmentUri ? (
                        <Text style={styles.recordAttach} numberOfLines={1}>
                          📎 {r.attachmentUri}
                        </Text>
                      ) : null}
                    </View>
                    <TouchableOpacity
                      hitSlop={8}
                      onPress={() => {
                        void deleteHealthVaultItem(r.id).then(refresh);
                      }}
                    >
                      <Ionicons name="trash-outline" size={17} color={theme.danger} />
                    </TouchableOpacity>
                  </View>
                );
              })
            )}
          </>
        )}

        {tab === 'care_team' && (
          <>
            <Text style={styles.sectionTitle}>Doctors &amp; Emergency Contacts</Text>
            {contactRecords.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="call-outline" size={32} color={theme.textMuted} />
                <Text style={styles.emptyTitle}>No contacts added</Text>
                <Text style={styles.emptySub}>
                  Add your primary doctor or emergency contact for 1-tap calling.
                </Text>
              </View>
            ) : (
              contactRecords.map((c) => {
                const isPhone = c.subtitle && /^[+\d\s()-]{6,}$/.test(c.subtitle.trim());
                return (
                  <View key={c.id} style={styles.recordCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.recordTitle}>{c.title}</Text>
                      <Text style={styles.recordSub}>
                        {c.kind === 'emergency_contact' ? 'Emergency' : 'Doctor'}
                        {c.subtitle ? ` · ${c.subtitle}` : ''}
                      </Text>
                    </View>
                    {isPhone && (
                      <TouchableOpacity
                        style={styles.callBtn}
                        onPress={() => void Linking.openURL(`tel:${c.subtitle!.trim()}`)}
                      >
                        <Ionicons name="call" size={16} color={theme.primaryText} />
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      hitSlop={8}
                      onPress={() => {
                        void deleteHealthVaultItem(c.id).then(refresh);
                      }}
                    >
                      <Ionicons name="trash-outline" size={17} color={theme.danger} />
                    </TouchableOpacity>
                  </View>
                );
              })
            )}

            <Text style={[styles.sectionTitle, { marginTop: 8 }]}>Preventive Checkups</Text>
            {preventive.map((p) => (
              <View key={p.id} style={styles.recordCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.recordTitle}>{p.title}</Text>
                  <Text style={styles.recordSub}>
                    Every {p.cadenceDays} days · Next: {p.nextDueDate}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.donePill}
                  onPress={async () => {
                    const next = new Date();
                    next.setDate(next.getDate() + p.cadenceDays);
                    await savePreventiveReminder({
                      ...p,
                      nextDueDate: next.toISOString().split('T')[0],
                    });
                    await refresh();
                  }}
                >
                  <Text style={styles.donePillText}>Mark Done</Text>
                </TouchableOpacity>
              </View>
            ))}
          </>
        )}

        {tab === 'timeline' && (
          <>
            <Text style={styles.sectionTitle}>Health Timeline ({timeline.length})</Text>
            {timeline.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="time-outline" size={32} color={theme.textMuted} />
                <Text style={styles.emptyTitle}>Timeline is empty</Text>
                <Text style={styles.emptySub}>Your saved records, vitals, and workouts appear here.</Text>
              </View>
            ) : (
              timeline.slice(0, 40).map((t) => (
                <View key={t.id} style={styles.recordCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.recordTitle}>{t.title}</Text>
                    <Text style={styles.recordSub}>
                      {t.date} · {t.detail}
                    </Text>
                  </View>
                </View>
              ))
            )}

            <TouchableOpacity
              style={styles.dangerBtn}
              onPress={() =>
                Alert.alert(
                  'Wipe Health Vault Data?',
                  'This deletes all local vitals, workouts, and health vault records.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Wipe All',
                      style: 'destructive',
                      onPress: () => void deleteAllVitalsData().then(refresh),
                    },
                  ]
                )
              }
            >
              <Ionicons name="warning-outline" size={16} color={theme.danger} />
              <Text style={styles.dangerBtnText}>Wipe All Local Health Data</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>

      {/* Add Record / Contact Modal */}
      <Modal
        visible={showAddModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowAddModal(false)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setShowAddModal(false)}
          />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Add to Health Vault</Text>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 7, paddingVertical: 4 }}
            >
              {RECORD_KINDS.map((k) => {
                const active = recKind === k.id;
                return (
                  <TouchableOpacity
                    key={k.id}
                    style={[styles.tabPill, active && styles.tabPillActive]}
                    onPress={() => setRecKind(k.id)}
                  >
                    <Text style={[styles.tabText, active && styles.tabTextActive]}>
                      {k.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <TextInput
              style={styles.input}
              placeholder="Title (e.g. Blood Panel, Dr. Sharma)"
              placeholderTextColor={theme.textMuted}
              value={recTitle}
              onChangeText={setRecTitle}
              autoFocus
            />
            <TextInput
              style={styles.input}
              placeholder={
                recKind === 'doctor' || recKind === 'emergency_contact'
                  ? 'Phone number'
                  : 'Notes / hospital / result summary'
              }
              placeholderTextColor={theme.textMuted}
              value={recSubtitle}
              onChangeText={setRecSubtitle}
            />
            <TextInput
              style={styles.input}
              placeholder="Attachment link or filename (optional)"
              placeholderTextColor={theme.textMuted}
              value={recUri}
              onChangeText={setRecUri}
            />

            <TouchableOpacity style={styles.saveBtn} onPress={() => void handleSaveRecord()}>
              <Text style={styles.saveBtnText}>Save to Vault</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <LifeOSMascotChatFab buddy="uyir" domain="Health Records" />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    iconBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: { fontSize: 18, fontWeight: '900', color: theme.textPrimary },
    sub: { fontSize: 11.5, color: theme.textSecondary },
    tabRow: {
      flexDirection: 'row',
      gap: 8,
      paddingHorizontal: 16,
      paddingBottom: 12,
    },
    tabPill: {
      paddingHorizontal: 13,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: theme.glassSurface ?? theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    tabPillActive: {
      backgroundColor: theme.primarySoft,
      borderColor: theme.primary,
    },
    tabText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
    tabTextActive: { color: theme.primary, fontWeight: '800' },
    scroll: { paddingHorizontal: 16, paddingBottom: 40, gap: 10 },
    medBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 18,
      padding: 13,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    medBannerTitle: { fontSize: 13.5, fontWeight: '800', color: theme.textPrimary },
    medBannerSub: { fontSize: 11, color: theme.textSecondary, marginTop: 1 },
    sectionTitle: { fontSize: 13.5, fontWeight: '900', color: theme.textPrimary },
    emptyCard: {
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 22,
      padding: 28,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      gap: 6,
    },
    emptyTitle: { fontSize: 15, fontWeight: '800', color: theme.textPrimary },
    emptySub: { fontSize: 12, color: theme.textMuted, textAlign: 'center', lineHeight: 17 },
    recordCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 18,
      padding: 13,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    kindPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
    kindPillText: { fontSize: 10, fontWeight: '800' },
    recordTitle: { fontSize: 14, fontWeight: '800', color: theme.textPrimary },
    recordSub: { fontSize: 11.5, color: theme.textSecondary, marginTop: 2 },
    recordAttach: { fontSize: 11, color: theme.primary, marginTop: 2 },
    callBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    donePill: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.primarySoft,
      borderWidth: 1,
      borderColor: theme.primaryGlow,
    },
    donePillText: { fontSize: 11, fontWeight: '800', color: theme.primary },
    dangerBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 12,
      borderRadius: 16,
      marginTop: 12,
      backgroundColor: hexToRgba(theme.danger, 0.1),
      borderWidth: 1,
      borderColor: hexToRgba(theme.danger, 0.3),
    },
    dangerBtnText: { fontSize: 12.5, fontWeight: '800', color: theme.danger },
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
      gap: 10,
    },
    handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: theme.cardBorder },
    sheetTitle: { fontSize: 18, fontWeight: '900', color: theme.textPrimary },
    input: {
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 14,
      color: theme.textPrimary,
    },
    saveBtn: {
      backgroundColor: theme.primary,
      borderRadius: 16,
      paddingVertical: 14,
      alignItems: 'center',
      marginTop: 4,
    },
    saveBtnText: { fontSize: 14.5, fontWeight: '900', color: theme.primaryText },
  });
