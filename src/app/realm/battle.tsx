import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { realmEngine, type BattleMatchData } from '@/services/shinobi-realm/realm-engine';
import { CozyScreenBackdrop } from '../../components/ui/CozyScreenBackdrop';
import { CozyGlassCard } from '../../components/ui/CozyGlassKit';
import { COZY_DETAIL_ICONS } from '../../constants/cozy-icons';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';

export default function RealmBattleScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();
  const { mode: initialMode, defenderId } = useLocalSearchParams<{ mode?: string; defenderId?: string }>();
  const [loading, setLoading] = useState(false);
  const [match, setMatch] = useState<BattleMatchData | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [replayEvents, setReplayEvents] = useState<Record<string, unknown>[] | null>(null);

  const start = async (mode: 'pve' | 'ranked_pvp' | 'friend_duel', targetId?: string) => {
    void Haptics.selectionAsync();
    setLoading(true);
    setReplayEvents(null);
    try {
      const res = await realmEngine.startMatch(mode, undefined, targetId);
      if (!res.ok || !res.data) {
        showToast({ title: res.error || 'Could not start match', mood: 'sad' });
        return;
      }
      setMatch(res.data);
      setLog([`Match ${res.data.matchId.slice(-6)} started (${mode.toUpperCase()})`]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialMode === 'friend_duel' && defenderId) {
      const t = setTimeout(() => {
        void start('friend_duel', defenderId);
      }, 0);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMode, defenderId]);

  const loadReplay = async () => {
    if (!match) return;
    const res = await realmEngine.getMatchReplay(match.matchId);
    if (res.ok && res.data) {
      setReplayEvents(res.data);
    }
  };

  const act = async (type: 'basic_attack' | 'skill' | 'defend', skillId?: string) => {
    if (!match || match.status !== 'active') return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLoading(true);
    try {
      const res = await realmEngine.submitBattleAction(match.matchId, type, skillId);
      if (!res.ok || !res.data) {
        showToast({ title: res.error || 'Turn failed', mood: 'sad' });
        return;
      }
      setMatch(res.data);
      const newLines = (res.data.events ?? []).map((ev) => {
        if (ev.type === 'ATTACK') return `${ev.actorId === match.attacker.userId ? 'You' : 'Enemy'} dealt ${ev.damage} DMG`;
        if (ev.type === 'DEFEND') return `${ev.actorId === match.attacker.userId ? 'You' : 'Enemy'} raised Guard`;
        if (ev.type === 'HEAL') return `Restored ${ev.amount} HP`;
        if (ev.type === 'MATCH_ENDED') return `Match Ended! Winner: ${ev.winnerId === match.attacker.userId ? 'YOU' : 'OPPONENT'}`;
        return String(ev.type);
      });
      setLog((prev) => [...newLines, ...prev].slice(0, 14));
    } finally {
      setLoading(false);
    }
  };

  const atkPct = match ? Math.max(0, Math.min(100, Math.round((match.attacker.hp / Math.max(1, match.attacker.maxHp)) * 100))) : 100;
  const defPct = match ? Math.max(0, Math.min(100, Math.round((match.defender.hp / Math.max(1, match.defender.maxHp)) * 100))) : 100;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <CozyScreenBackdrop moduleColor="#E57373" />

      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>TACTICAL COMBAT</Text>
          <Text style={styles.title}>Realm Battle Arena</Text>
        </View>
        <Image source={COZY_DETAIL_ICONS.challenge} style={styles.headerIcon} contentFit="contain" />
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {!match ? (
          <View style={styles.modeBox}>
            <CozyGlassCard moduleColor="#E57373" style={styles.modeCard} onPress={() => void start('pve')}>
              <Image source={COZY_DETAIL_ICONS.boss} style={styles.modeIcon} contentFit="contain" />
              <View style={{ flex: 1 }}>
                <Text style={styles.modeTitle}>Shadow Boss Encounter (PvE)</Text>
                <Text style={styles.modeSub}>Turn-based tactical combat & replay log</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
            </CozyGlassCard>
            <CozyGlassCard moduleColor="#38BDF8" style={styles.modeCard} onPress={() => void start('ranked_pvp')}>
              <Image source={COZY_DETAIL_ICONS.challenge} style={styles.modeIcon} contentFit="contain" />
              <View style={{ flex: 1 }}>
                <Text style={styles.modeTitle}>Normalized Ranked PvP</Text>
                <Text style={styles.modeSub}>Fair stat bands, trophies & deterministic seed</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
            </CozyGlassCard>
            <CozyGlassCard moduleColor="#10B981" style={styles.modeCard} onPress={() => void start('friend_duel')}>
              <Image source={COZY_DETAIL_ICONS.clan} style={styles.modeIcon} contentFit="contain" />
              <View style={{ flex: 1 }}>
                <Text style={styles.modeTitle}>Friend Duel (No Penalty)</Text>
                <Text style={styles.modeSub}>Cozy async duel with full replay</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
            </CozyGlassCard>
          </View>
        ) : (
          <View style={styles.arena}>
            <View style={styles.fighters}>
              <CozyGlassCard moduleColor="#10B981" style={styles.fighterCard}>
                <Text style={styles.fName} numberOfLines={1}>{match.attacker.name}</Text>
                <Text style={[styles.fHp, { color: '#10B981' }]}>
                  {match.attacker.hp}/{match.attacker.maxHp} HP
                </Text>
                <View style={styles.hpTrack}>
                  <View style={[styles.hpFill, { width: `${atkPct}%`, backgroundColor: '#10B981' }]} />
                </View>
              </CozyGlassCard>
              <Text style={styles.vs}>VS</Text>
              <CozyGlassCard moduleColor="#E57373" style={styles.fighterCard}>
                <Text style={styles.fName} numberOfLines={1}>{match.defender.name}</Text>
                <Text style={[styles.fHp, { color: '#E57373' }]}>
                  {match.defender.hp}/{match.defender.maxHp} HP
                </Text>
                <View style={styles.hpTrack}>
                  <View style={[styles.hpFill, { width: `${defPct}%`, backgroundColor: '#E57373' }]} />
                </View>
              </CozyGlassCard>
            </View>

            {match.status === 'active' ? (
              <View style={styles.actions}>
                <Pressable style={styles.actBtn} onPress={() => void act('basic_attack')} disabled={loading}>
                  <Text style={styles.actText}>Strike</Text>
                </Pressable>
                <Pressable
                  style={[styles.actBtn, { backgroundColor: '#7C3AED' }]}
                  onPress={() => void act('skill', 'skill_shadow_dash')}
                  disabled={loading}
                >
                  <Text style={styles.actText}>Shadow Dash</Text>
                </Pressable>
                <Pressable
                  style={[styles.actBtn, { backgroundColor: '#0D9488' }]}
                  onPress={() => void act('defend')}
                  disabled={loading}
                >
                  <Text style={styles.actText}>Defend</Text>
                </Pressable>
              </View>
            ) : (
              <View style={{ gap: 10 }}>
                <CozyGlassCard moduleColor={match.winnerId === match.attacker.userId ? '#10B981' : '#E57373'} style={styles.modeCard} onPress={() => setMatch(null)}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.modeTitle}>
                      {match.winnerId === match.attacker.userId ? 'Victory!' : 'Defeat'} — New Match
                    </Text>
                    <Text style={styles.modeSub}>Tap to return to mode picker</Text>
                  </View>
                  <Ionicons name="refresh" size={18} color={theme.textPrimary} />
                </CozyGlassCard>
                <CozyGlassCard moduleColor="#A855F7" style={styles.modeCard} onPress={() => void loadReplay()}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.modeTitle}>View Deterministic Replay</Text>
                    <Text style={styles.modeSub}>Fetch canonical turn-by-turn server log</Text>
                  </View>
                  <Ionicons name="play-outline" size={18} color={theme.textPrimary} />
                </CozyGlassCard>
                {replayEvents ? (
                  <CozyGlassCard style={styles.logBox}>
                    {replayEvents.map((ev, idx) => (
                      <Text key={idx} style={styles.logLine}>
                        #{String(ev.sequence ?? idx + 1)} {String(ev.type)}
                        {ev.damage ? ` (${ev.damage} DMG)` : ''}
                      </Text>
                    ))}
                  </CozyGlassCard>
                ) : null}
              </View>
            )}

            {loading ? <ActivityIndicator color="#E57373" /> : null}

            <CozyGlassCard style={styles.logBox}>
              {log.map((line, i) => (
                <Text key={i} style={styles.logLine}>
                  • {line}
                </Text>
              ))}
            </CozyGlassCard>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.bg },
    container: { padding: 16, paddingBottom: 40, gap: 14 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 6,
    },
    backBtn: {
      width: 40,
      height: 40,
      borderRadius: 14,
      backgroundColor: theme.glassSurface ?? theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerIcon: { width: 34, height: 34 },
    eyebrow: { color: '#DC2626', fontSize: 10.5, fontWeight: '800', letterSpacing: 1.2 },
    title: { color: theme.textPrimary, fontSize: 20, fontWeight: '900' },
    modeBox: { gap: 12, marginTop: 4 },
    modeCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 16,
      borderRadius: 22,
    },
    modeIcon: { width: 42, height: 42 },
    modeTitle: { color: theme.textPrimary, fontSize: 15, fontWeight: '900' },
    modeSub: { color: theme.textSecondary, fontSize: 12, marginTop: 2 },
    arena: { gap: 14 },
    fighters: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    fighterCard: { flex: 1, padding: 14, borderRadius: 22, gap: 5 },
    fName: { color: theme.textPrimary, fontSize: 14, fontWeight: '900' },
    fHp: { fontSize: 12.5, fontWeight: '800' },
    hpTrack: {
      height: 6,
      borderRadius: 999,
      backgroundColor: hexToRgba(theme.textMuted, 0.16),
      overflow: 'hidden',
    },
    hpFill: { height: '100%', borderRadius: 999 },
    vs: { color: '#D97706', fontWeight: '900', fontSize: 14 },
    actions: { flexDirection: 'row', gap: 8 },
    actBtn: {
      flex: 1,
      backgroundColor: '#DC2626',
      paddingVertical: 13,
      borderRadius: 999,
      alignItems: 'center',
    },
    actText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
    logBox: { borderRadius: 18, padding: 14, gap: 5 },
    logLine: { color: theme.textSecondary, fontSize: 12, fontWeight: '600' },
  });
