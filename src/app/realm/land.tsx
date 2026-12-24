import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import { COZY_FORGE_ICONS, UI_GAME_ICONS } from '../../assets/game-asset-registry';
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
import {
  BuildingInfoSheet,
  VillageOverviewSheet,
} from '../../components/realm/VillageSheets';
import { IsometricBattleOverlay } from '../../components/realm/IsometricBattleOverlay';
import {
  computePendingHarvests,
  computeVillageStats,
  getBuildingMaxLevelForKeep,
  isProducingMeta,
  MIN_COLLECT_MS,
  type VillageMilestone,
} from '../../components/realm/village-economy';
import { checkPlacementValid } from '../../game/engine/collision';
import {
  getUpgradeCost,
  VILLAGE_BUILDING_MAP,
  type VillageBuildingMeta,
} from '../../components/realm/village-catalog';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';

const COLLECT_STORAGE_KEY = '@neuroninja_village_collect_v1';
const MILESTONES_STORAGE_KEY = '@neuroninja_village_milestones_v1';
const HARVEST_COUNT_KEY = '@neuroninja_village_harvest_count_v1';

let cachedLandState: {
  landId: string;
  landData: LandResponse;
  buildings: LandBuildingPlacement[];
  coins: number;
  stone: number;
  shards: number;
  playerLevel: number;
  lastCollectedMap: Record<string, number>;
} | null = null;

