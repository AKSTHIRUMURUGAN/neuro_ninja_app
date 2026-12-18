import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { AndroidBlockableApp } from 'expo-app-blocker';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface Props {
  visible: boolean;
  installedApps: AndroidBlockableApp[];
  selectedPackages: string[];
  onChangePackages: (nextPackages: string[]) => void;
  onClose: () => void;
}

const PRESET_PATTERNS: Record<'socials' | 'video' | 'messaging', string[]> = {
  socials: ['instagram', 'facebook', 'katana', 'twitter', 'x.android', 'snapchat', 'threads', 'reddit', 'pinterest'],
  video: ['youtube', 'netflix', 'hotstar', 'avod', 'twitch', 'jiocinema', 'zee5', 'sonyliv'],
  messaging: ['whatsapp', 'telegram', 'discord', 'orca', 'viber', 'signal'],
};

export function AppBlockPickerModal({
  visible,
  installedApps,
  selectedPackages,
  onChangePackages,
  onClose,
}: Props) {
  const styles = useThemedStyles(createStyles);
  const [query, setQuery] = useState('');
  const [ytMode, setYtMode] = useState<'block' | 'allow' | 'study'>(
    selectedPackages.includes('com.google.android.youtube') ? 'block' : 'study'
  );
  const [browserMode, setBrowserMode] = useState<'block' | 'allow' | 'study'>(
    selectedPackages.includes('com.android.chrome') ? 'block' : 'allow'
  );

  const setSpecialAppMode = (pkg: string, mode: 'block' | 'allow' | 'study', kind: 'yt' | 'browser') => {
    void Haptics.selectionAsync();
    if (kind === 'yt') setYtMode(mode);
    else setBrowserMode(mode);
    if (mode === 'block') {
      if (!selectedPackages.includes(pkg)) onChangePackages([...selectedPackages, pkg]);
    } else {
      if (selectedPackages.includes(pkg)) onChangePackages(selectedPackages.filter((p) => p !== pkg));
    }
  };

  const sortedAndFiltered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? installedApps.filter(
          (app) =>
            (app.name || '').toLowerCase().includes(q) ||
            app.packageName.toLowerCase().includes(q)
        )
      : installedApps;

    return [...filtered].sort((a, b) => {
      const aSel = selectedPackages.includes(a.packageName) ? 0 : 1;
      const bSel = selectedPackages.includes(b.packageName) ? 0 : 1;
      if (aSel !== bSel) return aSel - bSel;
      return (a.name || a.packageName).localeCompare(b.name || b.packageName);
    });
  }, [installedApps, query, selectedPackages]);

  const togglePackage = (pkg: string) => {
    void Haptics.selectionAsync();
    if (selectedPackages.includes(pkg)) {
      onChangePackages(selectedPackages.filter((p) => p !== pkg));
    } else {
      onChangePackages([...selectedPackages, pkg]);
    }
  };

  const applyPreset = (key: 'socials' | 'video' | 'messaging') => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const patterns = PRESET_PATTERNS[key];
    const matched = installedApps
      .filter((app) => {
        const hay = `${app.packageName} ${app.name || ''}`.toLowerCase();
        return patterns.some((p) => hay.includes(p));
      })
      .map((a) => a.packageName);
    const merged = Array.from(new Set([...selectedPackages, ...matched]));
    onChangePackages(merged);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View>
              <Text style={styles.kicker}>REGAIN DISTRACTION SHIELD</Text>
              <Text style={styles.title}>Block Apps ({selectedPackages.length})</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color="#94A3B8" />
            </TouchableOpacity>
          </View>

          {/* Search */}
          <View style={styles.searchBox}>
            <Ionicons name="search" size={16} color="#64748B" />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder="Search all apps (WhatsApp, Instagram, YouTube...)"
              placeholderTextColor="#64748B"
              autoCorrect={false}
            />
            {query.length > 0 && (
              <TouchableOpacity onPress={() => setQuery('')}>
                <Ionicons name="close-circle" size={16} color="#64748B" />
              </TouchableOpacity>
            )}
          </View>

          {/* Quick Category Presets */}
          <View style={styles.presetRow}>
            <TouchableOpacity style={styles.presetChip} onPress={() => applyPreset('socials')}>
              <MaterialCommunityIcons name="account-group-outline" size={13} color="#EC4899" />
              <Text style={styles.presetText}>+ Socials</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.presetChip} onPress={() => applyPreset('video')}>
              <MaterialCommunityIcons name="play-circle-outline" size={13} color="#F59E0B" />
              <Text style={styles.presetText}>+ Video</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.presetChip} onPress={() => applyPreset('messaging')}>
              <Ionicons name="chatbubble-ellipses-outline" size={13} color="#38BDF8" />
              <Text style={styles.presetText}>+ Messaging</Text>
            </TouchableOpacity>
            {selectedPackages.length > 0 && (
              <TouchableOpacity
                style={[styles.presetChip, { borderColor: 'rgba(239,68,68,0.4)' }]}
                onPress={() => {
                  void Haptics.selectionAsync();
                  onChangePackages([]);
                }}
              >
                <Text style={[styles.presetText, { color: '#FCA5A5' }]}>Clear</Text>
              </TouchableOpacity>
            )}
          </View>

          <FlatList
            data={sortedAndFiltered}
            keyExtractor={(item) => item.packageName}
            initialNumToRender={24}
            maxToRenderPerBatch={24}
            windowSize={7}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.listContent}
            ListHeaderComponent={
              !query.trim() ? (
                <View style={styles.specialCard}>
                  <Text style={styles.specialHeader}>SPECIAL APPS</Text>
                  <View style={styles.specialRow}>
                    <Ionicons name="logo-youtube" size={18} color="#EF4444" />
                    <Text style={styles.specialLabel}>YouTube</Text>
                    <View style={styles.specialPills}>
                      {(['block', 'allow', 'study'] as const).map((m) => (
                        <TouchableOpacity
                          key={m}
                          style={[styles.specialPill, ytMode === m && styles.specialPillActive]}
                          onPress={() => setSpecialAppMode('com.google.android.youtube', m, 'yt')}
                        >
                          <Text style={[styles.specialPillText, ytMode === m && { color: '#070A11' }]}>
                            {m === 'block' ? 'Block' : m === 'allow' ? 'Allow' : 'Study Mode'}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                  <View style={styles.specialRow}>
                    <Ionicons name="globe-outline" size={18} color="#38BDF8" />
                    <Text style={styles.specialLabel}>Browser</Text>
                    <View style={styles.specialPills}>
                      {(['block', 'allow', 'study'] as const).map((m) => (
                        <TouchableOpacity
                          key={m}
                          style={[styles.specialPill, browserMode === m && styles.specialPillActive]}
                          onPress={() => setSpecialAppMode('com.android.chrome', m, 'browser')}
                        >
                          <Text style={[styles.specialPillText, browserMode === m && { color: '#070A11' }]}>
                            {m === 'block' ? 'Block' : m === 'allow' ? 'Allow' : 'Study Mode'}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                </View>
              ) : undefined
            }
            ListEmptyComponent={
              <Text style={styles.emptyText}>
                {installedApps.length === 0
                  ? 'Loading installed apps...'
                  : 'No matching apps found.'}
              </Text>
            }
            renderItem={({ item }) => {
              const active = selectedPackages.includes(item.packageName);
              return (
                <TouchableOpacity
                  style={[styles.appRow, active && styles.appRowActive]}
                  onPress={() => togglePackage(item.packageName)}
                  activeOpacity={0.75}
                >
                  <View style={styles.appIconBadge}>
                    <MaterialCommunityIcons
                      name={active ? 'shield-lock' : 'apps'}
                      size={18}
                      color={active ? '#00E699' : '#64748B'}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.appName} numberOfLines={1}>
                      {item.name || item.packageName}
                    </Text>
                    <Text style={styles.appPkg} numberOfLines={1}>
                      {item.packageName}
                    </Text>
                  </View>
                  <Ionicons
                    name={active ? 'checkbox' : 'square-outline'}
                    size={21}
                    color={active ? '#00E699' : '#475569'}
                  />
                </TouchableOpacity>
              );
            }}
          />

          <TouchableOpacity style={styles.doneBtn} onPress={onClose}>
            <Text style={styles.doneBtnText}>
              Save Block List ({selectedPackages.length} Apps)
            </Text>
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
    backgroundColor: theme.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    height: '86%',
    borderTopWidth: 1,
    borderColor: theme.cardBorder,
    gap: 10,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kicker: { fontSize: 10, fontWeight: '800', color: theme.primary, letterSpacing: 1.2 },
  title: { fontSize: 19, fontWeight: '900', color: theme.textPrimary, marginTop: 2 },
  closeBtn: { padding: 4 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.bg,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  searchInput: { flex: 1, color: theme.textPrimary, fontSize: 13.5 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  presetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: theme.surfaceElevated,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#26354F',
  },
  presetText: { fontSize: 11.5, fontWeight: '800', color: theme.textPrimary },
  listContent: { gap: 6, paddingBottom: 14 },
  appRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.bg,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  appRowActive: {
    borderColor: 'rgba(0, 230, 153, 0.45)',
    backgroundColor: theme.primarySoft,
  },
  appIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appName: { color: theme.textPrimary, fontSize: 13.5, fontWeight: '800' },
  appPkg: { color: theme.textMuted, fontSize: 10.5, marginTop: 1 },
  emptyText: { color: theme.textMuted, textAlign: 'center', marginTop: 32, fontSize: 13 },
  doneBtn: {
    backgroundColor: theme.primary,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  doneBtnText: { color: '#06120E', fontSize: 15, fontWeight: '900' },
  specialCard: {
    backgroundColor: theme.bg,
    borderRadius: 24,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    gap: 8,
    marginBottom: 4,
  },
  specialHeader: { fontSize: 10, fontWeight: '900', color: theme.primary, letterSpacing: 1 },
  specialRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  specialLabel: { color: theme.textPrimary, fontSize: 13, fontWeight: '800', width: 62 },
  specialPills: { flexDirection: 'row', gap: 5, flex: 1, justifyContent: 'flex-end' },
  specialPill: {
    backgroundColor: theme.surfaceElevated,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  specialPillActive: { backgroundColor: theme.primary },
  specialPillText: { color: theme.textSecondary, fontSize: 10.5, fontWeight: '800' },
});
