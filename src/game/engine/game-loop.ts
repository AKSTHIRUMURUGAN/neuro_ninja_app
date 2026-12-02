import type { LandBuildingPlacement } from '../../services/shinobi-realm/realm-engine';
import { VILLAGE_BUILDING_MAP } from '../../components/realm/village-catalog';
import type { BattleEffectEntity, ProjectileEntity, TroopEntity } from './game-state';

export function stepSiegeTick(
  buildings: LandBuildingPlacement[],
  hpMap: Record<string, { hp: number; maxHp: number }>,
  troops: TroopEntity[],
  projectiles: ProjectileEntity[],
  effects: BattleEffectEntity[],
  playerLevel: number
) {
  const nextHp = { ...hpMap };
  const nextEffects: BattleEffectEntity[] = effects
    .map((e) => ({ ...e, ttl: e.ttl - 0.14 }))
    .filter((e) => e.ttl > 0);

  const nextProjectiles: ProjectileEntity[] = projectiles
    .map((p) => ({ ...p, progress: p.progress + 0.34 }))
    .filter((p) => p.progress < 1);

  const aliveBuildings = buildings.filter((b) => (nextHp[b.buildingInstanceId]?.hp ?? 0) > 0);

  const nextTroops: TroopEntity[] = troops.map((tr) => {
    if (tr.state === 'dead' || aliveBuildings.length === 0) return tr;

    // Pick nearest alive building
    let nearest = aliveBuildings[0];
    let bestDist = Infinity;
    for (const b of aliveBuildings) {
      const dist = Math.hypot(b.gridX - tr.gx, b.gridY - tr.gy);
      if (dist < bestDist) {
        bestDist = dist;
        nearest = b;
      }
    }

    const attackRange = tr.kind === 'ranger' ? 2.4 : 1.1;
    if (bestDist <= attackRange) {
      const dmg = Math.round((tr.dps + playerLevel * 8) * 0.55);
      const cur = nextHp[nearest.buildingInstanceId];
      if (cur && cur.hp > 0) {
        nextHp[nearest.buildingInstanceId] = { ...cur, hp: Math.max(0, cur.hp - dmg) };
        nextEffects.push({
          id: `fx_${Date.now()}_${Math.random()}`,
          gx: nearest.gridX,
          gy: nearest.gridY,
          label: `-${dmg}`,
          color: '#FBBF24',
          ttl: 1,
        });
      }
      return { ...tr, targetBuildingId: nearest.buildingInstanceId, state: 'attack' };
    }

    const dx = nearest.gridX - tr.gx;
    const dy = nearest.gridY - tr.gy;
    const step = tr.kind === 'striker' ? 0.45 : 0.36;
    return {
      ...tr,
      gx: tr.gx + (dx / Math.max(0.1, bestDist)) * step,
      gy: tr.gy + (dy / Math.max(0.1, bestDist)) * step,
      targetBuildingId: nearest.buildingInstanceId,
      state: 'walk',
    };
  });

  // Defense towers fire kunai projectiles at closest alive troop
  const aliveTroops = nextTroops.filter((t) => t.state !== 'dead');
  if (aliveTroops.length > 0) {
    for (const b of aliveBuildings) {
      const meta = VILLAGE_BUILDING_MAP[b.definitionId];
      if (!meta?.defenseDps) continue;
      if (Math.random() < 0.45) {
        const target = aliveTroops[0];
        nextProjectiles.push({
          id: `prj_${b.buildingInstanceId}_${Date.now()}_${Math.random()}`,
          fromGx: b.gridX,
          fromGy: b.gridY,
          toGx: target.gx,
          toGy: target.gy,
          progress: 0.1,
          color: '#38BDF8',
        });
      }
    }
  }

  return { nextHp, nextTroops, nextProjectiles, nextEffects };
}
