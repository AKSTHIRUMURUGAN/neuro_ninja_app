import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Switch,
  Modal,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import {
  ALARM_SOUNDS,
  addOrUpdateAlarm,
  canScheduleExactAlarms,
  computeNextAlarmDate,
  findConflictingAlarm,
  getAlarmById,
  hashMissionCode,
  openExactAlarmSettings,
  previewSound,
  stopPreviewSound,
  type AlarmMissionConfig,
  type MissionType,
} from '../../services/alarms/alarm-engine';
import { WheelTimePicker } from '../../components/alarms/WheelTimePicker';
import { OfflineQrCard } from '../../components/alarms/OfflineQrCard';
import { CozyCustomChipPicker, CozyDurationPicker } from '../../components/ui/custom-inputs';
import { getAllRoutines, type RoutineDefinition } from '../../services/routines/routine-engine';
import { getHabits, type HabitItemV2 } from '../../services/habits/habit-service';
import { MathMission } from '../../components/alarms/math-mission';
import { MemoryMission } from '../../components/alarms/memory-mission';
import {
  setAlarmStudioSelection,
  subscribeAlarmStudioSelection,
} from '../../components/alarms/alarm-studio-draft';
import { AlarmRingPreviewModal } from '../../components/alarms/AlarmRingPreviewModal';
import { TypingMission } from '../../components/alarms/typing-mission';
import { ShakeMission } from '../../components/alarms/shake-mission';
import { MovementMission } from '../../components/alarms/movement-mission';
import { QRMission } from '../../components/alarms/qr-mission';
import { PhotoMission } from '../../components/alarms/photo-mission';
import { MissionWatchCarousel } from '../../components/alarms/MissionWatchCarousel';
import { getAlarmWallpaper } from '../../components/alarms/alarm-wallpapers';
import { useNinja } from '../../context/ninja-context';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const MISSION_CATALOG: {
  type: MissionType;
  title: string;
  desc: string;
  requirement: string;
  icon: string;
  color: string;
}[] = [
  {
    type: 'math',
    title: 'Math Sprint',
    desc: 'Solve arithmetic equations to activate prefrontal cortex',
    requirement: 'No sensor needed',
    icon: 'calculator-outline',
    color: '#00E699',
  },
  {
    type: 'memory',
    title: 'Memory Pattern',
    desc: 'Reproduce glowing tile sequences accurately',
    requirement: 'No sensor needed',
    icon: 'grid-outline',
    color: '#818CF8',
  },
  {
    type: 'typing',
    title: 'Mindful Typing',
    desc: 'Type an intentional morning affirmation phrase',
    requirement: 'Keyboard input',
    icon: 'create-outline',
    color: '#06B6D4',
  },
  {
    type: 'shake',
    title: 'Kinetic Shake',
    desc: 'Vigorously shake phone with calibrated motion counter',
    requirement: 'Accelerometer + tap fallback',
    icon: 'barbell-outline',
    color: '#F59E0B',
  },
  {
    type: 'movement',
    title: 'Walk Steps',
    desc: 'Take physical steps out of bed to confirm alertness',
    requirement: 'Motion step sensor + fallback',
    icon: 'walk-outline',
    color: '#10B981',
  },
  {
    type: 'qr',
    title: 'QR / Barcode Scan',
    desc: 'Scan a registered bathroom/kitchen code to dismiss',
    requirement: 'Camera permission',
    icon: 'qr-code-outline',
    color: '#EC4899',
  },
  {
    type: 'photo',
    title: 'Location Photo',
    desc: 'Snap your pre-selected room spot (on-device only)',
    requirement: 'Camera permission (local only)',
    icon: 'camera-outline',
    color: '#38BDF8',
  },
];

