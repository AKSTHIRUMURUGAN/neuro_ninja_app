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
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { getCozyCardStyle } from '../ui/CozyGlassKit';
import { CozyGoldXpPop } from '../ui/CozyMotionKit';
import { CozyIcon } from '../ui/CozyIcon';
import type { CozyIconName } from '../../constants/cozy-icons';
import type { NinjaThemeTokens } from '../../constants/theme';

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface CozyPostcard {
  id: string;
  title: string;
  subtitle: string;
  stamp: CozyIconName;
  items: ChecklistItem[];
  updatedAt: string;
}

interface FlipTripPostcardProps {
  title?: string;
  subtitle?: string;
  initialItems?: ChecklistItem[];
}

const STORAGE_KEY_V2 = '@nn_cozy_postcards_v2';
const ACTIVE_CARD_KEY = '@nn_cozy_postcards_active_v2';
const LEGACY_STORAGE_KEY = '@nn_flip_packing_items_v1';

const STAMP_OPTIONS: { name: CozyIconName; label: string }[] = [
  { name: 'goal', label: 'Goal' },
  { name: 'calendar', label: 'Trip' },
  { name: 'body', label: 'Body' },
  { name: 'arena', label: 'Study' },
  { name: 'mind', label: 'Mind' },
  { name: 'shopping', label: 'Shop' },
  { name: 'focus', label: 'Focus' },
  { name: 'habit', label: 'Habit' },
];

const DEFAULT_ITEMS: ChecklistItem[] = [
  { id: '1', label: 'Charger & power bank', done: true },
  { id: '2', label: 'Water bottle', done: false },
  { id: '3', label: 'ID & tickets', done: false },
  { id: '4', label: 'Headphones', done: false },
];

interface PostcardPreset {
  label: string;
  title: string;
  subtitle: string;
  stamp: CozyIconName;
  items: string[];
}

