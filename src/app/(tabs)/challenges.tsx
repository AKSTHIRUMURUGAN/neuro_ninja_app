import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';

import { useNinja } from '../../context/ninja-context';
import { NinjaPalette } from '../../constants/theme';
import type { ChallengeType } from '../../services/storage';

import RealMoneyDareSection from '../../components/RealMoneyDareSection';
import BattleArenaSection from '../../components/challenges/BattleArenaSection';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

const PASS_OPTIONS = [5, 10, 15, 20];

export default function ChallengesScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [userSelectedTab, setUserSelectedTab] = React.useState<'dare' | 'arenas' | 'gates' | null>(null);
  const activeTab = userSelectedTab ?? (params.tab === 'arenas' ? 'arenas' : params.tab === 'gates' ? 'gates' : 'dare');
  const setActiveTab = (t: 'dare' | 'arenas' | 'gates') => setUserSelectedTab(t);
  const {
    settings,
    setChallengeType,
    setUnlockDuration,
    setStrictMode,
  } = useNinja();

  const handleSelectGate = async (type: ChallengeType) => {
    await setChallengeType(type);
  };

  const handlePreviewGate = async (type: ChallengeType) => {
    await setChallengeType(type);
    router.push('/blocked?app=Instagram&reason=preview' as any);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <Text style={styles.badge}>ACCOUNTABILITY & FRICTION</Text>
          <Text style={styles.title}>
            {activeTab === 'dare'
              ? 'Real-Money Dares ⚡'
              : activeTab === 'arenas'
              ? 'Battle Arenas ⚔️'
              : 'Focus Gates 🧘'}
          </Text>
          <Text style={styles.subtitle}>
            {activeTab === 'dare'
              ? 'Lock real INR in escrow via Razorpay. Stay under your daily doomscroll limits or forfeit your stake!'
              : activeTab === 'arenas'
              ? 'Multiplayer accountability arenas. Compete with peers, stake coins/INR on habits and tasks.'
              : 'Choose what psychological challenge confronts you when attempting to unlock a sealed app.'}
          </Text>
        </View>

        {/* Tab Switcher: 3 Tabs */}
        <View style={styles.tabBar}>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'dare' && styles.tabButtonActive]}
            onPress={() => setActiveTab('dare')}
          >
            <MaterialCommunityIcons
              name="lightning-bolt"
              size={15}
              color={activeTab === 'dare' ? '#070A11' : NinjaPalette.textSecondary}
            />
            <Text
              style={[
                styles.tabButtonText,
                activeTab === 'dare' && styles.tabButtonTextActive,
              ]}
              numberOfLines={1}
            >
              Dares ⚡
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'arenas' && styles.tabButtonActive]}
            onPress={() => setActiveTab('arenas')}
          >
            <MaterialCommunityIcons
              name="sword-cross"
              size={15}
              color={activeTab === 'arenas' ? '#070A11' : NinjaPalette.textSecondary}
            />
            <Text
              style={[
                styles.tabButtonText,
                activeTab === 'arenas' && styles.tabButtonTextActive,
              ]}
              numberOfLines={1}
            >
              Arenas ⚔️
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'gates' && styles.tabButtonActive]}
            onPress={() => setActiveTab('gates')}
          >
            <MaterialCommunityIcons
              name="shield-lock-outline"
              size={15}
              color={activeTab === 'gates' ? '#070A11' : NinjaPalette.textSecondary}
            />
            <Text
              style={[
                styles.tabButtonText,
                activeTab === 'gates' && styles.tabButtonTextActive,
              ]}
              numberOfLines={1}
            >
              Gates 🧘
            </Text>
          </TouchableOpacity>
        </View>

        {activeTab === 'dare' && <RealMoneyDareSection />}
        {activeTab === 'arenas' && <BattleArenaSection />}
        {activeTab === 'gates' && (
          <>
            {/* Gate Option 1: Zen Breathwork */}
            <TouchableOpacity
          style={[
            styles.gateCard,
            settings.activeChallenge === 'breathwork' && styles.gateCardSelected,
          ]}
          onPress={() => handleSelectGate('breathwork')}
        >
          <View style={styles.cardTop}>
            <View
              style={[
                styles.iconBox,
                settings.activeChallenge === 'breathwork' && styles.iconBoxSelected,
              ]}
            >
              <MaterialCommunityIcons
                name="weather-windy"
                size={26}
                color={
                  settings.activeChallenge === 'breathwork'
                    ? NinjaPalette.emerald
                    : NinjaPalette.textSecondary
                }
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.gateTitle}>Zen Breathwork</Text>
              <Text style={styles.gateSub}>
                16s Box Breathing (Inhale, Hold, Exhale, Pause)
              </Text>
            </View>
            <View
              style={[
                styles.checkCircle,
                settings.activeChallenge === 'breathwork' && styles.checkCircleSelected,
              ]}
            >
              {settings.activeChallenge === 'breathwork' && (
                <MaterialCommunityIcons name="check" size={14} color="#070A11" />
              )}
            </View>
          </View>
          <Text style={styles.gateDesc}>
            Breaks dopamine autopilot by calming your heart rate and re-routing neural attention to the present moment.
          </Text>
          <TouchableOpacity
            style={styles.previewGateBtn}
            onPress={() => void handlePreviewGate('breathwork')}
          >
            <MaterialCommunityIcons name="play-circle-outline" size={14} color={NinjaPalette.emerald} />
            <Text style={styles.previewGateBtnText}>Preview Gate</Text>
          </TouchableOpacity>
        </TouchableOpacity>

        {/* Gate Option 2: Prefrontal Reflex Math */}
        <TouchableOpacity
          style={[
            styles.gateCard,
            settings.activeChallenge === 'math' && styles.gateCardSelected,
          ]}
          onPress={() => handleSelectGate('math')}
        >
          <View style={styles.cardTop}>
            <View
              style={[
                styles.iconBox,
                settings.activeChallenge === 'math' && styles.iconBoxSelected,
              ]}
            >
              <MaterialCommunityIcons
                name="calculator-variant"
                size={26}
                color={
                  settings.activeChallenge === 'math'
                    ? NinjaPalette.cyan
                    : NinjaPalette.textSecondary
                }
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.gateTitle}>Reflex Math Sprint</Text>
              <Text style={styles.gateSub}>
                2-4 Rapid Mental Arithmetic Problems
              </Text>
            </View>
            <View
              style={[
                styles.checkCircle,
                settings.activeChallenge === 'math' && styles.checkCircleSelected,
              ]}
            >
              {settings.activeChallenge === 'math' && (
                <MaterialCommunityIcons name="check" size={14} color="#070A11" />
              )}
            </View>
          </View>
          <Text style={styles.gateDesc}>
            Forces blood flow into your prefrontal cortex, immediately shutting off subconscious muscle memory.
          </Text>
          <TouchableOpacity
            style={styles.previewGateBtn}
            onPress={() => void handlePreviewGate('math')}
          >
            <MaterialCommunityIcons name="play-circle-outline" size={14} color={NinjaPalette.cyan} />
            <Text style={[styles.previewGateBtnText, { color: NinjaPalette.cyan }]}>Preview Gate</Text>
          </TouchableOpacity>
        </TouchableOpacity>

        {/* Gate Option 3: Intention Journal */}
        <TouchableOpacity
          style={[
            styles.gateCard,
            settings.activeChallenge === 'intent' && styles.gateCardSelected,
          ]}
          onPress={() => handleSelectGate('intent')}
        >
          <View style={styles.cardTop}>
            <View
              style={[
                styles.iconBox,
                settings.activeChallenge === 'intent' && styles.iconBoxSelected,
              ]}
            >
              <MaterialCommunityIcons
                name="notebook-edit"
                size={26}
                color={
                  settings.activeChallenge === 'intent'
                    ? NinjaPalette.amber
                    : NinjaPalette.textSecondary
                }
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.gateTitle}>Intention Reflection</Text>
              <Text style={styles.gateSub}>
                Purpose declaration with reflection delay
              </Text>
            </View>
            <View
              style={[
                styles.checkCircle,
                settings.activeChallenge === 'intent' && styles.checkCircleSelected,
              ]}
            >
              {settings.activeChallenge === 'intent' && (
                <MaterialCommunityIcons name="check" size={14} color="#070A11" />
              )}
            </View>
          </View>
          <Text style={styles.gateDesc}>
            Mandatory prompt asking why you are entering the app, with an unskippable reflection pause.
          </Text>
          <TouchableOpacity
            style={styles.previewGateBtn}
            onPress={() => void handlePreviewGate('intent')}
          >
            <MaterialCommunityIcons name="play-circle-outline" size={14} color={NinjaPalette.amber} />
            <Text style={[styles.previewGateBtnText, { color: NinjaPalette.amber }]}>Preview Gate</Text>
          </TouchableOpacity>
        </TouchableOpacity>

        {/* Gate Option 4: Chess Tactics */}
        <TouchableOpacity
          style={[
            styles.gateCard,
            settings.activeChallenge === 'chess' && styles.gateCardSelected,
          ]}
          onPress={() => handleSelectGate('chess')}
        >
          <View style={styles.cardTop}>
            <View
              style={[
                styles.iconBox,
                settings.activeChallenge === 'chess' && styles.iconBoxSelected,
              ]}
            >
              <MaterialCommunityIcons
                name="chess-knight"
                size={26}
                color={
                  settings.activeChallenge === 'chess'
                    ? '#38BDF8'
                    : NinjaPalette.textSecondary
                }
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.gateTitle}>Chess Tactics Gate</Text>
              <Text style={styles.gateSub}>
                Solve 1 Tactical Mate-in-1 or Mate-in-2 Puzzle
              </Text>
            </View>
            <View
              style={[
                styles.checkCircle,
                settings.activeChallenge === 'chess' && styles.checkCircleSelected,
              ]}
            >
              {settings.activeChallenge === 'chess' && (
                <MaterialCommunityIcons name="check" size={14} color="#070A11" />
              )}
            </View>
          </View>
          <Text style={styles.gateDesc}>
            Requires strategic forward-thinking and pattern recognition, completely dislodging impulse screen addiction.
          </Text>
          <TouchableOpacity
            style={styles.previewGateBtn}
            onPress={() => void handlePreviewGate('chess')}
          >
            <MaterialCommunityIcons name="play-circle-outline" size={14} color="#38BDF8" />
            <Text style={[styles.previewGateBtnText, { color: '#38BDF8' }]}>Preview Gate</Text>
          </TouchableOpacity>
        </TouchableOpacity>

        {/* Gate Option 5: Matiks Speed Sprint */}
        <TouchableOpacity
          style={[
            styles.gateCard,
            settings.activeChallenge === 'matiks' && styles.gateCardSelected,
          ]}
          onPress={() => handleSelectGate('matiks')}
        >
          <View style={styles.cardTop}>
            <View
              style={[
                styles.iconBox,
                settings.activeChallenge === 'matiks' && styles.iconBoxSelected,
              ]}
            >
              <MaterialCommunityIcons
                name="calculator-variant"
                size={26}
                color={
                  settings.activeChallenge === 'matiks'
                    ? '#00E699'
                    : NinjaPalette.textSecondary
                }
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.gateTitle}>Matiks Speed Sprint</Text>
              <Text style={styles.gateSub}>
                45s Rapid Arithmetic vs Sensei Rival Bot
              </Text>
            </View>
            <View
              style={[
                styles.checkCircle,
                settings.activeChallenge === 'matiks' && styles.checkCircleSelected,
              ]}
            >
              {settings.activeChallenge === 'matiks' && (
                <MaterialCommunityIcons name="check" size={14} color="#070A11" />
              )}
            </View>
          </View>
          <Text style={styles.gateDesc}>
            High-speed mental math with combo streaks and bot racing that sparks intense prefrontal focus.
          </Text>
        </TouchableOpacity>

        {/* Gate Option 6: Schulte Matrix */}
        <TouchableOpacity
          style={[
            styles.gateCard,
            settings.activeChallenge === 'schulte' && styles.gateCardSelected,
          ]}
          onPress={() => handleSelectGate('schulte')}
        >
          <View style={styles.cardTop}>
            <View
              style={[
                styles.iconBox,
                settings.activeChallenge === 'schulte' && styles.iconBoxSelected,
              ]}
            >
              <MaterialCommunityIcons
                name="target"
                size={26}
                color={
                  settings.activeChallenge === 'schulte'
                    ? '#EC4899'
                    : NinjaPalette.textSecondary
                }
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.gateTitle}>Schulte Focus Matrix</Text>
              <Text style={styles.gateSub}>
                4×4 Peripheral Vision Number Search
              </Text>
            </View>
            <View
              style={[
                styles.checkCircle,
                settings.activeChallenge === 'schulte' && styles.checkCircleSelected,
              ]}
            >
              {settings.activeChallenge === 'schulte' && (
                <MaterialCommunityIcons name="check" size={14} color="#070A11" />
              )}
            </View>
          </View>
          <Text style={styles.gateDesc}>
            Soviet cosmonaut focus matrix: tap numbers 1 to 16 in order as fast as possible.
          </Text>
        </TouchableOpacity>

        {/* Focus Pass Duration Setting */}
        <View style={styles.configSection}>
          <Text style={styles.sectionHeading}>EARNED FOCUS PASS DURATION</Text>
          <Text style={styles.sectionSub}>
            How much screen time is granted upon passing a mindful gate. The budget pauses when you leave the app.
          </Text>

          <View style={styles.passRow}>
            {PASS_OPTIONS.map((mins) => {
              const isSelected = settings.unlockDurationMinutes === mins;
              return (
                <TouchableOpacity
                  key={mins}
                  style={[styles.passButton, isSelected && styles.passButtonSelected]}
                  onPress={() => setUnlockDuration(mins)}
                >
                  <Text style={[styles.passText, isSelected && styles.passTextSelected]}>
                    {mins}m
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Strict Mode Setting */}
        <View style={styles.strictCard}>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <MaterialCommunityIcons name="shield-sword" size={18} color={NinjaPalette.danger} />
              <Text style={styles.strictTitle}>Iron Will (Strict Mode)</Text>
            </View>
            <Text style={styles.strictSub}>
              Doubles challenge duration and reflection timers.
            </Text>
          </View>
          <Switch
            value={settings.strictMode}
            onValueChange={setStrictMode}
            thumbColor={settings.strictMode ? NinjaPalette.danger : '#94A3B8'}
            trackColor={{ false: '#1E293B', true: 'rgba(239, 68, 68, 0.4)' }}
          />
        </View>

        {/* Test Run Button */}
        <TouchableOpacity
          style={styles.previewButton}
          onPress={() => router.push('/blocked?app=Instagram&reason=opened' as any)}
        >
          <MaterialCommunityIcons name="play-circle" size={20} color="#070A11" />
          <Text style={styles.previewButtonText}>Practice Active Gate</Text>
        </TouchableOpacity>
        </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.bg,
  },
  scroll: {
    padding: 20,
    paddingBottom: 40,
  },
  header: {
    marginBottom: 16,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: theme.surface,
    borderRadius: 14,
    padding: 4,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  tabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  tabButtonActive: {
    backgroundColor: theme.primary,
  },
  tabButtonText: {
    color: theme.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  tabButtonTextActive: {
    color: theme.bg,
    fontWeight: '900',
  },
  badge: {
    color: theme.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    color: theme.textPrimary,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13,
    color: theme.textSecondary,
    lineHeight: 18,
  },
  gateCard: {
    backgroundColor: theme.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    padding: 18,
    marginBottom: 16,
  },
  gateCardSelected: {
    borderColor: theme.primary,
    backgroundColor: '#0C1C2B',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 12,
  },
  iconBox: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxSelected: {
    backgroundColor: theme.primarySoft,
  },
  gateTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: theme.textPrimary,
  },
  gateSub: {
    fontSize: 12,
    color: theme.textSecondary,
    marginTop: 2,
  },
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircleSelected: {
    borderColor: theme.primary,
    backgroundColor: theme.primary,
  },
  gateDesc: {
    fontSize: 12,
    color: theme.textMuted,
    lineHeight: 17,
  },
  configSection: {
    backgroundColor: theme.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    padding: 18,
    marginBottom: 16,
  },
  sectionHeading: {
    fontSize: 11,
    fontWeight: '800',
    color: theme.primary,
    letterSpacing: 1.5,
    marginBottom: 6,
  },
  sectionSub: {
    fontSize: 12,
    color: theme.textSecondary,
    lineHeight: 16,
    marginBottom: 16,
  },
  passRow: {
    flexDirection: 'row',
    gap: 10,
  },
  passButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: theme.cardBorder,
    alignItems: 'center',
  },
  passButtonSelected: {
    borderColor: theme.primary,
    backgroundColor: theme.primarySoft,
  },
  passText: {
    color: theme.textSecondary,
    fontSize: 14,
    fontWeight: 'bold',
  },
  passTextSelected: {
    color: theme.primary,
  },
  strictCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    padding: 18,
    marginBottom: 24,
  },
  strictTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: theme.textPrimary,
  },
  strictSub: {
    fontSize: 12,
    color: theme.textSecondary,
    marginTop: 2,
  },
  previewButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.primary,
    paddingVertical: 16,
    borderRadius: 14,
  },
  previewButtonText: {
    color: theme.bg,
    fontWeight: 'bold',
    fontSize: 15,
  },
  previewGateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    marginTop: 10,
    backgroundColor: theme.surfaceElevated,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9,
  },
  previewGateBtnText: {
    color: theme.primary,
    fontSize: 11.5,
    fontWeight: '800',
  },
});
