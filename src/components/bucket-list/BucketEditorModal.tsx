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
import * as Haptics from 'expo-haptics';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import {
  BUCKET_CATEGORIES,
  type BucketCategory,
  type BucketListItem,
  type BucketMilestone,
  type BucketPriority,
  type BucketStatus,
  type CreateBucketItemInput,
} from '../../services/bucket-list/bucket-list-service';
import { CozyCustomChipPicker } from '../ui/custom-inputs';

interface BucketEditorModalProps {
  visible: boolean;
  editingItem?: BucketListItem | null;
  onClose: () => void;
  onSave: (input: CreateBucketItemInput, editId?: string) => Promise<void>;
}

const PRIORITIES: { id: BucketPriority; label: string }[] = [
  { id: 'dream', label: 'Dream' },
  { id: 'high', label: 'High' },
  { id: 'medium', label: 'Medium' },
  { id: 'low', label: 'Low' },
];

const STATUSES: { id: BucketStatus; label: string }[] = [
  { id: 'dream', label: 'Dream' },
  { id: 'planned', label: 'Planned' },
  { id: 'in-progress', label: 'Active' },
  { id: 'achieved', label: 'Achieved' },
];

let bmsSeq = 0;
function nextMsId(): string {
  bmsSeq += 1;
  return `bms_${Date.now()}_${bmsSeq}`;
}

export function BucketEditorModal({
  visible,
  editingItem = null,
  onClose,
  onSave,
}: BucketEditorModalProps) {
  if (!visible) return null;
  return (
    <BucketEditorInner
      key={editingItem ? `edit_${editingItem.id}` : 'new'}
      editingItem={editingItem}
      onClose={onClose}
      onSave={onSave}
    />
  );
}

