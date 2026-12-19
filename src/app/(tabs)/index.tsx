import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Platform,
  BackHandler,
  AppState,
  LayoutAnimation,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';

import { useNinja } from '../../context/ninja-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import * as Haptics from 'expo-haptics';
import { BrandLogo } from '../../components/ui/brand-logo';
import { ModuleGridCell } from '../../components/ui/ModuleGridCell';
import { CozyScreenBackdrop } from '../../components/ui/CozyScreenBackdrop';
import { CozyGlassCard, CozyPrimaryButton, getCozyCardStyle } from '../../components/ui/CozyGlassKit';
import { NinjaPalette, type NinjaThemeTokens } from '../../constants/theme';
import { LivingDojoScene } from '../../components/dojo/LivingDojoScene';
import {
  GhostHomeActivationCard,
  type GhostCardMode,
} from '../../components/dojo/GhostHomeActivationCard';
import { MoodWeatherBar } from '../../components/dojo/MoodWeatherBar';
import { CircularDayDial } from '../../components/cozy-widgets/CircularDayDial';
import { FlipTripPostcard } from '../../components/cozy-widgets/FlipTripPostcard';
import {
  checkLauncherStatus,
  promptSetDefaultLauncher,
} from '../../services/launcher/launcher-service';
import { LifeOSTodayBrief } from '../../components/lifeos/today-brief';
import { NinjaHudBar } from '../../components/ui/ninja-hud-bar';
import { unifiedGamificationEngine } from '../../services/gamification/unified-gamification-engine';
import { walletService } from '../../services/wallet/wallet-service';
import { getHabits, getTodayCompletedHabitCount } from '../../services/habits/habit-service';
import { goalService } from '../../services/goals/goal-service';
import type { GoalItem } from '../../services/goals/goal-types';
import { useQuickAdd } from '../../context/quickadd-context';
import {
  getKageQuickAddCount,
  subscribeDojoQuickAddRefresh,
} from '../../services/quickadd/quick-add-executor';
import {
  ALL_NINJA_MODULES,
  DEFAULT_DOJO_FAVORITES,
  getDojoFavorites,
  saveDojoFavorites,
} from '../../services/lifeos/module-registry';
import { CustomizeDojoModal } from '../../components/lifeos/CustomizeDojoModal';
import { PermissionHealthBanner } from '../../components/ui/PermissionHealthBanner';
import { blockerEngine } from '../../services/blocker/blocker-engine';

const GHOST_WAS_EVER_ACTIVE_KEY = '@nn_ghost_was_ever_active_v1';

