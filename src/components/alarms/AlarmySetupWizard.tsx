import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { WheelTimePicker } from './WheelTimePicker';
import { ALARM_WALLPAPERS, type AlarmWallpaperItem } from './alarm-wallpapers';
import { MissionWatchCarousel } from './MissionWatchCarousel';
import {
  ALARM_SOUNDS,
  type MissionAlarm,
  type MissionType,
  canScheduleExactAlarms,
  findConflictingAlarm,
  openExactAlarmSettings,
  previewSound,
  stopPreviewSound,
} from '../../services/alarms/alarm-engine';
import { blockerEngine } from '../../services/blocker/blocker-engine';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSaveAlarm: (alarm: Omit<MissionAlarm, 'id'>) => Promise<void>;
}

const SOUND_CATEGORIES = [
  { id: 'nature', label: '🌿 Nature', soundId: 'morning_birds', items: ['morning_birds', 'ambient_ocean', 'ambient_rain'] },
  { id: 'calm', label: '🧘 Calm & Zen', soundId: 'zen_bell', items: ['zen_bell', 'gentle_rise', 'bamboo_flute', 'crystal_chime', 'lo_fi_sunrise'] },
  { id: 'dojo', label: '🥋 Ninja Dojo', soundId: 'sensei_call', items: ['sensei_call', 'taiko_war_drum'] },
  { id: 'classic', label: '💥 Loud', soundId: 'digital_pulse', items: ['digital_pulse', 'siren_rush'] },
] as const;

const MISSIONS_LIST: {
  id: MissionType;
  label: string;
  desc: string;
  icon: string;
  color: string;
}[] = [
  { id: 'math', label: 'Math', desc: 'Solve math problems, Wake your brain', icon: 'calculator-variant', color: '#38BDF8' },
  { id: 'memory', label: 'Find Color Tiles', desc: 'Memorize & tap glowing tiles to wake up', icon: 'grid', color: '#00E699' },
  { id: 'typing', label: 'Typing', desc: 'Type a power affirmation accurately', icon: 'keyboard', color: '#A78BFA' },
  { id: 'shake', label: 'Shake', desc: 'Shake your phone energetically 20 times', icon: 'vibrate', color: '#F43F5E' },
  { id: 'movement', label: 'Walk Steps', desc: 'Get out of bed & walk 15 steps', icon: 'walk', color: '#F59E0B' },
  { id: 'qr', label: 'Scan QR / Barcode', desc: 'Scan a bathroom or kitchen QR code', icon: 'qrcode-scan', color: '#10B981' },
  { id: 'photo', label: 'Photo Match', desc: 'Take a photo of your sink or desk', icon: 'camera', color: '#EC4899' },
];

