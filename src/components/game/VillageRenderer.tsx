import React, { useMemo } from 'react';
import {
  Group,
  Image as SkiaImage,
  LinearGradient,
  Path,
  Rect,
  Skia,
  useImage,
  vec,
} from '@shopify/react-native-skia';
import { CASTLE_ASSETS } from '../../assets/game-asset-registry';
import { diamondPoints, isoToScreen, TILE_H, TILE_W } from '../../game/engine/collision';

interface VillageRendererProps {
  gridCols: number;
  gridRows: number;
}

function makeDiamondSvg(cx: number, cy: number, w = TILE_W + 1, h = TILE_H + 1) {
  const pts = diamondPoints(cx, cy, w, h);
  return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y} L ${pts[2].x} ${pts[2].y} L ${pts[3].x} ${pts[3].y} Z`;
}

export function VillageRenderer({ gridCols, gridRows }: VillageRendererProps) {
  const sakuraImg = useImage(CASTLE_ASSETS.tree_sakura);
  const bambooImg = useImage(CASTLE_ASSETS.tree_bamboo);
  const bonsaiImg = useImage(CASTLE_ASSETS.decor_bonsai);
  const lanternImg = useImage(CASTLE_ASSETS.decor_lantern);

  const { lightGrassPath, darkGrassPath, roadPath, outerMeadowPath, borderOutlinePath, moatPath } =
    useMemo(() => {
      const lightSegs: string[] = [];
      const darkSegs: string[] = [];
      const roadSegs: string[] = [];

      const top = isoToScreen(-5, -5);
      const right = isoToScreen(gridCols + 5, -5);
      const bottom = isoToScreen(gridCols + 5, gridRows + 5);
      const left = isoToScreen(-5, gridRows + 5);
      const outer = Skia.Path.MakeFromSVGString(
        `M ${top.x} ${top.y} L ${right.x} ${right.y + TILE_H / 2} L ${bottom.x} ${bottom.y + TILE_H} L ${left.x} ${left.y + TILE_H / 2} Z`
      )!;

      const bt = isoToScreen(0, 0);
      const br = isoToScreen(gridCols, 0);
      const bb = isoToScreen(gridCols, gridRows);
      const bl = isoToScreen(0, gridRows);
      const border = Skia.Path.MakeFromSVGString(
        `M ${bt.x} ${bt.y} L ${br.x} ${br.y} L ${bb.x} ${bb.y} L ${bl.x} ${bl.y} Z`
      )!;

      const m1 = isoToScreen(-3, gridRows + 2);
      const m2 = isoToScreen(gridCols + 3, gridRows + 2);
      const m3 = isoToScreen(gridCols + 3, gridRows + 4);
      const m4 = isoToScreen(-3, gridRows + 4);
      const moat = Skia.Path.MakeFromSVGString(
        `M ${m1.x} ${m1.y} L ${m2.x} ${m2.y} L ${m3.x} ${m3.y} L ${m4.x} ${m4.y} Z`
      )!;

      const midX = Math.floor(gridCols / 2);
      const midY = Math.floor(gridRows / 2);

      for (let gy = -3; gy < gridRows + 3; gy++) {
        for (let gx = -3; gx < gridCols + 3; gx++) {
          const pos = isoToScreen(gx, gy);
          const isPlayable = gx >= 0 && gx < gridCols && gy >= 0 && gy < gridRows;
          const isRoad = isPlayable && (gx === midX || gy === midY);
          const tileSvg = makeDiamondSvg(pos.x, pos.y);
          if (isRoad) {
            roadSegs.push(tileSvg);
          } else if ((gx + gy) % 2 === 0) {
            lightSegs.push(tileSvg);
          } else {
            darkSegs.push(tileSvg);
          }
        }
      }

      return {
        lightGrassPath: Skia.Path.MakeFromSVGString(lightSegs.join(' '))!,
        darkGrassPath: Skia.Path.MakeFromSVGString(darkSegs.join(' '))!,
        roadPath: Skia.Path.MakeFromSVGString(roadSegs.join(' '))!,
        outerMeadowPath: outer,
        borderOutlinePath: border,
        moatPath: moat,
      };
    }, [gridCols, gridRows]);

  const forestProps = useMemo(() => {
    const spots: { x: number; y: number; kind: 'sakura' | 'bamboo' | 'bonsai' | 'lantern' }[] = [
      { ...isoToScreen(-2, -2), kind: 'sakura' },
      { ...isoToScreen(2, -2), kind: 'bamboo' },
      { ...isoToScreen(7, -2), kind: 'sakura' },
      { ...isoToScreen(12, -2), kind: 'bamboo' },
      { ...isoToScreen(-2, 3), kind: 'bamboo' },
      { ...isoToScreen(-2, 8), kind: 'sakura' },
      { ...isoToScreen(13, 3), kind: 'sakura' },
      { ...isoToScreen(13, 8), kind: 'bamboo' },
      { ...isoToScreen(0, 12), kind: 'lantern' },
      { ...isoToScreen(6, 12), kind: 'lantern' },
      { ...isoToScreen(11, 12), kind: 'bonsai' },
    ];
    return spots;
  }, []);

  return (
    <Group>
      {/* Deep emerald forest backdrop */}
      <Rect x={0} y={0} width={1400} height={1000} color="#173823" />

      {/* Continuous painted meadow */}
      <Path path={outerMeadowPath}>
        <LinearGradient
          start={vec(560, 40)}
          end={vec(560, 820)}
          colors={['#2F7A44', '#266538', '#1E522D']}
        />
      </Path>

      {/* Mowed Clash-of-Clans checkerboard turf (seamless, 0 black gaps) */}
      <Path path={lightGrassPath} color="#3B8C4F" opacity={0.48} />
      <Path path={darkGrassPath} color="#2B6B3B" opacity={0.35} />

      {/* Cobblestone Crossroad */}
      <Path path={roadPath} color="#64748B" />
      <Path path={roadPath} color="#94A3B8" style="stroke" strokeWidth={1} opacity={0.45} />

      {/* Outer River / Moat */}
      <Path path={moatPath}>
        <LinearGradient
          start={vec(300, 620)}
          end={vec(700, 720)}
          colors={['#0EA5E9', '#0284C7']}
        />
      </Path>

      {/* Subtle Village Boundary Border */}
      <Path
        path={borderOutlinePath}
        color="#A7F3D0"
        style="stroke"
        strokeWidth={1.6}
        opacity={0.35}
      />

      {/* Perimeter Sakura & Bamboo Forest */}
      {forestProps.map((p, idx) => {
        const img =
          p.kind === 'sakura'
            ? sakuraImg
            : p.kind === 'bamboo'
            ? bambooImg
            : p.kind === 'lantern'
            ? lanternImg
            : bonsaiImg;
        if (!img) return null;
        const size = p.kind === 'sakura' || p.kind === 'bamboo' ? 76 : 48;
        return (
          <SkiaImage
            key={`fp_${idx}`}
            image={img}
            x={p.x - size / 2}
            y={p.y - size * 0.65}
            width={size}
            height={size}
            fit="contain"
          />
        );
      })}
    </Group>
  );
}
