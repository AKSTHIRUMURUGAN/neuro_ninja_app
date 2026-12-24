import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import {
  GROCERY_CATEGORIES,
  GROCERY_CATEGORY_ORDER,
  SHOPPING_UNITS,
  type GroceryCategory,
  type ShoppingItem,
} from '../../services/shopping/shopping-types';
import { detectGroceryCategory } from '../../services/shopping/shopping-parser';

export interface ShoppingItemFormValues {
  name: string;
  category: GroceryCategory;
  quantity: number;
  unit: string;
  notes: string;
  estimatedPrice?: number;
}

interface ShoppingItemSheetProps {
  visible: boolean;
  editingItem: ShoppingItem | null;
  initialName?: string;
  defaultCategory?: GroceryCategory;
  onClose: () => void;
  onSave: (values: ShoppingItemFormValues, editId?: string) => void;
  onDelete?: (item: ShoppingItem) => void;
}

export function ShoppingItemSheet({
  visible,
  editingItem,
  initialName = '',
  defaultCategory = 'pantry',
  onClose,
  onSave,
  onDelete,
}: ShoppingItemSheetProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<GroceryCategory>(defaultCategory);
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [unit, setUnit] = useState('pcs');
  const [notes, setNotes] = useState('');
  const [priceText, setPriceText] = useState('');

  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => {
      if (editingItem) {
        setName(editingItem.name);
        setCategory(editingItem.category);
        setCategoryTouched(true);
        setQuantity(editingItem.quantity);
        setUnit(editingItem.unit);
        setNotes(editingItem.notes ?? '');
        setPriceText(editingItem.estimatedPrice != null ? String(editingItem.estimatedPrice) : '');
      } else {
        const startName = initialName.trim();
        setName(startName);
        setCategory(startName ? detectGroceryCategory(startName) : defaultCategory);
        setCategoryTouched(false);
        setQuantity(1);
        setUnit('pcs');
        setNotes('');
        setPriceText('');
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [visible, editingItem, initialName, defaultCategory]);

  const handleNameChange = (val: string) => {
    setName(val);
    if (!categoryTouched && val.trim().length >= 3) {
      setCategory(detectGroceryCategory(val));
    }
  };

  const handleSave = () => {
    const clean = name.trim();
    if (!clean) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const parsedPrice = parseFloat(priceText);
    onSave(
      {
        name: clean,
        category,
        quantity: Math.max(0.5, quantity),
        unit,
        notes: notes.trim(),
        estimatedPrice: Number.isFinite(parsedPrice) && parsedPrice >= 0 ? parsedPrice : undefined,
      },
      editingItem?.itemId
    );
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <Text style={styles.sheetTitle}>
              {editingItem ? 'Edit Item' : 'Add Item to Pantry'}
            </Text>
            <TouchableOpacity style={styles.closeIconBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            <Text style={styles.label}>Item Name</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={handleNameChange}
              placeholder="e.g. Organic Spinach, Greek Yogurt"
              placeholderTextColor={theme.textMuted}
              autoFocus={!editingItem}
              returnKeyType="done"
            />

            <View style={styles.rowSplit}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Quantity</Text>
                <View style={styles.stepperBox}>
                  <TouchableOpacity
                    style={styles.stepBtn}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setQuantity((q) => Math.max(0.5, Math.round((q - (q <= 1 ? 0.5 : 1)) * 10) / 10));
                    }}
                  >
                    <MaterialCommunityIcons name="minus" size={18} color={theme.textPrimary} />
                  </TouchableOpacity>
                  <Text style={styles.stepVal}>{quantity}</Text>
                  <TouchableOpacity
                    style={styles.stepBtn}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setQuantity((q) => Math.round((q + 1) * 10) / 10);
                    }}
                  >
                    <MaterialCommunityIcons name="plus" size={18} color={theme.textPrimary} />
                  </TouchableOpacity>
                </View>
              </View>

              <View style={{ width: 120 }}>
                <Text style={styles.label}>Est. Price (opt.)</Text>
                <TextInput
                  style={styles.input}
                  value={priceText}
                  onChangeText={setPriceText}
                  placeholder="0.00"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="decimal-pad"
                />
              </View>
            </View>

            <Text style={styles.label}>Unit</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsScroll}
            >
              {SHOPPING_UNITS.map((u) => {
                const active = unit === u;
                return (
                  <TouchableOpacity
                    key={u}
                    style={[styles.unitChip, active && styles.unitChipActive]}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setUnit(u);
                    }}
                  >
                    <Text style={[styles.unitText, active && styles.unitTextActive]}>{u}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={styles.label}>Aisle Category</Text>
            <View style={styles.catGrid}>
              {GROCERY_CATEGORY_ORDER.map((catKey) => {
                const meta = GROCERY_CATEGORIES[catKey];
                const active = category === catKey;
                const tintBg = hexToRgba(meta.color, theme.isDark ? 0.18 : 0.12);
                return (
                  <TouchableOpacity
                    key={catKey}
                    style={[
                      styles.catTile,
                      active && {
                        backgroundColor: tintBg,
                        borderColor: meta.color,
                      },
                    ]}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setCategory(catKey);
                      setCategoryTouched(true);
                    }}
                  >
                    <Text
                      style={[
                        styles.catTileText,
                        active && { color: theme.isDark ? meta.color : theme.textPrimary, fontWeight: '800' },
                      ]}
                      numberOfLines={1}
                    >
                      {meta.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.label}>Note (optional)</Text>
            <TextInput
              style={styles.input}
              value={notes}
              onChangeText={setNotes}
              placeholder="Brand, ripeness, store aisle..."
              placeholderTextColor={theme.textMuted}
            />
          </ScrollView>

          <View style={styles.footer}>
            {editingItem && onDelete && (
              <TouchableOpacity
                style={styles.deleteBtn}
                onPress={() => {
                  onDelete(editingItem);
                  onClose();
                }}
              >
                <Ionicons name="trash-outline" size={18} color={theme.danger} />
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.saveBtn, !name.trim() && { opacity: 0.45 }]}
              onPress={handleSave}
              disabled={!name.trim()}
            >
              <Text style={styles.saveText}>
                {editingItem ? 'Save Changes' : 'Add to List'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'flex-end' },
    backdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: 'rgba(0, 0, 0, 0.45)',
    },
    sheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 24,
      maxHeight: '86%',
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.cardBorder,
      marginBottom: 12,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
    },
    sheetTitle: { fontSize: 18, fontWeight: '900', color: theme.textPrimary },
    closeIconBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: { gap: 10, paddingBottom: 14 },
    label: {
      fontSize: 11.5,
      fontWeight: '800',
      color: theme.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
      marginTop: 4,
    },
    input: {
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 14,
      paddingVertical: 11,
      fontSize: 14.5,
      fontWeight: '600',
      color: theme.textPrimary,
    },
    rowSplit: { flexDirection: 'row', gap: 10, alignItems: 'flex-end' },
    stepperBox: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 6,
      paddingVertical: 6,
    },
    stepBtn: {
      width: 34,
      height: 34,
      borderRadius: 12,
      backgroundColor: theme.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepVal: { fontSize: 16, fontWeight: '900', color: theme.textPrimary },
    chipsScroll: { gap: 8, paddingVertical: 2 },
    unitChip: {
      paddingHorizontal: 13,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    unitChipActive: {
      backgroundColor: theme.primarySoft,
      borderColor: theme.primary,
    },
    unitText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
    unitTextActive: { color: theme.primary, fontWeight: '800' },
    catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    catTile: {
      paddingHorizontal: 11,
      paddingVertical: 8,
      borderRadius: 14,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    catTileText: { fontSize: 12, fontWeight: '600', color: theme.textSecondary },
    footer: { flexDirection: 'row', gap: 10, paddingTop: 10 },
    deleteBtn: {
      width: 48,
      height: 48,
      borderRadius: 16,
      backgroundColor: hexToRgba(theme.danger, 0.12),
      borderWidth: 1,
      borderColor: hexToRgba(theme.danger, 0.35),
      alignItems: 'center',
      justifyContent: 'center',
    },
    saveBtn: {
      flex: 1,
      height: 48,
      borderRadius: 16,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    saveText: { fontSize: 15, fontWeight: '900', color: theme.primaryText },
  });
