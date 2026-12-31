import React, { useEffect, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  claimFinanceQuestReward,
  completeMasteryLesson,
  getFinanceQuestBoard,
  MASTERY_LESSONS,
  type FinanceQuestItem,
  type FinanceRealmAsset,
  type MasteryLesson,
} from '../../services/finance/finance-gamification-engine';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export function FinanceQuestsView() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [quests, setQuests] = useState<FinanceQuestItem[]>([]);
  const [assets, setAssets] = useState<FinanceRealmAsset[]>([]);
  const [boss, setBoss] = useState<{
    name: string;
    currentHp: number;
    maxHp: number;
    attackPower: number;
  } | null>(null);
  const [completedLessons, setCompletedLessons] = useState<string[]>([]);
  const [activeLesson, setActiveLesson] = useState<MasteryLesson | null>(null);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const refresh = async () => {
    const data = await getFinanceQuestBoard();
    setQuests(data.quests);
    setAssets(data.assets);
    setBoss(data.dailyBoss);
    setCompletedLessons(data.completedLessons);
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      const data = await getFinanceQuestBoard();
      if (!active) return;
      setQuests(data.quests);
      setAssets(data.assets);
      setBoss(data.dailyBoss);
      setCompletedLessons(data.completedLessons);
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleClaim = async (q: FinanceQuestItem) => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const res = await claimFinanceQuestReward(q);
    setFeedback(
      `⚔️ Dealt ${res.damageDealt} Boss Damage, +${res.castleStone} Castle Stone` +
        (res.unlockedAssetName ? `, & Unlocked "${res.unlockedAssetName}"!` : '!')
    );
    await refresh();
  };

  const handleAnswerQuiz = async (idx: number) => {
    if (!activeLesson) return;
    setSelectedOption(idx);
    if (idx === activeLesson.correctIndex) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const res = await completeMasteryLesson(activeLesson.id);
      setFeedback(
        res.alreadyClaimed
          ? 'Lesson already mastered!'
          : `🎓 Correct! Dealt ${res.damageDealt} Boss Damage & unlocked Scholar's Ledger Scroll!`
      );
      setActiveLesson(null);
      setSelectedOption(null);
      await refresh();
    } else {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  };

  const bossPct = boss && boss.maxHp > 0 ? Math.min(100, Math.round((boss.currentHp / boss.maxHp) * 100)) : 0;

  return (
    <View style={{ marginBottom: 16 }}>
      {/* Active Boss Card */}
      {boss && (
        <View style={styles.bossCard}>
          <View style={styles.bossTop}>
            <MaterialCommunityIcons name="skull-outline" size={22} color={theme.danger}/>
            <View style={{ flex: 1 }}>
              <Text style={styles.bossTag}>ACTIVE REALM VILLAIN • ATK {boss.attackPower}</Text>
              <Text style={styles.bossName}>{boss.name}</Text>
            </View>
            <Text style={styles.bossHp}>
              {boss.currentHp}/{boss.maxHp} HP
            </Text>
          </View>
          <View style={styles.hpTrack}>
            <View style={[styles.hpFill, { width: `${bossPct}%` }]} />
          </View>
          <Text style={styles.bossHint}>
            Stay under daily limit to strike the Boss &amp; earn Castle Stone. Overspending powers up the Villain!
          </Text>
        </View>
      )}

      {feedback && (
        <View style={styles.feedbackBox}>
          <Text style={styles.feedbackText}>{feedback}</Text>
        </View>
      )}

      {/* Unlocked Realm Assets / Relics */}
      <Text style={styles.sectionTitle}>UNLOCKED REALM ASSETS &amp; RELICS ({assets.length}/6)</Text>
      {assets.length === 0 ? (
        <View style={styles.emptyRelics}>
          <Text style={styles.emptyRelicsText}>
            Complete any Finance Quest or Mastery Quiz below to unlock Citadel Treasury Relics.
          </Text>
        </View>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
          {assets.map((a) => (
            <View key={a.assetId} style={styles.relicCard}>
              <Text style={styles.relicIcon}>{a.icon}</Text>
              <Text style={styles.relicName}>{a.name}</Text>
              <Text style={styles.relicBonus}>{a.bonusLabel}</Text>
            </View>
          ))}
        </ScrollView>
      )}

      {/* 7 Finance Quests */}
      <Text style={styles.sectionTitle}>FINANCE QUESTS (REALM &amp; BOSS REWARDS)</Text>
      {quests.map((q) => {
        const pct = q.target > 0 ? Math.min(100, Math.round((q.progress / q.target) * 100)) : 0;
        return (
          <View key={q.id} style={styles.questCard}>
            <View style={styles.questTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.questTitle}>{q.title}</Text>
                <Text style={styles.questDesc}>{q.description}</Text>
              </View>
              {q.claimed ? (
                <View style={styles.claimedPill}>
                  <Text style={styles.claimedText}>Claimed</Text>
                </View>
              ) : q.eligible ? (
                <TouchableOpacity style={styles.claimBtn} onPress={() => void handleClaim(q)}>
                  <Text style={styles.claimBtnText}>Claim</Text>
                </TouchableOpacity>
              ) : (
                <Text style={styles.progText}>
                  {q.progress}/{q.target} {q.unit}
                </Text>
              )}
            </View>
            <View style={styles.qTrack}>
              <View style={[styles.qFill, { width: `${pct}%` }]} />
            </View>
            <Text style={styles.rewardLine}>
              ⚔️ {q.bossDamage} Boss DMG • 🪨 +{q.castleStoneReward} Stone
              {q.chestTier ? ` • 🧰 ${q.chestTier.toUpperCase()} Chest` : ''}
              {q.realmAsset ? ` • ${q.realmAsset.icon} ${q.realmAsset.name}` : ''}
            </Text>
          </View>
        );
      })}

      {/* Financial Mastery Micro-Quizzes */}
      <Text style={[styles.sectionTitle, { marginTop: 10 }]}>
        FINANCIAL MASTERY ACADEMY ({completedLessons.length}/{MASTERY_LESSONS.length})
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {MASTERY_LESSONS.map((l) => {
          const done = completedLessons.includes(l.id);
          return (
            <TouchableOpacity
              key={l.id}
              style={[styles.lessonCard, done && styles.lessonCardDone]}
              onPress={() => {
                setSelectedOption(null);
                setActiveLesson(l);
              }}
            >
              <Text style={styles.lessonTitle}>{l.title}</Text>
              <Text style={styles.lessonStatus}>
                {done ? '✅ Mastered' : '🎓 +45 Boss DMG • +20 Stone'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Quiz Modal */}
      <Modal
        visible={Boolean(activeLesson)}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveLesson(null)}
      >
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.quizTitle}>{activeLesson?.title}</Text>
            <Text style={styles.quizSummary}>{activeLesson?.summary}</Text>
            <Text style={styles.quizQ}>{activeLesson?.question}</Text>
            {activeLesson?.options.map((opt, idx) => {
              const wrong = selectedOption === idx && idx !== activeLesson.correctIndex;
              return (
                <TouchableOpacity
                  key={opt}
                  style={[styles.optBtn, wrong && { borderColor: theme.danger }]}
                  onPress={() => void handleAnswerQuiz(idx)}
                >
                  <Text style={styles.optText}>{opt}</Text>
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity style={styles.closeBtn} onPress={() => setActiveLesson(null)}>
              <Text style={styles.closeText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  bossCard: {
    backgroundColor: 'rgba(244, 63, 94, 0.08)',
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.35)',
    marginBottom: 12,
  },
  bossTop: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  bossTag: { color: theme.danger, fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  bossName: { color: theme.textPrimary, fontSize: 15, fontWeight: '900' },
  bossHp: { color: theme.danger, fontSize: 12, fontWeight: '800' },
  hpTrack: { height: 6, borderRadius: 3, backgroundColor: theme.cardBorder, overflow: 'hidden' },
  hpFill: { height: 6, borderRadius: 3, backgroundColor: theme.danger },
  bossHint: { color: theme.textSecondary, fontSize: 11, marginTop: 6 },
  feedbackBox: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderWidth: 1,
    borderColor: theme.primary,
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
  },
  feedbackText: { color: theme.primary, fontSize: 12, fontWeight: '800' },
  sectionTitle: { color: theme.textSecondary, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.6, marginBottom: 8 },
  emptyRelics: {
    backgroundColor: theme.surfaceElevated,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    marginBottom: 14,
  },
  emptyRelicsText: { color: theme.textMuted, fontSize: 12 },
  relicCard: {
    width: 145,
    backgroundColor: theme.surfaceElevated,
    borderRadius: 24,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
    marginRight: 10,
  },
  relicIcon: { fontSize: 22, marginBottom: 4 },
  relicName: { color: theme.textPrimary, fontSize: 12.5, fontWeight: '800' },
  relicBonus: { color: theme.warning, fontSize: 10.5, marginTop: 2 },
  questCard: {
    backgroundColor: theme.surfaceElevated,
    borderRadius: 24,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    marginBottom: 8,
  },
  questTop: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  questTitle: { color: theme.textPrimary, fontSize: 13.5, fontWeight: '800' },
  questDesc: { color: theme.textMuted, fontSize: 11, marginTop: 2 },
  claimBtn: {
    backgroundColor: theme.primary,
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  claimBtnText: { color: theme.bg, fontSize: 11.5, fontWeight: '900' },
  claimedPill: {
    backgroundColor: 'rgba(16,185,129,0.14)',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  claimedText: { color: theme.primary, fontSize: 11, fontWeight: '800' },
  progText: { color: theme.info, fontSize: 11, fontWeight: '800' },
  qTrack: { height: 5, borderRadius: 3, backgroundColor: theme.cardBorder, overflow: 'hidden', marginBottom: 6 },
  qFill: { height: 5, borderRadius: 3, backgroundColor: theme.primary },
  rewardLine: { color: theme.textSecondary, fontSize: 10.5, fontWeight: '700' },
  lessonCard: {
    width: 195,
    backgroundColor: theme.surfaceElevated,
    borderRadius: 24,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    marginRight: 10,
  },
  lessonCardDone: { borderColor: theme.primary },
  lessonTitle: { color: theme.textPrimary, fontSize: 13, fontWeight: '800', marginBottom: 6 },
  lessonStatus: { color: theme.info, fontSize: 11, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: 'rgba(2,6,23,0.82)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: theme.surfaceElevated,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    borderTopWidth: 1,
    borderColor: theme.cardBorder,
  },
  quizTitle: { color: theme.primary, fontSize: 16, fontWeight: '900', marginBottom: 8 },
  quizSummary: { color: theme.textSecondary, fontSize: 13, lineHeight: 19, marginBottom: 14 },
  quizQ: { color: theme.textPrimary, fontSize: 14, fontWeight: '800', marginBottom: 10 },
  optBtn: {
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderRadius: 11,
    padding: 12,
    marginBottom: 8,
  },
  optText: { color: theme.textPrimary, fontSize: 13, fontWeight: '700' },
  closeBtn: { alignItems: 'center', paddingVertical: 10, marginTop: 4 },
  closeText: { color: theme.textSecondary, fontWeight: '700' },
});