export default function PersonalLandScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();
  const params = useLocalSearchParams<{ landId?: string }>();
  const targetLandId = params.landId || 'land_me';

  const hasWarmCache = cachedLandState?.landId === targetLandId;

  const [loading, setLoading] = useState(!hasWarmCache);
  const [landData, setLandData] = useState<LandResponse | null>(
    hasWarmCache ? cachedLandState!.landData : null
  );
  const [buildings, setBuildings] = useState<LandBuildingPlacement[]>(
    hasWarmCache ? cachedLandState!.buildings : []
  );
  const [coins, setCoins] = useState(hasWarmCache ? cachedLandState!.coins : 0);
  const [stone, setStone] = useState(hasWarmCache ? cachedLandState!.stone : 0);
  const [shards, setShards] = useState(hasWarmCache ? cachedLandState!.shards : 0);
  const [playerLevel, setPlayerLevel] = useState(hasWarmCache ? cachedLandState!.playerLevel : 1);
  const [lastCollectedMap, setLastCollectedMap] = useState<Record<string, number>>(
    hasWarmCache ? cachedLandState!.lastCollectedMap : {}
  );
  const [claimedMilestoneIds, setClaimedMilestoneIds] = useState<Set<string>>(() => new Set());
  const [totalHarvestCount, setTotalHarvestCount] = useState(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [movingId, setMovingId] = useState<string | null>(null);
  const [shopOpen, setShopOpen] = useState(false);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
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
      const [data, rpg, wallet, collectRaw, milestoneRaw, harvestRaw] = await Promise.all([
        realmEngine.getLand(targetLandId),
        unifiedGamificationEngine.getPlayerRpgState(),
        walletService.getBalance(),
        AsyncStorage.getItem(COLLECT_STORAGE_KEY).catch(() => null),
        AsyncStorage.getItem(MILESTONES_STORAGE_KEY).catch(() => null),
        AsyncStorage.getItem(HARVEST_COUNT_KEY).catch(() => null),
      ]);
      const parsedCollect = collectRaw ? (JSON.parse(collectRaw) as Record<string, number>) : {};
      setLandData(data);
      setBuildings(data.buildings);
      setCoins(wallet.coins);
      setStone(rpg.castleStone);
      setShards(rpg.soulShards);
      setPlayerLevel(rpg.playerLevel);
      setLastCollectedMap(parsedCollect);
      if (milestoneRaw) {
        setClaimedMilestoneIds(new Set(JSON.parse(milestoneRaw) as string[]));
      }
      if (harvestRaw) {
        setTotalHarvestCount(parseInt(harvestRaw, 10) || 0);
      }
      cachedLandState = {
        landId: targetLandId,
        landData: data,
        buildings: data.buildings,
        coins: wallet.coins,
        stone: rpg.castleStone,
        shards: rpg.soulShards,
        playerLevel: rpg.playerLevel,
        lastCollectedMap: parsedCollect,
      };
    } finally {
      setLoading(false);
    }
  }, [targetLandId]);

  useEffect(() => {
    void loadLand();
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [loadLand]);

  const villageStats = useMemo(() => computeVillageStats(buildings), [buildings]);
  const pendingHarvest = useMemo(
    () =>
      computePendingHarvests(
        buildings,
        lastCollectedMap,
        nowMs,
        villageStats.serenityBonusPct
      ),
    [buildings, lastCollectedMap, nowMs, villageStats.serenityBonusPct]
  );
  const readyToCollectIds = pendingHarvest.readyIds;

  const selectedBuilding = buildings.find((b) => b.buildingInstanceId === selectedId) ?? null;
  const selectedMeta = selectedBuilding
    ? VILLAGE_BUILDING_MAP[selectedBuilding.definitionId]
    : null;
  const tenshuLevel = villageStats.keepLevel;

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
      showToast({ title: `${selectedMeta.name} is already max level!`, mood: 'happy' });
      return;
    }
    const maxForKeep = getBuildingMaxLevelForKeep(selectedMeta, tenshuLevel);
    if (selectedBuilding.level >= maxForKeep) {
      showToast({
        title: `Upgrade Tenshu Keep to Lv.${selectedBuilding.level} first!`,
        mood: 'thinking',
      });
      return;
    }
    const cost = getUpgradeCost(selectedBuilding.definitionId, selectedBuilding.level);
    if (coins < cost.coins || stone < cost.stone) {
      showToast({
        title: `Need ${cost.coins} Coins & ${cost.stone} Stone`,
        mood: 'sad',
      });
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
        showToast({ title: coinDebit.error || 'Insufficient Coins', mood: 'sad' });
        return;
      }
      const stoneDebit = await unifiedGamificationEngine.spendCastleStone(cost.stone);
      if (!stoneDebit.success) {
        await walletService.creditCoins(cost.coins, 0, 'store', 'Refund failed stone debit');
        showToast({ title: 'Insufficient Castle Stone', mood: 'sad' });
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
      showToast({ title: `${selectedMeta.name} reached Lv.${selectedBuilding.level + 1}!`, mood: 'celebrate' });
    } else {
      showToast({ title: res.error || 'Could not upgrade building', mood: 'sad' });
    }
  };

  const handleBuyBuilding = async (meta: VillageBuildingMeta) => {
    if (!landData) return;
    if ((meta.requiredKeepLevel ?? 1) > tenshuLevel) {
      showToast({ title: `Requires Keep Lv.${meta.requiredKeepLevel}`, mood: 'thinking' });
      return;
    }
    const res = await realmEngine.placeBuilding(landData.land.landId, meta.definitionId);
    if (res.ok) {
      setShopOpen(false);
      await loadLand();
      return;
    }

    if (landData.land.ownerId === 'local_user') {
      if (coins < meta.baseCoinCost || stone < meta.baseStoneCost) {
        showToast({
          title: `Need ${meta.baseCoinCost} Coins & ${meta.baseStoneCost} Stone`,
          mood: 'sad',
        });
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
        showToast({ title: 'No open space left on your 12×12 grid', mood: 'sad' });
        return;
      }

      const coinDebit = await walletService.spendCoins(
        meta.baseCoinCost,
        'store',
        `Constructed ${meta.name}`,
        meta.definitionId
      );
      if (!coinDebit.success) {
        showToast({ title: coinDebit.error || 'Insufficient Coins', mood: 'sad' });
        return;
      }
      const stoneDebit = await unifiedGamificationEngine.spendCastleStone(meta.baseStoneCost);
      if (!stoneDebit.success) {
        await walletService.creditCoins(meta.baseCoinCost, 0, 'store', 'Refund failed stone debit');
        showToast({ title: 'Insufficient Castle Stone', mood: 'sad' });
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
      showToast({ title: `Built ${meta.name}! Drag to place it.`, mood: 'happy' });
    } else {
      showToast({ title: res.error || 'Could not build', mood: 'sad' });
    }
  };

  const handleHarvestAll = async () => {
    if (pendingHarvest.readyIds.size === 0) return;
    const { totalCoins, totalStone, totalShards, readyIds } = pendingHarvest;
    const now = Date.now();
    if (totalCoins > 0) {
      const updatedBal = await walletService.creditCoins(
        totalCoins,
        0,
        'game',
        `Village Harvest (${readyIds.size} buildings)`
      );
      setCoins(updatedBal.coins);
    }
    if (totalStone > 0 || totalShards > 0) {
      const res = await unifiedGamificationEngine.creditVillageResources(totalStone, totalShards);
      setStone(res.stone);
      setShards(res.shards);
    }
    const nextMap = { ...lastCollectedMap };
    readyIds.forEach((id) => {
      nextMap[id] = now;
    });
    const nextHarvestCount = totalHarvestCount + 1;
    setLastCollectedMap(nextMap);
    setTotalHarvestCount(nextHarvestCount);
    setNowMs(now);
    await Promise.all([
      AsyncStorage.setItem(COLLECT_STORAGE_KEY, JSON.stringify(nextMap)).catch(() => {}),
      AsyncStorage.setItem(HARVEST_COUNT_KEY, String(nextHarvestCount)).catch(() => {}),
    ]);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const parts: string[] = [];
    if (totalCoins > 0) parts.push(`+${totalCoins}c`);
    if (totalStone > 0) parts.push(`+${totalStone}s`);
    if (totalShards > 0) parts.push(`+${totalShards}✦`);
    showToast({ title: `Harvested ${parts.join(' · ')}!`, mood: 'celebrate' });
  };

  const handleCollect = async () => {
    if (!selectedBuilding || !selectedMeta || !isProducingMeta(selectedMeta)) return;
    const entry = pendingHarvest.byBuilding[selectedBuilding.buildingInstanceId];
    if (!entry) {
      const last = lastCollectedMap[selectedBuilding.buildingInstanceId] ?? 0;
      const minsLeft = Math.max(1, Math.ceil((MIN_COLLECT_MS - (Date.now() - last)) / 60000));
      showToast({ title: `${selectedMeta.name} ready in ${minsLeft} min`, mood: 'thinking' });
      return;
    }
    const now = Date.now();
    if (entry.coins > 0) {
      const updatedBal = await walletService.creditCoins(
        entry.coins,
        0,
        'game',
        `${selectedMeta.name} harvest`,
        selectedBuilding.buildingInstanceId
      );
      setCoins(updatedBal.coins);
    }
    if (entry.stone > 0 || entry.shards > 0) {
      const res = await unifiedGamificationEngine.creditVillageResources(entry.stone, entry.shards);
      setStone(res.stone);
      setShards(res.shards);
    }
    const nextMap = { ...lastCollectedMap, [selectedBuilding.buildingInstanceId]: now };
    const nextHarvestCount = totalHarvestCount + 1;
    setLastCollectedMap(nextMap);
    setTotalHarvestCount(nextHarvestCount);
    setNowMs(now);
    await Promise.all([
      AsyncStorage.setItem(COLLECT_STORAGE_KEY, JSON.stringify(nextMap)).catch(() => {}),
      AsyncStorage.setItem(HARVEST_COUNT_KEY, String(nextHarvestCount)).catch(() => {}),
    ]);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const parts: string[] = [];
    if (entry.coins > 0) parts.push(`+${entry.coins}c`);
    if (entry.stone > 0) parts.push(`+${entry.stone}s`);
    if (entry.shards > 0) parts.push(`+${entry.shards}✦`);
    showToast({ title: `${selectedMeta.name}: ${parts.join(' · ')}`, mood: 'happy' });
  };

  const handleClaimMilestone = async (milestone: VillageMilestone) => {
    if (claimedMilestoneIds.has(milestone.id)) return;
    const [bal, res] = await Promise.all([
      walletService.creditCoins(milestone.coinReward, 0, 'goal', `Village Milestone: ${milestone.title}`, milestone.id),
      unifiedGamificationEngine.creditVillageResources(milestone.stoneReward, 0),
    ]);
    setCoins(bal.coins);
    setStone(res.stone);
    const nextSet = new Set(claimedMilestoneIds);
    nextSet.add(milestone.id);
    setClaimedMilestoneIds(nextSet);
    await AsyncStorage.setItem(MILESTONES_STORAGE_KEY, JSON.stringify(Array.from(nextSet))).catch(() => {});
    showToast({ title: `Claimed +${milestone.coinReward}c +${milestone.stoneReward}s!`, mood: 'celebrate' });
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
      showToast({ title: 'Not enough space to rotate here', mood: 'thinking' });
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
          <Pressable
            style={styles.villageBadge}
            onPress={() => {
              void Haptics.selectionAsync();
              setOverviewOpen(true);
            }}
          >
            <Text style={styles.eyebrow}>
              KEEP LV.{tenshuLevel} · +{villageStats.serenityBonusPct}% SERENITY
            </Text>
            <Text style={styles.title} numberOfLines={1}>
              {landData?.land.biome.replace('_', ' ').toUpperCase() || 'BAMBOO VALLEY'}
            </Text>
          </Pressable>
          <View style={styles.resCluster}>
            <View style={styles.resPill}>
              <Image source={UI_GAME_ICONS.res_gold} style={styles.resIcon} resizeMode="contain" />
              <Text style={styles.resText}>{coins}</Text>
            </View>
            <View style={styles.resPill}>
              <Image source={COZY_FORGE_ICONS.forge_stone} style={styles.resIcon} resizeMode="contain" />
              <Text style={styles.resText}>{stone}</Text>
            </View>
            <View style={styles.resPill}>
              <Image source={COZY_FORGE_ICONS.soul_shard} style={styles.resIcon} resizeMode="contain" />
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
        ) : landData?.land.isOwner && pendingHarvest.readyIds.size > 0 && !battleMode ? (
          <Pressable
            style={styles.harvestAllPill}
            onPress={() => void handleHarvestAll()}
          >
            <MaterialCommunityIcons name="hand-coin" size={16} color="#052E16" />
            <Text style={styles.harvestAllText}>
              Harvest All
              {pendingHarvest.totalCoins > 0 ? ` · +${pendingHarvest.totalCoins}c` : ''}
              {pendingHarvest.totalStone > 0 ? ` +${pendingHarvest.totalStone}s` : ''}
              {pendingHarvest.totalShards > 0 ? ` +${pendingHarvest.totalShards}✦` : ''}
            </Text>
          </Pressable>
        ) : null}
      </SafeAreaView>

      {/* Floating Bottom Clash HUD */}
      <SafeAreaView edges={['bottom']} pointerEvents="box-none" style={styles.bottomOverlay}>
        {battleMode ? (
          <IsometricBattleOverlay
            buildings={buildings}
            playerLevel={playerLevel}
            barracksLevel={villageStats.barracksLevel}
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
                    onPress={() => setInfoOpen(true)}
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

                  {landData?.land.isOwner && isProducingMeta(selectedMeta) ? (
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
                  <MaterialCommunityIcons name="hammer-wrench" size={18} color={theme.primaryText} />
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
        keepLevel={tenshuLevel}
        onBuyBuilding={(m) => void handleBuyBuilding(m)}
      />

      <VillageOverviewSheet
        visible={overviewOpen}
        onClose={() => setOverviewOpen(false)}
        stats={villageStats}
        claimedMilestoneIds={claimedMilestoneIds}
        totalHarvestCount={totalHarvestCount}
        onClaimMilestone={(m) => void handleClaimMilestone(m)}
      />

      <BuildingInfoSheet
        visible={infoOpen}
        onClose={() => setInfoOpen(false)}
        building={selectedBuilding}
        meta={selectedMeta}
        keepLevel={tenshuLevel}
        coins={coins}
        stone={stone}
        isOwner={Boolean(landData?.land.isOwner)}
        onUpgrade={() => void handleUpgrade()}
      />
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.isDark ? '#0D1F18' : '#E7F5EC', position: 'relative' },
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
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: theme.isDark ? 0.35 : 0.12,
    shadowRadius: 8,
    elevation: 3,
  },
  villageBadge: {
    flex: 1,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: theme.isDark ? 0.35 : 0.12,
    shadowRadius: 8,
    elevation: 3,
  },
  eyebrow: { color: theme.primary, fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  title: { color: theme.textPrimary, fontSize: 13, fontWeight: '800' },
  resCluster: { flexDirection: 'row', gap: 5 },
  resPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: theme.isDark ? 0.3 : 0.1,
    shadowRadius: 6,
    elevation: 2,
  },
  resIcon: { width: 15, height: 15 },
  resText: { color: theme.textPrimary, fontSize: 11, fontWeight: '800' },
  statusBanner: {
    alignSelf: 'center',
    backgroundColor: theme.glassSurface ?? theme.card,
    borderWidth: 1,
    borderColor: theme.info,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  statusBannerText: { color: theme.textPrimary, fontSize: 11.5, fontWeight: '700' },
  harvestAllPill: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.warning,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 4,
  },
  harvestAllText: { color: '#052E16', fontSize: 12, fontWeight: '900' },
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
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    padding: 12,
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: theme.isDark ? 0.45 : 0.14,
    shadowRadius: 12,
    elevation: 4,
  },
  dockHeader: {},
  dockTitle: { color: theme.textPrimary, fontSize: 13.5, fontWeight: '800' },
  dockSub: { color: theme.textSecondary, fontSize: 11.5, marginTop: 1 },
  dockButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  dockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  dockBtnActive: { borderWidth: 1, borderColor: theme.info, backgroundColor: theme.primarySoft },
  dockBtnText: { color: theme.textPrimary, fontSize: 12, fontWeight: '700' },
  upgradeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.primary,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  collectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.warning,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  upgradeBtnText: { color: '#052E16', fontSize: 12, fontWeight: '900' },
  removeBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    borderRadius: 999,
    paddingHorizontal: 10,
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
    backgroundColor: '#E15B64',
    borderRadius: 999,
    paddingVertical: 13,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },
  raidBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  shopBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: theme.primary,
    borderRadius: 999,
    paddingVertical: 13,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },
  shopBtnText: { color: theme.primaryText, fontSize: 14, fontWeight: '900' },
});
