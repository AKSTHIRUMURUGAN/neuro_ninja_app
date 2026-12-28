import React, { useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useNinjaTheme } from '@/context/theme-context';
import {
  LIFE_MOODS,
  MEMORY_PROMPTS,
  formatTimeLabel,
  toLocalDateIso,
  type LifeLogMemory,
  type LifeMood,
} from '@/types/life-log';

interface AddMemorySheetProps {
  visible: boolean;
  initialDate?: string;
  editingMemory?: LifeLogMemory | null;
  prefillText?: string;
  onClose: () => void;
  onSave: (draft: {
    id?: string;
    date: string;
    timeLabel: string;
    text: string;
    photoUri?: string;
    mood?: LifeMood;
    tags: string[];
    prompt?: string;
  }) => Promise<void>;
}

export function AddMemorySheet(props: AddMemorySheetProps) {
  if (!props.visible) return null;
  return (
    <AddMemorySheetInner
      key={`${props.editingMemory?.id ?? 'new'}_${props.initialDate ?? ''}_${props.prefillText ?? ''}`}
      {...props}
    />
  );
}

function AddMemorySheetInner({
  visible,
  initialDate,
  editingMemory,
  prefillText,
  onClose,
  onSave,
}: AddMemorySheetProps) {
  const { theme } = useNinjaTheme();
  const reducedMotion = useReducedMotion();

  const [date, setDate] = useState(editingMemory?.date || initialDate || toLocalDateIso());
  const [timeLabel, setTimeLabel] = useState(editingMemory?.timeLabel || formatTimeLabel());
  const [text, setText] = useState(editingMemory?.text ?? prefillText ?? '');
  const [photoUri, setPhotoUri] = useState(editingMemory?.photoUri || '');
  const [mood, setMood] = useState<LifeMood | undefined>(editingMemory?.mood);
  const [tagsText, setTagsText] = useState(editingMemory ? editingMemory.tags.join(', ') : '');
  const [selectedPrompt, setSelectedPrompt] = useState<string | undefined>(editingMemory?.prompt);
  const [showUrlInput, setShowUrlInput] = useState(
    Boolean(editingMemory?.photoUri && editingMemory.photoUri.startsWith('http'))
  );
  const [saving, setSaving] = useState(false);

  const handlePickPhoto = async () => {
    try {
      const { requireOptionalNativeModule } = await import('expo-modules-core');
      if (!requireOptionalNativeModule('ExponentImagePicker')) {
        setShowUrlInput(true);
        Alert.alert(
          'Photo Picker Unavailable',
          'Image picker requires a newer native build. You can paste an image URL below instead.'
        );
        return;
      }
      const ImagePicker = await import('expo-image-picker');
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission needed', 'Allow photo library access to attach a memory photo.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.8,
        allowsEditing: true,
      });
      if (!res.canceled && res.assets?.[0]?.uri) {
        setPhotoUri(res.assets[0].uri);
      }
    } catch {
      setShowUrlInput(true);
    }
  };

  const handleSave = async () => {
    const trimmed = text.trim();
    const cleanPhoto = photoUri.trim();
    if (!trimmed && !cleanPhoto && !mood) {
      Alert.alert('Nothing to save yet', 'Write a short note, pick a mood, or attach a photo.');
      return;
    }
    setSaving(true);
    try {
      const tags = tagsText
        .split(',')
        .map((t) => t.trim().replace(/^#/, ''))
        .filter(Boolean);
      await onSave({
        id: editingMemory?.id,
        date: /^\d{4}-\d{2}-\d{2}$/.test(date.trim()) ? date.trim() : toLocalDateIso(),
        timeLabel: timeLabel.trim() || formatTimeLabel(),
        text: trimmed,
        photoUri: cleanPhoto || undefined,
        mood,
        tags,
        prompt: selectedPrompt,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
    } catch {
      Alert.alert('Save failed', 'Could not save this memory. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const paperBg = theme.isDark ? theme.surfaceElevated : '#FFFDF7';
  const inputBg = theme.isDark ? theme.card : '#F8F4EA';

  return (
    <Modal visible={visible} transparent animationType={reducedMotion ? 'none' : 'fade'} onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.backdrop}
      >
        <Pressable style={styles.dismissArea} onPress={onClose} />
        <Animated.View
          entering={reducedMotion ? undefined : FadeInDown.duration(260)}
          style={[
            styles.sheet,
            {
              backgroundColor: paperBg,
              borderColor: theme.cardBorder,
            },
          ]}
        >
          <View style={styles.handleBar} />
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: theme.textPrimary }]}>
              {editingMemory ? 'Edit Memory' : 'Add a Memory'}
            </Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close add memory sheet"
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={22} color={theme.textSecondary} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {/* Skippable Prompts */}
            <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>
              Optional prompt (tap to use or skip)
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.promptScroll}>
              {MEMORY_PROMPTS.map((p) => {
                const active = selectedPrompt === p;
                return (
                  <Pressable
                    key={p}
                    onPress={() => setSelectedPrompt(active ? undefined : p)}
                    style={[
                      styles.promptChip,
                      {
                        backgroundColor: active ? theme.primarySoft : inputBg,
                        borderColor: active ? theme.primary : theme.cardBorder,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.promptText,
                        { color: active ? theme.primary : theme.textSecondary },
                      ]}
                    >
                      {p}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Note text */}
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={selectedPrompt || 'Write a small moment, thought, or gratitude...'}
              placeholderTextColor={theme.textMuted}
              multiline
              textAlignVertical="top"
              style={[
                styles.noteInput,
                {
                  backgroundColor: inputBg,
                  color: theme.textPrimary,
                  borderColor: theme.cardBorder,
                },
              ]}
            />

            {/* Date & Time */}
            <View style={styles.rowGap}>
              <View style={styles.flexOne}>
                <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Date</Text>
                <TextInput
                  value={date}
                  onChangeText={setDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.smallInput,
                    { backgroundColor: inputBg, color: theme.textPrimary, borderColor: theme.cardBorder },
                  ]}
                />
              </View>
              <View style={styles.flexOne}>
                <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Time</Text>
                <TextInput
                  value={timeLabel}
                  onChangeText={setTimeLabel}
                  placeholder="HH:mm"
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.smallInput,
                    { backgroundColor: inputBg, color: theme.textPrimary, borderColor: theme.cardBorder },
                  ]}
                />
              </View>
            </View>

            {/* Mood selector */}
            <Text style={[styles.sectionLabel, { color: theme.textMuted, marginTop: 12 }]}>Mood</Text>
            <View style={styles.moodRow}>
              {LIFE_MOODS.map((m) => {
                const active = mood === m.id;
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setMood(active ? undefined : m.id);
                    }}
                    style={[
                      styles.moodChip,
                      {
                        backgroundColor: active ? `${m.color}22` : inputBg,
                        borderColor: active ? m.color : theme.cardBorder,
                      },
                    ]}
                  >
                    <View style={[styles.moodDot, { backgroundColor: m.color }]} />
                    <Text
                      style={[
                        styles.moodLabel,
                        { color: active ? m.color : theme.textSecondary },
                      ]}
                    >
                      {m.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Photo attachment */}
            <View style={styles.photoActionsRow}>
              <Pressable
                onPress={handlePickPhoto}
                style={[styles.photoBtn, { backgroundColor: inputBg, borderColor: theme.cardBorder }]}
              >
                <Ionicons name="image-outline" size={18} color={theme.primary} />
                <Text style={[styles.photoBtnText, { color: theme.textPrimary }]}>Pick Photo</Text>
              </Pressable>
              <Pressable
                onPress={() => setShowUrlInput((v) => !v)}
                style={[styles.photoBtn, { backgroundColor: inputBg, borderColor: theme.cardBorder }]}
              >
                <Ionicons name="link-outline" size={18} color={theme.textSecondary} />
                <Text style={[styles.photoBtnText, { color: theme.textSecondary }]}>Image URL</Text>
              </Pressable>
            </View>

            {showUrlInput && (
              <TextInput
                value={photoUri}
                onChangeText={setPhotoUri}
                placeholder="https://... (optional photo URL)"
                placeholderTextColor={theme.textMuted}
                autoCapitalize="none"
                style={[
                  styles.smallInput,
                  {
                    marginTop: 8,
                    backgroundColor: inputBg,
                    color: theme.textPrimary,
                    borderColor: theme.cardBorder,
                  },
                ]}
              />
            )}

            {Boolean(photoUri.trim()) && (
              <View style={styles.previewWrap}>
                <Image source={{ uri: photoUri.trim() }} style={styles.previewImg} resizeMode="cover" />
                <Pressable
                  onPress={() => setPhotoUri('')}
                  accessibilityLabel="Remove photo"
                  style={styles.removePhotoBtn}
                >
                  <Ionicons name="trash-outline" size={16} color="#FFFFFF" />
                </Pressable>
              </View>
            )}

            {/* Tags */}
            <Text style={[styles.fieldLabel, { color: theme.textMuted, marginTop: 12 }]}>
              Tags (comma separated)
            </Text>
            <TextInput
              value={tagsText}
              onChangeText={setTagsText}
              placeholder="morning, family, walk"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.smallInput,
                { backgroundColor: inputBg, color: theme.textPrimary, borderColor: theme.cardBorder },
              ]}
            />
          </ScrollView>

          <View style={styles.footerRow}>
            <Pressable
              onPress={onClose}
              style={[styles.cancelBtn, { borderColor: theme.cardBorder }]}
            >
              <Text style={[styles.cancelText, { color: theme.textSecondary }]}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleSave}
              disabled={saving}
              style={[styles.saveBtn, { backgroundColor: theme.primary, opacity: saving ? 0.6 : 1 }]}
            >
              <Text style={[styles.saveText, { color: theme.primaryText || '#FFFFFF' }]}>
                {saving ? 'Saving...' : editingMemory ? 'Save Changes' : 'Pin Memory'}
              </Text>
            </Pressable>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  dismissArea: {
    flex: 1,
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 24,
    maxHeight: '88%',
  },
  handleBar: {
    alignSelf: 'center',
    width: 42,
    height: 4,
    borderRadius: 99,
    backgroundColor: 'rgba(148, 163, 184, 0.45)',
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  closeBtn: {
    padding: 6,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
  },
  promptScroll: {
    marginBottom: 10,
  },
  promptChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
    borderWidth: 1,
    marginRight: 8,
  },
  promptText: {
    fontSize: 12,
    fontWeight: '600',
  },
  noteInput: {
    minHeight: 96,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    fontSize: 15,
    marginBottom: 12,
  },
  rowGap: {
    flexDirection: 'row',
    gap: 10,
  },
  flexOne: {
    flex: 1,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  smallInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  moodRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  moodChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
    borderWidth: 1,
    gap: 6,
  },
  moodDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  moodLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  photoActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  photoBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  photoBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  previewWrap: {
    marginTop: 10,
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  previewImg: {
    width: '100%',
    height: 150,
    borderRadius: 14,
  },
  removePhotoBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    padding: 8,
    borderRadius: 99,
  },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  cancelBtn: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '600',
  },
  saveBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
