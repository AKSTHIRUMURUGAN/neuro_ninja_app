import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNinjaTheme } from '@/context/theme-context';
import type { ScreenAgentState } from '@/services/ai/screen-agent/screen-agent-types';

interface ScreenAgentOverlayProps {
  state: ScreenAgentState;
  onStop: () => void;
  onApprove: () => void;
  onOpenAccessibility: () => void;
}

export function ScreenAgentOverlay({
  state,
  onStop,
  onApprove,
  onOpenAccessibility,
}: ScreenAgentOverlayProps) {
  const { theme } = useNinjaTheme();
  const insets = useSafeAreaInsets();

  if (state.status === 'idle') return null;

  return (
    <View style={[styles.wrap, { paddingTop: Math.max(insets.top, 8) }]}>
      <View
        style={[
          styles.pill,
          {
            backgroundColor: theme.surface,
            borderColor:
              state.status === 'paused_confirm'
                ? theme.warning
                : state.status === 'blocked_safety' || state.status === 'error'
                  ? theme.danger
                  : theme.primary,
          },
        ]}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.kicker, { color: theme.primary }]}>
            KAGE AGENT · STEP {state.step}/{state.maxSteps}
          </Text>
          <Text style={[styles.thought, { color: theme.textPrimary }]} numberOfLines={2}>
            {state.currentThought}
          </Text>
        </View>

        <View style={styles.actions}>
          {state.status === 'paused_confirm' && (
            <Pressable
              onPress={onApprove}
              style={[styles.btn, { backgroundColor: theme.primary }]}
            >
              <Ionicons name="send" size={13} color={theme.primaryText} />
              <Text style={[styles.btnText, { color: theme.primaryText }]}>Send</Text>
            </Pressable>
          )}
          {state.status === 'needs_permission' && (
            <Pressable
              onPress={onOpenAccessibility}
              style={[styles.btn, { backgroundColor: theme.primary }]}
            >
              <Text style={[styles.btnText, { color: theme.primaryText }]}>Enable</Text>
            </Pressable>
          )}
          <Pressable
            onPress={onStop}
            style={[styles.stopBtn, { backgroundColor: theme.surfaceElevated }]}
          >
            <Ionicons name="stop" size={14} color={theme.danger} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 0,
    left: 12,
    right: 12,
    zIndex: 1000,
    pointerEvents: 'box-none',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
  },
  kicker: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1,
  },
  thought: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  btnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  stopBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
