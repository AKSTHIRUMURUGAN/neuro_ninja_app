import React, { useCallback, useEffect, useState } from 'react';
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
import { router } from 'expo-router';
import { realmEngine, type TrainingResponse } from '@/services/shinobi-realm/realm-engine';
import { FIGHTING_STYLES, REALM_ATTRIBUTE_META } from '@/services/shinobi-realm/realm-config';
import { CozyScreenBackdrop } from '../../components/ui/CozyScreenBackdrop';
import { COZY_DETAIL_ICONS } from '../../constants/cozy-icons';
import { Image as ExpoImage } from 'expo-image';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export default function RealmTrainingScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [loading, setLoading] = useState(true);
  const [state, setState] = useState<TrainingResponse | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await realmEngine.getTrainingState();
      setState(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleUnlock = async (skillId: string) => {
    const res = await realmEngine.unlockSkill(skillId, true);
    if (!res.ok) {
      Alert.alert('Skill Unlock', res.error || 'Unable to unlock skill');
      return;
    }
    Alert.alert('Unlocked!', 'Skill unlocked and equipped.');
    await load();
  };

  const handleSelectStyle = async (styleId: string) => {
    const res = await realmEngine.setFightingStyle(styleId);
    if (!res.ok) {
      Alert.alert('Fighting Style', res.error || 'Could not switch style');
      return;
    }
    await load();
  };

  const handleToggleEquip = async (skillId: string) => {
    const res = await realmEngine.toggleEquipSkill(skillId);
    if (!res.ok) {
      Alert.alert('Skill Loadout', res.error || 'Could not update loadout');
      return;
    }
    await load();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <CozyScreenBackdrop moduleColor="#818CF8" />
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <MaterialCommunityIcons name="arrow-left" size={22} color={theme.textPrimary} />
          </Pressable>
          <ExpoImage
            source={COZY_DETAIL_ICONS.challenge}
            style={{ width: 34, height: 34 }}
            contentFit="contain"
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>TRAINING REALM</Text>
            <Text style={styles.title}>Attributes &amp; Skill Tree</Text>
          </View>
        </View>

        {loading || !state ? (
          <ActivityIndicator color={theme.primary} style={{ marginTop: 40 }} />
        ) : (
          <>
            <Text style={styles.sectionTitle}>Six Shinobi Attributes</Text>
            <View style={styles.attrGrid}>
              {REALM_ATTRIBUTE_META.map((meta) => {
                const attr = state.attributes.find((a) => a.key === meta.key);
                const pct = attr
                  ? Math.min(100, Math.round((attr.currentLevelXp / Math.max(1, attr.nextLevelXp)) * 100))
                  : 0;
                return (
                  <View key={meta.key} style={styles.attrCard}>
                    <View style={styles.attrTop}>
                      <Text style={[styles.attrLabel, { color: meta.color }]}>{meta.label}</Text>
                      <Text style={styles.attrLvl}>Lv.{attr?.level ?? 1}</Text>
                    </View>
                    <Text style={styles.attrSource}>{meta.sourceLabel}</Text>
                    <View style={styles.barBg}>
                      <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: meta.color }]} />
                    </View>
                  </View>
                );
              })}
            </View>

            <Text style={styles.sectionTitle}>Fighting Styles (Tap to Switch)</Text>
            <View style={styles.styleRow}>
              {FIGHTING_STYLES.map((st) => {
                const active = state.fightingStyle === st.id;
                return (
                  <Pressable
                    key={st.id}
                    onPress={() => void handleSelectStyle(st.id)}
                    style={[
                      styles.styleChip,
                      { borderColor: st.color },
                      active && { backgroundColor: `${st.color}22` },
                    ]}
                  >
                    <Text style={[styles.styleName, { color: st.color }]}>
                      {st.name} {active ? '✓' : ''}
                    </Text>
                    <Text style={styles.styleFocus}>{st.focus}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.sectionTitle}>
              Combat Skill Tree ({state.equippedSkillIds.length}/4 Equipped)
            </Text>
            {state.skillsCatalog.length === 0 ? (
              <Text style={styles.emptyText}>
                Sign in via Cloud Sync to unlock and equip server-validated combat skills.
              </Text>
            ) : (
              state.skillsCatalog.map((sk) => {
                const unlocked = state.unlockedSkillIds.includes(sk.skillId);
                const equipped = state.equippedSkillIds.includes(sk.skillId);
                return (
                  <View key={sk.skillId} style={styles.skillCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.skillName}>
                        {sk.name} · <Text style={styles.skillTier}>{sk.style.toUpperCase()} T{sk.tier}</Text>
                      </Text>
                      <Text style={styles.skillDesc}>{sk.description}</Text>
                      <Text style={styles.skillMeta}>
                        Req Lv.{sk.requiredLevel} · {sk.staminaCost} Stamina · CD {sk.cooldownTurns}t
                      </Text>
                    </View>
                    <Pressable
                      onPress={() =>
                        void (unlocked ? handleToggleEquip(sk.skillId) : handleUnlock(sk.skillId))
                      }
                      style={[
                        styles.unlockBtn,
                        unlocked && styles.unlockedBtn,
                        equipped && { backgroundColor: '#10B981' },
                      ]}
                    >
                      <Text style={styles.unlockText}>
                        {equipped ? 'Equipped' : unlocked ? 'Equip' : `${sk.coinCost}c`}
                      </Text>
                    </Pressable>
                  </View>
                );
              })
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  container: { padding: 16, paddingBottom: 40, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { color: theme.primary, fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  title: { color: theme.textPrimary, fontSize: 20, fontWeight: '900' },
  sectionTitle: { color: theme.textPrimary, fontSize: 15, fontWeight: '800', marginTop: 4 },
  attrGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  attrCard: {
    width: '48%',
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 22,
    padding: 13,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    gap: 6,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: theme.isDark ? 0.4 : 0.75,
    shadowRadius: 12,
    elevation: theme.isDark ? 3 : 2,
  },
  attrTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  attrLabel: { fontSize: 14, fontWeight: '800' },
  attrLvl: { color: theme.textPrimary, fontSize: 13, fontWeight: '800' },
  attrSource: { color: theme.textSecondary, fontSize: 11 },
  barBg: { height: 7, backgroundColor: theme.surface, borderRadius: 999, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 999 },
  styleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  styleChip: {
    width: '48%',
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 18,
    padding: 12,
    borderWidth: 1.2,
  },
  styleName: { fontSize: 13, fontWeight: '800' },
  styleFocus: { color: theme.textSecondary, fontSize: 11, marginTop: 2 },
  emptyText: {
    color: theme.textSecondary,
    fontSize: 13,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    padding: 14,
    lineHeight: 19,
  },
  skillCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.glassSurface ?? theme.card,
    padding: 14,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: theme.isDark ? 0.4 : 0.75,
    shadowRadius: 12,
    elevation: theme.isDark ? 3 : 2,
  },
  skillName: { color: theme.textPrimary, fontSize: 14, fontWeight: '800' },
  skillTier: { color: theme.info, fontSize: 11 },
  skillDesc: { color: theme.textSecondary, fontSize: 12, marginTop: 2 },
  skillMeta: { color: theme.textMuted, fontSize: 11, marginTop: 4 },
  unlockBtn: {
    backgroundColor: theme.primary,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
  },
  unlockedBtn: {
    backgroundColor: hexToRgba('#10B981', theme.isDark ? 0.25 : 0.16),
    borderWidth: 1,
    borderColor: '#10B981',
  },
  unlockText: { color: theme.primaryText, fontWeight: '800', fontSize: 12 },
});
