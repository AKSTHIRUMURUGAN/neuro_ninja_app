import React, { useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { UI_GAME_ICONS } from '../../assets/game-asset-registry';
import type { LandBuildingPlacement } from '../../services/shinobi-realm/realm-engine';
import {
  getBuildingSprite,
  type ShopCategory,
  VILLAGE_SHOP_CATALOG,
  type VillageBuildingMeta,
} from './village-catalog';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

interface VillageShopModalProps {
  visible: boolean;
  onClose: () => void;
  buildings: LandBuildingPlacement[];
  coins: number;
  stone: number;
  onBuyBuilding: (meta: VillageBuildingMeta) => void;
}

const TABS: { key: ShopCategory; label: string; icon: string }[] = [
  { key: 'resources', label: 'Resources', icon: 'gold' },
  { key: 'army', label: 'Army', icon: 'sword-cross' },
  { key: 'defense', label: 'Defenses', icon: 'shield-home' },
  { key: 'decor', label: 'Decor', icon: 'pine-tree' },
];

export function VillageShopModal({
  visible,
  onClose,
  buildings,
  coins,
  stone,
  onBuyBuilding,
}: VillageShopModalProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [tab, setTab] = useState<ShopCategory>('resources');

  const items = VILLAGE_SHOP_CATALOG.filter((b) => b.category === tab);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View>
              <Text style={styles.eyebrow}>SHINOBI BUILDER SHOP</Text>
              <Text style={styles.title}>Construct & Fortify</Text>
            </View>
            <View style={styles.walletRow}>
              <View style={styles.pill}>
                <Image source={UI_GAME_ICONS.res_gold} style={styles.resIcon} resizeMode="contain" />
                <Text style={styles.pillText}>{coins}</Text>
              </View>
              <View style={styles.pill}>
                <Image source={UI_GAME_ICONS.res_stone} style={styles.resIcon} resizeMode="contain" />
                <Text style={styles.pillText}>{stone}</Text>
              </View>
              <Pressable onPress={onClose} style={styles.closeBtn}>
                <MaterialCommunityIcons name="close" size={20} color={theme.textPrimary} />
              </Pressable>
            </View>
          </View>

          <View style={styles.tabRow}>
            {TABS.map((t) => {
              const active = tab === t.key;
              return (
                <Pressable
                  key={t.key}
                  onPress={() => setTab(t.key)}
                  style={[styles.tabBtn, active && styles.tabBtnActive]}
                >
                  <MaterialCommunityIcons
                    name={t.icon as any}
                    size={15}
                    color={active ? '#052E16' : '#94A3B8'}
                  />
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
            {items.map((item) => {
              const ownedCount = buildings.filter(
                (b) => b.definitionId === item.definitionId
              ).length;
              const atCap = ownedCount >= item.maxCount;
              const canAfford = coins >= item.baseCoinCost && stone >= item.baseStoneCost;
              const sprite = getBuildingSprite(item.definitionId, 1);

              return (
                <View key={item.definitionId} style={styles.card}>
                  <Image source={sprite} style={styles.sprite} resizeMode="contain" />
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={styles.cardTop}>
                      <Text style={styles.cardName}>{item.name}</Text>
                      <Text style={styles.capText}>
                        {ownedCount}/{item.maxCount}
                      </Text>
                    </View>
                    <Text style={styles.cardDesc} numberOfLines={2}>
                      {item.description}
                    </Text>
                    <View style={styles.costRow}>
                      <Image source={UI_GAME_ICONS.res_gold} style={styles.costIcon} resizeMode="contain" />
                      <Text style={styles.costText}>{item.baseCoinCost}</Text>
                      <Image source={UI_GAME_ICONS.res_stone} style={[styles.costIcon, { marginLeft: 8 }]} resizeMode="contain" />
                      <Text style={styles.costText}>{item.baseStoneCost}</Text>
                      <Text style={styles.sizeTag}>· {item.width}×{item.height}</Text>
                    </View>
                  </View>
                  <Pressable
                    disabled={atCap || !canAfford}
                    onPress={() => onBuyBuilding(item)}
                    style={[
                      styles.buyBtn,
                      (atCap || !canAfford) && styles.buyBtnDisabled,
                    ]}
                  >
                    <Text style={styles.buyBtnText}>
                      {atCap ? 'Maxed' : canAfford ? 'Buy' : 'Low'}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1.5,
    borderColor: theme.cardBorder,
    padding: 16,
    maxHeight: '78%',
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  eyebrow: { color: theme.primary, fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  title: { color: theme.textPrimary, fontSize: 18, fontWeight: '800' },
  walletRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: theme.cardBorder,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  resIcon: { width: 14, height: 14 },
  pillText: { color: theme.textPrimary, fontSize: 12, fontWeight: '700' },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabRow: {
    flexDirection: 'row',
    gap: 6,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: theme.cardBorder,
    paddingVertical: 8,
    borderRadius: 10,
  },
  tabBtnActive: {
    backgroundColor: theme.primary,
  },
  tabText: { color: theme.textSecondary, fontSize: 12, fontWeight: '700' },
  tabTextActive: { color: '#052E16' },
  list: { gap: 10, paddingBottom: 20 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#1F2937',
    padding: 10,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  sprite: { width: 56, height: 56 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardName: { color: theme.textPrimary, fontSize: 14, fontWeight: '800' },
  capText: { color: theme.info, fontSize: 11, fontWeight: '800' },
  cardDesc: { color: theme.textSecondary, fontSize: 11 },
  costRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  costIcon: { width: 13, height: 13, marginRight: 4 },
  costText: { color: theme.warning, fontSize: 11, fontWeight: '800' },
  sizeTag: { color: theme.textMuted, fontSize: 11, fontWeight: '700', marginLeft: 6 },
  buyBtn: {
    backgroundColor: theme.primary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  buyBtnDisabled: {
    backgroundColor: '#334155',
  },
  buyBtnText: { color: '#052E16', fontWeight: '900', fontSize: 12 },
});
