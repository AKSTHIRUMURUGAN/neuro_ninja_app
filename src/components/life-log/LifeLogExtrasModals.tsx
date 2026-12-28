import React, { useEffect, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useNinjaTheme } from '@/context/theme-context';
import { LIFE_MOODS, type LifeLogMemory } from '@/types/life-log';

interface PhotoViewerProps {
  visible: boolean;
  photos: LifeLogMemory[];
  initialId?: string;
  onClose: () => void;
}

export function LifeLogPhotoViewerModal(props: PhotoViewerProps) {
  if (!props.visible) return null;
  return <LifeLogPhotoViewerInner key={props.initialId || 'first'} {...props} />;
}

function LifeLogPhotoViewerInner({
  visible,
  photos,
  initialId,
  onClose,
}: PhotoViewerProps) {
  const reducedMotion = useReducedMotion();
  const [index, setIndex] = useState(() => {
    const found = photos.findIndex((p) => p.id === initialId);
    return found >= 0 ? found : 0;
  });
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!visible || !playing || photos.length <= 1 || reducedMotion) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % photos.length);
    }, 3500);
    return () => clearInterval(timer);
  }, [visible, playing, photos.length, reducedMotion]);

  const current = photos[index];
  if (!visible || !current?.photoUri) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.viewerBackdrop}>
        <View style={styles.viewerTop}>
          <Text style={styles.viewerCounter}>
            {index + 1} / {photos.length} • {current.date}
          </Text>
          <View style={styles.viewerControls}>
            {photos.length > 1 && !reducedMotion && (
              <Pressable
                onPress={() => setPlaying((p) => !p)}
                accessibilityLabel={playing ? 'Pause slideshow' : 'Play slideshow'}
                style={styles.viewerBtn}
              >
                <Ionicons name={playing ? 'pause' : 'play'} size={18} color="#FFFFFF" />
              </Pressable>
            )}
            <Pressable
              onPress={onClose}
              accessibilityLabel="Close photo viewer"
              style={styles.viewerBtn}
            >
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>

        <Image source={{ uri: current.photoUri }} style={styles.fullImg} resizeMode="contain" />

        {Boolean(current.text) && (
          <Text style={styles.viewerCaption} numberOfLines={3}>
            {current.text}
          </Text>
        )}

        {photos.length > 1 && (
          <View style={styles.viewerNavRow}>
            <Pressable
              onPress={() => setIndex((prev) => (prev - 1 + photos.length) % photos.length)}
              style={styles.navPill}
            >
              <Ionicons name="chevron-back" size={20} color="#FFFFFF" />
              <Text style={styles.navPillText}>Prev</Text>
            </Pressable>
            <Pressable
              onPress={() => setIndex((prev) => (prev + 1) % photos.length)}
              style={styles.navPill}
            >
              <Text style={styles.navPillText}>Next</Text>
              <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
            </Pressable>
          </View>
        )}
      </View>
    </Modal>
  );
}

interface RecapModalProps {
  visible: boolean;
  monthPrefix: string; // YYYY-MM
  memories: LifeLogMemory[];
  onClose: () => void;
  onSaveAsMemory: (summaryText: string) => Promise<void>;
}

export function LifeLogRecapModal(props: RecapModalProps) {
  if (!props.visible) return null;
  return <LifeLogRecapModalInner key={props.monthPrefix} {...props} />;
}

