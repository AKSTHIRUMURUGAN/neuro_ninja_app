import React, { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { COZY_MS } from '../../constants/motion';

export interface MoodExpressionOption {
  id: string;
  label: string;
  tint: string;
  mouthPath: string;
  browOffset: number;
}

export const MOOD_EXPRESSIONS: MoodExpressionOption[] = [
  { id: 'heavy', label: 'Heavy', tint: '#94A3B8', mouthPath: 'M14 27 Q20 22 26 27', browOffset: 2 },
  { id: 'low', label: 'Low', tint: '#60A5FA', mouthPath: 'M15 26 Q20 24 25 26', browOffset: 1 },
  { id: 'steady', label: 'Steady', tint: '#34D399', mouthPath: 'M14 25 L26 25', browOffset: 0 },
  { id: 'bright', label: 'Bright', tint: '#FBBF24', mouthPath: 'M14 24 Q20 29 26 24', browOffset: -1 },
  { id: 'radiant', label: 'Radiant', tint: '#F472B6', mouthPath: 'M13 23 Q20 31 27 23', browOffset: -2 },
];

export function MoodExpressionRow({
  selectedId,
  onSelect,
}: {
  selectedId: string;
  onSelect: (opt: MoodExpressionOption) => void;
}) {
  const [scaleAnim] = useState(() => new Animated.Value(1));

  useEffect(() => {
    scaleAnim.setValue(0.92);
    Animated.timing(scaleAnim, {
      toValue: 1,
      duration: COZY_MS.card,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start();
  }, [selectedId, scaleAnim]);

  return (
    <View style={styles.row}>
      {MOOD_EXPRESSIONS.map((opt) => {
        const active = opt.id === selectedId;
        return (
          <TouchableOpacity
            key={opt.id}
            activeOpacity={0.85}
            onPress={() => {
              void Haptics.selectionAsync();
              onSelect(opt);
            }}
            style={[
              styles.pill,
              active && { backgroundColor: `${opt.tint}26`, borderColor: opt.tint },
            ]}
          >
            <Animated.View style={active ? { transform: [{ scale: scaleAnim }] } : undefined}>
              <Svg width={34} height={34} viewBox="0 0 40 40">
                <Circle cx="20" cy="20" r="16" fill={opt.tint} opacity={active ? 0.95 : 0.45} />
                <Circle cx="15" cy={17 + opt.browOffset * 0.4} r="1.8" fill="#1F2937" />
                <Circle cx="25" cy={17 + opt.browOffset * 0.4} r="1.8" fill="#1F2937" />
                <Path d={opt.mouthPath} stroke="#1F2937" strokeWidth="2.2" strokeLinecap="round" fill="none" />
              </Svg>
            </Animated.View>
            <Text style={[styles.label, active && { fontWeight: '800' }]}>{opt.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 6, marginBottom: 14 },
  pill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.25)',
    gap: 4,
  },
  label: { fontSize: 10.5, fontWeight: '600', color: '#64748B' },
});
