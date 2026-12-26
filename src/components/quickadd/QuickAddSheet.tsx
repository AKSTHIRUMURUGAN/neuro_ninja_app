import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { NinjaMascotStage, type NinjaStageMode } from '../voice/NinjaMascotStage';
import { CozyIcon } from '../ui/CozyIcon';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { usePersonalityLanguage } from '../../context/language-context';
import { useQuickAdd } from '../../context/quickadd-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import type { NinjaThemeTokens } from '../../constants/theme';
import {
  cycleQuickAddItemType,
  parseQuickAddInput,
  QUICK_ADD_TYPE_META,
  type QuickAddHabitMatchCandidate,
  type QuickAddItemType,
  type QuickAddParsedItem,
} from '../../services/quickadd/quick-add-parser';
import {
  executeQuickAddBatch,
  undoQuickAddBatch,
} from '../../services/quickadd/quick-add-executor';
import { getHabits } from '../../services/habits/habit-service';
import { voiceService } from '../../services/voice/voice-service';

type QuickAddMascotState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'parsed'
  | 'confused'
  | 'saved'
  | 'error'
  | 'mic_denied';

const ROTATING_PLACEHOLDERS = [
  'Type or speak... gym 6am, coffee 50rs',
  'Try: drank water, call amma 7pm',
  'Try: meditate, paid 120rs lunch',
];

const EXAMPLE_CHIPS = ['Gym 6am', 'Drank water', 'Paid 100rs', 'Call amma'];

