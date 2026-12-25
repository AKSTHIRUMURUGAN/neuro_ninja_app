import React, { useEffect, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { getCozyCardStyle } from '../ui/CozyGlassKit';
import type { NinjaThemeTokens } from '../../constants/theme';

interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

interface FlipTripPostcardProps {
  title?: string;
  subtitle?: string;
  initialItems?: ChecklistItem[];
}

const STORAGE_KEY = '@nn_flip_packing_items_v1';

const DEFAULT_ITEMS: ChecklistItem[] = [
  { id: '1', label: 'Charger & power bank', done: true },
  { id: '2', label: 'Water bottle', done: false },
  { id: '3', label: 'ID & tickets', done: false },
  { id: '4', label: 'Headphones', done: false },
];

export function FlipTripPostcard({
  title = 'Weekend Trip',
  subtitle = 'Tap postcard to flip packing list',
  initialItems = DEFAULT_ITEMS,
}: FlipTripPostcardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [flipped, setFlipped] = useState(false);
  const [items, setItems] = useState<ChecklistItem[]>(initialItems);
  const [newItemText, setNewItemText] = useState('');

  useEffect(() => {
    void AsyncStorage.getItem(STORAGE_KEY).then((raw) => {
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw) as ChecklistItem[];
        if (Array.isArray(parsed) && parsed.length > 0) setItems(parsed);
      } catch {
        // ignore invalid cache
      }
    });
  }, []);

  const persist = (next: ChecklistItem[]) => {
    setItems(next);
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  };

  const doneCount = items.filter((i) => i.done).length;

  const toggleFlip = () => {
    void Haptics.selectionAsync();
    setFlipped((f) => !f);
  };

  const toggleItem = (id: string) => {
    void Haptics.selectionAsync();
    persist(items.map((it) => (it.id === id ? { ...it, done: !it.done } : it)));
  };

  const addItem = () => {
    const label = newItemText.trim();
    if (!label) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    persist([
      ...items,
      { id: `p-${Date.now()}`, label, done: false },
    ]);
    setNewItemText('');
  };

  const removeItem = (id: string) => {
    void Haptics.selectionAsync();
    persist(items.filter((it) => it.id !== id));
  };

  return (
    <Pressable onPress={toggleFlip} style={[getCozyCardStyle(theme), styles.card]}>
      {!flipped ? (
        <View style={styles.front}>
          <View style={styles.stampBox}>
            <Ionicons name="airplane" size={18} color={theme.primary} />
          </View>
          <Text style={styles.kicker}>POSTCARD · {doneCount}/{items.length} PACKED</Text>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.sub}>{subtitle}</Text>
          <View style={styles.flipHint}>
            <Ionicons name="sync-outline" size={13} color={theme.accent} />
            <Text style={styles.flipHintText}>Tap to flip</Text>
          </View>
        </View>
      ) : (
        <View style={styles.back}>
          <View style={styles.backHeader}>
            <Text style={styles.kicker}>PACKING CHECKLIST</Text>
            <Text style={styles.backCount}>{doneCount}/{items.length}</Text>
          </View>

          {items.map((it) => (
            <View key={it.id} style={styles.checkRow}>
              <TouchableOpacity
                onPress={() => toggleItem(it.id)}
                style={styles.checkMain}
              >
                <Ionicons
                  name={it.done ? 'checkbox' : 'square-outline'}
                  size={18}
                  color={it.done ? theme.primary : theme.textMuted}
                />
                <Text
                  style={[
                    styles.checkText,
                    it.done && { textDecorationLine: 'line-through', color: theme.textMuted },
                  ]}
                  numberOfLines={1}
                >
                  {it.label}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => removeItem(it.id)}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                accessibilityLabel={`Remove ${it.label}`}
              >
                <Ionicons name="close-circle-outline" size={16} color={theme.textMuted} />
              </TouchableOpacity>
            </View>
          ))}

          {/* Inline Add New Packing Item */}
          <Pressable onPress={(e) => e.stopPropagation()} style={styles.addRow}>
            <TextInput
              style={styles.addInput}
              placeholder="Add packing item..."
              placeholderTextColor={theme.textMuted}
              value={newItemText}
              onChangeText={setNewItemText}
              onSubmitEditing={addItem}
              returnKeyType="done"
            />
            <TouchableOpacity
              onPress={addItem}
              disabled={!newItemText.trim()}
              style={[styles.addBtn, !newItemText.trim() && { opacity: 0.45 }]}
              accessibilityLabel="Add packing item"
            >
              <Ionicons name="add" size={18} color={theme.primaryText} />
            </TouchableOpacity>
          </Pressable>
        </View>
      )}
    </Pressable>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: { padding: 16, marginBottom: 12, minHeight: 132 },
    front: { justifyContent: 'center' },
    stampBox: {
      position: 'absolute',
      top: 0,
      right: 0,
      width: 38,
      height: 38,
      borderRadius: 12,
      backgroundColor: `${theme.primary}1E`,
      borderWidth: 1,
      borderColor: `${theme.primary}44`,
      alignItems: 'center',
      justifyContent: 'center',
    },
    kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.7, color: theme.primary },
    title: { fontSize: 19, fontWeight: '900', color: theme.textPrimary, marginTop: 4 },
    sub: { fontSize: 12.5, color: theme.textSecondary, marginTop: 2 },
    flipHint: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 12 },
    flipHintText: { fontSize: 12, fontWeight: '700', color: theme.accent },
    back: { gap: 6 },
    backHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 },
    backCount: { fontSize: 12, fontWeight: '800', color: theme.primary },
    checkRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 2 },
    checkMain: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
    checkText: { fontSize: 13.5, fontWeight: '600', color: theme.textPrimary, flex: 1 },
    addRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
    addInput: {
      flex: 1,
      height: 36,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      backgroundColor: theme.surface,
      paddingHorizontal: 10,
      fontSize: 12.5,
      color: theme.textPrimary,
    },
    addBtn: {
      width: 36,
      height: 36,
      borderRadius: 10,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
