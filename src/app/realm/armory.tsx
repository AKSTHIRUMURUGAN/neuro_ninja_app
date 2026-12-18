import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { realmEngine, type InventoryResponse } from '@/services/shinobi-realm/realm-engine';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

const CRAFTABLE = [
  { itemId: 'wpn_kunai', name: 'Steel Kunai', cost: '20 Mat · 100c' },
  { itemId: 'helm_iron_mengu', name: 'Iron Mengu Mask', cost: '25 Mat · 140c' },
  { itemId: 'arm_shadow_cloak', name: 'Shadow Weave Cloak', cost: '35 Mat · 180c' },
  { itemId: 'amulet_jade_seal', name: 'Jade Focus Seal', cost: '50 Mat · 300c' },
];

export default function RealmArmoryScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [loading, setLoading] = useState(true);
  const [inv, setInv] = useState<InventoryResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await realmEngine.getInventory();
      if (res.ok && res.data) {
        setInv(res.data);
        setErrorMsg(null);
      } else {
        setErrorMsg(res.error || 'Sign in to load Armory');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleOpenChest = async (chestId: string) => {
    const res = await realmEngine.openChest(chestId);
    if (!res.ok) {
      Alert.alert('Chest', res.error || 'Could not open chest');
      return;
    }
    const loot = res.data?.loot;
    Alert.alert(
      'Server Chest Opened!',
      loot
        ? `Coins: +${loot.coins} | XP: +${loot.xp} | Stone: +${loot.stone} | Materials: +${loot.materials}`
        : 'Loot claimed!'
    );
    await load();
  };

  const handleEquip = async (instanceId: string) => {
    const res = await realmEngine.equipItem(instanceId);
    if (!res.ok) {
      Alert.alert('Equip', res.error || 'Failed to equip');
      return;
    }
    await load();
  };

  const handleCraft = async (itemId: string) => {
    const res = await realmEngine.craftItem(itemId);
    if (!res.ok) {
      Alert.alert('Craft', res.error || 'Crafting failed');
      return;
    }
    Alert.alert('Crafted!', 'New gear added to your Armory.');
    await load();
  };

  const handleSalvage = (instanceId: string, name: string, yieldMat: number) => {
    Alert.alert(
      'Salvage Gear?',
      `Salvaging ${name} will permanently destroy it and return +${yieldMat} Materials.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Salvage',
          style: 'destructive',
          onPress: async () => {
            const res = await realmEngine.salvageItem(instanceId);
            if (!res.ok) {
              Alert.alert('Salvage', res.error || 'Could not salvage item');
              return;
            }
            await load();
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <MaterialCommunityIcons name="arrow-left" size={22} color={theme.textPrimary} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>ARMORY & LOOT</Text>
            <Text style={styles.title}>Gear, Chests & Forge</Text>
          </View>
          {inv ? (
            <View style={styles.matBadge}>
              <Text style={styles.matText}>{inv.materials} Mat</Text>
            </View>
          ) : null}
        </View>

        {loading ? (
          <ActivityIndicator color="#F59E0B" style={{ marginTop: 40 }} />
        ) : errorMsg ? (
          <View style={styles.card}>
            <View style={{ flex: 1, gap: 8 }}>
              <Text style={styles.cardTitle}>Sign In Required for Server Armory</Text>
              <Text style={styles.cardSub}>
                {errorMsg === 'Unauthorized'
                  ? 'Connect your account via Cloud Sync to open server-rolled chests, craft gear, and equip items.'
                  : errorMsg}
              </Text>
              <Pressable
                onPress={() => router.push('/settings/cloud-sync' as any)}
                style={[styles.goldBtn, { alignSelf: 'flex-start', marginTop: 4 }]}
              >
                <Text style={styles.btnText}>Open Cloud Sync</Text>
              </Pressable>
            </View>
          </View>
        ) : inv ? (
          <>
            <Text style={styles.section}>Mystery Chests (Server-Rolled)</Text>
            {inv.chests.filter((c) => c.status === 'unopened').length === 0 ? (
              <Text style={styles.muted}>No unopened chests right now.</Text>
            ) : (
              inv.chests
                .filter((c) => c.status === 'unopened')
                .map((c) => (
                  <View key={c.chestId} style={styles.card}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{c.tier.toUpperCase()} CHEST</Text>
                      <Text style={styles.cardSub}>Idempotent server-verified drop</Text>
                    </View>
                    <Pressable
                      onPress={() => void handleOpenChest(c.chestId)}
                      style={styles.goldBtn}
                    >
                      <Text style={styles.btnText}>Open</Text>
                    </Pressable>
                  </View>
                ))
            )}

            <Text style={styles.section}>Owned Equipment</Text>
            {inv.items.map((it) => (
              <View key={it.instanceId} style={styles.card}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>
                    {it.definition?.name ?? it.itemId} ({it.definition?.rarity ?? 'common'})
                  </Text>
                  <Text style={styles.cardSub}>
                    ATK +{it.definition?.attackBonus ?? 0} · DEF +{it.definition?.defenseBonus ?? 0}
                  </Text>
                </View>
                {!it.isEquipped && !it.locked ? (
                  <Pressable
                    onPress={() =>
                      handleSalvage(
                        it.instanceId,
                        it.definition?.name ?? it.itemId,
                        it.definition?.salvageMaterials ?? 10
                      )
                    }
                    style={[styles.goldBtn, { backgroundColor: '#7F1D1D' }]}
                  >
                    <Text style={styles.btnText}>
                      Salvage (+{it.definition?.salvageMaterials ?? 10})
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable
                  disabled={it.isEquipped}
                  onPress={() => void handleEquip(it.instanceId)}
                  style={[styles.blueBtn, it.isEquipped && styles.equippedBtn]}
                >
                  <Text style={styles.btnText}>{it.isEquipped ? 'Equipped' : 'Equip'}</Text>
                </Pressable>
              </View>
            ))}

            <Text style={styles.section}>Craft Gear</Text>
            {CRAFTABLE.map((r) => (
              <View key={r.itemId} style={styles.card}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>{r.name}</Text>
                  <Text style={styles.cardSub}>{r.cost}</Text>
                </View>
                <Pressable onPress={() => void handleCraft(r.itemId)} style={styles.blueBtn}>
                  <Text style={styles.btnText}>Craft</Text>
                </Pressable>
              </View>
            ))}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bgAlt },
  container: { padding: 16, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#131A2A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { color: theme.warning, fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: theme.textPrimary, fontSize: 20, fontWeight: '800' },
  matBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: theme.cardBorder,
  },
  matText: { color: theme.warning, fontWeight: '800', fontSize: 12 },
  section: { color: theme.textPrimary, fontSize: 15, fontWeight: '800', marginTop: 6 },
  muted: { color: theme.textSecondary, fontSize: 13 },
  errorText: { color: '#F87171', fontSize: 14, marginTop: 12 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    padding: 14,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 10,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  cardTitle: { color: theme.textPrimary, fontSize: 14, fontWeight: '800' },
  cardSub: { color: theme.textSecondary, fontSize: 12, marginTop: 2 },
  goldBtn: { backgroundColor: '#D97706', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  blueBtn: { backgroundColor: '#2563EB', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  equippedBtn: { backgroundColor: '#065F46' },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
});
