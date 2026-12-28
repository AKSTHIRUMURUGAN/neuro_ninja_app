import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { CozyHomeCareHouse } from '../../../components/home/CozyHomeCareHouse';
import {
  HOME_ROOMS,
  isChoreDoneForPeriod,
  loadHomeChores,
  saveHomeChores,
  todayIsoDate,
  type ChoreFrequency,
  type HomeChore,
  type RoomId,
} from '../../../services/home/home-care-service';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';
import type { NinjaThemeTokens } from '../../../constants/theme';

export default function HomeCareScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();

  const [chores, setChores] = useState<HomeChore[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<RoomId | 'all'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftRoom, setDraftRoom] = useState<RoomId>('kitchen');
  const [draftFreq, setDraftFreq] = useState<ChoreFrequency>('daily');

  useEffect(() => {
    void loadHomeChores().then(setChores);
  }, []);

  const persist = (next: HomeChore[]) => {
    setChores(next);
    void saveHomeChores(next);
  };

  const toggleChore = (id: string) => {
    const today = todayIsoDate();
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    persist(
      chores.map((c) => {
        if (c.id !== id) return c;
        const alreadyDone = isChoreDoneForPeriod(c, today);
        return {
          ...c,
          lastDoneDate: alreadyDone ? null : today,
          streak: alreadyDone ? Math.max(0, c.streak - 1) : c.streak + 1,
        };
      })
    );
  };

  const addChore = () => {
    if (!draftTitle.trim()) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    persist([
      {
        id: `hc-${Date.now()}`,
        roomId: draftRoom,
        title: draftTitle.trim(),
        frequency: draftFreq,
        lastDoneDate: null,
        streak: 0,
      },
      ...chores,
    ]);
    setDraftTitle('');
    setModalOpen(false);
  };

  const visibleChores = useMemo(
    () => (selectedRoom === 'all' ? chores : chores.filter((c) => c.roomId === selectedRoom)),
    [chores, selectedRoom]
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <CozyScreenBackdrop />
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>Home Care</Text>
        <TouchableOpacity onPress={() => setModalOpen(true)} style={styles.addBtn}>
          <Ionicons name="add" size={20} color={theme.primaryText} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <CozyHomeCareHouse
          chores={chores}
          selectedRoom={selectedRoom}
          onSelectRoom={setSelectedRoom}
        />

        <View style={styles.filterRow}>
          <TouchableOpacity
            onPress={() => setSelectedRoom('all')}
            style={[styles.filterPill, selectedRoom === 'all' && styles.filterPillActive]}
          >
            <Text style={[styles.filterText, selectedRoom === 'all' && { color: theme.primary }]}>
              All Rooms ({chores.length})
            </Text>
          </TouchableOpacity>
          {HOME_ROOMS.map((r) => (
            <TouchableOpacity
              key={r.id}
              onPress={() => setSelectedRoom(r.id)}
              style={[styles.filterPill, selectedRoom === r.id && styles.filterPillActive]}
            >
              <Text style={[styles.filterText, selectedRoom === r.id && { color: theme.primary }]}>
                {r.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.list}>
          {visibleChores.map((c) => {
            const done = isChoreDoneForPeriod(c);
            const roomLabel = HOME_ROOMS.find((r) => r.id === c.roomId)?.label ?? c.roomId;
            return (
              <View key={c.id} style={styles.choreCard}>
                <TouchableOpacity onPress={() => toggleChore(c.id)} style={styles.choreMain}>
                  <Ionicons
                    name={done ? 'checkbox' : 'square-outline'}
                    size={22}
                    color={done ? theme.primary : theme.textMuted}
                  />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.choreTitle,
                        done && { textDecorationLine: 'line-through', color: theme.textMuted },
                      ]}
                    >
                      {c.title}
                    </Text>
                    <Text style={styles.choreMeta}>
                      {roomLabel} · {c.frequency === 'daily' ? 'Daily' : 'Weekly'} · {c.streak} streak
                    </Text>
                  </View>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => persist(chores.filter((x) => x.id !== c.id))}
                  hitSlop={8}
                >
                  <Ionicons name="trash-outline" size={16} color={theme.textMuted} />
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      </ScrollView>

      <Modal visible={modalOpen} transparent animationType="fade" onRequestClose={() => setModalOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setModalOpen(false)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Add Home Chore</Text>
            <TextInput
              style={styles.input}
              value={draftTitle}
              onChangeText={setDraftTitle}
              placeholder="e.g., Water balcony plants"
              placeholderTextColor={theme.textMuted}
            />
            <View style={styles.chipWrap}>
              {HOME_ROOMS.map((r) => (
                <TouchableOpacity
                  key={r.id}
                  onPress={() => setDraftRoom(r.id)}
                  style={[styles.chip, draftRoom === r.id && styles.chipActive]}
                >
                  <Text style={[styles.chipText, draftRoom === r.id && { color: theme.primary }]}>
                    {r.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.chipWrap}>
              {(['daily', 'weekly'] as const).map((f) => (
                <TouchableOpacity
                  key={f}
                  onPress={() => setDraftFreq(f)}
                  style={[styles.chip, draftFreq === f && styles.chipActive]}
                >
                  <Text style={[styles.chipText, draftFreq === f && { color: theme.primary }]}>
                    {f === 'daily' ? 'Daily' : 'Weekly'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.modalFooter}>
              <TouchableOpacity onPress={() => setModalOpen(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={addChore} style={styles.saveBtn}>
                <Text style={styles.saveText}>Add Chore</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.bg },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    iconBtn: {
      width: 36,
      height: 36,
      borderRadius: 12,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addBtn: {
      width: 36,
      height: 36,
      borderRadius: 12,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: { fontSize: 19, fontWeight: '900', color: theme.textPrimary },
    scroll: { padding: 16, paddingBottom: 40 },
    filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
    filterPill: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    filterPillActive: {
      borderColor: theme.primary,
      backgroundColor: `${theme.primary}18`,
    },
    filterText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary },
    list: { gap: 8 },
    choreCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      padding: 13,
      borderRadius: 14,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    choreMain: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
    choreTitle: { fontSize: 14, fontWeight: '700', color: theme.textPrimary },
    choreMeta: { fontSize: 11, color: theme.textSecondary, marginTop: 2 },
    modalBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(15, 20, 30, 0.55)',
      justifyContent: 'center',
      padding: 20,
    },
    modalCard: {
      borderRadius: 20,
      backgroundColor: theme.surface,
      padding: 18,
      gap: 12,
    },
    modalTitle: { fontSize: 17, fontWeight: '900', color: theme.textPrimary },
    input: {
      height: 42,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      backgroundColor: theme.bg,
      paddingHorizontal: 12,
      fontSize: 14,
      color: theme.textPrimary,
    },
    chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    chip: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.bg,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    chipActive: { borderColor: theme.primary, backgroundColor: `${theme.primary}18` },
    chipText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary },
    modalFooter: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 14 },
    cancelText: { fontSize: 13, fontWeight: '700', color: theme.textSecondary },
    saveBtn: {
      paddingHorizontal: 16,
      paddingVertical: 9,
      borderRadius: 12,
      backgroundColor: theme.primary,
    },
    saveText: { fontSize: 13, fontWeight: '800', color: theme.primaryText },
  });
