import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Canvas, Circle, Group, Path, Skia, rect } from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme } from '../../context/theme-context';
import { getCyclePalette } from './cycle-theme';

interface FlowOption {
  id: string;
  label: string;
  fillPct: number;
  color: string;
}

const FLOW_DROPLETS: FlowOption[] = [
  { id: 'spotting', label: 'Spotting', fillPct: 0.14, color: '#F9A8B8' },
  { id: 'light', label: 'Light', fillPct: 0.36, color: '#F48297' },
  { id: 'medium', label: 'Medium', fillPct: 0.65, color: '#E8617B' },
  { id: 'heavy', label: 'Heavy', fillPct: 0.94, color: '#C94462' },
];

interface FlowVolumeSelectorProps {
  periodStartActive: boolean;
  selectedFlow: string;
  onTogglePeriodStart: () => void;
  onSelectFlow: (flowId: any) => void;
}

export function FlowVolumeSelector({
  periodStartActive,
  selectedFlow,
  onTogglePeriodStart,
  onSelectFlow,
}: FlowVolumeSelectorProps) {
  const { theme } = useNinjaTheme();
  const c = getCyclePalette(theme);

  const dropSvg = 'M 14 2 C 14 2 4 13.5 4 20 A 10 10 0 0 0 24 20 C 24 13.5 14 2 14 2 Z';
  const dropPath = Skia.Path.MakeFromSVGString(dropSvg) ?? dropSvg;

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={[styles.title, { color: c.ink }]}>Period Flow Tracking</Text>

      <TouchableOpacity
        activeOpacity={0.88}
        onPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          onTogglePeriodStart();
        }}
        style={[
          styles.ctaBtn,
          { backgroundColor: periodStartActive ? '#E8617B' : '#FF7E87' },
        ]}
      >
        <Text style={styles.ctaText}>
          {periodStartActive ? '✓ Period Started Today' : '+ Log Period Start'}
        </Text>
      </TouchableOpacity>

      <Text style={[styles.subLbl, { color: c.muted }]}>FLOW VOLUME</Text>
      <View style={styles.row}>
        {FLOW_DROPLETS.map((f) => {
          const active = selectedFlow === f.id;
          const topY = 30 - 26 * f.fillPct;
          return (
            <TouchableOpacity
              key={f.id}
              activeOpacity={0.85}
              onPress={() => {
                void Haptics.selectionAsync();
                onSelectFlow(f.id);
              }}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? `${f.color}22` : theme.isDark ? theme.surface : '#FFF8F0',
                  borderColor: active ? f.color : c.border,
                  transform: [{ scale: active ? 1.06 : 1 }],
                },
              ]}
            >
              <Canvas style={{ width: 28, height: 32 }}>
                <Path
                  path={dropPath}
                  style="stroke"
                  strokeWidth={1.6}
                  color={f.color}
                />
                <Group clip={rect(0, topY, 28, 32)}>
                  <Path path={dropPath} color={f.color} />
                </Group>
                <Circle cx={10} cy={17} r={1.8} color="rgba(255,255,255,0.7)" />
              </Canvas>
              <Text style={[styles.chipLabel, { color: active ? f.color : c.ink }]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 11,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 2,
  },
  title: { fontSize: 16, fontWeight: '800' },
  ctaBtn: {
    borderRadius: 999,
    paddingVertical: 13,
    alignItems: 'center',
    shadowColor: '#FF6B81',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  ctaText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '900' },
  subLbl: { fontSize: 10, fontWeight: '800', letterSpacing: 1, marginTop: 2 },
  row: { flexDirection: 'row', gap: 8 },
  chip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: 18,
    borderWidth: 1.5,
    gap: 4,
  },
  chipLabel: { fontSize: 10.5, fontWeight: '800' },
});
