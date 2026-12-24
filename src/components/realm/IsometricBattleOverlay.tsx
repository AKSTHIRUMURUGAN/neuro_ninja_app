import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { LandBuildingPlacement } from '../../services/shinobi-realm/realm-engine';
import { walletService } from '../../services/wallet/wallet-service';
import type {
  BattleEffectEntity,
  ProjectileEntity,
  TroopEntity,
} from '../../game/engine/game-state';
import { stepSiegeTick } from '../../game/engine/game-loop';
import { VILLAGE_BUILDING_MAP } from './village-catalog';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface IsometricBattleOverlayProps {
  buildings: LandBuildingPlacement[];
  playerLevel: number;
  barracksLevel?: number;
  deploySpot?: { gx: number; gy: number; seq: number } | null;
  onHpChange: (overrides: Record<string, { hp: number; maxHp: number }>) => void;
  onSimulationUpdate: (
    troops: TroopEntity[],
    projectiles: ProjectileEntity[],
    effects: BattleEffectEntity[]
  ) => void;
  onSettled: (coinsEarned: number) => void;
  onExit: () => void;
}

type MCIIconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

const TROOPS: { id: TroopEntity['kind']; name: string; dps: number; icon: MCIIconName; color: string }[] = [
  { id: 'striker', name: 'Shadow Striker', dps: 140, icon: 'sword-cross', color: '#EF4444' },
  { id: 'ranger', name: 'Kunai Ranger', dps: 110, icon: 'bullseye-arrow', color: '#38BDF8' },
  { id: 'guard', name: 'Iron Guard', dps: 95, icon: 'shield-half-full', color: '#10B981' },
];

