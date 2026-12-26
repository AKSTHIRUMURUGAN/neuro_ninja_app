import React, { useCallback, useMemo, useState } from 'react';
import { LifeOSMascotChatFab } from '../../../components/lifeos/LifeOSMascotChatFab';
import {
  Modal,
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
  BUCKET_CATEGORIES,
  BUCKET_CATEGORY_META,
  bucketListService,
  type BucketCategory,
  type BucketListItem,
  type BucketStatus,
  type CreateBucketItemInput,
} from '../../../services/bucket-list/bucket-list-service';
import { BucketItemCard } from '../../../components/bucket-list/BucketItemCard';
import { BucketEditorModal } from '../../../components/bucket-list/BucketEditorModal';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { useNinjaAlert } from '../../../context/ninja-alert-context';
import { resolveMascotSource } from '../../../constants/mascots';
import { hexToRgba, type NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

type StatusTab = 'all' | BucketStatus;

export default function BucketListScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();
  const router = useRouter();

  const [items, setItems] = useState<BucketListItem[]>([]);
  const [statusTab, setStatusTab] = useState<StatusTab>('all');
  const [category, setCategory] = useState<BucketCategory | 'all'>('all');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<BucketListItem | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);

  const refresh = useCallback(() => {
    void bucketListService.getAll().then(setItems);
  }, []);

  useFocusEffect(refresh);

  const counts = useMemo(() => {
    const achieved = items.filter((i) => i.status === 'achieved').length;
    const active = items.filter((i) => i.status === 'in-progress').length;
    const dreams = items.filter((i) => i.status === 'dream').length;
    return { achieved, active, dreams };
  }, [items]);

  const visibleItems = useMemo(() => {
    return items.filter((i) => {
      if (statusTab !== 'all' && i.status !== statusTab) return false;
      if (category !== 'all' && i.category !== category) return false;
      return true;
    });
  }, [items, statusTab, category]);

  const detailItem = useMemo(
    () => (detailId ? items.find((i) => i.id === detailId) ?? null : null),
    [items, detailId]
  );

  const handleSave = async (input: CreateBucketItemInput, editId?: string) => {
    if (editId) {
      await bucketListService.update(editId, input);
      showToast({ title: 'Dream updated!', message: input.title, mood: 'happy' });
    } else {
      await bucketListService.create(input);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast({ title: 'Added to Bucket List!', message: input.title, mood: 'celebrate' });
    }
    setEditingItem(null);
    refresh();
  };

  const handleAchieve = (id: string) => {
    void bucketListService.markAchieved(id).then(() => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast({
        title: 'Bucket list memory unlocked!',
        message: 'You lived this dream.',
        mood: 'celebrate',
      });
      refresh();
    });
  };

  const handleToggleMs = (itemId: string, msId: string) => {
    void Haptics.selectionAsync();
    void bucketListService.toggleMilestone(itemId, msId).then(refresh);
  };

  const handleDelete = (id: string) => {
    void bucketListService.remove(id).then(() => {
      setDetailId(null);
      showToast({ title: 'Removed from list', mood: 'angry' });
      refresh();
    });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <CozyScreenBackdrop moduleColor="#F97316" />

      <View style={styles.header}>
        <TouchableOpacity style={styles.iconPill} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>ADVENTURE JOURNAL</Text>
          <Text style={styles.headerTitle}>Bucket List</Text>
        </View>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => {
            setEditingItem(null);
            setEditorOpen(true);
          }}
        >
          <Ionicons name="add" size={20} color={theme.primaryText} />
          <Text style={styles.addBtnText}>Add</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.summaryRow}>
        <View style={styles.summaryChip}>
          <Ionicons name="sparkles-outline" size={13} color="#F59E0B" />
          <Text style={styles.summaryText}>{counts.dreams} dreams</Text>
        </View>
        <View style={styles.summaryChip}>
          <Ionicons name="compass-outline" size={13} color="#0EA5E9" />
          <Text style={styles.summaryText}>{counts.active} active</Text>
        </View>
        <View style={styles.summaryChip}>
          <Ionicons name="trophy-outline" size={13} color="#10B981" />
          <Text style={styles.summaryText}>{counts.achieved} lived</Text>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipStrip}
        contentContainerStyle={styles.chipContent}
      >
        {(
          [
            { id: 'all', label: 'All' },
            { id: 'dream', label: 'Dream' },
            { id: 'planned', label: 'Planned' },
            { id: 'in-progress', label: 'Active' },
            { id: 'achieved', label: 'Achieved' },
          ] as { id: StatusTab; label: string }[]
        ).map((tab) => {
          const active = statusTab === tab.id;
          return (
            <TouchableOpacity
              key={tab.id}
              style={[styles.statusChip, active && styles.statusChipActive]}
              onPress={() => setStatusTab(tab.id)}
            >
              <Text style={[styles.statusText, active && styles.statusTextActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipStrip}
        contentContainerStyle={styles.chipContent}
      >
        <TouchableOpacity
          style={[styles.catChip, category === 'all' && styles.catChipActive]}
          onPress={() => setCategory('all')}
        >
          <Text style={[styles.catText, category === 'all' && styles.catTextActive]}>
            All Areas
          </Text>
        </TouchableOpacity>
        {BUCKET_CATEGORIES.map((c) => {
          const active = category === c.id;
          return (
            <TouchableOpacity
              key={c.id}
              style={[styles.catChip, active && styles.catChipActive]}
              onPress={() => setCategory(c.id)}
            >
              <Text style={[styles.catText, active && styles.catTextActive]}>
                {c.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scroll}>
        {visibleItems.length === 0 ? (
          <View style={styles.emptyBox}>
            <Image
              source={resolveMascotSource('waving', 100)}
              style={{ width: 92, height: 92 }}
              contentFit="contain"
            />
            <Text style={styles.emptyTitle}>No dreams in this view yet</Text>
            <Text style={styles.emptySub}>
              Write down a place, skill, or memory you want to live.
            </Text>
            <TouchableOpacity
              style={styles.emptyBtn}
              onPress={() => {
                setEditingItem(null);
                setEditorOpen(true);
              }}
            >
              <Text style={styles.emptyBtnText}>+ Add First Dream</Text>
            </TouchableOpacity>
          </View>
        ) : (
          visibleItems.map((item) => (
            <BucketItemCard
              key={item.id}
              item={item}
              onPress={() => setDetailId(item.id)}
              onQuickAchieve={() => handleAchieve(item.id)}
            />
          ))
        )}
      </ScrollView>

      <BucketEditorModal
        visible={editorOpen}
        editingItem={editingItem}
        onClose={() => {
          setEditorOpen(false);
          setEditingItem(null);
        }}
        onSave={handleSave}
      />

      {/* Cozy Detail Sheet */}
      {detailItem && (
        <Modal visible transparent animationType="slide" onRequestClose={() => setDetailId(null)}>
          <View style={styles.overlay}>
            <TouchableOpacity
              style={styles.backdrop}
              activeOpacity={1}
              onPress={() => setDetailId(null)}
            />
            <View style={styles.sheet}>
              <View style={styles.handle} />
              <View style={styles.sheetHead}>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.kicker,
                      { color: BUCKET_CATEGORY_META[detailItem.category].color },
                    ]}
                  >
                    {detailItem.category.toUpperCase()} · {detailItem.status.toUpperCase()}
                  </Text>
                  <Text style={styles.sheetTitle}>{detailItem.title}</Text>
                </View>
                <TouchableOpacity
                  style={styles.smallCircle}
                  onPress={() => {
                    const target = detailItem;
                    setDetailId(null);
                    setEditingItem(target);
                    setEditorOpen(true);
                  }}
                >
                  <Ionicons name="pencil-outline" size={17} color={theme.primary} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.smallCircle}
                  onPress={() => setDetailId(null)}
                >
                  <Ionicons name="close" size={19} color={theme.textSecondary} />
                </TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.sheetBody}>
                {detailItem.description ? (
                  <Text style={styles.sheetDesc}>{detailItem.description}</Text>
                ) : null}

                {detailItem.notes ? (
                  <View style={styles.notesCard}>
                    <Text style={styles.notesLbl}>NOTES</Text>
                    <Text style={styles.notesText}>{detailItem.notes}</Text>
                  </View>
                ) : null}

                {detailItem.milestones.length > 0 && (
                  <View style={{ gap: 7 }}>
                    <Text style={styles.notesLbl}>
                      STEPPING STONES ({detailItem.milestones.filter((m) => m.done).length}/
                      {detailItem.milestones.length})
                    </Text>
                    {detailItem.milestones.map((m) => (
                      <TouchableOpacity
                        key={m.id}
                        style={styles.msRow}
                        onPress={() => handleToggleMs(detailItem.id, m.id)}
                      >
                        <Ionicons
                          name={m.done ? 'checkmark-circle' : 'ellipse-outline'}
                          size={20}
                          color={m.done ? '#10B981' : theme.textMuted}
                        />
                        <Text
                          style={[
                            styles.msText,
                            m.done && { textDecorationLine: 'line-through', opacity: 0.6 },
                          ]}
                        >
                          {m.title}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                <View style={styles.sheetActions}>
                  {detailItem.status !== 'achieved' && (
                    <TouchableOpacity
                      style={styles.achieveBtn}
                      onPress={() => {
                        handleAchieve(detailItem.id);
                        setDetailId(null);
                      }}
                    >
                      <Ionicons name="trophy-outline" size={17} color={theme.primaryText} />
                      <Text style={styles.achieveText}>Mark Achieved</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={styles.delBtn}
                    onPress={() => handleDelete(detailItem.id)}
                  >
                    <Ionicons name="trash-outline" size={18} color="#E15B64" />
                  </TouchableOpacity>
                </View>
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}
      <LifeOSMascotChatFab buddy="kage" domain="Bucket List" />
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
    kicker: { fontSize: 9.5, fontWeight: '800', color: '#F97316', letterSpacing: 1.2 },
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
    summaryRow: { flexDirection: 'row', paddingHorizontal: 16, gap: 8, marginBottom: 8 },
    summaryChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    summaryText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary },
    chipStrip: { flexGrow: 0, flexShrink: 0, maxHeight: 38, marginBottom: 6 },
    chipContent: { paddingHorizontal: 16, gap: 7, alignItems: 'center' },
    statusChip: {
      paddingHorizontal: 13,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    statusChipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
    statusText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary },
    statusTextActive: { color: theme.primaryText, fontWeight: '800' },
    catChip: {
      paddingHorizontal: 11,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    catChipActive: { backgroundColor: theme.primarySoft, borderColor: theme.primary },
    catText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary },
    catTextActive: { color: theme.primary, fontWeight: '800' },
    scroll: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 36, gap: 10 },
    emptyBox: { alignItems: 'center', paddingVertical: 42, gap: 8 },
    emptyTitle: { fontSize: 18, fontWeight: '800', color: theme.textPrimary },
    emptySub: { fontSize: 13, color: theme.textMuted, textAlign: 'center', marginBottom: 6 },
    emptyBtn: {
      paddingHorizontal: 20,
      paddingVertical: 11,
      borderRadius: 999,
      backgroundColor: theme.primary,
    },
    emptyBtnText: { fontSize: 13.5, fontWeight: '800', color: theme.primaryText },
    overlay: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.36)' },
    sheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 28,
      maxHeight: '85%',
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.cardBorder,
      marginBottom: 10,
    },
    sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
    sheetTitle: { fontSize: 19, fontWeight: '900', color: theme.textPrimary },
    smallCircle: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sheetBody: { gap: 12, paddingBottom: 12 },
    sheetDesc: { fontSize: 14, color: theme.textSecondary, lineHeight: 20 },
    notesCard: {
      backgroundColor: theme.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 12,
      gap: 4,
    },
    notesLbl: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: theme.textMuted },
    notesText: { fontSize: 13, color: theme.textPrimary, lineHeight: 19 },
    msRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: theme.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    msText: { flex: 1, fontSize: 13.5, fontWeight: '600', color: theme.textPrimary },
    sheetActions: { flexDirection: 'row', gap: 8, marginTop: 6 },
    achieveBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: theme.primary,
      borderRadius: 999,
      paddingVertical: 13,
    },
    achieveText: { fontSize: 14, fontWeight: '900', color: theme.primaryText },
    delBtn: {
      width: 46,
      height: 46,
      borderRadius: 23,
      backgroundColor: hexToRgba('#EF4444', theme.isDark ? 0.16 : 0.08),
      borderWidth: 1,
      borderColor: hexToRgba('#EF4444', 0.25),
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
