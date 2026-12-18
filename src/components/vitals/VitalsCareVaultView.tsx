import React, { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  deleteAllVitalsData,
  deleteHealthVaultItem,
  deleteMedication,
  exportHealthSummaryText,
  getHealthVaultItems,
  getMedications,
  getPersonalHealthTimeline,
  getPreventiveReminders,
  logMedicationStatus,
  saveHealthVaultItem,
  saveMedication,
  savePreventiveReminder,
  scheduleMedicationNotification,
} from '../../services/health/vitals-service';
import type {
  HealthRecordKind,
  HealthRecordVaultItem,
  MedicationItem,
  PreventiveReminder,
} from '../../services/health/vitals-types';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

const RECORD_KINDS: { id: HealthRecordKind; label: string }[] = [
  { id: 'lab_report', label: 'Lab Report' },
  { id: 'prescription', label: 'Prescription' },
  { id: 'vaccination', label: 'Vaccination' },
  { id: 'allergy', label: 'Allergy' },
  { id: 'doctor', label: 'Doctor Contact' },
  { id: 'emergency_contact', label: 'Emergency Contact' },
];

export function VitalsCareVaultView() {
  const styles = useThemedStyles(createStyles);
  const [meds, setMeds] = useState<MedicationItem[]>([]);
  const [records, setRecords] = useState<HealthRecordVaultItem[]>([]);
  const [preventive, setPreventive] = useState<PreventiveReminder[]>([]);
  const [timeline, setTimeline] = useState<{ id: string; date: string; kind: string; title: string; detail: string }[]>([]);

  const [showMedModal, setShowMedModal] = useState(false);
  const [medName, setMedName] = useState('');
  const [medDosage, setMedDosage] = useState('');
  const [medTime, setMedTime] = useState('08:00');
  const [medRefill, setMedRefill] = useState('');
  const [medExpiry, setMedExpiry] = useState('');
  const [medKind, setMedKind] = useState<'medicine' | 'supplement'>('medicine');

  const [showRecModal, setShowRecModal] = useState(false);
  const [recKind, setRecKind] = useState<HealthRecordKind>('lab_report');
  const [recTitle, setRecTitle] = useState('');
  const [recSubtitle, setRecSubtitle] = useState('');
  const [recUri, setRecUri] = useState('');

  const refresh = async () => {
    const [m, r, p, tl] = await Promise.all([
      getMedications(),
      getHealthVaultItems(),
      getPreventiveReminders(),
      getPersonalHealthTimeline(),
    ]);
    setMeds(m);
    setRecords(r);
    setPreventive(p);
    setTimeline(tl);
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      const [m, r, p, tl] = await Promise.all([
        getMedications(),
        getHealthVaultItems(),
        getPreventiveReminders(),
        getPersonalHealthTimeline(),
      ]);
      if (!active) return;
      setMeds(m);
      setRecords(r);
      setPreventive(p);
      setTimeline(tl);
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleSaveMed = async () => {
    if (!medName.trim()) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await saveMedication({
      name: medName.trim(),
      dosage: medDosage.trim() || '1 dose',
      scheduleTime: medTime.trim() || '08:00',
      refillDate: medRefill.trim() || undefined,
      expiryDate: medExpiry.trim() || undefined,
      kind: medKind,
    });
    await scheduleMedicationNotification(medName.trim(), medDosage.trim() || '1 dose', medTime.trim() || '08:00');
    setMedName('');
    setMedDosage('');
    setMedRefill('');
    setMedExpiry('');
    setShowMedModal(false);
    await refresh();
  };

  const handleSaveRec = async () => {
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
    setShowRecModal(false);
    await refresh();
  };

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.container}>
      {/* Medications & Supplements */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>MEDICATIONS &amp; SUPPLEMENTS ({meds.length})</Text>
          <TouchableOpacity onPress={() => setShowMedModal(true)}>
            <Text style={styles.linkText}>+ Add</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.disclaimer}>
          User-entered schedule only — always follow your doctor or pharmacist for dosages.
        </Text>
        {meds.length === 0 ? (
          <Text style={styles.emptyText}>No medicines or supplements scheduled yet.</Text>
        ) : (
          meds.map((m) => (
            <View key={m.id} style={styles.itemBox}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>
                    {m.name} ({m.dosage})
                  </Text>
                  <Text style={styles.itemSub}>
                    {m.kind.toUpperCase()} • {m.scheduleTime} • Status: {(m.todayStatus || 'pending').toUpperCase()}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => void deleteMedication(m.id).then(() => refresh())}>
                  <Ionicons name="trash-outline" size={16} color="#64748B" />
                </TouchableOpacity>
              </View>
              <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
                {(['taken', 'skipped', 'snoozed'] as const).map((st) => (
                  <TouchableOpacity
                    key={st}
                    style={[styles.statusBtn, m.todayStatus === st && styles.statusBtnActive]}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      void logMedicationStatus(m.id, st).then(() => refresh());
                    }}
                  >
                    <Text style={[styles.statusText, m.todayStatus === st && { color: '#10B981' }]}>
                      {st.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ))
        )}
      </View>

      {/* Private Health Records Vault */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>PRIVATE HEALTH RECORDS VAULT ({records.length})</Text>
          <TouchableOpacity onPress={() => setShowRecModal(true)}>
            <Text style={styles.linkText}>+ Add Record</Text>
          </TouchableOpacity>
        </View>
        {records.length === 0 ? (
          <Text style={styles.emptyText}>
            Store lab reports, prescriptions, vaccinations, allergies, doctor &amp; emergency contacts locally.
          </Text>
        ) : (
          records.map((r) => (
            <View key={r.id} style={styles.itemBox}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{r.title}</Text>
                  <Text style={styles.itemSub}>
                    {r.kind.replace('_', ' ').toUpperCase()}
                    {r.subtitle ? ` • ${r.subtitle}` : ''}
                    {r.attachmentUri ? ' • Doc Attached' : ''}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => void deleteHealthVaultItem(r.id).then(() => refresh())}>
                  <Ionicons name="trash-outline" size={16} color="#64748B" />
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </View>

      {/* Preventive Health & Everyday Care */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>PREVENTIVE CARE &amp; BREAKS ({preventive.length})</Text>
          <TouchableOpacity
            onPress={() => {
              void savePreventiveReminder({
                kind: 'posture',
                title: 'Posture & Movement Break',
                cadenceDays: 1,
              }).then(() => refresh());
            }}
          >
            <Text style={styles.linkText}>+ Posture Break</Text>
          </TouchableOpacity>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
          {([
            { kind: 'posture', title: 'Posture Break', days: 1 },
            { kind: 'dental', title: 'Dental Checkup', days: 180 },
            { kind: 'eye', title: 'Eye Checkup', days: 365 },
            { kind: 'skincare', title: 'Skin Care Routine', days: 1 },
          ] as const).map((pr) => (
            <TouchableOpacity
              key={pr.title}
              style={styles.chip}
              onPress={() => void savePreventiveReminder({ kind: pr.kind, title: pr.title, cadenceDays: pr.days }).then(() => refresh())}
            >
              <Text style={styles.chipText}>+ {pr.title}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {preventive.length === 0 ? (
          <Text style={styles.emptyText}>
            Add posture/ergonomic breaks or dental, eye &amp; annual screening reminders.
          </Text>
        ) : (
          preventive.map((p) => (
            <Text key={p.id} style={styles.itemSub}>
              • {p.title} (Every {p.cadenceDays}d • Next: {p.nextDueDate})
            </Text>
          ))
        )}
      </View>

      {/* Personal Health Timeline */}
      {timeline.length > 0 && (
        <View style={styles.card}>
          <Text style={[styles.cardTitle, { marginBottom: 6 }]}>PERSONAL HEALTH TIMELINE ({timeline.length})</Text>
          {timeline.slice(0, 8).map((ev) => (
            <Text key={ev.id} style={styles.itemSub}>
              • {ev.date} [{ev.kind}] {ev.title} — {ev.detail}
            </Text>
          ))}
        </View>
      )}

      {/* Privacy & Data Controls */}
      <View style={styles.card}>
        <Text style={[styles.cardTitle, { marginBottom: 8 }]}>HEALTH PRIVACY &amp; DATA CONTROLS</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TouchableOpacity
            style={[styles.cancelBtn, { backgroundColor: '#070A11', borderWidth: 1, borderColor: '#1E293B' }]}
            onPress={() => void exportHealthSummaryText().then((txt) => Share.share({ message: txt }))}
          >
            <Text style={{ color: '#38BDF8', fontWeight: '800', fontSize: 12 }}>Export Summary</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.cancelBtn, { backgroundColor: 'rgba(244,63,94,0.12)', borderWidth: 1, borderColor: 'rgba(244,63,94,0.35)' }]}
            onPress={() => {
              Alert.alert('Delete All Vitals Data?', 'This permanently erases local workouts, steps, vitals, meds, and health vault records.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Delete All', style: 'destructive', onPress: () => void deleteAllVitalsData().then(() => refresh()) },
              ]);
            }}
          >
            <Text style={{ color: '#F43F5E', fontWeight: '800', fontSize: 12 }}>Delete Health Data</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Add Medication Modal */}
      <Modal visible={showMedModal} transparent animationType="slide" onRequestClose={() => setShowMedModal(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.modalTitle}>Add Medicine / Supplement</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
              {(['medicine', 'supplement'] as const).map((k) => (
                <TouchableOpacity
                  key={k}
                  style={[styles.chip, medKind === k && styles.chipActive]}
                  onPress={() => setMedKind(k)}
                >
                  <Text style={[styles.chipText, medKind === k && { color: '#10B981' }]}>{k.toUpperCase()}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.input}
              placeholder="Name (e.g. Vitamin D3)"
              placeholderTextColor="#475569"
              value={medName}
              onChangeText={setMedName}
            />
            <TextInput
              style={styles.input}
              placeholder="Dosage (e.g. 1 capsule after lunch)"
              placeholderTextColor="#475569"
              value={medDosage}
              onChangeText={setMedDosage}
            />
            <TextInput
              style={styles.input}
              placeholder="Time (HH:MM)"
              placeholderTextColor="#475569"
              value={medTime}
              onChangeText={setMedTime}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Refill Date (YYYY-MM-DD)"
                placeholderTextColor="#475569"
                value={medRefill}
                onChangeText={setMedRefill}
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Expiry Date (YYYY-MM-DD)"
                placeholderTextColor="#475569"
                value={medExpiry}
                onChangeText={setMedExpiry}
              />
            </View>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowMedModal(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSaveMed}>
                <Text style={styles.saveText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add Health Record Modal */}
      <Modal visible={showRecModal} transparent animationType="slide" onRequestClose={() => setShowRecModal(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.modalTitle}>Add Health Record</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
              {RECORD_KINDS.map((k) => (
                <TouchableOpacity
                  key={k.id}
                  style={[styles.chip, recKind === k.id && styles.chipActive]}
                  onPress={() => setRecKind(k.id)}
                >
                  <Text style={[styles.chipText, recKind === k.id && { color: '#10B981' }]}>{k.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.input}
              placeholder="Title (e.g. CBC Blood Test, Dr. Sharma)"
              placeholderTextColor="#475569"
              value={recTitle}
              onChangeText={setRecTitle}
            />
            <TextInput
              style={styles.input}
              placeholder="Details / Phone / Lab Name"
              placeholderTextColor="#475569"
              value={recSubtitle}
              onChangeText={setRecSubtitle}
            />
            <TextInput
              style={styles.input}
              placeholder="Document / File URI (optional)"
              placeholderTextColor="#475569"
              value={recUri}
              onChangeText={setRecUri}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowRecModal(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSaveRec}>
                <Text style={styles.saveText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: { padding: 16, paddingBottom: 40, gap: 12 },
  card: { backgroundColor: theme.surfaceElevated, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: theme.cardBorder },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  cardTitle: { color: theme.textSecondary, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.6 },
  linkText: { color: theme.info, fontSize: 12, fontWeight: '800' },
  disclaimer: { color: theme.textMuted, fontSize: 11, marginBottom: 8, lineHeight: 15 },
  emptyText: { color: theme.textMuted, fontSize: 12, lineHeight: 17 },
  itemBox: { backgroundColor: theme.bg, borderRadius: 12, padding: 10, marginTop: 8, borderWidth: 1, borderColor: theme.cardBorder },
  itemTitle: { color: theme.textPrimary, fontSize: 13, fontWeight: '700' },
  itemSub: { color: theme.textSecondary, fontSize: 11, marginTop: 2 },
  statusBtn: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: theme.surfaceElevated, borderWidth: 1, borderColor: theme.cardBorder },
  statusBtnActive: { borderColor: theme.primary, backgroundColor: 'rgba(16,185,129,0.16)' },
  statusText: { color: theme.textMuted, fontSize: 10, fontWeight: '800' },
  backdrop: { flex: 1, backgroundColor: 'rgba(2,6,23,0.8)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: theme.surfaceElevated, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20 },
  modalTitle: { color: theme.textPrimary, fontSize: 16, fontWeight: '800', marginBottom: 10 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.cardBorder },
  chipActive: { borderColor: theme.primary, backgroundColor: 'rgba(16,185,129,0.16)' },
  chipText: { color: theme.textSecondary, fontSize: 11, fontWeight: '700' },
  input: {
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: theme.textPrimary,
    fontSize: 14,
    marginTop: 8,
  },
  cancelBtn: { flex: 1, borderRadius: 12, paddingVertical: 12, alignItems: 'center', backgroundColor: theme.cardBorder },
  cancelText: { color: theme.textSecondary, fontWeight: '700' },
  saveBtn: { flex: 1, borderRadius: 12, paddingVertical: 12, alignItems: 'center', backgroundColor: theme.primary },
  saveText: { color: theme.bg, fontWeight: '800' },
});
