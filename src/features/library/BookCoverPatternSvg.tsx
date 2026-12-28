import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import type { CoverPattern } from './types';

interface BookCoverPatternSvgProps {
  pattern?: CoverPattern;
  imageUrl?: string;
}

export function BookCoverPatternSvg({ pattern = 'waves', imageUrl }: BookCoverPatternSvgProps) {
  if (imageUrl) {
    return (
      <View pointerEvents="none" style={styles.fill}>
        <Image source={{ uri: imageUrl }} style={styles.fill} contentFit="cover" />
        <View style={styles.photoScrim} />
      </View>
    );
  }

  return (
    <View pointerEvents="none" style={styles.fill}>
      <Svg width="100%" height="100%" viewBox="0 0 100 140" preserveAspectRatio="none">
        {pattern === 'waves' ? (
          <>
            <Path
              d="M0 92 Q25 78 50 92 T100 92 L100 140 L0 140 Z"
              fill="rgba(255,255,255,0.14)"
            />
            <Path
              d="M0 108 Q25 94 50 108 T100 108 L100 140 L0 140 Z"
              fill="rgba(255,255,255,0.12)"
            />
            <Path
              d="M0 124 Q25 110 50 124 T100 124 L100 140 L0 140 Z"
              fill="rgba(255,255,255,0.1)"
            />
          </>
        ) : null}

        {pattern === 'rings' ? (
          <>
            <Circle cx="50" cy="96" r="36" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="2" />
            <Circle cx="50" cy="96" r="24" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="2" />
            <Circle cx="50" cy="96" r="12" fill="rgba(255,255,255,0.14)" />
          </>
        ) : null}

        {pattern === 'leaf' ? (
          <>
            <Ellipse cx="50" cy="100" rx="22" ry="34" fill="rgba(255,255,255,0.14)" />
            <Path d="M50 66 L50 134" stroke="rgba(255,255,255,0.22)" strokeWidth="2" />
            <Path d="M50 86 L34 76 M50 100 L66 90 M50 112 L36 102" stroke="rgba(255,255,255,0.2)" strokeWidth="1.6" />
          </>
        ) : null}

        {pattern === 'moon' ? (
          <>
            <Circle cx="52" cy="96" r="24" fill="rgba(255,255,255,0.16)" />
            <Circle cx="62" cy="90" r="20" fill="rgba(0,0,0,0.14)" />
            <Circle cx="26" cy="72" r="2.5" fill="rgba(255,255,255,0.35)" />
            <Circle cx="76" cy="64" r="2" fill="rgba(255,255,255,0.3)" />
          </>
        ) : null}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  photoScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(18, 10, 14, 0.34)',
  },
});