const STARTER_PRESETS: PostcardPreset[] = [
  {
    label: 'Weekend Trip',
    title: 'Weekend Trip',
    subtitle: 'Tap postcard to flip packing list',
    stamp: 'calendar',
    items: ['Charger & power bank', 'Water bottle', 'ID & tickets', 'Headphones'],
  },
  {
    label: 'Study / Exam Kit',
    title: 'Study / Exam Kit',
    subtitle: 'Everything needed for deep study',
    stamp: 'arena',
    items: ['Notebook & pens', 'Laptop + charger', 'Water bottle', 'Earplugs'],
  },
  {
    label: 'Gym Bag',
    title: 'Gym Bag',
    subtitle: 'Ready for a solid workout',
    stamp: 'body',
    items: ['Running shoes', 'Towel', 'Water bottle', 'Change of clothes'],
  },
  {
    label: 'Quick Errands',
    title: 'Quick Errands',
    subtitle: 'Fast outdoor checklist',
    stamp: 'shopping',
    items: ['Wallet & keys', 'Reusable bag', 'Shopping list', 'Sunglasses'],
  },
];

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function FlipTripPostcard({
  title = 'Weekend Trip',
  subtitle = 'Tap postcard to flip packing list',
  initialItems = DEFAULT_ITEMS,
}: FlipTripPostcardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const [cards, setCards] = useState<CozyPostcard[]>([
    {
      id: 'default-trip',
      title,
      subtitle,
      stamp: 'calendar',
      items: initialItems,
      updatedAt: new Date().toISOString(),
    },
  ]);
  const [activeId, setActiveId] = useState<string>('default-trip');
  const [flipped, setFlipped] = useState(false);

  // Add / inline edit checklist item state
  const [newItemText, setNewItemText] = useState('');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingItemText, setEditingItemText] = useState('');
  const [xpPopKey, setXpPopKey] = useState(0);

  // Create / Edit Postcard modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftSubtitle, setDraftSubtitle] = useState('');
  const [draftStamp, setDraftStamp] = useState<CozyIconName>('goal');
  const [draftPresetItems, setDraftPresetItems] = useState<string[] | null>(null);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      try {
        const [rawV2, savedActive] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEY_V2),
          AsyncStorage.getItem(ACTIVE_CARD_KEY),
        ]);

        if (rawV2) {
          const parsed = JSON.parse(rawV2) as CozyPostcard[];
          if (Array.isArray(parsed) && mounted) {
            setCards(parsed);
            if (savedActive && parsed.some((c) => c.id === savedActive)) {
              setActiveId(savedActive);
            } else if (parsed[0]) {
              setActiveId(parsed[0].id);
            }
            return;
          }
        }

        // Migrate legacy single-card checklist if present
        const rawLegacy = await AsyncStorage.getItem(LEGACY_STORAGE_KEY);
        let migratedItems = initialItems;
        if (rawLegacy) {
          const parsedLegacy = JSON.parse(rawLegacy) as ChecklistItem[];
          if (Array.isArray(parsedLegacy) && parsedLegacy.length > 0) {
            migratedItems = parsedLegacy;
          }
        }

        const initialCard: CozyPostcard = {
          id: 'default-trip',
          title,
          subtitle,
          stamp: 'calendar',
          items: migratedItems,
          updatedAt: new Date().toISOString(),
        };
        if (mounted) {
          setCards([initialCard]);
          setActiveId(initialCard.id);
        }
        await AsyncStorage.setItem(STORAGE_KEY_V2, JSON.stringify([initialCard]));
      } catch {
        // Ignore storage read errors
      }
    })();

    return () => {
      mounted = false;
    };
  }, [initialItems, subtitle, title]);

  const persistCards = (nextCards: CozyPostcard[], nextActiveId?: string) => {
    setCards(nextCards);
    void AsyncStorage.setItem(STORAGE_KEY_V2, JSON.stringify(nextCards));
    if (nextActiveId !== undefined) {
      setActiveId(nextActiveId);
      void AsyncStorage.setItem(ACTIVE_CARD_KEY, nextActiveId);
    }
  };

  const activeCard = cards.find((c) => c.id === activeId) ?? cards[0] ?? null;

  const selectCard = (id: string) => {
    if (id === activeId) return;
    void Haptics.selectionAsync();
    setActiveId(id);
    setFlipped(false);
    setEditingItemId(null);
    setNewItemText('');
    void AsyncStorage.setItem(ACTIVE_CARD_KEY, id);
  };

  const updateActiveItems = (updater: (prev: ChecklistItem[]) => ChecklistItem[]) => {
    if (!activeCard) return;
    const nextCards = cards.map((card) =>
      card.id === activeCard.id
        ? {
            ...card,
            items: updater(card.items),
            updatedAt: new Date().toISOString(),
          }
        : card
    );
    persistCards(nextCards);
  };

  const toggleFlip = () => {
    void Haptics.selectionAsync();
    setEditingItemId(null);
    setFlipped((f) => !f);
  };

  const toggleItem = (id: string) => {
    void Haptics.selectionAsync();
    const target = activeCard?.items.find((it) => it.id === id);
    if (target && !target.done) {
      setXpPopKey((k) => k + 1);
    }
    updateActiveItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, done: !it.done } : it))
    );
  };

  const addItem = () => {
    const label = newItemText.trim();
    if (!label) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    updateActiveItems((prev) => [
      ...prev,
      { id: createId('item'), label, done: false },
    ]);
    setNewItemText('');
  };

  const removeItem = (id: string) => {
    void Haptics.selectionAsync();
    if (editingItemId === id) setEditingItemId(null);
    updateActiveItems((prev) => prev.filter((it) => it.id !== id));
  };

  const startEditItem = (item: ChecklistItem) => {
    void Haptics.selectionAsync();
    setEditingItemId(item.id);
    setEditingItemText(item.label);
  };

  const saveEditItem = () => {
    if (!editingItemId) return;
    const trimmed = editingItemText.trim();
    if (!trimmed) {
      setEditingItemId(null);
      return;
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    updateActiveItems((prev) =>
      prev.map((it) => (it.id === editingItemId ? { ...it, label: trimmed } : it))
    );
    setEditingItemId(null);
    setEditingItemText('');
  };

  const resetAllItems = () => {
    if (!activeCard || activeCard.items.every((i) => !i.done)) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    updateActiveItems((prev) => prev.map((it) => ({ ...it, done: false })));
  };

  const openCreateModal = () => {
    void Haptics.selectionAsync();
    setEditingCardId(null);
    setDraftTitle('');
    setDraftSubtitle('');
    setDraftStamp('goal');
    setDraftPresetItems(null);
    setModalVisible(true);
  };

  const openEditModal = (card: CozyPostcard) => {
    void Haptics.selectionAsync();
    setEditingCardId(card.id);
    setDraftTitle(card.title);
    setDraftSubtitle(card.subtitle);
    setDraftStamp(card.stamp);
    setDraftPresetItems(null);
    setModalVisible(true);
  };

  const applyPreset = (preset: PostcardPreset) => {
    void Haptics.selectionAsync();
    setDraftTitle(preset.title);
    setDraftSubtitle(preset.subtitle);
    setDraftStamp(preset.stamp);
    setDraftPresetItems(preset.items);
  };

  const savePostcardModal = () => {
    const cleanTitle = draftTitle.trim();
    if (!cleanTitle) return;
    const cleanSubtitle =
      draftSubtitle.trim() || 'Tap postcard to flip checklist';
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    if (editingCardId) {
      const nextCards = cards.map((card) =>
        card.id === editingCardId
          ? {
              ...card,
              title: cleanTitle,
              subtitle: cleanSubtitle,
              stamp: draftStamp,
              updatedAt: new Date().toISOString(),
            }
          : card
      );
      persistCards(nextCards);
    } else {
      const newCard: CozyPostcard = {
        id: createId('card'),
        title: cleanTitle,
        subtitle: cleanSubtitle,
        stamp: draftStamp,
        items: (draftPresetItems ?? []).map((label) => ({
          id: createId('item'),
          label,
          done: false,
        })),
        updatedAt: new Date().toISOString(),
      };
      const nextCards = [...cards, newCard];
      persistCards(nextCards, newCard.id);
      setFlipped(false);
    }
    setModalVisible(false);
  };

  const confirmDeleteCard = (card: CozyPostcard) => {
    void Haptics.selectionAsync();
    Alert.alert(
      'Delete Postcard?',
      `Remove "${card.title}" and its ${card.items.length} checklist items?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            const nextCards = cards.filter((c) => c.id !== card.id);
            const nextActive = nextCards[0]?.id ?? '';
            persistCards(nextCards, nextActive);
            setFlipped(false);
            setEditingItemId(null);
          },
        },
      ]
    );
  };

  const doneCount = activeCard
    ? activeCard.items.filter((i) => i.done).length
    : 0;

  return (
    <View style={styles.wrapper}>
      <CozyGoldXpPop label="+10 XP" triggerKey={xpPopKey} />
      {/* Multi-Card Deck Bar */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.deckBar}
      >
        {cards.map((card) => {
          const isActive = activeCard?.id === card.id;
          const cardDone = card.items.filter((i) => i.done).length;
          return (
            <TouchableOpacity
              key={card.id}
              onPress={() => selectCard(card.id)}
              activeOpacity={0.85}
              style={[
                styles.deckPill,
                isActive && styles.deckPillActive,
              ]}
            >
              <CozyIcon name={card.stamp} size={16} bare />
              <Text
                style={[
                  styles.deckPillText,
                  isActive && styles.deckPillTextActive,
                ]}
                numberOfLines={1}
              >
                {card.title}
              </Text>
              <View style={[styles.deckCountBadge, isActive && styles.deckCountBadgeActive]}>
                <Text style={[styles.deckCountText, isActive && styles.deckCountTextActive]}>
                  {cardDone}/{card.items.length}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}

        <TouchableOpacity
          onPress={openCreateModal}
          activeOpacity={0.85}
          style={styles.newCardPill}
          accessibilityLabel="Create new postcard"
        >
          <Ionicons name="add" size={15} color={theme.primary} />
          <Text style={styles.newCardPillText}>New</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Active Postcard */}
      {!activeCard ? (
        <View style={[getCozyCardStyle(theme), styles.emptyCard]}>
          <CozyIcon name="goal" size={38} bare />
          <Text style={styles.emptyTitle}>No Postcards Yet</Text>
          <Text style={styles.emptySub}>
            Create a packing list, study kit, or daily routine postcard.
          </Text>
          <TouchableOpacity onPress={openCreateModal} style={styles.emptyBtn}>
            <Ionicons name="add" size={16} color={theme.primaryText} />
            <Text style={styles.emptyBtnText}>Create Postcard</Text>
          </TouchableOpacity>
        </View>
      ) : !flipped ? (
        <Pressable
          onPress={toggleFlip}
          style={[getCozyCardStyle(theme), styles.card]}
        >
          <View style={styles.front}>
            <View style={styles.frontTopRight}>
              <TouchableOpacity
                onPress={(e) => {
                  e.stopPropagation();
                  openEditModal(activeCard);
                }}
                style={styles.iconActionBtn}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                accessibilityLabel={`Edit ${activeCard.title}`}
              >
                <Ionicons name="pencil-outline" size={15} color={theme.textSecondary} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={(e) => {
                  e.stopPropagation();
                  confirmDeleteCard(activeCard);
                }}
                style={styles.iconActionBtn}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                accessibilityLabel={`Delete ${activeCard.title}`}
              >
                <Ionicons name="trash-outline" size={15} color={theme.danger} />
              </TouchableOpacity>
              <View style={styles.stampBox}>
                <CozyIcon name={activeCard.stamp} size={28} bare />
              </View>
            </View>

            <View style={styles.frontTextCol}>
              <Text style={styles.kicker}>
                POSTCARD · {doneCount}/{activeCard.items.length} DONE
              </Text>
              <Text style={styles.title} numberOfLines={1}>
                {activeCard.title}
              </Text>
              <Text style={styles.sub} numberOfLines={2}>
                {activeCard.subtitle}
              </Text>
            </View>

            <View style={styles.flipHint}>
              <Ionicons name="sync-outline" size={13} color={theme.accent} />
              <Text style={styles.flipHintText}>Tap to flip</Text>
            </View>
          </View>
        </Pressable>
      ) : (
        <View style={[getCozyCardStyle(theme), styles.card]}>
          <View style={styles.back}>
            <View style={styles.backHeader}>
              <View style={styles.backTitleRow}>
                <CozyIcon name={activeCard.stamp} size={18} bare />
                <Text style={styles.kicker} numberOfLines={1}>
                  {activeCard.title.toUpperCase()}
                </Text>
                <Text style={styles.backCount}>
                  {doneCount}/{activeCard.items.length}
                </Text>
              </View>

              <View style={styles.backActions}>
                {doneCount > 0 ? (
                  <TouchableOpacity
                    onPress={resetAllItems}
                    style={styles.backPillBtn}
                    accessibilityLabel="Uncheck all items"
                  >
                    <Ionicons name="refresh-outline" size={13} color={theme.textSecondary} />
                    <Text style={styles.backPillText}>Reset</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  onPress={() => openEditModal(activeCard)}
                  style={styles.iconActionBtn}
                  accessibilityLabel="Edit postcard"
                >
                  <Ionicons name="pencil-outline" size={15} color={theme.textSecondary} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={toggleFlip}
                  style={styles.backFlipBtn}
                  accessibilityLabel="Flip postcard"
                >
                  <Ionicons name="sync-outline" size={13} color={theme.primary} />
                  <Text style={styles.backFlipText}>Flip</Text>
                </TouchableOpacity>
              </View>
            </View>

            {activeCard.items.length === 0 ? (
              <Text style={styles.emptyItemsText}>
                No items yet — add your first item below.
              </Text>
            ) : (
              activeCard.items.map((it) => (
                <View key={it.id} style={styles.checkRow}>
                  {editingItemId === it.id ? (
                    <View style={styles.inlineEditRow}>
                      <TextInput
                        style={styles.inlineEditInput}
                        value={editingItemText}
                        onChangeText={setEditingItemText}
                        onSubmitEditing={saveEditItem}
                        returnKeyType="done"
                        autoFocus
                      />
                      <TouchableOpacity
                        onPress={saveEditItem}
                        style={styles.inlineSaveBtn}
                        accessibilityLabel="Save item"
                      >
                        <Ionicons name="checkmark" size={16} color={theme.primaryText} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => setEditingItemId(null)}
                        style={styles.iconActionBtn}
                        accessibilityLabel="Cancel edit"
                      >
                        <Ionicons name="close" size={16} color={theme.textMuted} />
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <>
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
                            it.done && {
                              textDecorationLine: 'line-through',
                              color: theme.textMuted,
                            },
                          ]}
                          numberOfLines={2}
                        >
                          {it.label}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => startEditItem(it)}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        accessibilityLabel={`Edit ${it.label}`}
                      >
                        <Ionicons
                          name="pencil-outline"
                          size={14}
                          color={theme.textMuted}
                        />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => removeItem(it.id)}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        accessibilityLabel={`Remove ${it.label}`}
                      >
                        <Ionicons
                          name="close-circle-outline"
                          size={16}
                          color={theme.textMuted}
                        />
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              ))
            )}

            {/* Inline Add New Checklist Item */}
            <View style={styles.addRow}>
              <TextInput
                style={styles.addInput}
                placeholder="Add checklist item..."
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
                accessibilityLabel="Add checklist item"
              >
                <Ionicons name="add" size={18} color={theme.primaryText} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      {/* Create / Edit Postcard Modal */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setModalVisible(false)}
        >
          <Pressable
            style={[getCozyCardStyle(theme), styles.modalCard]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingCardId ? 'Edit Postcard' : 'New Postcard'}
              </Text>
              <TouchableOpacity
                onPress={() => setModalVisible(false)}
                accessibilityLabel="Close modal"
              >
                <Ionicons name="close" size={20} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            {!editingCardId ? (
              <View style={styles.presetSection}>
                <Text style={styles.modalLabel}>STARTER TEMPLATES</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.presetRow}
                >
                  {STARTER_PRESETS.map((preset) => (
                    <TouchableOpacity
                      key={preset.label}
                      onPress={() => applyPreset(preset)}
                      style={styles.presetChip}
                    >
                      <CozyIcon name={preset.stamp} size={15} bare />
                      <Text style={styles.presetChipText}>{preset.label}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            ) : null}

            <Text style={styles.modalLabel}>TITLE</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g. Weekend Trip, Exam Kit..."
              placeholderTextColor={theme.textMuted}
              value={draftTitle}
              onChangeText={setDraftTitle}
            />

            <Text style={styles.modalLabel}>SUBTITLE</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Short description..."
              placeholderTextColor={theme.textMuted}
              value={draftSubtitle}
              onChangeText={setDraftSubtitle}
            />

            <Text style={styles.modalLabel}>POSTAGE STAMP</Text>
            <View style={styles.stampGrid}>
              {STAMP_OPTIONS.map((opt) => {
                const selected = draftStamp === opt.name;
                return (
                  <TouchableOpacity
                    key={opt.name}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setDraftStamp(opt.name);
                    }}
                    style={[
                      styles.stampOption,
                      selected && styles.stampOptionSelected,
                    ]}
                  >
                    <CozyIcon name={opt.name} size={22} bare />
                    <Text
                      style={[
                        styles.stampOptionText,
                        selected && { color: theme.primary, fontWeight: '800' },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                onPress={() => setModalVisible(false)}
                style={styles.modalCancelBtn}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={savePostcardModal}
                disabled={!draftTitle.trim()}
                style={[
                  styles.modalSaveBtn,
                  !draftTitle.trim() && { opacity: 0.45 },
                ]}
              >
                <Text style={styles.modalSaveText}>
                  {editingCardId ? 'Save Changes' : 'Create Postcard'}
                </Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    wrapper: { marginBottom: 12 },
    deckBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingBottom: 8,
    },
    deckPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    deckPillActive: {
      backgroundColor: `${theme.primary}18`,
      borderColor: theme.primary,
    },
    deckPillText: {
      fontSize: 12,
      fontWeight: '700',
      color: theme.textSecondary,
      maxWidth: 110,
    },
    deckPillTextActive: {
      color: theme.primary,
      fontWeight: '800',
    },
    deckCountBadge: {
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: 999,
      backgroundColor: `${theme.textMuted}18`,
    },
    deckCountBadgeActive: {
      backgroundColor: `${theme.primary}25`,
    },
    deckCountText: {
      fontSize: 10,
      fontWeight: '700',
      color: theme.textMuted,
    },
    deckCountTextActive: {
      color: theme.primary,
    },
    newCardPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: `${theme.primary}88`,
      backgroundColor: `${theme.primary}0D`,
    },
    newCardPillText: {
      fontSize: 12,
      fontWeight: '800',
      color: theme.primary,
    },
    card: { padding: 16, minHeight: 136 },
    emptyCard: {
      padding: 20,
      alignItems: 'center',
      gap: 8,
    },
    emptyTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: theme.textPrimary,
      marginTop: 4,
    },
    emptySub: {
      fontSize: 12.5,
      color: theme.textSecondary,
      textAlign: 'center',
    },
    emptyBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 6,
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 12,
      backgroundColor: theme.primary,
    },
    emptyBtnText: {
      fontSize: 13,
      fontWeight: '800',
      color: theme.primaryText,
    },
    front: { justifyContent: 'center' },
    frontTopRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      position: 'absolute',
      top: 0,
      right: 0,
      zIndex: 2,
    },
    frontTextCol: { paddingRight: 112 },
    iconActionBtn: {
      width: 28,
      height: 28,
      borderRadius: 9,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stampBox: {
      width: 42,
      height: 42,
      borderRadius: 12,
      backgroundColor: `${theme.primary}18`,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: `${theme.primary}55`,
      alignItems: 'center',
      justifyContent: 'center',
    },
    kicker: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.7,
      color: theme.primary,
      flexShrink: 1,
    },
    title: { fontSize: 19, fontWeight: '900', color: theme.textPrimary, marginTop: 4 },
    sub: { fontSize: 12.5, color: theme.textSecondary, marginTop: 2 },
    flipHint: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 12 },
    flipHintText: { fontSize: 12, fontWeight: '700', color: theme.accent },
    back: { gap: 8 },
    backHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 8,
      marginBottom: 2,
    },
    backTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      flex: 1,
    },
    backCount: { fontSize: 11.5, fontWeight: '800', color: theme.primary },
    backActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    backPillBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      height: 28,
      borderRadius: 9,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    backPillText: {
      fontSize: 11,
      fontWeight: '700',
      color: theme.textSecondary,
    },
    backFlipBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 9,
      height: 28,
      borderRadius: 9,
      backgroundColor: `${theme.primary}18`,
      borderWidth: 1,
      borderColor: `${theme.primary}44`,
    },
    backFlipText: {
      fontSize: 11,
      fontWeight: '800',
      color: theme.primary,
    },
    emptyItemsText: {
      fontSize: 12.5,
      color: theme.textMuted,
      fontStyle: 'italic',
      paddingVertical: 6,
    },
    checkRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      paddingVertical: 2,
    },
    checkMain: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
    checkText: { fontSize: 13.5, fontWeight: '600', color: theme.textPrimary, flex: 1 },
    inlineEditRow: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    inlineEditInput: {
      flex: 1,
      height: 34,
      borderRadius: 9,
      borderWidth: 1,
      borderColor: theme.primary,
      backgroundColor: theme.surface,
      paddingHorizontal: 10,
      fontSize: 13,
      color: theme.textPrimary,
    },
    inlineSaveBtn: {
      width: 28,
      height: 28,
      borderRadius: 9,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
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
    modalBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(15, 20, 30, 0.55)',
      justifyContent: 'center',
      padding: 20,
    },
    modalCard: {
      padding: 18,
      gap: 10,
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 2,
    },
    modalTitle: {
      fontSize: 17,
      fontWeight: '900',
      color: theme.textPrimary,
    },
    presetSection: {
      gap: 6,
    },
    presetRow: {
      flexDirection: 'row',
      gap: 8,
    },
    presetChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    presetChipText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: theme.textPrimary,
    },
    modalLabel: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.7,
      color: theme.textSecondary,
      marginTop: 2,
    },
    modalInput: {
      height: 40,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      backgroundColor: theme.surface,
      paddingHorizontal: 12,
      fontSize: 13.5,
      color: theme.textPrimary,
    },
    stampGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    stampOption: {
      width: '23%',
      paddingVertical: 8,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      backgroundColor: theme.surface,
      alignItems: 'center',
      gap: 4,
    },
    stampOptionSelected: {
      borderColor: theme.primary,
      backgroundColor: `${theme.primary}18`,
    },
    stampOptionText: {
      fontSize: 10.5,
      fontWeight: '600',
      color: theme.textSecondary,
    },
    modalFooter: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      gap: 10,
      marginTop: 8,
    },
    modalCancelBtn: {
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      backgroundColor: theme.surface,
    },
    modalCancelText: {
      fontSize: 13,
      fontWeight: '700',
      color: theme.textSecondary,
    },
    modalSaveBtn: {
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 12,
      backgroundColor: theme.primary,
    },
    modalSaveText: {
      fontSize: 13,
      fontWeight: '800',
      color: theme.primaryText,
    },
  });
