import React from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { COZY_ICONS, type CozyIconName } from '../../constants/cozy-icons';
import { useNinjaTheme } from '../../context/theme-context';

interface CozyIconProps {
  name: CozyIconName;
  size?: number;
  tintBg?: string;
  style?: StyleProp<ViewStyle>;
  bare?: boolean;
}

export function CozyIcon({ name, size = 42, tintBg, style, bare = false }: CozyIconProps) {
  const { theme } = useNinjaTheme();
  const source = COZY_ICONS[name];

  if (bare) {
    return (
      <Image
        source={source}
        style={{ width: size, height: size, borderRadius: Math.round(size * 0.24) }}
        resizeMode="contain"
      />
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
        style={{ width: imgSize, height: imgSize, borderRadius: Math.round(imgSize * 0.22) }}
        resizeMode="contain"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    overflow: 'hidden',
  },
});