export function QuickAddSheet() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { language, tPersona } = usePersonalityLanguage();
  const { showToast } = useNinjaAlert();
  const { visible, launchMode, viaMascot, closeQuickAdd, flashDojoBubble } = useQuickAdd();

  const [text, setText] = useState('');
  const [items, setItems] = useState<QuickAddParsedItem[]>([]);
  const [habitCandidates, setHabitCandidates] = useState<QuickAddHabitMatchCandidate[]>([]);
  const [mascotState, setMascotState] = useState<QuickAddMascotState>('idle');
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [micPulse] = useState(() => new Animated.Value(1));
  const [flyAnim] = useState(() => new Animated.Value(0));
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listeningActiveRef = useRef(false);
  const latestPartialRef = useRef('');

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduceMotion)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!visible) return;
    const t = setInterval(() => {
      setPlaceholderIdx((i) => (i + 1) % ROTATING_PLACEHOLDERS.length);
    }, 3000);
    return () => clearInterval(t);
  }, [visible]);

  useEffect(() => {
    if (mascotState !== 'listening' || reduceMotion) {
      micPulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(micPulse, {
          toValue: 1.24,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.timing(micPulse, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [mascotState, reduceMotion, micPulse]);

  const applyParsedText = useCallback(
    (nextText: string, preserveListening = false) => {
      setText(nextText);
      if (!nextText.trim()) {
        setItems([]);
        if (!preserveListening) {
          setMascotState('idle');
        }
        return;
      }
      const parsed = parseQuickAddInput(nextText, habitCandidates);
      setItems(parsed);
      if (!preserveListening) {
        const hasConfused = parsed.some((p) => p.confused);
        setMascotState(hasConfused ? 'confused' : parsed.length > 0 ? 'parsed' : 'idle');
      }
    },
    [habitCandidates]
  );

  const stopListening = useCallback(async () => {
    listeningActiveRef.current = false;
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    try {
      await voiceService.stopListening();
    } catch {
      // ignore
    }
  }, []);

  const startVoiceCapture = useCallback(async () => {
    if (listeningActiveRef.current) {
      await stopListening();
      setMascotState(items.length > 0 ? 'parsed' : 'idle');
      return;
    }

    listeningActiveRef.current = true;
    latestPartialRef.current = '';
    setMascotState('listening');

    const resetSilenceTimer = (delayMs = 7000) => {
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = setTimeout(() => {
        if (listeningActiveRef.current) {
          void voiceService.stopListening().catch(() => {});
        }
      }, delayMs);
    };

    resetSilenceTimer(7000);

    try {
      const locale = language === 'ta' || language === 'tanglish' ? 'ta-IN' : 'en-IN';
      const result = await voiceService.startListening({
        lang: locale,
        allowCloudFallback: false,
        onPartial: (partial) => {
          if (!listeningActiveRef.current) return;
          latestPartialRef.current = partial;
          applyParsedText(partial, true);
          resetSilenceTimer(3500);
        },
      });

      listeningActiveRef.current = false;
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }

      const finalStr = (result?.text || latestPartialRef.current || '').trim();
      if (!finalStr) {
        setMascotState('error');
        return;
      }

      setMascotState('thinking');
      applyParsedText(finalStr, false);
    } catch (err: any) {
      listeningActiveRef.current = false;
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      const fallbackPartial = latestPartialRef.current.trim();
      if (fallbackPartial) {
        setMascotState('thinking');
        applyParsedText(fallbackPartial, false);
        return;
      }
      const msg = String(err?.message || '').toLowerCase();
      if (msg.includes('permission') || msg.includes('denied')) {
        setMascotState('mic_denied');
      } else {
        setMascotState('error');
      }
    }
  }, [applyParsedText, items.length, language, stopListening]);

  const handleModalShow = useCallback(() => {
    setText('');
    setItems([]);
    setIsSaving(false);
    flyAnim.setValue(0);

    void getHabits()
      .then((rows) =>
        setHabitCandidates(rows.map((h) => ({ id: h.id, title: h.title })))
      )
      .catch(() => {});

    if (launchMode === 'voice') {
      void startVoiceCapture();
    } else {
      setMascotState('idle');
      setTimeout(() => {
        inputRef.current?.focus();
      }, 120);
    }
  }, [flyAnim, launchMode, startVoiceCapture]);

  const handleClose = useCallback(() => {
    void stopListening();
    closeQuickAdd();
  }, [closeQuickAdd, stopListening]);

  const handleCycleType = (itemId: string) => {
    void Haptics.selectionAsync();
    setItems((prev) =>
      prev.map((it) => (it.id === itemId ? cycleQuickAddItemType(it) : it))
    );
  };

  const handleResolveConfused = (itemId: string, chosenType: QuickAddItemType) => {
    void Haptics.selectionAsync();
    const meta = QUICK_ADD_TYPE_META[chosenType];
    setItems((prev) =>
      prev.map((it) =>
        it.id === itemId
          ? { ...it, type: chosenType, clayIcon: meta.clayIcon, confused: false }
          : it
      )
    );
    setMascotState('parsed');
  };

  const handleRemoveItem = (itemId: string) => {
    void Haptics.selectionAsync();
    setItems((prev) => prev.filter((it) => it.id !== itemId));
  };

  const handleSave = async () => {
    if (items.length === 0 || isSaving) return;
    setIsSaving(true);
    await stopListening();
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    try {
      const result = await executeQuickAddBatch(items, viaMascot);
      setMascotState('saved');

      const savedLine = tPersona('mascot.quickadd.saved', {
        count: result.savedCount,
        module: result.primaryModuleName,
      });

      if (!reduceMotion) {
        await new Promise<void>((resolve) => {
          Animated.timing(flyAnim, {
            toValue: 1,
            duration: 300 + Math.min(4, items.length) * 80,
            useNativeDriver: true,
          }).start(() => resolve());
        });
      }

      closeQuickAdd();
      flashDojoBubble(savedLine, 4000);

      showToast({
        title: `Added ${result.savedCount} ${result.savedCount === 1 ? 'thing' : 'things'}${result.xpAwarded ? ' (+5 XP)' : ''}`,
        message: tPersona('toast.undo_saved', { count: result.savedCount }),
        type: 'success',
        icon: 'check-circle',
        duration: 5000,
        actionLabel: 'Undo',
        onAction: () => {
          void undoQuickAddBatch(result.undoEntries);
        },
      });
    } catch {
      setMascotState('error');
    } finally {
      setIsSaving(false);
    }
  };

  const stageMode: NinjaStageMode = useMemo(() => {
    switch (mascotState) {
      case 'listening':
        return 'listening';
      case 'thinking':
      case 'confused':
        return 'thinking';
      case 'parsed':
        return 'speaking';
      case 'saved':
        return 'celebrate';
      default:
        return 'idle';
    }
  }, [mascotState]);

  const bubbleText = useMemo(() => {
    switch (mascotState) {
      case 'listening':
        return tPersona('mascot.quickadd.listening');
      case 'thinking':
        return tPersona('mascot.quickadd.thinking');
      case 'confused':
        return tPersona('mascot.quickadd.confused');
      case 'parsed': {
        const summary = items
          .slice(0, 3)
          .map((i) => `${i.title} (${QUICK_ADD_TYPE_META[i.type].label.toLowerCase()})`)
          .join(', ');
        return `${items.length} ${items.length === 1 ? 'thing' : 'things'} ready. ${summary}`;
      }
      case 'saved':
        return tPersona('mascot.quickadd.saved', {
          count: items.length,
          module: items[0] ? QUICK_ADD_TYPE_META[items[0].type].label : 'Dojo',
        });
      case 'error':
        return tPersona('mascot.quickadd.error');
      case 'mic_denied':
        return tPersona('mascot.quickadd.mic_denied');
      default:
        return tPersona('mascot.quickadd.open');
    }
  }, [mascotState, items, tPersona]);

  const saveLabel =
    items.length === 1
      ? 'Add 1 thing'
      : items.length > 1
        ? `Add ${items.length} things`
        : 'Add 1 thing';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onShow={handleModalShow}
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.backdrop}
      >
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={handleClose}
        />

        <View style={styles.sheet}>
          <View style={styles.mascotHeaderRow}>
            <View style={styles.miniKageWrap}>
              <NinjaMascotStage buddy="kage" mode={stageMode} size={64} />
            </View>
            <View style={styles.speechBubble}>
              <Text style={styles.speechText} numberOfLines={2}>
                {bubbleText}
              </Text>
              {mascotState === 'mic_denied' && (
                <TouchableOpacity
                  onPress={() => void Linking.openSettings()}
                  style={styles.allowMicBtn}
                >
                  <Text style={styles.allowMicText}>Allow Mic</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          <View style={styles.inputRow}>
            <TextInput
              ref={inputRef}
              value={text}
              onChangeText={(val) => applyParsedText(val, false)}
              placeholder={ROTATING_PLACEHOLDERS[placeholderIdx]}
              placeholderTextColor={theme.textMuted}
              style={styles.textInput}
              returnKeyType="done"
              onSubmitEditing={() => void handleSave()}
            />

            <View style={styles.micWrap}>
              {mascotState === 'listening' && (
                <Animated.View
                  style={[
                    styles.micPulseRing,
                    { transform: [{ scale: micPulse }] },
                  ]}
                />
              )}
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => void startVoiceCapture()}
                accessibilityLabel={mascotState === 'listening' ? 'Stop listening' : 'Speak to add'}
                style={[
                  styles.micBtn,
                  mascotState === 'listening' && { backgroundColor: theme.primary },
                ]}
              >
                <Ionicons
                  name={mascotState === 'listening' ? 'stop' : 'mic'}
                  size={22}
                  color={mascotState === 'listening' ? theme.primaryText : theme.primary}
                />
              </TouchableOpacity>
            </View>
          </View>

          {text.trim().length === 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.exampleRow}
            >
              {EXAMPLE_CHIPS.map((ex) => (
                <TouchableOpacity
                  key={ex}
                  style={styles.exampleChip}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    applyParsedText(ex, false);
                  }}
                >
                  <Text style={styles.exampleChipText}>{ex}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}

          {items.length > 0 && (
            <ScrollView
              style={styles.previewScroll}
              contentContainerStyle={styles.previewList}
              showsVerticalScrollIndicator={false}
            >
              {items.map((item, idx) => {
                const typeMeta = QUICK_ADD_TYPE_META[item.type];
                const arcTranslateY = flyAnim.interpolate({
                  inputRange: [0, 0.5, 1],
                  outputRange: [0, -28 - idx * 6, -90],
                });
                const arcOpacity = flyAnim.interpolate({
                  inputRange: [0, 0.7, 1],
                  outputRange: [1, 0.7, 0],
                });

                return (
                  <Animated.View
                    key={item.id}
                    style={[
                      styles.previewChipCard,
                      {
                        transform: [{ translateY: arcTranslateY }],
                        opacity: arcOpacity,
                      },
                    ]}
                  >
                    <CozyIcon name={item.clayIcon} size={32} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.previewTitle} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <View style={styles.previewMetaRow}>
                        {item.confused && item.candidateTypes ? (
                          <View style={{ flexDirection: 'row', gap: 6 }}>
                            {item.candidateTypes.map((cand) => (
                              <TouchableOpacity
                                key={cand}
                                onPress={() => handleResolveConfused(item.id, cand)}
                                style={styles.disambigChip}
                              >
                                <Text style={styles.disambigText}>
                                  {QUICK_ADD_TYPE_META[cand].label}
                                </Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                        ) : (
                          <TouchableOpacity
                            onPress={() => handleCycleType(item.id)}
                            style={styles.typeChip}
                          >
                            <Text style={styles.typeChipText}>{typeMeta.label}</Text>
                          </TouchableOpacity>
                        )}
                        {item.amount !== undefined && item.type === 'expense' && (
                          <Text style={styles.detailMeta}>Rs {item.amount}</Text>
                        )}
                        {item.dueLabel && (
                          <Text style={styles.detailMeta}>{item.dueLabel}</Text>
                        )}
                        {item.waterMl && item.type === 'water' && (
                          <Text style={styles.detailMeta}>{item.waterMl}ml</Text>
                        )}
                      </View>
                    </View>
                    <TouchableOpacity
                      onPress={() => handleRemoveItem(item.id)}
                      hitSlop={8}
                      style={styles.removeBtn}
                    >
                      <Ionicons name="close" size={16} color={theme.textMuted} />
                    </TouchableOpacity>
                  </Animated.View>
                );
              })}
            </ScrollView>
          )}

          <TouchableOpacity
            activeOpacity={0.85}
            disabled={items.length === 0 || isSaving}
            onPress={() => void handleSave()}
            style={[
              styles.saveBtn,
              (items.length === 0 || isSaving) && styles.saveBtnDisabled,
            ]}
          >
            <Text style={styles.saveBtnText}>{saveLabel}</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: 'rgba(0,0,0,0.42)',
    },
    sheet: {
      backgroundColor: theme.surface,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      paddingHorizontal: 18,
      paddingBottom: 26,
      paddingTop: 14,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
    },
    mascotHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginBottom: 14,
    },
    miniKageWrap: {
      marginTop: -38,
      width: 64,
      height: 64,
      alignItems: 'center',
      justifyContent: 'center',
    },
    speechBubble: {
      flex: 1,
      backgroundColor: `${theme.primary}14`,
      borderRadius: 16,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderWidth: 1,
      borderColor: `${theme.primary}30`,
    },
    speechText: {
      fontSize: 13.5,
      fontWeight: '700',
      color: theme.textPrimary,
      lineHeight: 18,
    },
    allowMicBtn: {
      marginTop: 6,
      alignSelf: 'flex-start',
      backgroundColor: theme.primary,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 10,
    },
    allowMicText: {
      fontSize: 11,
      fontWeight: '800',
      color: theme.primaryText,
    },
    inputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.bg,
      borderRadius: 22,
      borderWidth: 1.5,
      borderColor: theme.cardBorder,
      paddingLeft: 16,
      paddingRight: 6,
      height: 58,
      gap: 8,
    },
    textInput: {
      flex: 1,
      fontSize: 15,
      fontWeight: '600',
      color: theme.textPrimary,
    },
    micWrap: {
      width: 48,
      height: 48,
      alignItems: 'center',
      justifyContent: 'center',
    },
    micPulseRing: {
      position: 'absolute',
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: `${theme.primary}35`,
    },
    micBtn: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: `${theme.primary}1A`,
      alignItems: 'center',
      justifyContent: 'center',
    },
    exampleRow: {
      gap: 8,
      paddingVertical: 12,
    },
    exampleChip: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: `${theme.primary}14`,
      borderWidth: 1,
      borderColor: `${theme.primary}28`,
    },
    exampleChipText: {
      fontSize: 12.5,
      fontWeight: '700',
      color: theme.textPrimary,
    },
    previewScroll: {
      maxHeight: 200,
      marginTop: 12,
    },
    previewList: {
      gap: 8,
      paddingBottom: 6,
    },
    previewChipCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: theme.bg,
      borderRadius: 18,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    previewTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: theme.textPrimary,
    },
    previewMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 4,
    },
    typeChip: {
      paddingHorizontal: 9,
      paddingVertical: 2,
      borderRadius: 999,
      backgroundColor: `${theme.primary}20`,
    },
    typeChipText: {
      fontSize: 11,
      fontWeight: '800',
      color: theme.primary,
    },
    disambigChip: {
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: 999,
      backgroundColor: `${theme.accent}22`,
      borderWidth: 1,
      borderColor: theme.accent,
    },
    disambigText: {
      fontSize: 11,
      fontWeight: '800',
      color: theme.textPrimary,
    },
    detailMeta: {
      fontSize: 11.5,
      fontWeight: '700',
      color: theme.textSecondary,
    },
    removeBtn: {
      width: 28,
      height: 28,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    saveBtn: {
      height: 56,
      borderRadius: 999,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 14,
    },
    saveBtnDisabled: {
      opacity: 0.45,
    },
    saveBtnText: {
      fontSize: 16,
      fontWeight: '800',
      color: theme.primaryText,
    },
  });
