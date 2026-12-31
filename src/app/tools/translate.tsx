import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  DeviceEventEmitter,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useNinjaTheme } from '@/context/theme-context';
import {
  getTranslateLanguage,
  TRANSLATE_LANGUAGES,
  type TranslateLangCode,
  type TranslationHistoryItem,
  type VoiceSupportInfo,
} from '@/services/translate/translate-types';
import { TranslateError, translationService } from '@/services/translate/translation-service';

export default function TranslateScreen() {
  const router = useRouter();
  const { theme } = useNinjaTheme();

  const [sourceLang, setSourceLang] = useState<TranslateLangCode>('ta');
  const [targetLang, setTargetLang] = useState<TranslateLangCode>('en');
  const [inputText, setInputText] = useState('');
  const [outputText, setOutputText] = useState('');
  const [showTranslit, setShowTranslit] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [asrOfflineLabel, setAsrOfflineLabel] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [downloadedModels, setDownloadedModels] = useState<TranslateLangCode[]>([]);
  const [downloadingLang, setDownloadingLang] = useState<TranslateLangCode | null>(null);
  const [allowCellular, setAllowCellular] = useState(false);
  const [packsVisible, setPacksVisible] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<'source' | 'target' | null>(null);

  const [voiceSupport, setVoiceSupport] = useState<VoiceSupportInfo>({
    onDeviceAsrAvailable: false,
    ttsStatus: 'unsupported',
  });
  const [history, setHistory] = useState<TranslationHistoryItem[]>([]);
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const refreshModelsAndHistory = useCallback(async () => {
    const [models, items] = await Promise.all([
      translationService.getDownloadedModels(),
      translationService.getHistory(favoritesOnly),
    ]);
    setDownloadedModels(models);
    setHistory(items);
  }, [favoritesOnly]);

  useEffect(() => {
    void (async () => {
      const [savedSrc, savedTgt] = await Promise.all([
        translationService.getPref('source_lang', 'ta'),
        translationService.getPref('target_lang', 'en'),
      ]);
      setSourceLang((savedSrc as TranslateLangCode) || 'ta');
      setTargetLang((savedTgt as TranslateLangCode) || 'en');
      await refreshModelsAndHistory();
    })();
  }, [refreshModelsAndHistory]);

  useEffect(() => {
    void translationService.getVoiceSupport(targetLang).then(setVoiceSupport);
  }, [targetLang]);

  useEffect(() => {
    const partialSub = DeviceEventEmitter.addListener(
      'NinjaTranslateSpeechPartial',
      (e: { text?: string; isTrueOffline?: boolean }) => {
        if (e?.text) setInputText(e.text);
        setAsrOfflineLabel(e?.isTrueOffline ? 'On-device offline ASR' : 'Device ASR (may use network)');
      }
    );
    const finalSub = DeviceEventEmitter.addListener(
      'NinjaTranslateSpeechFinal',
      (e: { text?: string; isTrueOffline?: boolean }) => {
        setIsListening(false);
        if (e?.text) setInputText(e.text);
        setAsrOfflineLabel(e?.isTrueOffline ? 'On-device offline ASR' : 'Device ASR (may use network)');
      }
    );
    const errSub = DeviceEventEmitter.addListener('NinjaTranslateSpeechError', () => {
      setIsListening(false);
    });
    const modelSub = DeviceEventEmitter.addListener('NinjaTranslateModelEvent', () => {
      void refreshModelsAndHistory();
    });
    return () => {
      partialSub.remove();
      finalSub.remove();
      errSub.remove();
      modelSub.remove();
    };
  }, [refreshModelsAndHistory]);

  const sourceInfo = getTranslateLanguage(sourceLang);
  const targetInfo = getTranslateLanguage(targetLang);
  const hasUnsupported = !sourceInfo.mlkitSupported || !targetInfo.mlkitSupported;
  const missingModels = [sourceLang, targetLang].filter(
    (code) => code !== 'en' && getTranslateLanguage(code).mlkitSupported && !downloadedModels.includes(code)
  );
  const isOfflineReady = !hasUnsupported && missingModels.length === 0 && translationService.isNativeAvailable();

  const handleTranslate = useCallback(async () => {
    const clean = inputText.trim();
    if (!clean) return;
    setErrorMsg(null);
    setIsTranslating(true);
    try {
      const result = await translationService.translate(clean, sourceLang, targetLang);
      setOutputText(result);
      await refreshModelsAndHistory();
    } catch (err) {
      if (err instanceof TranslateError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Unable to translate right now.');
      }
    } finally {
      setIsTranslating(false);
    }
  }, [inputText, sourceLang, targetLang, refreshModelsAndHistory]);

  const handleAutoDetect = async () => {
    if (!inputText.trim()) return;
    const detected = await translationService.identifyLanguage(inputText);
    if (detected.code !== 'und') {
      setSourceLang(detected.code);
      await translationService.setPref('source_lang', detected.code);
    }
  };

  const handleSwap = async () => {
    setSourceLang(targetLang);
    setTargetLang(sourceLang);
    setInputText(outputText);
    setOutputText(inputText);
    await Promise.all([
      translationService.setPref('source_lang', targetLang),
      translationService.setPref('target_lang', sourceLang),
    ]);
  };

  const handleDownloadModel = async (lang: TranslateLangCode) => {
    setDownloadingLang(lang);
    setErrorMsg(null);
    try {
      await translationService.downloadModel(lang, 'en', allowCellular);
      await refreshModelsAndHistory();
    } catch (err: any) {
      setErrorMsg(err?.message || `Failed to download ${getTranslateLanguage(lang).label} pack.`);
    } finally {
      setDownloadingLang(null);
    }
  };

  const handleDeleteModel = async (lang: TranslateLangCode) => {
    Alert.alert(
      `Remove ${getTranslateLanguage(lang).label} pack?`,
      'You can download it again later on Wi-Fi.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await translationService.deleteModel(lang);
            await refreshModelsAndHistory();
          },
        },
      ]
    );
  };

  const handleMicToggle = async () => {
    if (isListening) {
      await translationService.stopListening();
      setIsListening(false);
      return;
    }
    setErrorMsg(null);
    try {
      const res = await translationService.startListening(sourceLang);
      setIsListening(true);
      setAsrOfflineLabel(res.isTrueOffline ? 'On-device offline ASR' : 'Device ASR (may use network)');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Microphone voice input unavailable.');
    }
  };

  const handleSpeakOutput = async () => {
    if (!outputText.trim()) return;
    if (voiceSupport.ttsStatus === 'missing_data') {
      Alert.alert(
        'Voice data missing',
        `Install Android ${targetInfo.label} speech voice data to listen offline.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Install', onPress: () => void translationService.openTtsInstallSettings() },
        ]
      );
      return;
    }
    try {
      await translationService.speak(outputText, targetLang);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Text-to-speech unavailable for this language.');
    }
  };

  const translitHint = showTranslit ? translationService.getTransliterationHint(inputText) : '';

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.bg }]}>
      <View style={[styles.header, { borderBottomColor: theme.cardBorder }]}>
        <Pressable onPress={() => router.back()} style={styles.iconBtn}>
          <MaterialCommunityIcons name="arrow-left" size={22} color={theme.textPrimary} />
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={[styles.title, { color: theme.textPrimary }]}>NeuroNinja Translate</Text>
          <Text
            style={[
              styles.statusText,
              {
                color: hasUnsupported
                  ? theme.warning
                  : isOfflineReady
                    ? theme.success
                    : theme.textSecondary,
              },
            ]}
          >
            {hasUnsupported
              ? 'Malayalam: coming soon'
              : isOfflineReady
                ? 'Offline ready'
                : Platform.OS !== 'android'
                  ? 'Android dev build required'
                  : 'Download language pack'}
          </Text>
        </View>
        <Pressable
          onPress={() => setPacksVisible(true)}
          style={[styles.packsChip, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}
        >
          <MaterialCommunityIcons name="download-circle-outline" size={16} color={theme.primary} />
          <Text style={[styles.packsChipText, { color: theme.textPrimary }]}>Packs</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Language selector row */}
        <View style={[styles.langRow, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
          <Pressable style={styles.langBtn} onPress={() => setPickerTarget('source')}>
            <Text style={[styles.langCaption, { color: theme.textMuted }]}>FROM</Text>
            <Text style={[styles.langLabel, { color: theme.textPrimary }]}>
              {sourceInfo.nativeLabel}
            </Text>
          </Pressable>
          <Pressable
            style={[styles.swapBtn, { backgroundColor: theme.surface }]}
            onPress={() => void handleSwap()}
          >
            <MaterialCommunityIcons name="swap-horizontal" size={20} color={theme.primary} />
          </Pressable>
          <Pressable style={styles.langBtn} onPress={() => setPickerTarget('target')}>
            <Text style={[styles.langCaption, { color: theme.textMuted }]}>TO</Text>
            <Text style={[styles.langLabel, { color: theme.textPrimary }]}>
              {targetInfo.nativeLabel}
            </Text>
          </Pressable>
        </View>

        {hasUnsupported && (
          <View style={[styles.banner, { backgroundColor: theme.surface, borderColor: theme.warning }]}>
            <MaterialCommunityIcons name="information-outline" size={18} color={theme.warning} />
            <Text style={[styles.bannerText, { color: theme.textPrimary }]}>
              Malayalam offline translation is not supported by Google ML Kit yet. It is planned as an optional future IndicTrans2 pack.
            </Text>
          </View>
        )}

        {!hasUnsupported && missingModels.length > 0 && translationService.isNativeAvailable() && (
          <View style={[styles.banner, { backgroundColor: theme.surface, borderColor: theme.primary }]}>
            <Text style={[styles.bannerText, { color: theme.textPrimary, flex: 1 }]}>
              Missing offline pack: {missingModels.map((m) => getTranslateLanguage(m).label).join(', ')} (~30 MB each)
            </Text>
            <Pressable
              style={[styles.miniPrimaryBtn, { backgroundColor: theme.primary }]}
              onPress={() => void handleDownloadModel(missingModels[0])}
            >
              {downloadingLang === missingModels[0] ? (
                <ActivityIndicator size="small" color={theme.primaryText} />
              ) : (
                <Text style={[styles.miniPrimaryText, { color: theme.primaryText }]}>Download</Text>
              )}
            </Pressable>
          </View>
        )}

        {/* Input card */}
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
          <TextInput
            value={inputText}
            onChangeText={setInputText}
            placeholder="Type, paste, or speak text..."
            placeholderTextColor={theme.textMuted}
            multiline
            style={[styles.input, { color: theme.textPrimary }]}
          />
          {translitHint ? (
            <Text style={[styles.translitText, { color: theme.textSecondary }]}>
              Phonetic: {translitHint}
            </Text>
          ) : null}
          <View style={styles.cardFooter}>
            <Pressable style={styles.toolBtn} onPress={() => void handleAutoDetect()}>
              <MaterialCommunityIcons name="auto-fix" size={16} color={theme.primary} />
              <Text style={[styles.toolText, { color: theme.primary }]}>Detect</Text>
            </Pressable>
            <Pressable
              style={styles.toolBtn}
              onPress={async () => setInputText(await Clipboard.getStringAsync())}
            >
              <MaterialCommunityIcons name="content-paste" size={16} color={theme.textSecondary} />
              <Text style={[styles.toolText, { color: theme.textSecondary }]}>Paste</Text>
            </Pressable>
            <Pressable style={styles.toolBtn} onPress={() => setShowTranslit((v) => !v)}>
              <MaterialCommunityIcons
                name="alphabetical"
                size={16}
                color={showTranslit ? theme.primary : theme.textSecondary}
              />
              <Text style={[styles.toolText, { color: showTranslit ? theme.primary : theme.textSecondary }]}>
                ABC
              </Text>
            </Pressable>
            <Pressable
              style={[styles.translateBtn, { backgroundColor: theme.primary, opacity: isTranslating ? 0.7 : 1 }]}
              onPress={() => void handleTranslate()}
              disabled={isTranslating || hasUnsupported}
            >
              {isTranslating ? (
                <ActivityIndicator size="small" color={theme.primaryText} />
              ) : (
                <Text style={[styles.translateBtnText, { color: theme.primaryText }]}>Translate</Text>
              )}
            </Pressable>
          </View>
        </View>

        {errorMsg ? (
          <Text style={[styles.errorText, { color: theme.danger }]}>{errorMsg}</Text>
        ) : null}

        {/* Output card */}
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
          <Text style={[styles.outputText, { color: outputText ? theme.textPrimary : theme.textMuted }]}>
            {outputText || 'Translation will appear here.'}
          </Text>
          <View style={styles.cardFooter}>
            <Pressable style={styles.toolBtn} onPress={() => void handleSpeakOutput()}>
              <MaterialCommunityIcons name="volume-high" size={18} color={theme.primary} />
              <Text style={[styles.toolText, { color: theme.primary }]}>Listen</Text>
            </Pressable>
            <Pressable
              style={styles.toolBtn}
              onPress={async () => {
                if (outputText) await Clipboard.setStringAsync(outputText);
              }}
            >
              <MaterialCommunityIcons name="content-copy" size={16} color={theme.textSecondary} />
              <Text style={[styles.toolText, { color: theme.textSecondary }]}>Copy</Text>
            </Pressable>
            <Pressable
              style={styles.toolBtn}
              onPress={() => {
                if (outputText) void Share.share({ message: outputText });
              }}
            >
              <MaterialCommunityIcons name="share-variant" size={16} color={theme.textSecondary} />
              <Text style={[styles.toolText, { color: theme.textSecondary }]}>Share</Text>
            </Pressable>
          </View>
        </View>

        {/* Honest voice controls */}
        <View style={styles.voiceRow}>
          <Pressable
            style={[
              styles.voiceBtn,
              {
                backgroundColor: isListening ? theme.danger : theme.primary,
              },
            ]}
            onPress={() => void handleMicToggle()}
          >
            <MaterialCommunityIcons
              name={isListening ? 'microphone-off' : 'microphone'}
              size={22}
              color={theme.primaryText}
            />
            <Text style={[styles.voiceBtnText, { color: theme.primaryText }]}>
              {isListening ? 'Stop' : 'Speak'}
            </Text>
          </Pressable>
          {asrOfflineLabel ? (
            <Text style={[styles.asrHint, { color: theme.textSecondary }]}>{asrOfflineLabel}</Text>
          ) : null}
        </View>

        {/* History */}
        <View style={styles.historyHeader}>
          <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>History</Text>
          <Pressable onPress={() => setFavoritesOnly((v) => !v)}>
            <Text style={[styles.filterLink, { color: theme.primary }]}>
              {favoritesOnly ? 'Show All' : 'Favorites Only'}
            </Text>
          </Pressable>
        </View>
        {history.length === 0 ? (
          <Text style={[styles.emptyText, { color: theme.textMuted }]}>
            No saved translations yet.
          </Text>
        ) : (
          history.map((item) => (
            <View
              key={item.id}
              style={[styles.historyItem, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.historyPair, { color: theme.textMuted }]}>
                  {getTranslateLanguage(item.sourceLang).label} → {getTranslateLanguage(item.targetLang).label}
                </Text>
                <Text style={[styles.historySource, { color: theme.textSecondary }]}>
                  {item.sourceText}
                </Text>
                <Text style={[styles.historyTarget, { color: theme.textPrimary }]}>
                  {item.translatedText}
                </Text>
              </View>
              <Pressable
                onPress={async () => {
                  await translationService.toggleFavorite(item.id, !item.isFavorite);
                  await refreshModelsAndHistory();
                }}
              >
                <MaterialCommunityIcons
                  name={item.isFavorite ? 'star' : 'star-outline'}
                  size={22}
                  color={item.isFavorite ? theme.warning : theme.textMuted}
                />
              </Pressable>
            </View>
          ))
        )}
      </ScrollView>

      {/* Language picker modal */}
      <Modal visible={pickerTarget !== null} transparent animationType="fade">
        <Pressable style={styles.modalBackdrop} onPress={() => setPickerTarget(null)}>
          <View style={[styles.modalSheet, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
              Select {pickerTarget === 'source' ? 'source' : 'target'} language
            </Text>
            {TRANSLATE_LANGUAGES.map((lang) => (
              <Pressable
                key={lang.code}
                style={styles.modalRow}
                onPress={async () => {
                  if (pickerTarget === 'source') {
                    setSourceLang(lang.code);
                    await translationService.setPref('source_lang', lang.code);
                  } else {
                    setTargetLang(lang.code);
                    await translationService.setPref('target_lang', lang.code);
                  }
                  setPickerTarget(null);
                }}
              >
                <View>
                  <Text style={[styles.modalLangName, { color: theme.textPrimary }]}>
                    {lang.nativeLabel} · {lang.label}
                  </Text>
                  <Text style={[styles.modalLangMeta, { color: theme.textMuted }]}>
                    {lang.mlkitSupported
                      ? downloadedModels.includes(lang.code) || lang.code === 'en'
                        ? 'Offline ready'
                        : `~${lang.approxSizeMb} MB download`
                      : 'Unsupported in ML Kit (future pack)'}
                  </Text>
                </View>
                <MaterialCommunityIcons
                  name={
                    (pickerTarget === 'source' ? sourceLang : targetLang) === lang.code
                      ? 'check-circle'
                      : 'chevron-right'
                  }
                  size={20}
                  color={
                    (pickerTarget === 'source' ? sourceLang : targetLang) === lang.code
                      ? theme.primary
                      : theme.textMuted
                  }
                />
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>

      {/* Offline Packs modal */}
      <Modal visible={packsVisible} transparent animationType="slide">
        <Pressable style={styles.modalBackdrop} onPress={() => setPacksVisible(false)}>
          <View style={[styles.modalSheet, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>Offline Language Packs</Text>
            <View style={styles.cellularRow}>
              <Text style={[styles.cellularLabel, { color: theme.textSecondary }]}>
                Allow mobile data downloads
              </Text>
              <Switch value={allowCellular} onValueChange={setAllowCellular} />
            </View>
            {TRANSLATE_LANGUAGES.filter((l) => l.code !== 'en').map((lang) => {
              const installed = downloadedModels.includes(lang.code);
              return (
                <View key={lang.code} style={styles.modalRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.modalLangName, { color: theme.textPrimary }]}>
                      {lang.nativeLabel} · {lang.label}
                    </Text>
                    <Text style={[styles.modalLangMeta, { color: theme.textMuted }]}>
                      {!lang.mlkitSupported
                        ? 'Future IndicTrans2 pack (~333 MB)'
                        : installed
                          ? 'Installed on device'
                          : `~${lang.approxSizeMb} MB`}
                    </Text>
                  </View>
                  {!lang.mlkitSupported ? (
                    <Text style={[styles.badgeMuted, { color: theme.textMuted }]}>Soon</Text>
                  ) : installed ? (
                    <Pressable onPress={() => void handleDeleteModel(lang.code)}>
                      <MaterialCommunityIcons name="trash-can-outline" size={20} color={theme.danger} />
                    </Pressable>
                  ) : (
                    <Pressable
                      style={[styles.miniPrimaryBtn, { backgroundColor: theme.primary }]}
                      onPress={() => void handleDownloadModel(lang.code)}
                    >
                      {downloadingLang === lang.code ? (
                        <ActivityIndicator size="small" color={theme.primaryText} />
                      ) : (
                        <Text style={[styles.miniPrimaryText, { color: theme.primaryText }]}>Get</Text>
                      )}
                    </Pressable>
                  )}
                </View>
              );
            })}
          </View>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconBtn: { padding: 6 },
  headerCenter: { flex: 1, marginLeft: 8 },
  title: { fontSize: 17, fontWeight: '700' },
  statusText: { fontSize: 12, marginTop: 1 },
  packsChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  packsChipText: { fontSize: 12, fontWeight: '600' },
  content: { padding: 14, gap: 12, paddingBottom: 40 },
  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
  },
  langBtn: { flex: 1, alignItems: 'center' },
  langCaption: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
  langLabel: { fontSize: 16, fontWeight: '700', marginTop: 2 },
  swapBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  bannerText: { fontSize: 12, lineHeight: 17 },
  miniPrimaryBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  miniPrimaryText: { fontSize: 12, fontWeight: '700' },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  input: { minHeight: 88, fontSize: 16, textAlignVertical: 'top' },
  translitText: { fontSize: 12, fontStyle: 'italic' },
  outputText: { minHeight: 72, fontSize: 17, lineHeight: 24, fontWeight: '500' },
  cardFooter: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  toolBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4 },
  toolText: { fontSize: 12, fontWeight: '600' },
  translateBtn: { marginLeft: 'auto', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999 },
  translateBtnText: { fontSize: 13, fontWeight: '700' },
  errorText: { fontSize: 12, paddingHorizontal: 4 },
  voiceRow: { alignItems: 'center', gap: 6, marginVertical: 4 },
  voiceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 26,
    paddingVertical: 12,
    borderRadius: 999,
  },
  voiceBtnText: { fontSize: 15, fontWeight: '700' },
  asrHint: { fontSize: 11 },
  historyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  filterLink: { fontSize: 12, fontWeight: '600' },
  emptyText: { fontSize: 13, textAlign: 'center', paddingVertical: 16 },
  historyItem: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1 },
  historyPair: { fontSize: 10, fontWeight: '700', marginBottom: 2 },
  historySource: { fontSize: 12 },
  historyTarget: { fontSize: 14, fontWeight: '600', marginTop: 2 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalSheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, padding: 18, gap: 10 },
  modalTitle: { fontSize: 16, fontWeight: '700', marginBottom: 4 },
  modalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
  modalLangName: { fontSize: 15, fontWeight: '600' },
  modalLangMeta: { fontSize: 12, marginTop: 1 },
  cellularRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 },
  cellularLabel: { fontSize: 13 },
  badgeMuted: { fontSize: 12, fontWeight: '600' },
});