export function AlarmySetupWizard({ visible, onClose, onSaveAlarm }: Props) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [step, setStep] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [hour24, setHour24] = useState(7);
  const [minute, setMinute] = useState(0);
  const [exactOk, setExactOk] = useState(true);

  const [wallpaperId, setWallpaperId] = useState(ALARM_WALLPAPERS[0].id);
  const [previewWall, setPreviewWall] = useState<AlarmWallpaperItem | null>(null);

  const [soundCategory, setSoundCategory] = useState<string>('currently_using');
  const [soundId, setSoundId] = useState<string>('zen_bell');
  const [volumeSheetOpen, setVolumeSheetOpen] = useState(false);
  const [volumePercent, setVolumePercent] = useState(90);
  const [gentleWakeSeconds, setGentleWakeSeconds] = useState<0 | 15 | 30 | 60>(30);

  const [mission, setMission] = useState<MissionType>('math');
  const [missionPreviewOpen, setMissionPreviewOpen] = useState(false);
  const [overlayPermOpen, setOverlayPermOpen] = useState(false);

  useEffect(() => {
    if (!visible) {
      stopPreviewSound();
      return;
    }
    void canScheduleExactAlarms().then(setExactOk);
  }, [visible]);

  const format12hShort = (h: number, m: number) => {
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${String(m).padStart(2, '0')}`;
  };

  const finalizeCreate = async () => {
    stopPreviewSound();
    const hhmm = `${String(hour24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    const conflict = await findConflictingAlarm(hhmm, [0, 1, 2, 3, 4, 5, 6]);
    if (conflict) {
      Alert.alert(
        'Same Time Alarm Exists',
        `An alarm ("${conflict.label}") is already set for ${hhmm}. Pick a different time or edit that alarm.`
      );
      return;
    }
    await onSaveAlarm({
      label: 'Wake up early',
      time: hhmm,
      days: [0, 1, 2, 3, 4, 5, 6],
      isEnabled: true,
      mission,
      missionConfig: {
        questionCount: 3,
        targetShakes: 20,
        memoryLength: 4,
        targetSteps: 15,
        typingPhrase: 'I am focused and awake',
      },
      difficulty: 'medium',
      soundId,
      vibrate: true,
      volumePercent,
      gentleWakeSeconds,
      wallpaperId,
      snoozeLimit: 2,
      snoozeIntervalMinutes: 5,
      wakeCheckEnabled: false,
      wakeCheckDelayMinutes: 5,
    });
    setOverlayPermOpen(false);
    setStep(0);
    onClose();
  };

  const handleNext = async () => {
    void Haptics.selectionAsync();
    stopPreviewSound();
    if (step === 0) setStep(1);
    else if (step === 1) setStep(2);
    else if (step === 2) setStep(3);
    else if (step === 3) setStep(4);
    else {
      if (Platform.OS === 'android') {
        const perms = await blockerEngine.checkPermissions().catch(() => null);
        const hasOverlay = perms?.details?.platform === 'android' ? perms.details.overlay : true;
        if (!hasOverlay) {
          setOverlayPermOpen(true);
          return;
        }
      }
      await finalizeCreate();
    }
  };

  const activeMissionObj = MISSIONS_LIST.find((m) => m.id === mission) || MISSIONS_LIST[0];

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea}>
        {/* Top Progress Header */}
        <View style={styles.topHeader}>
          <TouchableOpacity
            onPress={() => {
              stopPreviewSound();
              if (step > 0) setStep((s) => (s - 1) as any);
              else onClose();
            }}
            style={styles.iconBtn}
          >
            <Ionicons name={step > 0 ? 'chevron-back' : 'close'} size={22} color="#94A3B8" />
          </TouchableOpacity>
          {step > 0 && (
            <View style={styles.progressRow}>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${(step / 4) * 100}%` }]} />
              </View>
              <Text style={styles.progressTxt}>{step}/4</Text>
            </View>
          )}
          <View style={{ width: 32 }} />
        </View>

        {/* STEP 0: INTRO COMPARISON ("No more snoozing · Own your day") */}
        {step === 0 && (
          <View style={styles.centerStage}>
            <Text style={styles.heroTitle}>No more snoozing{'\n'}Own your day</Text>
            <View style={styles.compareRow}>
              <View style={styles.compareCardDim}>
                <Text style={styles.compareHeaderDim}>Other Apps</Text>
                {['6:55', '7:10', '7:20', '7:30'].map((t, i) => (
                  <View key={t} style={styles.compareTimeRow}>
                    <Text style={[styles.compareTimeDim, i >= 2 && { opacity: 0.45 }]}>{t}</Text>
                    <View style={[styles.mockSwitchGreen, i >= 2 && { opacity: 0.4 }]}>
                      <View style={styles.mockKnob} />
                    </View>
                  </View>
                ))}
              </View>

              <View style={styles.compareCardHero}>
                <Text style={styles.compareHeaderHero}>NeuroNinja</Text>
                <View style={styles.compareTimeRow}>
                  <Text style={styles.compareTimeHero}>7:00</Text>
                  <View style={styles.mockSwitchCrimson}>
                    <View style={styles.mockKnob} />
                  </View>
                </View>
                <Text style={styles.compareHeroSub}>1 Wake-Up Mission{'\n'}Zero Snooze Loops</Text>
              </View>
            </View>
          </View>
        )}

        {/* STEP 1/4: SET YOUR ALARM TIME */}
        {step === 1 && (
          <View style={styles.centerStage}>
            <Text style={styles.stepTitle}>Set your alarm time</Text>
            <WheelTimePicker
              hour24={hour24}
              minute={minute}
              onChange={(h, m) => {
                setHour24(h);
                setMinute(m);
              }}
            />
            {!exactOk && (
              <TouchableOpacity
                style={styles.ensureCard}
                onPress={() => void openExactAlarmSettings()}
              >
                <Ionicons name="notifications-outline" size={20} color="#38BDF8" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.ensureTitle}>Ensure your alarm rings</Text>
                  <Text style={styles.ensureSub}>
                    Tap to allow exact alarms &amp; notifications
                  </Text>
                </View>
                <Text style={styles.allowTxt}>Allow</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* STEP 2/4: CHOOSE ALARM WALLPAPER */}
        {step === 2 && (
          <ScrollView contentContainerStyle={styles.scrollStage} showsVerticalScrollIndicator={false}>
            <Text style={styles.stepTitle}>Choose your alarm wallpaper</Text>

            {(['Calm Morning', 'Ninja Dojo'] as const).map((cat) => (
              <View key={cat} style={{ gap: 10 }}>
                <Text style={styles.catHeading}>
                  {cat === 'Calm Morning' ? '🌿 Calm Morning' : '🥷 Ninja Dojo'}
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                  {ALARM_WALLPAPERS.filter((w) => w.category === cat).map((w) => {
                    const active = wallpaperId === w.id;
                    return (
                      <TouchableOpacity
                        key={w.id}
                        style={[styles.wallCard, active && styles.wallCardActive]}
                        onPress={() => {
                          void Haptics.selectionAsync();
                          setWallpaperId(w.id);
                          setSoundId(w.pairedSoundId);
                          setSoundCategory('currently_using');
                          setPreviewWall(w);
                          void previewSound(w.pairedSoundId, false, volumePercent, gentleWakeSeconds);
                        }}
                      >
                        {w.image && <Image source={w.image} style={styles.wallImg} resizeMode="cover" />}
                        <View style={styles.wallFooter}>
                          <Text style={styles.wallLabel} numberOfLines={1}>♪ {w.title}</Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            ))}

            <Text style={styles.catHeading}>🩶 Simple Wallpapers</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {ALARM_WALLPAPERS.filter((w) => w.category === 'Simple').map((w) => {
                const active = wallpaperId === w.id;
                return (
                  <TouchableOpacity
                    key={w.id}
                    style={[styles.simpleWallCard, { backgroundColor: w.bgColor }, active && styles.wallCardActive]}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setWallpaperId(w.id);
                      setSoundId(w.pairedSoundId);
                      setSoundCategory('currently_using');
                      void previewSound(w.pairedSoundId, false, volumePercent, gentleWakeSeconds);
                    }}
                  >
                    <Text style={styles.wallLabel}>{w.title}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>
        )}

        {/* STEP 3/4: CHOOSE ALARM SOUND + GENTLE WAKE-UP */}
        {step === 3 && (
          <ScrollView contentContainerStyle={styles.scrollStage} showsVerticalScrollIndicator={false}>
            <Text style={styles.stepTitle}>Choose your alarm sound</Text>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              <TouchableOpacity
                style={[styles.soundCatChip, soundCategory === 'currently_using' && styles.soundCatChipActive]}
                onPress={() => {
                  setSoundCategory('currently_using');
                  void previewSound(soundId, false, volumePercent, gentleWakeSeconds);
                }}
              >
                <Text style={[styles.soundCatText, soundCategory === 'currently_using' && { color: theme.primaryText }]}>
                  Currently Using
                </Text>
              </TouchableOpacity>
              {SOUND_CATEGORIES.map((c) => {
                const active = soundCategory === c.id;
                return (
                  <TouchableOpacity
                    key={c.id}
                    style={[styles.soundCatChip, active && styles.soundCatChipActive]}
                    onPress={() => {
                      setSoundCategory(c.id);
                      setSoundId(c.soundId);
                      void previewSound(c.soundId, false, volumePercent, gentleWakeSeconds);
                    }}
                  >
                    <Text style={[styles.soundCatText, active && { color: theme.primaryText }]}>{c.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Currently Using Card with Wallpaper Thumbnail */}
            {(() => {
              const activeWall = ALARM_WALLPAPERS.find((w) => w.id === wallpaperId) || ALARM_WALLPAPERS[0];
              const activeSoundObj = ALARM_SOUNDS.find((s) => s.id === soundId) || ALARM_SOUNDS[0];
              return (
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => void previewSound(soundId, false, volumePercent, gentleWakeSeconds)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    padding: 14,
                    borderRadius: 16,
                    backgroundColor: theme.surface,
                    borderWidth: 1.5,
                    borderColor: '#38BDF8',
                  }}
                >
                  <Ionicons name="radio-button-on" size={20} color="#38BDF8" />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#38BDF8', letterSpacing: 0.5 }}>
                      CURRENTLY USING
                    </Text>
                    <Text style={styles.soundName} numberOfLines={1}>
                      {activeWall.pairedSoundId === soundId
                        ? `Wallpaper sound · ${activeSoundObj.name}`
                        : activeSoundObj.name}
                    </Text>
                  </View>
                  <View
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 10,
                      overflow: 'hidden',
                      backgroundColor: activeWall.bgColor,
                      borderWidth: 1,
                      borderColor: theme.cardBorder,
                    }}
                  >
                    {activeWall.image ? (
                      <Image source={activeWall.image} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                    ) : null}
                  </View>
                </TouchableOpacity>
              );
            })()}

            <View style={styles.soundListCard}>
              {ALARM_SOUNDS.map((s) => {
                const active = soundId === s.id;
                return (
                  <TouchableOpacity
                    key={s.id}
                    style={styles.soundRadioRow}
                    onPress={() => {
                      setSoundId(s.id);
                      void previewSound(s.id, false, volumePercent, gentleWakeSeconds);
                    }}
                  >
                    <Ionicons
                      name={active ? 'radio-button-on' : 'radio-button-off'}
                      size={20}
                      color={active ? '#00E699' : '#64748B'}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.soundName}>{s.name}</Text>
                      <Text style={styles.soundDesc}>{s.description}</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity style={styles.volumeRowCard} onPress={() => setVolumeSheetOpen(true)}>
              <Ionicons name="volume-high" size={20} color="#00E699" />
              <View style={{ flex: 1 }}>
                <Text style={styles.soundName}>Set the volume &amp; Gentle wake-up</Text>
                <Text style={styles.soundDesc}>
                  {volumePercent}% ·{' '}
                  {gentleWakeSeconds > 0
                    ? `Gradually increase for ${gentleWakeSeconds}s`
                    : 'Instant full volume'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
            </TouchableOpacity>
          </ScrollView>
        )}

        {/* STEP 4/4: CHOOSE A WAKE-UP MISSION */}
        {step === 4 && (
          <ScrollView contentContainerStyle={styles.scrollStage} showsVerticalScrollIndicator={false}>
            <Text style={styles.stepTitle}>Choose a wake-up mission</Text>
            <MissionWatchCarousel
              missions={MISSIONS_LIST.map((m) => ({
                type: m.id,
                title: m.label,
                desc: m.desc,
                icon: m.icon,
                color: m.color,
                iconFamily: 'mci',
              }))}
              selectedType={mission}
              onSelect={(t) => {
                setMission(t);
              }}
              onPressSelected={() => {
                setMissionPreviewOpen(true);
              }}
            />
          </ScrollView>
        )}

        {/* Bottom Next CTA */}
        <View style={styles.footer}>
          <TouchableOpacity style={styles.crimsonBtn} onPress={() => void handleNext()}>
            <Text style={styles.crimsonBtnText}>
              {step === 4 ? 'Save Alarm' : 'Next'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Full-Screen Lockscreen Wallpaper Preview Modal */}
        <Modal visible={Boolean(previewWall)} animationType="fade" onRequestClose={() => setPreviewWall(null)}>
          <View style={[styles.fullWall, { backgroundColor: previewWall?.bgColor || '#070A11' }]}>
            {previewWall?.image && (
              <Image source={previewWall.image} style={styles.fullWallImg} resizeMode="cover" />
            )}
            <SafeAreaView style={styles.fullWallOverlay}>
              <TouchableOpacity onPress={() => setPreviewWall(null)} style={styles.iconBtn}>
                <Ionicons name="chevron-back" size={26} color="#FFF" />
              </TouchableOpacity>
              <View style={{ alignItems: 'center', marginTop: 28 }}>
                <Text style={styles.lockDate}>Wake-Up Preview</Text>
                <Text style={styles.lockClock}>{format12hShort(hour24, minute)}</Text>
              </View>
              <View style={{ marginTop: 'auto', gap: 12, paddingBottom: 20 }}>
                <Text style={styles.gentlePreviewTxt}>
                  {gentleWakeSeconds > 0
                    ? `||| Gentle wake-up (${gentleWakeSeconds}s ramp)`
                    : '||| Alarm rings with selected sound'}
                </Text>
                <TouchableOpacity
                  style={styles.crimsonBtn}
                  onPress={() => {
                    setPreviewWall(null);
                    setStep(3);
                  }}
                >
                  <Text style={styles.crimsonBtnText}>Use Wallpaper</Text>
                </TouchableOpacity>
              </View>
            </SafeAreaView>
          </View>
        </Modal>

        {/* "Set the volume" + Gentle Wake-Up Bottom Sheet */}
        <Modal visible={volumeSheetOpen} transparent animationType="slide" onRequestClose={() => setVolumeSheetOpen(false)}>
          <View style={styles.sheetBackdrop}>
            <View style={styles.bottomSheet}>
              <Text style={styles.sheetTitle}>Set the volume</Text>
              <View style={styles.sheetCard}>
                <View style={styles.sheetRow}>
                  <Text style={styles.soundName}>Volume</Text>
                  <Text style={[styles.soundName, { color: '#00E699' }]}>{volumePercent}%</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {[35, 60, 80, 95, 100].map((v) => (
                    <TouchableOpacity
                      key={v}
                      style={[styles.volPill, volumePercent === v && styles.volPillActive]}
                      onPress={() => setVolumePercent(v)}
                    >
                      <Text style={[styles.volPillText, volumePercent === v && { color: theme.primaryText }]}>
                        {v}%
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={[styles.sheetRow, { marginTop: 8 }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.soundName}>Gentle wake-up</Text>
                    <Text style={styles.soundDesc}>
                      Gradually increase for {gentleWakeSeconds || 30} seconds
                    </Text>
                  </View>
                  <Switch
                    value={gentleWakeSeconds > 0}
                    onValueChange={(on) => setGentleWakeSeconds(on ? 30 : 0)}
                    thumbColor={gentleWakeSeconds > 0 ? '#38BDF8' : '#94A3B8'}
                    trackColor={{ false: '#1E293B', true: 'rgba(56, 189, 248, 0.35)' }}
                  />
                </View>

                {gentleWakeSeconds > 0 && (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {([15, 30, 60] as const).map((sec) => (
                      <TouchableOpacity
                        key={sec}
                        style={[styles.volPill, gentleWakeSeconds === sec && styles.volPillActive]}
                        onPress={() => setGentleWakeSeconds(sec)}
                      >
                        <Text style={[styles.volPillText, gentleWakeSeconds === sec && { color: theme.primaryText }]}>
                          {sec}s
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>

              <TouchableOpacity
                style={styles.previewAudioRow}
                onPress={() => void previewSound(soundId, false, volumePercent, gentleWakeSeconds)}
              >
                <Ionicons name="play-circle" size={22} color="#38BDF8" />
                <Text style={{ color: '#38BDF8', fontWeight: '800', fontSize: 14 }}>Preview</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.crimsonBtn} onPress={() => setVolumeSheetOpen(false)}>
                <Text style={styles.crimsonBtnText}>Done</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* Mission Preview Bottom Sheet */}
        <Modal visible={missionPreviewOpen} transparent animationType="slide" onRequestClose={() => setMissionPreviewOpen(false)}>
          <View style={styles.sheetBackdrop}>
            <View style={styles.bottomSheet}>
              <View style={styles.missionTagPill}>
                <Text style={{ color: theme.textPrimary, fontSize: 12, fontWeight: '800' }}>{activeMissionObj.label}</Text>
              </View>
              <Text style={styles.sheetTitle}>{activeMissionObj.desc}</Text>
              <TouchableOpacity style={styles.crimsonBtn} onPress={() => setMissionPreviewOpen(false)}>
                <Text style={styles.crimsonBtnText}>Select {activeMissionObj.label}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* Friendly Overlay Permission 1/1 Modal */}
        <Modal visible={overlayPermOpen} transparent animationType="fade" onRequestClose={() => setOverlayPermOpen(false)}>
          <View style={styles.sheetBackdrop}>
            <View style={styles.bottomSheet}>
              <Text style={{ color: '#38BDF8', fontSize: 12, fontWeight: '800', textAlign: 'center' }}>
                Permission 1 / 1
              </Text>
              <Text style={styles.sheetTitle}>Dismiss alarm without unlocking</Text>
              <Text style={{ color: theme.textMuted, fontSize: 13, textAlign: 'center' }}>
                Please allow Display over other apps permission so your alarm pops up reliably.
              </Text>
              <TouchableOpacity
                style={styles.crimsonBtn}
                onPress={() => {
                  blockerEngine.openOverlaySettings();
                  void finalizeCreate();
                }}
              >
                <Text style={styles.crimsonBtnText}>Go to setting</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.bg },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 10,
  },
  iconBtn: { padding: 6 },
  progressRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12 },
  progressTrack: { flex: 1, height: 4, borderRadius: 2, backgroundColor: theme.cardBorder, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#F43F5E' },
  progressTxt: { color: theme.textSecondary, fontSize: 12, fontWeight: '800' },
  centerStage: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 22, gap: 24 },
  scrollStage: { paddingHorizontal: 20, paddingVertical: 18, gap: 16 },
  heroTitle: { color: theme.textPrimary, fontSize: 25, fontWeight: '900', textAlign: 'center', lineHeight: 33 },
  stepTitle: { color: theme.textPrimary, fontSize: 22, fontWeight: '900', textAlign: 'center' },
  compareRow: { flexDirection: 'row', gap: 12, width: '100%' },
  compareCardDim: {
    flex: 1,
    backgroundColor: theme.surfaceElevated,
    borderRadius: 24,
    padding: 14,
    gap: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
  },
  compareCardHero: {
    flex: 1,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 14,
    gap: 14,
    borderWidth: 1.5,
    borderColor: '#F43F5E',
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  compareHeaderDim: { color: theme.textSecondary, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  compareHeaderHero: { color: '#F43F5E', fontSize: 13, fontWeight: '900', textAlign: 'center' },
  compareTimeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  compareTimeDim: { color: theme.textPrimary, fontSize: 22, fontWeight: '700' },
  compareTimeHero: { color: theme.textPrimary, fontSize: 24, fontWeight: '900' },
  compareHeroSub: { color: theme.textSecondary, fontSize: 11.5, lineHeight: 16, marginTop: 8 },
  mockSwitchGreen: { width: 38, height: 22, borderRadius: 11, backgroundColor: '#22C55E', padding: 2, alignItems: 'flex-end' },
  mockSwitchCrimson: { width: 38, height: 22, borderRadius: 11, backgroundColor: '#F43F5E', padding: 2, alignItems: 'flex-end' },
  mockKnob: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#FFF' },
  ensureCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    width: '100%',
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  ensureTitle: { color: theme.textPrimary, fontSize: 14, fontWeight: '800' },
  ensureSub: { color: theme.textSecondary, fontSize: 11.5 },
  allowTxt: { color: theme.info, fontSize: 13, fontWeight: '900' },
  catHeading: { color: theme.textPrimary, fontSize: 16, fontWeight: '900' },
  wallCard: {
    width: 122,
    height: 205,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: theme.glassSurface ?? theme.card,
    borderWidth: 2,
    borderColor: 'transparent',
    position: 'relative',
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  wallCardActive: { borderColor: '#F43F5E' },
  wallImg: { width: '100%', height: '100%' },
  wallFooter: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
    padding: 8,
  },
  wallLabel: { color: '#FFF', fontSize: 11.5, fontWeight: '800' },
  simpleWallCard: {
    flex: 1,
    height: 92,
    borderRadius: 24,
    justifyContent: 'flex-end',
    padding: 10,
    borderWidth: 2,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
  },
  soundCatChip: {
    backgroundColor: theme.surface,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  soundCatChipActive: { backgroundColor: theme.textPrimary },
  soundCatText: { color: theme.textSecondary, fontSize: 12.5, fontWeight: '800' },
  soundListCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    gap: 14,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  soundRadioRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  soundName: { color: theme.textPrimary, fontSize: 14.5, fontWeight: '800' },
  soundDesc: { color: theme.textSecondary, fontSize: 11.5, marginTop: 1 },
  volumeRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 20,
    padding: 14,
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
  missionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 20,
    padding: 14,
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
  missionCardActive: { borderColor: '#F43F5E', backgroundColor: 'rgba(244, 63, 94, 0.08)' },
  missionIconBox: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  missionTitle: { flex: 1, color: theme.textPrimary, fontSize: 15, fontWeight: '800' },
  footer: { paddingHorizontal: 22, paddingBottom: 22, paddingTop: 8 },
  crimsonBtn: {
    backgroundColor: '#F43F5E',
    borderRadius: 14,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  crimsonBtnText: { color: '#FFF', fontSize: 16, fontWeight: '900' },
  fullWall: { flex: 1, position: 'relative' },
  fullWallImg: { position: 'absolute', inset: 0, width: '100%', height: '100%' },
  fullWallOverlay: { flex: 1, paddingHorizontal: 20, backgroundColor: 'rgba(0,0,0,0.22)' },
  lockDate: { color: theme.textPrimary, fontSize: 16, fontWeight: '700' },
  lockClock: { color: '#FFF', fontSize: 64, fontWeight: '900' },
  gentlePreviewTxt: { color: '#FFF', fontSize: 13.5, fontWeight: '700', textAlign: 'center' },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(2, 6, 23, 0.85)', justifyContent: 'flex-end' },
  bottomSheet: {
    backgroundColor: theme.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 14,
    borderTopWidth: 1,
    borderColor: theme.cardBorder,
  },
  sheetTitle: { color: theme.textPrimary, fontSize: 19, fontWeight: '900', textAlign: 'center' },
  sheetCard: { backgroundColor: theme.bg, borderRadius: 24, padding: 14, gap: 10 },
  sheetRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  volPill: {
    flex: 1,
    backgroundColor: theme.surfaceElevated,
    borderRadius: 999,
    paddingVertical: 8,
    alignItems: 'center',
  },
  volPillActive: { backgroundColor: theme.primary },
  volPillText: { color: theme.textSecondary, fontSize: 12, fontWeight: '800' },
  previewAudioRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  missionTagPill: {
    alignSelf: 'center',
    backgroundColor: theme.cardBorder,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 5,
  },
});
