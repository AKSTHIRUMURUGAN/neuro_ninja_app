import React, { useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import QRCode from 'qrcode';

interface QrCodeMatrixProps {
  value: string;
  size?: number;
  fgColor?: string;
  bgColor?: string;
}

/**
 * Pure-RN scannable QR code renderer using the `qrcode` matrix generator.
 * Crisp at any DPI without requiring react-native-svg native linking.
 */
export function QrCodeMatrix({
  value,
  size = 164,
  fgColor = '#070A11',
  bgColor = '#FFFFFF',
}: QrCodeMatrixProps) {
  const matrix = useMemo(() => {
    try {
      const qr = QRCode.create(value || 'neuroninja://pair', { errorCorrectionLevel: 'M' });
      const dim = qr.modules.size;
      const data = qr.modules.data;
      const rows: boolean[][] = [];
      for (let r = 0; r < dim; r++) {
        const row: boolean[] = [];
        for (let c = 0; c < dim; c++) {
          row.push(Boolean(data[r * dim + c]));
        }
        rows.push(row);
      }
      return rows;
    } catch {
      return [];
    }
  }, [value]);

  const dim = matrix.length || 1;
  const padding = 8;
  const cellSize = Math.floor((size - padding * 2) / dim);
  const actualSize = cellSize * dim + padding * 2;

  return (
    <View
      style={[
        styles.container,
        {
          width: actualSize,
          height: actualSize,
          padding,
          backgroundColor: bgColor,
        },
      ]}
    >
      {matrix.map((row, rIdx) => (
        <View key={rIdx} style={styles.row}>
          {row.map((dark, cIdx) => (
            <View
              key={cIdx}
              style={{
                width: cellSize,
                height: cellSize,
                backgroundColor: dark ? fgColor : bgColor,
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 12,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
  },
});
