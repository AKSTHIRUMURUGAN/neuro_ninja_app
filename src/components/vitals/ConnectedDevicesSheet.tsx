import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import {
  healthConnectService,
  type HealthConnectAvailability,
} from '../../services/health/health-connect-service';
import {
  bleWatchService,
  type BleWatchDevice,
} from '../../services/health/ble-watch-service';
import {
  clearSyncedHealthCache,
  runUnifiedHealthSync,
  type HealthSyncMeta,
} from '../../services/health/health-sync-orchestrator';

interface ConnectedDevicesSheetProps {
  visible: boolean;
  syncMeta: HealthSyncMeta;
  onClose: () => void;
  onSynced: (next: HealthSyncMeta) => void;
  onMessage: (title: string, message: string, mood?: 'celebrate' | 'happy' | 'protective') => void;
}

export function ConnectedDevicesSheet({
  visible,
  syncMeta,
  onClose,
  onSynced,
  onMessage,
}: ConnectedDevicesSheetProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const [hcStatus, setHcStatus] = useState<HealthConnectAvailability>('unavailable');
  const [syncing, setSyncing] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [foundDevices, setFoundDevices] = useState<BleWatchDevice[]>([]);
  const [pairedDevice, setPairedDevice] = useState<BleWatchDevice | null>(null);
  const [liveBpm, setLiveBpm] = useState<number | null>(null);

  useEffect(() => {
    if (!visible) return;
    void Promise.all([
      healthConnectService.checkAvailability(),
      bleWatchService.getSavedDevice(),
    ]).then(([avail, saved]) => {
      setHcStatus(avail);
      setPairedDevice(saved);
    });
  }, [visible]);

  const handleConnectHealthConnect = async () => {
    setSyncing(true);
    const perm = await healthConnectService.requestPermissions();
    if (!perm.granted) {
      setSyncing(false);
      onMessage('Health Connect', perm.reason || 'Permission not granted.', 'protective');
      return;
    }
    const updated = await runUnifiedHealthSync(true);
    setSyncing(false);
    onSynced(updated);
    onMessage('Health Connect Synced!', `${updated.steps.toLocaleString()} steps imported.`, 'celebrate');
  };

  const handleManualSync = async () => {
    setSyncing(true);
    const updated = await runUnifiedHealthSync(true);
    setSyncing(false);
    onSynced(updated);
    onMessage('Health Data Refreshed', `Source: ${updated.primarySource}`, 'happy');
  };

  const handleStartScan = async () => {
    setFoundDevices([]);
    setScanning(true);
    const res = await bleWatchService.scanForWatches((dev) => {
      setFoundDevices((prev) => (prev.some((p) => p.id === dev.id) ? prev : [...prev, dev]));
    }, 8000);
    if (!res.started) {
      setScanning(false);
      onMessage('Bluetooth Watch', res.reason || 'Unavailable in this build.', 'protective');
      return;
    }
    setTimeout(() => setScanning(false), 8200);
  };

  const handleConnectWatch = async (dev: BleWatchDevice) => {
    const res = await bleWatchService.connectAndMonitorHr(dev.id, dev.name, (bpm) => {
      setLiveBpm(bpm);
    });
    if (!res.connected) {
      onMessage('Connection Failed', res.reason || 'Could not pair watch.', 'protective');
      return;
    }
    setPairedDevice({ ...dev, batteryPct: res.batteryPct, connected: true });
    onMessage('Watch Connected!', `${dev.name} streaming live heart rate.`, 'celebrate');
  };

  const handleDisconnectWatch = async () => {
    await bleWatchService.disconnect(pairedDevice?.id);
    setPairedDevice(null);
    setLiveBpm(null);
    onMessage('Watch Disconnected', 'Bluetooth sensor removed.', 'happy');
  };

  const handleClearCache = async () => {
    await clearSyncedHealthCache();
    const updated = await runUnifiedHealthSync(true);
    onSynced(updated);
    onMessage('Cache Cleared', 'Synced health cache has been reset.', 'happy');
  };

  if (!visible) return null;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>DEVICES &amp; SYNC</Text>
              <Text style={styles.title}>Health Connect &amp; Watch</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            {/* Google Health Connect Card */}
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: hexToRgba('#10B981', theme.isDark ? 0.22 : 0.12) },
                  ]}
                >
                  <Ionicons name="heart-circle-outline" size={22} color="#10B981" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>Google Health Connect</Text>
                  <Text style={styles.cardSub}>
                    Syncs Samsung Health, Fitbit, Garmin, Pixel Watch, Noise, boAt &amp; Amazfit.
                  </Text>
                </View>
              </View>

              <Text style={styles.statusNote}>
                Status:{' '}
                <Text style={{ fontWeight: '800', color: hcStatus === 'installed' ? '#10B981' : '#F59E0B' }}>
                  {hcStatus === 'installed'
                    ? 'Ready'
                    : syncMeta.healthConnectNativeReady
                      ? 'Install / Update Health Connect app'
                      : 'Native module pending APK rebuild'}
                </Text>
              </Text>

              <View style={styles.btnRow}>
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={() => void handleConnectHealthConnect()}
                  disabled={syncing}
                >
                  {syncing ? (
                    <ActivityIndicator size="small" color={theme.primaryText} />
                  ) : (
                    <Ionicons name="link-outline" size={16} color={theme.primaryText} />
                  )}
                  <Text style={styles.primaryText}>Connect</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.secBtn} onPress={() => void handleManualSync()}>
                  <Ionicons name="refresh-outline" size={15} color={theme.textPrimary} />
                  <Text style={styles.secText}>Sync Now</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Bluetooth Smart Watch / BLE GATT Card */}
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: hexToRgba('#0EA5E9', theme.isDark ? 0.22 : 0.12) },
                  ]}
                >
                  <Ionicons name="bluetooth-outline" size={20} color="#0EA5E9" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>Bluetooth Watch / HR Sensor</Text>
                  <Text style={styles.cardSub}>
                    Direct GATT Heart Rate (0x180D) &amp; Battery (0x180F) streaming.
                  </Text>
                </View>
              </View>

              {pairedDevice ? (
                <View style={styles.pairedBox}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pairedName}>{pairedDevice.name}</Text>
                    <Text style={styles.pairedMeta}>
                      {liveBpm ? `${liveBpm} BPM live · ` : ''}
                      {pairedDevice.batteryPct !== undefined
                        ? `Battery ${pairedDevice.batteryPct}%`
                        : 'Paired'}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.unlinkBtn}
                    onPress={() => void handleDisconnectWatch()}
                  >
                    <Text style={styles.unlinkText}>Unpair</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  style={styles.scanBtn}
                  onPress={() => void handleStartScan()}
                  disabled={scanning}
                >
                  {scanning ? (
                    <ActivityIndicator size="small" color="#0EA5E9" />
                  ) : (
                    <Ionicons name="search-outline" size={15} color="#0EA5E9" />
                  )}
                  <Text style={styles.scanText}>
                    {scanning ? 'Scanning nearby watches...' : 'Scan Bluetooth Devices'}
                  </Text>
                </TouchableOpacity>
              )}

              {foundDevices.map((dev) => (
                <TouchableOpacity
                  key={dev.id}
                  style={styles.devRow}
                  onPress={() => void handleConnectWatch(dev)}
                >
                  <Ionicons name="watch-outline" size={16} color={theme.textSecondary} />
                  <Text style={styles.devName}>{dev.name}</Text>
                  <Text style={styles.pairCta}>Pair</Text>
                </TouchableOpacity>
              ))}

              <Text style={styles.helperTip}>
                Tip: For Samsung, Pixel, Noise, boAt, Fire-Boltt, or Garmin watches, use Google Health Connect above so daily steps &amp; sleep never miss a sync.
              </Text>
            </View>

            {/* Source Priority & Privacy */}
            <View style={styles.card}>
              <Text style={styles.sectionLbl}>SOURCE PRIORITY (NO DOUBLE-COUNTING)</Text>
              <Text style={styles.priorityLine}>
                Health Connect  →  BLE Watch  →  Phone Pedometer  →  Manual
              </Text>
              <TouchableOpacity style={styles.clearBtn} onPress={() => void handleClearCache()}>
                <Ionicons name="trash-outline" size={15} color="#E15B64" />
                <Text style={styles.clearText}>Disconnect &amp; Clear Synced Cache</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.36)' },
    sheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 28,
      maxHeight: '88%',
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.cardBorder,
      marginBottom: 10,
    },
    header: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
    kicker: { fontSize: 9.5, fontWeight: '800', color: theme.primary, letterSpacing: 1.2 },
    title: { fontSize: 19, fontWeight: '900', color: theme.textPrimary },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: { gap: 12, paddingBottom: 12 },
    card: {
      backgroundColor: theme.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 14,
      gap: 10,
    },
    cardTop: { flexDirection: 'row', alignItems: 'center', gap: 11 },
    iconCircle: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cardTitle: { fontSize: 14.5, fontWeight: '800', color: theme.textPrimary },
    cardSub: { fontSize: 11.5, color: theme.textMuted, lineHeight: 16 },
    statusNote: { fontSize: 11.5, color: theme.textSecondary },
    btnRow: { flexDirection: 'row', gap: 8 },
    primaryBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: theme.primary,
      borderRadius: 999,
      paddingVertical: 10,
    },
    primaryText: { fontSize: 13, fontWeight: '800', color: theme.primaryText },
    secBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 999,
      backgroundColor: theme.bg,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    secText: { fontSize: 12.5, fontWeight: '700', color: theme.textPrimary },
    pairedBox: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.bg,
      borderRadius: 14,
      padding: 10,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    pairedName: { fontSize: 13.5, fontWeight: '800', color: theme.textPrimary },
    pairedMeta: { fontSize: 11.5, color: '#0EA5E9', fontWeight: '700' },
    unlinkBtn: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: hexToRgba('#EF4444', 0.12),
    },
    unlinkText: { fontSize: 11.5, fontWeight: '800', color: '#E15B64' },
    scanBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 10,
      borderRadius: 999,
      backgroundColor: hexToRgba('#0EA5E9', theme.isDark ? 0.18 : 0.1),
      borderWidth: 1,
      borderColor: hexToRgba('#0EA5E9', 0.35),
    },
    scanText: { fontSize: 12.5, fontWeight: '800', color: '#0EA5E9' },
    devRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: 10,
      borderRadius: 12,
      backgroundColor: theme.bg,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    devName: { flex: 1, fontSize: 13, fontWeight: '700', color: theme.textPrimary },
    pairCta: { fontSize: 12, fontWeight: '800', color: '#0EA5E9' },
    helperTip: { fontSize: 11, color: theme.textMuted, lineHeight: 15, fontStyle: 'italic' },
    sectionLbl: { fontSize: 9.5, fontWeight: '800', letterSpacing: 1, color: theme.textMuted },
    priorityLine: { fontSize: 12, fontWeight: '700', color: theme.textPrimary },
    clearBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 9,
      borderRadius: 999,
      backgroundColor: hexToRgba('#EF4444', theme.isDark ? 0.14 : 0.08),
      borderWidth: 1,
      borderColor: hexToRgba('#EF4444', 0.25),
    },
    clearText: { fontSize: 12, fontWeight: '800', color: '#E15B64' },
  });
