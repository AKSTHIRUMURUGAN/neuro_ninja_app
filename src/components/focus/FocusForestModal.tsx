import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import type { NinjaThemeTokens } from '../../constants/theme';
import { addFocusCoins, loadNinjaSettings } from '../../services/storage';
import {
  getActiveSeed,
  getGrovePlants,
  getUnlockedSeeds,
  setActiveSeed,
  TREE_SPECIES_CATALOG,
  unlockSeed,
  type PlantRecord,
  type TreeSpecies,
} from '../../services/focus/focus-forest-service';

interface FocusForestModalProps {
  visible: boolean;
  initialTab?: 'seeds' | 'forest';
  onClose: () => void;
  onSelectSpecies?: (species: TreeSpecies) => void;
}

export function FocusForestModal(props: FocusForestModalProps) {
  if (!props.visible) return null;
  return <FocusForestModalInner key={props.initialTab || 'seeds'} {...props} />;
}

function FocusForestModalInner({
  visible,
  initialTab = 'seeds',
  onClose,
  onSelectSpecies,
}: FocusForestModalProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showAlert, showToast } = useNinjaAlert();

  const [tab, setTab] = useState<'seeds' | 'forest'>(initialTab);
  const [activeSpecies, setActiveSpecies] = useState<TreeSpecies>('bonsai');
  const [unlocked, setUnlocked] = useState<TreeSpecies[]>(['bonsai']);
  const [plants, setPlants] = useState<PlantRecord[]>([]);
  const [coins, setCoins] = useState(0);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    void Promise.all([
      getActiveSeed(),
      getUnlockedSeeds(),
      getGrovePlants(),
      loadNinjaSettings(),
    ]).then(([seed, unl, grove, settings]) => {
      if (!active) return;
      setActiveSpecies(seed);
      setUnlocked(unl);
      setPlants(grove);
      setCoins(settings.focusCoins ?? 0);
    });
    return () => {
      active = false;
    };
  }, [visible]);

  const handleChooseSeed = async (species: TreeSpecies) => {
    const meta = TREE_SPECIES_CATALOG[species];
    if (unlocked.includes(species)) {
      void Haptics.selectionAsync();
      await setActiveSeed(species);
      setActiveSpecies(species);
      onSelectSpecies?.(species);
      showToast({
        title: `${meta.name} Selected`,
        message: 'Your next focus block will grow this species.',
        type: 'success',
        icon: 'sprout',
      });
      return;
    }

    if (coins < meta.cost) {
      showAlert({
        title: 'Not Enough Focus Coins',
        message: `You need ${meta.cost} Focus Coins to unlock ${meta.name}. Complete focus blocks to earn more!`,
        type: 'warning',
        icon: 'coin',
      });
      return;
    }

    await addFocusCoins(-meta.cost);
    const nextUnlocked = await unlockSeed(species);
    setUnlocked(nextUnlocked);
    setActiveSpecies(species);
    setCoins((c) => Math.max(0, c - meta.cost));
    onSelectSpecies?.(species);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showToast({
      title: `${meta.name} Unlocked!`,
      message: 'Selected as your active focus seed.',
      type: 'success',
      icon: 'sprout',
    });
  };

  const healthyCount = plants.filter((p) => p.completed).length;
  const witheredCount = plants.filter((p) => !p.completed).length;
  const totalMinutes = plants.reduce((sum, p) => sum + (p.completed ? p.durationMinutes : 0), 0);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>UNIFIED FOCUS FOREST</Text>
              <Text style={styles.title}>Seed Nursery &amp; Grove</Text>
            </View>
            <View style={styles.coinBadge}>
              <MaterialCommunityIcons name="cash-multiple" size={14} color="#F59E0B" />
              <Text style={styles.coinText}>{coins}</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={styles.segment}>
            <TouchableOpacity
              style={[styles.segBtn, tab === 'seeds' && styles.segBtnActive]}
              onPress={() => setTab('seeds')}
            >
              <Text style={[styles.segText, tab === 'seeds' && styles.segTextActive]}>
                Seed Nursery
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.segBtn, tab === 'forest' && styles.segBtnActive]}
              onPress={() => setTab('forest')}
            >
              <Text style={[styles.segText, tab === 'forest' && styles.segTextActive]}>
                My Forest ({healthyCount})
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            {tab === 'seeds' ? (
              (Object.keys(TREE_SPECIES_CATALOG) as TreeSpecies[]).map((key) => {
                const meta = TREE_SPECIES_CATALOG[key];
                const isUnlocked = unlocked.includes(key);
                const isSelected = activeSpecies === key;
                return (
                  <TouchableOpacity
                    key={key}
                    activeOpacity={0.86}
                    onPress={() => void handleChooseSeed(key)}
                    style={[
                      styles.seedCard,
                      isSelected && { borderColor: meta.accent, backgroundColor: `${meta.accent}18` },
                    ]}
                  >
                    <View style={[styles.seedIconBox, { backgroundColor: `${meta.accent}22` }]}>
                      <MaterialCommunityIcons name={meta.iconName} size={24} color={meta.accent} />
                    </View>
                    <View style={styles.seedInfo}>
                      <Text style={styles.seedTitle}>{meta.name}</Text>
                      <Text style={styles.seedTagline}>{meta.tagline}</Text>
                    </View>
                    {isSelected ? (
                      <View style={[styles.pill, { backgroundColor: meta.accent }]}>
                        <Text style={styles.pillTextDark}>Active</Text>
                      </View>
                    ) : isUnlocked ? (
                      <View style={styles.pillOutline}>
                        <Text style={styles.pillTextLight}>Select</Text>
                      </View>
                    ) : (
                      <View style={styles.pillOutline}>
                        <Text style={[styles.pillTextLight, { color: '#F59E0B' }]}>
                          {meta.cost} Coins
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })
            ) : (
              <>
                <View style={styles.statsRow}>
                  <View style={styles.statBox}>
                    <Text style={[styles.statVal, { color: '#10B981' }]}>{healthyCount}</Text>
                    <Text style={styles.statLbl}>Thriving</Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={[styles.statVal, { color: '#F59E0B' }]}>{totalMinutes}m</Text>
                    <Text style={styles.statLbl}>Planted</Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={[styles.statVal, { color: '#EF4444' }]}>{witheredCount}</Text>
                    <Text style={styles.statLbl}>Withered</Text>
                  </View>
                </View>

                {plants.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <MaterialCommunityIcons name="sprout" size={32} color={theme.textMuted} />
                    <Text style={styles.emptyTitle}>Your Forest Awaits</Text>
                    <Text style={styles.emptySub}>
                      Complete a focus block to plant your first {TREE_SPECIES_CATALOG[activeSpecies].name}.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.forestGrid}>
                    {plants.slice(0, 30).map((p) => {
                      const meta = TREE_SPECIES_CATALOG[p.species] ?? TREE_SPECIES_CATALOG.bonsai;
                      return (
                        <View
                          key={p.id}
                          style={[
                            styles.treeTile,
                            !p.completed && { opacity: 0.55, borderColor: 'rgba(239,68,68,0.35)' },
                          ]}
                        >
                          <MaterialCommunityIcons
                            name={p.completed ? meta.iconName : 'tree-outline'}
                            size={24}
                            color={p.completed ? meta.accent : '#94A3B8'}
                          />
                          <Text style={styles.treeName} numberOfLines={1}>
                            {p.completed ? meta.name : 'Withered'}
                          </Text>
                          <Text style={styles.treeMins}>{p.durationMinutes}m</Text>
                        </View>
                      );
                    })}
                  </View>
                )}
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(2, 6, 23, 0.78)' },
    backdrop: { flex: 1 },
    sheet: {
      backgroundColor: theme.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      padding: 20,
      maxHeight: '84%',
    },
    handle: {
      width: 38,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.cardBorder,
      alignSelf: 'center',
      marginBottom: 12,
    },
    header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
    kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 1.1, color: theme.primary },
    title: { fontSize: 18, fontWeight: '900', color: theme.textPrimary },
    coinBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: 'rgba(245, 158, 11, 0.14)',
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
    },
    coinText: { fontSize: 12, fontWeight: '800', color: '#F59E0B' },
    closeBtn: { padding: 4 },
    segment: {
      flexDirection: 'row',
      backgroundColor: theme.bg,
      borderRadius: 12,
      padding: 4,
      marginBottom: 14,
    },
    segBtn: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
    segBtnActive: { backgroundColor: theme.card },
    segText: { fontSize: 13, fontWeight: '700', color: theme.textMuted },
    segTextActive: { color: theme.textPrimary },
    body: { gap: 10, paddingBottom: 24 },
    seedCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderRadius: 16,
      backgroundColor: theme.bg,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    seedIconBox: {
      width: 44,
      height: 44,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    seedInfo: { flex: 1, gap: 2 },
    seedTitle: { fontSize: 14.5, fontWeight: '800', color: theme.textPrimary },
    seedTagline: { fontSize: 11.5, color: theme.textMuted },
    pill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
    pillTextDark: { fontSize: 11.5, fontWeight: '800', color: '#07110E' },
    pillOutline: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    pillTextLight: { fontSize: 11.5, fontWeight: '700', color: theme.textPrimary },
    statsRow: { flexDirection: 'row', gap: 10, marginBottom: 6 },
    statBox: {
      flex: 1,
      backgroundColor: theme.bg,
      borderRadius: 14,
      padding: 12,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    statVal: { fontSize: 18, fontWeight: '900' },
    statLbl: { fontSize: 11, fontWeight: '600', color: theme.textMuted, marginTop: 2 },
    emptyBox: { alignItems: 'center', paddingVertical: 28, gap: 6 },
    emptyTitle: { fontSize: 15, fontWeight: '800', color: theme.textPrimary },
    emptySub: { fontSize: 12, color: theme.textMuted, textAlign: 'center', maxWidth: 260 },
    forestGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    treeTile: {
      width: '31%',
      backgroundColor: theme.bg,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingVertical: 12,
      paddingHorizontal: 8,
      alignItems: 'center',
      gap: 4,
    },
    treeName: { fontSize: 11, fontWeight: '700', color: theme.textPrimary },
    treeMins: { fontSize: 10, fontWeight: '600', color: theme.textMuted },
  });