function LifeLogRecapModalInner({
  visible,
  monthPrefix,
  memories,
  onClose,
  onSaveAsMemory,
}: RecapModalProps) {
  const { theme } = useNinjaTheme();
  const monthMemories = memories.filter((m) => m.date.startsWith(monthPrefix));
  const uniqueDays = new Set(monthMemories.map((m) => m.date)).size;
  const photosCount = monthMemories.filter((m) => Boolean(m.photoUri)).length;
  const favCount = monthMemories.filter((m) => m.favorite).length;

  const moodCounts = LIFE_MOODS.map((m) => ({
    label: m.label,
    color: m.color,
    count: monthMemories.filter((x) => x.mood === m.id).length,
  })).filter((m) => m.count > 0);

  const [draftNote, setDraftNote] = useState(
    () =>
      `Monthly Recap (${monthPrefix}): ${monthMemories.length} memories across ${uniqueDays} days, ${photosCount} photos, and ${favCount} favorites.`
  );

  const handleShare = async () => {
    await Share.share({ message: draftNote });
  };

  const handleSaveMemory = async () => {
    if (!draftNote.trim()) return;
    await onSaveAsMemory(draftNote.trim());
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.recapBackdrop}>
        <View
          style={[
            styles.recapCard,
            { backgroundColor: theme.isDark ? theme.surfaceElevated : '#FFFDF7', borderColor: theme.cardBorder },
          ]}
        >
          <View style={styles.recapHeader}>
            <Text style={[styles.recapTitle, { color: theme.textPrimary }]}>
              Monthly Recap • {monthPrefix}
            </Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={22} color={theme.textSecondary} />
            </Pressable>
          </View>

          <View style={styles.statsGrid}>
            <View style={[styles.statBox, { backgroundColor: theme.card }]}>
              <Text style={[styles.statVal, { color: theme.primary }]}>{monthMemories.length}</Text>
              <Text style={[styles.statLbl, { color: theme.textMuted }]}>Memories</Text>
            </View>
            <View style={[styles.statBox, { backgroundColor: theme.card }]}>
              <Text style={[styles.statVal, { color: theme.primary }]}>{uniqueDays}</Text>
              <Text style={[styles.statLbl, { color: theme.textMuted }]}>Days</Text>
            </View>
            <View style={[styles.statBox, { backgroundColor: theme.card }]}>
              <Text style={[styles.statVal, { color: theme.primary }]}>{photosCount}</Text>
              <Text style={[styles.statLbl, { color: theme.textMuted }]}>Photos</Text>
            </View>
            <View style={[styles.statBox, { backgroundColor: theme.card }]}>
              <Text style={[styles.statVal, { color: '#EF4444' }]}>{favCount}</Text>
              <Text style={[styles.statLbl, { color: theme.textMuted }]}>Favorites</Text>
            </View>
          </View>

          {moodCounts.length > 0 && (
            <View style={styles.moodBreakdown}>
              {moodCounts.map((m) => (
                <View key={m.label} style={[styles.moodChip, { backgroundColor: `${m.color}20` }]}>
                  <Text style={[styles.moodChipText, { color: m.color }]}>
                    {m.label}: {m.count}
                  </Text>
                </View>
              ))}
            </View>
          )}

          <Text style={[styles.editLabel, { color: theme.textMuted }]}>
            Review or edit before saving or sharing
          </Text>
          <TextInput
            value={draftNote}
            onChangeText={setDraftNote}
            multiline
            style={[
              styles.recapInput,
              { backgroundColor: theme.card, color: theme.textPrimary, borderColor: theme.cardBorder },
            ]}
          />

          <View style={styles.recapFooter}>
            <Pressable
              onPress={handleShare}
              style={[styles.recapBtnOutline, { borderColor: theme.cardBorder }]}
            >
              <Ionicons name="share-outline" size={16} color={theme.textPrimary} />
              <Text style={[styles.recapBtnText, { color: theme.textPrimary }]}>Share</Text>
            </Pressable>
            <Pressable
              onPress={handleSaveMemory}
              style={[styles.recapBtnPrimary, { backgroundColor: theme.primary }]}
            >
              <Text style={[styles.recapBtnText, { color: theme.primaryText || '#FFFFFF' }]}>
                Pin to Log
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  viewerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 12, 18, 0.96)',
    justifyContent: 'space-between',
    paddingTop: 50,
    paddingBottom: 32,
    paddingHorizontal: 16,
  },
  viewerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  viewerCounter: { color: '#E2E8F0', fontSize: 13, fontWeight: '600' },
  viewerControls: { flexDirection: 'row', gap: 10 },
  viewerBtn: {
    padding: 8,
    borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  fullImg: { width: '100%', height: '65%' },
  viewerCaption: {
    color: '#F8FAFC',
    fontSize: 14,
    textAlign: 'center',
    paddingHorizontal: 12,
  },
  viewerNavRow: { flexDirection: 'row', justifyContent: 'space-between' },
  navPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  navPillText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  recapBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    padding: 18,
  },
  recapCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
  },
  recapHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  recapTitle: { fontSize: 18, fontWeight: '800' },
  statsGrid: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  statBox: { flex: 1, borderRadius: 12, padding: 10, alignItems: 'center' },
  statVal: { fontSize: 18, fontWeight: '800' },
  statLbl: { fontSize: 11, fontWeight: '600', marginTop: 2 },
  moodBreakdown: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  moodChip: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 99 },
  moodChipText: { fontSize: 11, fontWeight: '700' },
  editLabel: { fontSize: 12, fontWeight: '600', marginBottom: 6 },
  recapInput: {
    minHeight: 84,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  recapFooter: { flexDirection: 'row', gap: 10, marginTop: 14 },
  recapBtnOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
  recapBtnPrimary: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 12,
  },
  recapBtnText: { fontSize: 14, fontWeight: '700' },
});
