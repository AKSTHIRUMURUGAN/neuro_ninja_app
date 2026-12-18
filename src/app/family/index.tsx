import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { useNinjaBack } from '../../hooks/use-ninja-back';
import { QrCodeMatrix } from '../../components/guardian/QrCodeMatrix';
import { QrScannerModal } from '../../components/guardian/QrScannerModal';
import { blockerEngine } from '../../services/blocker/blocker-engine';
import {
  familyRemoteService,
  type FamilyLinkState,
} from '../../services/guardian/family-remote-service';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

type ParentTab = 'dashboard' | 'controls' | 'study_lock';

const STUDY_PRESETS = [
  { pkg: 'com.google.android.apps.classroom', label: 'Google Classroom' },
  { pkg: 'org.khanacademy.android', label: 'Khan Academy' },
  { pkg: 'com.google.android.apps.docs', label: 'Google Docs / PDF' },
  { pkg: 'com.android.chrome', label: 'Chrome (Study)' },
];

export default function FamilySafetyScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { handleSmartBack } = useNinjaBack({ fallbackRoute: '/(tabs)' });
  const { showToast } = useNinjaAlert();

  const [state, setState] = useState<FamilyLinkState | null>(null);
  const [parentTab, setParentTab] = useState<ParentTab>('dashboard');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [parentPinModalOpen, setParentPinModalOpen] = useState(false);
  const [parentPinInput, setParentPinInput] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [customStudyPkg, setCustomStudyPkg] = useState('');
  const [customStudyLabel, setCustomStudyLabel] = useState('');
  const [childRequestApp, setChildRequestApp] = useState('YouTube');

  const refresh = useCallback(async (doSync = false) => {
    const loaded = doSync
      ? await familyRemoteService.syncNow()
      : await familyRemoteService.loadState();
    setState(loaded);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void refresh(true);
    }, 0);
    const id = setInterval(() => {
      void refresh(true);
    }, 15000);
    return () => {
      clearTimeout(t);
      clearInterval(id);
    };
  }, [refresh]);

  const handleSyncNow = async () => {
    setSyncing(true);
    try {
      await refresh(true);
      showToast({
        title: 'Synced',
        message: 'Live telemetry & policies refreshed.',
        type: 'success',
        icon: 'sync',
      });
    } finally {
      setSyncing(false);
    }
  };

  if (!state) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator color="#00E699" size="large" />
        </View>
      </SafeAreaView>
    );
  }

  const { policy, childTelemetry } = state;
  const pendingRequests = policy.extensions.filter((e) => e.status === 'pending');

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={handleSmartBack}>
          <Ionicons name="arrow-back" size={22} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.badge}>
            REAL GUARDIAN · {state.connectionStatus === 'connected' ? 'LIVE CONNECTED' : state.connectionStatus === 'local_only' ? 'LOCAL / RELAY PENDING' : 'UNPAIRED'}
          </Text>
          <Text style={styles.title}>Family &amp; Study Control</Text>
        </View>
        <TouchableOpacity style={styles.syncBtn} onPress={() => void handleSyncNow()} disabled={syncing}>
          {syncing ? (
            <ActivityIndicator size="small" color="#00E699" />
          ) : (
            <Ionicons name="refresh" size={18} color="#00E699" />
          )}
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Role Mode Selector */}
        <View style={styles.roleTabs}>
          <TouchableOpacity
            style={[styles.roleTab, state.role === 'parent' && styles.roleTabActive]}
            onPress={() => {
              if (state.role === 'parent') return;
              setParentPinInput('');
              setParentPinModalOpen(true);
            }}
          >
            <Ionicons name="shield-checkmark" size={16} color={state.role === 'parent' ? '#00E699' : '#64748B'} />
            <Text style={[styles.roleText, state.role === 'parent' && styles.roleTextActive]}>
              Parent Guardian
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.roleTab, state.role === 'child' && styles.roleTabActive]}
            onPress={async () => setState(await familyRemoteService.setRole('child'))}
          >
            <Ionicons name="happy-outline" size={16} color={state.role === 'child' ? '#38BDF8' : '#64748B'} />
            <Text style={[styles.roleText, state.role === 'child' && styles.roleTextActive]}>
              Child / Student
            </Text>
          </TouchableOpacity>
        </View>

        {state.role === 'parent' ? (
          <>
            {/* Real Scannable QR Pairing Card */}
            <View style={styles.card}>
              <View style={styles.cardHeaderRow}>
                <Text style={styles.cardHeading}>REAL QR DEVICE PAIRING</Text>
                <TouchableOpacity
                  onPress={async () => {
                    const next = await familyRemoteService.regeneratePairing();
                    setState(next);
                    showToast({ title: 'New QR Generated', message: `Code: ${next.pairCode}`, type: 'info', icon: 'qr-code' });
                  }}
                >
                  <Text style={styles.linkAction}>New QR</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.pairingBox}>
                <QrCodeMatrix value={familyRemoteService.buildQrPayload(state)} size={138} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.pairingCodeLabel}>Pairing Code</Text>
                  <Text style={styles.pairingCode}>{state.pairCode}</Text>
                  <Text style={styles.pairingSub}>
                    {state.pairedDeviceName
                      ? `Paired: ${state.pairedDeviceName}`
                      : 'Open NeuroNinja → Family Safety → Child / Student on your child’s phone and scan this QR.'}
                  </Text>
                </View>
              </View>
            </View>

            {/* Parent Sub-Tabs */}
            <View style={styles.subTabs}>
              {[
                { id: 'dashboard' as const, label: 'Usage Dashboard' },
                { id: 'controls' as const, label: 'Remote Controls' },
                { id: 'study_lock' as const, label: 'Study Lock' },
              ].map((t) => (
                <TouchableOpacity
                  key={t.id}
                  style={[styles.subTab, parentTab === t.id && styles.subTabActive]}
                  onPress={() => setParentTab(t.id)}
                >
                  <Text style={[styles.subTabText, parentTab === t.id && styles.subTabTextActive]}>
                    {t.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {parentTab === 'dashboard' ? (
              <>
                {/* Pending +15m Extension Requests */}
                {pendingRequests.map((req) => (
                  <View key={req.requestId} style={[styles.card, { borderColor: 'rgba(245,158,11,0.45)' }]}>
                    <Text style={[styles.cardHeading, { color: '#F59E0B' }]}>
                      ⏳ TIME EXTENSION REQUEST
                    </Text>
                    <Text style={styles.rowTitle}>
                      Child requested +{req.extraMinutes} min for {req.appName}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                      <TouchableOpacity
                        style={[styles.primarySmallBtn, { flex: 1 }]}
                        onPress={async () => {
                          setState(await familyRemoteService.respondExtension(req.requestId, true, 15));
                          showToast({ title: 'Approved +15m', message: `${req.appName} unlocked for 15 min.`, type: 'success', icon: 'check-circle' });
                        }}
                      >
                        <Text style={styles.primarySmallBtnText}>Approve +15m</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.secondarySmallBtn, { flex: 1 }]}
                        onPress={async () => {
                          setState(await familyRemoteService.respondExtension(req.requestId, true, 30));
                          showToast({ title: 'Approved +30m', message: `${req.appName} unlocked for 30 min.`, type: 'success', icon: 'check-circle' });
                        }}
                      >
                        <Text style={styles.secondarySmallBtnText}>+30m</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.dangerSmallBtn]}
                        onPress={async () => {
                          setState(await familyRemoteService.respondExtension(req.requestId, false, 0));
                        }}
                      >
                        <Text style={styles.dangerSmallBtnText}>Deny</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}

                {/* Live Usage Summary */}
                <View style={styles.card}>
                  <Text style={styles.cardHeading}>LIVE CHILD USAGE DASHBOARD</Text>
                  <View style={styles.metricsGrid}>
                    <View style={styles.metricBox}>
                      <Text style={styles.metricVal}>{childTelemetry?.totalScreenTimeMinutes ?? 0}m</Text>
                      <Text style={styles.metricLabel}>Screen Time</Text>
                    </View>
                    <View style={styles.metricBox}>
                      <Text style={[styles.metricVal, { color: '#F59E0B' }]}>
                        {childTelemetry?.todayReelsCount ?? 0}
                      </Text>
                      <Text style={styles.metricLabel}>Reels Today</Text>
                    </View>
                    <View style={styles.metricBox}>
                      <Text style={[styles.metricVal, { color: policy.eyeShield.enabled ? '#00E699' : '#64748B' }]}>
                        {policy.eyeShield.enabled ? 'ON' : 'OFF'}
                      </Text>
                      <Text style={styles.metricLabel}>Eye/Gray</Text>
                    </View>
                    <View style={styles.metricBox}>
                      <Text style={[styles.metricVal, { color: policy.studyLock.enabled ? '#38BDF8' : '#64748B' }]}>
                        {policy.studyLock.enabled ? 'LOCKED' : 'OPEN'}
                      </Text>
                      <Text style={styles.metricLabel}>Study Lock</Text>
                    </View>
                  </View>

                  <Text style={[styles.cardHeading, { marginTop: 14 }]}>TOP APPS USED TODAY</Text>
                  {childTelemetry?.topApps?.length ? (
                    childTelemetry.topApps.map((app) => {
                      const pct = Math.min(100, Math.round((app.usedMinutes / 120) * 100));
                      return (
                        <View key={app.packageName} style={{ marginBottom: 10 }}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                            <Text style={{ color: '#E2E8F0', fontSize: 13, fontWeight: '700' }}>
                              {app.appName}
                            </Text>
                            <Text style={{ color: '#94A3B8', fontSize: 12, fontWeight: '700' }}>
                              {app.usedMinutes} min
                            </Text>
                          </View>
                          <View style={styles.barTrack}>
                            <View style={[styles.barFill, { width: `${Math.max(4, pct)}%` }]} />
                          </View>
                        </View>
                      );
                    })
                  ) : (
                    <Text style={styles.rowSub}>
                      Grant Usage Access on the child/student device to stream live app minutes.
                    </Text>
                  )}
                </View>
              </>
            ) : null}

            {parentTab === 'controls' ? (
              <>
                {/* Remote Eye Protection & Grayscale */}
                <View style={styles.card}>
                  <Text style={styles.cardHeading}>REMOTE EYE PROTECTION &amp; GRAYSCALE</Text>
                  <View style={styles.row}>
                    <MaterialCommunityIcons name="eye-check-outline" size={20} color="#F59E0B" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>Remote Eye / Grayscale Shield</Text>
                      <Text style={styles.rowSub}>
                        {policy.eyeShield.mode === 'LOW_DOPAMINE'
                          ? 'Low-Dopamine Grayscale Veil active'
                          : 'Warm Eye-Safe Blue-Light Filter'}
                      </Text>
                    </View>
                    <Switch
                      value={policy.eyeShield.enabled}
                      onValueChange={async (val) => {
                        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        setState(
                          await familyRemoteService.pushParentPolicy({
                            eyeShield: { ...policy.eyeShield, enabled: val },
                          })
                        );
                      }}
                      thumbColor={policy.eyeShield.enabled ? '#F59E0B' : '#64748B'}
                      trackColor={{ false: '#334155', true: '#451A03' }}
                    />
                  </View>

                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                    {[
                      { id: 'EYE_SAFE' as const, label: '👁️ Warm Eye-Safe' },
                      { id: 'LOW_DOPAMINE' as const, label: '🖤 Grayscale Veil' },
                    ].map((m) => (
                      <TouchableOpacity
                        key={m.id}
                        style={[
                          styles.chipBtn,
                          policy.eyeShield.mode === m.id && styles.chipBtnActive,
                        ]}
                        onPress={async () =>
                          setState(
                            await familyRemoteService.pushParentPolicy({
                              eyeShield: { ...policy.eyeShield, mode: m.id, enabled: true },
                            })
                          )
                        }
                      >
                        <Text
                          style={[
                            styles.chipBtnText,
                            policy.eyeShield.mode === m.id && styles.chipBtnTextActive,
                          ]}
                        >
                          {m.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                {/* Remote App Timing & Instant Lock */}
                <View style={styles.card}>
                  <Text style={styles.cardHeading}>APP TIMING &amp; INSTANT APP LOCK</Text>
                  {policy.appLimits.map((app) => (
                    <View key={app.packageName} style={styles.row}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>{app.appName}</Text>
                        <Text style={styles.rowSub}>
                          Daily limit: {app.dailyLimitMinutes}m · {app.locked ? 'LOCKED NOW' : 'Allowed within limit'}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.miniBtn}
                        onPress={async () => {
                          const nextMins = app.dailyLimitMinutes >= 60 ? 15 : app.dailyLimitMinutes + 15;
                          const nextLimits = policy.appLimits.map((a) =>
                            a.packageName === app.packageName ? { ...a, dailyLimitMinutes: nextMins } : a
                          );
                          setState(await familyRemoteService.pushParentPolicy({ appLimits: nextLimits }));
                        }}
                      >
                        <Text style={styles.miniBtnText}>{app.dailyLimitMinutes}m</Text>
                      </TouchableOpacity>
                      <Switch
                        value={app.locked}
                        onValueChange={async (locked) => {
                          const nextLimits = policy.appLimits.map((a) =>
                            a.packageName === app.packageName ? { ...a, locked } : a
                          );
                          setState(await familyRemoteService.pushParentPolicy({ appLimits: nextLimits }));
                        }}
                        thumbColor={app.locked ? '#EF4444' : '#00E699'}
                        trackColor={{ false: '#0F291E', true: '#450A0A' }}
                      />
                    </View>
                  ))}
                </View>

                {/* Safe Content Search & Bedtime Curfew */}
                <View style={styles.card}>
                  <Text style={styles.cardHeading}>SAFE CONTENT SEARCH &amp; CURFEW</Text>
                  <View style={styles.row}>
                    <Ionicons name="search-circle-outline" size={20} color="#10B981" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>Safe Content Search (AdGuard Family DNS)</Text>
                      <Text style={styles.rowSub}>Enforces SafeSearch, YouTube Restricted &amp; adult block</Text>
                    </View>
                    <Switch
                      value={policy.safeContentSearch.enabled}
                      onValueChange={async (val) => {
                        if (val) {
                          blockerEngine.setGuardianDnsServer('94.140.14.15', '94.140.15.16', 'AdGuard DNS Family');
                        }
                        setState(
                          await familyRemoteService.pushParentPolicy({
                            safeContentSearch: { ...policy.safeContentSearch, enabled: val },
                          })
                        );
                      }}
                      thumbColor={policy.safeContentSearch.enabled  ? theme.primary : theme.textMuted}
                      trackColor={{ false: '#334155', true: '#064E3B' }}
                    />
                  </View>
                  <View style={styles.row}>
                    <Ionicons name="moon-outline" size={20} color="#F59E0B" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>
                        Bedtime Curfew ({policy.bedtimeCurfew.startTime} – {policy.bedtimeCurfew.endTime})
                      </Text>
                      <Text style={styles.rowSub}>Locks entertainment &amp; social apps overnight</Text>
                    </View>
                    <Switch
                      value={policy.bedtimeCurfew.enabled}
                      onValueChange={async (val) =>
                        setState(
                          await familyRemoteService.pushParentPolicy({
                            bedtimeCurfew: { ...policy.bedtimeCurfew, enabled: val },
                          })
                        )
                      }
                      thumbColor={policy.bedtimeCurfew.enabled ? '#F59E0B' : '#64748B'}
                      trackColor={{ false: '#334155', true: '#292211' }}
                    />
                  </View>
                </View>
              </>
            ) : null}

            {parentTab === 'study_lock' ? (
              <View style={styles.card}>
                <Text style={styles.cardHeading}>
                  FIX TO PARTICULAR SCREEN (STUDY LOCK / KIOSK)
                </Text>
                <Text style={[styles.rowSub, { marginBottom: 10 }]}>
                  Restricts the child/student device to ONLY the selected study app(s). Any attempt to open YouTube, Games, or Settings is blocked at 0ms.
                </Text>

                {STUDY_PRESETS.map((preset) => {
                  const selected = policy.studyLock.allowedPackages.includes(preset.pkg);
                  return (
                    <TouchableOpacity
                      key={preset.pkg}
                      style={[styles.presetRow, selected && styles.presetRowActive]}
                      onPress={async () => {
                        const nextPkgs = selected
                          ? policy.studyLock.allowedPackages.filter((p) => p !== preset.pkg)
                          : [...policy.studyLock.allowedPackages, preset.pkg];
                        const nextLabels = selected
                          ? policy.studyLock.allowedLabels.filter((l) => l !== preset.label)
                          : [...policy.studyLock.allowedLabels, preset.label];
                        setState(
                          await familyRemoteService.pushParentPolicy({
                            studyLock: {
                              ...policy.studyLock,
                              allowedPackages: nextPkgs,
                              allowedLabels: nextLabels,
                            },
                          })
                        );
                      }}
                    >
                      <Ionicons
                        name={selected ? 'checkbox' : 'square-outline'}
                        size={18}
                        color={selected ? '#00E699' : '#64748B'}
                      />
                      <Text style={styles.rowTitle}>{preset.label}</Text>
                    </TouchableOpacity>
                  );
                })}

                <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    value={customStudyPkg}
                    onChangeText={setCustomStudyPkg}
                    placeholder="Custom package (e.g. org.wikipedia)"
                    placeholderTextColor="#64748B"
                  />
                  <TouchableOpacity
                    style={styles.miniBtn}
                    onPress={async () => {
                      const pkg = customStudyPkg.trim();
                      if (!pkg) return;
                      const label = customStudyLabel.trim() || pkg;
                      setState(
                        await familyRemoteService.pushParentPolicy({
                          studyLock: {
                            ...policy.studyLock,
                            allowedPackages: [...new Set([...policy.studyLock.allowedPackages, pkg])],
                            allowedLabels: [...new Set([...policy.studyLock.allowedLabels, label])],
                          },
                        })
                      );
                      setCustomStudyPkg('');
                      setCustomStudyLabel('');
                    }}
                  >
                    <Text style={styles.miniBtnText}>+ Add</Text>
                  </TouchableOpacity>
                </View>

                <View style={{ flexDirection: 'row', gap: 6, marginTop: 10 }}>
                  {[15, 30, 60, 120].map((mins) => (
                    <TouchableOpacity
                      key={mins}
                      style={[
                        styles.chipBtn,
                        policy.studyLock.durationMinutes === mins && styles.chipBtnActive,
                      ]}
                      onPress={async () =>
                        setState(
                          await familyRemoteService.pushParentPolicy({
                            studyLock: { ...policy.studyLock, durationMinutes: mins },
                          })
                        )
                      }
                    >
                      <Text
                        style={[
                          styles.chipBtnText,
                          policy.studyLock.durationMinutes === mins && styles.chipBtnTextActive,
                        ]}
                      >
                        {mins}m
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <TouchableOpacity
                  style={[
                    styles.primaryBtn,
                    policy.studyLock.enabled && { backgroundColor: '#EF4444' },
                  ]}
                  onPress={async () => {
                    const nextEnabled = !policy.studyLock.enabled;
                    const expiresAtMs = nextEnabled
                      ? Date.now() + policy.studyLock.durationMinutes * 60_000
                      : 0;
                    setState(
                      await familyRemoteService.pushParentPolicy({
                        studyLock: {
                          ...policy.studyLock,
                          enabled: nextEnabled,
                          expiresAtMs,
                        },
                      })
                    );
                    showToast({
                      title: nextEnabled ? 'Study Lock Activated' : 'Study Lock Released',
                      message: nextEnabled
                        ? `Pinned to ${policy.studyLock.allowedPackages.length || 0} allowed app(s) for ${policy.studyLock.durationMinutes}m.`
                        : 'Normal app access restored.',
                      type: nextEnabled ? 'success' : 'info',
                      icon: 'lock',
                    });
                  }}
                >
                  <Text style={styles.primaryBtnText}>
                    {policy.studyLock.enabled
                      ? 'Unlock Study Screen Now'
                      : `Lock to Selected Screen (${policy.studyLock.durationMinutes}m)`}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </>
        ) : (
          /* Child / Student Mode */
          <>
            <View style={styles.card}>
              <Text style={styles.cardHeading}>PAIR WITH PARENT GUARDIAN</Text>
              <Text style={styles.rowSub}>
                {state.pairedDeviceName
                  ? `Connected to ${state.pairedDeviceName} (Room: ${state.pairCode})`
                  : 'Scan the QR code shown on your parent’s NeuroNinja Guardian screen.'}
              </Text>
              <TouchableOpacity
                style={[styles.primaryBtn, { marginTop: 12 }]}
                onPress={() => {
                  if (state.roomId) {
                    Alert.alert(
                      'Parent Authorization Required',
                      'This device is already paired with a Parent Guardian. Ask your parent to unpair or re-pair from Parental Controls.'
                    );
                    return;
                  }
                  setScannerOpen(true);
                }}
              >
                <Ionicons name="qr-code-outline" size={18} color="#070A11" />
                <Text style={styles.primaryBtnText}>Scan Parent QR Code</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardHeading}>ACTIVE GUARDIAN POLICIES ON THIS DEVICE</Text>
              <Text style={styles.rowSub}>
                • Eye / Grayscale Shield: {policy.eyeShield.enabled ? `${policy.eyeShield.mode} (${policy.eyeShield.intensity}%)` : 'OFF'}{'\n'}
                • Study Lock (Fixed Screen): {policy.studyLock.enabled ? `ACTIVE (${policy.studyLock.allowedPackages.length} allowed)` : 'OFF'}{'\n'}
                • Safe Content Search: {policy.safeContentSearch.enabled ? 'ON (CleanBrowsing DNS)' : 'OFF'}{'\n'}
                • Bedtime Curfew: {policy.bedtimeCurfew.enabled ? `${policy.bedtimeCurfew.startTime}–${policy.bedtimeCurfew.endTime}` : 'OFF'}
              </Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardHeading}>ASK PARENT FOR MORE TIME (+15 MIN)</Text>
              <TextInput
                style={[styles.input, { marginBottom: 10 }]}
                value={childRequestApp}
                onChangeText={setChildRequestApp}
                placeholder="App name (e.g. YouTube)"
                placeholderTextColor="#64748B"
              />
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={async () => {
                  await familyRemoteService.requestExtension(
                    childRequestApp.toLowerCase().includes('insta')
                      ? 'com.instagram.android'
                      : 'com.google.android.youtube',
                    childRequestApp.trim() || 'YouTube',
                    15
                  );
                  await refresh(false);
                  showToast({
                    title: 'Request Sent',
                    message: `Asked Parent for +15 min on ${childRequestApp}.`,
                    type: 'info',
                    icon: 'clock-outline',
                  });
                }}
              >
                <Ionicons name="time-outline" size={18} color="#070A11" />
                <Text style={styles.primaryBtnText}>Request +15 Minutes</Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </ScrollView>

      <QrScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScanned={async (raw) => {
          setScannerOpen(false);
          try {
            const next = await familyRemoteService.joinAsChild(raw);
            setState(next);
            showToast({
              title: 'Paired as Child Device',
              message: `Linked with code ${next.pairCode}`,
              type: 'success',
              icon: 'shield-checkmark',
            });
          } catch (err: any) {
            Alert.alert('Pairing Denied', err?.message || 'Could not pair device.');
          }
        }}
      />

      <Modal visible={parentPinModalOpen} transparent animationType="fade" onRequestClose={() => setParentPinModalOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', padding: 24 }}>
          <View style={[styles.card, { padding: 20 }]}>
            <Text style={styles.cardHeading}>PARENT GUARDIAN PIN</Text>
            <Text style={styles.rowSub}>Enter your Master Parental PIN to switch to Parent Guardian mode.</Text>
            <TextInput
              style={{
                borderWidth: 1,
                borderColor: '#334155',
                borderRadius: 12,
                paddingHorizontal: 14,
                paddingVertical: 10,
                fontSize: 18,
                fontWeight: '800',
                letterSpacing: 6,
                textAlign: 'center',
                marginVertical: 14,
                color: '#F8FAFC',
              }}
              value={parentPinInput}
              onChangeText={setParentPinInput}
              keyboardType="number-pad"
              maxLength={4}
              secureTextEntry
              placeholder="••••"
              placeholderTextColor="#64748B"
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                style={[styles.primaryBtn, { flex: 1, opacity: 0.7 }]}
                onPress={() => setParentPinModalOpen(false)}
              >
                <Text style={styles.primaryBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, { flex: 1 }]}
                onPress={async () => {
                  try {
                    const next = await familyRemoteService.setRole('parent', parentPinInput);
                    setState(next);
                    setParentPinModalOpen(false);
                  } catch (err: any) {
                    Alert.alert('Access Denied', err?.message || 'Invalid Parent PIN.');
                  }
                }}
              >
                <Text style={styles.primaryBtnText}>Verify</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  backBtn: { padding: 4 },
  syncBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: { color: theme.primary, fontSize: 11, fontWeight: '700' },
  title: { color: theme.textPrimary, fontSize: 20, fontWeight: '800' },
  scroll: { padding: 16, paddingBottom: 40 },
  roleTabs: {
    flexDirection: 'row',
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 12,
    padding: 4,
    marginBottom: 14,
    gap: 4,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  roleTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: 9,
  },
  roleTabActive: { backgroundColor: '#182235' },
  roleText: { color: theme.textMuted, fontSize: 13.5, fontWeight: '600' },
  roleTextActive: { color: theme.textPrimary, fontWeight: '700' },
  card: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  cardHeading: { color: theme.primary, fontSize: 11.5, fontWeight: '700', marginBottom: 8 },
  linkAction: { color: theme.primary, fontSize: 12, fontWeight: '700' },
  pairingBox: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  pairingCodeLabel: { color: theme.textSecondary, fontSize: 11, fontWeight: '600' },
  pairingCode: {
    color: theme.textPrimary,
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 1.2,
    fontVariant: ['tabular-nums'],
    marginVertical: 3,
  },
  pairingSub: { color: theme.textMuted, fontSize: 11.5, lineHeight: 16 },
  subTabs: { flexDirection: 'row', gap: 6, marginBottom: 14 },
  subTab: {
    flex: 1,
    backgroundColor: theme.glassSurface ?? theme.card,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  subTabActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  subTabText: { color: theme.textSecondary, fontSize: 12, fontWeight: '700' },
  subTabTextActive: { color: '#06120E' },
  metricsGrid: { flexDirection: 'row', gap: 8 },
  metricBox: {
    flex: 1,
    backgroundColor: theme.bg,
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
  },
  metricVal: { color: theme.primary, fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
  metricLabel: { color: theme.textSecondary, fontSize: 10.5, fontWeight: '600', marginTop: 2 },
  barTrack: { height: 6, backgroundColor: theme.cardBorder, borderRadius: 3, overflow: 'hidden' },
  barFill: { height: 6, backgroundColor: theme.primary },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.surfaceElevated,
  },
  rowTitle: { color: theme.textPrimary, fontSize: 13.5, fontWeight: '700' },
  rowSub: { color: theme.textSecondary, fontSize: 12, lineHeight: 17 },
  chipBtn: {
    flex: 1,
    backgroundColor: theme.bg,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  chipBtnActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  chipBtnText: { color: theme.textSecondary, fontSize: 12, fontWeight: '700' },
  chipBtnTextActive: { color: '#06120E' },
  miniBtn: {
    backgroundColor: '#182235',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    justifyContent: 'center',
  },
  miniBtnText: { color: theme.primary, fontSize: 12, fontWeight: '700' },
  presetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.bg,
    padding: 10,
    borderRadius: 10,
    marginBottom: 6,
  },
  presetRowActive: { borderWidth: 1, borderColor: theme.primaryGlow },
  input: {
    backgroundColor: theme.bg,
    color: theme.textPrimary,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 13,
    marginTop: 12,
  },
  primaryBtnText: { color: theme.bg, fontSize: 14, fontWeight: '900' },
  primarySmallBtn: {
    backgroundColor: theme.primary,
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  primarySmallBtnText: { color: theme.bg, fontSize: 12, fontWeight: '900' },
  secondarySmallBtn: {
    backgroundColor: theme.cardBorder,
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  secondarySmallBtnText: { color: theme.info, fontSize: 12, fontWeight: '800' },
  dangerSmallBtn: {
    backgroundColor: '#450A0A',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  dangerSmallBtnText: { color: '#FCA5A5', fontSize: 12, fontWeight: '800' },
});
