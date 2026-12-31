import React from 'react';
import { Image, StyleSheet, View, type ViewStyle } from 'react-native';

interface BrandLogoProps {
  size?: number;
  borderColor?: string;
  style?: ViewStyle;
}

/**
 * Consistent high-contrast NeuroNinja brand emblem.
 * Uses a soft pearl backdrop (#F1F5F9) with generous inner padding so the
 * dark-navy headband/tails and white brain fill remain crisp on dark surfaces
 * without clipping.
 */
export function BrandLogo({
  size = 44,
  borderColor = 'rgba(0, 230, 153, 0.7)',
  style,
}: BrandLogoProps) {
  const padding = Math.max(4, Math.round(size * 0.14));
  const innerSize = size - padding * 2;
  return (
    <View
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          padding,
          borderColor,
        },
        style,
      ]}
    >
      <Image
        source={require('../../../assets/images/logo.png')}
        style={{ width: innerSize, height: innerSize }}
        resizeMode="contain"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
