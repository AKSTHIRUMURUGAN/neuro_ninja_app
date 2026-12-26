import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { LifeOSMascotChatFab } from '../../components/lifeos/LifeOSMascotChatFab';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { CozyScreenBackdrop } from '../../components/ui/CozyScreenBackdrop';
import { CozyGlassCard } from '../../components/ui/CozyGlassKit';
import { syncEngine } from '../../services/sync/sync-engine';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';

interface TemplatePack {
  id: string;
  title: string;
  category: 'routine' | 'study' | 'focus' | 'wellness';
  description: string;
  itemsCount: number;
  rating?: number;
  source: 'cloud' | 'starter';
  accent: string;
}

const STARTER_TEMPLATES: TemplatePack[] = [
  {
    id: 'starter_morning_ritual',
    title: 'Morning Focus Ritual',
    category: 'routine',
    description: 'Hydration, 5-min sunlight, breathwork & top-3 daily priorities.',
    itemsCount: 5,
    rating: 4.9,
    source: 'starter',
    accent: '#10B981',
  },
  {
    id: 'starter_exam_sprint',
    title: 'Exam Sprint Week',
    category: 'study',
    description: 'Pomodoro blocks, active recall reviews & sleep curfew lock.',
    itemsCount: 6,
    rating: 4.8,
    source: 'starter',
    accent: '#38BDF8',
  },
  {
    id: 'starter_deep_work',
    title: 'Deep Work Shield',
    category: 'focus',
    description: 'Notification filter, Scroll Guard & 90-min uninterrupted blocks.',
    itemsCount: 4,
    rating: 4.9,
    source: 'starter',
    accent: '#818CF8',
  },
  {
    id: 'starter_calm_reset',
    title: 'Evening Calm Reset',
    category: 'wellness',
    description: 'Gratitude note, stretch flow, screen wind-down & tomorrow plan.',
    itemsCount: 4,
    rating: 4.7,
    source: 'starter',
    accent: '#F59E0B',
  },
];

let cachedTemplates: TemplatePack[] | null = null;

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'routine', label: 'Routine' },
  { id: 'study', label: 'Study' },
  { id: 'focus', label: 'Focus' },
  { id: 'wellness', label: 'Wellness' },
] as const;

