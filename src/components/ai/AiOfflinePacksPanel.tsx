import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import {
  voicePackManager,
  type VoicePackModule,
} from '../../services/voice/voice-pack-manager';
import {
  formatCompactPackSize,
  getFriendlyPackMeta,
} from '../../services/voice/voice-pack-labels';
import { promptTurnOnInternet } from '../../services/network/network-guard';
import { voiceService } from '../../services/voice/voice-service';
import { assistantController } from '../../services/voice/assistant-controller';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export interface AiOfflinePacksPanelProps {
  /** Show only packages relevant to the current Setup step */
  section?: 'all' | 'brain' | 'ears' | 'voice';
}

export function AiOfflinePacksPanel({ section = 'all' }: AiOfflinePacksPanelProps = {}) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast, showAlert } = useNinjaAlert();

  const [modules, setModules] = useState<VoicePackModule[]>([]);
  const [cdnBase, setCdnBase] = useState('');
  const [nnapiEnabled, setNnapiEnabled] = useState(false);
  const [bgWakeWord, setBgWakeWord] = useState(false);
  const [ignoreMediaAudio, setIgnoreMediaAudio] = useState(true);
  const [progressMap, setProgressMap] = useState<Record<string, number>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showLangDrawer, setShowLangDrawer] = useState(false);

  const refreshState = useCallback(async () => {
    const [list, base, nnapi, bg, ignoreMedia] = await Promise.all([
      voicePackManager.getModules(),
      voicePackManager.getCdnBaseUrl(),
      voicePackManager.getNnapiEnabled(),
      assistantController.getBackgroundWakeEnabled(),
      assistantController.getIgnoreDeviceMediaEnabled(),
    ]);
    setModules(list);
    setCdnBase(base);
    setNnapiEnabled(nnapi);
    setBgWakeWord(bg);
    setIgnoreMediaAudio(ignoreMedia);
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      await voicePackManager.resetStaleDownloads();
      if (!active) return;
      await refreshState();
      void voiceService.warmUp();
    })();
    return () => {
      active = false;
    };
  }, [refreshState]);

  const aiAndCoreModules = useMemo(() => {
    if (section === 'brain') {
      return modules.filter((m) => m.capability === 'llm');
    }
    if (section === 'ears') {
      // vad-silero-v1 & oww-en-v1 auto-install silently in the background (~5.5 MB);
      // Step 2 (Ears) only surfaces optional Hearing packs + Wake Word configuration.
      return modules.filter(
        (m) =>
          m.id !== 'kws-en-v1' &&
          m.id !== 'vad-silero-v1' &&
          m.id !== 'oww-en-v1' &&
          m.capability === 'stt' &&
          (m.languageId === 'shared' || m.languageId === 'base')
      );
    }
    if (section === 'voice') {
      return [];
    }
    return modules.filter(
      (m) =>
        m.id !== 'kws-en-v1' &&
        (m.capability === 'llm' ||
          m.capability === 'kws' ||
          m.languageId === 'shared' ||
          m.languageId === 'base')
    );
  }, [modules, section]);

  const showWakeSection = section === 'all' || section === 'ears';
  const showCoreSection = aiAndCoreModules.length > 0;
  const showSttChips = section === 'all' || section === 'ears';
  const showTtsChips = section === 'all' || section === 'voice';
  const showLanguageGroups = section === 'all' || section === 'ears' || section === 'voice';
  const showAdvancedSection = section === 'all' || section === 'brain';

  const languageGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        languageId: string;
        displayName: string;
        nativeName: string;
        isActive: boolean;
        stt?: VoicePackModule;
        tts?: VoicePackModule;
      }
    >();
    for (const m of modules) {
      if (m.languageId === 'shared' || m.languageId === 'base' || m.capability === 'llm' || m.capability === 'kws') {
        continue;
      }
      const existing = map.get(m.languageId) || {
        languageId: m.languageId,
        displayName: m.displayName.replace(/ (STT|TTS)$/, ''),
        nativeName: m.nativeName,
        isActive: m.isActive,
      };
      if (m.isActive) existing.isActive = true;
      if (m.capability === 'stt') existing.stt = m;
      if (m.capability === 'tts') existing.tts = m;
      map.set(m.languageId, existing);
    }
    return Array.from(map.values());
  }, [modules]);

  const handleDownload = async (mod: VoicePackModule) => {
    if (busyId === mod.id) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setBusyId(mod.id);
    setProgressMap((prev) => ({ ...prev, [mod.id]: 1 }));
    try {
      await voicePackManager.installModule(mod.id, undefined, (pct) => {
        setProgressMap((prev) => ({ ...prev, [mod.id]: pct }));
      });
      await refreshState();
      const friendly = getFriendlyPackMeta(mod);
      showToast({
        title: `${friendly.title} Ready`,
        message: 'Installed and ready to use offline.',
        type: 'success',
        icon: 'check-circle',
      });
    } catch (e: unknown) {
      if ((e as { code?: string })?.code === 'E_OFFLINE') {
        promptTurnOnInternet(`Downloading ${getFriendlyPackMeta(mod).title}`, () => {
          void handleDownload(mod);
        });
        return;
      }
      const raw = e instanceof Error ? e.message : 'Check internet connection or CDN settings.';
      const cleanMsg = raw.includes('/data/user/')
        ? 'Download interrupted while finalizing files. Progress is saved — tap to resume.'
        : raw;
      showAlert({
        title: raw.toLowerCase().includes('paused') ? 'Download Paused' : 'Install Failed',
        message: cleanMsg,
      });
      await refreshState();
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = (mod: VoicePackModule) => {
    const friendly = getFriendlyPackMeta(mod);
    showAlert({
      title: `Remove ${friendly.title}?`,
      message: 'Frees local storage. You can re-install anytime.',
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            void voicePackManager.removeModule(mod.id).then(refreshState);
          },
        },
      ],
    });
  };

  const handleActivateLanguage = async (languageId: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await voicePackManager.setActiveLanguage(languageId);
    await refreshState();
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      {/* Hi Ninja Voice Wake Setup (Ears tab only) */}
      {showWakeSection && (
      <>
      <Text style={styles.sectionHeader}>HI NINJA VOICE ASSISTANT</Text>
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <View style={[styles.iconBox, { backgroundColor: 'rgba(16,185,129,0.14)' }]}>
            <MaterialCommunityIcons name="microphone-outline" size={20} color="#10B981" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>Hands-Free &quot;Hi Ninja&quot; Wake</Text>
            <Text style={styles.cardDesc}>Speak anytime to log tasks, habits, or expenses.</Text>
          </View>
          <TouchableOpacity
            style={styles.pillBtn}
            onPress={() => assistantController.trigger('Test Wake')}
          >
            <Text style={styles.pillBtnText}>Test Wake</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.toggleRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.toggleLabel}>Background Wake Word</Text>
            <Text style={styles.toggleSub}>Listen for &quot;Hi Ninja&quot; while app is open</Text>
          </View>
          <Switch
            value={bgWakeWord}
            onValueChange={(v) => {
              setBgWakeWord(v);
              void assistantController.setBackgroundWakeEnabled(v);
            }}
            trackColor={{ false: '#334155', true: 'rgba(16,185,129,0.45)' }}
            thumbColor={bgWakeWord ? '#10B981' : '#94A3B8'}
          />
        </View>

        <View style={styles.toggleRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.toggleLabel}>Pause During Videos / Music</Text>
            <Text style={styles.toggleSub}>Avoid false triggers from YouTube or Spotify</Text>
          </View>
          <Switch
            value={ignoreMediaAudio}
            onValueChange={(v) => {
              setIgnoreMediaAudio(v);
              void assistantController.setIgnoreDeviceMediaEnabled(v);
            }}
            trackColor={{ false: '#334155', true: 'rgba(16,185,129,0.45)' }}
            thumbColor={ignoreMediaAudio ? '#10B981' : '#94A3B8'}
          />
        </View>
      </View>
      </>
      )}

      {/* Local LLM & Core Offline Models (filtered to current step) */}
      {showCoreSection && (
      <>
      <Text style={styles.sectionHeader}>
        {section === 'brain'
          ? 'CHOOSE YOUR LOCAL AI'
          : section === 'ears'
            ? 'HANDS-FREE & PAUSE DETECTION'
            : 'LOCAL AI & VOICE ESSENTIALS'}
      </Text>
      {aiAndCoreModules.map((mod) => {
        const installed = mod.status === 'installed';
        const isBusy = busyId === mod.id;
        const pct = progressMap[mod.id] ?? 0;
        const meta = getFriendlyPackMeta(mod);
        const iconName =
          mod.capability === 'llm'
            ? 'creation'
            : mod.capability === 'kws'
              ? 'ear-hearing'
              : 'waveform';

        return (
          <View key={mod.id} style={[styles.card, installed && styles.cardReady]}>
            <View style={styles.cardTop}>
              <View
                style={[
                  styles.iconBox,
                  {
                    backgroundColor: installed ? theme.primarySoft : theme.bgAlt,
                  },
                ]}
              >
                <MaterialCommunityIcons
                  name={iconName}
                  size={20}
                  color={installed ? theme.primary : theme.textSecondary}
                />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <Text style={styles.cardTitle}>{meta.title}</Text>
                  <View
                    style={{
                      paddingHorizontal: 6,
                      paddingVertical: 1.5,
                      borderRadius: 999,
                      backgroundColor: theme.bgAlt,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 9.5,
                        fontWeight: '700',
                        color: theme.textSecondary,
                      }}
                    >
                      {formatCompactPackSize(mod.sizeBytes)}
                    </Text>
                  </View>
                  {meta.badge ? (
                    <View
                      style={{
                        paddingHorizontal: 6,
                        paddingVertical: 1.5,
                        borderRadius: 999,
                        backgroundColor: theme.primarySoft,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 9,
                          fontWeight: '800',
                          color: theme.primary,
                        }}
                      >
                        {meta.badge}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.cardDesc}>{meta.subtitle}</Text>
              </View>

              {installed ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={styles.readyBadge}>
                    <Text style={styles.readyBadgeText}>Ready ✓</Text>
                  </View>
                  <TouchableOpacity
                    accessibilityLabel={`Remove ${meta.title}`}
                    onPress={() => handleRemove(mod)}
                  >
                    <Ionicons name="trash-outline" size={17} color={theme.textMuted} />
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  style={styles.installBtn}
                  disabled={isBusy}
                  onPress={() => void handleDownload(mod)}
                >
                  {isBusy ? (
                    <Text style={styles.installBtnText}>{pct}%</Text>
                  ) : (
                    <Text style={styles.installBtnText}>Install</Text>
                  )}
                </TouchableOpacity>
              )}
            </View>

            {isBusy && (
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${Math.max(6, pct)}%` }]} />
              </View>
            )}
          </View>
        );
      })}
      </>
      )}

      {/* Language Voice Packs — Collapsible Drawer (Closed by Default) */}
      {showLanguageGroups && (
      <>
      <TouchableOpacity
        activeOpacity={0.8}
        style={styles.advancedToggle}
        onPress={() => setShowLangDrawer((p) => !p)}
      >
        <Text style={styles.advancedToggleText}>
          {section === 'ears'
            ? `Offline Hearing Packs (${languageGroups.length} languages)`
            : section === 'voice'
              ? `Offline Voice Packs (${languageGroups.length} languages)`
              : `Language Hearing & Voice (${languageGroups.length} languages)`}
        </Text>
        <Ionicons
          name={showLangDrawer ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={theme.textSecondary}
        />
      </TouchableOpacity>
      {showLangDrawer && languageGroups.map((grp) => (
        <View key={grp.languageId} style={[styles.card, grp.isActive && styles.cardReady]}>
          <View style={styles.cardTop}>
            <TouchableOpacity
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}
              onPress={() => void handleActivateLanguage(grp.languageId)}
            >
              <View style={[styles.iconBox, { backgroundColor: grp.isActive ? 'rgba(16,185,129,0.16)' : 'rgba(255,255,255,0.06)' }]}>
                <Ionicons
                  name="language"
                  size={18}
                  color={grp.isActive ? '#10B981' : '#94A3B8'}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>
                  {grp.displayName} ({grp.nativeName})
                </Text>
                <Text style={styles.cardDesc}>
                  {grp.isActive ? 'Active Voice Language' : 'Tap to set as active language'}
                </Text>
              </View>
            </TouchableOpacity>
            {grp.isActive && (
              <View style={styles.readyBadge}>
                <Text style={styles.readyBadgeText}>ACTIVE</Text>
              </View>
            )}
          </View>

          <View style={styles.sttTtsRow}>
            {showSttChips && grp.stt && (
              <TouchableOpacity
                style={[
                  styles.packChip,
                  grp.stt.status === 'installed' && styles.packChipInstalled,
                ]}
                disabled={busyId === grp.stt.id}
                onPress={() =>
                  grp.stt?.status === 'installed'
                    ? handleRemove(grp.stt)
                    : void handleDownload(grp.stt!)
                }
              >
                <MaterialCommunityIcons
                  name={grp.stt.status === 'installed' ? 'check-circle' : 'download'}
                  size={14}
                  color={grp.stt.status === 'installed' ? '#10B981' : '#60A5FA'}
                />
                <Text style={styles.packChipText}>
                  {busyId === grp.stt.id
                    ? `Hearing ${progressMap[grp.stt.id] ?? 0}%`
                    : grp.stt.status === 'installed'
                      ? 'Hearing Ready'
                      : `Hearing · ${formatCompactPackSize(grp.stt.sizeBytes)}`}
                </Text>
              </TouchableOpacity>
            )}

            {showTtsChips && grp.tts && (
              <TouchableOpacity
                style={[
                  styles.packChip,
                  grp.tts.status === 'installed' && styles.packChipInstalled,
                ]}
                disabled={busyId === grp.tts.id}
                onPress={() =>
                  grp.tts?.status === 'installed'
                    ? handleRemove(grp.tts)
                    : void handleDownload(grp.tts!)
                }
              >
                <MaterialCommunityIcons
                  name={grp.tts.status === 'installed' ? 'check-circle' : 'download'}
                  size={14}
                  color={grp.tts.status === 'installed' ? '#10B981' : '#A78BFA'}
                />
                <Text style={styles.packChipText}>
                  {busyId === grp.tts.id
                    ? `Voice ${progressMap[grp.tts.id] ?? 0}%`
                    : grp.tts.status === 'installed'
                      ? 'Voice Ready'
                      : `Voice · ${formatCompactPackSize(grp.tts.sizeBytes)}`}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      ))}
      </>
      )}

      {/* Advanced Engine Options (Collapsed by Default) */}
      {showAdvancedSection && (
      <>
      <TouchableOpacity
        style={styles.advancedToggle}
        onPress={() => setShowAdvanced((p) => !p)}
      >
        <Text style={styles.advancedToggleText}>Advanced Engine Options (CDN / NNAPI)</Text>
        <Ionicons name={showAdvanced ? 'chevron-up' : 'chevron-down'} size={16} color="#94A3B8" />
      </TouchableOpacity>

      {showAdvancedSection && showAdvanced && (
        <View style={styles.card}>
          <View style={styles.toggleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.toggleLabel}>Android NNAPI Acceleration</Text>
              <Text style={styles.toggleSub}>Use NPU/GPU when supported by device</Text>
            </View>
            <Switch
              value={nnapiEnabled}
              onValueChange={(v) => {
                setNnapiEnabled(v);
                void voicePackManager.setNnapiEnabled(v);
              }}
              trackColor={{ false: '#334155', true: 'rgba(16,185,129,0.45)' }}
              thumbColor={nnapiEnabled ? '#10B981' : '#94A3B8'}
            />
          </View>
          <TextInput
            style={styles.input}
            placeholder="Custom Model CDN Base URL (optional)"
            placeholderTextColor="#64748B"
            autoCapitalize="none"
            value={cdnBase}
            onChangeText={setCdnBase}
          />
          <TouchableOpacity
            style={styles.saveCdnBtn}
            onPress={() => {
              void voicePackManager.setCdnBaseUrl(cdnBase).then(() => {
                showToast({ title: 'CDN Saved', message: 'Model download mirror updated.', type: 'success' });
              });
            }}
          >
            <Text style={styles.saveCdnBtnText}>Save CDN Mirror</Text>
          </TouchableOpacity>
        </View>
      )}
      </>
      )}
    </ScrollView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  scroll: {
    padding: 16,
    paddingBottom: 36,
  },
  sectionHeader: {
    color: theme.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginTop: 6,
    marginBottom: 8,
  },
  card: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  cardReady: {
    borderColor: 'rgba(16,185,129,0.4)',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    color: theme.textPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
  cardDesc: {
    color: theme.textSecondary,
    fontSize: 11.5,
    marginTop: 2,
  },
  pillBtn: {
    backgroundColor: 'rgba(16,185,129,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.45)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
  },
  pillBtnText: {
    color: theme.primary,
    fontSize: 11,
    fontWeight: '800',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: theme.cardBorder,
  },
  toggleLabel: {
    color: theme.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  toggleSub: {
    color: theme.textMuted,
    fontSize: 11,
    marginTop: 1,
  },
  installBtn: {
    backgroundColor: theme.primary,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 9,
  },
  installBtnText: {
    color: theme.bg,
    fontSize: 12,
    fontWeight: '900',
  },
  readyBadge: {
    backgroundColor: theme.primarySoft,
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.4)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
  },
  readyBadgeText: {
    color: theme.primary,
    fontSize: 10,
    fontWeight: '900',
  },
  progressTrack: {
    height: 4,
    borderRadius: 999,
    backgroundColor: theme.cardBorder,
    marginTop: 10,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: theme.primary,
    borderRadius: 999,
  },
  sttTtsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  packChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: theme.surfaceElevated,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    paddingVertical: 8,
    borderRadius: 10,
  },
  packChipInstalled: {
    backgroundColor: theme.primarySoft,
    borderColor: theme.primaryGlow,
  },
  packChipText: {
    color: theme.textPrimary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  advancedToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  advancedToggleText: {
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    backgroundColor: theme.bg,
    color: theme.textPrimary,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 12.5,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    marginTop: 12,
  },
  saveCdnBtn: {
    backgroundColor: theme.cardBorder,
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
    marginTop: 10,
  },
  saveCdnBtnText: {
    color: theme.textPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
});
