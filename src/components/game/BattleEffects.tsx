import React from 'react';
import {
  Circle,
  Group,
  Image as SkiaImage,
  Line,
  useImage,
  vec,
} from '@shopify/react-native-skia';
import { NINJA_ANIMATIONS } from '../../assets/game-asset-registry';
import { isoToScreen } from '../../game/engine/collision';
import type {
  BattleEffectEntity,
  ProjectileEntity,
  TroopEntity,
} from '../../game/engine/game-state';

interface NinjaAndEffectsProps {
  patrolCitizens: { id: string; gx: number; gy: number }[];
  troops: TroopEntity[];
  projectiles: ProjectileEntity[];
  effects: BattleEffectEntity[];
  animFrame: number;
}

export function NinjaAndEffectsRenderer({
  patrolCitizens,
  troops,
  projectiles,
  effects,
  animFrame,
}: NinjaAndEffectsProps) {
  const walk0 = useImage(NINJA_ANIMATIONS.walk[0] as number);
  const walk1 = useImage((NINJA_ANIMATIONS.walk[1] ?? NINJA_ANIMATIONS.walk[0]) as number);
  const atk0 = useImage(NINJA_ANIMATIONS.attack[0] as number);
  const atk1 = useImage((NINJA_ANIMATIONS.attack[1] ?? NINJA_ANIMATIONS.attack[0]) as number);

  const walkImg = animFrame % 2 === 0 ? walk0 : walk1;
  const atkImg = animFrame % 2 === 0 ? atk0 : atk1;

  return (
    <Group>
      {/* Ambient Village Shinobi Citizens */}
      {patrolCitizens.map((c) => {
        const pos = isoToScreen(c.gx, c.gy);
        if (!walkImg) return null;
        return (
          <SkiaImage
            key={c.id}
            image={walkImg}
            x={pos.x - 16}
            y={pos.y - 14}
            width={32}
            height={32}
            fit="contain"
          />
        );
      })}

      {/* Active Siege Troops */}
      {troops.map((tr) => {
        if (tr.state === 'dead') return null;
        const pos = isoToScreen(tr.gx, tr.gy);
        const img = tr.state === 'attack' ? atkImg : walkImg;
        if (!img) return null;
        return (
          <SkiaImage
            key={tr.id}
            image={img}
            x={pos.x - 18}
            y={pos.y - 16}
            width={36}
            height={36}
            fit="contain"
          />
        );
      })}

      {/* Defense Tower Kunai Projectiles */}
      {projectiles.map((p) => {
        const gx = p.fromGx + (p.toGx - p.fromGx) * p.progress;
        const gy = p.fromGy + (p.toGy - p.fromGy) * p.progress;
        const pos = isoToScreen(gx, gy);
        const prevPos = isoToScreen(
          p.fromGx + (p.toGx - p.fromGx) * Math.max(0, p.progress - 0.12),
          p.fromGy + (p.toGy - p.fromGy) * Math.max(0, p.progress - 0.12)
        );
        return (
          <Group key={p.id}>
            <Line
              p1={vec(prevPos.x, prevPos.y)}
              p2={vec(pos.x, pos.y)}
              color={p.color}
              strokeWidth={3}
            />
            <Circle cx={pos.x} cy={pos.y} r={3.5} color="#F8FAFC" />
          </Group>
        );
      })}

      {/* Impact Sparks */}
      {effects.map((fx) => {
        const pos = isoToScreen(fx.gx, fx.gy);
        return (
          <Circle
            key={fx.id}
            cx={pos.x}
            cy={pos.y - (1 - fx.ttl) * 20}
            r={6 * fx.ttl}
            color={fx.color}
            opacity={fx.ttl}
          />
        );
      })}
    </Group>
  );
}
