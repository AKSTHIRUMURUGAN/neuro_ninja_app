import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  FlatList,
  Platform,
  TextInput,
  Switch,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  FamilyActivityPickerView,
  BlockedAppsNativeList,
  type FamilyActivityPickerSelectionEvent,
  type AndroidBlockableApp,
} from 'expo-app-blocker';

import { useNinja } from '../../context/ninja-context';
import { NinjaPalette } from '../../constants/theme';
import { blockerEngine } from '../../services/blocker/blocker-engine';
import { AppIcon } from '../../components/ui/app-icon';
import { AppConfigModal } from '../../components/armory/app-config-modal';
import { FocusSchedulesModal } from '../../components/armory/FocusSchedulesModal';
import { AppBlockPickerModal } from '../../components/focus/AppBlockPickerModal';
import { syncActiveFocusSchedules } from '../../services/blocker/focus-schedule-service';

const COMMON_DISTRACTIONS = [
  { name: 'Instagram', pkg: 'com.instagram.android' },
  { name: 'TikTok', pkg: 'com.zhiliaoapp.musically' },
  { name: 'YouTube', pkg: 'com.google.android.youtube' },
  { name: 'X / Twitter', pkg: 'com.twitter.android' },
  { name: 'Reddit', pkg: 'com.reddit.frontpage' },
  { name: 'Facebook', pkg: 'com.facebook.katana' },
  { name: 'Snapchat', pkg: 'com.snapchat.android' },
];

