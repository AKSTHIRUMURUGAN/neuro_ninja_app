export interface TroopEntity {
  id: string;
  kind: 'striker' | 'ranger' | 'guard';
  gx: number;
  gy: number;
  hp: number;
  maxHp: number;
  dps: number;
  targetBuildingId: string | null;
  state: 'walk' | 'attack' | 'dead';
}

export interface ProjectileEntity {
  id: string;
  fromGx: number;
  fromGy: number;
  toGx: number;
  toGy: number;
  progress: number; // 0..1
  color: string;
}

export interface BattleEffectEntity {
  id: string;
  gx: number;
  gy: number;
  label: string;
  color: string;
  ttl: number; // 0..1
}
