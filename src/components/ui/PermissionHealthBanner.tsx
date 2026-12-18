import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  AppState,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { blockerEngine } from '../../services/blocker/blocker-engine';
import { getReadableButtonTextColor, type NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface MissingPermission {
  key: 'usageStats' | 'overlay' | 'accessibility' | 'notifications';
  label: string;
  onFix: () => void;
}

export function PermissionHealthBanner() {
  const styles = useThemedStyles(createStyles);
  const [missing, setMissing] = React.useState<MissingPermission[]>([]);
  const [expanded, setExpanded] = React.useState(false);

  const checkAll = React.useCallback(async () => {
    if (Platform.OS !== 'android') {
      setMissing([]);
      return;
    }

    try {
      const [perms, accessibilityOk, notifOk] = await Promise.all([
        blockerEngine.checkPermissions(),
        blockerEngine.checkAccessibilityPermission().catch(() => false),
        blockerEngine.isNotificationListenerGranted().catch(() => false),
      ]);

      const nextMissing: MissingPermission[] = [];
      if (perms.details.platform === 'android') {
        if (!perms.details.usageStats) {
          nextMissing.push({
            key: 'usageStats',
            label: 'Usage Access',
            onFix: () => blockerEngine.openUsageStatsSettings(),
          });
        }
        if (!perms.details.overlay) {
          nextMissing.push({
            key: 'overlay',
            label: 'Display Over Apps',
            onFix: () => blockerEngine.openOverlaySettings(),
          });
        }
      }
      if (!accessibilityOk) {
        nextMissing.push({
          key: 'accessibility',
          label: 'Accessibility Shield',
          onFix: () => blockerEngine.openAccessibilitySettings(),
        });
      }
      if (!notifOk) {
        nextMissing.push({
          key: 'notifications',
          label: 'Notification Filter',
          onFix: () => blockerEngine.openNotificationListenerSettings(),
        });
      }
      setMissing(nextMissing);
    } catch {
      // Keep previous state on transient native error
    }
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      void checkAll();
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') {
          void checkAll();
        }
      });
      return () => sub.remove();
    }, [checkAll])
  );

  if (Platform.OS !== 'android' || missing.length === 0) {
    return null;
  }

  const primary = missing[0];

  return (
    <View style={styles.container}>
      <TouchableOpacity
        activeOpacity={0.85}
        style={styles.headerRow}
        onPress={() => {
          if (missing.length === 1) {
            primary.onFix();
          } else {
            setExpanded((prev) => !prev);
          }
        }}
      >
        <View style={styles.iconWrap}>
          <MaterialCommunityIcons name="shield-alert-outline" size={18} color="#F59E0B" />
        </View>
        <View style={styles.textWrap}>
          <Text style={styles.title}>
            Shield Needs {missing.length} Permission{missing.length > 1 ? 's' : ''}
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {missing.length === 1
              ? `${primary.label} is off — Tap to fix`
              : `Missing: ${missing.map((m) => m.label).join(', ')}`}
          </Text>
        </View>
        <View style={styles.fixPill}>
          <Text style={styles.fixPillText}>
            {missing.length === 1 ? 'Fix' : expanded ? 'Hide' : 'Fix All'}
          </Text>
        </View>
      </TouchableOpacity>

      {expanded && missing.length > 1 && (
        <View style={styles.chipRow}>
          {missing.map((perm) => (
            <TouchableOpacity
              key={perm.key}
              style={styles.permChip}
              onPress={perm.onFix}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="wrench-outline" size={13} color="#FBBF24" />
              <Text style={styles.permChipText}>{perm.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderWidth: 1,
    borderColor: theme.warning,
    borderRadius: 24,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
  },
  title: {
    color: theme.textPrimary,
    fontSize: 12.5,
    fontWeight: '800',
  },
  subtitle: {
    color: theme.textSecondary,
    fontSize: 11,
    marginTop: 1,
  },
  fixPill: {
    backgroundColor: theme.warning,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  fixPillText: {
    color: getReadableButtonTextColor(theme.warning),
    fontSize: 11.5,
    fontWeight: '900',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(245, 158, 11, 0.2)',
  },
  permChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.35)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
  },
  permChipText: {
    color: '#FDE68A',
    fontSize: 11.5,
    fontWeight: '700',
  },
});
