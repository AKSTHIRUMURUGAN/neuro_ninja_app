import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Switch,
} from 'react-native';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { ZeroResistanceState } from '../../services/focus/deep-work-types';
import { blockerEngine } from '../../services/blocker/blocker-engine';
import { loadNinjaSettings } from '../../services/storage';
import type { AndroidBlockableApp } from 'expo-app-blocker';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface Props {
  visible: boolean;
  presetName: string;
  durationMinutes: number;
  initialZeroResistance: ZeroResistanceState;
  initialIntent?: string;
  initialStrictMode?: boolean;
  initialPackages?: string[];
  onDismiss: () => void;
  onLaunch: (params: {
    intent: string;
    stakedCoins: number;
    zeroResistance: ZeroResistanceState;
    strictMode: boolean;
    restrictedPackages: string[];
  }) => void;
}

const QUICK_INTENTS = [
  'Deep Code Sprint',
  'Read & Annotate Chapter',
  'System Architecture Design',
  'Study & Flashcards',
  'Clear Priority Tasks',
];

const STAKE_OPTIONS = [0, 10, 25, 50];

export function IntentLaunchModal({
  visible,
  presetName,
  durationMinutes,
  initialZeroResistance,
  initialIntent,
  initialStrictMode,
  initialPackages,
  onDismiss,
  onLaunch,
}: Props) {
  const styles = useThemedStyles(createStyles);
  const [intent, setIntent] = useState(initialIntent || '');
  const [selectedStake, setSelectedStake] = useState(25);
  const [zrState, setZrState] = useState<ZeroResistanceState>(initialZeroResistance);
  const [strictMode, setStrictMode] = useState(Boolean(initialStrictMode));
  const [deviceAdminActive, setDeviceAdminActive] = useState(false);
  const [selectedPackages, setSelectedPackages] = useState<string[]>(initialPackages || []);
  const [installedApps, setInstalledApps] = useState<AndroidBlockableApp[]>([]);
  const [appPickerOpen, setAppPickerOpen] = useState(false);
  const [appSearch, setAppSearch] = useState('');

  useEffect(() => {
    if (!visible) return;
    void Promise.all([
      loadNinjaSettings(),
      blockerEngine.isDeviceAdminActive(),
      blockerEngine.getInstalledApps(false),
    ]).then(([s, admin, apps]) => {
      if (initialIntent) setIntent(initialIntent);
      if (typeof initialStrictMode === 'boolean') setStrictMode(initialStrictMode);
      setSelectedPackages(
        initialPackages && initialPackages.length > 0
          ? initialPackages
          : s.androidBlockedPackages ?? []
      );
      setDeviceAdminActive(admin);
      setInstalledApps(apps);
    });
  }, [visible, initialIntent, initialStrictMode, initialPackages]);

  const togglePkg = (pkg: string) => {
    setSelectedPackages((prev) =>
      prev.includes(pkg) ? prev.filter((p) => p !== pkg) : [...prev, pkg]
    );
  };

  const toggleCheck = async (key: keyof ZeroResistanceState) => {
    await Haptics.selectionAsync();
    setZrState((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleLaunch = async () => {
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {}
    const finalIntent = intent.trim() || 'Conquer ' + presetName;
    onLaunch({
      intent: finalIntent,
      stakedCoins: selectedStake,
      zeroResistance: zrState,
      strictMode,
      restrictedPackages: selectedPackages,
    });
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onDismiss}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.preTitle}>PRE-SPRINT CALIBRATION</Text>
              <Text style={styles.title}>{presetName} ({durationMinutes}m)</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onDismiss}>
              <Ionicons name="close" size={22} color="#94A3B8" />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {/* Intent Gate */}
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>
                1. DEFINE YOUR SINGLE MEASURABLE VICTORY
              </Text>
              <TextInput
                style={styles.textInput}
                placeholder="e.g. Finish database migration script"
                placeholderTextColor="#64748B"
                value={intent}
                onChangeText={setIntent}
                maxLength={60}
              />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
                {QUICK_INTENTS.map((item) => (
                  <TouchableOpacity
                    key={item}
                    style={[styles.chip, intent === item && styles.chipActive]}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setIntent(item);
                    }}
                  >
                    <Text style={[styles.chipText, intent === item && styles.chipTextActive]}>
                      {item}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            {/* Zero Resistance Checklist */}
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>2. ZERO-RESISTANCE CHECKLIST</Text>
              <View style={styles.checklist}>
                <TouchableOpacity
                  style={[styles.checkRow, zrState.cleanDesk && styles.checkRowActive]}
                  onPress={() => void toggleCheck('cleanDesk')}
                >
                  <MaterialCommunityIcons
                    name={zrState.cleanDesk ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
                    size={20}
                    color={zrState.cleanDesk ? '#00E699' : '#64748B'}
                  />
                  <Text style={styles.checkText}>Clean workspace cleared of clutter</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.checkRow, zrState.phoneDnd && styles.checkRowActive]}
                  onPress={() => void toggleCheck('phoneDnd')}
                >
                  <MaterialCommunityIcons
                    name={zrState.phoneDnd ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
                    size={20}
                    color={zrState.phoneDnd ? '#00E699' : '#64748B'}
                  />
                  <Text style={styles.checkText}>Phone on DND / Distracting apps sealed</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.checkRow, zrState.singleVictory && styles.checkRowActive]}
                  onPress={() => void toggleCheck('singleVictory')}
                >
                  <MaterialCommunityIcons
                    name={zrState.singleVictory ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
                    size={20}
                    color={zrState.singleVictory ? '#00E699' : '#64748B'}
                  />
                  <Text style={styles.checkText}>Single defined victory milestone selected</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.checkRow, zrState.hydrated && styles.checkRowActive]}
                  onPress={() => void toggleCheck('hydrated')}
                >
                  <MaterialCommunityIcons
                    name={zrState.hydrated ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
                    size={20}
                    color={zrState.hydrated ? '#00E699' : '#64748B'}
                  />
                  <Text style={styles.checkText}>Hydration ready & deep breath taken</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Coin Staking (Gamified Risk) */}
            <View style={styles.section}>
              <View style={styles.stakeHeader}>
                <Text style={styles.sectionLabel}>3. COIN STAKE (GAMIFIED LOSS RISK)</Text>
                <Text style={styles.stakeHint}>Finish: 2x Coins | Quit: Forfeited</Text>
              </View>
              <View style={styles.stakeRow}>
                {STAKE_OPTIONS.map((stake) => (
                  <TouchableOpacity
                    key={stake}
                    style={[styles.stakeBtn, selectedStake === stake && styles.stakeBtnActive]}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setSelectedStake(stake);
                    }}
                  >
                    <MaterialCommunityIcons
                      name="cash-multiple"
                      size={18}
                      color={selectedStake === stake ? '#F59E0B' : '#64748B'}
                    />
                    <Text style={[styles.stakeBtnText, selectedStake === stake && styles.stakeBtnTextActive]}>
                      {stake === 0 ? 'No Stake' : `${stake} Coins`}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* 4. Strict Focus & App Restriction */}
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>4. APP RESTRICTION &amp; STRICT LOCK</Text>
              <TouchableOpacity
                style={[styles.checkRow, strictMode && { borderColor: '#EF4444', backgroundColor: 'rgba(239, 68, 68, 0.1)' }]}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setStrictMode((v) => !v);
                }}
              >
                <Ionicons name={strictMode ? 'lock-closed' : 'lock-open-outline'} size={20} color={strictMode ? '#EF4444' : '#94A3B8'} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.checkText}>
                    {strictMode ? 'Strict Focus Mode (Unbreakable)' : 'Normal Focus Mode'}
                  </Text>
                  <Text style={{ fontSize: 10.5, color: '#94A3B8', marginTop: 1 }}>
                    {strictMode
                      ? 'Blocks early exit, bypasses & uninstall until timer ends'
                      : 'Restricts selected apps with Ninja Mascot Focus warning'}
                  </Text>
                </View>
                <Switch
                  value={strictMode}
                  onValueChange={setStrictMode}
                  thumbColor={strictMode ? '#EF4444' : '#64748B'}
                  trackColor={{ false: '#334155', true: '#450A0A' }}
                />
              </TouchableOpacity>

              {strictMode && !deviceAdminActive && (
                <TouchableOpacity
                  style={[styles.checkRow, { borderColor: '#F59E0B', backgroundColor: 'rgba(245, 158, 11, 0.12)' }]}
                  onPress={() => void blockerEngine.requestDeviceAdmin().then(setDeviceAdminActive)}
                >
                  <Ionicons name="shield-outline" size={18} color="#F59E0B" />
                  <Text style={[styles.checkText, { color: '#FCD34D', fontSize: 12 }]}>
                    Tap to Enable Android Uninstall Protection (Device Admin)
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.checkRow}
                onPress={() => setAppPickerOpen((v) => !v)}
              >
                <MaterialCommunityIcons name="apps" size={18} color="#38BDF8" />
                <Text style={styles.checkText}>
                  Restricted Apps: {selectedPackages.length} selected (tap to edit)
                </Text>
                <Ionicons name={appPickerOpen ? 'chevron-up' : 'chevron-down'} size={16} color="#94A3B8" />
              </TouchableOpacity>

              {appPickerOpen && installedApps.length > 0 && (
                <View style={{ maxHeight: 220, backgroundColor: '#070A11', borderRadius: 12, padding: 8, borderWidth: 1, borderColor: '#1E293B', gap: 6 }}>
                  <TextInput
                    style={{
                      backgroundColor: '#0F1829',
                      borderRadius: 8,
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      color: '#F8FAFC',
                      fontSize: 12,
                      borderWidth: 1,
                      borderColor: '#1E293B',
                    }}
                    value={appSearch}
                    onChangeText={setAppSearch}
                    placeholder="Search all apps (WhatsApp, Instagram, YouTube...)"
                    placeholderTextColor="#64748B"
                    autoCorrect={false}
                  />
                  <ScrollView nestedScrollEnabled contentContainerStyle={{ gap: 6 }}>
                    {[...installedApps]
                      .filter((app) => {
                        const q = appSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          (app.name || '').toLowerCase().includes(q) ||
                          app.packageName.toLowerCase().includes(q)
                        );
                      })
                      .sort((a, b) => {
                        const aSel = selectedPackages.includes(a.packageName) ? 0 : 1;
                        const bSel = selectedPackages.includes(b.packageName) ? 0 : 1;
                        if (aSel !== bSel) return aSel - bSel;
                        return (a.name || a.packageName).localeCompare(b.name || b.packageName);
                      })
                      .map((app) => {
                        const active = selectedPackages.includes(app.packageName);
                        return (
                          <TouchableOpacity
                            key={app.packageName}
                            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4, paddingHorizontal: 6 }}
                            onPress={() => togglePkg(app.packageName)}
                          >
                            <Text style={{ color: '#E2E8F0', fontSize: 12, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                              {app.name || app.packageName}
                            </Text>
                            <Ionicons
                              name={active ? 'checkbox' : 'square-outline'}
                              size={18}
                              color={active ? '#00E699' : '#475569'}
                            />
                          </TouchableOpacity>
                        );
                      })}
                  </ScrollView>
                </View>
              )}
            </View>
          </ScrollView>

          {/* Pinned Launch Action Footer */}
          <View style={styles.footer}>
            <TouchableOpacity style={styles.launchBtn} onPress={() => void handleLaunch()} activeOpacity={0.85}>
              <Ionicons name="flash" size={20} color="#070A11" />
              <Text style={styles.launchBtnText}>Arm Shield & Engage Focus</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: theme.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    maxHeight: '90%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  preTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.primary,
    letterSpacing: 1.5,
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    color: theme.textPrimary,
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 12,
    backgroundColor: theme.cardBorder,
  },
  body: {
    padding: 20,
    gap: 20,
  },
  section: {
    gap: 8,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: theme.textSecondary,
    letterSpacing: 1.2,
  },
  textInput: {
    backgroundColor: theme.bg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: theme.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  chipRow: {
    flexDirection: 'row',
    marginTop: 6,
  },
  chip: {
    backgroundColor: theme.cardBorder,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  chipActive: {
    backgroundColor: '#00E69922',
    borderColor: theme.primary,
  },
  chipText: {
    fontSize: 12,
    color: theme.textSecondary,
    fontWeight: '600',
  },
  chipTextActive: {
    color: theme.primary,
    fontWeight: '700',
  },
  checklist: {
    backgroundColor: theme.bg,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    gap: 10,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  checkRowActive: {
    opacity: 1,
  },
  checkText: {
    fontSize: 13,
    color: theme.textPrimary,
    fontWeight: '500',
    flex: 1,
  },
  stakeHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 4,
  },
  stakeHint: {
    fontSize: 10,
    color: theme.warning,
    fontWeight: '700',
  },
  stakeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  stakeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: theme.bg,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  stakeBtnActive: {
    backgroundColor: '#F59E0B15',
    borderColor: theme.warning,
  },
  stakeBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.textMuted,
  },
  stakeBtnTextActive: {
    color: theme.warning,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 24,
    borderTopWidth: 1,
    borderTopColor: theme.cardBorder,
    backgroundColor: theme.surface,
  },
  launchBtn: {
    backgroundColor: theme.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 18,
    gap: 8,
  },
  launchBtnText: {
    fontSize: 16,
    fontWeight: '900',
    color: theme.bg,
    letterSpacing: 0.5,
  },
});
