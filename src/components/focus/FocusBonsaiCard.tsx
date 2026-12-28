import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import {
  TREE_SPECIES_CATALOG,
  type TreeSpecies,
} from '../../services/focus/focus-forest-service';

interface FocusBonsaiCardProps {
  /** Real elapsed progress 0..1 */
  progress: number;
  isRunning: boolean;
  species?: TreeSpecies;
  onPressSeed?: () => void;
}

/**
 * Driven strictly by real elapsed timer progress (never animation frames as clock).
 * 0% seed -> 25% stem -> 50% branches/nodes -> 75% leaves/buds -> 100% canopy/bloom + glow.
 */
export function FocusBonsaiCard({
  progress,
  isRunning,
  species = 'bonsai',
  onPressSeed,
}: FocusBonsaiCardProps) {
  const pct = Math.max(0, Math.min(1, progress));
  const meta = TREE_SPECIES_CATALOG[species] ?? TREE_SPECIES_CATALOG.bonsai;

  const stageLabel =
    pct >= 1
      ? species === 'lotus'
        ? 'Full Lotus Bloom'
        : species === 'sakura'
          ? 'Sakura in Bloom'
          : species === 'bamboo'
            ? 'Tall Jade Stalks'
            : 'Full Canopy'
      : pct >= 0.75
        ? species === 'sakura' || species === 'lotus'
          ? 'Buds Opening'
          : 'Leaves Blooming'
        : pct >= 0.5
          ? species === 'bamboo'
            ? 'Nodes Rising'
            : 'Branches Growing'
          : pct >= 0.25
            ? 'Stem Rising'
            : 'Seed Planted';

  const Wrapper = onPressSeed ? TouchableOpacity : View;

  return (
    <Wrapper
      style={styles.container}
      {...(onPressSeed ? { onPress: onPressSeed, activeOpacity: 0.82 } : {})}
    >
      <Svg width={52} height={46} viewBox="0 0 56 48">
        {/* Ceramic Pot / Pond Base */}
        {species === 'lotus' ? (
          <>
            <Ellipse cx="28" cy="39" rx="16" ry="5" fill="#0E7490" opacity={0.85} />
            <Ellipse cx="28" cy="38" rx="12" ry="3.2" fill="#38BDF8" opacity={0.55} />
          </>
        ) : (
          <>
            <Rect x="16" y="36" width="24" height="8" rx="3" fill="#8B5E4B" />
            <Rect x="14" y="34" width="28" height="3.5" rx="1.5" fill="#A6745D" />
            <Ellipse cx="28" cy="34.5" rx="11" ry="1.8" fill="#3E2B23" />
          </>
        )}

        {/* 0-24%: Seed */}
        {pct < 0.25 ? (
          <Circle cx="28" cy={species === 'lotus' ? 36 : 32} r="2.8" fill={meta.canopyColor} />
        ) : null}

        {/* Bamboo Species */}
        {species === 'bamboo' && pct >= 0.25 && (
          <>
            <Path d="M25 34 L25 18" stroke="#16A34A" strokeWidth="3.2" strokeLinecap="round" />
            {pct >= 0.5 && (
              <>
                <Path d="M31 34 L31 14" stroke="#22C55E" strokeWidth="3.2" strokeLinecap="round" />
                <Path d="M23 26 L27 26 M29 22 L33 22" stroke="#14532D" strokeWidth="1.2" />
              </>
            )}
            {pct >= 0.75 && (
              <>
                <Ellipse cx="20" cy="20" rx="5" ry="2.2" fill="#4ADE80" />
                <Ellipse cx="36" cy="17" rx="5" ry="2.2" fill="#4ADE80" />
              </>
            )}
            {pct >= 1 && (
              <>
                <Circle cx="28" cy="13" r="10" fill="#86EFAC" opacity={0.22} />
                <Ellipse cx="28" cy="12" rx="8" ry="3.6" fill="#22C55E" />
              </>
            )}
          </>
        )}

        {/* Lotus Species */}
        {species === 'lotus' && pct >= 0.25 && (
          <>
            <Path d="M28 38 Q27 29 28 22" stroke="#15803D" strokeWidth="2.4" fill="none" />
            {pct >= 0.5 && <Ellipse cx="21" cy="36" rx="5.5" ry="2" fill="#22C55E" />}
            {pct >= 0.75 && (
              <>
                <Ellipse cx="24" cy="20" rx="4" ry="7" fill="#FDE047" />
                <Ellipse cx="32" cy="20" rx="4" ry="7" fill="#FBBF24" />
              </>
            )}
            {pct >= 1 && (
              <>
                <Circle cx="28" cy="18" r="11" fill="#FEF08A" opacity={0.25} />
                <Ellipse cx="28" cy="18" rx="4.5" ry="8" fill="#F59E0B" />
              </>
            )}
          </>
        )}

        {/* Bonsai & Sakura Species */}
        {(species === 'bonsai' || species === 'sakura') && pct >= 0.25 && (
          <>
            <Path
              d="M28 34 Q 24 26 29 19"
              stroke="#784B32"
              strokeWidth="3.8"
              strokeLinecap="round"
              fill="none"
            />
            {pct >= 0.5 && (
              <>
                <Path d="M27 25 Q 20 22 17 18" stroke="#784B32" strokeWidth="2.4" strokeLinecap="round" fill="none" />
                <Path d="M28 22 Q 34 19 38 15" stroke="#784B32" strokeWidth="2.4" strokeLinecap="round" fill="none" />
              </>
            )}
            {pct >= 0.75 && (
              <>
                <Ellipse
                  cx="17"
                  cy="16"
                  rx="7"
                  ry="4.5"
                  fill={species === 'sakura' ? '#F9A8D4' : '#4ADE80'}
                />
                <Ellipse
                  cx="38"
                  cy="14"
                  rx="7.5"
                  ry="4.8"
                  fill={species === 'sakura' ? '#F472B6' : '#22C55E'}
                />
              </>
            )}
            {pct >= 1 && (
              <>
                <Circle
                  cx="28"
                  cy="12"
                  r="10"
                  fill={species === 'sakura' ? '#FBCFE8' : '#FDE047'}
                  opacity={0.24}
                />
                <Ellipse
                  cx="28"
                  cy="12"
                  rx="10"
                  ry="6"
                  fill={species === 'sakura' ? '#EC4899' : '#10B981'}
                />
              </>
            )}
          </>
        )}
      </Svg>

      <View style={styles.meta}>
        <Text style={[styles.kicker, { color: meta.canopyColor }]}>
          {meta.name.toUpperCase()} · {Math.round(pct * 100)}%
        </Text>
        <Text style={styles.stage}>{stageLabel}</Text>
        <Text style={styles.status}>
          {isRunning ? 'Growing with your focus' : onPressSeed ? 'Tap to change seed or view forest' : 'Paused'}
        </Text>
      </View>

      {onPressSeed && (
        <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.65)" />
      )}
    </Wrapper>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(0,0,0,0.34)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  meta: { flex: 1, gap: 1 },
  kicker: { fontSize: 9.5, fontWeight: '800', letterSpacing: 0.6 },
  stage: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
  status: { fontSize: 10.5, color: 'rgba(255,255,255,0.72)' },
});
