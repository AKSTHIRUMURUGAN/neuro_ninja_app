import React, { useMemo, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  ALL_NINJA_MODULES,
  DOJO_PRESETS,
  MODULE_CATEGORY_LABELS,
  type ModuleCategory,
} from '../../services/lifeos/module-registry';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';
import { CozyIcon } from '../ui/CozyIcon';

interface CustomizeDojoModalProps {
  visible: boolean;
  favoriteIds: string[];
  onChangeFavorites: (nextIds: string[]) => void;
  onClose: () => void;
}

export function CustomizeDojoModal({
  visible,
  favoriteIds,
  onChangeFavorites,
  onClose,
}: CustomizeDojoModalProps) {
  const styles = useThemedStyles(createStyles);
  const [search, setSearch] = useState('');

  const favModules = useMemo(
    () =>
      favoriteIds
        .map((id) => ALL_NINJA_MODULES.find((m) => m.id === id))
        .filter((m): m is NonNullable<typeof m> => Boolean(m)),
    [favoriteIds]
  );

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return ALL_NINJA_MODULES;
    return ALL_NINJA_MODULES.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.subtitle.toLowerCase().includes(q) ||
        MODULE_CATEGORY_LABELS[m.category].toLowerCase().includes(q)
    );
  }, [search]);

  const toggleId = (id: string) => {
    void Haptics.selectionAsync();
    if (favoriteIds.includes(id)) {
      onChangeFavorites(favoriteIds.filter((x) => x !== id));
    } else {
      onChangeFavorites([...favoriteIds, id]);
    }
  };

  const moveId = (id: string, delta: -1 | 1) => {
    const idx = favoriteIds.indexOf(id);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= favoriteIds.length) return;
    void Haptics.selectionAsync();
    const copy = [...favoriteIds];
    const [removed] = copy.splice(idx, 1);
    copy.splice(target, 0, removed);
    onChangeFavorites(copy);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View>
              <Text style={styles.kicker}>PERSONALIZE DOJO HOME</Text>
              <Text style={styles.title}>Dojo Favorites ({favoriteIds.length})</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#94A3B8" />
            </TouchableOpacity>
          </View>

          {/* Presets */}
          <View style={styles.presetWrap}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.presetScroll}
              contentContainerStyle={styles.presetRow}
            >
              {DOJO_PRESETS.map((p) => (
                <TouchableOpacity
                  key={p.id}
                  style={styles.presetChip}
                  onPress={() => {
                    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    onChangeFavorites(p.ids);
                  }}
                >
                  <Ionicons name="sparkles-outline" size={14} color="#10B981" />
                  <Text style={styles.presetText}>{p.label}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          {/* Search Catalog */}
          <View style={styles.searchBox}>
            <Ionicons name="search" size={16} color="#64748B" />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Search all LifeOS modules..."
              placeholderTextColor="#64748B"
            />
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.listBody}>
            {!search.trim() && favModules.length > 0 && (
              <View style={{ gap: 6, marginBottom: 10 }}>
                <Text style={styles.sectionLabel}>PINNED ON DOJO (TAP ARROWS TO REORDER)</Text>
                {favModules.map((m, idx) => (
                  <View key={m.id} style={styles.rowCard}>
                    <CozyIcon name={m.clayIcon} size={28} bare />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{m.title}</Text>
                      <Text style={styles.rowSub}>{m.subtitle}</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.orderBtn}
                      disabled={idx === 0}
                      onPress={() => moveId(m.id, -1)}
                    >
                      <Ionicons name="chevron-up" size={15} color={idx === 0 ? '#334155' : '#CBD5E1'} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.orderBtn}
                      disabled={idx === favModules.length - 1}
                      onPress={() => moveId(m.id, 1)}
                    >
                      <Ionicons
                        name="chevron-down"
                        size={15}
                        color={idx === favModules.length - 1 ? '#334155' : '#CBD5E1'}
                      />
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.pinBtnActive} onPress={() => toggleId(m.id)}>
                      <Ionicons name="star" size={14} color="#070A11" />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}

            {(['focus', 'productivity', 'health', 'finance', 'shinobi'] as ModuleCategory[]).map(
              (cat) => {
                const items = filteredCatalog.filter((m) => m.category === cat);
                if (items.length === 0) return null;
                return (
                  <View key={cat} style={{ gap: 6, marginBottom: 8 }}>
                    <Text style={styles.sectionLabel}>{MODULE_CATEGORY_LABELS[cat]}</Text>
                    {items.map((m) => {
                      const pinned = favoriteIds.includes(m.id);
                      return (
                        <TouchableOpacity
                          key={m.id}
                          style={styles.rowCard}
                          onPress={() => toggleId(m.id)}
                          activeOpacity={0.75}
                        >
                          <CozyIcon name={m.clayIcon} size={28} bare />
                          <View style={{ flex: 1 }}>
                            <Text style={styles.rowTitle}>{m.title}</Text>
                            <Text style={styles.rowSub}>{m.subtitle}</Text>
                          </View>
                          <View style={pinned ? styles.pinBtnActive : styles.pinBtn}>
                            <Ionicons
                              name={pinned ? 'star' : 'star-outline'}
                              size={14}
                              color={pinned ? '#070A11' : '#94A3B8'}
                            />
                            <Text style={pinned ? styles.pinTextActive : styles.pinText}>
                              {pinned ? 'Pinned' : 'Pin'}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                );
              }
            )}
          </ScrollView>

          <TouchableOpacity style={styles.doneBtn} onPress={onClose}>
            <Text style={styles.doneBtnText}>Done</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.85)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: theme.glassSheetSurface ?? theme.surface,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    padding: 18,
    maxHeight: '88%',
    borderTopWidth: 1,
    borderColor: theme.cardBorder,
    gap: 10,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kicker: { fontSize: 10, fontWeight: '800', color: theme.primary, letterSpacing: 1.2 },
  title: { fontSize: 19, fontWeight: '900', color: theme.textPrimary },
  closeBtn: { padding: 4 },
  presetWrap: { flexShrink: 0, flexGrow: 0 },
  presetScroll: { flexGrow: 0, flexShrink: 0 },
  presetRow: { gap: 8, paddingVertical: 4, alignItems: 'center' },
  presetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    backgroundColor: theme.cardBorder,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  presetText: { fontSize: 11.5, fontWeight: '800', color: theme.textPrimary },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.tabBarBg,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  searchInput: { flex: 1, color: theme.textPrimary, fontSize: 13 },
  listBody: { paddingBottom: 14 },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.textMuted,
    letterSpacing: 1,
    marginTop: 4,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.tabBarBg,
    borderRadius: 20,
    padding: 10,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
  },
  rowTitle: { fontSize: 13.5, fontWeight: '800', color: theme.textPrimary },
  rowSub: { fontSize: 11, color: theme.textMuted },
  orderBtn: { padding: 4 },
  pinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.cardBorder,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  pinBtnActive: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.primary,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  pinText: { fontSize: 11, fontWeight: '700', color: theme.textSecondary },
  pinTextActive: { fontSize: 11, fontWeight: '900', color: theme.bg },
  doneBtn: {
    backgroundColor: theme.primary,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  doneBtnText: { fontSize: 15, fontWeight: '900', color: theme.bg },
});
