import React, { useMemo } from 'react';
import { Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import QRCode from 'qrcode';
import { Ionicons } from '@expo/vector-icons';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface OfflineQrCardProps {
  value: string;
  label?: string;
}

export function OfflineQrCard({ value, label }: OfflineQrCardProps) {
  const styles = useThemedStyles(createStyles);
  const matrix = useMemo(() => {
    try {
      const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
      const size = qr.modules.size;
      const cells: { x: number; y: number }[] = [];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (qr.modules.get(r, c)) {
            cells.push({ x: c, y: r });
          }
        }
      }
      return { size, cells };
    } catch {
      return { size: 0, cells: [] };
    }
  }, [value]);

  if (matrix.size === 0) return null;

  const pxSize = 180;
  const cellPx = pxSize / matrix.size;

  return (
    <View style={styles.card}>
      <View style={styles.qrFrame}>
        <Svg width={pxSize} height={pxSize} viewBox={`0 0 ${pxSize} ${pxSize}`}>
          <Rect x={0} y={0} width={pxSize} height={pxSize} fill="#FFFFFF" />
          {matrix.cells.map((cell, i) => (
            <Rect
              key={i}
              x={cell.x * cellPx}
              y={cell.y * cellPx}
              width={Math.ceil(cellPx)}
              height={Math.ceil(cellPx)}
              fill="#070A11"
            />
          ))}
        </Svg>
      </View>
      <Text style={styles.codeLabel}>{label || value}</Text>
      <Text style={styles.hint}>
        Take a screenshot or share this QR to print and place away from your bed.
      </Text>
      <TouchableOpacity
        style={styles.shareBtn}
        onPress={() => {
          void Share.share({
            message: `NeuroNinja Wake-Up QR Code Payload: ${value}\nScan this QR to silence your alarm!`,
          });
        }}
      >
        <Ionicons name="share-outline" size={15} color="#38BDF8" />
        <Text style={styles.shareText}>Share QR Code Payload</Text>
      </TouchableOpacity>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  card: {
    alignItems: 'center',
    backgroundColor: theme.bg,
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    gap: 8,
  },
  qrFrame: {
    padding: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
  },
  codeLabel: { color: theme.textPrimary, fontSize: 12, fontWeight: '800' },
  hint: { color: theme.textSecondary, fontSize: 11, textAlign: 'center' },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderWidth: 1,
    borderColor: theme.info,
  },
  shareText: { color: theme.info, fontSize: 11.5, fontWeight: '700' },
});
