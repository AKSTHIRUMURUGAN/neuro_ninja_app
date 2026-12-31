import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CuteIcon } from '../ui/CuteIcon';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import {
  healthConnectService,
  type HealthConnectAvailability,
} from '../../services/health/health-connect-service';
import {
  bleWatchService,
  type BleReadiness,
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

function getSignalLabel(rssi?: number | null): string {
  if (rssi == null) return 'Nearby';
  if (rssi >= -62) return 'Strong';
  if (rssi >= -78) return 'Good';
  return 'Weak';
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
  const [hcPermCount, setHcPermCount] = useState<{ granted: number; total: number }>({
    granted: 0,
    total: 6,
  });
  const [syncing, setSyncing] = useState(false);

  const [bleReadiness, setBleReadiness] = useState<BleReadiness>('ready');
  const [scanning, setScanning] = useState(false);
  const [includeAllNearby, setIncludeAllNearby] = useState(false);
  const [foundDevices, setFoundDevices] = useState<BleWatchDevice[]>([]);
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [pairedDevice, setPairedDevice] = useState<BleWatchDevice | null>(null);
  const [liveBpm, setLiveBpm] = useState<number | null>(null);
  const [showDiag, setShowDiag] = useState(false);

  const pulseScale = useSharedValue(1);
  const pulseOpacity = useSharedValue(0.6);

  useEffect(() => {
    if (scanning || connectingId) {
      pulseScale.value = withRepeat(
        withTiming(1.9, { duration: 1300, easing: Easing.out(Easing.ease) }),
        -1,
        false
      );
      pulseOpacity.value = withRepeat(
        withTiming(0, { duration: 1300, easing: Easing.out(Easing.ease) }),
        -1,
        false
      );
    } else {
      pulseScale.value = 1;
      pulseOpacity.value = 0;
    }
  }, [scanning, connectingId, pulseScale, pulseOpacity]);

  const radarRingStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.value }],
    opacity: pulseOpacity.value,
  }));

  const refreshStatus = useCallback(async () => {
    const [avail, saved, perms] = await Promise.all([
      healthConnectService.checkAvailability(),
      bleWatchService.getSavedDevice(),
      healthConnectService.getGrantedPermissionCount(),
    ]);
    setHcStatus(avail);
    setPairedDevice(saved);
    setHcPermCount(perms);
  }, []);

  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(() => {
      void refreshStatus();
    }, 0);
    return () => clearTimeout(t);
  }, [visible, refreshStatus]);

  useEffect(() => {
    if (!visible) return;
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void refreshStatus();
      }
    });
    return () => sub.remove();
  }, [visible, refreshStatus]);

  const handleConnectHealthConnect = async () => {
    if (hcStatus !== 'installed') {
      await healthConnectService.openPlayStoreForHealthConnect();
      return;
    }
    setSyncing(true);
    const perm = await healthConnectService.requestPermissions();
    const updatedPerms = await healthConnectService.getGrantedPermissionCount();
    setHcPermCount(updatedPerms);

    if (!perm.granted || updatedPerms.granted === 0) {
      setSyncing(false);
      onMessage(
        'Allow in Health Connect',
        'Opening Health Connect Settings — tap NeuroNinja and turn on Steps, Heart Rate & Sleep.',
        'protective'
      );
      await healthConnectService.openHealthConnectSettings();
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
    await refreshStatus();
    onMessage('Health Data Refreshed', `Source: ${updated.primarySource}`, 'happy');
  };

  const handleStartScan = async () => {
    setFoundDevices([]);
    setScanning(true);
    const res = await bleWatchService.scanForWatches(
      (dev) => {
        setFoundDevices((prev) => {
          if (prev.some((p) => p.id === dev.id)) return prev;
          return [...prev, dev].sort((a, b) => {
            if (Boolean(a.isKnownWatch) !== Boolean(b.isKnownWatch)) {
              return a.isKnownWatch ? -1 : 1;
            }
            return (b.rssi ?? -100) - (a.rssi ?? -100);
          });
        });
      },
      12000,
      { includeAllNearby }
    );
    setBleReadiness(res.readiness ?? 'ready');
    if (!res.started) {
      setScanning(false);
      onMessage('Bluetooth Watch', res.reason || 'Unavailable in this build.', 'protective');
      return;
    }
    setTimeout(() => setScanning(false), 12200);
  };

  const handleConnectWatch = async (dev: BleWatchDevice) => {
    setConnectingId(dev.id);
    bleWatchService.stopScan();
    setScanning(false);
    const res = await bleWatchService.connectAndMonitorHr(dev.id, dev.name, (bpm) => {
      setLiveBpm(bpm);
    });
    setConnectingId(null);
    if (!res.connected) {
      const isProprietary = /boat|crest|noise|fire.?boltt|galaxy|pixel/i.test(dev.name);
      onMessage(
        isProprietary ? 'Use Health Connect Bridge' : 'Connection Failed',
        isProprietary
          ? `${dev.name} uses its companion app (like boAt Crest). Enable Health Connect sync inside that app to import steps, HR & sleep into NeuroNinja!`
          : res.reason || 'Could not pair watch.',
        'protective'
      );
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

  const hcGranted = hcPermCount.granted > 0;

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
            {/* Google Health Connect Card (Honest 4-State UI) */}
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: hexToRgba('#10B981', theme.isDark ? 0.22 : 0.12) },
                  ]}
                >
                  <CuteIcon name="heart_pulse" size={22} color="#10B981" animated />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>Google Health Connect</Text>
                  <Text style={styles.cardSub}>
                    Best for boAt Crest, Noise, Fire-Boltt, Galaxy Watch, Pixel Watch, Garmin &amp; Amazfit.
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => void healthConnectService.openHealthConnectSettings()}
              >
                <Text style={styles.statusNote}>
                  Status:{' '}
                  <Text
                    style={{
                      fontWeight: '800',
                      color:
                        hcStatus === 'installed' && hcGranted
                          ? '#10B981'
                          : '#F59E0B',
                    }}
                  >
                    {hcStatus !== 'installed'
                      ? syncMeta.healthConnectNativeReady
                        ? 'Install / Update Health Connect'
                        : 'Pending APK Rebuild'
                      : hcGranted
                        ? `Connected (${hcPermCount.granted}/${hcPermCount.total} permissions)`
                        : `Access Needed (0/${hcPermCount.total}) · Tap to Allow`}
                  </Text>
                </Text>
              </TouchableOpacity>

              <View style={styles.btnRow}>
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={() => void handleConnectHealthConnect()}
                  disabled={syncing}
                >
                  {syncing ? (
                    <ActivityIndicator size="small" color={theme.primaryText} />
                  ) : (
                    <Ionicons
                      name={hcStatus !== 'installed' ? 'download-outline' : 'link-outline'}
                      size={16}
                      color={theme.primaryText}
                    />
                  )}
                  <Text style={styles.primaryText}>
                    {hcStatus !== 'installed'
                      ? 'Install'
                      : hcGranted
                        ? 'Manage Access'
                        : 'Allow Access'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.secBtn} onPress={() => void handleManualSync()}>
                  <Ionicons name="refresh-outline" size={15} color={theme.textPrimary} />
                  <Text style={styles.secText}>Sync</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.secBtn}
                  onPress={() => void healthConnectService.openHealthConnectSettings()}
                >
                  <Ionicons name="settings-outline" size={15} color={theme.textPrimary} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Bluetooth Smart Watch / BLE Card */}
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: hexToRgba('#0EA5E9', theme.isDark ? 0.22 : 0.12) },
                  ]}
                >
                  <CuteIcon name="smartwatch" size={22} color="#0EA5E9" accentColor="#34D399" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>Bluetooth Watch / HR Sensor</Text>
                  <Text style={styles.cardSub}>
                    Direct live heart rate (Polar, Wahoo, Coospo &amp; discoverable watches).
                  </Text>
                </View>
              </View>

              {/* Bluetooth OFF / Permission Denied Guidance */}
              {bleReadiness === 'powered_off' && (
                <TouchableOpacity
                  style={styles.alertBox}
                  onPress={() => void bleWatchService.openBluetoothSettings()}
                >
                  <Ionicons name="warning-outline" size={18} color="#F59E0B" />
                  <Text style={styles.alertText}>
                    Bluetooth is OFF. Tap to open Bluetooth Settings and turn it ON.
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color="#F59E0B" />
                </TouchableOpacity>
              )}

              {bleReadiness === 'permission_denied' && (
                <TouchableOpacity
                  style={styles.alertBox}
                  onPress={() => void Linking.openSettings()}
                >
                  <Ionicons name="lock-closed-outline" size={18} color="#F59E0B" />
                  <Text style={styles.alertText}>
                    Allow Nearby Devices permission in Settings to scan watches.
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color="#F59E0B" />
                </TouchableOpacity>
              )}

              {/* Animated Radar Stage */}
              {(scanning || connectingId) && (
                <View style={styles.radarWrap}>
                  <Animated.View style={[styles.radarRing, radarRingStyle]} />
                  <View style={styles.radarCore}>
                    <Ionicons
                      name={connectingId ? 'sync-outline' : 'watch-outline'}
                      size={24}
                      color="#0EA5E9"
                    />
                  </View>
                  <Text style={styles.radarLabel}>
                    {connectingId ? 'Connecting & reading battery...' : 'Searching nearby watches...'}
                  </Text>
                </View>
              )}

              {pairedDevice ? (
                <View style={styles.pairedBox}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pairedName}>{pairedDevice.name}</Text>
                    <Text style={styles.pairedMeta}>
                      {liveBpm ? `${liveBpm} BPM live · ` : ''}
                      {pairedDevice.batteryPct !== undefined
                        ? `Battery ${pairedDevice.batteryPct}%`
                        : 'Connected'}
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
                <>
                  <View style={styles.toggleRow}>
                    <Text style={styles.toggleLabel}>Show all nearby BLE devices</Text>
                    <Switch
                      value={includeAllNearby}
                      onValueChange={setIncludeAllNearby}
                      thumbColor="#0EA5E9"
                    />
                  </View>
                  <TouchableOpacity
                    style={styles.scanBtn}
                    onPress={() => void handleStartScan()}
                    disabled={scanning}
                  >
                    {scanning ? (
                      <ActivityIndicator size="small" color="#0EA5E9" />
                    ) : (
                      <Ionicons name="radio-outline" size={16} color="#0EA5E9" />
                    )}
                    <Text style={styles.scanText}>
                      {scanning ? 'Scanning...' : 'Scan for Watches'}
                    </Text>
                  </TouchableOpacity>
                </>
              )}

              {foundDevices.map((dev) => (
                <TouchableOpacity
                  key={dev.id}
                  style={styles.devRow}
                  onPress={() => void handleConnectWatch(dev)}
                >
                  <Ionicons
                    name={dev.isKnownWatch ? 'watch-outline' : 'bluetooth-outline'}
                    size={18}
                    color={dev.isKnownWatch ? '#0EA5E9' : theme.textSecondary}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.devName}>{dev.name}</Text>
                    <Text style={styles.devMeta}>
                      {getSignalLabel(dev.rssi)}
                      {dev.connected ? ' · Connected' : ''}
                      {dev.isKnownWatch ? ' · Watch' : ''}
                    </Text>
                  </View>
                  <Text style={styles.pairCta}>
                    {connectingId === dev.id ? '...' : 'Connect'}
                  </Text>
                </TouchableOpacity>
              ))}

              <Text style={styles.helperTip}>
                Direct BLE works for standard Heart Rate straps (0x180D). boAt Lunar Orbit 2 pairs via Bluetooth Classic + boAt Crest&apos;s private BLE link, so use the 3-step Bridge below.
              </Text>
            </View>

            {/* 3-Step boAt Crest → Google Fit → Health Connect Bridge Wizard */}
            <View style={styles.card}>
              <Text style={styles.sectionLbl}>BOAT / NOISE / FIRE-BOLTT BRIDGE SETUP</Text>
              <Text style={styles.cardSub}>
                boAt Crest writes to Google Fit (not directly to Health Connect). Follow these 3 quick steps once:
              </Text>

              <View style={styles.stepRow}>
                <View style={styles.stepNum}><Text style={styles.stepNumText}>1</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.stepTitle}>Open boAt Crest</Text>
                  <Text style={styles.stepSub}>Profile → Settings → Google Fit Sync → ON</Text>
                </View>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => void healthConnectService.openBoatCrestApp()}
                >
                  <Text style={styles.stepBtnText}>Open</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.stepRow}>
                <View style={styles.stepNum}><Text style={styles.stepNumText}>2</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.stepTitle}>Open Google Fit</Text>
                  <Text style={styles.stepSub}>Profile → Settings → Sync Fit with Health Connect → ON</Text>
                </View>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => void healthConnectService.openGoogleFitApp()}
                >
                  <Text style={styles.stepBtnText}>Open</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.stepRow}>
                <View style={styles.stepNum}><Text style={styles.stepNumText}>3</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.stepTitle}>Sync into NeuroNinja</Text>
                  <Text style={styles.stepSub}>Pulls last 72h of HR, SpO₂, Sleep &amp; Steps</Text>
                </View>
                <TouchableOpacity
                  style={[styles.stepBtn, { backgroundColor: theme.primary }]}
                  onPress={() => void handleManualSync()}
                >
                  <Text style={[styles.stepBtnText, { color: theme.primaryText }]}>Sync</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Collapsible Live Record Diagnostics */}
            <View style={styles.card}>
              <TouchableOpacity
                style={styles.diagToggle}
                onPress={() => setShowDiag((v) => !v)}
              >
                <Text style={styles.sectionLbl}>LIVE HEALTH CONNECT DIAGNOSTICS</Text>
                <Ionicons
                  name={showDiag ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color={theme.textMuted}
                />
              </TouchableOpacity>
              {showDiag && (
                <View style={styles.diagBox}>
                  <Text style={styles.diagLine}>
                    Permissions: {hcPermCount.granted}/{hcPermCount.total} granted
                  </Text>
                  <Text style={styles.diagLine}>
                    Window: last {syncMeta.diagnostics?.windowHours ?? 72}h
                  </Text>
                  <Text style={styles.diagLine}>
                    Records → Steps: {syncMeta.diagnostics?.stepsRecords ?? 0} · HR: {syncMeta.diagnostics?.hrRecords ?? 0} · RHR: {syncMeta.diagnostics?.rhrRecords ?? 0} · SpO₂: {syncMeta.diagnostics?.spo2Records ?? 0} · Sleep: {syncMeta.diagnostics?.sleepSessions ?? 0} · BP: {syncMeta.diagnostics?.bpRecords ?? 0}
                  </Text>
                  <Text style={styles.diagLine}>
                    Writers: {syncMeta.diagnostics?.dataOrigins?.length ? syncMeta.diagnostics.dataOrigins.join(', ') : 'None yet (enable Google Fit → HC sync)'}
                  </Text>
                </View>
              )}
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
    statusNote: { fontSize: 12, color: theme.textSecondary },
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
      paddingHorizontal: 13,
      paddingVertical: 10,
      borderRadius: 999,
      backgroundColor: theme.bg,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    secText: { fontSize: 12.5, fontWeight: '700', color: theme.textPrimary },
    alertBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: 10,
      borderRadius: 14,
      backgroundColor: hexToRgba('#F59E0B', 0.12),
      borderWidth: 1,
      borderColor: hexToRgba('#F59E0B', 0.35),
    },
    alertText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#F59E0B', lineHeight: 16 },
    radarWrap: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 16,
      gap: 10,
    },
    radarRing: {
      position: 'absolute',
      top: 16,
      width: 56,
      height: 56,
      borderRadius: 28,
      borderWidth: 2,
      borderColor: '#0EA5E9',
      backgroundColor: hexToRgba('#0EA5E9', 0.18),
    },
    radarCore: {
      width: 56,
      height: 56,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: hexToRgba('#0EA5E9', 0.16),
      borderWidth: 1.5,
      borderColor: '#0EA5E9',
    },
    radarLabel: { fontSize: 12, fontWeight: '700', color: '#0EA5E9' },
    toggleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    toggleLabel: { fontSize: 12, fontWeight: '600', color: theme.textSecondary },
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
      gap: 10,
      padding: 11,
      borderRadius: 14,
      backgroundColor: theme.bg,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    devName: { fontSize: 13, fontWeight: '700', color: theme.textPrimary },
    devMeta: { fontSize: 11, color: theme.textMuted },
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
    stepRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: theme.bg,
      borderRadius: 14,
      padding: 10,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    stepNum: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: theme.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepNumText: { fontSize: 12, fontWeight: '900', color: theme.primary },
    stepTitle: { fontSize: 12.5, fontWeight: '800', color: theme.textPrimary },
    stepSub: { fontSize: 10.5, color: theme.textMuted, marginTop: 1 },
    stepBtn: {
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    stepBtnText: { fontSize: 11, fontWeight: '800', color: theme.textPrimary },
    diagToggle: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    diagBox: {
      backgroundColor: theme.bg,
      borderRadius: 12,
      padding: 10,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 4,
    },
    diagLine: { fontSize: 11, color: theme.textSecondary, lineHeight: 16 },
  });
