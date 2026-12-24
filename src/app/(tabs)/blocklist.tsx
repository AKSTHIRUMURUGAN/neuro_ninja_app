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
  AppState,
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
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { BottomTabInset, NinjaPalette, type NinjaThemeTokens } from '../../constants/theme';
import { blockerEngine } from '../../services/blocker/blocker-engine';
import { AppIcon } from '../../components/ui/app-icon';
import { AppConfigModal } from '../../components/armory/app-config-modal';
import { FocusSchedulesModal } from '../../components/armory/FocusSchedulesModal';
import { InlineGateUnlockPanel } from '../../components/armory/InlineGateUnlockPanel';
import { CozyScreenBackdrop } from '../../components/ui/CozyScreenBackdrop';
import { CozyGlassCard, getCozyCardStyle } from '../../components/ui/CozyGlassKit';
import { AppBlockPickerModal } from '../../components/focus/AppBlockPickerModal';
import { syncActiveFocusSchedules } from '../../services/blocker/focus-schedule-service';
import { getHabits } from '../../services/habits/habit-service';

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
  const styles = useThemedStyles(createStyles);
  const { theme } = useNinjaTheme();
  const { showToast } = useNinjaAlert();
  const {
    settings,
    isArmed,
    toggleShield,
    grantUnlock,
    setIOSSelection,
    setAndroidSelection,
    updateQuotaPolicy,
  } = useNinja();

  // Android state
  const [installedApps, setInstalledApps] = useState<AndroidBlockableApp[]>([]);
  const [loadingApps, setLoadingApps] = useState(Platform.OS === 'android');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode] = useState<'all' | 'sealed' | 'social' | 'video'>('all');
  const [selectedAppForConfig, setSelectedAppForConfig] = useState<AndroidBlockableApp | null>(null);
  const [schedulesOpen, setSchedulesOpen] = useState(false);
  const [appPickerOpen, setAppPickerOpen] = useState(false);
  const [todayUsageMap, setTodayUsageMap] = useState<Record<string, number>>({});
  const [expandedPkg, setExpandedPkg] = useState<string | null>(null);
  const [unlockedUntilMap, setUnlockedUntilMap] = useState<Record<string, number>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [streakDays, setStreakDays] = useState(0);
  const timeSavedMins = Math.max(0, (settings.totalInterceptsCount || 0) * 6);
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
      setStrictProtections((prev) => {
        if (prev.blockUninstall === activeAdmin) return prev;
        const next = { ...prev, blockUninstall: activeAdmin };
        void AsyncStorage.setItem('@neuro_ninja_strict_protections_v1', JSON.stringify(next));
        return next;
      });
    }).catch(() => {});
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void blockerEngine.isDeviceAdminActive().then((activeAdmin) => {
          setStrictProtections((prev) => {
            if (prev.blockUninstall === activeAdmin) return prev;
            const next = { ...prev, blockUninstall: activeAdmin };
            void AsyncStorage.setItem('@neuro_ninja_strict_protections_v1', JSON.stringify(next));
            return next;
          });
        }).catch(() => {});
      }
    });
    void getHabits().then((habits) => {
      const best = habits.reduce((max, h) => Math.max(max, h.streak || 0), 0);
      setStreakDays(best);
    }).catch(() => {});
    return () => appSub.remove();
  }, []);

  const handleUnlock5Min = async (pkg: string, methodLabel: string) => {
    try {
      await grantUnlock(5, pkg);
    } catch {}
    const now = Date.now();
    setNowMs(now);
    setUnlockedUntilMap((prev) => ({ ...prev, [pkg]: now + 5 * 60 * 1000 }));
    setExpandedPkg(null);
    showToast({
      title: 'Unlocked for 5 Minutes',
      message: `${methodLabel} completed! Focus gate passed.`,
      type: 'success',
      icon: 'lock-open-check',
    });
  };

  const toggleStrictProtection = async (key: 'blockUninstall' | 'blockSplitScreen' | 'blockFloatingWindow') => {
    if (key === 'blockUninstall') {
      const currentlyActive = await blockerEngine.isDeviceAdminActive();
      if (!currentlyActive) {
        showToast({
          title: 'Android Device Admin',
          message: 'Tap "Activate" on the Android screen to prevent uninstall.',
          type: 'shield',
          icon: 'shield-lock',
        });
        const opened = await blockerEngine.requestDeviceAdmin();
        if (!opened) {
          showToast({
            title: 'Could Not Open Settings',
            message: 'Enable NeuroNinja under Settings → Security → Device Admin.',
            type: 'warning',
            icon: 'alert-circle-outline',
          });
        }
        return;
      }
      // Already active — sync real status from Android
      setStrictProtections((prev) => ({ ...prev, blockUninstall: true }));
      showToast({
        title: 'Uninstall Protection Active',
        message: 'Disable it in Android Device Admin settings if needed.',
        type: 'info',
        icon: 'shield-check',
      });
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
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.bg }]}>
      <CozyScreenBackdrop />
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
        </View>
      </View>

      {/* Top Armory Status Strip: Shield ON/OFF, Time Saved, Streak */}
      <CozyGlassCard
        blurred
        style={{
          marginHorizontal: 16,
          marginBottom: 10,
          padding: 12,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <TouchableOpacity
          onPress={() => void toggleShield()}
          style={{
            flex: 1.2,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            paddingVertical: 10,
            borderRadius: 999,
            backgroundColor: isArmed ? theme.primary : theme.glassChipBg ?? theme.surface,
          }}
        >
          <MaterialCommunityIcons
            name={isArmed ? 'shield-check' : 'shield-off-outline'}
            size={16}
            color={isArmed ? theme.primaryText : theme.textMuted}
          />
          <Text style={{ fontSize: 12.5, fontWeight: '800', color: isArmed ? theme.primaryText : theme.textSecondary }}>
            {isArmed ? 'Shield ON' : 'Shield OFF'}
          </Text>
        </TouchableOpacity>
        <View
          style={{
            flex: 1,
            paddingVertical: 10,
            borderRadius: 999,
            backgroundColor: theme.glassChipBg ?? theme.surface,
            alignItems: 'center',
          }}
        >
          <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.textPrimary }}>
            {timeSavedMins}m Saved
          </Text>
        </View>
        <View
          style={{
            flex: 1,
            paddingVertical: 10,
            borderRadius: 999,
            backgroundColor: theme.glassChipBg ?? theme.surface,
            alignItems: 'center',
          }}
        >
          <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.warning }}>
            {streakDays}d Streak
          </Text>
        </View>
      </CozyGlassCard>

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
        /* Android View: Regain-Style Clean Blocks Hierarchy */
        <View style={styles.androidContainer}>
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
              contentContainerStyle={{ paddingBottom: 110 }}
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
                          <Text style={[styles.regainAddPillText, active && { color: theme.primaryText }]}>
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
                        thumbColor={strictProtections[prot.key] ? theme.primary : theme.textMuted}
                        trackColor={{ false: theme.cardBorder, true: theme.primarySoft }}
                      />
                    </View>
                  ))}

                  <Text style={[styles.regainSectionTitle, { marginTop: 10 }]}>ALL INSTALLED APPS (A–Z)</Text>
                  <View style={[styles.searchRow, { marginBottom: 4 }]}>
                    <MaterialCommunityIcons name="magnify" size={20} color={theme.textMuted} />
                    <TextInput
                      style={styles.searchInput}
                      placeholder="Search apps by name..."
                      placeholderTextColor={theme.textMuted}
                      value={searchQuery}
                      onChangeText={setSearchQuery}
                    />
                    {searchQuery.length > 0 && (
                      <TouchableOpacity onPress={() => setSearchQuery('')}>
                        <MaterialCommunityIcons name="close-circle" size={18} color={theme.textMuted} />
                      </TouchableOpacity>
                    )}
                  </View>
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

                const isExpanded = expandedPkg === app.packageName;
                const tempUnlocked = (unlockedUntilMap[app.packageName] ?? 0) > nowMs;

                return (
                  <View>
                    <TouchableOpacity
                      style={[styles.appRow, isBlocked && styles.appRowBlocked]}
                      activeOpacity={0.7}
                      onPress={() =>
                        setExpandedPkg((prev) => (prev === app.packageName ? null : app.packageName))
                      }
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
                          {tempUnlocked ? (
                            <View style={styles.vaultBadge}>
                              <Text style={styles.vaultBadgeText}>5M PASS</Text>
                            </View>
                          ) : isDoom ? (
                            <View style={styles.doomBadge}>
                              <MaterialCommunityIcons name="fire" size={10} color="#EF4444" />
                              <Text style={styles.doomBadgeText}>DOOM</Text>
                            </View>
                          ) : (
                            <View style={styles.vaultBadge}>
                              <MaterialCommunityIcons name="shield-lock" size={10} color={theme.primary} />
                              <Text style={styles.vaultBadgeText}>{isBlocked ? 'SEALED' : 'OPEN'}</Text>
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
                          <MaterialCommunityIcons name="shield-edit-outline" size={18} color={theme.textSecondary} />
                        </TouchableOpacity>
                        <Switch
                          value={isBlocked}
                          onValueChange={() => toggleAndroidPackage(app.packageName)}
                          thumbColor={isBlocked ? theme.primary : theme.textMuted}
                          trackColor={{ false: theme.cardBorder, true: theme.primarySoft }}
                        />
                      </View>
                    </TouchableOpacity>
                    {isExpanded ? (
                      <InlineGateUnlockPanel
                        appName={app.name}
                        packageName={app.packageName}
                        onUnlock5Min={handleUnlock5Min}
                        onOpenConfig={() => setSelectedAppForConfig(app)}
                      />
                    ) : null}
                  </View>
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

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.bg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  badge: {
    color: theme.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  title: {
    fontSize: 26,
    fontWeight: '900',
    color: theme.textPrimary,
  },
  countBadge: {
    backgroundColor: theme.primarySoft,
    borderWidth: 1,
    borderColor: theme.primaryGlow,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  countBadgeText: {
    color: theme.primary,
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
    ...getCozyCardStyle(theme, { radius: 18, padding: 8, subCard: true }),
    paddingHorizontal: 6,
  },
  bundleText: {
    color: theme.textPrimary,
    fontSize: 11,
    fontWeight: '700',
  },
  quotaTrack: {
    height: 4,
    borderRadius: 999,
    backgroundColor: theme.cardBorder,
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
    color: theme.textSecondary,
    fontSize: 13,
    marginBottom: 16,
  },
  previewContainer: {
    backgroundColor: theme.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    marginBottom: 20,
  },
  previewTitle: {
    color: theme.textMuted,
    fontSize: 11,
    fontWeight: 'bold',
    letterSpacing: 1,
    marginBottom: 10,
  },
  pickerContainer: {
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  profilesSection: {
    marginBottom: 16,
  },
  profilesTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.textSecondary,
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
    backgroundColor: theme.surface,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  profileBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.textPrimary,
  },
  androidContainer: {
    flex: 1,
    padding: 16,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    color: theme.textPrimary,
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
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  chipActive: {
    backgroundColor: theme.primarySoft,
    borderColor: theme.primary,
  },
  chipText: {
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextActive: {
    color: theme.primary,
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
    color: theme.warning,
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
    paddingHorizontal: 12,
    marginBottom: 8,
    borderRadius: 20,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
    borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: theme.isDark ? 0.45 : 0.7,
    shadowRadius: 10,
    elevation: theme.isDark ? 2 : 1,
  },
  appRowBlocked: {
    backgroundColor: theme.isDark ? 'rgba(0, 230, 153, 0.06)' : theme.primarySoft,
    borderColor: theme.primaryGlow,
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
    color: theme.danger,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  vaultBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: theme.primarySoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: theme.primaryGlow,
  },
  vaultBadgeText: {
    color: theme.primary,
    fontSize: 9.5,
    fontWeight: '700',
  },
  customBadge: {
    backgroundColor: theme.surface,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  customBadgeText: {
    color: theme.textSecondary,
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
    borderRadius: 10,
    backgroundColor: theme.surfaceElevated,
  },
  appIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appLabel: {
    fontSize: 15,
    fontWeight: 'bold',
    color: theme.textPrimary,
  },
  appPackage: {
    fontSize: 11,
    color: theme.textMuted,
  },
  loadingBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    color: theme.textSecondary,
    fontSize: 13,
  },
  emptyBox: {
    padding: 32,
    alignItems: 'center',
  },
  emptyText: {
    color: theme.textMuted,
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
    color: theme.textPrimary,
    fontSize: 15,
    fontWeight: '900',
    marginBottom: 2,
  },
  addAppLink: {
    color: theme.primary,
    fontSize: 13,
    fontWeight: '800',
  },
  regainBlockCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...getCozyCardStyle(theme, { radius: 24, padding: 14 }),
    paddingVertical: 13,
  },
  regainCardTitle: {
    color: theme.textPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
  regainCardSub: {
    color: theme.textMuted,
    fontSize: 11.5,
    marginTop: 2,
  },
  regainAddPill: {
    backgroundColor: theme.surface,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  regainAddPillActive: {
    backgroundColor: theme.primary,
    borderColor: theme.primary,
  },
  regainAddPillText: {
    color: theme.textPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  bottomCtaBar: {
    paddingTop: 10,
    paddingBottom: BottomTabInset + 12,
    backgroundColor: 'transparent',
  },
  startFocusBottomBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.textPrimary,
    borderRadius: 999,
    paddingVertical: 14,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 6,
  },
  startFocusBottomText: {
    color: theme.bg,
    fontSize: 15,
    fontWeight: '900',
  },
});
