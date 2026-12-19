import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useNinjaBack } from '../../../hooks/use-ninja-back';
import { VitalsOverviewView } from '../../../components/vitals/VitalsOverviewView';
import { VitalsActivityView } from '../../../components/vitals/VitalsActivityView';
import { VitalsNutritionView } from '../../../components/vitals/VitalsNutritionView';
import { VitalsRecoveryView } from '../../../components/vitals/VitalsRecoveryView';
import { VitalsCareVaultView } from '../../../components/vitals/VitalsCareVaultView';
import { VitalsAiBuddyView } from '../../../components/vitals/VitalsAiBuddyView';
import { KageMicroCoachCard } from '../../../components/ai/KageMicroCoachCard';
import { TapToLogBottle } from '../../../components/cozy-widgets/TapToLogBottle';
import { StepsLighthousePath } from '../../../components/cozy-widgets/StepsLighthousePath';
import { neuroBodyEngine } from '../../../services/body/neurobody-engine';
import type { NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

type VitalsTab = 'overview' | 'activity' | 'nutrition' | 'recovery' | 'ai_buddy' | 'care';

const TABS: { id: VitalsTab; label: string; icon: string }[] = [
  { id: 'overview', label: 'Overview', icon: 'view-dashboard-outline' },
  { id: 'activity', label: 'Activity', icon: 'run' },
  { id: 'nutrition', label: 'Nutrition', icon: 'food-apple-outline' },
  { id: 'recovery', label: 'Recovery', icon: 'weather-night' },
  { id: 'ai_buddy', label: 'AI Buddy', icon: 'robot-happy-outline' },
  { id: 'care', label: 'Meds & Vault', icon: 'pill' },
];

export default function NeuroVitalsMasterScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { handleSmartBack } = useNinjaBack({ fallbackRoute: '/(tabs)/lifeos' });
  const [activeTab, setActiveTab] = useState<VitalsTab>('overview');
  const [waterMl, setWaterMl] = useState(0);

  React.useEffect(() => {
    const today = new Date().toISOString().split('T')[0];
    void neuroBodyEngine.getDaySummary(today).then((s) => {
      setWaterMl(Number((s as { waterTotalMl?: number } | null)?.waterTotalMl ?? 0));
    }).catch(() => {});
  }, []);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={handleSmartBack}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Neuro Health &amp; Vitals</Text>
          <Text style={styles.sub}>Unified Health OS • Pedometer, Body, Mind &amp; Meds</Text>
        </View>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.push('/lifeos/health' as any)}
        >
          <MaterialCommunityIcons name="brain" size={18} color="#818CF8" />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.push('/lifeos/body' as any)}
        >
          <MaterialCommunityIcons name="heart-pulse" size={18} color="#38BDF8" />
        </TouchableOpacity>
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 6 }}>
        <KageMicroCoachCard domain="water" />
        <TapToLogBottle
          currentMl={waterMl}
          onAddWater={(delta) => {
            setWaterMl((prev) => prev + delta);
            void neuroBodyEngine.addWater(delta, 'water');
          }}
        />
        <StepsLighthousePath steps={3400} goalSteps={8000} />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabBar}
        contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}
      >
        {TABS.map((t) => {
          const active = activeTab === t.id;
          return (
            <TouchableOpacity
              key={t.id}
              style={[styles.tabPill, active && styles.tabPillActive]}
              onPress={() => {
                void Haptics.selectionAsync();
                setActiveTab(t.id);
              }}
            >
              <MaterialCommunityIcons
                name={t.icon as any}
                size={15}
                color={active ? '#070A11' : '#94A3B8'}
              />
              <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View style={{ flex: 1 }}>
        {activeTab === 'overview' && <VitalsOverviewView onNavigateTab={setActiveTab} />}
        {activeTab === 'activity' && <VitalsActivityView />}
        {activeTab === 'nutrition' && <VitalsNutritionView />}
        {activeTab === 'recovery' && <VitalsRecoveryView onOpenCareVault={() => setActiveTab('care')} />}
        {activeTab === 'ai_buddy' && <VitalsAiBuddyView />}
        {activeTab === 'care' && <VitalsCareVaultView />}
      </View>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, gap: 12 },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: theme.textPrimary, fontSize: 17, fontWeight: '800' },
  sub: { color: theme.textMuted, fontSize: 11, fontWeight: '600', marginTop: 1 },
  tabBar: { maxHeight: 46, marginBottom: 4 },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  tabPillActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  tabText: { color: theme.textSecondary, fontSize: 12, fontWeight: '700' },
  tabTextActive: { color: theme.bg, fontWeight: '800' },
});
