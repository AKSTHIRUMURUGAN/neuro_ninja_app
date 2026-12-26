import React, { useCallback, useState } from 'react';
import { LifeOSMascotChatFab } from '../../../components/lifeos/LifeOSMascotChatFab';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useNinjaBack } from '../../../hooks/use-ninja-back';
import { useNinjaAlert } from '../../../context/ninja-alert-context';
import { VitalsLiveBiometricsView } from '../../../components/vitals/VitalsLiveBiometricsView';
import { VitalsActivityView } from '../../../components/vitals/VitalsActivityView';
import { VitalsHistoryView } from '../../../components/vitals/VitalsHistoryView';
import { ConnectedDevicesSheet } from '../../../components/vitals/ConnectedDevicesSheet';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { StepsLighthousePath } from '../../../components/cozy-widgets/StepsLighthousePath';
import { COZY_DETAIL_ICONS } from '../../../constants/cozy-icons';
import {
  getHealthSyncMeta,
  runUnifiedHealthSync,
  type HealthSyncMeta,
} from '../../../services/health/health-sync-orchestrator';
import { addTrackedSteps, startLiveStepTracker } from '../../../services/health/step-tracker-service';
import type { NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

type VitalsTab = 'live' | 'activity' | 'history';

const TABS: { id: VitalsTab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'live', label: 'Live Vitals', icon: 'pulse-outline' },
  { id: 'activity', label: 'Activity', icon: 'walk-outline' },
  { id: 'history', label: 'History', icon: 'stats-chart-outline' },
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
  const [activeTab, setActiveTab] = useState<VitalsTab>('live');
  const [syncMeta, setSyncMeta] = useState<HealthSyncMeta>(EMPTY_SYNC);
  const [devicesOpen, setDevicesOpen] = useState(false);

  const refreshVitals = useCallback(async (forceSync = false) => {
    const meta = await getHealthSyncMeta().catch(() => EMPTY_SYNC);
    setSyncMeta(meta);
    void runUnifiedHealthSync(forceSync).then(setSyncMeta).catch(() => {});
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refreshVitals(false);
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

      {/* Clean Cozy Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.iconBtn} onPress={handleSmartBack}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <Image
          source={COZY_DETAIL_ICONS.vitals}
          style={{ width: 32, height: 32 }}
          resizeMode="contain"
        />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>NeuroVitals</Text>
          <Text style={styles.sub}>Watch · Health Connect · Biometrics</Text>
        </View>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => setDevicesOpen(true)}
        >
          <Ionicons name="watch-outline" size={19} color={theme.primary} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => router.push('/lifeos/health-records' as any)}
        >
          <Ionicons name="folder-open-outline" size={18} color={theme.textPrimary} />
        </TouchableOpacity>
      </View>

      {/* 3 Focused Cozy Tabs (Zero Duplicates) */}
      <View style={styles.tabBar}>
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
              <Ionicons
                name={t.icon}
                size={15}
                color={active ? theme.primaryText : theme.textSecondary}
              />
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={{ flex: 1 }}>
        {activeTab === 'live' && (
          <VitalsLiveBiometricsView
            syncMeta={syncMeta}
            sourceLabel={SOURCE_LABELS[syncMeta.primarySource]}
            onPressDevices={() => setDevicesOpen(true)}
            onSyncNow={() => void refreshVitals(true)}
          />
        )}

        {activeTab === 'activity' && (
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 32 }}>
            <View style={{ paddingHorizontal: 16, marginBottom: 10 }}>
              <StepsLighthousePath steps={syncMeta.steps} goalSteps={syncMeta.goalSteps} />
            </View>
            <VitalsActivityView />
          </ScrollView>
        )}

        {activeTab === 'history' && <VitalsHistoryView />}
      </View>

      <ConnectedDevicesSheet
        visible={devicesOpen}
        syncMeta={syncMeta}
        onClose={() => setDevicesOpen(false)}
        onSynced={(meta) => setSyncMeta(meta)}
        onMessage={(msg) =>
          showToast({
            title: 'Health Sync',
            message: msg,
            type: 'info',
            icon: 'watch',
          })
        }
      />
      <LifeOSMascotChatFab buddy="uyir" domain="Vitals" />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    iconBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: { fontSize: 18, fontWeight: '900', color: theme.textPrimary },
    sub: { fontSize: 11.5, color: theme.textSecondary },
    tabBar: {
      flexDirection: 'row',
      gap: 8,
      paddingHorizontal: 16,
      paddingBottom: 12,
    },
    tabPill: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingVertical: 9,
      borderRadius: 999,
      backgroundColor: theme.glassSurface ?? theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    tabPillActive: {
      backgroundColor: theme.primary,
      borderColor: theme.primary,
    },
    tabText: { fontSize: 12, fontWeight: '800', color: theme.textSecondary },
    tabTextActive: { color: theme.primaryText },
  });
