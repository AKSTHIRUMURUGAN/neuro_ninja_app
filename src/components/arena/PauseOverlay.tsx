import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface PauseOverlayProps {
  visible: boolean;
  gameTitle: string;
  onResume: () => void;
  onRestart?: () => void;
  onQuit: () => void;
}

export function PauseOverlay({
  visible,
  gameTitle,
  onResume,
  onRestart,
  onQuit,
}: PauseOverlayProps) {
  const styles = useThemedStyles(createStyles);
  if (!visible) return null;

  return (
    <View style={styles.overlay}>
      <View style={styles.card}>
        <View style={styles.iconWrap}>
          <Ionicons name="pause" size={28} color="#38BDF8" />
        </View>
        <Text style={styles.title}>GAME PAUSED</Text>
        <Text style={styles.sub}>{gameTitle} · Board hidden while paused</Text>

        <TouchableOpacity style={styles.primaryBtn} onPress={onResume}>
          <Ionicons name="play" size={18} color="#052E16" />
          <Text style={styles.primaryText}>Resume</Text>
        </TouchableOpacity>

        {onRestart && (
          <TouchableOpacity style={styles.secondaryBtn} onPress={onRestart}>
            <Ionicons name="refresh" size={17} color="#F0F6FC" />
            <Text style={styles.secondaryText}>Restart</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity style={styles.quitBtn} onPress={onQuit}>
          <Text style={styles.quitText}>Quit to Arena</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(10, 13, 24, 0.97)',
    zIndex: 50,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: theme.surface,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
    gap: 10,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: { color: '#F0F6FC', fontSize: 20, fontWeight: '900', letterSpacing: 1 },
  sub: { color: '#8B949E', fontSize: 12, textAlign: 'center', marginBottom: 8 },
  primaryBtn: {
    width: '100%',
    flexDirection: 'row',
    gap: 8,
    backgroundColor: theme.primary,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: '#052E16', fontWeight: '900', fontSize: 15 },
  secondaryBtn: {
    width: '100%',
    flexDirection: 'row',
    gap: 8,
    backgroundColor: theme.cardBorder,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { color: '#F0F6FC', fontWeight: '800', fontSize: 14 },
  quitBtn: { paddingVertical: 10 },
  quitText: { color: '#F87171', fontWeight: '800', fontSize: 13 },
});
