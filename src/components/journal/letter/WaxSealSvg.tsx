import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { SEAL_PALETTES, type SealColor, type SealEmblem } from '../../../types/future-letter';

interface WaxSealSvgProps {
  color: SealColor;
  emblem: SealEmblem;
  size?: number;
}

const WAX_BLOB_PATH =
  'M 50 4 C 60 3, 71 7, 79 13 C 88 20, 95 30, 96 42 C 97 53, 94 64, 88 74 C 82 84, 71 92, 59 95 C 47 98, 34 95, 24 88 C 14 81, 6 70, 5 57 C 3 44, 7 31, 14 21 C 21 11, 36 5, 50 4 Z';

function renderEmblemPath(emblem: SealEmblem) {
  switch (emblem) {
    case 'heart':
      return (
        <Path
          d="M50 64 C50 64 34 53 34 42 C34 36.5 38.5 33 43.5 33 C46.8 33 49 34.8 50 37 C51 34.8 53.2 33 56.5 33 C61.5 33 66 36.5 66 42 C66 53 50 64 50 64 Z"
          fill="#FFF7E6"
          opacity={0.92}
        />
      );
    case 'moon':
      return (
        <Path
          d="M54 34 C45 34 38 41 38 50 C38 59 45 66 54 66 C58 66 61.5 64.5 64 62 C57.5 62 52 56.5 52 50 C52 43.5 57.5 38 64 38 C61.5 35.5 58 34 54 34 Z"
          fill="#FFF7E6"
          opacity={0.92}
        />
      );
    case 'lotus':
      return (
        <Path
          d="M50 32 C54 40 55 47 50 56 C45 47 46 40 50 32 Z M36 41 C43 44 47 49 47 57 C41 55 36 49 36 41 Z M64 41 C57 44 53 49 53 57 C59 55 64 49 64 41 Z M34 57 C42 58 47 60 50 64 C42 64 36 62 34 57 Z M66 57 C58 58 53 60 50 64 C58 64 64 62 66 57 Z"
          fill="#FFF7E6"
          opacity={0.92}
        />
      );
    case 'crest':
    default:
      return (
        <Path
          d="M50 32 L63 40 L60 56 L50 66 L40 56 L37 40 Z M50 39 L44 43 L46 53 L50 58 L54 53 L56 43 Z"
          fill="#FFF7E6"
          fillRule="evenodd"
          opacity={0.92}
        />
      );
  }
}

export function WaxSealSvg({ color, emblem, size = 48 }: WaxSealSvgProps) {
  const palette = SEAL_PALETTES[color];

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        {/* Outer organic wax body */}
        <Path d={WAX_BLOB_PATH} fill={palette.rim} />
        <Path
          d={WAX_BLOB_PATH}
          fill={palette.fill}
          transform="translate(-1.5, -1.5) scale(0.97)"
        />
        {/* Embossed inner ring */}
        <Circle
          cx="50"
          cy="50"
          r="29"
          fill="none"
          stroke={palette.rim}
          strokeWidth="3.2"
          opacity={0.75}
        />
        <Circle
          cx="50"
          cy="50"
          r="26"
          fill="none"
          stroke={palette.highlight}
          strokeWidth="1.2"
          opacity={0.45}
        />
        {renderEmblemPath(emblem)}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.28,
    shadowRadius: 5,
    elevation: 5,
  },
});
