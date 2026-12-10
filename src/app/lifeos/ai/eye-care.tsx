import React, { useEffect, useState } from 'react';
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
  EYE_TINT_PRESETS,
  getEyeProtectionConfig,
  logEyeBreakCompleted,
  saveEyeProtectionConfig,
  type EyeProtectionConfig,
} from '../../../services/health/eye-protection-service';

export default function EyeProtectionScreen() {
  const { handleSmartBack } = useNinjaBack({ fallbackRoute: '/lifeos/ai' });
  const [config, setConfig] = useState<EyeProtectionConfig | null>(null);

  useEffect(() => {
    void getEyeProtectionConfig().then(setConfig);
  }, []);

  const update = async (patch: Partial<EyeProtectionConfig>) => {
    const next = await saveEyeProtectionConfig(patch);
    setConfig(next);
  };

  const handleLogBreak = async () => {
    const next = await logEyeBreakCompleted();
    setConfig(next);
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.iconBtn} onPress={handleSmartBack}>
          <Ionicons name="arrow-back" size={20} color="#F8FAFC" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Eye Protection &amp; Screen Comfort</Text>
          <Text style={styles.sub}>Warm Filter • Reading Mode • 20-20-20 Break Reminders</Text>
        </View>
      </View>

      {config && (
        <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          <View style={styles.card}>
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>Warm Blue-Light Filter</Text>
                <Text style={styles.cardSub}>Softens harsh blue glare during long sessions</Text>
              </View>
              <Switch
                value={config.warmFilterEnabled}
                onValueChange={(v) => void update({ warmFilterEnabled: v })}
                trackColor={{ true: '#F59E0B' }}
              />
            </View>

            <Text style={styles.label}>COLOR TINT SETTER</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {EYE_TINT_PRESETS.map((tint) => {
                const active = (config.colorHex || '#DA7C22').toUpperCase() === tint.hex;
                return (
                  <TouchableOpacity
                    key={tint.id}
                    style={[
                      styles.pctChip,
                      { flex: 0, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 6 },
                      active && styles.pctChipActive,
                    ]}
                    onPress={() => void update({ colorHex: tint.hex, warmFilterEnabled: true })}
                  >
                    <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: tint.hex, borderWidth: 1, borderColor: '#FFF' }} />
                    <Text style={styles.pctText}>{tint.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={styles.label}>OPACITY SLIDER: {config.warmIntensity}%</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity
                  style={[styles.pctChip, { flex: 0, paddingHorizontal: 12 }]}
                  onPress={() => void update({ warmIntensity: Math.max(5, config.warmIntensity - 5) })}
                >
                  <Text style={styles.pctText}>-5%</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.pctChip, { flex: 0, paddingHorizontal: 12 }]}
                  onPress={() => void update({ warmIntensity: Math.min(85, config.warmIntensity + 5) })}
                >
                  <Text style={styles.pctText}>+5%</Text>
                </TouchableOpacity>
              </View>
            </View>
            <View style={styles.intensityRow}>
              {[10, 25, 40, 55, 70, 85].map((pct) => (
                <TouchableOpacity
                  key={pct}
                  style={[styles.pctChip, config.warmIntensity === pct && styles.pctChipActive]}
                  onPress={() => void update({ warmIntensity: pct })}
                >
                  <Text style={styles.pctText}>{pct}%</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.card}>
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>Reading Comfort Mode</Text>
                <Text style={styles.cardSub}>Calmer contrast for study &amp; notes</Text>
              </View>
              <Switch
                value={config.readingModeEnabled}
                onValueChange={(v) => void update({ readingModeEnabled: v })}
                trackColor={{ true: '#10B981' }}
              />
            </View>

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>Night Schedule ({config.nightStart} – {config.nightEnd})</Text>
                <Text style={styles.cardSub}>Auto-enable warm eye care before sleep</Text>
              </View>
              <Switch
                value={config.nightScheduleEnabled}
                onValueChange={(v) => void update({ nightScheduleEnabled: v })}
                trackColor={{ true: '#10B981' }}
              />
            </View>

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>20-20-20 Break Reminders</Text>
                <Text style={styles.cardSub}>Every 20 mins, look 20 ft away for 20 sec</Text>
              </View>
              <Switch
                value={config.breakReminder202020}
                onValueChange={(v) => void update({ breakReminder202020: v })}
                trackColor={{ true: '#10B981' }}
              />
            </View>
          </View>

          <TouchableOpacity style={styles.breakBtn} onPress={() => void handleLogBreak()}>
            <Ionicons name="eye-outline" size={18} color="#070A11" />
            <Text style={styles.breakBtnText}>I Took a 20-Second Eye Break</Text>
          </TouchableOpacity>
          {config.lastBreakAt && (
            <Text style={styles.lastBreak}>
              Last break logged: {new Date(config.lastBreakAt).toLocaleTimeString()}
            </Text>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#070A11' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: '#F8FAFC', fontSize: 16, fontWeight: '800' },
  sub: { color: '#94A3B8', fontSize: 11, marginTop: 2 },
  body: { padding: 16, gap: 12 },
  card: {
    backgroundColor: '#111827',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 12,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardTitle: { color: '#F8FAFC', fontSize: 14, fontWeight: '800' },
  cardSub: { color: '#94A3B8', fontSize: 12, marginTop: 2 },
  label: { color: '#94A3B8', fontSize: 11, fontWeight: '800', letterSpacing: 0.7 },
  intensityRow: { flexDirection: 'row', gap: 8 },
  pctChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#0B1220',
    borderWidth: 1,
    borderColor: '#1E293B',
    alignItems: 'center',
  },
  pctChipActive: { borderColor: '#F59E0B', backgroundColor: '#451A03' },
  pctText: { color: '#F8FAFC', fontSize: 12, fontWeight: '700' },
  breakBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#10B981',
    borderRadius: 12,
    paddingVertical: 14,
  },
  breakBtnText: { color: '#070A11', fontSize: 14, fontWeight: '800' },
  lastBreak: { color: '#94A3B8', fontSize: 12, textAlign: 'center' },
});