export default function DojoScreen() {
  const router = useRouter();
  const { showToast } = useNinjaAlert();
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const {
    settings,
    isArmed,
    isUnlocked,
    unlockRemainingSeconds,
    toggleShield,
    relockNow,
  } = useNinja();

  const [, setRpgUnified] = React.useState<{
    level: number;
    belt: string;
    coins: number;
    stamina: number;
    maxStamina: number;
  } | null>(null);
  const [favoriteIds, setFavoriteIds] = React.useState<string[]>(DEFAULT_DOJO_FAVORITES);
  const [customizeOpen, setCustomizeOpen] = React.useState(false);
  const [habitsDoneToday, setHabitsDoneToday] = React.useState(0);
  const [habitsTotalToday, setHabitsTotalToday] = React.useState(8);
  const [kageAddCount, setKageAddCount] = React.useState(0);
  const [activeBossGoal, setActiveBossGoal] = React.useState<GoalItem | null>(null);
  const [isUserInteracting, setIsUserInteracting] = React.useState(false);
  const [ghostMode, setGhostMode] = React.useState<GhostCardMode>('first_time');
  const [pickerDismissedHelper, setPickerDismissedHelper] = React.useState(false);
  const awaitingPickerReturnRef = React.useRef(false);
  const { openQuickAdd, dojoBubbleOverride } = useQuickAdd();

  const refreshGhostStatus = React.useCallback(async () => {
    try {
      const [status, everActive] = await Promise.all([
        checkLauncherStatus(),
        AsyncStorage.getItem(GHOST_WAS_EVER_ACTIVE_KEY),
      ]);
      const isDefault = status.isDefault;
      if (isDefault) {
        await AsyncStorage.setItem(GHOST_WAS_EVER_ACTIVE_KEY, '1').catch(() => {});
        setPickerDismissedHelper(false);
        awaitingPickerReturnRef.current = false;
      } else if (awaitingPickerReturnRef.current) {
        setPickerDismissedHelper(true);
        awaitingPickerReturnRef.current = false;
      }

      const nextMode: GhostCardMode = isDefault
        ? 'active'
        : everActive === '1'
          ? 'turned_off'
          : 'first_time';

      setGhostMode((prev) => {
        if (prev !== nextMode) {
          LayoutAnimation.configureNext(LayoutAnimation.Presets.spring);
        }
        return nextMode;
      });
    } catch {
      // non-fatal
    }
  }, []);

  const loadDojoData = React.useCallback(async () => {
    const [rpg, bal, favs, habits, doneCount, addCount, bossGoal] = await Promise.all([
      unifiedGamificationEngine.getPlayerRpgState(),
      walletService.getBalance(),
      getDojoFavorites(),
      getHabits().catch(() => []),
      getTodayCompletedHabitCount().catch(() => 0),
      getKageQuickAddCount(),
      goalService.getActiveBossGoal().catch(() => null),
    ]);
    setRpgUnified({
      level: rpg.playerLevel,
      belt: rpg.ninjaBelt,
      coins: bal.coins,
      stamina: rpg.stamina,
      maxStamina: rpg.maxStamina,
    });
    setFavoriteIds(favs);
    setHabitsDoneToday(doneCount);
    setHabitsTotalToday(habits.length > 0 ? habits.length : 8);
    setKageAddCount(addCount);
    setActiveBossGoal(bossGoal);
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      void loadDojoData();
      void refreshGhostStatus();
      const unsub = subscribeDojoQuickAddRefresh(() => {
        void loadDojoData();
      });
      const appSub = AppState.addEventListener('change', (state) => {
        if (state === 'active') {
          void refreshGhostStatus();
        }
      });
      return () => {
        unsub();
        appSub.remove();
      };
    }, [loadDojoData, refreshGhostStatus])
  );

  const handlePressSetDefaultGhost = React.useCallback(() => {
    awaitingPickerReturnRef.current = true;
    const launched = promptSetDefaultLauncher();
    if (!launched) {
      setPickerDismissedHelper(true);
    }
  }, []);

  const favoriteModules = React.useMemo(
    () =>
      favoriteIds
        .map((id) => ALL_NINJA_MODULES.find((m) => m.id === id))
        .filter((m): m is NonNullable<typeof m> => Boolean(m)),
    [favoriteIds]
  );

  // Android hardware back & edge swipe back from Dojo root ALWAYS returns to Ghost Launcher
  useFocusEffect(
    React.useCallback(() => {
      if (Platform.OS !== 'android') return;
      const onBackPress = () => {
        router.replace('/focus/ghost-launcher' as any);
        return true;
      };
      const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
      return () => sub.remove();
    }, [router])
  );

  const handleSealNow = async () => {
    await relockNow();
    showToast({
      title: 'Focus Pass Sealed',
      message: 'Shield re-engaged across all applications.',
      type: 'shield',
      icon: 'shield-lock',
    });
  };

  const handleToggleShield = async () => {
    const nextState = !isArmed;
    await toggleShield();
    showToast({
      title: nextState ? 'Shield Armed' : 'Shield Disarmed',
      message: nextState
        ? 'All distraction sources sealed behind mindful gates.'
        : 'Shield lowered. Free access granted.',
      type: nextState ? 'shield' : 'warning',
      icon: nextState ? 'shield-check' : 'shield-off-outline',
    });
  };

  const totalAppsCount =
    Platform.OS === 'ios'
      ? settings.iosBlockedItems.length
      : settings.androidBlockedPackages.length;

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handleQuickFocus = async (minutes: number, label: string, strictMode = false) => {
    const pkgs = settings.androidBlockedPackages;
    if (Platform.OS === 'android' && pkgs.length > 0) {
      await blockerEngine.startFocusSessionLock({
        sessionName: label,
        endsAtMs: Date.now() + minutes * 60_000,
        strictMode,
        packages: pkgs,
      });
    }
    if (!isArmed) {
      await toggleShield();
    }
    showToast({
      title: `${label} Active`,
      message: `${minutes}m focus shield engaged across ${pkgs.length} sealed apps.`,
      type: 'shield',
      icon: 'timer-sand',
    });
  };

  const estimatedSavedMinutes = Math.max(0, (settings.totalInterceptsCount || 0) * 6);

  const handleRemoveFavourite = (id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setFavoriteIds((prev) => {
      const next = prev.filter((item) => item !== id);
      void saveDojoFavorites(next);
      return next;
    });
    showToast({
      title: 'Removed Favourite',
      message: 'Long-press any module in LifeOS to pin it back.',
      type: 'info',
      icon: 'star-off',
    });
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.bg }]}>
      <CozyScreenBackdrop />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        onScrollBeginDrag={() => setIsUserInteracting(true)}
        onScrollEndDrag={() => setIsUserInteracting(false)}
      >
        {/* Clean Cardless Header: Big Original Logo Left, Title & Subtitle Only */}
        <View style={styles.header}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, flex: 1 }}>
            <TouchableOpacity
              onPress={() => router.replace('/focus/ghost-launcher' as any)}
              activeOpacity={0.7}
            >
              <BrandLogo size={46} borderColor="transparent" />
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text style={styles.appTitle}>The Dojo</Text>
              <Text style={[styles.rankBadge, { color: theme.textSecondary, letterSpacing: 0.2 }]} numberOfLines={1}>
                {isArmed ? 'Shield Active' : 'Shield Paused'} · {estimatedSavedMinutes}m saved
              </Text>
            </View>
          </View>
        </View>

        {/* Global RPG Top HUD: Avatar/Level/XP -> Profile, Coins -> Wallet, Stones -> Citadel, Swords -> Bosses */}
        <NinjaHudBar />

        {/* Live 4-Permission Health Pill (hidden when all healthy) */}
        <PermissionHealthBanner />

        {/* 2. Kage Hero (Living Dojo Scene <= 240px) */}
        <LivingDojoScene
          completedHabitsToday={habitsDoneToday}
          totalHabitsToday={habitsTotalToday}
          kageAddCount={kageAddCount}
          dojoBubbleOverride={dojoBubbleOverride}
          isUserInteracting={isUserInteracting}
          onOpenQuickAdd={(mode, viaMascot) => openQuickAdd(mode, viaMascot)}
        />

        {/* 3. Shield Strip (Compact 1-row toggle + saved time) */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={handleToggleShield}
          style={[
            getCozyCardStyle(theme),
            {
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 14,
              paddingVertical: 12,
              marginBottom: 14,
            },
          ]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
            <MaterialCommunityIcons
              name={isArmed ? 'shield-check' : 'shield-off-outline'}
              size={22}
              color={isArmed ? theme.primary : theme.warning}
            />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '800', color: theme.textPrimary }}>
                {isArmed ? 'Shield Armed' : 'Shield Paused'}
              </Text>
              <Text style={{ fontSize: 11.5, color: theme.textSecondary }} numberOfLines={1}>
                {totalAppsCount} apps guarded · ~{estimatedSavedMinutes}m reclaimed
              </Text>
            </View>
          </View>
          <View
            style={{
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 999,
              backgroundColor: isArmed ? `${theme.primary}20` : `${theme.warning}22`,
            }}
          >
            <Text style={{ fontSize: 12, fontWeight: '800', color: isArmed ? theme.primary : theme.warning }}>
              {isArmed ? 'ON' : 'OFF'}
            </Text>
          </View>
        </TouchableOpacity>

        {/* Temporary Unlock Active Banner */}
        {isUnlocked && (
          <View style={styles.unlockBanner}>
            <View style={{ flex: 1 }}>
              <Text style={styles.unlockBannerTitle}>Focus Pass Active</Text>
              <Text style={styles.unlockBannerTime}>
                {unlockRemainingSeconds > 0
                  ? `${formatTime(unlockRemainingSeconds)} remaining`
                  : 'Time running on open apps'}
              </Text>
            </View>
            <TouchableOpacity style={styles.relockButton} onPress={handleSealNow}>
              <MaterialCommunityIcons name="lock" size={16} color="#070A11" />
              <Text style={styles.relockButtonText}>Seal Now</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* 4. Ghost Card (State 1 or State 3 when NOT default home) */}
        {ghostMode !== 'active' && (
          <GhostHomeActivationCard
            mode={ghostMode}
            pickerDismissedHelper={pickerDismissedHelper}
            onPressSetDefault={handlePressSetDefaultGhost}
            onPressOpenGhostSettings={() => router.push('/focus/ghost-launcher' as any)}
          />
        )}

        {/* 5. My Favourites */}
        <View style={[styles.sectionHeader, { marginTop: 4, marginBottom: 4 }]}>
          <Text style={styles.sectionTitle}>Your Dojo Favorites</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <TouchableOpacity onPress={() => setCustomizeOpen(true)}>
              <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '800' }}>Customize</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => router.push('/(tabs)/lifeos' as any)}>
              <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '800' }}>All in LifeOS →</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={{ paddingHorizontal: 8, paddingVertical: 6, rowGap: 20, marginBottom: 14 }}>
          {Array.from({ length: Math.ceil(Math.min(6, favoriteModules.length) / 3) }, (_, rowIdx) => {
            const rowItems = favoriteModules.slice(0, 6).slice(rowIdx * 3, rowIdx * 3 + 3);
            return (
              <View key={rowIdx} style={{ flexDirection: 'row', columnGap: 12 }}>
                {rowItems.map((mod) => (
                  <ModuleGridCell
                    key={mod.id}
                    item={{
                      id: mod.id,
                      title: mod.title,
                      statusText: mod.subtitle,
                      clayIcon: mod.clayIcon,
                      route: mod.route,
                    }}
                    titleColor={theme.textPrimary}
                    subtitleColor={theme.textMuted}
                    placeholderColor={theme.surfaceElevated}
                    onPress={(route) => router.push(route as any)}
                    onLongPress={handleRemoveFavourite}
                  />
                ))}
                {rowItems.length < 3
                  ? Array.from({ length: 3 - rowItems.length }, (__, padIdx) => (
                      <View key={`pad-${padIdx}`} style={{ flex: 1 }} />
                    ))
                  : null}
              </View>
            );
          })}
        </View>

        {/* 6. Ghost Active Strip (State 2: slim strip BELOW My Favourites) */}
        {ghostMode === 'active' && (
          <GhostHomeActivationCard
            mode="active"
            onPressSetDefault={handlePressSetDefaultGhost}
            onPressOpenGhostSettings={() => router.push('/focus/ghost-launcher' as any)}
          />
        )}

        {/* 7. Today (Mood Weather + LifeOS Today Brief) */}
        <MoodWeatherBar />

        {/* LifeOS Today Dashboard Brief */}
        <LifeOSTodayBrief />

        {/* 8. Boss Quest (linked to Active Goal With Why) */}
        <CozyGlassCard
          onPress={() => router.push('/lifeos/goals' as any)}
          style={{ marginBottom: 16 }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <Text style={{ color: theme.danger, fontSize: 11, fontWeight: '800', letterSpacing: 0.8 }}>
              DOJO BOSS QUEST
            </Text>
            <Text style={{ color: theme.textPrimary, fontSize: 12, fontWeight: '800' }}>
              {activeBossGoal ? `${Math.max(0, 100 - activeBossGoal.progress)}% HP Left` : 'Set a Goal'}
            </Text>
          </View>
          <Text style={{ color: theme.textPrimary, fontSize: 16, fontWeight: '800' }}>
            {activeBossGoal ? activeBossGoal.title : 'Create your first Goal with Why'}
          </Text>
          {activeBossGoal?.whyText ? (
            <Text style={{ color: theme.textSecondary, fontSize: 12.5, fontStyle: 'italic', marginTop: 2 }}>
              {activeBossGoal.whyText}
            </Text>
          ) : null}
          <View
            style={{
              height: 10,
              borderRadius: 999,
              backgroundColor: theme.bg,
              overflow: 'hidden',
              marginTop: 10,
            }}
          >
            <View
              style={{
                height: '100%',
                width: `${activeBossGoal ? Math.max(0, 100 - activeBossGoal.progress) : 100}%`,
                backgroundColor: theme.danger,
                borderRadius: 999,
              }}
            />
          </View>
        </CozyGlassCard>

        {/* Cozy Interactive Day Dial & Flip Trip Postcard */}
        <View style={{ alignItems: 'center', marginBottom: 14 }}>
          <CircularDayDial
            size={164}
            currentTitle={isArmed ? 'Deep work' : 'Focus ready'}
            remainingText={isUnlocked ? formatTime(unlockRemainingSeconds) : '20m left'}
            onPress={() => router.push('/lifeos/calendar' as any)}
          />
        </View>
        <FlipTripPostcard />

        {/* Master Shield Activation Center */}
        <CozyGlassCard blurred style={{ alignItems: 'center', marginBottom: 16 }}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handleToggleShield}
            style={[styles.shieldOrb, isArmed ? styles.shieldOrbArmed : styles.shieldOrbDisarmed]}
          >
            <MaterialCommunityIcons
              name={isArmed ? 'shield-check' : 'shield-off-outline'}
              size={64}
              color={isArmed ? theme.primaryText : theme.warning}
            />
          </TouchableOpacity>

          <Text style={styles.shieldStatusText}>
            {isArmed ? 'SHIELD ARMED' : 'SHIELD DISARMED'}
          </Text>
          <Text style={styles.shieldSubtext}>
            {isArmed
              ? `${totalAppsCount} distraction sources are sealed behind mindful gates.`
              : 'Tap the shield orb to engage focus protection.'}
          </Text>

          <CozyPrimaryButton
            label={isArmed ? 'Disarm Shield' : 'Engage Shield'}
            onPress={handleToggleShield}
            style={{ width: '100%', marginTop: 14 }}
          />

          {/* Today's Reclaimed Time & Intercepts Strip */}
          <View style={styles.reclaimedStrip}>
            <MaterialCommunityIcons name="clock-check-outline" size={14} color={theme.primary} />
            <Text style={styles.reclaimedStripText}>
              {settings.totalInterceptsCount} Urges Resisted · ~{estimatedSavedMinutes}m Reclaimed
            </Text>
          </View>

          {/* 1-Tap Quick Focus Presets */}
          <View style={styles.quickFocusRow}>
            <TouchableOpacity
              style={styles.quickFocusPill}
              onPress={() => void handleQuickFocus(25, '25m Sprint', false)}
            >
              <MaterialCommunityIcons name="lightning-bolt" size={13} color={theme.primary} />
              <Text style={styles.quickFocusPillText}>25m Sprint</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.quickFocusPill}
              onPress={() => void handleQuickFocus(50, '50m Deep Focus', true)}
            >
              <MaterialCommunityIcons name="shield-lock" size={13} color={theme.info} />
              <Text style={styles.quickFocusPillText}>50m Deep</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.quickFocusPill}
              onPress={() => router.push('/focus/curfew' as any)}
            >
              <MaterialCommunityIcons name="weather-night" size={13} color={theme.accent} />
              <Text style={styles.quickFocusPillText}>Sleep Shield</Text>
            </TouchableOpacity>
          </View>
        </CozyGlassCard>

        {/* Quick Config Cards */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Focus Presets & Status</Text>
        </View>

        <View style={styles.grid}>
          {/* Blocked Apps Summary */}
          <TouchableOpacity
            style={styles.card}
            onPress={() => router.push('/(tabs)/blocklist' as any)}
          >
            <View style={styles.cardIconBox}>
              <MaterialCommunityIcons name="apps" size={24} color={theme.primary} />
            </View>
            <Text style={styles.cardNumber}>{totalAppsCount}</Text>
            <Text style={styles.cardLabel}>Sealed Apps</Text>
            <Text style={styles.cardSub}>Configure armory list</Text>
          </TouchableOpacity>

          {/* Active Gate Type */}
          <TouchableOpacity
            style={styles.card}
            onPress={() => router.push('/(tabs)/challenges' as any)}
          >
            <View style={styles.cardIconBox}>
              <MaterialCommunityIcons name="brain" size={24} color={theme.secondary} />
            </View>
            <Text style={styles.cardNumber}>
              {settings.activeChallenge === 'breathwork'
                ? 'Zen'
                : settings.activeChallenge === 'math'
                ? 'Reflex'
                : 'Intent'}
            </Text>
            <Text style={styles.cardLabel}>Active Gate</Text>
            <Text style={styles.cardSub}>
              {settings.unlockDurationMinutes}m pass budget
            </Text>
          </TouchableOpacity>
        </View>

        {/* Practice Gate Banner */}
        <TouchableOpacity
          style={styles.testGateBanner}
          onPress={() => router.push('/blocked?app=Instagram&reason=opened' as any)}
        >
          <MaterialCommunityIcons name="sword-cross" size={20} color={theme.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.testGateTitle}>Test Breach Simulation</Text>
            <Text style={styles.testGateSub}>Preview your active mindful barrier</Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={20} color={theme.textMuted} />
        </TouchableOpacity>

        <CozyGlassCard
          onPress={() => router.push('/(tabs)/lifeos' as any)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: 12,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.textPrimary, fontSize: 14, fontWeight: '800' }}>
              Explore All Modules in LifeOS
            </Text>
            <Text style={{ color: theme.textMuted, fontSize: 11.5, marginTop: 2 }}>
              {ALL_NINJA_MODULES.length} tools available — pin only what you need to Dojo
            </Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={22} color={theme.primary} />
        </CozyGlassCard>

        {/* Arenas Leaderboard Mini Card */}
        <CozyGlassCard
          onPress={() => router.push('/(tabs)/stats' as any)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: 12,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.primary, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.8 }}>
              ARENAS LEADERBOARD
            </Text>
            <Text style={{ color: theme.textPrimary, fontSize: 14, fontWeight: '800', marginTop: 2 }}>
              Top Focus Shinobi · Weekly Rank
            </Text>
            <Text style={{ color: theme.textMuted, fontSize: 11.5, marginTop: 2 }}>
              Tap to view full leaderboard &amp; dare history in Analytics
            </Text>
          </View>
          <MaterialCommunityIcons name="trophy-outline" size={24} color={theme.warning} />
        </CozyGlassCard>
      </ScrollView>

      <CustomizeDojoModal
        visible={customizeOpen}
        favoriteIds={favoriteIds}
        onChangeFavorites={(nextIds) => {
          setFavoriteIds(nextIds);
          void saveDojoFavorites(nextIds);
        }}
        onClose={() => setCustomizeOpen(false)}
      />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: theme.bg,
    },
    scroll: {
      padding: 20,
      paddingBottom: 110,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 24,
    },
    rankBadge: {
      color: theme.primary,
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1.5,
    },
    appTitle: {
      fontSize: 28,
      fontWeight: '900',
      color: theme.textPrimary,
    },
    launcherBackPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: theme.primarySoft,
      borderWidth: 1,
      borderColor: theme.primaryGlow,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 20,
    },
    launcherBackText: {
      color: theme.primary,
      fontSize: 12,
      fontWeight: '700',
    },
    statsPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: theme.primarySoft,
      borderWidth: 1,
      borderColor: theme.primaryGlow,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 20,
    },
    statsPillText: {
      color: theme.primary,
      fontSize: 12,
      fontWeight: '700',
    },
    unlockBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.primarySoft,
      borderWidth: 1,
      borderColor: theme.primary,
      borderRadius: 16,
      padding: 16,
      marginBottom: 20,
    },
    unlockBannerTitle: {
      fontSize: 14,
      fontWeight: 'bold',
      color: theme.textPrimary,
    },
    unlockBannerTime: {
      fontSize: 12,
      color: theme.primary,
      fontWeight: '600',
      marginTop: 2,
    },
    relockButton: {
      backgroundColor: theme.primary,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 10,
    },
    relockButtonText: {
      color: theme.primaryText,
      fontWeight: 'bold',
      fontSize: 12,
    },
    shieldHeroCard: {
      ...getCozyCardStyle(theme, { radius: 28, padding: 24 }),
      paddingVertical: 36,
      alignItems: 'center',
      marginBottom: 28,
    },
    shieldHeroCardArmed: {
      borderColor: theme.primaryGlow,
      backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    },
    shieldOrb: {
      width: 130,
      height: 130,
      borderRadius: 65,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 20,
    },
    shieldOrbArmed: {
      backgroundColor: theme.primary,
      borderWidth: 2,
      borderColor: theme.cardBorder,
      elevation: 6,
    },
    shieldOrbDisarmed: {
      backgroundColor: theme.surfaceElevated,
      borderWidth: 1.5,
      borderColor: theme.cardBorder,
    },
    shieldStatusText: {
      fontSize: 19,
      fontWeight: '800',
      color: theme.textPrimary,
      letterSpacing: 0.5,
      marginBottom: 6,
    },
    shieldSubtext: {
      fontSize: 13,
      color: theme.textSecondary,
      textAlign: 'center',
      lineHeight: 18,
      marginBottom: 24,
      maxWidth: 260,
    },
    toggleActionBtn: {
      width: '100%',
      paddingVertical: 14,
      borderRadius: 14,
      alignItems: 'center',
    },
    toggleActionBtnArm: {
      backgroundColor: theme.primary,
    },
    toggleActionBtnDisarm: {
      backgroundColor: 'rgba(239, 68, 68, 0.15)',
      borderWidth: 1,
      borderColor: theme.danger,
    },
    toggleActionBtnText: {
      fontWeight: 'bold',
      fontSize: 15,
    },
    toggleActionBtnTextArm: {
      color: theme.primaryText,
    },
    toggleActionBtnTextDisarm: {
      color: theme.danger,
    },
    reclaimedStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 14,
      backgroundColor: theme.primarySoft,
      borderWidth: 1,
      borderColor: theme.primaryGlow,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
    },
    reclaimedStripText: {
      color: theme.primary,
      fontSize: 11.5,
      fontWeight: '700',
    },
    quickFocusRow: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 12,
      width: '100%',
    },
    quickFocusPill: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      backgroundColor: theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingVertical: 8,
      paddingHorizontal: 6,
      borderRadius: 11,
    },
    quickFocusPillText: {
      color: theme.textPrimary,
      fontSize: 11,
      fontWeight: '700',
    },
    sectionHeader: {
      marginBottom: 14,
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: 'bold',
      color: theme.textPrimary,
    },
    grid: {
      flexDirection: 'row',
      gap: 14,
      marginBottom: 20,
    },
    arsenalGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      gap: 12,
      marginBottom: 24,
    },
    arsenalCard: {
      width: '48%',
      ...getCozyCardStyle(theme, { radius: 24, padding: 15 }),
    },
    card: {
      flex: 1,
      ...getCozyCardStyle(theme, { radius: 24, padding: 15 }),
    },
    cardIconBox: {
      width: 38,
      height: 38,
      borderRadius: 14,
      backgroundColor: theme.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 12,
    },
    cardNumber: {
      fontSize: 22,
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
      color: theme.textPrimary,
      marginBottom: 2,
    },
    cardLabel: {
      fontSize: 13,
      fontWeight: '700',
      color: theme.textSecondary,
      marginBottom: 2,
    },
    cardSub: {
      fontSize: 11,
      color: theme.textMuted,
    },
    testGateBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: theme.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 16,
    },
    testGateTitle: {
      fontSize: 14,
      fontWeight: 'bold',
      color: theme.textPrimary,
    },
    testGateSub: {
      fontSize: 12,
      color: theme.textMuted,
    },
  });
