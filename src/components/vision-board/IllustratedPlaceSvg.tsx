import React from 'react';
import Svg, { Circle, Ellipse, Path, Polygon, Rect } from 'react-native-svg';
import type { PlaceKey, StickerKey } from '../../types/vision-board';

export function IllustratedPlaceSvg({
  placeKey,
  width = 220,
  height = 140,
}: {
  placeKey: PlaceKey;
  width?: number;
  height?: number;
}) {
  return (
    <Svg width={width} height={height} viewBox="0 0 220 140" preserveAspectRatio="xMidYMid slice">
      {placeKey === 'mountains' ? (
        <>
          <Rect width="220" height="140" fill="#D9E6EC" />
          <Circle cx="170" cy="34" r="16" fill="#FDE68A" />
          <Polygon points="0,140 65,48 135,140" fill="#7D98A1" />
          <Polygon points="85,140 155,38 220,140" fill="#5B7883" />
          <Polygon points="65,48 51,68 79,68" fill="#F8FAFC" />
          <Polygon points="155,38 139,60 171,60" fill="#F8FAFC" />
        </>
      ) : null}

      {placeKey === 'ocean' ? (
        <>
          <Rect width="220" height="140" fill="#BAE6FD" />
          <Circle cx="110" cy="58" r="22" fill="#FCD34D" />
          <Rect y="82" width="220" height="58" fill="#0284C7" />
          <Path d="M0 98 Q35 88 70 98 T140 98 T220 98" stroke="#E0F2FE" strokeWidth="2.5" fill="none" />
          <Path d="M10 116 Q45 106 80 116 T150 116 T220 116" stroke="#7DD3FC" strokeWidth="2" fill="none" />
        </>
      ) : null}

      {placeKey === 'forest' ? (
        <>
          <Rect width="220" height="140" fill="#D1FAE5" />
          <Polygon points="45,125 65,42 85,125" fill="#15803D" />
          <Polygon points="95,125 120,28 145,125" fill="#166534" />
          <Polygon points="150,125 172,48 194,125" fill="#15803D" />
          <Rect y="120" width="220" height="20" fill="#14532D" />
        </>
      ) : null}

      {placeKey === 'city' ? (
        <>
          <Rect width="220" height="140" fill="#FDE68A" />
          <Rect x="20" y="54" width="34" height="86" fill="#475569" />
          <Rect x="62" y="34" width="40" height="106" fill="#334155" />
          <Rect x="110" y="64" width="36" height="76" fill="#475569" />
          <Rect x="154" y="42" width="44" height="98" fill="#1E293B" />
          <Rect x="72" y="48" width="8" height="8" fill="#FEF08A" />
          <Rect x="86" y="48" width="8" height="8" fill="#FEF08A" />
          <Rect x="166" y="56" width="8" height="8" fill="#FEF08A" />
        </>
      ) : null}

      {placeKey === 'night_sky' ? (
        <>
          <Rect width="220" height="140" fill="#0F172A" />
          <Circle cx="164" cy="38" r="16" fill="#FEF3C7" />
          <Circle cx="171" cy="34" r="14" fill="#0F172A" />
          <Circle cx="42" cy="36" r="2" fill="#FDE68A" />
          <Circle cx="86" cy="24" r="1.5" fill="#FFFFFF" />
          <Circle cx="118" cy="54" r="2" fill="#FDE68A" />
          <Polygon points="0,140 80,86 150,140" fill="#1E293B" />
          <Polygon points="95,140 165,78 220,140" fill="#334155" />
        </>
      ) : null}

      {placeKey === 'home' ? (
        <>
          <Rect width="220" height="140" fill="#FFEDD5" />
          <Rect y="108" width="220" height="32" fill="#86EFAC" />
          <Rect x="64" y="66" width="92" height="54" fill="#FEF3C7" />
          <Polygon points="54,68 110,26 166,68" fill="#B45309" />
          <Rect x="98" y="88" width="24" height="32" fill="#78350F" />
          <Rect x="74" y="80" width="16" height="16" fill="#FDE047" />
        </>
      ) : null}

      {placeKey === 'study' ? (
        <>
          <Rect width="220" height="140" fill="#F5ECD8" />
          <Rect x="32" y="96" width="156" height="12" rx="3" fill="#78350F" />
          <Rect x="72" y="66" width="76" height="30" rx="4" fill="#334155" />
          <Circle cx="164" cy="52" r="14" fill="#FDE047" opacity={0.45} />
          <Polygon points="154,62 174,62 169,48 159,48" fill="#B45309" />
        </>
      ) : null}

      {placeKey === 'travel' ? (
        <>
          <Rect width="220" height="140" fill="#E0F2FE" />
          <Circle cx="110" cy="70" r="42" fill="#38BDF8" />
          <Path d="M84 54 Q102 44 116 58 Q130 68 118 86 Q98 92 86 76 Z" fill="#4ADE80" />
          <Path d="M40 34 Q110 12 182 40" stroke="#F97316" strokeWidth="2.5" strokeDasharray="5 4" fill="none" />
        </>
      ) : null}

      {placeKey === 'creative' ? (
        <>
          <Rect width="220" height="140" fill="#FCE7F3" />
          <Ellipse cx="110" cy="76" rx="54" ry="38" fill="#FDE68A" />
          <Circle cx="84" cy="66" r="9" fill="#EC4899" />
          <Circle cx="110" cy="56" r="9" fill="#8B5CF6" />
          <Circle cx="136" cy="68" r="9" fill="#10B981" />
          <Circle cx="122" cy="90" r="9" fill="#F59E0B" />
        </>
      ) : null}
    </Svg>
  );
}

