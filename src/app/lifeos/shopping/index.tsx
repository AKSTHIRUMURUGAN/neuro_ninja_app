import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { LifeOSMascotChatFab } from '../../../components/lifeos/LifeOSMascotChatFab';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Share,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { shoppingService } from '../../../services/shopping/shopping-service';
import type {
  ShoppingList,
  ShoppingItem,
  GroceryCategory,
} from '../../../services/shopping/shopping-types';
import {
  GROCERY_CATEGORIES,
  GROCERY_CATEGORY_ORDER,
  COMMON_STAPLES,
  GROCERY_PRESETS,
} from '../../../services/shopping/shopping-types';
import {
  formatShoppingListForShare,
  parseQuickShoppingInput,
} from '../../../services/shopping/shopping-parser';
import {
  ShoppingItemSheet,
  type ShoppingItemFormValues,
} from '../../../components/shopping/ShoppingItemSheet';
import { ShoppingListSheet } from '../../../components/shopping/ShoppingListSheet';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { COZY_DETAIL_ICONS } from '../../../constants/cozy-icons';
import { hexToRgba, type NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';
import { useNinjaAlert } from '../../../context/ninja-alert-context';

const FILTER_KEYS: (GroceryCategory | 'all')[] = [
  'all',
  ...GROCERY_CATEGORY_ORDER,
];

export default function ShoppingScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { showToast } = useNinjaAlert();

  const [lists, setLists] = useState<ShoppingList[]>([]);
  const [activeListId, setActiveListId] = useState<string>('');
  const [selectedCat, setSelectedCat] = useState<GroceryCategory | 'all'>('all');
  const [quickText, setQuickText] = useState('');
  const [shopMode, setShopMode] = useState(false);
  const [cartExpanded, setCartExpanded] = useState(false);

  // Modals / Sheets
  const [itemSheetOpen, setItemSheetOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ShoppingItem | null>(null);
  const [showPresetModal, setShowPresetModal] = useState(false);
  const [showListSheet, setShowListSheet] = useState(false);

  // Undo last deleted item
  const [undoItem, setUndoItem] = useState<ShoppingItem | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadData = useCallback(async (preferredListId?: string) => {
    try {
      const allLists = await shoppingService.getLists();
      if (allLists.length === 0) {
        const defaultList = await shoppingService.createList('Weekly Groceries');
        setLists([defaultList]);
        setActiveListId(defaultList.listId);
      } else {
        setLists(allLists);
        setActiveListId((prev) => {
          const target = preferredListId || prev;
          return allLists.some((l) => l.listId === target) ? target : allLists[0].listId;
        });
      }
    } catch (e) {
      console.warn('[ShoppingScreen] load error:', e);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 0);
    return () => {
      clearTimeout(timer);
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, [loadData]);

  const activeList = useMemo(
    () => lists.find((l) => l.listId === activeListId) ?? lists[0] ?? null,
    [lists, activeListId]
  );
  const items = useMemo(() => activeList?.items ?? [], [activeList]);

  const updateActiveItems = useCallback(
    (updater: (prev: ShoppingItem[]) => ShoppingItem[]) => {
      setLists((prevLists) =>
        prevLists.map((l) =>
          l.listId === activeListId ? { ...l, items: updater(l.items ?? []) } : l
        )
      );
    },
    [activeListId]
  );

  // Derived stats
  const totalItems = items.length;
  const checkedItems = useMemo(() => items.filter((i) => i.isChecked), [items]);
  const uncheckedItems = useMemo(() => items.filter((i) => !i.isChecked), [items]);
  const progressPercent = totalItems > 0 ? Math.round((checkedItems.length / totalItems) * 100) : 0;

  const estimatedTotal = useMemo(() => {
    let sum = 0;
    let hasAny = false;
    for (const it of items) {
      if (typeof it.estimatedPrice === 'number' && it.estimatedPrice > 0) {
        sum += it.estimatedPrice * (it.unit === 'pcs' || it.unit === 'pack' || it.unit === 'box' ? it.quantity : 1);
        hasAny = true;
      }
    }
    return hasAny ? Math.round(sum * 100) / 100 : null;
  }, [items]);

  const filteredUnchecked = useMemo(
    () =>
      uncheckedItems.filter((item) => selectedCat === 'all' || item.category === selectedCat),
    [uncheckedItems, selectedCat]
  );

  const groupedAisles = useMemo(() => {
    const map = new Map<GroceryCategory, ShoppingItem[]>();
    for (const item of filteredUnchecked) {
      const arr = map.get(item.category) ?? [];
      arr.push(item);
      map.set(item.category, arr);
    }
    return GROCERY_CATEGORY_ORDER.filter((k) => map.has(k)).map((k) => ({
      category: k,
      items: map.get(k)!,
    }));
  }, [filteredUnchecked]);

  const uncheckedNameSet = useMemo(
    () => new Set(uncheckedItems.map((i) => i.name.trim().toLowerCase())),
    [uncheckedItems]
  );

  // Live autocomplete suggestions while typing
  const suggestions = useMemo(() => {
    const q = quickText.trim().toLowerCase();
    if (q.length < 2) return [];
    const seen = new Set<string>();
    const out: { name: string; category: GroceryCategory; unit: string; qty: number }[] = [];
    for (const st of COMMON_STAPLES) {
      if (st.name.toLowerCase().includes(q) && !seen.has(st.name.toLowerCase())) {
        seen.add(st.name.toLowerCase());
        out.push(st);
      }
    }
    for (const it of items) {
      const key = it.name.toLowerCase();
      if (key.includes(q) && !seen.has(key)) {
        seen.add(key);
        out.push({ name: it.name, category: it.category, unit: it.unit, qty: it.quantity });
      }
    }
    return out.slice(0, 5);
  }, [quickText, items]);

  const queueUndo = (item: ShoppingItem) => {
    setUndoItem(item);
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    undoTimerRef.current = setTimeout(() => setUndoItem(null), 4500);
  };

  const handleUndoDelete = async () => {
    if (!undoItem) return;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    const restoring = undoItem;
    setUndoItem(null);
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await shoppingService.restoreItem(restoring);
    updateActiveItems((prev) => [restoring, ...prev]);
  };

  const handleQuickAddSubmit = async () => {
    if (!quickText.trim() || !activeListId) return;
    const parsed = parseQuickShoppingInput(quickText);
    if (!parsed.name) return;
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const res = await shoppingService.addOrIncrementItem(
      activeListId,
      parsed.name,
      selectedCat !== 'all' ? selectedCat : parsed.category,
      parsed.quantity,
      parsed.unit
    );
    updateActiveItems((prev) =>
      res.incremented
        ? prev.map((i) => (i.itemId === res.item.itemId ? res.item : i))
        : [res.item, ...prev]
    );
    setQuickText('');
    if (res.incremented) {
      showToast({
        title: 'Quantity Updated',
        message: `${res.item.name} → ${res.item.quantity} ${res.item.unit}`,
        type: 'info',
        icon: 'plus-circle-outline',
      });
    }
  };

  const handleStapleTap = async (staple: (typeof COMMON_STAPLES)[number]) => {
    if (!activeListId) return;
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const res = await shoppingService.addOrIncrementItem(
      activeListId,
      staple.name,
      staple.category,
      staple.qty,
      staple.unit
    );
    updateActiveItems((prev) =>
      res.incremented
        ? prev.map((i) => (i.itemId === res.item.itemId ? res.item : i))
        : [res.item, ...prev]
    );
    setQuickText('');
  };

  const handleToggleCheck = async (item: ShoppingItem) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const nextChecked = !item.isChecked;
    const remainingBefore = uncheckedItems.length;
    updateActiveItems((prev) =>
      prev.map((i) => (i.itemId === item.itemId ? { ...i, isChecked: nextChecked } : i))
    );
    await shoppingService.toggleItemChecked(item.itemId, nextChecked);

    if (nextChecked && remainingBefore === 1 && totalItems > 0) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast({
        title: 'Pantry Stocked! 🎉',
        message: `All ${totalItems} items packed in "${activeList?.name ?? 'Shopping List'}".`,
        type: 'success',
        icon: 'check-decagram',
      });
    }
  };

  const handleStepQuantity = async (item: ShoppingItem, delta: number) => {
    await Haptics.selectionAsync();
    const step = item.unit === 'kg' || item.unit === 'liters' ? 0.5 : 1;
    const nextQty = Math.round((item.quantity + delta * step) * 100) / 100;
    if (nextQty <= 0) {
      await handleDeleteItem(item);
      return;
    }
    updateActiveItems((prev) =>
      prev.map((i) => (i.itemId === item.itemId ? { ...i, quantity: nextQty } : i))
    );
    await shoppingService.updateItemQuantity(item.itemId, nextQty);
  };

  const handleDeleteItem = async (item: ShoppingItem) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    updateActiveItems((prev) => prev.filter((i) => i.itemId !== item.itemId));
    await shoppingService.deleteItem(item.itemId);
    queueUndo(item);
  };

  const handleSaveSheetItem = async (values: ShoppingItemFormValues, editId?: string) => {
    if (!activeListId) return;
    if (editId) {
      await shoppingService.updateItem(editId, {
        name: values.name,
        category: values.category,
        quantity: values.quantity,
        unit: values.unit,
        notes: values.notes,
        estimatedPrice: values.estimatedPrice ?? null,
      });
      updateActiveItems((prev) =>
        prev.map((i) =>
          i.itemId === editId
            ? {
                ...i,
                name: values.name,
                category: values.category,
                quantity: values.quantity,
                unit: values.unit,
                notes: values.notes || undefined,
                estimatedPrice: values.estimatedPrice,
              }
            : i
        )
      );
    } else {
      const added = await shoppingService.addItem(
        activeListId,
        values.name,
        values.category,
        values.quantity,
        values.unit,
        values.notes,
        values.estimatedPrice
      );
      updateActiveItems((prev) => [added, ...prev]);
    }
  };

  const handleImportPreset = async (presetId: string) => {
    if (!activeListId) return;
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const res = await shoppingService.importPreset(activeListId, presetId);
    setShowPresetModal(false);
    await loadData(activeListId);
    showToast({
      title: 'Preset Imported 🛒',
      message: `${res.added} added${res.updated > 0 ? `, ${res.updated} updated` : ''}.`,
      type: 'success',
      icon: 'cart-check',
    });
  };

  const handleShareList = async () => {
    if (!activeList) return;
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const message = formatShoppingListForShare(activeList.name, items);
    await Share.share({ message, title: activeList.name });
  };

  const handleClearChecked = async () => {
    if (!activeListId || checkedItems.length === 0) return;
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const count = checkedItems.length;
    await shoppingService.clearCheckedItems(activeListId);
    updateActiveItems((prev) => prev.filter((i) => !i.isChecked));
    setCartExpanded(false);
    showToast({
      title: 'Cart Cleared',
      message: `Removed ${count} packed item${count === 1 ? '' : 's'}.`,
      type: 'info',
      icon: 'check-all',
    });
  };

  const handleCreateList = async (name: string) => {
    const created = await shoppingService.createList(name);
    setLists((prev) => [created, ...prev]);
    setActiveListId(created.listId);
    setSelectedCat('all');
  };

  const handleRenameList = async (listId: string, name: string) => {
    await shoppingService.renameList(listId, name);
    setLists((prev) => prev.map((l) => (l.listId === listId ? { ...l, name } : l)));
  };

  const handleDeleteList = async (listId: string) => {
    await shoppingService.deleteList(listId);
    setLists((prev) => {
      const next = prev.filter((l) => l.listId !== listId);
      if (listId === activeListId && next.length > 0) {
        setActiveListId(next[0].listId);
      }
      return next;
    });
  };

  const renderItemCard = (item: ShoppingItem) => {
    const meta = GROCERY_CATEGORIES[item.category] ?? GROCERY_CATEGORIES.pantry;
    const catTint = hexToRgba(meta.color, theme.isDark ? 0.16 : 0.12);

    return (
      <View
        key={item.itemId}
        style={[
          styles.itemCard,
          shopMode && styles.itemCardShopMode,
          item.isChecked && styles.itemCardChecked,
        ]}
      >
        <TouchableOpacity
          style={styles.checkTouch}
          onPress={() => void handleToggleCheck(item)}
          hitSlop={8}
        >
          <View
            style={[
              styles.checkbox,
              shopMode && styles.checkboxShopMode,
              item.isChecked && styles.checkboxActive,
            ]}
          >
            {item.isChecked && (
              <MaterialCommunityIcons
                name="check-bold"
                size={shopMode ? 17 : 14}
                color={theme.primaryText}
              />
            )}
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={{ flex: 1 }}
          activeOpacity={0.75}
          onPress={() => {
            setEditingItem(item);
            setItemSheetOpen(true);
          }}
        >
          <Text
            style={[
              styles.itemName,
              shopMode && styles.itemNameShopMode,
              item.isChecked && styles.itemNameChecked,
            ]}
            numberOfLines={2}
          >
            {item.name}
          </Text>
          <View style={styles.itemMetaRow}>
            {selectedCat !== 'all' && (
              <View style={[styles.catBadge, { backgroundColor: catTint }]}>
                <Text
                  style={[
                    styles.catBadgeText,
                    { color: theme.isDark ? meta.color : theme.textPrimary },
                  ]}
                >
                  {meta.label}
                </Text>
              </View>
            )}
            {item.notes ? (
              <Text style={styles.itemNote} numberOfLines={1}>
                {item.notes}
              </Text>
            ) : null}
            {typeof item.estimatedPrice === 'number' && item.estimatedPrice > 0 && (
              <Text style={styles.itemPrice}>${item.estimatedPrice.toFixed(2)}</Text>
            )}
          </View>
        </TouchableOpacity>

        {!item.isChecked ? (
          <View style={styles.inlineStepper}>
            <TouchableOpacity
              style={styles.stepMiniBtn}
              onPress={() => void handleStepQuantity(item, -1)}
              hitSlop={6}
            >
              <MaterialCommunityIcons name="minus" size={14} color={theme.textPrimary} />
            </TouchableOpacity>
            <Text style={styles.stepMiniText} numberOfLines={1}>
              {item.quantity} {item.unit === 'pcs' ? '' : item.unit}
            </Text>
            <TouchableOpacity
              style={styles.stepMiniBtn}
              onPress={() => void handleStepQuantity(item, 1)}
              hitSlop={6}
            >
              <MaterialCommunityIcons name="plus" size={14} color={theme.textPrimary} />
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.deleteTouch}
            onPress={() => void handleDeleteItem(item)}
            hitSlop={8}
          >
            <Ionicons name="trash-outline" size={17} color={theme.danger} />
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <CozyScreenBackdrop moduleColor="#10B981" />

      {/* Cozy Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={theme.textPrimary} />
        </TouchableOpacity>

        <Image
          source={COZY_DETAIL_ICONS.shopping}
          style={styles.headerClayIcon}
          resizeMode="contain"
        />

        <TouchableOpacity style={styles.titleBox} onPress={() => setShowListSheet(true)}>
          <View style={styles.badgeRow}>
            <Text style={styles.badge}>SMART GROCERY</Text>
            <Ionicons name="chevron-down" size={13} color={theme.primary} />
          </View>
          <Text style={styles.title} numberOfLines={1}>
            {activeList?.name ?? 'Shopping List'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.headerIconBtn} onPress={() => void handleShareList()}>
          <Ionicons name="share-outline" size={19} color={theme.textPrimary} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.headerIconBtn, styles.presetHeaderBtn]}
          onPress={() => setShowPresetModal(true)}
        >
          <MaterialCommunityIcons name="lightning-bolt" size={19} color="#F59E0B" />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Cozy Progress & Budget Summary */}
        <View style={styles.progressCard}>
          <View style={styles.progressTopRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.progressLabel}>
                {progressPercent === 100 && totalItems > 0 ? 'ALL DONE!' : 'SHOPPING PROGRESS'}
              </Text>
              <Text style={styles.progressValue}>
                {checkedItems.length} of {totalItems} packed
                {estimatedTotal !== null ? ` · Est. $${estimatedTotal.toFixed(2)}` : ''}
              </Text>
            </View>
            <View style={styles.progressBadge}>
              <Text style={styles.progressBadgeText}>{progressPercent}%</Text>
            </View>
          </View>
          <View style={styles.progressBarTrack}>
            <View style={[styles.progressBarFill, { width: `${progressPercent}%` }]} />
          </View>
        </View>

        {/* Inline Smart Quick-Add Bar */}
        <View style={styles.quickAddBar}>
          <Ionicons name="sparkles-outline" size={18} color={theme.primary} />
          <TextInput
            style={styles.quickAddInput}
            value={quickText}
            onChangeText={setQuickText}
            placeholder='Add item (e.g. "2 kg oats", "6 eggs")'
            placeholderTextColor={theme.textMuted}
            onSubmitEditing={() => void handleQuickAddSubmit()}
            returnKeyType="done"
          />
          {quickText.trim().length > 0 ? (
            <TouchableOpacity
              style={styles.quickSendBtn}
              onPress={() => void handleQuickAddSubmit()}
            >
              <Text style={styles.quickSendText}>Add</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.quickFullBtn}
              onPress={() => {
                setEditingItem(null);
                setItemSheetOpen(true);
              }}
            >
              <Ionicons name="add" size={19} color={theme.primaryText} />
            </TouchableOpacity>
          )}
        </View>

        {/* Live Autocomplete Suggestions */}
        {suggestions.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.suggestionsRow}
          >
            {suggestions.map((s) => (
              <TouchableOpacity
                key={s.name}
                style={styles.suggestionChip}
                onPress={() => void handleStapleTap(s)}
              >
                <MaterialCommunityIcons name="plus" size={13} color={theme.primary} />
                <Text style={styles.suggestionText}>{s.name}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {/* Bring!-style Visual Staple Tiles */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Quick Staples</Text>
          <Text style={styles.sectionSub}>Tap to add or stack qty</Text>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.staplesRow}
        >
          {COMMON_STAPLES.map((staple) => {
            const cat = GROCERY_CATEGORIES[staple.category];
            const inList = uncheckedNameSet.has(staple.name.toLowerCase());
            return (
              <TouchableOpacity
                key={staple.name}
                style={[
                  styles.stapleTile,
                  {
                    backgroundColor: hexToRgba(cat.color, theme.isDark ? 0.14 : 0.10),
                    borderColor: inList ? cat.color : hexToRgba(cat.color, theme.isDark ? 0.35 : 0.24),
                  },
                ]}
                onPress={() => void handleStapleTap(staple)}
                activeOpacity={0.78}
              >
                <View style={styles.stapleTopRow}>
                  <Ionicons name={cat.icon as any} size={15} color={cat.color} />
                  {inList ? (
                    <Ionicons name="checkmark-circle" size={14} color={cat.color} />
                  ) : (
                    <Ionicons name="add" size={14} color={theme.textMuted} />
                  )}
                </View>
                <Text style={styles.stapleTileText} numberOfLines={1}>
                  {staple.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Aisle Filter Chips + Shop Mode Toggle */}
        <View style={styles.filterToolbar}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoriesRow}
          >
            {FILTER_KEYS.map((catKey) => {
              const isSel = selectedCat === catKey;
              const label =
                catKey === 'all' ? 'All Aisles' : GROCERY_CATEGORIES[catKey]?.label ?? catKey;
              return (
                <TouchableOpacity
                  key={catKey}
                  style={[styles.catPill, isSel && styles.catPillActive]}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setSelectedCat(catKey);
                  }}
                >
                  <Text style={[styles.catPillText, isSel && styles.catPillTextActive]}>
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <TouchableOpacity
            style={[styles.shopModeBtn, shopMode && styles.shopModeBtnActive]}
            onPress={() => {
              void Haptics.selectionAsync();
              setShopMode((v) => !v);
            }}
          >
            <MaterialCommunityIcons
              name={shopMode ? 'cart-check' : 'cart-outline'}
              size={15}
              color={shopMode ? theme.primaryText : theme.textSecondary}
            />
            <Text style={[styles.shopModeText, shopMode && { color: theme.primaryText }]}>
              Shop
            </Text>
          </TouchableOpacity>
        </View>

        {/* Active Items (Grouped by Aisle when viewing All Aisles) */}
        {filteredUnchecked.length === 0 ? (
          <View style={styles.emptyBox}>
            <Image
              source={COZY_DETAIL_ICONS.shopping}
              style={{ width: 64, height: 64, opacity: 0.9 }}
              resizeMode="contain"
            />
            <Text style={styles.emptyTitle}>
              {totalItems === 0 ? 'Your basket is cozy & empty' : 'Nothing left in this aisle!'}
            </Text>
            <Text style={styles.emptySub}>
              {totalItems === 0
                ? 'Type above like "2 kg oats" or tap a Quick Staple tile to start.'
                : 'Switch aisles or check your In Cart drawer below.'}
            </Text>
          </View>
        ) : selectedCat === 'all' ? (
          <View style={styles.groupsContainer}>
            {groupedAisles.map(({ category, items: aisleItems }) => {
              const meta = GROCERY_CATEGORIES[category];
              return (
                <View key={category} style={styles.aisleGroup}>
                  <View style={styles.aisleHeader}>
                    <View style={[styles.aisleDot, { backgroundColor: meta.color }]} />
                    <Text style={styles.aisleTitle}>{meta.label}</Text>
                    <Text style={styles.aisleCount}>{aisleItems.length}</Text>
                  </View>
                  <View style={styles.itemsContainer}>{aisleItems.map(renderItemCard)}</View>
                </View>
              );
            })}
          </View>
        ) : (
          <View style={styles.itemsContainer}>{filteredUnchecked.map(renderItemCard)}</View>
        )}

        {/* Collapsible In Cart Drawer */}
        {checkedItems.length > 0 && (
          <View style={styles.cartSection}>
            <View style={styles.cartHeader}>
              <TouchableOpacity
                style={styles.cartToggle}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setCartExpanded((v) => !v);
                }}
              >
                <Ionicons
                  name={cartExpanded ? 'chevron-down' : 'chevron-forward'}
                  size={17}
                  color={theme.textSecondary}
                />
                <Text style={styles.cartTitle}>In Cart ({checkedItems.length})</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.clearCartBtn} onPress={() => void handleClearChecked()}>
                <Text style={styles.clearCartText}>Clear</Text>
              </TouchableOpacity>
            </View>
            {cartExpanded && (
              <View style={styles.itemsContainer}>{checkedItems.map(renderItemCard)}</View>
            )}
          </View>
        )}
      </ScrollView>

      {/* Cozy Undo Delete Banner */}
      {undoItem && (
        <View style={styles.undoBar}>
          <Text style={styles.undoText} numberOfLines={1}>
            Removed &ldquo;{undoItem.name}&rdquo;
          </Text>
          <TouchableOpacity style={styles.undoBtn} onPress={() => void handleUndoDelete()}>
            <Text style={styles.undoBtnText}>Undo</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Add / Edit Item Bottom Sheet */}
      <ShoppingItemSheet
        visible={itemSheetOpen}
        editingItem={editingItem}
        initialName={quickText}
        defaultCategory={selectedCat === 'all' ? 'pantry' : selectedCat}
        onClose={() => setItemSheetOpen(false)}
        onSave={handleSaveSheetItem}
        onDelete={handleDeleteItem}
      />

      {/* List Switcher / Manage Sheet */}
      <ShoppingListSheet
        visible={showListSheet}
        lists={lists}
        activeListId={activeListId}
        onClose={() => setShowListSheet(false)}
        onSelectList={(id) => {
          setActiveListId(id);
          setSelectedCat('all');
        }}
        onCreateList={(name) => void handleCreateList(name)}
        onRenameList={(id, name) => void handleRenameList(id, name)}
        onDeleteList={(id) => void handleDeleteList(id)}
      />

      {/* Preset Importer Modal */}
      <Modal
        visible={showPresetModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowPresetModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setShowPresetModal(false)}
          />
          <View style={styles.modalSheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.modalTitle}>Import Nutrition Stack</Text>
            <Text style={styles.modalSub}>
              Smart-merges into your current list (duplicates increment qty):
            </Text>

            {GROCERY_PRESETS.map((p) => (
              <TouchableOpacity
                key={p.id}
                style={styles.presetCard}
                onPress={() => void handleImportPreset(p.id)}
              >
                <View style={styles.presetIconBox}>
                  <Ionicons name={p.icon as any} size={22} color={theme.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.presetTitle}>{p.name}</Text>
                  <Text style={styles.presetDesc}>{p.desc}</Text>
                  <Text style={styles.presetCount}>{p.items.length} curated items</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
              </TouchableOpacity>
            ))}

            <TouchableOpacity
              style={styles.modalCloseBtn}
              onPress={() => setShowPresetModal(false)}
            >
              <Text style={styles.modalCloseText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <LifeOSMascotChatFab buddy="kani" domain="Shopping & Spending" />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: theme.bg },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      paddingVertical: 10,
      gap: 8,
    },
    backBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: theme.glassSurface ?? theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerClayIcon: { width: 34, height: 34 },
    titleBox: { flex: 1 },
    badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    badge: { fontSize: 9.5, fontWeight: '800', color: theme.primary, letterSpacing: 1 },
    title: { fontSize: 17.5, fontWeight: '900', color: theme.textPrimary },
    headerIconBtn: {
      width: 36,
      height: 36,
      borderRadius: 12,
      backgroundColor: theme.glassSurface ?? theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    presetHeaderBtn: {
      backgroundColor: hexToRgba('#F59E0B', theme.isDark ? 0.16 : 0.12),
      borderColor: hexToRgba('#F59E0B', 0.35),
    },
    scroll: { paddingHorizontal: 14, paddingTop: 4, paddingBottom: 90, gap: 12 },
    progressCard: {
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 22,
      padding: 15,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
      shadowColor: theme.ambientGlow ?? theme.primarySoft,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: theme.isDark ? 0.5 : 0.85,
      shadowRadius: 14,
      elevation: theme.isDark ? 3 : 2,
    },
    progressTopRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 10,
    },
    progressLabel: { fontSize: 10.5, fontWeight: '800', color: theme.textMuted, letterSpacing: 0.8 },
    progressValue: { fontSize: 15.5, fontWeight: '800', color: theme.textPrimary, marginTop: 2 },
    progressBadge: {
      backgroundColor: theme.primarySoft,
      paddingHorizontal: 11,
      paddingVertical: 5,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: theme.primaryGlow,
    },
    progressBadgeText: { fontSize: 12, fontWeight: '900', color: theme.primary },
    progressBarTrack: {
      height: 8,
      backgroundColor: theme.surface,
      borderRadius: 999,
      overflow: 'hidden',
    },
    progressBarFill: {
      height: '100%',
      backgroundColor: theme.primary,
      borderRadius: 999,
    },
    quickAddBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 18,
      paddingLeft: 13,
      paddingRight: 7,
      paddingVertical: 7,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    quickAddInput: {
      flex: 1,
      color: theme.textPrimary,
      fontSize: 14,
      paddingVertical: 6,
      fontWeight: '600',
    },
    quickSendBtn: {
      backgroundColor: theme.primary,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 12,
    },
    quickSendText: { fontSize: 12.5, fontWeight: '800', color: theme.primaryText },
    quickFullBtn: {
      width: 34,
      height: 34,
      borderRadius: 12,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    suggestionsRow: { gap: 8, paddingVertical: 2 },
    suggestionChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: theme.primarySoft,
      borderWidth: 1,
      borderColor: theme.primary,
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 999,
    },
    suggestionText: { fontSize: 12, fontWeight: '700', color: theme.primary },
    sectionHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      marginTop: 2,
    },
    sectionTitle: { fontSize: 13, fontWeight: '900', color: theme.textPrimary },
    sectionSub: { fontSize: 11, color: theme.textMuted },
    staplesRow: { gap: 8, paddingBottom: 2 },
    stapleTile: {
      minWidth: 108,
      paddingHorizontal: 11,
      paddingVertical: 9,
      borderRadius: 16,
      borderWidth: 1,
      gap: 4,
    },
    stapleTopRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    stapleTileText: { fontSize: 12, fontWeight: '800', color: theme.textPrimary },
    filterToolbar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 2,
    },
    categoriesRow: { gap: 7, paddingRight: 4 },
    catPill: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: theme.glassSurface ?? theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    catPillActive: {
      backgroundColor: theme.primarySoft,
      borderColor: theme.primary,
    },
    catPillText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary },
    catPillTextActive: { color: theme.primary, fontWeight: '800' },
    shopModeBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: theme.glassSurface ?? theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    shopModeBtnActive: {
      backgroundColor: theme.primary,
      borderColor: theme.primary,
    },
    shopModeText: { fontSize: 11.5, fontWeight: '800', color: theme.textSecondary },
    groupsContainer: { gap: 14 },
    aisleGroup: { gap: 7 },
    aisleHeader: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 2 },
    aisleDot: { width: 8, height: 8, borderRadius: 4 },
    aisleTitle: { fontSize: 12.5, fontWeight: '800', color: theme.textSecondary },
    aisleCount: {
      fontSize: 11,
      fontWeight: '800',
      color: theme.textMuted,
      backgroundColor: theme.surface,
      paddingHorizontal: 7,
      paddingVertical: 1,
      borderRadius: 999,
    },
    itemsContainer: { gap: 8 },
    itemCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 20,
      paddingHorizontal: 12,
      paddingVertical: 11,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
      gap: 10,
      shadowColor: theme.ambientGlow ?? theme.primarySoft,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: theme.isDark ? 0.35 : 0.7,
      shadowRadius: 10,
      elevation: theme.isDark ? 2 : 1,
    },
    itemCardShopMode: { paddingVertical: 15, borderRadius: 22 },
    itemCardChecked: {
      opacity: 0.65,
      backgroundColor: theme.surface,
    },
    checkTouch: { padding: 2 },
    checkbox: {
      width: 24,
      height: 24,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: theme.textMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxShopMode: { width: 28, height: 28, borderRadius: 14 },
    checkboxActive: {
      backgroundColor: theme.primary,
      borderColor: theme.primary,
    },
    itemName: { fontSize: 14.5, fontWeight: '700', color: theme.textPrimary },
    itemNameShopMode: { fontSize: 16, fontWeight: '800' },
    itemNameChecked: { textDecorationLine: 'line-through', color: theme.textMuted },
    itemMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3, flexWrap: 'wrap' },
    catBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
    catBadgeText: { fontSize: 10, fontWeight: '700' },
    itemNote: { fontSize: 11, color: theme.textMuted, flexShrink: 1 },
    itemPrice: { fontSize: 11, fontWeight: '800', color: theme.primary },
    inlineStepper: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.surface,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 3,
      paddingVertical: 3,
      gap: 4,
    },
    stepMiniBtn: {
      width: 26,
      height: 26,
      borderRadius: 13,
      backgroundColor: theme.glassSurface ?? theme.card,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepMiniText: {
      fontSize: 11.5,
      fontWeight: '800',
      color: theme.textPrimary,
      minWidth: 20,
      textAlign: 'center',
    },
    deleteTouch: { padding: 6 },
    emptyBox: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 36,
      paddingHorizontal: 20,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 6,
    },
    emptyTitle: { fontSize: 16, fontWeight: '800', color: theme.textPrimary, marginTop: 4 },
    emptySub: { fontSize: 12.5, color: theme.textMuted, textAlign: 'center', lineHeight: 18 },
    cartSection: {
      marginTop: 6,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: theme.cardBorder,
      gap: 8,
    },
    cartHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    cartToggle: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
    cartTitle: { fontSize: 13.5, fontWeight: '800', color: theme.textSecondary },
    clearCartBtn: {
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: hexToRgba(theme.danger, 0.12),
      borderWidth: 1,
      borderColor: hexToRgba(theme.danger, 0.3),
    },
    clearCartText: { fontSize: 11.5, fontWeight: '800', color: theme.danger },
    undoBar: {
      position: 'absolute',
      left: 16,
      right: 16,
      bottom: 20,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.textPrimary,
      borderRadius: 16,
      paddingHorizontal: 16,
      paddingVertical: 12,
      shadowColor: '#000',
      shadowOpacity: 0.25,
      shadowRadius: 10,
      elevation: 6,
    },
    undoText: { color: theme.bg, fontSize: 13, fontWeight: '700', flex: 1, marginRight: 10 },
    undoBtn: {
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 10,
      backgroundColor: theme.primary,
    },
    undoBtnText: { color: theme.primaryText, fontSize: 12.5, fontWeight: '900' },
    modalBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.48)',
      justifyContent: 'flex-end',
    },
    modalSheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 26,
    },
    sheetHandle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.cardBorder,
      marginBottom: 14,
    },
    modalTitle: { fontSize: 18, fontWeight: '900', color: theme.textPrimary, marginBottom: 4 },
    modalSub: { fontSize: 12.5, color: theme.textSecondary, marginBottom: 14 },
    presetCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 20,
      padding: 13,
      marginBottom: 10,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 12,
    },
    presetIconBox: {
      width: 44,
      height: 44,
      borderRadius: 14,
      backgroundColor: theme.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    presetTitle: { fontSize: 14, fontWeight: '800', color: theme.textPrimary },
    presetDesc: { fontSize: 11.5, color: theme.textSecondary, marginTop: 2 },
    presetCount: { fontSize: 11, fontWeight: '800', color: theme.primary, marginTop: 4 },
    modalCloseBtn: {
      marginTop: 6,
      paddingVertical: 13,
      borderRadius: 16,
      alignItems: 'center',
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    modalCloseText: { fontSize: 14, fontWeight: '800', color: theme.textSecondary },
  });
