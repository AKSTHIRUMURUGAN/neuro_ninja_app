import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Modal,
  TextInput,
  ActivityIndicator,
  AppState,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as Clipboard from 'expo-clipboard';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { blockerEngine } from '../../services/blocker/blocker-engine';
import { useNinja } from '../../context/ninja-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { TOP_10_DNS_PRESETS, type DnsPreset } from '../../constants/dns-presets';
import { telemetry } from '../../services/telemetry/telemetry-service';
import type { GuardianStats } from 'expo-app-blocker';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { CozyIcon } from '../../components/ui/CozyIcon';

export default function SafeInternetGuardianScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { settings, setAndroidSelection } = useNinja();
  const { showToast } = useNinjaAlert();

  const [isVpnActive, setIsVpnActive] = useState<boolean>(false);
  const [selectedPreset, setSelectedPreset] = useState<DnsPreset>(() => {
    const current = blockerEngine.getGuardianDnsServer();
    return (
      TOP_10_DNS_PRESETS.find((p) => p.primaryIp === current.primaryIp) ||
      TOP_10_DNS_PRESETS[0]
    );
  });
  const [privateDns, setPrivateDns] = useState(() => blockerEngine.getPrivateDnsStatus());
  const [stats, setStats] = useState<GuardianStats>({
    isActive: false,
    threatsBlocked: 0,
    adsBlocked: 0,
    totalQueries: 0,
  });

  const isSettingsLocked = settings.androidBlockedPackages.includes('com.android.settings');

  // Filter Categories
  const [blockAdult, setBlockAdult] = useState<boolean>(true);
  const [blockMalware, setBlockMalware] = useState<boolean>(true);
  const [blockViolence, setBlockViolence] = useState<boolean>(true);
  const [blockTrackers, setBlockTrackers] = useState<boolean>(true);

  // Custom lists modal
  const [showListModal, setShowListModal] = useState<boolean>(false);
  const [showVpnDisclosure, setShowVpnDisclosure] = useState<boolean>(false);
  const [vpnConsentAccepted, setVpnConsentAccepted] = useState<boolean>(false);
  const [listType, setListType] = useState<'block' | 'allow'>('block');
  const [domainInput, setDomainInput] = useState<string>('');
  const [customBlocked, setCustomBlocked] = useState<string[]>([]);
  const [customAllowed, setCustomAllowed] = useState<string[]>([]);

  // Test simulation state
  const [isTesting, setIsTesting] = useState<boolean>(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const awaitingVpnAuthRef = useRef<boolean>(false);

  const refreshState = useCallback(async () => {
    try {
      const active = await blockerEngine.isGuardianVpnActive();
      setIsVpnActive(active);
      setPrivateDns(blockerEngine.getPrivateDnsStatus());
      const st = await blockerEngine.getGuardianStats();
      if (st) {
        setStats(st);
      }
    } catch (e) {
      console.warn('[SafeInternetGuardian] refresh error:', e);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    const update = async () => {
      try {
        const active = await blockerEngine.isGuardianVpnActive();
        const st = await blockerEngine.getGuardianStats();
        if (isMounted) {
          setIsVpnActive(active);
          if (st) setStats(st);
        }
      } catch (e) {
        console.warn('[SafeInternetGuardian] refresh error:', e);
      }
    };
    const timer = setTimeout(() => {
      void update();
    }, 0);
    const interval = setInterval(() => {
      void update();
    }, 2000);
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void (async () => {
          if (awaitingVpnAuthRef.current) {
            awaitingVpnAuthRef.current = false;
            const prepared = blockerEngine.prepareGuardianVpn();
            if (prepared && !blockerEngine.isGuardianVpnActive()) {
              blockerEngine.startGuardianVpn();
            }
          }
          await update();
        })();
      }
    });
    return () => {
      isMounted = false;
      clearTimeout(timer);
      clearInterval(interval);
      appStateSub.remove();
    };
  }, []);

  useEffect(() => {
    void AsyncStorage.getItem('@nn_vpn_disclosure_v1').then((v) => {
      if (v === '1') setVpnConsentAccepted(true);
    });
  }, []);

  const activateVpnAfterConsent = async () => {
    const prepared = await blockerEngine.prepareGuardianVpn();
    if (prepared) {
      const started = await blockerEngine.startGuardianVpn();
      if (started) {
        setIsVpnActive(true);
        telemetry.trackEvent('guardian_vpn_toggled', { enabled: true });
        telemetry.setUserProperties({ has_vpn_shield: true });
        showToast({
          title: 'Shield Activated',
          message: `DNS firewall routing via ${selectedPreset.name} (${selectedPreset.primaryIp}).`,
          type: 'success',
          icon: 'shield-check',
        });
      }
    } else {
      awaitingVpnAuthRef.current = true;
      showToast({
        title: 'Tap OK to Allow VPN',
        message: 'Safe Internet will start automatically once you approve the Android dialog.',
        type: 'info',
        icon: 'shield-lock-outline',
      });
    }
    await refreshState();
  };

  const handleToggleVpn = async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    try {
      if (isVpnActive) {
        await blockerEngine.stopGuardianVpn();
        setIsVpnActive(false);
        telemetry.trackEvent('guardian_vpn_toggled', { enabled: false });
        telemetry.setUserProperties({ has_vpn_shield: false });
        showToast({
          title: 'Shield Offline',
          message: 'Safe Internet DNS Firewall is paused.',
          type: 'info',
          icon: 'shield-outline',
        });
        await refreshState();
      } else {
        if (!vpnConsentAccepted) {
          setShowVpnDisclosure(true);
          return;
        }
        await activateVpnAfterConsent();
      }
    } catch (e) {
      console.warn('[SafeInternetGuardian] toggle error:', e);
    }
  };

  const handleToggleCategory = async (cat: 'adult' | 'malware' | 'violence' | 'trackers', val: boolean) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    let a = blockAdult, m = blockMalware, v = blockViolence, t = blockTrackers;
    if (cat === 'adult') { setBlockAdult(val); a = val; }
    if (cat === 'malware') { setBlockMalware(val); m = val; }
    if (cat === 'violence') { setBlockViolence(val); v = val; }
    if (cat === 'trackers') { setBlockTrackers(val); t = val; }

    blockerEngine.setGuardianCategoryConfigs(a, m, t, v);
  };

  const handleSelectDnsPreset = async (preset: DnsPreset) => {
    await Haptics.selectionAsync();
    setSelectedPreset(preset);
    blockerEngine.setGuardianDnsServer(preset.primaryIp, preset.secondaryIp, preset.name);
    if (isVpnActive) {
      await blockerEngine.stopGuardianVpn();
      await new Promise((r) => setTimeout(r, 250));
      await blockerEngine.startGuardianVpn();
    }
    showToast({
      title: `${preset.name} Selected`,
      message: `${preset.primaryIp} · ${preset.dotHostname}`,
      type: 'success',
      icon: 'shield-check',
    });
  };

  const handleCopyAndOpenPrivateDns = async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await Clipboard.setStringAsync(selectedPreset.dotHostname);
    blockerEngine.openPrivateDnsSettings();
    showToast({
      title: 'Copied Private DNS Hostname',
      message: `${selectedPreset.dotHostname} copied. Paste in Network > Private DNS.`,
      type: 'info',
      icon: 'content-copy',
    });
  };

  const handleToggleSettingsLock = async (lock: boolean) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const current = new Set(settings.androidBlockedPackages);
    if (lock) current.add('com.android.settings');
    else current.delete('com.android.settings');
    await setAndroidSelection(Array.from(current));
    showToast({
      title: lock ? 'System Settings Sealed' : 'System Settings Unlocked',
      message: lock
        ? 'Kids cannot change Private DNS or VPN without NeuroNinja PIN.'
        : 'Android Settings can now be opened freely.',
      type: lock ? 'shield' : 'info',
      icon: lock ? 'lock' : 'lock-open-outline',
    });
  };

  const handleSimulateTest = async () => {
    setIsTesting(true);
    setTestResult(null);
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const [adultProbe, adProbe] = await Promise.all([
        blockerEngine.verifyDnsBlocking('pornhub.com'),
        blockerEngine.verifyDnsBlocking('doubleclick.net'),
      ]);
      const adultStatus = adultProbe.blocked
        ? `BLOCKED (${adultProbe.resolvedIp || adultProbe.status})`
        : `UNBLOCKED (${adultProbe.resolvedIp || 'resolved'})`;
      const adStatus = adProbe.blocked
        ? `BLOCKED (${adProbe.resolvedIp || adProbe.status})`
        : `UNBLOCKED (${adProbe.resolvedIp || 'resolved'})`;
      setTestResult(`pornhub.com → ${adultStatus}\ndoubleclick.net → ${adStatus}`);
      showToast({
        title: adultProbe.blocked ? 'Safe Internet Verified' : 'DNS Probe Complete',
        message: adultProbe.blocked
          ? 'Adult & tracker domains are actively blocked at DNS level.'
          : 'Enable VPN Shield or Private DNS (family.adguard-dns.com) to block.',
        type: adultProbe.blocked ? 'success' : 'warning',
        icon: adultProbe.blocked ? 'shield-check' : 'alert-circle',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleAddCustomDomain = async () => {
    const clean = domainInput.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (!clean || !clean.includes('.')) {
      showToast({
        title: 'Invalid Domain',
        message: 'Please enter a valid domain (e.g. example.com)',
        type: 'warning',
        icon: 'alert',
      });
      return;
    }

    if (listType === 'block') {
      const next = [...customBlocked.filter(d => d !== clean), clean];
      setCustomBlocked(next);
      blockerEngine.setGuardianCustomLists(customAllowed, next);
    } else {
      const next = [...customAllowed.filter(d => d !== clean), clean];
      setCustomAllowed(next);
      blockerEngine.setGuardianCustomLists(next, customBlocked);
    }

    setDomainInput('');
    showToast({
      title: listType === 'block' ? 'Domain Blocked' : 'Domain Allowed',
      message: `${clean} added to custom list.`,
      type: 'success',
      icon: 'check',
    });
  };

  const handleRemoveCustomDomain = async (domain: string, type: 'block' | 'allow') => {
    if (type === 'block') {
      const next = customBlocked.filter(d => d !== domain);
      setCustomBlocked(next);
      blockerEngine.setGuardianCustomLists(customAllowed, next);
    } else {
      const next = customAllowed.filter(d => d !== domain);
      setCustomAllowed(next);
      blockerEngine.setGuardianCustomLists(next, customBlocked);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/(tabs)' as any);
          }}
          accessibilityLabel="Back"
        >
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <CozyIcon name="safe_internet" size={32} bare />
          <View>
            <Text style={styles.headerBadge}>SYSTEM-WIDE DNS FIREWALL</Text>
            <Text style={styles.headerTitle}>Safe Internet Guardian</Text>
          </View>
        </View>
        <TouchableOpacity
          style={styles.listBtn}
          onPress={() => setShowListModal(true)}
          activeOpacity={0.7}
        >
          <Ionicons name="list" size={18} color="#00E699" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Hero Shield Banner */}
        <View style={[styles.heroCard, isVpnActive ? styles.heroCardActive : styles.heroCardInactive]}>
          <View style={styles.heroTopRow}>
            <View style={[styles.shieldIconBox, isVpnActive ? styles.shieldIconBoxActive : styles.shieldIconBoxInactive]}>
              <MaterialCommunityIcons
                name={isVpnActive ? 'shield-check' : 'shield-off-outline'}
                size={40}
                color={isVpnActive ? '#00E699' : '#94A3B8'}
              />
            </View>
            <View style={{ flex: 1, marginLeft: 14 }}>
              <Text style={styles.heroSub}>
                {isVpnActive ? 'LOCAL LOOPBACK INTERCEPTOR' : 'SHIELD STANDBY'}
              </Text>
              <Text style={styles.heroTitle}>
                {isVpnActive ? 'Protection Active' : 'Protection Offline'}
              </Text>
              <Text style={styles.heroDesc}>
                {isVpnActive
                  ? `${selectedPreset.name} (${selectedPreset.primaryIp}) • Active`
                  : `Default: ${selectedPreset.name} (${selectedPreset.primaryIp})`}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.toggleBtn, isVpnActive ? styles.toggleBtnActive : styles.toggleBtnInactive]}
            onPress={handleToggleVpn}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons
              name={isVpnActive ? 'power' : 'shield-plus'}
              size={18}
              color={isVpnActive ? '#F8FAFC' : '#070A11'}
            />
            <Text style={[styles.toggleBtnText, isVpnActive ? { color: '#F8FAFC' } : { color: '#070A11' }]}>
              {isVpnActive ? 'Turn Off Protection' : 'Activate Safe Internet'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Live Threat Counter Grid */}
        <View style={styles.counterGrid}>
          <View style={styles.counterCard}>
            <Text style={styles.counterNum}>{stats.totalQueries}</Text>
            <Text style={styles.counterLabel}>Queries Filtered</Text>
          </View>
          <View style={styles.counterCard}>
            <Text style={[styles.counterNum, { color: '#EF4444' }]}>{stats.threatsBlocked}</Text>
            <Text style={styles.counterLabel}>Threats Blocked</Text>
          </View>
          <View style={styles.counterCard}>
            <Text style={[styles.counterNum, { color: '#38BDF8' }]}>{stats.adsBlocked}</Text>
            <Text style={styles.counterLabel}>Ads & Trackers</Text>
          </View>
        </View>

        {/* Android Private DNS (Zero-Battery OS-Level DoT) + Anti-Bypass Lock */}
        <Text style={styles.sectionHeader}>OS PRIVATE DNS &amp; ANTI-BYPASS</Text>
        <View style={styles.safeSearchCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.catTitle}>Android Private DNS (DoT)</Text>
              <Text style={styles.catDesc}>
                {privateDns.isActive
                  ? `Active: ${privateDns.serverName || 'Automatic'}`
                  : `Recommended: ${selectedPreset.dotHostname}`}
              </Text>
            </View>
            <View
              style={{
                backgroundColor: privateDns.isActive ? 'rgba(16,185,129,0.14)' : 'rgba(245,158,11,0.14)',
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: 8,
              }}
            >
              <Text
                style={{
                  fontSize: 10.5,
                  fontWeight: '700',
                  color: privateDns.isActive ? '#10B981' : '#F59E0B',
                }}
              >
                {privateDns.isActive ? 'OS ACTIVE' : 'TAP TO SET'}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.testBtn, { marginBottom: 10 }]}
            onPress={handleCopyAndOpenPrivateDns}
            activeOpacity={0.75}
          >
            <Ionicons name="copy-outline" size={16} color="#10B981" />
            <Text style={styles.testBtnText}>
              Copy {selectedPreset.dotHostname} &amp; Open Settings
            </Text>
          </TouchableOpacity>

          <View style={[styles.divider, { marginVertical: 6 }]} />

          <View style={[styles.categoryRow, { paddingVertical: 4 }]}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={styles.catTitle}>Lock Android Settings (Anti-Bypass)</Text>
              <Text style={styles.catDesc}>
                Seals Settings app behind PIN so kids cannot turn off Private DNS or VPN
              </Text>
            </View>
            <Switch
              value={isSettingsLocked}
              onValueChange={handleToggleSettingsLock}
              trackColor={{ false: '#1E293B', true: '#10B981' }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>

        {/* Top 10 Proven Safety DNS Providers */}
        <Text style={styles.sectionHeader}>TOP 10 PROVEN DNS PROVIDERS (1-CLICK)</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0, marginBottom: 18 }}
          contentContainerStyle={{ gap: 10, paddingRight: 12 }}
        >
          {TOP_10_DNS_PRESETS.map((preset) => {
            const active = selectedPreset.id === preset.id;
            return (
              <TouchableOpacity
                key={preset.id}
                onPress={() => handleSelectDnsPreset(preset)}
                activeOpacity={0.8}
                style={{
                  width: 205,
                  backgroundColor: active ? 'rgba(16, 185, 129, 0.12)' : '#0E1523',
                  borderRadius: 14,
                  padding: 13,
                  borderWidth: 1,
                  borderColor: active ? '#10B981' : 'rgba(255, 255, 255, 0.08)',
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <Text style={{ color: '#94A3B8', fontSize: 10.5, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
                    #{preset.rank} · {preset.badge}
                  </Text>
                  {active && <Ionicons name="checkmark-circle" size={16} color="#10B981" />}
                </View>
                <Text style={{ color: '#F8FAFC', fontSize: 13.5, fontWeight: '800', marginBottom: 3 }} numberOfLines={1}>
                  {preset.name}
                </Text>
                <Text style={{ color: '#10B981', fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'], marginBottom: 4 }}>
                  {preset.primaryIp}
                </Text>
                <Text style={{ color: '#94A3B8', fontSize: 11, lineHeight: 15 }} numberOfLines={2}>
                  {preset.blocks}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Threat Categories Protection Switcher */}
        <Text style={styles.sectionHeader}>FILTER CATEGORIES</Text>

        <View style={styles.categoryCard}>
          <View style={styles.categoryRow}>
            <View style={[styles.catIconBox, { backgroundColor: 'rgba(239, 68, 68, 0.15)' }]}>
              <MaterialCommunityIcons name="shield-alert-outline" size={20} color="#EF4444" />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.catTitle}>Adult & Explicit Media</Text>
              <Text style={styles.catDesc}>CleanBrowsing & OISD adult taxonomy</Text>
            </View>
            <Switch
              value={blockAdult}
              onValueChange={(val) => handleToggleCategory('adult', val)}
              trackColor={{ false: '#1E293B', true: '#00E699' }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.categoryRow}>
            <View style={[styles.catIconBox, { backgroundColor: 'rgba(245, 158, 11, 0.15)' }]}>
              <MaterialCommunityIcons name="bug-outline" size={20} color="#F59E0B" />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.catTitle}>Malware & Phishing</Text>
              <Text style={styles.catDesc}>Zero-day exploits & phishing sinks</Text>
            </View>
            <Switch
              value={blockMalware}
              onValueChange={(val) => handleToggleCategory('malware', val)}
              trackColor={{ false: '#1E293B', true: '#00E699' }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.categoryRow}>
            <View style={[styles.catIconBox, { backgroundColor: 'rgba(168, 85, 247, 0.15)' }]}>
              <MaterialCommunityIcons name="skull-outline" size={20} color="#A855F7" />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.catTitle}>Graphic Violence & Gore</Text>
              <Text style={styles.catDesc}>Harmful shock media domains</Text>
            </View>
            <Switch
              value={blockViolence}
              onValueChange={(val) => handleToggleCategory('violence', val)}
              trackColor={{ false: '#1E293B', true: '#00E699' }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.categoryRow}>
            <View style={[styles.catIconBox, { backgroundColor: 'rgba(56, 189, 248, 0.15)' }]}>
              <MaterialCommunityIcons name="crosshairs" size={20} color="#38BDF8" />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.catTitle}>Intrusive Trackers & Ads</Text>
              <Text style={styles.catDesc}>Telemetry sinks & invasive ad pixels</Text>
            </View>
            <Switch
              value={blockTrackers}
              onValueChange={(val) => handleToggleCategory('trackers', val)}
              trackColor={{ false: '#1E293B', true: '#00E699' }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>

        {/* SafeSearch Enforcement Status */}
        <Text style={styles.sectionHeader}>SEARCH ENGINE ENFORCEMENT</Text>
        <View style={styles.safeSearchCard}>
          <View style={styles.engineRow}>
            <Ionicons name="checkmark-circle" size={16} color="#00E699" />
            <Text style={styles.engineName}>Google SafeSearch</Text>
            <Text style={styles.engineStatus}>Strict CNAME</Text>
          </View>
          <View style={styles.engineRow}>
            <Ionicons name="checkmark-circle" size={16} color="#00E699" />
            <Text style={styles.engineName}>Bing SafeSearch</Text>
            <Text style={styles.engineStatus}>strict.bing.com</Text>
          </View>
          <View style={styles.engineRow}>
            <Ionicons name="checkmark-circle" size={16} color="#00E699" />
            <Text style={styles.engineName}>YouTube Restricted</Text>
            <Text style={styles.engineStatus}>restrict.youtube.com</Text>
          </View>
          <View style={styles.engineRow}>
            <Ionicons name="checkmark-circle" size={16} color="#00E699" />
            <Text style={styles.engineName}>DuckDuckGo Safe</Text>
            <Text style={styles.engineStatus}>safe.duckduckgo.com</Text>
          </View>
        </View>

        {/* Live DNS Verification */}
        <Text style={styles.sectionHeader}>LIVE DNS VERIFICATION</Text>
        <TouchableOpacity
          style={styles.testBtn}
          onPress={handleSimulateTest}
          disabled={isTesting}
          activeOpacity={0.7}
        >
          {isTesting ? (
            <ActivityIndicator size="small" color="#10B981" />
          ) : (
            <>
              <MaterialCommunityIcons name="shield-search" size={18} color="#10B981" />
              <Text style={styles.testBtnText}>Verify Live DNS Blocking</Text>
            </>
          )}
        </TouchableOpacity>

        {testResult && (
          <View style={styles.testResultBox}>
            <Ionicons name="shield-checkmark" size={16} color="#00E699" />
            <Text style={styles.testResultText}>{testResult}</Text>
          </View>
        )}
      </ScrollView>

      {/* Custom Blocklist / Allowlist Modal */}
      <Modal visible={showListModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Custom Rule Engine</Text>
              <TouchableOpacity onPress={() => setShowListModal(false)}>
                <Ionicons name="close-circle" size={22} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            {/* List Type Tabs */}
            <View style={styles.listTypeTabs}>
              <TouchableOpacity
                style={[styles.listTab, listType === 'block' && styles.listTabActive]}
                onPress={() => setListType('block')}
              >
                <Text style={[styles.listTabText, listType === 'block' && styles.listTabTextActive]}>
                  Blocked Domains ({customBlocked.length})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.listTab, listType === 'allow' && styles.listTabActive]}
                onPress={() => setListType('allow')}
              >
                <Text style={[styles.listTabText, listType === 'allow' && styles.listTabTextActive]}>
                  Allowed Domains ({customAllowed.length})
                </Text>
              </TouchableOpacity>
            </View>

            {/* Domain Input */}
            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                placeholder="e.g. distractingnews.com"
                placeholderTextColor="#64748B"
                value={domainInput}
                onChangeText={setDomainInput}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TouchableOpacity style={styles.addDomainBtn} onPress={handleAddCustomDomain}>
                <Ionicons name="add" size={20} color="#070A11" />
              </TouchableOpacity>
            </View>

            {/* Domains List */}
            <ScrollView style={{ maxHeight: 220 }} showsVerticalScrollIndicator={false}>
              {(listType === 'block' ? customBlocked : customAllowed).length === 0 ? (
                <Text style={styles.emptyListText}>No custom {listType}ed domains.</Text>
              ) : (
                (listType === 'block' ? customBlocked : customAllowed).map((d) => (
                  <View key={d} style={styles.domainItem}>
                    <Text style={styles.domainText}>{d}</Text>
                    <TouchableOpacity onPress={() => handleRemoveCustomDomain(d, listType)}>
                      <Ionicons name="trash-outline" size={16} color="#EF4444" />
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
      {/* VPN Prominent Disclosure Modal (Google Play VpnService Policy) */}
      <Modal
        visible={showVpnDisclosure}
        transparent
        animationType="fade"
        onRequestClose={() => setShowVpnDisclosure(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Safe Internet VPN Disclosure</Text>
              <TouchableOpacity onPress={() => setShowVpnDisclosure(false)}>
                <Ionicons name="close-circle" size={22} color="#94A3B8" />
              </TouchableOpacity>
            </View>
            <Text style={{ color: '#CBD5E1', fontSize: 13, lineHeight: 19, marginBottom: 12 }}>
              NeuroNinja uses Android&apos;s local <Text style={{ fontWeight: '800', color: '#00E699' }}>VpnService</Text> exclusively on your device to filter DNS requests for Safe Internet &amp; Parental Controls.
              {'\n\n'}• No remote VPN proxy server is used.
              {'\n'}• Browsing history and DNS queries are never uploaded, sold, or shared.
              {'\n'}• You can disable protection at any time.
            </Text>
            <TouchableOpacity
              style={[styles.toggleBtn, styles.toggleBtnInactive, { marginTop: 4 }]}
              onPress={() => {
                setVpnConsentAccepted(true);
                setShowVpnDisclosure(false);
                void AsyncStorage.setItem('@nn_vpn_disclosure_v1', '1');
                void activateVpnAfterConsent();
              }}
            >
              <Text style={[styles.toggleBtnText, { color: '#070A11' }]}>Agree &amp; Activate Shield</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBadge: {
    fontSize: 9,
    fontWeight: '800',
    color: theme.primary,
    letterSpacing: 0.8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: theme.textPrimary,
    marginTop: 2,
  },
  listBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    padding: 16,
    paddingBottom: 40,
  },
  heroCard: {
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    marginBottom: 16,
  },
  heroCardActive: {
    backgroundColor: theme.primarySoft,
    borderColor: 'rgba(0, 230, 153, 0.3)',
  },
  heroCardInactive: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  shieldIconBox: {
    width: 60,
    height: 60,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shieldIconBoxActive: {
    backgroundColor: theme.primarySoft,
  },
  shieldIconBoxInactive: {
    backgroundColor: theme.cardBorder,
  },
  heroSub: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.textMuted,
    letterSpacing: 0.8,
  },
  heroTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: theme.textPrimary,
    marginTop: 2,
  },
  heroDesc: {
    fontSize: 11,
    color: theme.textSecondary,
    marginTop: 4,
    lineHeight: 16,
  },
  toggleBtn: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
  },
  toggleBtnActive: {
    backgroundColor: theme.danger,
  },
  toggleBtnInactive: {
    backgroundColor: theme.primary,
  },
  toggleBtnText: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  counterGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  counterCard: {
    flex: 1,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 12,
    alignItems: 'center',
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
  counterNum: {
    fontSize: 18,
    fontWeight: '900',
    color: theme.textPrimary,
  },
  counterLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: theme.textMuted,
    marginTop: 4,
    textAlign: 'center',
  },
  sectionHeader: {
    fontSize: 11,
    fontWeight: '800',
    color: theme.textMuted,
    letterSpacing: 0.8,
    marginBottom: 8,
    marginTop: 6,
  },
  categoryCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    marginBottom: 20,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  catIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.textPrimary,
  },
  catDesc: {
    fontSize: 11,
    color: theme.textMuted,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: theme.surfaceElevated,
    marginVertical: 10,
  },
  safeSearchCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    gap: 10,
    marginBottom: 20,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  engineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  engineName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: theme.textPrimary,
  },
  engineStatus: {
    fontSize: 11,
    color: theme.primary,
    fontWeight: '600',
  },
  testBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 153, 0.3)',
    borderRadius: 12,
    paddingVertical: 12,
    marginBottom: 10,
  },
  testBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.primary,
  },
  testResultBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
    borderRadius: 10,
    padding: 10,
    marginBottom: 20,
  },
  testResultText: {
    flex: 1,
    fontSize: 11,
    color: theme.primary,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    padding: 20,
  },
  modalBox: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: theme.textPrimary,
  },
  listTypeTabs: {
    flexDirection: 'row',
    backgroundColor: theme.surfaceElevated,
    borderRadius: 10,
    padding: 4,
    marginBottom: 14,
  },
  listTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  listTabActive: {
    backgroundColor: theme.primary,
  },
  listTabText: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.textSecondary,
  },
  listTabTextActive: {
    color: '#06120E',
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  input: {
    flex: 1,
    backgroundColor: theme.surfaceElevated,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: theme.textPrimary,
    fontSize: 13,
  },
  addDomainBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyListText: {
    fontSize: 12,
    color: theme.textMuted,
    textAlign: 'center',
    marginVertical: 14,
  },
  domainItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: theme.surfaceElevated,
  },
  domainText: {
    fontSize: 13,
    color: theme.textPrimary,
  },
});