export default function BlocklistScreen() {
  const {
    settings,
    setIOSSelection,
    setAndroidSelection,
    updateQuotaPolicy,
  } = useNinja();

  // Android state
  const [installedApps, setInstalledApps] = useState<AndroidBlockableApp[]>([]);
  const [loadingApps, setLoadingApps] = useState(Platform.OS === 'android');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'sealed' | 'social' | 'video'>('all');
  const [selectedAppForConfig, setSelectedAppForConfig] = useState<AndroidBlockableApp | null>(null);
  const [schedulesOpen, setSchedulesOpen] = useState(false);
  const [appPickerOpen, setAppPickerOpen] = useState(false);
  const [todayUsageMap, setTodayUsageMap] = useState<Record<string, number>>({});
  const [strictProtections, setStrictProtections] = useState({
    blockUninstall: false,
    blockSplitScreen: false,
    blockFloatingWindow: false,
  });

  useEffect(() => {
    void AsyncStorage.getItem('@neuro_ninja_strict_protections_v1').then((raw) => {
      if (raw) {
        try {
          setStrictProtections((prev) => ({ ...prev, ...JSON.parse(raw) }));
        } catch {}
      }
    });
    void blockerEngine.isDeviceAdminActive().then((activeAdmin) => {
      if (activeAdmin) {
        setStrictProtections((prev) => ({ ...prev, blockUninstall: true }));
      }
    }).catch(() => {});
  }, []);

  const toggleStrictProtection = async (key: 'blockUninstall' | 'blockSplitScreen' | 'blockFloatingWindow') => {
    if (key === 'blockUninstall' && !strictProtections.blockUninstall) {
      const granted = await blockerEngine.requestDeviceAdmin();
      const next = { ...strictProtections, blockUninstall: granted };
      setStrictProtections(next);
      void AsyncStorage.setItem('@neuro_ninja_strict_protections_v1', JSON.stringify(next));
      return;
    }
    const next = { ...strictProtections, [key]: !strictProtections[key] };
    setStrictProtections(next);
    void AsyncStorage.setItem('@neuro_ninja_strict_protections_v1', JSON.stringify(next));
  };

  useEffect(() => {
    let active = true;
    if (Platform.OS === 'android') {
      void blockerEngine.getRealUsageStats().then((stats) => {
        if (active && stats?.appUsageMinutes) {
          setTodayUsageMap(stats.appUsageMinutes);
        }
      }).catch(() => {});
      void syncActiveFocusSchedules(settings.androidBlockedPackages).catch(() => {});
      blockerEngine.getInstalledApps().then((apps) => {
        if (active) {
          setInstalledApps(apps);
          setLoadingApps(false);
          if (apps.length > 0) {
            const installedSet = new Set(apps.map((a) => a.packageName));
            const pruned = settings.androidBlockedPackages.filter((pkg) => installedSet.has(pkg));
            if (pruned.length !== settings.androidBlockedPackages.length) {
              void setAndroidSelection(pruned);
            }
          }
        }
      });
    }
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // iOS Handlers
  const handleIOSSelectionChange = async (event: FamilyActivityPickerSelectionEvent) => {
    const items = event.items ?? [];
    await setIOSSelection(event.selectionData, items);
  };

  // Android Handlers
  const toggleAndroidPackage = async (packageName: string) => {
    const current = new Set(settings.androidBlockedPackages);
    if (current.has(packageName)) {
      current.delete(packageName);
    } else {
      current.add(packageName);
    }
    await setAndroidSelection(Array.from(current));
  };

  const handleApplyProfile = async (profile: 'work' | 'study' | 'detox' | 'clear') => {
    if (profile === 'clear') {
      await setAndroidSelection([]);
      return;
    }
    const filterToInstalled = (pkgs: string[]) => {
      if (installedApps.length === 0) return pkgs;
      const installedSet = new Set(installedApps.map((a) => a.packageName));
      return pkgs.filter((pkg) => installedSet.has(pkg));
    };

    const socialPkgs = filterToInstalled([
      'com.instagram.android',
      'com.zhiliaoapp.musically',
      'com.google.android.youtube',
      'com.twitter.android',
      'com.reddit.frontpage',
      'com.facebook.katana',
      'com.snapchat.android',
    ]);
    if (profile === 'work') {
      await setAndroidSelection(socialPkgs);
    } else if (profile === 'study') {
      const studyPkgs = Array.from(
        new Set([...socialPkgs, ...filterToInstalled(['com.netflix.mediaclient', 'com.spotify.music'])])
      );
      await setAndroidSelection(studyPkgs);
    } else if (profile === 'detox') {
      // Seal all common distractions + any installed non-system apps
      const allDetected = Array.from(new Set([...socialPkgs, ...installedApps.map(a => a.packageName)]));
      await setAndroidSelection(allDetected);
    }
  };

  const handleSelectCommonPresets = async () => {
    const installedSet = new Set(installedApps.map((a) => a.packageName));
    const set = new Set(
      installedApps.length > 0
        ? settings.androidBlockedPackages.filter((p) => installedSet.has(p))
        : settings.androidBlockedPackages
    );
    COMMON_DISTRACTIONS.forEach((d) => {
      if (installedApps.length === 0 || installedSet.has(d.pkg)) {
        set.add(d.pkg);
      }
    });
    await setAndroidSelection(Array.from(set));
  };

  const handleToggleSmartBundle = async (bundle: 'social' | 'short_video' | 'games') => {
    const matchers: Record<'social' | 'short_video' | 'games', string[]> = {
      social: ['instagram', 'twitter', 'reddit', 'facebook', 'snapchat', 'threads', 'musically', 'whatsapp'],
      short_video: ['instagram', 'youtube', 'musically', 'tiktok', 'moj', 'josh', 'sharechat'],
      games: ['game', 'pubg', 'bgmi', 'freefire', 'roblox', 'clash', 'candy', 'ludo', 'minecraft'],
    };
    const keys = matchers[bundle];
    const matchedPkgs = installedApps
      .filter((a) => {
        const p = a.packageName.toLowerCase();
        const n = a.name.toLowerCase();
        return keys.some((k) => p.includes(k) || n.includes(k));
      })
      .map((a) => a.packageName);

    if (matchedPkgs.length === 0) return;
    const current = new Set(settings.androidBlockedPackages);
    const allAlreadySealed = matchedPkgs.every((p) => current.has(p));
    if (allAlreadySealed) {
      matchedPkgs.forEach((p) => current.delete(p));
    } else {
      matchedPkgs.forEach((p) => current.add(p));
    }
    await setAndroidSelection(Array.from(current));
  };

  const installedSealedCount =
    installedApps.length > 0
      ? installedApps.filter((a) => settings.androidBlockedPackages.includes(a.packageName)).length
      : settings.androidBlockedPackages.length;

  const filteredApps = installedApps.filter((app) => {
    const matchesSearch =
      app.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      app.packageName.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;
    const isSealed = settings.androidBlockedPackages.includes(app.packageName);
    const pkgLower = app.packageName.toLowerCase();
    const nameLower = app.name.toLowerCase();
    if (filterMode === 'sealed') return isSealed;
    if (filterMode === 'social') {
      return (
        pkgLower.includes('instagram') ||
        pkgLower.includes('twitter') ||
        pkgLower.includes('reddit') ||
        pkgLower.includes('facebook') ||
        pkgLower.includes('snapchat') ||
        pkgLower.includes('threads') ||
        pkgLower.includes('musically') ||
        nameLower.includes('social')
      );
    }
    if (filterMode === 'video') {
      return (
        pkgLower.includes('youtube') ||
        pkgLower.includes('netflix') ||
        pkgLower.includes('hotstar') ||
        pkgLower.includes('prime') ||
        pkgLower.includes('twitch') ||
        pkgLower.includes('game') ||
        nameLower.includes('video')
      );
    }
    return true;
  });

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <View>
          <Text style={styles.badge}>REGAIN SHIELD · ARMORY</Text>
          <Text style={styles.title}>Blocks</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TouchableOpacity
            style={styles.scheduleHeaderBtn}
            onPress={() => router.push('/focus/study-rooms' as any)}
          >
            <Ionicons name="people-outline" size={14} color="#00E699" />
            <Text style={[styles.scheduleHeaderBtnText, { color: '#00E699' }]}>Groups</Text>
          </TouchableOpacity>
          {Platform.OS === 'android' && (
            <TouchableOpacity
              style={styles.scheduleHeaderBtn}
              onPress={() => router.push('/focus/schedules' as any)}
            >
              <MaterialCommunityIcons name="calendar-clock" size={14} color="#60A5FA" />
              <Text style={styles.scheduleHeaderBtnText}>Schedules</Text>
            </TouchableOpacity>
          )}
          <View style={styles.countBadge}>
            <Text style={styles.countBadgeText}>
              {Platform.OS === 'ios'
                ? settings.iosBlockedItems.length
                : installedSealedCount}{' '}
              Sealed
            </Text>
          </View>
        </View>
      </View>

      {/* iOS View: Native Screen Time Family Activity Picker */}
      {Platform.OS === 'ios' ? (
        <ScrollView contentContainerStyle={styles.iosScroll}>
          <Text style={styles.instructionText}>
            Select distracting apps or entire categories to shield during focus sessions.
          </Text>

          {/* Active Blocked Preview Native List */}
          {settings.iosBlockedItems.length > 0 && (
            <View style={styles.previewContainer}>
              <Text style={styles.previewTitle}>Active Tokens</Text>
              <BlockedAppsNativeList
                items={settings.iosBlockedItems}
                selectionData={settings.iosSelectionData}
                style={{ minHeight: 60 }}
              />
            </View>
          )}

          {/* Inline Native Picker */}
          <View style={styles.pickerContainer}>
            <FamilyActivityPickerView
              initialSelection={settings.iosSelectionData}
              onSelectionChange={handleIOSSelectionChange}
              theme="dark"
              style={{ height: 480 }}
            />
          </View>
        </ScrollView>
      ) : (
        /* Android View: Categorized Installed Apps */
        <View style={styles.androidContainer}>
          {/* Quick Profile Switcher (Opal / Freedom Parity) */}
          <View style={styles.profilesSection}>
            <Text style={styles.profilesTitle}>DISCIPLINE PROFILES</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.profilesScroll}>
              <TouchableOpacity
                style={styles.profileBtn}
                onPress={() => handleApplyProfile('work')}
              >
                <MaterialCommunityIcons name="briefcase-outline" size={14} color="#60A5FA" />
                <Text style={styles.profileBtnText}>Work Mode</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.profileBtn}
                onPress={() => handleApplyProfile('study')}
              >
                <MaterialCommunityIcons name="book-open-outline" size={14} color="#00E699" />
                <Text style={styles.profileBtnText}>Study Mode</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.profileBtn}
                onPress={() => handleApplyProfile('detox')}
              >
                <MaterialCommunityIcons name="shield-lock-outline" size={14} color="#EF4444" />
                <Text style={styles.profileBtnText}>Total Detox</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.profileBtn, { borderColor: '#334155' }]}
                onPress={() => handleApplyProfile('clear')}
              >
                <MaterialCommunityIcons name="lock-open-outline" size={14} color="#94A3B8" />
                <Text style={[styles.profileBtnText, { color: '#94A3B8' }]}>Unseal All</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.profileBtn, { borderColor: '#F59E0B' }]}
                onPress={() => router.push('/lifeos/ai/eye-care' as any)}
              >
                <MaterialCommunityIcons name="eye-outline" size={14} color="#F59E0B" />
                <Text style={[styles.profileBtnText, { color: '#F59E0B' }]}>Eye Care</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.profileBtn, { borderColor: '#A78BFA' }]}
                onPress={() => router.push('/focus/study-rooms' as any)}
              >
                <MaterialCommunityIcons name="account-school-outline" size={14} color="#A78BFA" />
                <Text style={[styles.profileBtnText, { color: '#A78BFA' }]}>Study Rooms</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>

          {/* Regain-Style Smart Category Quick-Seal Bundles */}
          <View style={styles.bundlesRow}>
            <TouchableOpacity
              style={styles.bundleCard}
              onPress={() => void handleToggleSmartBundle('social')}
            >
              <MaterialCommunityIcons name="account-group-outline" size={15} color="#60A5FA" />
              <Text style={styles.bundleText}>Social Media</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.bundleCard}
              onPress={() => void handleToggleSmartBundle('short_video')}
            >
              <MaterialCommunityIcons name="movie-play-outline" size={15} color="#F43F5E" />
              <Text style={styles.bundleText}>Reels & Shorts</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.bundleCard}
              onPress={() => void handleToggleSmartBundle('games')}
            >
              <MaterialCommunityIcons name="gamepad-variant-outline" size={15} color="#A78BFA" />
              <Text style={styles.bundleText}>Games</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.searchRow}>
            <MaterialCommunityIcons name="magnify" size={20} color={NinjaPalette.textMuted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search apps by name..."
              placeholderTextColor={NinjaPalette.textMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <MaterialCommunityIcons name="close-circle" size={18} color={NinjaPalette.textMuted} />
              </TouchableOpacity>
            )}
          </View>

          {/* Filter Chips & Presets */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0, marginBottom: 10 }}
            contentContainerStyle={[styles.chipsRow, { paddingRight: 12, marginBottom: 0 }]}
          >
            <TouchableOpacity
              style={[styles.chip, filterMode === 'all' && styles.chipActive]}
              onPress={() => setFilterMode('all')}
            >
              <Text style={[styles.chipText, filterMode === 'all' && styles.chipTextActive]}>
                All
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.chip, filterMode === 'sealed' && styles.chipActive]}
              onPress={() => setFilterMode('sealed')}
            >
              <Text style={[styles.chipText, filterMode === 'sealed' && styles.chipTextActive]}>
                Sealed ({settings.androidBlockedPackages.length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.chip, filterMode === 'social' && styles.chipActive]}
              onPress={() => setFilterMode('social')}
            >
              <Text style={[styles.chipText, filterMode === 'social' && styles.chipTextActive]}>
                Social & Reels
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.chip, filterMode === 'video' && styles.chipActive]}
              onPress={() => setFilterMode('video')}
            >
              <Text style={[styles.chipText, filterMode === 'video' && styles.chipTextActive]}>
                Video & Games
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.presetChip} onPress={handleSelectCommonPresets}>
              <MaterialCommunityIcons name="flash" size={14} color={NinjaPalette.amber} />
              <Text style={styles.presetChipText}>Auto-Seal Top 7</Text>
            </TouchableOpacity>
          </ScrollView>

          {loadingApps ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator color={NinjaPalette.emerald} size="large" />
              <Text style={styles.loadingText}>Loading installed apps...</Text>
            </View>
          ) : (
            <FlatList
              style={styles.appList}
              data={filteredApps}
              keyExtractor={(item) => item.packageName}
              initialNumToRender={14}
              maxToRenderPerBatch={12}
              windowSize={7}
              contentContainerStyle={{ paddingBottom: 96 }}
              ListHeaderComponent={
                <View style={styles.regainBlocksDeck}>
                  {/* App Limits */}
                  <View style={styles.regainRowHeader}>
                    <Text style={styles.regainSectionTitle}>App Limits</Text>
                    <TouchableOpacity onPress={() => setAppPickerOpen(true)}>
                      <Text style={styles.addAppLink}>+ Add App</Text>
                    </TouchableOpacity>
                  </View>
                  {settings.androidBlockedPackages.length === 0 ? (
                    <TouchableOpacity
                      style={styles.regainBlockCard}
                      onPress={() => setAppPickerOpen(true)}
                    >
                      <Text style={styles.regainCardSub}>
                        No apps limited yet. Tap + Add App to set daily limits or block apps.
                      </Text>
                    </TouchableOpacity>
                  ) : (
                    settings.androidBlockedPackages.slice(0, 3).map((pkg) => {
                      const matched = installedApps.find((a) => a.packageName === pkg);
                      const limitM = settings.appQuotaPolicies[pkg]?.dailyLimitMinutes || settings.dailyQuotas[pkg] || 0;
                      return (
                        <View key={`limit_${pkg}`} style={styles.regainBlockCard}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.regainCardTitle}>{matched?.name || pkg.split('.').pop()}</Text>
                            <Text style={styles.regainCardSub}>
                              {limitM > 0 ? `${limitM}m Daily Limit` : 'Blocked during Focus'}
                            </Text>
                          </View>
                          <TouchableOpacity
                            style={styles.regainAddPill}
                            onPress={() => matched && setSelectedAppForConfig(matched)}
                          >
                            <Text style={styles.regainAddPillText}>+ Limit</Text>
                          </TouchableOpacity>
                        </View>
                      );
                    })
                  )}

                  {/* Block Shorts */}
                  <Text style={[styles.regainSectionTitle, { marginTop: 8 }]}>Block Shorts</Text>
                  {[
                    { label: 'YouTube Shorts', pkg: 'com.google.android.youtube', icon: 'logo-youtube', color: '#EF4444' },
                    { label: 'IG Reels', pkg: 'com.instagram.android', icon: 'logo-instagram', color: '#EC4899' },
                    { label: 'Snapchat Spotlight', pkg: 'com.snapchat.android', icon: 'logo-snapchat', color: '#FACC15' },
                  ].map((s) => {
                    const active = settings.androidBlockedPackages.includes(s.pkg);
                    return (
                      <View key={s.pkg} style={styles.regainBlockCard}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                          <Ionicons name={s.icon as any} size={20} color={s.color} />
                          <Text style={styles.regainCardTitle}>{s.label}</Text>
                        </View>
                        <TouchableOpacity
                          style={[styles.regainAddPill, active && styles.regainAddPillActive]}
                          onPress={() => void toggleAndroidPackage(s.pkg)}
                        >
                          <Text style={[styles.regainAddPillText, active && { color: '#070A11' }]}>
                            {active ? 'Blocked ✓' : '+ Add'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })}

                  {/* Other Blocks */}
                  <Text style={[styles.regainSectionTitle, { marginTop: 8 }]}>Other blocks</Text>
                  <View style={styles.regainBlockCard}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                      <Ionicons name="globe-outline" size={20} color="#94A3B8" />
                      <Text style={styles.regainCardTitle}>Block Websites</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.regainAddPill}
                      onPress={() => router.push('/guardian' as any)}
                    >
                      <Text style={styles.regainAddPillText}>+ Add</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Strict Mode Protections */}
                  <Text style={[styles.regainSectionTitle, { marginTop: 8 }]}>Strict mode protections</Text>
                  {[
                    {
                      key: 'blockUninstall' as const,
                      title: 'Block NeuroNinja app uninstall',
                      sub: 'Cannot uninstall or log out while Focus Shield is active',
                    },
                    {
                      key: 'blockSplitScreen' as const,
                      title: 'Block split screen',
                      sub: 'Cannot use blocked apps in split screen',
                    },
                    {
                      key: 'blockFloatingWindow' as const,
                      title: 'Block floating window',
                      sub: 'Cannot use blocked apps in floating window',
                    },
                  ].map((prot) => (
                    <View key={prot.key} style={styles.regainBlockCard}>
                      <View style={{ flex: 1, paddingRight: 10 }}>
                        <Text style={styles.regainCardTitle}>{prot.title}</Text>
                        <Text style={styles.regainCardSub}>{prot.sub}</Text>
                      </View>
                      <Switch
                        value={strictProtections[prot.key]}
                        onValueChange={() => void toggleStrictProtection(prot.key)}
                        thumbColor={strictProtections[prot.key] ? '#00E699' : '#94A3B8'}
                        trackColor={{ false: '#1E293B', true: 'rgba(0, 230, 153, 0.35)' }}
                      />
                    </View>
                  ))}

                  <Text style={[styles.regainSectionTitle, { marginTop: 10 }]}>ALL INSTALLED APPS (A–Z)</Text>
                </View>
              }
              ListEmptyComponent={
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyText}>No apps found matching criteria.</Text>
                </View>
              }
              renderItem={({ item: app }) => {
                const isBlocked = settings.androidBlockedPackages.includes(app.packageName);
                const policy = settings.appQuotaPolicies[app.packageName];
                const isDoom =
                  policy?.protectionMode === 'doom_barrier' ||
                  (!policy?.protectionMode &&
                    (app.name.toLowerCase().includes('instagram') ||
                      app.name.toLowerCase().includes('youtube') ||
                      app.name.toLowerCase().includes('tiktok') ||
                      app.name.toLowerCase().includes('reddit') ||
                      app.name.toLowerCase().includes('snapchat')));
                const hasCustom = policy?.hasCustomSecurity;
                const usedMins = Math.round(todayUsageMap[app.packageName] ?? 0);
                const limitMins = policy?.dailyLimitMinutes ?? 0;
                const usagePct = limitMins > 0 ? Math.min(100, Math.round((usedMins / limitMins) * 100)) : 0;

                return (
                  <TouchableOpacity
                    style={[styles.appRow, isBlocked && styles.appRowBlocked]}
                    activeOpacity={0.7}
                    onPress={() => setSelectedAppForConfig(app)}
                  >
                    <AppIcon
                      packageName={app.packageName}
                      appName={app.name}
                      iconBase64={app.iconBase64}
                      size={42}
                    />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <Text style={styles.appLabel}>{app.name}</Text>
                        {isDoom ? (
                          <View style={styles.doomBadge}>
                            <MaterialCommunityIcons name="fire" size={10} color="#EF4444" />
                            <Text style={styles.doomBadgeText}>DOOM</Text>
                          </View>
                        ) : (
                          <View style={styles.vaultBadge}>
                            <MaterialCommunityIcons name="shield-lock" size={10} color="#00E699" />
                            <Text style={styles.vaultBadgeText}>VAULT</Text>
                          </View>
                        )}
                        {hasCustom && (
                          <View style={styles.customBadge}>
                            <Text style={styles.customBadgeText}>CUSTOM LOCK</Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.appPackage} numberOfLines={1}>
                        {usedMins > 0 ? `${usedMins}m used today` : app.packageName}
                        {limitMins > 0 ? ` · ${limitMins}m limit` : ''}
                      </Text>
                      {limitMins > 0 && (
                        <View style={styles.quotaTrack}>
                          <View
                            style={[
                              styles.quotaFill,
                              {
                                width: `${usagePct}%`,
                                backgroundColor: usagePct >= 90 ? '#EF4444' : usagePct >= 65 ? '#F59E0B' : '#10B981',
                              },
                            ]}
                          />
                        </View>
                      )}
                    </View>
                    <View style={styles.rowActions}>
                      <TouchableOpacity
                        style={styles.gearBtn}
                        onPress={() => setSelectedAppForConfig(app)}
                      >
                        <MaterialCommunityIcons name="shield-edit-outline" size={18} color="#94A3B8" />
                      </TouchableOpacity>
                      <Switch
                        value={isBlocked}
                        onValueChange={() => toggleAndroidPackage(app.packageName)}
                        thumbColor={isBlocked ? NinjaPalette.emerald : '#94A3B8'}
                        trackColor={{ false: '#1E293B', true: 'rgba(0, 230, 153, 0.4)' }}
                      />
                    </View>
                  </TouchableOpacity>
                );
              }}
            />
          )}

          <AppConfigModal
            visible={!!selectedAppForConfig}
            app={selectedAppForConfig}
            isSealed={
              selectedAppForConfig
                ? settings.androidBlockedPackages.includes(selectedAppForConfig.packageName)
                : false
            }
            currentPolicy={
              selectedAppForConfig
                ? settings.appQuotaPolicies[selectedAppForConfig.packageName]
                : undefined
            }
            onToggleSeal={toggleAndroidPackage}
            onSavePolicy={updateQuotaPolicy}
            onClose={() => setSelectedAppForConfig(null)}
          />

          <FocusSchedulesModal
            visible={schedulesOpen}
            onClose={() => setSchedulesOpen(false)}
            defaultPackages={settings.androidBlockedPackages}
          />

          <AppBlockPickerModal
            visible={appPickerOpen}
            installedApps={installedApps}
            selectedPackages={settings.androidBlockedPackages}
            onChangePackages={(next) => void setAndroidSelection(next)}
            onClose={() => setAppPickerOpen(false)}
          />

          <View style={styles.bottomCtaBar}>
            <TouchableOpacity
              style={styles.startFocusBottomBtn}
              onPress={() => router.push('/focus/pomodoro' as any)}
            >
              <Ionicons name="play" size={16} color="#070A11" />
              <Text style={styles.startFocusBottomText}>Start Focus Timer</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#070A11',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
  },
  badge: {
    color: NinjaPalette.emerald,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  title: {
    fontSize: 26,
    fontWeight: '900',
    color: NinjaPalette.textPrimary,
  },
  countBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  countBadgeText: {
    color: NinjaPalette.emerald,
    fontWeight: 'bold',
    fontSize: 12,
  },
  scheduleHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(96, 165, 250, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.35)',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  scheduleHeaderBtnText: {
    color: '#60A5FA',
    fontSize: 11.5,
    fontWeight: '800',
  },
  bundlesRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  bundleCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#0E1523',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 11,
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  bundleText: {
    color: '#E2E8F0',
    fontSize: 11,
    fontWeight: '700',
  },
  quotaTrack: {
    height: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
    marginTop: 5,
    overflow: 'hidden',
  },
  quotaFill: {
    height: '100%',
    borderRadius: 999,
  },
  iosScroll: {
    padding: 20,
    paddingBottom: 40,
  },
  instructionText: {
    color: NinjaPalette.textSecondary,
    fontSize: 13,
    marginBottom: 16,
  },
  previewContainer: {
    backgroundColor: '#0F1829',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    marginBottom: 20,
  },
  previewTitle: {
    color: NinjaPalette.textMuted,
    fontSize: 11,
    fontWeight: 'bold',
    letterSpacing: 1,
    marginBottom: 10,
  },
  pickerContainer: {
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#0F1829',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  profilesSection: {
    marginBottom: 16,
  },
  profilesTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  profilesScroll: {
    gap: 8,
  },
  profileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0F1829',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  profileBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: NinjaPalette.textPrimary,
  },
  androidContainer: {
    flex: 1,
    padding: 16,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#0F1829',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    color: NinjaPalette.textPrimary,
    fontSize: 14,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
    alignItems: 'center',
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#0E1523',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  chipActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderColor: NinjaPalette.emerald,
  },
  chipText: {
    color: NinjaPalette.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextActive: {
    color: NinjaPalette.emerald,
    fontWeight: 'bold',
  },
  presetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
    marginLeft: 'auto',
  },
  presetChipText: {
    color: NinjaPalette.amber,
    fontSize: 12,
    fontWeight: 'bold',
  },
  appList: {
    flex: 1,
  },
  appRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.04)',
  },
  appRowBlocked: {
    backgroundColor: 'rgba(0, 230, 153, 0.02)',
  },
  doomBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  doomBadgeText: {
    color: '#EF4444',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  vaultBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  vaultBadgeText: {
    color: '#10B981',
    fontSize: 9.5,
    fontWeight: '700',
  },
  customBadge: {
    backgroundColor: '#162033',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  customBadgeText: {
    color: '#94A3B8',
    fontSize: 9.5,
    fontWeight: '700',
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  gearBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#0F172A',
  },
  appIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  appLabel: {
    fontSize: 15,
    fontWeight: 'bold',
    color: NinjaPalette.textPrimary,
  },
  appPackage: {
    fontSize: 11,
    color: NinjaPalette.textMuted,
  },
  loadingBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    color: NinjaPalette.textSecondary,
    fontSize: 13,
  },
  emptyBox: {
    padding: 32,
    alignItems: 'center',
  },
  emptyText: {
    color: NinjaPalette.textMuted,
    fontSize: 13,
  },
  regainBlocksDeck: {
    gap: 8,
    marginBottom: 14,
  },
  regainRowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  regainSectionTitle: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '900',
    marginBottom: 2,
  },
  addAppLink: {
    color: '#00E699',
    fontSize: 13,
    fontWeight: '800',
  },
  regainBlockCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0F1829',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  regainCardTitle: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '800',
  },
  regainCardSub: {
    color: '#64748B',
    fontSize: 11.5,
    marginTop: 2,
  },
  regainAddPill: {
    backgroundColor: '#162238',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: '#26354F',
  },
  regainAddPillActive: {
    backgroundColor: '#00E699',
    borderColor: '#00E699',
  },
  regainAddPillText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '800',
  },
  bottomCtaBar: {
    position: 'absolute',
    bottom: 14,
    left: 16,
    right: 16,
  },
  startFocusBottomBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderRadius: 999,
    paddingVertical: 14,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 6,
  },
  startFocusBottomText: {
    color: '#070A11',
    fontSize: 15,
    fontWeight: '900',
  },
});
