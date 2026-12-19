import React, { useMemo, useState } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { getCozyCardStyle } from '../ui/CozyGlassKit';
import type { NinjaThemeTokens } from '../../constants/theme';

interface SleepArcSliderProps {
  bedtimeHour?: number; // 0..24 (e.g. 23 = 11pm)
  wakeHour?: number; // 0..24 (e.g. 7 = 7am)
  onChangeTimes?: (bedHour: number, wakeHour: number) => void;
}

const SIZE = 210;
const CX = SIZE / 2;
const CY = SIZE / 2;
const R = 78;

function hourToPos(h: number) {
  const angle = ((h % 24) / 24) * 360;
  const rad = ((angle - 90) * Math.PI) / 180;
  return { x: CX + R * Math.cos(rad), y: CY + R * Math.sin(rad), angle };
}

function pointToHour(x: number, y: number): number {
  const deg = (Math.atan2(y - CY, x - CX) * 180) / Math.PI + 90;
  const norm = (deg + 360) % 360;
  return Math.round((norm / 360) * 48) / 2; // snap to 30m steps
}

function fmtHour(h: number): string {
  const hrs = Math.floor(h) % 24;
  const mins = h % 1 === 0.5 ? '30' : '00';
  const ampm = hrs >= 12 ? 'PM' : 'AM';
  const hr12 = hrs % 12 === 0 ? 12 : hrs % 12;
  return `${hr12}:${mins} ${ampm}`;
}

export function SleepArcSlider({
  bedtimeHour = 23,
  wakeHour = 7,
  onChangeTimes,
}: SleepArcSliderProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [bed, setBed] = useState(bedtimeHour);
  const [wake, setWake] = useState(wakeHour);
  const [dragging, setDragging] = useState<'bed' | 'wake' | null>(null);

  const bedPos = hourToPos(bed);
  const wakePos = hourToPos(wake);
  const duration = ((wake - bed + 24) % 24) || 24;

  const arcPath = useMemo(() => {
    const startA = bedPos.angle;
    const sweep = (duration / 24) * 360;
    const endA = startA + sweep;
    const s = hourToPos((endA / 360) * 24);
    const e = hourToPos((startA / 360) * 24);
    const largeArc = sweep <= 180 ? '0' : '1';
    return `M ${s.x} ${s.y} A ${R} ${R} 0 ${largeArc} 0 ${e.x} ${e.y}`;
  }, [bedPos.angle, duration]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          const { locationX, locationY } = evt.nativeEvent;
          const dBed = Math.hypot(locationX - bedPos.x, locationY - bedPos.y);
          const dWake = Math.hypot(locationX - wakePos.x, locationY - wakePos.y);
          setDragging(dBed <= dWake ? 'bed' : 'wake');
        },
        onPanResponderMove: (evt) => {
          if (!dragging) return;
          const h = pointToHour(evt.nativeEvent.locationX, evt.nativeEvent.locationY);
          if (dragging === 'bed' && h !== bed) {
            void Haptics.selectionAsync();
            setBed(h);
            onChangeTimes?.(h, wake);
          } else if (dragging === 'wake' && h !== wake) {
            void Haptics.selectionAsync();
            setWake(h);
            onChangeTimes?.(bed, h);
          }
        },
        onPanResponderRelease: () => setDragging(null),
      }),
    [bed, bedPos.x, bedPos.y, dragging, onChangeTimes, wake, wakePos.x, wakePos.y]
  );

  return (
    <View style={[getCozyCardStyle(theme), styles.card]}>
      <Text style={styles.kicker}>DRAG MOON & SUN</Text>
      <View style={styles.dialBox} {...panResponder.panHandlers}>
        <Svg width={SIZE} height={SIZE}>
          <Circle cx={CX} cy={CY} r={R} stroke={`${theme.textMuted}2A`} strokeWidth={18} fill="none" />
          <Path d={arcPath} stroke={theme.accent} strokeWidth={18} strokeLinecap="round" fill="none" />
          {/* Moon (bedtime) */}
          <Circle cx={bedPos.x} cy={bedPos.y} r={14} fill={theme.textPrimary} />
          <Circle cx={bedPos.x + 4} cy={bedPos.y - 3} r={10} fill={theme.bg} />
          {/* Sun (wake) */}
          <Circle cx={wakePos.x} cy={wakePos.y} r={14} fill={theme.warning} />
        </Svg>
        <View style={styles.center}>
          <Text style={styles.durText}>
            {Math.floor(duration)}h {duration % 1 === 0.5 ? '30m' : ''}
          </Text>
          <Text style={styles.rangeText}>
            {fmtHour(bed)} → {fmtHour(wake)}
          </Text>
        </View>
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: { alignItems: 'center', padding: 14, marginBottom: 12 },
    kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.7, color: theme.accent, marginBottom: 4 },
    dialBox: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
    center: { position: 'absolute', alignItems: 'center' },
    durText: { fontSize: 22, fontWeight: '900', color: theme.textPrimary },
    rangeText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary, marginTop: 2 },
  });
