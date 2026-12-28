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
  Image,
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
import { CozyStaggerItem } from '../../components/ui/CozyMotionKit';
import { NinjaPalette, type NinjaThemeTokens } from '../../constants/theme';
import { LivingDojoScene } from '../../components/dojo/LivingDojoScene';
import {
  GhostHomeActivationCard,
  type GhostCardMode,
} from '../../components/dojo/GhostHomeActivationCard';
import {
  ScrollGuardActivationCard,
  type ScrollGuardCardMode,
} from '../../components/dojo/ScrollGuardActivationCard';
import { ScrollGuardSetupModal } from '../../components/scroll-guard/ScrollGuardSetupModal';
import { MoodWeatherBar } from '../../components/dojo/MoodWeatherBar';
import { FlipTripPostcard } from '../../components/cozy-widgets/FlipTripPostcard';
import { villainEngine } from '../../services/villains/villain-engine';
import type { DailyVillain, WeeklyVillain } from '../../services/villains/villain-types';
import { resolveCozyBoss } from '../../assets/cozy-boss-registry';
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
  const [dailyVillain, setDailyVillain] = React.useState<DailyVillain | null>(null);
  const [weeklyVillain, setWeeklyVillain] = React.useState<WeeklyVillain | null>(null);
  const [isUserInteracting, setIsUserInteracting] = React.useState(false);
  const [ghostMode, setGhostMode] = React.useState<GhostCardMode>('first_time');
  const [scrollGuardMode, setScrollGuardMode] = React.useState<ScrollGuardCardMode>('first_time');
  const [sgTodayReels, setSgTodayReels] = React.useState(0);
  const [sgDailyBudget, setSgDailyBudget] = React.useState(30);
  const [sgBrainScore, setSgBrainScore] = React.useState(100);
  const [sgSetupOpen, setSgSetupOpen] = React.useState(false);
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
      if (Platform.OS === 'android') {
        try {
          const hasAcc = await blockerEngine.checkAccessibilityPermission();
          const hudOn = blockerEngine.isFloatingHudEnabled();
          setSgTodayReels(blockerEngine.getTodayReelsCount());
          setSgDailyBudget(blockerEngine.getReelDailyBudget() || 30);
          setSgBrainScore(blockerEngine.getBrainStateScore());
          setScrollGuardMode(hasAcc && hudOn ? 'active' : hasAcc ? 'turned_off' : 'first_time');
        } catch {
          setScrollGuardMode('first_time');
        }
      }
    } catch {
      // non-fatal
    }
  }, []);

  const loadDojoData = React.useCallback(async () => {
    const [rpg, bal, favs, habits, doneCount, addCount, bossGoal, dVillain, wVillain] = await Promise.all([
      unifiedGamificationEngine.getPlayerRpgState(),
      walletService.getBalance(),
      getDojoFavorites(),
      getHabits().catch(() => []),
      getTodayCompletedHabitCount().catch(() => 0),
      getKageQuickAddCount(),
      goalService.getActiveBossGoal().catch(() => null),
      villainEngine.getActiveDailyVillain().catch(() => null),
      villainEngine.getActiveWeeklyVillain().catch(() => null),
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
    setDailyVillain(dVillain);
    setWeeklyVillain(wVillain);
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
              <TouchableOpacity onPress={handleToggleShield} activeOpacity={0.7}>
                <Text style={[styles.rankBadge, { color: theme.textSecondary, letterSpacing: 0.2 }]} numberOfLines={1}>
                  {isArmed ? 'Shield Active' : 'Shield Paused'} · {estimatedSavedMinutes}m saved
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Global RPG Top HUD: Avatar/Level/XP -> Profile, Coins -> Wallet, Stones -> Citadel, Swords -> Bosses */}
        <NinjaHudBar />

        {/* Live 4-Permission Health Pill (hidden when all healthy) */}
        <PermissionHealthBanner />

        {/* 2. Kage Hero (Living Dojo Scene <= 240px) */}
        <CozyStaggerItem index={0}>
          <LivingDojoScene
            completedHabitsToday={habitsDoneToday}
            totalHabitsToday={habitsTotalToday}
            kageAddCount={kageAddCount}
            dojoBubbleOverride={dojoBubbleOverride}
            isUserInteracting={isUserInteracting}
            onOpenQuickAdd={(mode, viaMascot) => openQuickAdd(mode, viaMascot)}
          />
        </CozyStaggerItem>

        {/* 3. Shield Strip (Compact 1-row toggle + saved time) */}
        <CozyStaggerItem index={1}>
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
        </CozyStaggerItem>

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

        {/* 4b. Scroll Guard Card (same 3-state pattern as Ghost Launcher) */}
        <ScrollGuardActivationCard
          mode={scrollGuardMode}
          todayReels={sgTodayReels}
          dailyBudget={sgDailyBudget}
          brainScore={sgBrainScore}
          onPressTurnOn={() => setSgSetupOpen(true)}
          onPressOpenHub={() => router.push('/focus/dopamine-guardian' as any)}
        />
        <ScrollGuardSetupModal
          visible={sgSetupOpen}
          onClose={() => setSgSetupOpen(false)}
        />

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
        <CozyStaggerItem index={3}>
          <MoodWeatherBar />

          {/* LifeOS Today Dashboard Brief */}
          <LifeOSTodayBrief />
        </CozyStaggerItem>

        {/* 8. Dojo Boss Quest: 2-Side Daily Villain & Weekly Villain + Active Goal */}
        <CozyStaggerItem index={4}>
          <CozyGlassCard style={{ marginBottom: 16 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <Text style={{ color: theme.danger, fontSize: 11, fontWeight: '800', letterSpacing: 0.8 }}>
              DOJO BOSSES
            </Text>
            <TouchableOpacity onPress={() => router.push('/lifeos/villains' as any)}>
              <Text style={{ color: theme.primary, fontSize: 11.5, fontWeight: '800' }}>
                Arena →
              </Text>
            </TouchableOpacity>
          </View>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            {[
              { key: 'daily', label: 'DAILY VILLAIN', villain: dailyVillain, isWeekly: false },
              { key: 'weekly', label: 'WEEKLY VILLAIN', villain: weeklyVillain, isWeekly: true },
            ].map((slot) => {
              const v = slot.villain;
              const isDead = !v ? false : v.status === 'defeated' || v.currentHp <= 0;
              const hpPct = v && v.maxHp > 0 ? Math.max(0, Math.min(100, (v.currentHp / v.maxHp) * 100)) : 100;
              const bossAsset = v ? resolveCozyBoss(v.name, slot.isWeekly) : null;
              const spriteSource = bossAsset
                ? isDead
                  ? bossAsset.defeat[bossAsset.defeat.length - 1]
                  : bossAsset.portrait
                : null;
              const accent = isDead ? theme.success : v?.themeColor || theme.danger;

              return (
                <TouchableOpacity
                  key={slot.key}
                  activeOpacity={0.85}
                  onPress={() => router.push('/lifeos/villains' as any)}
                  style={{
                    flex: 1,
                    borderRadius: 14,
                    padding: 10,
                    backgroundColor: theme.surface,
                    borderWidth: 1,
                    borderColor: isDead ? `${theme.success}55` : `${accent}44`,
                  }}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <Text style={{ fontSize: 9.5, fontWeight: '800', letterSpacing: 0.5, color: accent }}>
                      {slot.label}
                    </Text>
                    <View
                      style={{
                        paddingHorizontal: 6,
                        paddingVertical: 2,
                        borderRadius: 999,
                        backgroundColor: isDead ? `${theme.success}22` : `${theme.primary}1E`,
                      }}
                    >
                      <Text style={{ fontSize: 9.5, fontWeight: '800', color: isDead ? theme.success : theme.primary }}>
                        {isDead ? 'DIED' : `+${v?.xpBounty ?? 0} XP`}
                      </Text>
                    </View>
                  </View>

                  <View style={{ alignItems: 'center', marginVertical: 4 }}>
                    {spriteSource ? (
                      <Image
                        source={spriteSource}
                        style={{
                          width: 64,
                          height: 64,
                          opacity: isDead ? 0.72 : 1,
                        }}
                        resizeMode="contain"
                      />
                    ) : (
                      <View style={{ width: 64, height: 64, alignItems: 'center', justifyContent: 'center' }}>
                        <MaterialCommunityIcons name="sword-cross" size={28} color={theme.textMuted} />
                      </View>
                    )}
                  </View>

                  <Text
                    style={{
                      color: isDead ? theme.textMuted : theme.textPrimary,
                      fontSize: 12.5,
                      fontWeight: '800',
                      textAlign: 'center',
                      textDecorationLine: isDead ? 'line-through' : 'none',
                    }}
                    numberOfLines={1}
                  >
                    {v ? v.name : 'Loading...'}
                  </Text>

                  <Text
                    style={{
                      color: isDead ? theme.success : theme.textSecondary,
                      fontSize: 10.5,
                      fontWeight: '700',
                      textAlign: 'center',
                      marginTop: 2,
                    }}
                    numberOfLines={1}
                  >
                    {isDead
                      ? `Vanquished · +${v?.xpBounty ?? 0} XP`
                      : v
                        ? `${v.currentHp}/${v.maxHp} HP`
                        : '—'}
                  </Text>

                  <View
                    style={{
                      height: 6,
                      borderRadius: 999,
                      backgroundColor: theme.bg,
                      overflow: 'hidden',
                      marginTop: 6,
                    }}
                  >
                    <View
                      style={{
                        height: '100%',
                        width: `${isDead ? 0 : hpPct}%`,
                        backgroundColor: accent,
                        borderRadius: 999,
                      }}
                    />
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          {activeBossGoal ? (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => router.push('/lifeos/goals' as any)}
              style={{
                marginTop: 10,
                paddingTop: 10,
                borderTopWidth: 1,
                borderTopColor: theme.cardBorder,
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                Goal: {activeBossGoal.title}
              </Text>
              <Text style={{ color: theme.primary, fontSize: 11.5, fontWeight: '800' }}>
                {Math.max(0, 100 - activeBossGoal.progress)}% HP
              </Text>
            </TouchableOpacity>
          ) : null}
        </CozyGlassCard>
        </CozyStaggerItem>

        <CozyStaggerItem index={5}>
          <FlipTripPostcard />
        </CozyStaggerItem>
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
      paddingBottom: 176,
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
