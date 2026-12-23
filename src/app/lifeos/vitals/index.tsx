import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useNinjaBack } from '../../../hooks/use-ninja-back';
import { useNinjaAlert } from '../../../context/ninja-alert-context';
import { VitalsOverviewView } from '../../../components/vitals/VitalsOverviewView';
import { VitalsActivityView } from '../../../components/vitals/VitalsActivityView';
import { VitalsNutritionView } from '../../../components/vitals/VitalsNutritionView';
import { VitalsRecoveryView } from '../../../components/vitals/VitalsRecoveryView';
import { VitalsCareVaultView } from '../../../components/vitals/VitalsCareVaultView';
import { VitalsAiBuddyView } from '../../../components/vitals/VitalsAiBuddyView';
import { ReadinessScoreCard } from '../../../components/vitals/ReadinessScoreCard';
import { ConnectedDevicesSheet } from '../../../components/vitals/ConnectedDevicesSheet';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { KageMicroCoachCard } from '../../../components/ai/KageMicroCoachCard';
import { TapToLogBottle } from '../../../components/cozy-widgets/TapToLogBottle';
import { StepsLighthousePath } from '../../../components/cozy-widgets/StepsLighthousePath';
import { neuroBodyEngine } from '../../../services/body/neurobody-engine';
import {
  getHealthSyncMeta,
  runUnifiedHealthSync,
  type HealthSyncMeta,
} from '../../../services/health/health-sync-orchestrator';
import { healthConnectService } from '../../../services/health/health-connect-service';
import { addTrackedSteps, startLiveStepTracker } from '../../../services/health/step-tracker-service';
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

const SOURCE_LABELS: Record<HealthSyncMeta['primarySource'], string> = {
  health_connect: 'Health Connect',
  ble_watch: 'BLE Watch',
  pedometer: 'Phone',
  accelerometer: 'Motion',
  manual: 'Manual',
};

const EMPTY_SYNC: HealthSyncMeta = {
  lastSyncedAt: null,
  primarySource: 'pedometer',
  healthConnectAvailable: false,
  healthConnectNativeReady: false,
  bleNativeReady: false,
  steps: 0,
  goalSteps: 8000,
};

export default function NeuroVitalsMasterScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { handleSmartBack } = useNinjaBack({ fallbackRoute: '/(tabs)/lifeos' });
  const { showToast } = useNinjaAlert();
  const [activeTab, setActiveTab] = useState<VitalsTab>('overview');
  const [waterMl, setWaterMl] = useState(0);
  const [syncMeta, setSyncMeta] = useState<HealthSyncMeta>(EMPTY_SYNC);
  const [devicesOpen, setDevicesOpen] = useState(false);

  const refreshVitals = useCallback(async () => {
    const today = new Date().toISOString().split('T')[0];
    const [summary, meta] = await Promise.all([
      neuroBodyEngine.getDaySummary(today).catch(() => null),
      getHealthSyncMeta().catch(() => EMPTY_SYNC),
    ]);
    setWaterMl(Number((summary as { waterTotalMl?: number } | null)?.waterTotalMl ?? 0));
    setSyncMeta(meta);
    void runUnifiedHealthSync(false).then(setSyncMeta).catch(() => {});
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refreshVitals();
      let active = true;
      let stopFn: (() => void) | null = null;
      void startLiveStepTracker((delta, source) => {
        if (!active) return;
        setSyncMeta((prev) => {
          const nextSteps = prev.steps + delta;
          void addTrackedSteps(delta, prev.goalSteps, source);
          return {
            ...prev,
            steps: nextSteps,
            primarySource: source,
          };
        });
      }).then((res) => {
        if (active) stopFn = res.stop;
        else res.stop();
      });
      return () => {
        active = false;
        stopFn?.();
      };
    }, [refreshVitals])
  );

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <CozyScreenBackdrop moduleColor="#10B981" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={handleSmartBack}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Neuro Health &amp; Vitals</Text>
          <Text style={styles.sub}>Health Connect · Watch · Body &amp; Meds</Text>
        </View>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => setDevicesOpen(true)}
        >
          <Ionicons name="watch-outline" size={19} color={theme.primary} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.push('/lifeos/body' as any)}
        >
          <MaterialCommunityIcons name="heart-pulse" size={18} color="#38BDF8" />
        </TouchableOpacity>
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 4 }}>
        <ReadinessScoreCard
          steps={syncMeta.steps}
          goalSteps={syncMeta.goalSteps}
          waterMl={waterMl}
          restingHr={syncMeta.restingHr}
          sleepMinutes={syncMeta.sleepMinutes}
          sourceLabel={SOURCE_LABELS[syncMeta.primarySource]}
          onPressDevices={() => setDevicesOpen(true)}
        />
        <KageMicroCoachCard domain="water" />
        <TapToLogBottle
          currentMl={waterMl}
          onAddWater={(delta) => {
            setWaterMl((prev) => prev + delta);
            void neuroBodyEngine.addWater(delta, 'water');
            void healthConnectService.pushHydration(delta);
          }}
        />
        <StepsLighthousePath steps={syncMeta.steps} goalSteps={syncMeta.goalSteps} />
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
                color={active ? theme.primaryText : theme.textSecondary}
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

      <ConnectedDevicesSheet
        visible={devicesOpen}
        syncMeta={syncMeta}
        onClose={() => setDevicesOpen(false)}
        onSynced={(next) => setSyncMeta(next)}
        onMessage={(title, message, mood) => showToast({ title, message, mood })}
      />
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
  tabTextActive: { color: theme.primaryText, fontWeight: '800' },
});