function BucketEditorInner({
  editingItem,
  onClose,
  onSave,
}: Omit<BucketEditorModalProps, 'visible'>) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const [title, setTitle] = useState(editingItem?.title ?? '');
  const [description, setDescription] = useState(editingItem?.description ?? '');
  const [category, setCategory] = useState<BucketCategory>(
    editingItem?.category ?? 'travel'
  );
  const [priority, setPriority] = useState<BucketPriority>(
    editingItem?.priority ?? 'dream'
  );
  const [status, setStatus] = useState<BucketStatus>(
    editingItem?.status ?? 'dream'
  );
  const [location, setLocation] = useState(editingItem?.location ?? '');
  const [estimatedCost, setEstimatedCost] = useState(
    editingItem?.estimatedCost ?? ''
  );
  const [targetDate, setTargetDate] = useState(editingItem?.targetDate ?? '');
  const [notes, setNotes] = useState(editingItem?.notes ?? '');
  const [tags, setTags] = useState<string[]>(editingItem?.tags ?? []);
  const [milestones, setMilestones] = useState<BucketMilestone[]>(
    editingItem?.milestones ?? []
  );
  const [msInput, setMsInput] = useState('');
  const [saving, setSaving] = useState(false);

  const addMilestone = () => {
    const clean = msInput.trim();
    if (!clean) return;
    void Haptics.selectionAsync();
    setMilestones((prev) => [...prev, { id: nextMsId(), title: clean, done: false }]);
    setMsInput('');
  };

  const handleSave = async () => {
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      await onSave(
        {
          title: title.trim(),
          description: description.trim() || undefined,
          category,
          priority,
          status,
          location: location.trim() || undefined,
          estimatedCost: estimatedCost.trim() || undefined,
          targetDate: targetDate.trim() || undefined,
          notes: notes.trim() || undefined,
          tags,
          milestones,
        },
        editingItem?.id
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>ADVENTURE JOURNAL</Text>
              <Text style={styles.title}>
                {editingItem ? 'Edit Dream' : 'New Bucket Item'}
              </Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="What do you want to experience?"
              placeholderTextColor={theme.textMuted}
            />
            <TextInput
              style={[styles.input, { minHeight: 58 }]}
              value={description}
              onChangeText={setDescription}
              placeholder="Short story or inspiration..."
              placeholderTextColor={theme.textMuted}
              multiline
            />

            <Text style={styles.label}>CATEGORY</Text>
            <View style={styles.wrapRow}>
              {BUCKET_CATEGORIES.map((c) => {
                const active = category === c.id;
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
                    onPress={() => setCategory(c.id)}
                  >
                    <Ionicons
                      name={c.icon as any}
                      size={13}
                      color={active ? c.color : theme.textSecondary}
                    />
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

            <Text style={styles.label}>PRIORITY</Text>
            <View style={styles.wrapRow}>
              {PRIORITIES.map((p) => {
                const active = priority === p.id;
                return (
                  <TouchableOpacity
                    key={p.id}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setPriority(p.id)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {p.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.label}>STATUS</Text>
            <View style={styles.wrapRow}>
              {STATUSES.map((s) => {
                const active = status === s.id;
                return (
                  <TouchableOpacity
                    key={s.id}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setStatus(s.id)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {s.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={location}
                onChangeText={setLocation}
                placeholder="Location (optional)"
                placeholderTextColor={theme.textMuted}
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={estimatedCost}
                onChangeText={setEstimatedCost}
                placeholder="Est. cost (e.g. ₹25k)"
                placeholderTextColor={theme.textMuted}
              />
            </View>

            <TextInput
              style={styles.input}
              value={targetDate}
              onChangeText={setTargetDate}
              placeholder="Target date (YYYY-MM-DD, optional)"
              placeholderTextColor={theme.textMuted}
            />

            <Text style={styles.label}>STEPPING STONES</Text>
            <View style={styles.msBox}>
              {milestones.map((m, i) => (
                <View key={m.id} style={styles.msRow}>
                  <Text style={styles.msNum}>{i + 1}.</Text>
                  <Text style={styles.msTitle}>{m.title}</Text>
                  <TouchableOpacity
                    onPress={() =>
                      setMilestones((prev) => prev.filter((x) => x.id !== m.id))
                    }
                  >
                    <Ionicons name="close-circle-outline" size={18} color="#E15B64" />
                  </TouchableOpacity>
                </View>
              ))}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={msInput}
                  onChangeText={setMsInput}
                  placeholder="Add a milestone step..."
                  placeholderTextColor={theme.textMuted}
                  onSubmitEditing={addMilestone}
                  returnKeyType="done"
                />
                <TouchableOpacity style={styles.addMsBtn} onPress={addMilestone}>
                  <Ionicons name="add" size={20} color={theme.primaryText} />
                </TouchableOpacity>
              </View>
            </View>

            <Text style={styles.label}>TAGS</Text>
            <CozyCustomChipPicker
              options={['solo', 'friends', 'nature', 'milestone', '2026'].map((t) => ({
                value: t,
                label: `#${t}`,
              }))}
              value={tags[tags.length - 1] ?? ''}
              placeholder="Add custom tag..."
              onChange={(nextVal) => {
                const clean = nextVal.trim();
                if (!clean) return;
                if (!tags.includes(clean)) setTags((prev) => [...prev, clean]);
              }}
            />

            {tags.length > 0 && (
              <View style={styles.wrapRow}>
                {tags.map((t) => (
                  <TouchableOpacity
                    key={t}
                    style={styles.tagPill}
                    onPress={() => setTags((prev) => prev.filter((x) => x !== t))}
                  >
                    <Text style={styles.tagText}>#{t}</Text>
                    <Ionicons name="close" size={12} color={theme.textMuted} />
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <TextInput
              style={[styles.input, { minHeight: 68 }]}
              value={notes}
              onChangeText={setNotes}
              placeholder="Notes, links, or details to remember..."
              placeholderTextColor={theme.textMuted}
              multiline
            />
          </ScrollView>

          <TouchableOpacity
            style={[styles.saveBtn, (!title.trim() || saving) && { opacity: 0.5 }]}
            disabled={!title.trim() || saving}
            onPress={() => void handleSave()}
          >
            <Text style={styles.saveBtnText}>
              {saving ? 'Saving...' : editingItem ? 'Save Changes' : 'Add to Bucket List'}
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
      maxHeight: '92%',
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
    kicker: { fontSize: 9.5, fontWeight: '800', color: '#F97316', letterSpacing: 1.2 },
    title: { fontSize: 19, fontWeight: '900', color: theme.textPrimary },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: { gap: 10, paddingBottom: 14 },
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
    label: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: theme.textMuted, marginTop: 2 },
    wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, alignItems: 'center' },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    chipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
    chipText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
    chipTextActive: { color: theme.primaryText, fontWeight: '800' },
    msBox: { gap: 8 },
    msRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: theme.surface,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    msNum: { fontSize: 12, fontWeight: '800', color: theme.primary },
    msTitle: { flex: 1, fontSize: 13, fontWeight: '600', color: theme.textPrimary },
    addMsBtn: {
      width: 44,
      height: 44,
      borderRadius: 14,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tagPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    tagText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary },
    saveBtn: {
      backgroundColor: theme.primary,
      borderRadius: 999,
      paddingVertical: 14,
      alignItems: 'center',
      marginTop: 8,
    },
    saveBtnText: { fontSize: 15, fontWeight: '900', color: theme.primaryText },
  });
