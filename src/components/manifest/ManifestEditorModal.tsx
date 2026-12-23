import React, { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import {
  AFFIRMATION_CATEGORIES,
  VISION_CATEGORIES,
  type AffirmationCategory,
  type AffirmationItem,
  type VisionCategory,
  type VisionStatement,
  type WhyStatement,
} from '../../services/manifest/manifest-service';

export type ManifestTab = 'affirmations' | 'vision' | 'why';

interface ManifestEditorModalProps {
  visible: boolean;
  tab: ManifestTab;
  editingAffirmation?: AffirmationItem | null;
  editingVision?: VisionStatement | null;
  editingWhy?: WhyStatement | null;
  onClose: () => void;
  onSaveAffirmation: (payload: { text: string; category: AffirmationCategory }, editId?: string) => Promise<void>;
  onSaveVision: (payload: { title: string; statement: string; category: VisionCategory; horizon?: string }, editId?: string) => Promise<void>;
  onSaveWhy: (payload: { title: string; text: string; intensity: 1 | 2 | 3 | 4 | 5 }, editId?: string) => Promise<void>;
}

const HORIZONS = ['6 Months', '1 Year', '3 Years', '5 Years', 'Lifetime'];

export function ManifestEditorModal(props: ManifestEditorModalProps) {
  if (!props.visible) return null;
  const key =
    props.tab === 'affirmations'
      ? `aff_${props.editingAffirmation?.id ?? 'new'}`
      : props.tab === 'vision'
        ? `vis_${props.editingVision?.id ?? 'new'}`
        : `why_${props.editingWhy?.id ?? 'new'}`;
  return <ManifestEditorInner key={key} {...props} />;
}

function ManifestEditorInner({
  tab,
  editingAffirmation,
  editingVision,
  editingWhy,
  onClose,
  onSaveAffirmation,
  onSaveVision,
  onSaveWhy,
}: ManifestEditorModalProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const [affText, setAffText] = useState(editingAffirmation?.text ?? '');
  const [affCat, setAffCat] = useState<AffirmationCategory>(
    editingAffirmation?.category ?? 'success'
  );

  const [visTitle, setVisTitle] = useState(editingVision?.title ?? '');
  const [visText, setVisText] = useState(editingVision?.statement ?? '');
  const [visCat, setVisCat] = useState<VisionCategory>(
    editingVision?.category ?? 'personal'
  );
  const [visHorizon, setVisHorizon] = useState(editingVision?.horizon ?? '1 Year');

  const [whyTitle, setWhyTitle] = useState(editingWhy?.title ?? '');
  const [whyText, setWhyText] = useState(editingWhy?.text ?? '');
  const [whyIntensity, setWhyIntensity] = useState<1 | 2 | 3 | 4 | 5>(
    editingWhy?.intensity ?? 5
  );
  const [saving, setSaving] = useState(false);

  const canSave =
    tab === 'affirmations'
      ? affText.trim().length > 0
      : tab === 'vision'
        ? visTitle.trim().length > 0 && visText.trim().length > 0
        : whyTitle.trim().length > 0 && whyText.trim().length > 0;

  const handleSave = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      if (tab === 'affirmations') {
        await onSaveAffirmation({ text: affText, category: affCat }, editingAffirmation?.id);
      } else if (tab === 'vision') {
        await onSaveVision(
          { title: visTitle, statement: visText, category: visCat, horizon: visHorizon },
          editingVision?.id
        );
      } else {
        await onSaveWhy(
          { title: whyTitle, text: whyText, intensity: whyIntensity },
          editingWhy?.id
        );
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const titleLabel =
    tab === 'affirmations'
      ? editingAffirmation
        ? 'Edit Affirmation'
        : 'New Affirmation'
      : tab === 'vision'
        ? editingVision
          ? 'Edit Vision'
          : 'New Vision Statement'
        : editingWhy
          ? 'Edit Why'
          : 'New Why Anchor';

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>MANIFEST SANCTUARY</Text>
              <Text style={styles.title}>{titleLabel}</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            {tab === 'affirmations' && (
              <>
                <TextInput
                  style={[styles.input, { minHeight: 88, textAlignVertical: 'top' }]}
                  value={affText}
                  onChangeText={setAffText}
                  placeholder="Write in present tense (e.g. I move forward with calm focus...)"
                  placeholderTextColor={theme.textMuted}
                  multiline
                />
                <Text style={styles.label}>CATEGORY</Text>
                <View style={styles.wrapRow}>
                  {AFFIRMATION_CATEGORIES.map((c) => {
                    const active = affCat === c.id;
                    return (
                      <TouchableOpacity
                        key={c.id}
                        style={[
                          styles.chip,
                          active && {
                            backgroundColor: hexToRgba(c.color, theme.isDark ? 0.25 : 0.14),
                            borderColor: c.color,
                          },
                        ]}
                        onPress={() => setAffCat(c.id)}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            active && { color: c.color, fontWeight: '800' },
                          ]}
                        >
                          {c.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            )}

            {tab === 'vision' && (
              <>
                <TextInput
                  style={styles.input}
                  value={visTitle}
                  onChangeText={setVisTitle}
                  placeholder="Vision title (e.g. Calm, Creative Life)"
                  placeholderTextColor={theme.textMuted}
                />
                <TextInput
                  style={[styles.input, { minHeight: 94, textAlignVertical: 'top' }]}
                  value={visText}
                  onChangeText={setVisText}
                  placeholder="Describe what life looks and feels like..."
                  placeholderTextColor={theme.textMuted}
                  multiline
                />
                <Text style={styles.label}>LIFE AREA</Text>
                <View style={styles.wrapRow}>
                  {VISION_CATEGORIES.map((c) => {
                    const active = visCat === c.id;
                    return (
                      <TouchableOpacity
                        key={c.id}
                        style={[
                          styles.chip,
                          active && {
                            backgroundColor: hexToRgba(c.color, theme.isDark ? 0.25 : 0.14),
                            borderColor: c.color,
                          },
                        ]}
                        onPress={() => setVisCat(c.id)}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            active && { color: c.color, fontWeight: '800' },
                          ]}
                        >
                          {c.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <Text style={styles.label}>HORIZON</Text>
                <View style={styles.wrapRow}>
                  {HORIZONS.map((h) => {
                    const active = visHorizon === h;
                    return (
                      <TouchableOpacity
                        key={h}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => setVisHorizon(h)}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {h}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <TextInput
                  style={styles.input}
                  value={visHorizon}
                  onChangeText={setVisHorizon}
                  placeholder="Or custom horizon (e.g. Age 30)"
                  placeholderTextColor={theme.textMuted}
                />
              </>
            )}

            {tab === 'why' && (
              <>
                <TextInput
                  style={styles.input}
                  value={whyTitle}
                  onChangeText={setWhyTitle}
                  placeholder="Anchor title (e.g. For my future self)"
                  placeholderTextColor={theme.textMuted}
                />
                <TextInput
                  style={[styles.input, { minHeight: 92, textAlignVertical: 'top' }]}
                  value={whyText}
                  onChangeText={setWhyText}
                  placeholder="Why does this matter when things get hard?"
                  placeholderTextColor={theme.textMuted}
                  multiline
                />
                <Text style={styles.label}>EMOTIONAL INTENSITY ({whyIntensity}/5)</Text>
                <View style={styles.intensityRow}>
                  {([1, 2, 3, 4, 5] as const).map((level) => {
                    const active = level <= whyIntensity;
                    return (
                      <TouchableOpacity
                        key={level}
                        style={[
                          styles.intensityBtn,
                          active && {
                            backgroundColor: hexToRgba('#EC4899', theme.isDark ? 0.25 : 0.14),
                            borderColor: '#EC4899',
                          },
                        ]}
                        onPress={() => setWhyIntensity(level)}
                      >
                        <Ionicons
                          name={active ? 'flame' : 'flame-outline'}
                          size={20}
                          color={active ? '#EC4899' : theme.textMuted}
                        />
                        <Text
                          style={[
                            styles.intensityNum,
                            active && { color: '#EC4899', fontWeight: '900' },
                          ]}
                        >
                          {level}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            )}
          </ScrollView>

          <TouchableOpacity
            style={[styles.saveBtn, (!canSave || saving) && { opacity: 0.5 }]}
            disabled={!canSave || saving}
            onPress={() => void handleSave()}
          >
            <Text style={styles.saveBtnText}>
              {saving ? 'Saving...' : 'Save'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.36)' },
    sheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 24,
      maxHeight: '88%',
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.cardBorder,
      marginBottom: 10,
    },
    header: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
    kicker: { fontSize: 9.5, fontWeight: '800', color: '#8B5CF6', letterSpacing: 1.2 },
    title: { fontSize: 19, fontWeight: '900', color: theme.textPrimary },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: { gap: 11, paddingBottom: 14 },
    input: {
      backgroundColor: theme.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 14,
      paddingVertical: 11,
      fontSize: 13.5,
      color: theme.textPrimary,
    },
    label: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: theme.textMuted },
    wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    chipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
    chipText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
    chipTextActive: { color: theme.primaryText, fontWeight: '800' },
    intensityRow: { flexDirection: 'row', gap: 8 },
    intensityBtn: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 10,
      borderRadius: 14,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 2,
    },
    intensityNum: { fontSize: 11, fontWeight: '700', color: theme.textMuted },
    saveBtn: {
      backgroundColor: theme.primary,
      borderRadius: 999,
      paddingVertical: 14,
      alignItems: 'center',
      marginTop: 8,
    },
    saveBtnText: { fontSize: 15, fontWeight: '900', color: theme.primaryText },
  });