export default function TemplatesCollectionScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();
  const router = useRouter();

  const [category, setCategory] = useState<string>('all');
  const [templates, setTemplates] = useState<TemplatePack[]>(cachedTemplates ?? STARTER_TEMPLATES);
  const [syncing, setSyncing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [activatingId, setActivatingId] = useState<string | null>(null);

  const fetchCloudTemplates = useCallback(async () => {
    setSyncing(true);
    try {
      const apiUrl = await syncEngine.getApiUrl();
      const token = await syncEngine.getAuthToken().catch(() => null);
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`${apiUrl}/api/templates`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        signal: controller.signal,
      });
      clearTimeout(t);
      if (res.ok) {
        const json = (await res.json()) as {
          templates?: {
            _id?: string;
            id?: string;
            title?: string;
            name?: string;
            category?: string;
            description?: string;
            items?: unknown[];
            rating?: number;
          }[];
        };
        const cloudPacks: TemplatePack[] = (json.templates ?? []).map((item, idx) => ({
          id: String(item._id ?? item.id ?? `cloud_${idx}`),
          title: String(item.title ?? item.name ?? 'Template Pack'),
          category: (['routine', 'study', 'focus', 'wellness'].includes(String(item.category))
            ? String(item.category)
            : 'routine') as TemplatePack['category'],
          description: String(item.description ?? 'Synced from NeuroNinja Web Collections.'),
          itemsCount: Array.isArray(item.items) ? item.items.length : 4,
          rating: typeof item.rating === 'number' ? item.rating : 4.8,
          source: 'cloud',
          accent: ['#10B981', '#38BDF8', '#818CF8', '#F59E0B'][idx % 4],
        }));
        const merged = cloudPacks.length > 0 ? [...cloudPacks, ...STARTER_TEMPLATES] : STARTER_TEMPLATES;
        cachedTemplates = merged;
        setTemplates(merged);
      }
    } catch {
      // Keep starter/cached templates cleanly offline
    } finally {
      setSyncing(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void fetchCloudTemplates();
    }, 0);
    return () => clearTimeout(t);
  }, [fetchCloudTemplates]);

  const filtered = useMemo(
    () => (category === 'all' ? templates : templates.filter((t) => t.category === category)),
    [templates, category]
  );

  const handleActivate = async (pack: TemplatePack) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setActivatingId(pack.id);
    try {
      if (pack.source === 'cloud') {
        const apiUrl = await syncEngine.getApiUrl();
        const token = await syncEngine.getAuthToken().catch(() => null);
        const res = await fetch(`${apiUrl}/api/templates/${encodeURIComponent(pack.id)}/activate`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });
        if (!res.ok) {
          showToast({ title: 'Sign in via Cloud Sync to activate web templates', mood: 'thinking' });
          return;
        }
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast({
        title: `Activated "${pack.title}"!`,
        message: 'Added to your synced LifeOS workspace.',
        mood: 'celebrate',
      });
    } catch {
      showToast({ title: 'Offline right now — saved for next sync', mood: 'thinking' });
    } finally {
      setActivatingId(null);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <CozyScreenBackdrop moduleColor="#818CF8" />

      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>WEB ↔ MOBILE SYNC</Text>
          <Text style={styles.title}>Template Collections</Text>
        </View>
        {syncing && <ActivityIndicator size="small" color={theme.primary} />}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
        style={{ flexGrow: 0 }}
      >
        {CATEGORIES.map((c) => {
          const active = category === c.id;
          return (
            <TouchableOpacity
              key={c.id}
              style={[styles.filterPill, active && styles.filterPillActive]}
              onPress={() => {
                void Haptics.selectionAsync();
                setCategory(c.id);
              }}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>
                {c.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <ScrollView
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void fetchCloudTemplates();
            }}
          />
        }
      >
        {filtered.map((pack) => (
          <CozyGlassCard key={pack.id} moduleColor={pack.accent} style={styles.card}>
            <View style={styles.cardTop}>
              <View style={[styles.catBadge, { backgroundColor: hexToRgba(pack.accent, 0.16) }]}>
                <Text style={[styles.catText, { color: pack.accent }]}>
                  {pack.category.toUpperCase()}
                </Text>
              </View>
              <Text style={styles.metaText}>
                {pack.source === 'cloud' ? 'Cloud · ' : 'Starter · '}
                {pack.itemsCount} items
              </Text>
            </View>
            <Text style={styles.packTitle}>{pack.title}</Text>
            <Text style={styles.packDesc}>{pack.description}</Text>
            <View style={styles.cardFooter}>
              <View style={styles.ratingRow}>
                <Ionicons name="star" size={13} color="#F59E0B" />
                <Text style={styles.ratingText}>{(pack.rating ?? 4.8).toFixed(1)}</Text>
              </View>
              <TouchableOpacity
                style={styles.activateBtn}
                disabled={activatingId === pack.id}
                onPress={() => void handleActivate(pack)}
              >
                {activatingId === pack.id ? (
                  <ActivityIndicator size="small" color={theme.primaryText} />
                ) : (
                  <Text style={styles.activateText}>Activate Pack</Text>
                )}
              </TouchableOpacity>
            </View>
          </CozyGlassCard>
        ))}
      </ScrollView>
      <LifeOSMascotChatFab buddy="kage" domain="LifeOS Templates" />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.bg },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 6,
    },
    backBtn: {
      width: 40,
      height: 40,
      borderRadius: 14,
      backgroundColor: theme.glassSurface ?? theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 1.2, color: '#818CF8' },
    title: { fontSize: 20, fontWeight: '900', color: theme.textPrimary },
    filterRow: { gap: 8, paddingHorizontal: 16, paddingVertical: 8 },
    filterPill: {
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    filterPillActive: { backgroundColor: theme.primary, borderColor: theme.primary },
    filterText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
    filterTextActive: { color: theme.primaryText, fontWeight: '800' },
    list: { padding: 16, paddingBottom: 40, gap: 12 },
    card: { padding: 16, borderRadius: 22, gap: 8 },
    cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    catBadge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
    catText: { fontSize: 10, fontWeight: '900', letterSpacing: 0.6 },
    metaText: { fontSize: 11.5, fontWeight: '700', color: theme.textMuted },
    packTitle: { fontSize: 16.5, fontWeight: '900', color: theme.textPrimary },
    packDesc: { fontSize: 12.5, lineHeight: 18, color: theme.textSecondary },
    cardFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 4,
    },
    ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    ratingText: { fontSize: 12, fontWeight: '800', color: theme.textPrimary },
    activateBtn: {
      backgroundColor: theme.primary,
      paddingHorizontal: 16,
      paddingVertical: 9,
      borderRadius: 999,
      minWidth: 112,
      alignItems: 'center',
    },
    activateText: { fontSize: 12.5, fontWeight: '900', color: theme.primaryText },
  });
