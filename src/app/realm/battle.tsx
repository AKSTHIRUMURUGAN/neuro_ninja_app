import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { realmEngine, type BattleMatchData } from '@/services/shinobi-realm/realm-engine';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export default function RealmBattleScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { mode: initialMode, defenderId } = useLocalSearchParams<{ mode?: string; defenderId?: string }>();
  const [loading, setLoading] = useState(false);
  const [match, setMatch] = useState<BattleMatchData | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [replayEvents, setReplayEvents] = useState<Record<string, unknown>[] | null>(null);

  const start = async (mode: 'pve' | 'ranked_pvp' | 'friend_duel', targetId?: string) => {
    setLoading(true);
    setReplayEvents(null);
    try {
      const res = await realmEngine.startMatch(mode, undefined, targetId);
      if (!res.ok || !res.data) {
        Alert.alert('Battle', res.error || 'Could not start match');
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
    setLoading(true);
    try {
      const res = await realmEngine.submitBattleAction(match.matchId, type, skillId);
      if (!res.ok || !res.data) {
        Alert.alert('Action', res.error || 'Turn failed');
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

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <MaterialCommunityIcons name="arrow-left" size={22} color={theme.textPrimary} />
          </Pressable>
          <View>
            <Text style={styles.eyebrow}>TACTICAL COMBAT</Text>
            <Text style={styles.title}>PvE & Normalized Ranked PvP</Text>
          </View>
        </View>

        {!match ? (
          <View style={styles.modeBox}>
            <Pressable style={styles.pveBtn} onPress={() => void start('pve')} disabled={loading}>
              <Text style={styles.modeTitle}>Shadow Boss Encounter (PvE)</Text>
              <Text style={styles.modeSub}>Server-validated turn combat & replay</Text>
            </Pressable>
            <Pressable style={styles.pvpBtn} onPress={() => void start('ranked_pvp')} disabled={loading}>
              <Text style={styles.modeTitle}>Normalized Ranked PvP</Text>
              <Text style={styles.modeSub}>Fair stat bands, trophies & deterministic seed</Text>
            </Pressable>
            <Pressable
              style={[styles.pvpBtn, { borderColor: '#10B981' }]}
              onPress={() => void start('friend_duel')}
              disabled={loading}
            >
              <Text style={styles.modeTitle}>Friend Duel v2 (No Penalty)</Text>
              <Text style={styles.modeSub}>Async tactical duel with full replay</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.arena}>
            <View style={styles.fighters}>
              <View style={styles.fighterCard}>
                <Text style={styles.fName}>{match.attacker.name}</Text>
                <Text style={styles.fHp}>
                  HP {match.attacker.hp}/{match.attacker.maxHp}
                </Text>
              </View>
              <Text style={styles.vs}>VS</Text>
              <View style={styles.fighterCard}>
                <Text style={styles.fName}>{match.defender.name}</Text>
                <Text style={styles.fHp}>
                  HP {match.defender.hp}/{match.defender.maxHp}
                </Text>
              </View>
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
              <View style={{ gap: 8 }}>
                <Pressable style={styles.pveBtn} onPress={() => setMatch(null)}>
                  <Text style={styles.modeTitle}>
                    {match.winnerId === match.attacker.userId ? 'Victory!' : 'Defeat'} — New Match
                  </Text>
                </Pressable>
                <Pressable
                  style={[styles.pvpBtn, { borderColor: '#A855F7' }]}
                  onPress={() => void loadReplay()}
                >
                  <Text style={styles.modeTitle}>View Deterministic Replay</Text>
                  <Text style={styles.modeSub}>Fetch canonical turn-by-turn server log</Text>
                </Pressable>
                {replayEvents ? (
                  <View style={styles.logBox}>
                    {replayEvents.map((ev, idx) => (
                      <Text key={idx} style={styles.logLine}>
                        #{String(ev.sequence ?? idx + 1)} {String(ev.type)}
                        {ev.damage ? ` (${ev.damage} DMG)` : ''}
                      </Text>
                    ))}
                  </View>
                ) : null}
              </View>
            )}

            {loading ? <ActivityIndicator color="#EF4444" /> : null}

            <View style={styles.logBox}>
              {log.map((line, i) => (
                <Text key={i} style={styles.logLine}>
                  • {line}
                </Text>
              ))}
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bgAlt },
  container: { padding: 16, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#131A2A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { color: theme.danger, fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: theme.textPrimary, fontSize: 20, fontWeight: '800' },
  modeBox: { gap: 12, marginTop: 10 },
  pveBtn: {
    backgroundColor: theme.cardBorder,
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.danger,
  },
  pvpBtn: {
    backgroundColor: theme.cardBorder,
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#3B82F6',
  },
  modeTitle: { color: theme.textPrimary, fontSize: 16, fontWeight: '800' },
  modeSub: { color: theme.textSecondary, fontSize: 12, marginTop: 4 },
  arena: { gap: 14 },
  fighters: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fighterCard: {
    flex: 1,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    padding: 14,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#1F2937',
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  fName: { color: theme.textPrimary, fontSize: 14, fontWeight: '800' },
  fHp: { color: theme.info, fontSize: 13, fontWeight: '700', marginTop: 4 },
  vs: { color: theme.warning, fontWeight: '900', fontSize: 16 },
  actions: { flexDirection: 'row', gap: 8 },
  actBtn: {
    flex: 1,
    backgroundColor: '#DC2626',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  actText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  logBox: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  logLine: { color: theme.textSecondary, fontSize: 12 },
});
