import React, { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { goalService } from '../../services/goals/goal-service';
import type { GoalItem } from '../../services/goals/goal-types';
import { getAllTasks, type LifeOSTask } from '../../services/tasks/task-engine';
import {
  NOTE_COLORS,
  PLACE_OPTIONS,
  STICKER_OPTIONS,
  type PhotoFrameStyle,
  type PlaceKey,
  type StickerKey,
  type VisionItem,
} from '../../types/vision-board';

interface AddVisionItemSheetProps {
  visible: boolean;
  nextZIndex: number;
  onClose: () => void;
  onAdd: (item: VisionItem) => void;
}

type AddKind = 'photo' | 'note' | 'quote' | 'place' | 'goal' | 'task' | 'sticker' | 'reflection';

export function AddVisionItemSheet({
  visible,
  nextZIndex,
  onClose,
  onAdd,
}: AddVisionItemSheetProps) {
  const [kind, setKind] = useState<AddKind>('note');
  const [text, setText] = useState('');
  const [caption, setCaption] = useState('');
  const [imageUri, setImageUri] = useState('');
  const [frame, setFrame] = useState<PhotoFrameStyle>('polaroid');
  const [noteColor, setNoteColor] = useState<string>(NOTE_COLORS[0]);
  const [placeKey, setPlaceKey] = useState<PlaceKey>('mountains');
  const [stickerKey, setStickerKey] = useState<StickerKey>('star');
  const [goals, setGoals] = useState<GoalItem[]>([]);
  const [tasks, setTasks] = useState<LifeOSTask[]>([]);

  useEffect(() => {
    if (!visible) return;
    void goalService.getGoals().then(setGoals).catch(() => {});
    void getAllTasks()
      .then((list) => setTasks(list.filter((t) => t.status !== 'completed')))
      .catch(() => {});
  }, [visible]);

  const handlePickPhoto = async () => {
    try {
      const { requireOptionalNativeModule } = await import('expo-modules-core');
      if (!requireOptionalNativeModule('ExponentImagePicker')) {
        Alert.alert(
          'Rebuild Required for Gallery Picker',
          'Paste a photo URL below or rebuild the dev APK to pick from gallery.'
        );
        return;
      }
      const ImagePicker = await import('expo-image-picker');
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });
      if (!res.canceled && res.assets[0]?.uri) {
        setImageUri(res.assets[0].uri);
      }
    } catch {}
  };

  const handleSubmit = () => {
    const id = `vi_${Date.now()}`;
    const base = {
      id,
      x: 120 + ((nextZIndex * 35) % 360),
      y: 120 + ((nextZIndex * 25) % 240),
      rotation: ((nextZIndex % 5) - 2) * 1.5,
      zIndex: nextZIndex,
    };

    if (kind === 'photo') {
      onAdd({
        ...base,
        type: 'photo',
        width: 230,
        height: 250,
        imageUri: imageUri.trim() || undefined,
        placeFallback: placeKey,
        caption: caption.trim() || undefined,
        frame,
        crop: { x: 0, y: 0, scale: 1 },
      });
    } else if (kind === 'note') {
      if (!text.trim()) return;
      onAdd({
        ...base,
        type: 'note',
        width: 240,
        height: 180,
        text: text.trim(),
        paperColor: noteColor,
        fontStyle: 'handwritten',
        align: 'left',
      });
    } else if (kind === 'quote') {
      if (!text.trim()) return;
      onAdd({
        ...base,
        type: 'quote',
        width: 300,
        height: 100,
        text: text.trim(),
        quoteStyle: 'framed',
      });
    } else if (kind === 'place') {
      const opt = PLACE_OPTIONS.find((p) => p.key === placeKey);
      onAdd({
        ...base,
        type: 'place',
        width: 230,
        height: 205,
        placeKey,
        label: caption.trim() || opt?.label || 'Dream Place',
      });
    } else if (kind === 'sticker') {
      onAdd({
        ...base,
        type: 'sticker',
        width: 82,
        height: 82,
        stickerKey,
      });
    } else {
      if (!text.trim()) return;
      onAdd({
        ...base,
        type: 'reflection',
        width: 260,
        height: 175,
        prompt: caption.trim() || 'Why this matters',
        text: text.trim(),
      });
    }

    setText('');
    setCaption('');
    setImageUri('');
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable onPress={(e) => e.stopPropagation()} style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>Add to Vision Wall</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color="#3E2E23" />
            </TouchableOpacity>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.kindsRow}>
            {(
              [
                { id: 'note', label: 'Note' },
                { id: 'photo', label: 'Photo' },
                { id: 'quote', label: 'Words to Live By' },
                { id: 'place', label: 'Place' },
                { id: 'goal', label: 'Goal' },
                { id: 'task', label: 'Milestone' },
                { id: 'sticker', label: 'Sticker' },
                { id: 'reflection', label: 'Why' },
              ] as { id: AddKind; label: string }[]
            ).map((k) => (
              <TouchableOpacity
                key={k.id}
                onPress={() => setKind(k.id)}
                style={[styles.kindChip, kind === k.id && styles.kindChipActive]}
              >
                <Text style={[styles.kindText, kind === k.id && { color: '#FFF' }]}>{k.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {kind === 'photo' ? (
            <View style={styles.section}>
              <TouchableOpacity onPress={() => void handlePickPhoto()} style={styles.photoPickBtn}>
                <Ionicons name="image-outline" size={16} color="#5C3A28" />
                <Text style={styles.photoPickText}>
                  {imageUri ? 'Change Photo' : 'Choose Device Photo'}
                </Text>
              </TouchableOpacity>
              <TextInput
                style={styles.input}
                value={imageUri}
                onChangeText={setImageUri}
                placeholder="Or paste photo URL (https://...)"
                placeholderTextColor="#9A8575"
              />
              <TextInput
                style={styles.input}
                value={caption}
                onChangeText={setCaption}
                placeholder="Caption (optional)"
                placeholderTextColor="#9A8575"
              />
              <View style={styles.row}>
                {(['polaroid', 'taped', 'pinned', 'clean'] as PhotoFrameStyle[]).map((f) => (
                  <TouchableOpacity
                    key={f}
                    onPress={() => setFrame(f)}
                    style={[styles.smallChip, frame === f && styles.kindChipActive]}
                  >
                    <Text style={[styles.smallText, frame === f && { color: '#FFF' }]}>{f}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ) : null}

          {kind === 'note' || kind === 'quote' || kind === 'reflection' ? (
            <View style={styles.section}>
              {kind === 'reflection' ? (
                <TextInput
                  style={styles.input}
                  value={caption}
                  onChangeText={setCaption}
                  placeholder="Prompt (e.g., Why this matters)"
                  placeholderTextColor="#9A8575"
                />
              ) : null}
              <TextInput
                style={[styles.input, { minHeight: 88, textAlignVertical: 'top' }]}
                value={text}
                onChangeText={setText}
                placeholder={
                  kind === 'quote'
                    ? 'Enter a personal affirmation or quote...'
                    : 'Write your note...'
                }
                placeholderTextColor="#9A8575"
                multiline
              />
              {kind === 'note' ? (
                <View style={styles.row}>
                  {NOTE_COLORS.map((c) => (
                    <TouchableOpacity
                      key={c}
                      onPress={() => setNoteColor(c)}
                      style={[
                        styles.colorDot,
                        { backgroundColor: c },
                        noteColor === c && styles.colorDotActive,
                      ]}
                    />
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}

          {kind === 'place' ? (
            <View style={styles.section}>
              <TextInput
                style={styles.input}
                value={caption}
                onChangeText={setCaption}
                placeholder="Place label (e.g., Kyoto Retreat)"
                placeholderTextColor="#9A8575"
              />
              <View style={styles.wrapRow}>
                {PLACE_OPTIONS.map((p) => (
                  <TouchableOpacity
                    key={p.key}
                    onPress={() => setPlaceKey(p.key)}
                    style={[styles.smallChip, placeKey === p.key && styles.kindChipActive]}
                  >
                    <Text style={[styles.smallText, placeKey === p.key && { color: '#FFF' }]}>
                      {p.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ) : null}

          {kind === 'goal' ? (
            <ScrollView style={{ maxHeight: 220 }} contentContainerStyle={{ gap: 8 }}>
              {goals.length === 0 ? (
                <Text style={styles.photoPickText}>No active goals yet. Create one in Goals!</Text>
              ) : (
                goals.map((g) => (
                  <TouchableOpacity
                    key={g.id}
                    onPress={() => {
                      onAdd({
                        id: `vi_${Date.now()}`,
                        type: 'goal',
                        x: 120 + ((nextZIndex * 35) % 360),
                        y: 120 + ((nextZIndex * 25) % 240),
                        width: 240,
                        height: 130,
                        rotation: 0,
                        zIndex: nextZIndex,
                        linkedGoalId: g.id,
                        title: g.title,
                        targetDate: g.targetDate ?? undefined,
                        progress: g.progress ?? 0,
                      });
                      onClose();
                    }}
                    style={styles.photoPickBtn}
                  >
                    <Ionicons name="flag-outline" size={15} color="#5C3A28" />
                    <Text style={styles.photoPickText} numberOfLines={1}>
                      {g.title} ({g.progress ?? 0}%)
                    </Text>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          ) : null}

          {kind === 'task' ? (
            <ScrollView style={{ maxHeight: 220 }} contentContainerStyle={{ gap: 8 }}>
              {tasks.length === 0 ? (
                <Text style={styles.photoPickText}>No pending tasks found.</Text>
              ) : (
                tasks.slice(0, 15).map((t) => (
                  <TouchableOpacity
                    key={t.taskId}
                    onPress={() => {
                      onAdd({
                        id: `vi_${Date.now()}`,
                        type: 'task',
                        x: 120 + ((nextZIndex * 35) % 360),
                        y: 120 + ((nextZIndex * 25) % 240),
                        width: 230,
                        height: 96,
                        rotation: 0,
                        zIndex: nextZIndex,
                        linkedTaskId: t.taskId,
                        title: t.title,
                        completed: t.status === 'completed',
                      });
                      onClose();
                    }}
                    style={styles.photoPickBtn}
                  >
                    <Ionicons name="checkbox-outline" size={15} color="#5C3A28" />
                    <Text style={styles.photoPickText} numberOfLines={1}>
                      {t.title}
                    </Text>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          ) : null}

          {kind === 'sticker' ? (
            <View style={styles.wrapRow}>
              {STICKER_OPTIONS.map((s) => (
                <TouchableOpacity
                  key={s.key}
                  onPress={() => setStickerKey(s.key)}
                  style={[styles.smallChip, stickerKey === s.key && styles.kindChipActive]}
                >
                  <Text style={[styles.smallText, stickerKey === s.key && { color: '#FFF' }]}>
                    {s.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}

          {kind !== 'goal' && kind !== 'task' ? (
            <TouchableOpacity onPress={handleSubmit} style={styles.addBtn}>
              <Text style={styles.addBtnText}>Pin to Board</Text>
            </TouchableOpacity>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 10, 8, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FAF4EA',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { fontSize: 17, fontWeight: '800', color: '#2F2118' },
  kindsRow: { gap: 8 },
  kindChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#EFE5D8',
  },
  kindChipActive: { backgroundColor: '#5C3A28' },
  kindText: { fontSize: 12, fontWeight: '700', color: '#5C3A28' },
  section: { gap: 10 },
  input: {
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2D5C3',
    padding: 12,
    fontSize: 14,
    color: '#2F2118',
  },
  photoPickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#EFE5D8',
  },
  photoPickText: { fontSize: 13, fontWeight: '700', color: '#5C3A28' },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  smallChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#EFE5D8',
  },
  smallText: { fontSize: 11.5, fontWeight: '700', color: '#5C3A28' },
  colorDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#DECBA9',
  },
  colorDotActive: { borderColor: '#2F2118', transform: [{ scale: 1.12 }] },
  addBtn: {
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: '#5C3A28',
    alignItems: 'center',
  },
  addBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
});