export default function CreateAlarmScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const { notifyLifeOSChanged } = useNinja();

  const [hour, setHour] = useState(6);
  const [minute, setMinute] = useState(30);
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [label, setLabel] = useState('Morning Ninja Mission');
  const [soundId, setSoundId] = useState<string>('zen_bell');
  const [wallpaperId, setWallpaperId] = useState<string>('morning_forest');
  const [vibrate, setVibrate] = useState(true);
  const [mission, setMission] = useState<MissionType>('math');
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [config, setConfig] = useState<AlarmMissionConfig>({
    questionCount: 3,
    memoryLength: 4,
    memoryMode: 'sequence',
    typingPhrase: 'Discipline creates freedom',
    targetShakes: 20,
    shakeSensitivity: 'medium',
    targetSteps: 15,
  });
  const [snoozeLimit, setSnoozeLimit] = useState(3);
  const [snoozeInterval, setSnoozeInterval] = useState(5);
  const [wakeCheckEnabled, setWakeCheckEnabled] = useState(true);
  const [wakeCheckDelay, setWakeCheckDelay] = useState(3);
  const [linkedRoutineId, setLinkedRoutineId] = useState<string | null>(null);
  const [linkedHabitId, setLinkedHabitId] = useState<string | null>(null);
  const [routines, setRoutines] = useState<RoutineDefinition[]>([]);
  const [habits, setHabits] = useState<HabitItemV2[]>([]);
  const [exactOk, setExactOk] = useState(true);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [ringPreviewOpen, setRingPreviewOpen] = useState(false);
  const [generatedQrCode, setGeneratedQrCode] = useState<string | null>(null);

  useEffect(() => {
    return subscribeAlarmStudioSelection((sel) => {
      setWallpaperId(sel.wallpaperId);
      setSoundId(sel.soundId);
    });
  }, []);

  useEffect(() => {
    void canScheduleExactAlarms().then(setExactOk);
    void getAllRoutines().then(setRoutines);
    void getHabits().then(setHabits);
    if (params.id) {
      void getAlarmById(params.id).then((existing) => {
        if (!existing) return;
        const [h, m] = existing.time.split(':').map(Number);
        setHour(h);
        setMinute(m);
        setDays(existing.days);
        setLabel(existing.label);
        setSoundId(existing.soundId);
        if (existing.wallpaperId) setWallpaperId(existing.wallpaperId);
        setVibrate(existing.vibrate);
        setMission(existing.mission);
        setDifficulty(existing.difficulty);
        setConfig((prev) => ({ ...prev, ...existing.missionConfig }));
        setSnoozeLimit(existing.snoozeLimit);
        setSnoozeInterval(existing.snoozeIntervalMinutes);
        setWakeCheckEnabled(existing.wakeCheckEnabled);
        setWakeCheckDelay(existing.wakeCheckDelayMinutes || 3);
        setLinkedRoutineId(existing.linkedRoutineId ?? null);
        setLinkedHabitId(existing.linkedHabitId ?? null);
      });
    }
    return () => stopPreviewSound();
  }, [params.id]);

  const toggleDay = (d: number) => {
    setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort()));
  };

  const handleSave = async () => {
    stopPreviewSound();
    const hhmm = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    const conflict = await findConflictingAlarm(hhmm, days, params.id);
    if (conflict) {
      Alert.alert(
        'Same Time Alarm Exists',
        `An alarm ("${conflict.label}") is already scheduled for ${hhmm} on overlapping days. Pick a different time or edit the existing alarm.`
      );
      return;
    }
    await addOrUpdateAlarm({
      id: params.id,
      label: label.trim() || 'Ninja Alarm',
      time: hhmm,
      days,
      isEnabled: true,
      mission,
      missionConfig: { ...config, difficulty },
      difficulty,
      soundId,
      wallpaperId,
      vibrate,
      snoozeLimit,
      snoozeIntervalMinutes: snoozeInterval,
      wakeCheckEnabled,
      wakeCheckDelayMinutes: wakeCheckDelay,
      linkedRoutineId,
      linkedHabitId,
    });
    notifyLifeOSChanged();
    router.back();
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="close" size={24} color={theme.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{params.id ? 'Edit Alarm' : 'New Mission Alarm'}</Text>
        <TouchableOpacity onPress={() => void handleSave()} style={styles.saveBtn}>
          <Text style={styles.saveBtnText}>Save</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Step 1: Time & Repeat */}
        <View style={styles.card}>
          <Text style={styles.stepTag}>1. TIME & REPEAT SCHEDULE</Text>
          <WheelTimePicker
            hour24={hour}
            minute={minute}
            onChange={(nextH, nextM) => {
              setHour(nextH);
              setMinute(nextM);
            }}
          />
          {(() => {
            const nextDate = computeNextAlarmDate(hour, minute, days);
            const diffMin = Math.max(1, Math.round((nextDate.getTime() - Date.now()) / 60000));
            const hrs = Math.floor(diffMin / 60);
            const mins = diffMin % 60;
            return (
              <Text style={{ color: '#10B981', fontSize: 12, fontWeight: '800', textAlign: 'center', marginTop: 8 }}>
                Rings in {hrs > 0 ? `${hrs} hr ` : ''}{mins} min
              </Text>
            );
          })()}

          <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center', marginTop: 10 }}>
            {[
              { label: 'Once', d: [] as number[] },
              { label: 'Every Day', d: [0, 1, 2, 3, 4, 5, 6] },
              { label: 'Weekdays', d: [1, 2, 3, 4, 5] },
              { label: 'Weekends', d: [0, 6] },
            ].map((preset) => (
              <TouchableOpacity
                key={preset.label}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 8,
                  backgroundColor: theme.glassChipBg,
                  borderWidth: 1,
                  borderColor: theme.cardBorder,
                }}
                onPress={() => setDays(preset.d)}
              >
                <Text style={{ color: theme.textSecondary, fontSize: 11, fontWeight: '700' }}>{preset.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.daysRow}>
            {DAY_LABELS.map((dLabel, idx) => {
              const active = days.includes(idx);
              return (
                <TouchableOpacity
                  key={dLabel}
                  onPress={() => toggleDay(idx)}
                  style={[styles.dayChip, active && styles.dayChipActive]}
                >
                  <Text style={[styles.dayChipText, active && styles.dayChipTextActive]}>
                    {dLabel[0]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Step 2: Label & Sound */}
        <View style={styles.card}>
          <Text style={styles.stepTag}>2. LABEL & AUDIO STREAM</Text>
          <TextInput
            style={styles.input}
            value={label}
            onChangeText={setLabel}
            placeholder="Alarm label..."
            placeholderTextColor={theme.textMuted}
          />
          {(() => {
            const activeSound = ALARM_SOUNDS.find((s) => s.id === soundId) || ALARM_SOUNDS[0];
            const activeWallpaper = getAlarmWallpaper(wallpaperId);
            return (
              <View style={{ gap: 10, marginTop: 8 }}>
                {/* Selected Alarm Sound Card -> /alarms/sounds */}
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => {
                    setAlarmStudioSelection({ wallpaperId, soundId });
                    router.push('/alarms/sounds' as any);
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    padding: 12,
                    borderRadius: 14,
                    backgroundColor: theme.glassChipBg,
                    borderWidth: 1,
                    borderColor: theme.cardBorder,
                  }}
                >
                  <TouchableOpacity
                    onPress={(e) => {
                      e.stopPropagation();
                      void previewSound(soundId, false);
                    }}
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 19,
                      backgroundColor: theme.primarySoft,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                    accessibilityLabel={`Preview ${activeSound.name}`}
                  >
                    <Ionicons name="volume-high" size={18} color={theme.primary} />
                  </TouchableOpacity>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: theme.textMuted }}>
                      ALARM SOUND
                    </Text>
                    <Text style={{ fontSize: 14, fontWeight: '800', color: theme.textPrimary }} numberOfLines={1}>
                      {activeSound.name}
                    </Text>
                    <Text style={{ fontSize: 11, color: theme.textSecondary }} numberOfLines={1}>
                      {activeSound.description}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
                </TouchableOpacity>

                {/* Selected Alarm Wallpaper Card -> /alarms/wallpapers */}
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => {
                    setAlarmStudioSelection({ wallpaperId, soundId });
                    router.push('/alarms/wallpapers' as any);
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    padding: 12,
                    borderRadius: 14,
                    backgroundColor: theme.glassChipBg,
                    borderWidth: 1,
                    borderColor: theme.cardBorder,
                  }}
                >
                  <View
                    style={{
                      width: 36,
                      height: 48,
                      borderRadius: 8,
                      overflow: 'hidden',
                      backgroundColor: activeWallpaper.bgColor,
                      borderWidth: 1,
                      borderColor: theme.cardBorder,
                    }}
                  >
                    {activeWallpaper.image ? (
                      <Image source={activeWallpaper.image} style={{ width: '100%', height: '100%' }} contentFit="cover" />
                    ) : null}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: theme.textMuted }}>
                      ALARM WALLPAPER
                    </Text>
                    <Text style={{ fontSize: 14, fontWeight: '800', color: theme.textPrimary }} numberOfLines={1}>
                      {activeWallpaper.title}
                    </Text>
                    <Text style={{ fontSize: 11, color: theme.textSecondary }} numberOfLines={1}>
                      ♪ {activeWallpaper.pairedSoundLabel} · {activeWallpaper.category}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setRingPreviewOpen(true)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    paddingVertical: 10,
                    borderRadius: 12,
                    backgroundColor: theme.primarySoft,
                  }}
                >
                  <Ionicons name="play-circle" size={16} color={theme.primary} />
                  <Text style={{ fontSize: 13, fontWeight: '800', color: theme.primary }}>
                    Preview Full Alarm
                  </Text>
                </TouchableOpacity>
              </View>
            );
          })()}
          <View style={styles.switchRow}>
            <Text style={styles.rowLabel}>Vibration Pattern</Text>
            <Switch value={vibrate} onValueChange={setVibrate} thumbColor={vibrate ? theme.primary : theme.textMuted} trackColor={{ false: theme.glassChipBg, true: theme.primarySoft }} />
          </View>
        </View>

        {/* Step 3: Mission Selection (Watch-style Center-Zoom Carousel) */}
        <View style={styles.card}>
          <Text style={styles.stepTag}>3. SELECT WAKE-UP MISSION</Text>
          <MissionWatchCarousel
            missions={MISSION_CATALOG.map((m) => ({
              type: m.type,
              title: m.title,
              desc: m.desc,
              requirement: m.requirement,
              icon: m.icon,
              color: m.color,
              iconFamily: 'ion',
            }))}
            selectedType={mission}
            onSelect={setMission}
          />
        </View>

        {/* Step 4: Mission Configuration & Live Preview */}
        <View style={styles.card}>
          <Text style={styles.stepTag}>4. CONFIGURE & TEST MISSION</Text>

          {mission === 'math' && (
            <View style={{ gap: 10 }}>
              <View style={styles.rowChips}>
                {(['easy', 'medium', 'hard'] as const).map((lvl) => (
                  <TouchableOpacity
                    key={lvl}
                    style={[styles.optionPill, difficulty === lvl && styles.optionPillActive]}
                    onPress={() => setDifficulty(lvl)}
                  >
                    <Text style={[styles.optionPillText, difficulty === lvl && styles.optionPillTextActive]}>
                      {lvl.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={styles.rowChips}>
                {[1, 3, 5].map((cnt) => (
                  <TouchableOpacity
                    key={cnt}
                    style={[styles.optionPill, config.questionCount === cnt && styles.optionPillActive]}
                    onPress={() => setConfig((c) => ({ ...c, questionCount: cnt }))}
                  >
                    <Text style={[styles.optionPillText, config.questionCount === cnt && styles.optionPillTextActive]}>
                      {cnt} {cnt === 1 ? 'Question' : 'Questions'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {mission === 'memory' && (
            <View style={{ gap: 10 }}>
              <View style={styles.rowChips}>
                {(['sequence', 'numbers'] as const).map((mMode) => (
                  <TouchableOpacity
                    key={mMode}
                    style={[styles.optionPill, config.memoryMode === mMode && styles.optionPillActive]}
                    onPress={() => setConfig((c) => ({ ...c, memoryMode: mMode }))}
                  >
                    <Text
                      style={[
                        styles.optionPillText,
                        config.memoryMode === mMode && styles.optionPillTextActive,
                      ]}
                    >
                      {mMode === 'numbers' ? 'Number Order 1-9' : 'Pattern Sequence'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              {config.memoryMode !== 'numbers' && (
                <View style={styles.rowChips}>
                  {[3, 4, 6].map((len) => (
                    <TouchableOpacity
                      key={len}
                      style={[styles.optionPill, config.memoryLength === len && styles.optionPillActive]}
                      onPress={() => setConfig((c) => ({ ...c, memoryLength: len }))}
                    >
                      <Text
                        style={[
                          styles.optionPillText,
                          config.memoryLength === len && styles.optionPillTextActive,
                        ]}
                      >
                        {len}-Tile Sequence
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          )}

          {mission === 'typing' && (
            <TextInput
              style={styles.input}
              value={config.typingPhrase}
              onChangeText={(txt) => setConfig((c) => ({ ...c, typingPhrase: txt }))}
              placeholder="Phrase to type when waking up..."
              placeholderTextColor={theme.textMuted}
            />
          )}

          {mission === 'shake' && (
            <View style={{ gap: 10 }}>
              <View style={styles.rowChips}>
                {[10, 20, 35].map((cnt) => (
                  <TouchableOpacity
                    key={cnt}
                    style={[styles.optionPill, config.targetShakes === cnt && styles.optionPillActive]}
                    onPress={() => setConfig((c) => ({ ...c, targetShakes: cnt }))}
                  >
                    <Text
                      style={[
                        styles.optionPillText,
                        config.targetShakes === cnt && styles.optionPillTextActive,
                      ]}
                    >
                      {cnt} Shakes
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={styles.rowChips}>
                {(['low', 'medium', 'high'] as const).map((sens) => (
                  <TouchableOpacity
                    key={sens}
                    style={[styles.optionPill, config.shakeSensitivity === sens && styles.optionPillActive]}
                    onPress={() => setConfig((c) => ({ ...c, shakeSensitivity: sens }))}
                  >
                    <Text
                      style={[
                        styles.optionPillText,
                        config.shakeSensitivity === sens && styles.optionPillTextActive,
                      ]}
                    >
                      Calibrate: {sens.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {mission === 'movement' && (
            <View style={styles.rowChips}>
              {[10, 20, 40].map((steps) => (
                <TouchableOpacity
                  key={steps}
                  style={[styles.optionPill, config.targetSteps === steps && styles.optionPillActive]}
                  onPress={() => setConfig((c) => ({ ...c, targetSteps: steps }))}
                >
                  <Text style={[styles.optionPillText, config.targetSteps === steps && styles.optionPillTextActive]}>
                    {steps} Steps
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {mission === 'qr' && (
            <View style={{ gap: 10 }}>
              <Text style={styles.infoNote}>
                {config.qrHash
                  ? `Registered QR/Barcode: "${config.qrLabel}"`
                  : 'Tap "Test / Register Station" to scan a household QR, or generate an offline Wake-Up QR below.'}
              </Text>
              <TouchableOpacity
                style={[styles.previewBtn, { backgroundColor: theme.glassChipBg, borderWidth: 1, borderColor: theme.primary }]}
                onPress={() => {
                  const code = `NEURONINJA_WAKE_QR_${Date.now().toString(36).toUpperCase()}`;
                  const hash = hashMissionCode(code);
                  setGeneratedQrCode(code);
                  setConfig((c) => ({ ...c, qrHash: hash, qrLabel: `Wake-Up QR (${code.slice(-5)})` }));
                }}
              >
                <Ionicons name="qr-code" size={18} color="#38BDF8" />
                <Text style={[styles.previewBtnText, { color: '#38BDF8' }]}>Generate Offline Wake-Up QR</Text>
              </TouchableOpacity>
              {generatedQrCode && (
                <OfflineQrCard value={generatedQrCode} label={config.qrLabel} />
              )}
            </View>
          )}

          {mission === 'photo' && (
            <Text style={styles.infoNote}>
              {config.photoSignature
                ? `Reference room photo saved (${config.photoLocationLabel ?? 'Wake spot'}).`
                : 'Tap "Test / Setup Mission" below to capture your local reference spot photo.'}
            </Text>
          )}

          <TouchableOpacity style={styles.previewBtn} onPress={() => setPreviewModalOpen(true)}>
            <Ionicons name="play-circle-outline" size={18} color="#070A11" />
            <Text style={styles.previewBtnText}>
              {mission === 'qr' || mission === 'photo' ? 'Test / Register Station' : 'Preview Mission Live'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Step 5: Snooze, Wake-up Check & Routine/Habit Link */}
        <View style={styles.card}>
          <Text style={styles.stepTag}>5. SNOOZE, WAKE-UP CHECK & LINKS</Text>
          <CozyCustomChipPicker
            value={String(snoozeLimit)}
            options={[
              { value: '0', label: 'No Snooze' },
              { value: '1', label: 'Max 1' },
              { value: '3', label: 'Max 3' },
            ]}
            numeric
            placeholder="Max snoozes (e.g. 2)"
            onChange={(val) => {
              const n = parseInt(val.replace(/\D/g, ''), 10);
              if (Number.isFinite(n)) setSnoozeLimit(Math.max(0, Math.min(20, n)));
            }}
          />

          {snoozeLimit > 0 && (
            <CozyDurationPicker
              valueMinutes={snoozeInterval}
              presets={[5, 10, 15]}
              minMinutes={1}
              maxMinutes={60}
              minutesOnly
              onChange={setSnoozeInterval}
            />
          )}

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowLabel}>Wake-Up Check (+{wakeCheckDelay}m after dismiss)</Text>
              <Text style={styles.infoNote}>Gentle check-in notification to verify you stayed awake.</Text>
            </View>
            <Switch value={wakeCheckEnabled} onValueChange={setWakeCheckEnabled} thumbColor="#10B981" />
          </View>

          {wakeCheckEnabled && (
            <CozyDurationPicker
              valueMinutes={wakeCheckDelay}
              presets={[1, 3, 5, 10]}
              minMinutes={1}
              maxMinutes={60}
              minutesOnly
              onChange={setWakeCheckDelay}
            />
          )}

          {routines.length > 0 && (
            <View style={{ marginTop: 8 }}>
              <Text style={styles.infoNote}>Auto-suggest routine on dismiss:</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    style={[styles.optionPill, !linkedRoutineId && styles.optionPillActive]}
                    onPress={() => setLinkedRoutineId(null)}
                  >
                    <Text style={[styles.optionPillText, !linkedRoutineId && styles.optionPillTextActive]}>
                      None
                    </Text>
                  </TouchableOpacity>
                  {routines.map((r) => (
                    <TouchableOpacity
                      key={r.routineId}
                      style={[styles.optionPill, linkedRoutineId === r.routineId && styles.optionPillActive]}
                      onPress={() => setLinkedRoutineId(r.routineId)}
                    >
                      <Text
                        style={[
                          styles.optionPillText,
                          linkedRoutineId === r.routineId && styles.optionPillTextActive,
                        ]}
                      >
                        {r.title}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>
            </View>
          )}

          {habits.length > 0 && (
            <View style={{ marginTop: 4 }}>
              <Text style={styles.infoNote}>Auto check-in habit on dismiss:</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    style={[styles.optionPill, !linkedHabitId && styles.optionPillActive]}
                    onPress={() => setLinkedHabitId(null)}
                  >
                    <Text style={[styles.optionPillText, !linkedHabitId && styles.optionPillTextActive]}>
                      None
                    </Text>
                  </TouchableOpacity>
                  {habits.map((h) => (
                    <TouchableOpacity
                      key={h.id}
                      style={[styles.optionPill, linkedHabitId === h.id && styles.optionPillActive]}
                      onPress={() => setLinkedHabitId(h.id)}
                    >
                      <Text
                        style={[
                          styles.optionPillText,
                          linkedHabitId === h.id && styles.optionPillTextActive,
                        ]}
                      >
                        {h.title}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>
            </View>
          )}
        </View>

        {/* Step 6 & 7: Emergency Fallback & Permission Check */}
        <View style={styles.card}>
          <Text style={styles.stepTag}>6 & 7. SAFETY & EXACT ALARM STATUS</Text>
          <Text style={styles.infoNote}>
            Every NeuroNinja alarm includes a 3-second Emergency Dismiss fallback so you can always silence an alarm if a sensor fails or in emergencies.
          </Text>
          <View style={styles.permBanner}>
            <Ionicons
              name={exactOk ? 'shield-checkmark' : 'warning-outline'}
              size={18}
              color={exactOk ? '#10B981' : '#F59E0B'}
            />
            <Text style={styles.permText}>
              {exactOk
                ? 'Exact Alarm Clock Permission: Active (Boot & Doze resilient)'
                : 'Exact Alarm permission restricted — tap to grant exact alarm timing.'}
            </Text>
            {!exactOk && (
              <TouchableOpacity onPress={openExactAlarmSettings}>
                <Text style={{ color: '#F59E0B', fontWeight: '800', fontSize: 12 }}>Grant</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </ScrollView>

      {/* Live Mission Preview Modal */}
      <Modal visible={previewModalOpen} animationType="slide" onRequestClose={() => setPreviewModalOpen(false)}>
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.header}>
            <TouchableOpacity onPress={() => setPreviewModalOpen(false)} style={styles.iconBtn}>
              <Ionicons name="close" size={24} color={theme.textPrimary} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Mission Preview</Text>
            <View style={{ width: 40 }} />
          </View>
          <View style={{ flex: 1, justifyContent: 'center' }}>
            {mission === 'math' && (
              <MathMission
                difficulty={difficulty}
                questionCount={config.questionCount}
                onCompleted={() => {
                  setPreviewModalOpen(false);
                  Alert.alert('Preview Passed', 'Math Sprint is calibrated and ready.');
                }}
              />
            )}
            {mission === 'memory' && (
              <MemoryMission
                sequenceLength={config.memoryLength}
                mode={config.memoryMode}
                onCompleted={() => {
                  setPreviewModalOpen(false);
                  Alert.alert('Preview Passed', 'Memory challenge verified.');
                }}
              />
            )}
            {mission === 'typing' && (
              <TypingMission
                phrase={config.typingPhrase}
                onCompleted={() => {
                  setPreviewModalOpen(false);
                  Alert.alert('Preview Passed', 'Typing Commitment verified.');
                }}
              />
            )}
            {mission === 'shake' && (
              <ShakeMission
                targetShakes={config.targetShakes}
                sensitivity={config.shakeSensitivity}
                onCompleted={() => {
                  setPreviewModalOpen(false);
                  Alert.alert('Preview Passed', 'Kinetic Shake sensor verified.');
                }}
              />
            )}
            {mission === 'movement' && (
              <MovementMission
                targetSteps={config.targetSteps}
                onCompleted={() => {
                  setPreviewModalOpen(false);
                  Alert.alert('Preview Passed', 'Movement counter verified.');
                }}
              />
            )}
            {mission === 'qr' && (
              <QRMission
                mode="setup"
                onCodeRegistered={(hash, rawLabel) => {
                  setConfig((c) => ({ ...c, qrHash: hash, qrLabel: rawLabel }));
                }}
                onCompleted={() => {
                  setPreviewModalOpen(false);
                  Alert.alert('QR Station Registered', 'Salted hash stored locally.');
                }}
              />
            )}
            {mission === 'photo' && (
              <PhotoMission
                mode="setup"
                onPhotoRegistered={(uri, locLabel) => {
                  setConfig((c) => ({ ...c, photoSignature: uri, photoLocationLabel: locLabel }));
                }}
                onCompleted={() => {
                  setPreviewModalOpen(false);
                  Alert.alert('Spot Registered', 'Reference photo stored locally.');
                }}
              />
            )}
          </View>
        </SafeAreaView>
      </Modal>
      <AlarmRingPreviewModal
        visible={ringPreviewOpen}
        wallpaperId={wallpaperId}
        soundId={soundId}
        volumePercent={85}
        gentleWakeSeconds={30}
        label={label || 'Morning Wake-Up'}
        onClose={() => setRingPreviewOpen(false)}
      />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  iconBtn: { padding: 6 },
  headerTitle: { fontSize: 18, fontWeight: '800', color: theme.textPrimary },
  saveBtn: {
    backgroundColor: theme.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
  },
  saveBtnText: { color: theme.bg, fontWeight: '900', fontSize: 14 },
  scroll: { padding: 16, gap: 14, paddingBottom: 40 },
  card: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    gap: 12,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  stepTag: { fontSize: 10, fontWeight: '800', color: theme.primary, letterSpacing: 1.4 },
  timePickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    paddingVertical: 8,
  },
  timeCol: { alignItems: 'center', gap: 4 },
  stepArrow: {
    padding: 8,
    borderRadius: 10,
    backgroundColor: theme.cardBorder,
  },
  timeDigit: { fontSize: 44, fontWeight: '900', color: theme.textPrimary, minWidth: 68, textAlign: 'center' },
  timeColon: { fontSize: 40, fontWeight: '900', color: theme.textMuted },
  daysRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  dayChip: {
    flex: 1,
    height: 38,
    borderRadius: 12,
    backgroundColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayChipActive: { backgroundColor: theme.primary },
  dayChipText: { fontSize: 13, fontWeight: '700', color: theme.textSecondary },
  dayChipTextActive: { color: theme.bg },
  input: {
    backgroundColor: theme.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: theme.textPrimary,
    fontSize: 15,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  soundGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  soundChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: theme.cardBorder,
  },
  soundChipActive: { backgroundColor: theme.primary },
  soundText: { color: theme.textSecondary, fontSize: 12, fontWeight: '700' },
  soundTextActive: { color: theme.bg },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rowLabel: { color: theme.textPrimary, fontSize: 14, fontWeight: '700' },
  missionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 22,
    backgroundColor: theme.surfaceElevated,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
  },
  missionTitle: { color: theme.textPrimary, fontSize: 14, fontWeight: '800' },
  missionDesc: { color: theme.textSecondary, fontSize: 11, marginTop: 2 },
  reqTag: { fontSize: 10, fontWeight: '700', marginTop: 3 },
  rowChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  optionPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: theme.cardBorder,
  },
  optionPillActive: { backgroundColor: theme.primary },
  optionPillText: { color: theme.textSecondary, fontSize: 12, fontWeight: '700' },
  optionPillTextActive: { color: theme.bg },
  infoNote: { color: theme.textSecondary, fontSize: 12, lineHeight: 17 },
  previewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 12,
  },
  previewBtnText: { color: theme.bg, fontWeight: '900', fontSize: 14 },
  permBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.surfaceElevated,
    padding: 12,
    borderRadius: 12,
  },
  permText: { flex: 1, color: theme.textSecondary, fontSize: 12 },
});

