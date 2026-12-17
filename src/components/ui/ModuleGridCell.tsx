import React, { memo, useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { CozyIcon } from './CozyIcon';
import type { CozyIconName } from '../../constants/cozy-icons';

export interface GridModuleItem {
  id: string;
  title: string;
  statusText: string;
  clayIcon: CozyIconName;
  route: string;
  hasPending?: boolean;
}

interface CozyGridIconTileProps {
  clayIcon: CozyIconName;
  hasPending?: boolean;
  placeholderColor?: string;
}

/**
 * Isolated memoized icon tile: never receives live status text, so status
 * counter updates never trigger image re-renders or re-decoding.
 */
const CozyGridIconTile = memo(function CozyGridIconTile({
  clayIcon,
  hasPending = false,
  placeholderColor = '#F1E8D8',
}: CozyGridIconTileProps) {
  return (
    <View style={styles.iconBox}>
      <CozyIcon name={clayIcon} size={84} bare variant="grid" placeholderColor={placeholderColor} />
      {hasPending ? <View style={styles.pendingDot} /> : null}
    </View>
  );
});

interface ModuleGridCellProps {
  item: GridModuleItem;
  onPress: (route: string) => void;
  onLongPress?: (id: string) => void;
  titleColor?: string;
  subtitleColor?: string;
  placeholderColor?: string;
}

export const ModuleGridCell = memo(
  function ModuleGridCell({
    item,
    onPress,
    onLongPress,
    titleColor = '#2B2440',
    subtitleColor = '#7A748E',
    placeholderColor = '#F1E8D8',
  }: ModuleGridCellProps) {
    const scale = useSharedValue(1);

    const animStyle = useAnimatedStyle(() => ({
      transform: [{ scale: scale.value }],
    }));

    const handlePressIn = useCallback(() => {
      scale.value = withTiming(0.92, { duration: 75 });
    }, [scale]);

    const handlePressOut = useCallback(() => {
      scale.value = withSequence(
        withTiming(1.05, { duration: 105 }),
        withSpring(1.0, { damping: 14, stiffness: 260 })
      );
    }, [scale]);

    const handlePress = useCallback(() => {
      onPress(item.route);
    }, [item.route, onPress]);

    const handleLongPress = useCallback(() => {
      onLongPress?.(item.id);
    }, [item.id, onLongPress]);

    return (
      <Animated.View style={[styles.cell, animStyle]}>
        <Pressable
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          onPress={handlePress}
          onLongPress={onLongPress ? handleLongPress : undefined}
          delayLongPress={320}
          style={styles.pressable}
        >
          <CozyGridIconTile
            clayIcon={item.clayIcon}
            hasPending={item.hasPending}
            placeholderColor={placeholderColor}
          />
          <Text style={[styles.title, { color: titleColor }]} numberOfLines={1}>
            {item.title}
          </Text>
          <Text style={[styles.subtitle, { color: subtitleColor }]} numberOfLines={1}>
            {item.statusText}
          </Text>
        </Pressable>
      </Animated.View>
    );
  },
  (prev, next) =>
    prev.item.id === next.item.id &&
    prev.item.title === next.item.title &&
    prev.item.statusText === next.item.statusText &&
    prev.item.clayIcon === next.item.clayIcon &&
    prev.item.hasPending === next.item.hasPending &&
    prev.titleColor === next.titleColor &&
    prev.subtitleColor === next.subtitleColor &&
    prev.placeholderColor === next.placeholderColor &&
    prev.onPress === next.onPress &&
    prev.onLongPress === next.onLongPress
);

const styles = StyleSheet.create({
  cell: {
    flex: 1,
    alignItems: 'center',
  },
  pressable: {
    width: '100%',
    alignItems: 'center',
  },
  iconBox: {
    width: 84,
    height: 84,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  pendingDot: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FF6B5E',
  },
  title: {
    marginTop: 6,
    fontSize: 16,
    fontFamily: 'Baloo2_700Bold',
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 20,
  },
  subtitle: {
    marginTop: 2,
    fontSize: 12,
    fontFamily: 'Nunito_600SemiBold',
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 16,
  },
});
