import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NOTE_COLORS, type VisionItem } from '../../types/vision-board';
import { goalService } from '../../services/goals/goal-service';
import type { GoalItem } from '../../services/goals/goal-types';

interface EditVisionItemModalProps {
  item: VisionItem | null;
  onClose: () => void;
  onSave: (updated: VisionItem) => void;
}

export function EditVisionItemModal({ item, onClose, onSave }: EditVisionItemModalProps) {
  const [text, setText] = useState('');
  const [noteColor, setNoteColor] = useState<string>(NOTE_COLORS[0]);
  const [cropScale, setCropScale] = useState(1);
  const [linkedGoalId, setLinkedGoalId] = useState<string | undefined>(undefined);
  const [goals, setGoals] = useState<GoalItem[]>([]);

  useEffect(() => {
    if (!item) return;
    void goalService.getGoals().then(setGoals).catch(() => {});
    const t = setTimeout(() => {
      setLinkedGoalId(item.linkedGoalId);
      if (item.type === 'photo') {
        setText(item.caption ?? '');
        setCropScale(item.crop?.scale ?? 1);
      } else if (item.type === 'place') {
        setText(item.label);
      } else if ('text' in item) {
        setText(item.text);
        if (item.type === 'note') setNoteColor(item.paperColor);
      } else if ('title' in item) {
        setText(item.title);
      }
    }, 0);
    return () => clearTimeout(t);
  }, [item]);

  if (!item) return null;

  const handleSave = () => {
    if (item.type === 'photo') {
      onSave({
        ...item,
        linkedGoalId,
        caption: text.trim() || undefined,
        crop: { ...item.crop, scale: cropScale },
      });
    } else if (item.type === 'place') {
      onSave({ ...item, linkedGoalId, label: text.trim() || item.label });
    } else if (item.type === 'note') {
      onSave({ ...item, linkedGoalId, text: text.trim() || item.text, paperColor: noteColor });
    } else if (item.type === 'quote' || item.type === 'reflection') {
      onSave({ ...item, linkedGoalId, text: text.trim() || item.text });
    } else if (item.type === 'goal' || item.type === 'task') {
      onSave({ ...item, linkedGoalId, title: text.trim() || item.title });
    }
    onClose();
  };

  return (
    <Modal visible={Boolean(item)} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable onPress={(e) => e.stopPropagation()} style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>Edit Item &amp; Accessible Controls</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={20} color="#2F2118" />
            </TouchableOpacity>
          </View>

          {item.type !== 'sticker' ? (
            <TextInput
              style={styles.input}
              value={text}
              onChangeText={setText}
              placeholder={item.type === 'photo' ? 'Photo caption...' : 'Edit text...'}
              placeholderTextColor="#9A8575"
              multiline={item.type === 'note' || item.type === 'quote' || item.type === 'reflection'}
            />
          ) : null}

          {item.type === 'note' ? (
            <View style={styles.row}>
              {NOTE_COLORS.map((c) => (
                <TouchableOpacity
                  key={c}
                  onPress={() => setNoteColor(c)}
                  style={[
                    styles.dot,
                    { backgroundColor: c },
                    noteColor === c && styles.dotActive,
                  ]}
                />
              ))}
            </View>
          ) : null}

          {item.type === 'photo' ? (
            <View style={styles.cropRow}>
              <Text style={styles.label}>Inner Photo Zoom: {cropScale.toFixed(1)}x</Text>
              <View style={styles.row}>
                <TouchableOpacity
                  onPress={() => setCropScale((s) => Math.max(1, Number((s - 0.2).toFixed(1))))}
                  style={styles.chip}
                >
                  <Text style={styles.chipText}>- Zoom</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setCropScale((s) => Math.min(2.4, Number((s + 0.2).toFixed(1))))}
                  style={styles.chip}
                >
                  <Text style={styles.chipText}>+ Zoom</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          {/* Accessible Position & Size Nudges */}
          <View style={styles.nudgeBox}>
            <Text style={styles.label}>Position &amp; Size</Text>
            <View style={styles.row}>
              <TouchableOpacity
                onPress={() => onSave({ ...item, x: Math.max(0, item.x - 20) })}
                style={styles.chip}
              >
                <Text style={styles.chipText}>← Left</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => onSave({ ...item, x: Math.min(1100, item.x + 20) })}
                style={styles.chip}
              >
                <Text style={styles.chipText}>Right →</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => onSave({ ...item, width: Math.min(520, item.width + 20), height: Math.min(460, item.height + 20) })}
                style={styles.chip}
              >
                <Text style={styles.chipText}>+ Size</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => onSave({ ...item, width: Math.max(90, item.width - 20), height: Math.max(70, item.height - 20) })}
                style={styles.chip}
              >
                <Text style={styles.chipText}>- Size</Text>
              </TouchableOpacity>
            </View>
          </View>

          {goals.length > 0 && item.type !== 'sticker' ? (
            <View style={styles.nudgeBox}>
              <Text style={styles.label}>Link to Goal (Optional)</Text>
              <View style={styles.row}>
                <TouchableOpacity
                  onPress={() => setLinkedGoalId(undefined)}
                  style={[styles.chip, !linkedGoalId && { backgroundColor: '#5C3A28' }]}
                >
                  <Text style={[styles.chipText, !linkedGoalId && { color: '#FFF' }]}>None</Text>
                </TouchableOpacity>
                {goals.slice(0, 4).map((g) => (
                  <TouchableOpacity
                    key={g.id}
                    onPress={() => setLinkedGoalId(g.id)}
                    style={[styles.chip, linkedGoalId === g.id && { backgroundColor: '#5C3A28' }]}
                  >
                    <Text style={[styles.chipText, linkedGoalId === g.id && { color: '#FFF' }]} numberOfLines={1}>
                      {g.title}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ) : null}

          <TouchableOpacity onPress={handleSave} style={styles.saveBtn}>
            <Text style={styles.saveText}>Save Changes</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 10, 8, 0.6)',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: '#FAF4EA',
    borderRadius: 20,
    padding: 18,
    gap: 12,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 16, fontWeight: '800', color: '#2F2118' },
  input: {
    borderRadius: 12,
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#E2D5C3',
    padding: 12,
    minHeight: 70,
    textAlignVertical: 'top',
    fontSize: 14,
    color: '#2F2118',
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dot: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: '#DECBA9' },
  dotActive: { borderColor: '#2F2118', transform: [{ scale: 1.1 }] },
  cropRow: { gap: 6 },
  nudgeBox: { gap: 6 },
  label: { fontSize: 11, fontWeight: '800', color: '#7B6452' },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#EFE5D8',
  },
  chipText: { fontSize: 11.5, fontWeight: '700', color: '#5C3A28' },
  saveBtn: {
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: '#5C3A28',
    alignItems: 'center',
  },
  saveText: { fontSize: 14, fontWeight: '800', color: '#FFF' },
});
