import React, { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Share,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as LocalAuthentication from 'expo-local-authentication';
import { Ionicons } from '@expo/vector-icons';
import { womensHealthEngine } from '../../services/body/womens-health-engine';
import { useNinjaTheme } from '../../context/theme-context';
import { getCyclePalette } from './cycle-theme';

const PREFS_KEY = '@neuroninja_cycle_prefs_v1';

interface CyclePrefs {
  dailyReminder: boolean;
  periodReminder: boolean;
  biometricLock: boolean;
}

interface CycleSettingsSheetProps {
  visible: boolean;
  onClose: () => void;
  onEndPeriodToday: () => void;
}

export function CycleSettingsSheet({
  visible,
  onClose,
  onEndPeriodToday,
}: CycleSettingsSheetProps) {
  const { theme } = useNinjaTheme();
  const c = getCyclePalette(theme);
  const [prefs, setPrefs] = useState<CyclePrefs>({
    dailyReminder: false,
    periodReminder: true,
    biometricLock: false,
  });

  useEffect(() => {
    if (!visible) return;
    void AsyncStorage.getItem(PREFS_KEY).then((raw) => {
      if (!raw) return;
      try {
        setPrefs(JSON.parse(raw) as CyclePrefs);
      } catch {
        // ignore
      }
    });
  }, [visible]);

  const savePrefs = async (next: CyclePrefs) => {
    setPrefs(next);
    await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(next));
  };

  const toggleDailyReminder = async (val: boolean) => {
    await savePrefs({ ...prefs, dailyReminder: val });
    if (val) {
      try {
        const perm = await Notifications.requestPermissionsAsync();
        if (perm.granted) {
          await Notifications.scheduleNotificationAsync({
            content: {
              title: 'Cozy Cycle Check-In',
              body: 'How is your body and mood feeling today?',
            },
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DAILY,
              hour: 20,
              minute: 0,
            },
          });
        }
      } catch {
        // ignore scheduling failures
      }
    }
  };

  const toggleBiometric = async (val: boolean) => {
    if (val) {
      const hasHw = await LocalAuthentication.hasHardwareAsync().catch(() => false);
      if (!hasHw) {
        Alert.alert('Biometric unavailable', 'This device does not have biometric unlock configured.');
        return;
      }
    }
    await savePrefs({ ...prefs, biometricLock: val });
  };

  const handleExport = async () => {
    const text = await womensHealthEngine.exportDoctorSummaryText();
    await Share.share({ message: text });
  };

  if (!visible) return null;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: c.canvas, borderColor: c.border }]}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={[styles.title, { color: c.ink }]}>Cycle Care Settings</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color={c.muted} />
            </TouchableOpacity>
          </View>

          <View style={[styles.row, { backgroundColor: c.card, borderColor: c.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: c.ink }]}>Daily 8:00 PM Check-In</Text>
              <Text style={[styles.rowSub, { color: c.muted }]}>Gentle symptom &amp; mood reminder</Text>
            </View>
            <Switch
              value={prefs.dailyReminder}
              onValueChange={(v) => void toggleDailyReminder(v)}
              trackColor={{ false: c.border, true: '#FF9A8B' }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={[styles.row, { backgroundColor: c.card, borderColor: c.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: c.ink }]}>Biometric Privacy Lock</Text>
              <Text style={[styles.rowSub, { color: c.muted }]}>Protect cycle notes with fingerprint / FaceID</Text>
            </View>
            <Switch
              value={prefs.biometricLock}
              onValueChange={(v) => void toggleBiometric(v)}
              trackColor={{ false: c.border, true: '#FF9A8B' }}
              thumbColor="#FFFFFF"
            />
          </View>

          <TouchableOpacity
            style={[styles.btn, { backgroundColor: theme.isDark ? theme.surface : '#FFE3E6', borderColor: '#FF7E87' }]}
            onPress={() => {
              onEndPeriodToday();
              onClose();
            }}
          >
            <Ionicons name="checkmark-circle-outline" size={18} color="#E06478" />
            <Text style={[styles.btnText, { color: '#4A3B52' }]}>Mark Period Ended Today</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.btn, { backgroundColor: '#FF7E87', borderColor: '#FF7E87' }]}
            onPress={() => void handleExport()}
          >
            <Ionicons name="share-social-outline" size={18} color="#FFFFFF" />
            <Text style={[styles.btnText, { color: '#FFFFFF' }]}>Share Doctor Summary</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.36)',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    padding: 18,
    gap: 10,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E5D5C5',
    marginBottom: 4,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  title: { fontSize: 18, fontWeight: '900' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    padding: 13,
    gap: 10,
  },
  rowTitle: { fontSize: 13.5, fontWeight: '800' },
  rowSub: { fontSize: 11 },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 13,
    marginTop: 2,
  },
  btnText: { fontSize: 13.5, fontWeight: '900' },
});