export function IsometricBattleOverlay({
  buildings,
  playerLevel,
  barracksLevel = 0,
  deploySpot,
  onHpChange,
  onSimulationUpdate,
  onSettled,
  onExit,
}: IsometricBattleOverlayProps) {
  const maxSquadCap = Math.min(24, 12 + barracksLevel * 2);
  const styles = useThemedStyles(createStyles);
  const [selectedTroop, setSelectedTroop] = useState(TROOPS[0]);
  const [troops, setTroops] = useState<TroopEntity[]>([]);
  const [projectiles, setProjectiles] = useState<ProjectileEntity[]>([]);
  const [effects, setEffects] = useState<BattleEffectEntity[]>([]);
  const [settled, setSettled] = useState(false);
  const [summaryVisible, setSummaryVisible] = useState(false);
  const [earnedReward, setEarnedReward] = useState({ coins: 0, xp: 0 });
  const settledRef = useRef(false);

  const [hpMap, setHpMap] = useState<Record<string, { hp: number; maxHp: number }>>(() => {
    const init: Record<string, { hp: number; maxHp: number }> = {};
    for (const b of buildings) {
      const meta = VILLAGE_BUILDING_MAP[b.definitionId];
      const maxHp = (meta?.baseHp ?? 500) + (b.level - 1) * 120;
      init[b.buildingInstanceId] = { hp: maxHp, maxHp };
    }
    return init;
  });

  const simRef = useRef({ hpMap, troops, projectiles, effects });
  useEffect(() => {
    simRef.current = { hpMap, troops, projectiles, effects };
  }, [hpMap, troops, projectiles, effects]);

  useEffect(() => {
    onHpChange(hpMap);
  }, [hpMap, onHpChange]);

  useEffect(() => {
    onSimulationUpdate(troops, projectiles, effects);
  }, [troops, projectiles, effects, onSimulationUpdate]);

  useEffect(() => {
    if (troops.length === 0) return;
    const timer = setInterval(() => {
      const cur = simRef.current;
      const res = stepSiegeTick(
        buildings,
        cur.hpMap,
        cur.troops,
        cur.projectiles,
        cur.effects,
        playerLevel
      );
      setHpMap(res.nextHp);
      setTroops(res.nextTroops);
      setProjectiles(res.nextProjectiles);
      setEffects(res.nextEffects);
    }, 350);
    return () => clearInterval(timer);
  }, [troops.length, buildings, playerLevel]);

  const spawnTroopAt = (troop: (typeof TROOPS)[number], gx: number, gy: number) => {
    if (simRef.current.troops.length >= maxSquadCap || settledRef.current) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setTroops((prev) => [
      ...prev,
      {
        id: `tr_${Date.now()}_${prev.length}`,
        kind: troop.id,
        gx,
        gy,
        hp: 300,
        maxHp: 300,
        dps: troop.dps,
        targetBuildingId: null,
        state: 'walk',
      },
    ]);
  };

  useEffect(() => {
    if (!deploySpot) return;
    spawnTroopAt(selectedTroop, deploySpot.gx, deploySpot.gy);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deploySpot?.seq]);

  const totalBuildings = Math.max(1, Object.keys(hpMap).length);
  const destroyedCount = Object.values(hpMap).filter((v) => v.hp === 0).length;
  const destructionPct = Math.round((destroyedCount / totalBuildings) * 100);
  const tenshu = buildings.find((b) => b.definitionId === 'tenshu');
  const tenshuDestroyed = tenshu ? (hpMap[tenshu.buildingInstanceId]?.hp ?? 1) === 0 : false;
  const stars =
    (destructionPct >= 50 ? 1 : 0) + (tenshuDestroyed ? 1 : 0) + (destructionPct === 100 ? 1 : 0);

  const finishAndClaim = async () => {
    if (settledRef.current) {
      setSummaryVisible(true);
      return;
    }
    settledRef.current = true;
    setSettled(true);
    const rewardCoins = stars > 0 ? stars * 25 + Math.round(destructionPct * 0.4) : 0;
    const rewardXp = stars * 20;
    if (rewardCoins > 0) {
      await walletService.creditCoins(
        rewardCoins,
        rewardXp,
        'game',
        `Village Siege (${stars}★, ${destructionPct}%)`
      );
      onSettled(rewardCoins);
    }
    setEarnedReward({ coins: rewardCoins, xp: rewardXp });
    setSummaryVisible(true);
  };

  const quickDeploy = (troop: (typeof TROOPS)[number]) => {
    setSelectedTroop(troop);
    const spawns = [
      [0, 5],
      [5, 0],
      [11, 5],
      [5, 11],
    ];
    const pt = spawns[troops.length % spawns.length];
    spawnTroopAt(troop, pt[0], pt[1]);
  };

  return (
    <View style={styles.bar}>
      <View style={styles.topRow}>
        <View>
          <Text style={styles.title}>
            VILLAGE SIEGE · {'★'.repeat(stars)}
            {'☆'.repeat(3 - stars)}
          </Text>
          <Text style={styles.sub}>
            Destruction: {destructionPct}% · Deployed: {troops.length}/{maxSquadCap} (Tap map or troop)
          </Text>
        </View>
        <Pressable onPress={() => void finishAndClaim()} style={styles.endBtn}>
          <Text style={styles.endBtnText}>{stars > 0 ? 'Claim & Exit' : 'End Raid'}</Text>
        </Pressable>
      </View>

      <View style={styles.troopRow}>
        {TROOPS.map((t) => {
          const active = selectedTroop.id === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => quickDeploy(t)}
              style={[styles.troopBtn, active && styles.troopBtnActive]}
            >
              <MaterialCommunityIcons name={t.icon} size={22} color={t.color} />
              <Text style={styles.troopName}>{t.name}</Text>
              <Text style={styles.troopDps}>{t.dps} DPS</Text>
            </Pressable>
          );
        })}
      </View>

      <Modal visible={summaryVisible} transparent animationType="fade" onRequestClose={onExit}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalStars}>
              {'★'.repeat(stars)}
              {'☆'.repeat(3 - stars)}
            </Text>
            <Text style={styles.modalTitle}>
              {stars > 0 ? 'VICTORY!' : 'RAID COMPLETE'}
            </Text>
            <Text style={styles.modalSub}>
              Destruction: {destructionPct}% · +{earnedReward.coins} Coins · +{earnedReward.xp} XP
            </Text>
            <Pressable onPress={onExit} style={styles.modalBtn}>
              <Text style={styles.modalBtnText}>Return to Village</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  bar: {
    backgroundColor: 'rgba(17, 24, 39, 0.96)',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: theme.danger,
    padding: 12,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { color: theme.warning, fontSize: 13, fontWeight: '900', letterSpacing: 0.6 },
  sub: { color: theme.textSecondary, fontSize: 11, fontWeight: '600', marginTop: 2 },
  endBtn: {
    backgroundColor: theme.danger,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  endBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  troopRow: { flexDirection: 'row', gap: 8 },
  troopBtn: {
    flex: 1,
    backgroundColor: theme.cardBorder,
    borderRadius: 12,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  troopBtnActive: {
    borderColor: theme.warning,
  },
  troopIcon: { fontSize: 18 },
  troopName: { color: theme.textPrimary, fontSize: 11, fontWeight: '800', marginTop: 2 },
  troopDps: { color: theme.textSecondary, fontSize: 10, fontWeight: '600' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: theme.warning,
    padding: 22,
    alignItems: 'center',
    gap: 10,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  modalStars: { fontSize: 34, color: theme.warning, letterSpacing: 4 },
  modalTitle: { fontSize: 22, fontWeight: '900', color: theme.textPrimary },
  modalSub: { fontSize: 13, fontWeight: '700', color: theme.textSecondary, textAlign: 'center' },
  modalBtn: {
    marginTop: 8,
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingHorizontal: 22,
    paddingVertical: 12,
  },
  modalBtnText: { color: '#052E16', fontSize: 14, fontWeight: '900' },
});
