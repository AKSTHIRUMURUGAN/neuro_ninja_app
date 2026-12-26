import React, { useCallback, useMemo, useState } from 'react';
import { LifeOSMascotChatFab } from '../../../components/lifeos/LifeOSMascotChatFab';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  AFFIRMATION_CATEGORIES,
  VISION_CATEGORIES,
  manifestService,
  type AffirmationCategory,
  type AffirmationItem,
  type ManifestData,
  type VisionStatement,
  type WhyStatement,
} from '../../../services/manifest/manifest-service';
import {
  ManifestEditorModal,
  type ManifestTab,
} from '../../../components/manifest/ManifestEditorModal';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { useNinjaAlert } from '../../../context/ninja-alert-context';
import { resolveMascotSource } from '../../../constants/mascots';
import { hexToRgba, type NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function ManifestScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();
  const router = useRouter();

  const [data, setData] = useState<ManifestData>({
    affirmations: [],
    visions: [],
    whys: [],
    ritualLog: [],
  });
  const [tab, setTab] = useState<ManifestTab>('affirmations');
  const [affFilter, setAffFilter] = useState<AffirmationCategory | 'all'>('all');
  const [deckIndex, setDeckIndex] = useState(0);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editAff, setEditAff] = useState<AffirmationItem | null>(null);
  const [editVis, setEditVis] = useState<VisionStatement | null>(null);
  const [editWhy, setEditWhy] = useState<WhyStatement | null>(null);

  const refresh = useCallback(() => {
    void manifestService.getAll().then(setData);
  }, []);

  useFocusEffect(refresh);

  const todayRitual = useMemo(() => {
    const t = todayKey();
    return data.ritualLog.find((r) => r.date === t)?.completedCount ?? 0;
  }, [data.ritualLog]);

  const sortedAffirmations = useMemo(() => {
    const list =
      affFilter === 'all'
        ? data.affirmations
        : data.affirmations.filter((a) => a.category === affFilter);
    return [...list].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [data.affirmations, affFilter]);

  const deckItem =
    sortedAffirmations.length > 0
      ? sortedAffirmations[deckIndex % sortedAffirmations.length]
      : null;

  const handleShuffle = () => {
    void Haptics.selectionAsync();
    if (sortedAffirmations.length <= 1) return;
    setDeckIndex((prev) => (prev + 1) % sortedAffirmations.length);
  };

  const handleClaim = async (id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const res = await manifestService.claimAffirmation(id);
    setData(res.data);
    if (res.todayRitual === 3 || res.todayRitual === 9 || res.todayRitual === 18) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast({
        title: `Ritual milestone: ${res.todayRitual}/18!`,
        message: 'Your mindset is locking in.',
        mood: 'celebrate',
      });
    }
  };

  const morningDone = Math.min(3, todayRitual);
  const afternoonDone = Math.min(6, Math.max(0, todayRitual - 3));
  const eveningDone = Math.min(9, Math.max(0, todayRitual - 9));

  return (
    <SafeAreaView style={styles.safeArea}>
      <CozyScreenBackdrop moduleColor="#8B5CF6" />

      <View style={styles.header}>
        <TouchableOpacity style={styles.iconPill} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>DAILY RITUAL &amp; VISION</Text>
          <Text style={styles.headerTitle}>Manifest</Text>
        </View>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => {
            setEditAff(null);
            setEditVis(null);
            setEditWhy(null);
            setEditorOpen(true);
          }}
        >
          <Ionicons name="add" size={20} color={theme.primaryText} />
          <Text style={styles.addBtnText}>Add</Text>
        </TouchableOpacity>
      </View>

      {/* 3-tab Switcher */}
      <View style={styles.segmentWrap}>
        {(
          [
            { id: 'affirmations', label: 'Affirmations' },
            { id: 'vision', label: 'Vision' },
            { id: 'why', label: 'Why' },
          ] as { id: ManifestTab; label: string }[]
        ).map((t) => {
          const active = tab === t.id;
          return (
            <TouchableOpacity
              key={t.id}
              style={[styles.segBtn, active && styles.segBtnActive]}
              onPress={() => setTab(t.id)}
            >
              <Text style={[styles.segText, active && styles.segTextActive]}>
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scroll}>
        {tab === 'affirmations' && (
          <>
            {/* 3-6-9 Daily Ritual Card */}
            <View style={styles.ritualCard}>
              <View style={styles.ritualTop}>
                <Text style={styles.ritualKicker}>3-6-9 DAILY RITUAL</Text>
                <Text style={styles.ritualCount}>{Math.min(18, todayRitual)} / 18</Text>
              </View>
              <View style={styles.ritualRow}>
                {[
                  { label: 'Morning', done: morningDone, total: 3 },
                  { label: 'Afternoon', done: afternoonDone, total: 6 },
                  { label: 'Evening', done: eveningDone, total: 9 },
                ].map((slot) => (
                  <View key={slot.label} style={styles.ritualSlot}>
                    <Text style={styles.slotLabel}>
                      {slot.label} · {slot.done}/{slot.total}
                    </Text>
                    <View style={styles.slotTrack}>
                      <View
                        style={[
                          styles.slotFill,
                          { width: `${(slot.done / slot.total) * 100}%` },
                        ]}
                      />
                    </View>
                  </View>
                ))}
              </View>
            </View>

            {/* Hero Daily Focus Deck */}
            {deckItem && (
              <View style={styles.deckCard}>
                <View style={styles.deckTop}>
                  <Text style={styles.deckCat}>
                    {deckItem.category.toUpperCase()}
                  </Text>
                  <TouchableOpacity style={styles.shuffleBtn} onPress={handleShuffle}>
                    <Ionicons name="shuffle-outline" size={14} color={theme.textSecondary} />
                    <Text style={styles.shuffleText}>Next</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.deckQuote}>&ldquo;{deckItem.text}&rdquo;</Text>
                <TouchableOpacity
                  style={styles.claimBtn}
                  onPress={() => void handleClaim(deckItem.id)}
                >
                  <Ionicons name="sparkles" size={16} color={theme.primaryText} />
                  <Text style={styles.claimBtnText}>
                    Claim It (+1) · {deckItem.repeatCount}x
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Category Filter Chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.chipStrip}
              contentContainerStyle={styles.chipContent}
            >
              <TouchableOpacity
                style={[styles.catChip, affFilter === 'all' && styles.catChipActive]}
                onPress={() => setAffFilter('all')}
              >
                <Text style={[styles.catText, affFilter === 'all' && styles.catTextActive]}>
                  All
                </Text>
              </TouchableOpacity>
              {AFFIRMATION_CATEGORIES.map((c) => {
                const active = affFilter === c.id;
                return (
                  <TouchableOpacity
                    key={c.id}
                    style={[styles.catChip, active && styles.catChipActive]}
                    onPress={() => setAffFilter(c.id)}
                  >
                    <Text style={[styles.catText, active && styles.catTextActive]}>
                      {c.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {sortedAffirmations.length === 0 ? (
              <View style={styles.emptyBox}>
                <Image
                  source={resolveMascotSource('waving', 100)}
                  style={{ width: 90, height: 90 }}
                  contentFit="contain"
                />
                <Text style={styles.emptyTitle}>No affirmations here yet</Text>
                <Text style={styles.emptySub}>
                  Write a calm, present-tense statement you want to live by.
                </Text>
              </View>
            ) : (
              sortedAffirmations.map((a) => {
                const meta = AFFIRMATION_CATEGORIES.find((c) => c.id === a.category);
                return (
                  <View key={a.id} style={styles.itemCard}>
                    <View style={styles.itemTop}>
                      <Text style={[styles.itemCat, { color: meta?.color ?? theme.primary }]}>
                        {a.category.toUpperCase()} · {a.repeatCount}x
                      </Text>
                      <View style={styles.itemActions}>
                        <TouchableOpacity
                          onPress={() =>
                            void manifestService.togglePinAffirmation(a.id).then(setData)
                          }
                        >
                          <Ionicons
                            name={a.pinned ? 'pin' : 'pin-outline'}
                            size={16}
                            color={a.pinned ? theme.primary : theme.textMuted}
                          />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => {
                            setEditAff(a);
                            setEditorOpen(true);
                          }}
                        >
                          <Ionicons name="pencil-outline" size={16} color={theme.textMuted} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() =>
                            void manifestService.deleteAffirmation(a.id).then(setData)
                          }
                        >
                          <Ionicons name="trash-outline" size={16} color="#E15B64" />
                        </TouchableOpacity>
                      </View>
                    </View>
                    <Text style={styles.itemBody}>{a.text}</Text>
                  </View>
                );
              })
            )}
          </>
        )}

        {tab === 'vision' && (
          data.visions.length === 0 ? (
            <View style={styles.emptyBox}>
              <Image
                source={resolveMascotSource('proud', 100)}
                style={{ width: 90, height: 90 }}
                contentFit="contain"
              />
              <Text style={styles.emptyTitle}>No vision statements yet</Text>
              <Text style={styles.emptySub}>
                Paint a picture of your ideal year across life areas.
              </Text>
            </View>
          ) : (
            data.visions.map((v) => {
              const meta = VISION_CATEGORIES.find((c) => c.id === v.category);
              return (
                <View key={v.id} style={styles.itemCard}>
                  <View style={styles.itemTop}>
                    <View style={styles.badgeRow}>
                      <Text style={[styles.itemCat, { color: meta?.color ?? theme.primary }]}>
                        {v.category.toUpperCase()}
                      </Text>
                      {v.horizon ? (
                        <View style={styles.horizonPill}>
                          <Text style={styles.horizonText}>{v.horizon}</Text>
                        </View>
                      ) : null}
                    </View>
                    <View style={styles.itemActions}>
                      <TouchableOpacity
                        onPress={() => {
                          setEditVis(v);
                          setEditorOpen(true);
                        }}
                      >
                        <Ionicons name="pencil-outline" size={16} color={theme.textMuted} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() =>
                          void manifestService.deleteVision(v.id).then(setData)
                        }
                      >
                        <Ionicons name="trash-outline" size={16} color="#E15B64" />
                      </TouchableOpacity>
                    </View>
                  </View>
                  <Text style={styles.cardTitle}>{v.title}</Text>
                  <Text style={styles.quoteBody}>&ldquo;{v.statement}&rdquo;</Text>
                </View>
              );
            })
          )
        )}

        {tab === 'why' && (
          data.whys.length === 0 ? (
            <View style={styles.emptyBox}>
              <Image
                source={resolveMascotSource('waving', 100)}
                style={{ width: 90, height: 90 }}
                contentFit="contain"
              />
              <Text style={styles.emptyTitle}>No WHY anchors yet</Text>
              <Text style={styles.emptySub}>
                Record what keeps you going when motivation fades.
              </Text>
            </View>
          ) : (
            data.whys.map((w) => (
              <View key={w.id} style={styles.itemCard}>
                <View style={styles.itemTop}>
                  <View style={styles.flameRow}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Ionicons
                        key={n}
                        name={n <= w.intensity ? 'flame' : 'flame-outline'}
                        size={14}
                        color={n <= w.intensity ? '#EC4899' : theme.textMuted}
                      />
                    ))}
                  </View>
                  <View style={styles.itemActions}>
                    <TouchableOpacity
                      onPress={() => {
                        setEditWhy(w);
                        setEditorOpen(true);
                      }}
                    >
                      <Ionicons name="pencil-outline" size={16} color={theme.textMuted} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => void manifestService.deleteWhy(w.id).then(setData)}
                    >
                      <Ionicons name="trash-outline" size={16} color="#E15B64" />
                    </TouchableOpacity>
                  </View>
                </View>
                <Text style={styles.cardTitle}>{w.title}</Text>
                <Text style={styles.itemBody}>{w.text}</Text>
              </View>
            ))
          )
        )}
      </ScrollView>

      <ManifestEditorModal
        visible={editorOpen}
        tab={tab}
        editingAffirmation={editAff}
        editingVision={editVis}
        editingWhy={editWhy}
        onClose={() => {
          setEditorOpen(false);
          setEditAff(null);
          setEditVis(null);
          setEditWhy(null);
        }}
        onSaveAffirmation={async (payload, id) => {
          const next = await manifestService.upsertAffirmation(payload, id);
          setData(next);
          showToast({
            title: id ? 'Affirmation updated' : 'Affirmation added!',
            mood: 'happy',
          });
        }}
        onSaveVision={async (payload, id) => {
          const next = await manifestService.upsertVision(payload, id);
          setData(next);
          showToast({
            title: id ? 'Vision updated' : 'Vision saved!',
            mood: 'celebrate',
          });
        }}
        onSaveWhy={async (payload, id) => {
          const next = await manifestService.upsertWhy(payload, id);
          setData(next);
          showToast({
            title: id ? 'Why anchor updated' : 'Why anchor saved!',
            mood: 'happy',
          });
        }}
      />
      <LifeOSMascotChatFab buddy="kage" domain="Manifest & Vision" />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: theme.bg },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 10,
      gap: 12,
    },
    iconPill: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    kicker: { fontSize: 9.5, fontWeight: '800', color: '#8B5CF6', letterSpacing: 1.2 },
    headerTitle: { fontSize: 22, fontWeight: '900', color: theme.textPrimary },
    addBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 999,
      backgroundColor: theme.primary,
    },
    addBtnText: { fontSize: 13, fontWeight: '800', color: theme.primaryText },
    segmentWrap: {
      flexDirection: 'row',
      marginHorizontal: 16,
      marginBottom: 8,
      padding: 4,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 4,
    },
    segBtn: { flex: 1, paddingVertical: 8, borderRadius: 999, alignItems: 'center' },
    segBtnActive: { backgroundColor: theme.primary },
    segText: { fontSize: 12.5, fontWeight: '700', color: theme.textSecondary },
    segTextActive: { color: theme.primaryText, fontWeight: '800' },
    scroll: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 36, gap: 10 },
    ritualCard: {
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 13,
      gap: 8,
    },
    ritualTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    ritualKicker: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: '#8B5CF6' },
    ritualCount: { fontSize: 12, fontWeight: '900', color: theme.textPrimary },
    ritualRow: { flexDirection: 'row', gap: 8 },
    ritualSlot: { flex: 1, gap: 4 },
    slotLabel: { fontSize: 10, fontWeight: '700', color: theme.textMuted },
    slotTrack: { height: 6, borderRadius: 3, backgroundColor: theme.cardBorder, overflow: 'hidden' },
    slotFill: { height: '100%', backgroundColor: '#8B5CF6', borderRadius: 3 },
    deckCard: {
      backgroundColor: hexToRgba('#8B5CF6', theme.isDark ? 0.16 : 0.08),
      borderRadius: 24,
      borderWidth: 1,
      borderColor: hexToRgba('#8B5CF6', 0.3),
      padding: 18,
      gap: 12,
    },
    deckTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    deckCat: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: '#8B5CF6' },
    shuffleBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    shuffleText: { fontSize: 11, fontWeight: '700', color: theme.textSecondary },
    deckQuote: {
      fontSize: 18,
      fontWeight: '800',
      lineHeight: 26,
      color: theme.textPrimary,
      fontStyle: 'italic',
    },
    claimBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: theme.primary,
      borderRadius: 999,
      paddingVertical: 11,
    },
    claimBtnText: { fontSize: 13.5, fontWeight: '900', color: theme.primaryText },
    chipStrip: { flexGrow: 0, flexShrink: 0, maxHeight: 36 },
    chipContent: { gap: 7, alignItems: 'center' },
    catChip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    catChipActive: { backgroundColor: theme.primarySoft, borderColor: theme.primary },
    catText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary },
    catTextActive: { color: theme.primary, fontWeight: '800' },
    itemCard: {
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 14,
      gap: 7,
    },
    itemTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    itemCat: { fontSize: 9.5, fontWeight: '800', letterSpacing: 0.9 },
    horizonPill: {
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    horizonText: { fontSize: 9.5, fontWeight: '800', color: theme.textSecondary },
    itemActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    cardTitle: { fontSize: 16, fontWeight: '800', color: theme.textPrimary },
    itemBody: { fontSize: 13.5, lineHeight: 20, color: theme.textSecondary },
    quoteBody: { fontSize: 14, lineHeight: 21, fontStyle: 'italic', color: theme.textSecondary },
    flameRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
    emptyBox: { alignItems: 'center', paddingVertical: 40, gap: 8 },
    emptyTitle: { fontSize: 18, fontWeight: '800', color: theme.textPrimary },
    emptySub: { fontSize: 13, color: theme.textMuted, textAlign: 'center' },
  });