export function VisionStickerSvg({
  stickerKey,
  size = 64,
}: {
  stickerKey: StickerKey;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      {stickerKey === 'tape' ? (
        <Rect x="6" y="20" width="52" height="22" rx="3" fill="rgba(251, 191, 36, 0.72)" />
      ) : null}
      {stickerKey === 'pin' ? (
        <>
          <Circle cx="32" cy="24" r="14" fill="#DC2626" />
          <Circle cx="28" cy="20" r="4" fill="#FCA5A5" />
          <Polygon points="30,36 34,36 32,56" fill="#64748B" />
        </>
      ) : null}
      {stickerKey === 'leaf' ? (
        <>
          <Ellipse cx="32" cy="32" rx="14" ry="24" fill="#16A34A" />
          <Path d="M32 10 L32 54 M32 24 L22 18 M32 34 L42 28" stroke="#DCFCE7" strokeWidth="2" />
        </>
      ) : null}
      {stickerKey === 'star' ? (
        <Polygon
          points="32,6 39,23 58,24 43,36 48,55 32,45 16,55 21,36 6,24 25,23"
          fill="#F59E0B"
        />
      ) : null}
      {stickerKey === 'lantern' ? (
        <>
          <Rect x="24" y="8" width="16" height="6" rx="2" fill="#78350F" />
          <Rect x="18" y="14" width="28" height="34" rx="12" fill="#F97316" />
          <Circle cx="32" cy="31" r="8" fill="#FEF08A" />
          <Rect x="24" y="48" width="16" height="6" rx="2" fill="#78350F" />
        </>
      ) : null}
      {stickerKey === 'ninja' ? (
        <>
          <Circle cx="32" cy="32" r="22" fill="#1E293B" />
          <Rect x="10" y="20" width="44" height="8" rx="4" fill="#DC2626" />
          <Rect x="16" y="28" width="32" height="12" rx="6" fill="#FDE68A" />
          <Circle cx="25" cy="34" r="2.5" fill="#0F172A" />
          <Circle cx="39" cy="34" r="2.5" fill="#0F172A" />
        </>
      ) : null}
    </Svg>
  );
}
