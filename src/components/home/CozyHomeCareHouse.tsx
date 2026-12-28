import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import type { NinjaThemeTokens } from '../../constants/theme';
import {
  HOME_ROOMS,
  isChoreDoneForPeriod,
  type HomeChore,
  type RoomId,
} from '../../services/home/home-care-service';

interface CozyHomeCareHouseProps {
  chores: HomeChore[];
  selectedRoom: RoomId | 'all';
  onSelectRoom: (room: RoomId | 'all') => void;
}

export function CozyHomeCareHouse({
  chores,
  selectedRoom,
  onSelectRoom,
}: CozyHomeCareHouseProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const totalDone = chores.filter((c) => isChoreDoneForPeriod(c)).length;

  return (
    <View style={styles.houseOuter}>
      {/* Dojo / House Roof */}
      <View style={styles.roofBanner}>
        <Ionicons name="home-outline" size={16} color={theme.primary} />
        <Text style={styles.roofTitle}>
          Cozy Home · {totalDone}/{chores.length} Clear
        </Text>
      </View>

      {/* House Wall with 5 Interactive Room Windows */}
      <View style={styles.wall}>
        <View style={styles.windowsGrid}>
          {HOME_ROOMS.map((room) => {
            const roomChores = chores.filter((c) => c.roomId === room.id);
            const doneCount = roomChores.filter((c) => isChoreDoneForPeriod(c)).length;
            const dueCount = roomChores.length - doneCount;
            const isLit = roomChores.length > 0 && dueCount === 0;
            const isSelected = selectedRoom === room.id;

            return (
              <TouchableOpacity
                key={room.id}
                activeOpacity={0.85}
                onPress={() => {
                  void Haptics.selectionAsync();
                  onSelectRoom(isSelected ? 'all' : room.id);
                }}
                accessibilityLabel={`${room.label}: ${doneCount} of ${roomChores.length} chores done`}
                style={[
                  styles.windowFrame,
                  isLit && styles.windowLit,
                  isSelected && { borderColor: theme.primary, borderWidth: 2 },
                ]}
              >
                <View style={styles.windowTop}>
                  <Ionicons
                    name={isLit ? 'sunny' : 'moon-outline'}
                    size={15}
                    color={isLit ? '#D97706' : theme.textMuted}
                  />
                  <Text style={[styles.windowStatus, isLit && { color: '#92400E' }]}>
                    {isLit ? 'Clear' : `${dueCount} due`}
                  </Text>
                </View>
                <Text style={[styles.windowRoom, isLit && { color: '#78350F' }]} numberOfLines={1}>
                  {room.label}
                </Text>
                <Text style={[styles.windowCount, isLit && { color: '#92400E' }]}>
                  {doneCount}/{roomChores.length}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    houseOuter: {
      borderRadius: 20,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: theme.cardBorder,
      backgroundColor: theme.surface,
      marginBottom: 14,
    },
    roofBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 10,
      backgroundColor: `${theme.primary}18`,
      borderBottomWidth: 1,
      borderBottomColor: theme.cardBorder,
    },
    roofTitle: {
      fontSize: 13,
      fontWeight: '900',
      color: theme.textPrimary,
    },
    wall: {
      padding: 12,
    },
    windowsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    windowFrame: {
      width: '31%',
      borderRadius: 12,
      padding: 9,
      backgroundColor: theme.bg,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 3,
    },
    windowLit: {
      backgroundColor: '#FEF3C7',
      borderColor: '#F59E0B',
    },
    windowTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    windowStatus: {
      fontSize: 9.5,
      fontWeight: '800',
      color: theme.textMuted,
    },
    windowRoom: {
      fontSize: 11.5,
      fontWeight: '800',
      color: theme.textPrimary,
      marginTop: 2,
    },
    windowCount: {
      fontSize: 10.5,
      fontWeight: '700',
      color: theme.textSecondary,
    },
  });
