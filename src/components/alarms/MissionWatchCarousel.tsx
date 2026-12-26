import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import type { NinjaThemeTokens } from '../../constants/theme';
import type { MissionType } from '../../services/alarms/alarm-engine';

export interface WatchMissionOption {
  type: MissionType;
  title: string;
  desc: string;
  requirement?: string;
  icon: string;
  color: string;
  iconFamily?: 'ion' | 'mci';
}

interface MissionWatchCarouselProps {
  missions: WatchMissionOption[];
  selectedType: MissionType;
  onSelect: (type: MissionType) => void;
  onPressSelected?: (type: MissionType) => void;
}

const ITEM_WIDTH = 132;

export function MissionWatchCarousel({
  missions,
  selectedType,
  onSelect,
  onPressSelected,
}: MissionWatchCarouselProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [containerWidth, setContainerWidth] = useState(320);
  const [scrollX] = useState(() => new Animated.Value(0));
  const listRef = useRef<FlatList<WatchMissionOption>>(null);

  const selectedIndex = Math.max(
    0,
    missions.findIndex((m) => m.type === selectedType)
  );
  const selectedMission = missions[selectedIndex] ?? missions[0];
  const sidePadding = Math.max(16, (containerWidth - ITEM_WIDTH) / 2);

  useEffect(() => {
    const offset = selectedIndex * ITEM_WIDTH;
    listRef.current?.scrollToOffset({ offset, animated: true });
  }, [selectedIndex]);

  const handleMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x;
    const idx = Math.max(0, Math.min(missions.length - 1, Math.round(x / ITEM_WIDTH)));
    const target = missions[idx];
    if (target && target.type !== selectedType) {
      void Haptics.selectionAsync();
      onSelect(target.type);
    }
  };

  const handleTapItem = (idx: number, item: WatchMissionOption) => {
    void Haptics.selectionAsync();
    if (item.type === selectedType) {
      onPressSelected?.(item.type);
      return;
    }
    listRef.current?.scrollToOffset({ offset: idx * ITEM_WIDTH, animated: true });
    onSelect(item.type);
  };

  return (
    <View
      style={styles.wrapper}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 0 && Math.abs(w - containerWidth) > 2) {
          setContainerWidth(w);
        }
      }}
    >
      <Animated.FlatList
        ref={listRef}
        data={missions}
        keyExtractor={(item) => item.type}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={ITEM_WIDTH}
        decelerationRate="fast"
        bounces={false}
        contentContainerStyle={{
          paddingHorizontal: sidePadding,
          paddingVertical: 14,
          alignItems: 'center',
        }}
        getItemLayout={(_, index) => ({
          length: ITEM_WIDTH,
          offset: ITEM_WIDTH * index,
          index,
        })}
        initialScrollIndex={selectedIndex}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { x: scrollX } } }],
          { useNativeDriver: true }
        )}
        scrollEventThrottle={16}
        onMomentumScrollEnd={handleMomentumEnd}
        renderItem={({ item, index }) => {
          const inputRange = [
            (index - 1) * ITEM_WIDTH,
            index * ITEM_WIDTH,
            (index + 1) * ITEM_WIDTH,
          ];
          const scale = scrollX.interpolate({
            inputRange,
            outputRange: [0.76, 1.12, 0.76],
            extrapolate: 'clamp',
          });
          const opacity = scrollX.interpolate({
            inputRange,
            outputRange: [0.5, 1, 0.5],
            extrapolate: 'clamp',
          });
          const translateY = scrollX.interpolate({
            inputRange,
            outputRange: [8, -4, 8],
            extrapolate: 'clamp',
          });
          const isSelected = item.type === selectedType;

          return (
            <Animated.View
              style={[
                styles.dialSlot,
                {
                  opacity,
                  transform: [{ scale }, { translateY }],
                },
              ]}
            >
              <TouchableOpacity
                activeOpacity={0.9}
                onPress={() => handleTapItem(index, item)}
                style={[
                  styles.dialCircle,
                  {
                    borderColor: isSelected ? item.color : theme.cardBorder,
                    backgroundColor: isSelected ? `${item.color}1E` : theme.surface,
                  },
                ]}
              >
                <View
                  style={[
                    styles.iconRing,
                    {
                      backgroundColor: `${item.color}24`,
                      borderColor: isSelected ? `${item.color}88` : 'transparent',
                    },
                  ]}
                >
                  {item.iconFamily === 'mci' ? (
                    <MaterialCommunityIcons
                      name={item.icon as any}
                      size={26}
                      color={item.color}
                    />
                  ) : (
                    <Ionicons
                      name={item.icon as any}
                      size={26}
                      color={item.color}
                    />
                  )}
                </View>

                <Text
                  style={[
                    styles.dialTitle,
                    isSelected && { color: theme.textPrimary, fontWeight: '900' },
                  ]}
                  numberOfLines={1}
                >
                  {item.title}
                </Text>

                {isSelected ? (
                  <View style={[styles.selectedBadge, { backgroundColor: item.color }]}>
                    <Ionicons name="checkmark" size={11} color="#06120D" />
                  </View>
                ) : null}
              </TouchableOpacity>
            </Animated.View>
          );
        }}
      />

      {/* Selected Mission Detail Strip */}
      {selectedMission ? (
        <View style={styles.detailCard}>
          <Text style={[styles.detailTitle, { color: selectedMission.color }]}>
            {selectedMission.title}
          </Text>
          <Text style={styles.detailDesc}>{selectedMission.desc}</Text>
          {selectedMission.requirement ? (
            <Text style={[styles.detailReq, { color: selectedMission.color }]}>
              {selectedMission.requirement}
            </Text>
          ) : null}
          <View style={styles.dotsRow}>
            {missions.map((m, idx) => {
              const active = m.type === selectedType;
              return (
                <TouchableOpacity
                  key={m.type}
                  onPress={() => handleTapItem(idx, m)}
                  hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                >
                  <View
                    style={[
                      styles.dot,
                      active && {
                        width: 18,
                        backgroundColor: m.color,
                      },
                    ]}
                  />
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    wrapper: {
      gap: 8,
    },
    dialSlot: {
      width: ITEM_WIDTH,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dialCircle: {
      width: 112,
      height: 112,
      borderRadius: 56,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 8,
      gap: 6,
      position: 'relative',
    },
    iconRing: {
      width: 48,
      height: 48,
      borderRadius: 24,
      borderWidth: 1.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dialTitle: {
      fontSize: 11.5,
      fontWeight: '700',
      color: theme.textSecondary,
      textAlign: 'center',
    },
    selectedBadge: {
      position: 'absolute',
      top: 4,
      right: 6,
      width: 20,
      height: 20,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    detailCard: {
      borderRadius: 14,
      padding: 12,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      gap: 3,
    },
    detailTitle: {
      fontSize: 14.5,
      fontWeight: '900',
    },
    detailDesc: {
      fontSize: 12,
      color: theme.textSecondary,
      textAlign: 'center',
    },
    detailReq: {
      fontSize: 10.5,
      fontWeight: '700',
      marginTop: 2,
    },
    dotsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 8,
    },
    dot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: `${theme.textMuted}55`,
    },
  });
