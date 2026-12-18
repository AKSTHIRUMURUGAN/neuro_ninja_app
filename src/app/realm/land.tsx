import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { UI_GAME_ICONS } from '../../assets/game-asset-registry';
import {
  realmEngine,
  type LandBuildingPlacement,
  type LandResponse,
} from '../../services/shinobi-realm/realm-engine';
import { unifiedGamificationEngine } from '../../services/gamification/unified-gamification-engine';
import { walletService } from '../../services/wallet/wallet-service';
import { GameCanvas } from '../../components/game/GameCanvas';
import type {
  BattleEffectEntity,
  ProjectileEntity,
  TroopEntity,
} from '../../game/engine/game-state';
import { VillageShopModal } from '../../components/realm/VillageShopModal';
import { IsometricBattleOverlay } from '../../components/realm/IsometricBattleOverlay';
import { checkPlacementValid } from '../../game/engine/collision';
import {
  getUpgradeCost,
  VILLAGE_BUILDING_MAP,
  type VillageBuildingMeta,
} from '../../components/realm/village-catalog';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

const COLLECT_STORAGE_KEY = '@neuroninja_village_collect_v1';
const MIN_COLLECT_MS = 15 * 60 * 1000; // 15 minutes minimum

export default function PersonalLandScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const params = useLocalSearchParams<{ landId?: string }>();
  const targetLandId = params.landId || 'land_me';

  const [loading, setLoading] = useState(true);
  const [landData, setLandData] = useState<LandResponse | null>(null);
  const [buildings, setBuildings] = useState<LandBuildingPlacement[]>([]);
  const [coins, setCoins] = useState(0);
  const [stone, setStone] = useState(0);
  const [shards, setShards] = useState(0);
  const [playerLevel, setPlayerLevel] = useState(1);
  const [lastCollectedMap, setLastCollectedMap] = useState<Record<string, number>>({});
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [movingId, setMovingId] = useState<string | null>(null);
  const [shopOpen, setShopOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [battleMode, setBattleMode] = useState(false);
  const [battleHpOverrides, setBattleHpOverrides] = useState<
    Record<string, { hp: number; maxHp: number }> | undefined
  >(undefined);
  const [troops, setTroops] = useState<TroopEntity[]>([]);
  const [projectiles, setProjectiles] = useState<ProjectileEntity[]>([]);
  const [effects, setEffects] = useState<BattleEffectEntity[]>([]);
  const [deploySpot, setDeploySpot] = useState<{ gx: number; gy: number; seq: number } | null>(null);

  const loadLand = useCallback(async () => {
    try {
      const [data, rpg, wallet, collectRaw] = await Promise.all([
        realmEngine.getLand(targetLandId),
        unifiedGamificationEngine.getPlayerRpgState(),
        walletService.getBalance(),
        AsyncStorage.getItem(COLLECT_STORAGE_KEY).catch(() => null),
      ]);
      setLandData(data);
      setBuildings(data.buildings);
      setCoins(wallet.coins);
      setStone(rpg.castleStone);
      setShards(rpg.soulShards);
      setPlayerLevel(rpg.playerLevel);
      if (collectRaw) {
        setLastCollectedMap(JSON.parse(collectRaw) as Record<string, number>);
      }
    } finally {
      setLoading(false);
    }
  }, [targetLandId]);

  useEffect(() => {
    void loadLand();
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [loadLand]);

  const readyToCollectIds = useMemo(() => {
    const ready = new Set<string>();
    for (const b of buildings) {
      const meta = VILLAGE_BUILDING_MAP[b.definitionId];
      if (!meta?.producesCoinsPerHr) continue;
      const last = lastCollectedMap[b.buildingInstanceId] ?? 0;
      if (nowMs - last >= MIN_COLLECT_MS) {
        ready.add(b.buildingInstanceId);
      }
    }
    return ready;
  }, [buildings, lastCollectedMap, nowMs]);

  const selectedBuilding = buildings.find((b) => b.buildingInstanceId === selectedId) ?? null;
  const selectedMeta = selectedBuilding
    ? VILLAGE_BUILDING_MAP[selectedBuilding.definitionId]
    : null;
  const tenshuLevel =
    buildings.find((b) => b.definitionId === 'tenshu')?.level ?? 1;

  const handleMoveCommit = async (buildingInstanceId: string, gridX: number, gridY: number) => {
    const updated = buildings.map((b) =>
      b.buildingInstanceId === buildingInstanceId ? { ...b, gridX, gridY } : b
    );
    setBuildings(updated);
    setMovingId(null);

    if (!landData) return;
    setSaving(true);
    try {
      const res = await realmEngine.saveLandLayout(
        landData.land.landId,
        landData.land.layoutVersion,
        updated.map((b) => ({
          buildingInstanceId: b.buildingInstanceId,
          definitionId: b.definitionId,
          gridX: b.gridX,
          gridY: b.gridY,
          rotation: b.rotation,
        }))
      );
      if (res.ok && res.data) {
        setLandData((prev) =>
          prev
            ? {
                ...prev,
                land: { ...prev.land, layoutVersion: res.data!.layoutVersion },
                buildings: updated,
              }
            : prev
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleUpgrade = async () => {
    if (!selectedBuilding || !selectedMeta) return;
    if (selectedBuilding.level >= selectedMeta.maxLevel) {
      Alert.alert('Max Level', `${selectedMeta.name} is already at max level.`);
      return;
    }
    const cost = getUpgradeCost(selectedBuilding.definitionId, selectedBuilding.level);
    if (coins < cost.coins || stone < cost.stone) {
      Alert.alert(
        'Insufficient Resources',
        `Need ${cost.coins} Coins and ${cost.stone} Castle Stone to upgrade.`
      );
      return;
    }

    const res = await realmEngine.upgradeBuilding(selectedBuilding.buildingInstanceId);
    if (res.ok && res.data) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await loadLand();
      return;
    }

    if (landData?.land.ownerId === 'local_user') {
      const coinDebit = await walletService.spendCoins(
        cost.coins,
        'store',
        `Upgraded ${selectedMeta.name} to Lv.${selectedBuilding.level + 1}`,
        selectedBuilding.buildingInstanceId
      );
      if (!coinDebit.success) {
        Alert.alert('Upgrade Failed', coinDebit.error || 'Insufficient Coins');
        return;
      }
      const stoneDebit = await unifiedGamificationEngine.spendCastleStone(cost.stone);
      if (!stoneDebit.success) {
        await walletService.creditCoins(cost.coins, 0, 'store', 'Refund failed stone debit');
        Alert.alert('Upgrade Failed', 'Insufficient Castle Stone');
        return;
      }

      const updated = buildings.map((b) =>
        b.buildingInstanceId === selectedBuilding.buildingInstanceId
          ? { ...b, level: b.level + 1 }
          : b
      );
      setBuildings(updated);
      setCoins(coinDebit.balance?.coins ?? Math.max(0, coins - cost.coins));
      setStone(stoneDebit.remainingStone);
      await realmEngine.saveOfflineLand({ ...landData, buildings: updated });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('Upgraded!', `${selectedMeta.name} reached Level ${selectedBuilding.level + 1}.`);
    } else {
      Alert.alert('Upgrade Failed', res.error || 'Could not upgrade building');
    }
  };

  const handleBuyBuilding = async (meta: VillageBuildingMeta) => {
    if (!landData) return;
    const res = await realmEngine.placeBuilding(landData.land.landId, meta.definitionId);
    if (res.ok) {
      setShopOpen(false);
      await loadLand();
      return;
    }

    if (landData.land.ownerId === 'local_user') {
      if (coins < meta.baseCoinCost || stone < meta.baseStoneCost) {
        Alert.alert(
          'Insufficient Resources',
          `Need ${meta.baseCoinCost} Coins and ${meta.baseStoneCost} Stone.`
        );
        return;
      }

      const cols = landData.land.gridCols;
      const rows = landData.land.gridRows;
      const occupied = new Set<string>();
      for (const b of buildings) {
        for (let dx = 0; dx < b.width; dx++) {
          for (let dy = 0; dy < b.height; dy++) {
            occupied.add(`${b.gridX + dx},${b.gridY + dy}`);
          }
        }
      }
      let freeX = -1;
      let freeY = -1;
      outer: for (let y = 0; y <= rows - meta.height; y++) {
        for (let x = 0; x <= cols - meta.width; x++) {
          let ok = true;
          for (let dx = 0; dx < meta.width; dx++) {
            for (let dy = 0; dy < meta.height; dy++) {
              if (occupied.has(`${x + dx},${y + dy}`)) ok = false;
            }
          }
          if (ok) {
            freeX = x;
            freeY = y;
            break outer;
          }
        }
      }
      if (freeX < 0) {
        Alert.alert('Village Full', 'No open space left on your 12×12 grid.');
        return;
      }

      const coinDebit = await walletService.spendCoins(
        meta.baseCoinCost,
        'store',
        `Constructed ${meta.name}`,
        meta.definitionId
      );
      if (!coinDebit.success) {
        Alert.alert('Purchase Failed', coinDebit.error || 'Insufficient Coins');
        return;
      }
      const stoneDebit = await unifiedGamificationEngine.spendCastleStone(meta.baseStoneCost);
      if (!stoneDebit.success) {
        await walletService.creditCoins(meta.baseCoinCost, 0, 'store', 'Refund failed stone debit');
        Alert.alert('Purchase Failed', 'Insufficient Castle Stone');
        return;
      }

      const newId = `bld_local_${meta.definitionId}_${Date.now()}`;
      const newBuilding: LandBuildingPlacement = {
        buildingInstanceId: newId,
        definitionId: meta.definitionId,
        name: meta.name,
        width: meta.width,
        height: meta.height,
        level: 1,
        gridX: freeX,
        gridY: freeY,
        rotation: 0,
        state: 'ready',
      };
      const updated = [...buildings, newBuilding];
      setBuildings(updated);
      setCoins(coinDebit.balance?.coins ?? Math.max(0, coins - meta.baseCoinCost));
      setStone(stoneDebit.remainingStone);
      setShopOpen(false);
      setSelectedId(newId);
      setMovingId(newId);
      await realmEngine.saveOfflineLand({ ...landData, buildings: updated });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      Alert.alert('Purchase Failed', res.error || 'Could not build');
    }
  };

  const handleCollect = async () => {
    if (!selectedBuilding || !selectedMeta?.producesCoinsPerHr) return;
    const now = new Date().getTime();
    const last = lastCollectedMap[selectedBuilding.buildingInstanceId] ?? now - 60 * 60 * 1000;
    const elapsedMs = now - last;
    if (elapsedMs < MIN_COLLECT_MS) {
      const minsLeft = Math.ceil((MIN_COLLECT_MS - elapsedMs) / 60000);
      Alert.alert('Producing...', `${selectedMeta.name} will be ready in ${minsLeft} min.`);
      return;
    }
    const elapsedHours = Math.min(12, Math.max(0.25, elapsedMs / 3600000));
    const reward = Math.max(
      5,
      Math.round(elapsedHours * selectedMeta.producesCoinsPerHr * selectedBuilding.level)
    );
    const updatedBal = await walletService.creditCoins(
      reward,
      0,
      'game',
      `${selectedMeta.name} harvest`,
      selectedBuilding.buildingInstanceId
    );
    const nextMap = { ...lastCollectedMap, [selectedBuilding.buildingInstanceId]: now };
    setLastCollectedMap(nextMap);
    setNowMs(now);
    await AsyncStorage.setItem(COLLECT_STORAGE_KEY, JSON.stringify(nextMap)).catch(() => {});
    setCoins(updatedBal.coins);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert('Collected!', `+${reward} Focus Coins harvested from ${selectedMeta.name}.`);
  };

  const handleRotate = async () => {
    if (!selectedBuilding || !landData || !selectedMeta) return;
    const nextRot = (((selectedBuilding.rotation ?? 0) + 90) % 360) as 0 | 90 | 180 | 270;
    const rotatedCandidate = { ...selectedBuilding, rotation: nextRot };
    const valid = checkPlacementValid(
      rotatedCandidate,
      selectedBuilding.gridX,
      selectedBuilding.gridY,
      buildings,
      landData.land.gridCols,
      landData.land.gridRows
    );
    if (!valid) {
      Alert.alert('Cannot Rotate', 'Not enough space to rotate here. Move to an open tile first.');
      return;
    }
    const updated = buildings.map((b) =>
      b.buildingInstanceId === selectedBuilding.buildingInstanceId ? rotatedCandidate : b
    );
    setBuildings(updated);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSaving(true);
    try {
      const res = await realmEngine.saveLandLayout(
        landData.land.landId,
        landData.land.layoutVersion,
        updated.map((b) => ({
          buildingInstanceId: b.buildingInstanceId,
          definitionId: b.definitionId,
          gridX: b.gridX,
          gridY: b.gridY,
          rotation: b.rotation,
        }))
      );
      if (res.ok && res.data) {
        setLandData((prev) =>
          prev
            ? {
                ...prev,
                land: { ...prev.land, layoutVersion: res.data!.layoutVersion },
                buildings: updated,
              }
            : prev
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    if (!selectedBuilding || !selectedMeta || !landData) return;
    if (selectedMeta.category !== 'decor' && selectedBuilding.definitionId !== 'wall') return;
    const refund = Math.round(selectedMeta.baseCoinCost * 0.5);
    const updated = buildings.filter(
      (b) => b.buildingInstanceId !== selectedBuilding.buildingInstanceId
    );
    setBuildings(updated);
    setSelectedId(null);
    setMovingId(null);
    const updatedBal = await walletService.creditCoins(
      refund,
      0,
      'store',
      `Removed ${selectedMeta.name}`,
      selectedBuilding.buildingInstanceId
    );
    setCoins(updatedBal.coins);
    await realmEngine.saveOfflineLand({ ...landData, buildings: updated });
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  return (
    <View style={styles.root}>
      {/* Full-Screen 2D Isometric Village World */}
      {loading || !landData ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator color="#10B981" size="large" />
        </View>
      ) : (
        <GameCanvas
          gridCols={landData.land.gridCols}
          gridRows={landData.land.gridRows}
          buildings={buildings}
          selectedId={selectedId}
          movingId={movingId}
          readyToCollectIds={readyToCollectIds}
          onSelectBuilding={(b) => {
            if (movingId && b?.buildingInstanceId !== movingId) setMovingId(null);
            setSelectedId(b?.buildingInstanceId ?? null);
          }}
          onLongPressBuilding={(b) => {
            if (!landData.land.isOwner || battleMode) return;
            setSelectedId(b.buildingInstanceId);
            setMovingId(b.buildingInstanceId);
          }}
          onMoveCommit={(id, gx, gy) => void handleMoveCommit(id, gx, gy)}
          onTapGround={(gx, gy) => {
            if (battleMode) {
              setDeploySpot((prev) => ({ gx, gy, seq: (prev?.seq ?? 0) + 1 }));
            } else {
              setSelectedId(null);
            }
          }}
          buildingHpOverrides={battleMode ? battleHpOverrides : undefined}
          troops={battleMode ? troops : undefined}
          projectiles={battleMode ? projectiles : undefined}
          effects={battleMode ? effects : undefined}
          isBattleMode={battleMode}
        />
      )}

      {/* Floating Top Clash HUD */}
      <SafeAreaView pointerEvents="box-none" style={styles.topOverlay}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <MaterialCommunityIcons name="arrow-left" size={22} color={theme.textPrimary} />
          </Pressable>
          <View style={styles.villageBadge}>
            <Text style={styles.eyebrow}>KEEP LV.{tenshuLevel}</Text>
            <Text style={styles.title} numberOfLines={1}>
              {landData?.land.biome.replace('_', ' ').toUpperCase() || 'BAMBOO VALLEY'}
            </Text>
          </View>
          <View style={styles.resCluster}>
            <View style={styles.resPill}>
              <Image source={UI_GAME_ICONS.res_gold} style={styles.resIcon} resizeMode="contain" />
              <Text style={styles.resText}>{coins}</Text>
            </View>
            <View style={styles.resPill}>
              <Image source={UI_GAME_ICONS.res_stone} style={styles.resIcon} resizeMode="contain" />
              <Text style={styles.resText}>{stone}</Text>
            </View>
            <View style={styles.resPill}>
              <Image source={UI_GAME_ICONS.icon_soul_shard} style={styles.resIcon} resizeMode="contain" />
              <Text style={styles.resText}>{shards}</Text>
            </View>
          </View>
        </View>

        {movingId || saving ? (
          <View style={styles.statusBanner}>
            <Text style={styles.statusBannerText}>
              {saving
                ? 'Syncing village layout...'
                : 'Drag building onto green tiles · Release to place'}
            </Text>
          </View>
        ) : null}
      </SafeAreaView>

      {/* Floating Bottom Clash HUD */}
      <SafeAreaView edges={['bottom']} pointerEvents="box-none" style={styles.bottomOverlay}>
        {battleMode ? (
          <IsometricBattleOverlay
            buildings={buildings}
            playerLevel={playerLevel}
            deploySpot={deploySpot}
            onHpChange={setBattleHpOverrides}
            onSimulationUpdate={(t, p, e) => {
              setTroops(t);
              setProjectiles(p);
              setEffects(e);
            }}
            onSettled={(earned) => setCoins((c) => c + earned)}
            onExit={() => {
              setBattleMode(false);
              setBattleHpOverrides(undefined);
              setTroops([]);
              setProjectiles([]);
              setEffects([]);
              setDeploySpot(null);
            }}
          />
        ) : (
          <View style={styles.bottomStack}>
            {selectedBuilding && selectedMeta ? (
              <View style={styles.actionDock}>
                <View style={styles.dockHeader}>
                  <Text style={styles.dockTitle}>
                    {selectedMeta.name} · Lv.{selectedBuilding.level}
                  </Text>
                  <Text style={styles.dockSub} numberOfLines={1}>
                    {selectedMeta.statLabel} · {selectedMeta.description}
                  </Text>
                </View>

                <View style={styles.dockButtons}>
                  <Pressable
                    onPress={() =>
                      Alert.alert(
                        `${selectedMeta.name} (Lv.${selectedBuilding.level})`,
                        `${selectedMeta.description}\n\nBase HP: ${
                          selectedMeta.baseHp + (selectedBuilding.level - 1) * 120
                        }${
                          selectedMeta.defenseDps
                            ? `\nDefense DPS: ${selectedMeta.defenseDps * selectedBuilding.level}`
                            : ''
                        }${
                          selectedMeta.producesCoinsPerHr
                            ? `\nYield: ${selectedMeta.producesCoinsPerHr * selectedBuilding.level} Coins/hr`
                            : ''
                        }`
                      )
                    }
                    style={styles.dockBtn}
                  >
                    <MaterialCommunityIcons name="information-outline" size={16} color="#93C5FD" />
                    <Text style={styles.dockBtnText}>Info</Text>
                  </Pressable>

                  {landData?.land.isOwner ? (
                    <Pressable
                      onPress={() =>
                        setMovingId((cur) =>
                          cur === selectedBuilding.buildingInstanceId
                            ? null
                            : selectedBuilding.buildingInstanceId
                        )
                      }
                      style={[
                        styles.dockBtn,
                        movingId === selectedBuilding.buildingInstanceId && styles.dockBtnActive,
                      ]}
                    >
                      <MaterialCommunityIcons name="cursor-move" size={16} color="#38BDF8" />
                      <Text style={styles.dockBtnText}>
                        {movingId === selectedBuilding.buildingInstanceId ? 'Done' : 'Move'}
                      </Text>
                    </Pressable>
                  ) : null}

                  {landData?.land.isOwner &&
                  (selectedBuilding.definitionId === 'gates' ||
                    selectedBuilding.definitionId === 'wall' ||
                    selectedMeta.width !== selectedMeta.height) ? (
                    <Pressable onPress={() => void handleRotate()} style={styles.dockBtn}>
                      <MaterialCommunityIcons name="rotate-right" size={16} color="#C084FC" />
                      <Text style={styles.dockBtnText}>
                        Rotate ({selectedBuilding.rotation ?? 0}°)
                      </Text>
                    </Pressable>
                  ) : null}

                  {landData?.land.isOwner && selectedBuilding.level < selectedMeta.maxLevel ? (
                    <Pressable onPress={() => void handleUpgrade()} style={styles.upgradeBtn}>
                      <MaterialCommunityIcons name="arrow-up-bold" size={16} color="#052E16" />
                      <Text style={styles.upgradeBtnText}>
                        Upgrade ({getUpgradeCost(selectedBuilding.definitionId, selectedBuilding.level).coins}c · {getUpgradeCost(selectedBuilding.definitionId, selectedBuilding.level).stone}s)
                      </Text>
                    </Pressable>
                  ) : null}

                  {landData?.land.isOwner && selectedMeta.maxCount > 1 ? (
                    <Pressable
                      onPress={() => void handleBuyBuilding(selectedMeta)}
                      style={styles.dockBtn}
                    >
                      <MaterialCommunityIcons name="plus-box-outline" size={16} color="#34D399" />
                      <Text style={styles.dockBtnText}>Build +1</Text>
                    </Pressable>
                  ) : null}

                  {landData?.land.isOwner && selectedMeta.producesCoinsPerHr ? (
                    <Pressable onPress={() => void handleCollect()} style={styles.collectBtn}>
                      <MaterialCommunityIcons name="hand-coin" size={16} color="#052E16" />
                      <Text style={styles.upgradeBtnText}>Collect</Text>
                    </Pressable>
                  ) : null}

                  {landData?.land.isOwner &&
                  (selectedMeta.category === 'decor' || selectedBuilding.definitionId === 'wall') ? (
                    <Pressable onPress={() => void handleRemove()} style={styles.removeBtn}>
                      <MaterialCommunityIcons name="trash-can-outline" size={16} color="#FCA5A5" />
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ) : null}

            <View style={styles.bottomBar}>
              <Pressable
                onPress={() => {
                  setMovingId(null);
                  setBattleMode(true);
                }}
                style={styles.raidBtn}
              >
                <MaterialCommunityIcons name="sword-cross" size={18} color="#FFFFFF" />
                <Text style={styles.raidBtnText}>Attack / Siege</Text>
              </Pressable>

              {landData?.land.isOwner ? (
                <Pressable onPress={() => setShopOpen(true)} style={styles.shopBtn}>
                  <MaterialCommunityIcons name="hammer-wrench" size={18} color="#052E16" />
                  <Text style={styles.shopBtnText}>Shop & Build</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        )}
      </SafeAreaView>

      <VillageShopModal
        visible={shopOpen}
        onClose={() => setShopOpen(false)}
        buildings={buildings}
        coins={coins}
        stone={stone}
        onBuyBuilding={(m) => void handleBuyBuilding(m)}
      />
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0A1914', position: 'relative' },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 12,
    paddingTop: 6,
    gap: 8,
    zIndex: 30,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  villageBadge: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.86)',
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  eyebrow: { color: theme.primary, fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  title: { color: theme.textPrimary, fontSize: 13, fontWeight: '800' },
  resCluster: { flexDirection: 'row', gap: 5 },
  resPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  resIcon: { width: 14, height: 14 },
  resText: { color: theme.textPrimary, fontSize: 11, fontWeight: '800' },
  statusBanner: {
    alignSelf: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    borderWidth: 1,
    borderColor: theme.info,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 5,
  },
  statusBannerText: { color: '#E0F2FE', fontSize: 11, fontWeight: '700' },
  bottomOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 12,
    paddingBottom: 10,
    zIndex: 30,
  },
  bottomStack: { gap: 8 },
  actionDock: {
    backgroundColor: 'rgba(15, 23, 42, 0.94)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#334155',
    padding: 10,
    gap: 8,
  },
  dockHeader: {},
  dockTitle: { color: theme.textPrimary, fontSize: 13, fontWeight: '800' },
  dockSub: { color: theme.textSecondary, fontSize: 11, marginTop: 1 },
  dockButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  dockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.cardBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  dockBtnActive: { borderWidth: 1, borderColor: theme.info },
  dockBtnText: { color: theme.textPrimary, fontSize: 12, fontWeight: '700' },
  upgradeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.primary,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  collectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.warning,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  upgradeBtnText: { color: '#052E16', fontSize: 12, fontWeight: '900' },
  removeBtn: {
    backgroundColor: '#3F1D24',
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 8,
    justifyContent: 'center',
  },
  bottomBar: { flexDirection: 'row', gap: 10 },
  raidBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#DC2626',
    borderRadius: 14,
    paddingVertical: 13,
  },
  raidBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  shopBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: theme.primary,
    borderRadius: 14,
    paddingVertical: 13,
  },
  shopBtnText: { color: '#052E16', fontSize: 14, fontWeight: '900' },
});
