import React, { memo, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { COZY_DETAIL_ICONS, COZY_GRID_ICONS, type CozyIconName } from '../../constants/cozy-icons';
import { useNinjaTheme } from '../../context/theme-context';

interface CozyIconProps {
  name: CozyIconName;
  size?: number;
  tintBg?: string;
  style?: StyleProp<ViewStyle>;
  bare?: boolean;
  variant?: 'grid' | 'detail';
  placeholderColor?: string;
}

export const CozyIcon = memo(function CozyIcon({
  name,
  size = 42,
  tintBg,
  style,
  bare = false,
  variant = 'grid',
  placeholderColor = '#F1E8D8',
}: CozyIconProps) {
  const { theme } = useNinjaTheme();
  const [loaded, setLoaded] = useState(false);
  const source = variant === 'detail' ? COZY_DETAIL_ICONS[name] : COZY_GRID_ICONS[name];

  if (bare) {
    const circleSize = Math.round(size * 0.86);
    return (
      <View style={[styles.bareFrame, { width: size, height: size }, style]}>
        {!loaded ? (
          <View
            pointerEvents="none"
            style={[
              styles.placeholderCircle,
              {
                width: circleSize,
                height: circleSize,
                borderRadius: circleSize / 2,
                backgroundColor: placeholderColor,
              },
            ]}
          />
        ) : null}
        <Image
          source={source}
          style={{ width: size, height: size }}
          contentFit="contain"
          cachePolicy="memory-disk"
          transition={150}
          onLoad={() => setLoaded(true)}
        />
      </View>
    );
  }

  const radius = Math.round(size * 0.32);
  const imgSize = Math.round(size * 0.78);

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: tintBg || theme.primarySoft,
          borderColor: theme.cardBorder,
        },
        style,
      ]}
    >
      <Image
        source={source}
        style={{ width: imgSize, height: imgSize }}
        contentFit="contain"
        cachePolicy="memory-disk"
        transition={150}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  bareFrame: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  placeholderCircle: {
    position: 'absolute',
  },
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    overflow: 'hidden',
  },
});
