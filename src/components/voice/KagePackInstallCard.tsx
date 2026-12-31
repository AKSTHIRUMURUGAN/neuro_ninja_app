import React, { useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { voicePackManager } from '../../services/voice/voice-pack-manager';
import type {
  LanguageReadinessReport,
  MissingPackDisplay,
} from '../../services/voice/language-readiness';
import { useNinjaTheme } from '../../context/theme-context';

interface KagePackInstallCardProps {
  report: LanguageReadinessReport;
  onAllInstalled: (message: string) => void;
  onDismiss?: () => void;
}

export function KagePackInstallCard({
  report,
  onAllInstalled,
  onDismiss,
}: KagePackInstallCardProps) {
  const { theme } = useNinjaTheme();
  const [progressById, setProgressById] = useState<Record<string, number>>({});
  const [phaseById, setPhaseById] = useState<Record<string, 'downloading' | 'retrying' | 'verifying'>>({});
  const [installingIds, setInstallingIds] = useState<Set<string>>(new Set());
  const [doneIds, setDoneIds] = useState<Set<string>>(new Set());
  const [errorById, setErrorById] = useState<Record<string, string>>({});

  const remaining = report.missingPacks.filter((p) => !doneIds.has(p.module.id));
  if (remaining.length === 0) return null;

  const installOne = async (item: MissingPackDisplay): Promise<boolean> => {
    const id = item.module.id;
    setErrorById((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setInstallingIds((prev) => new Set(prev).add(id));
    setProgressById((prev) => ({ ...prev, [id]: 0.02 }));
    setPhaseById((prev) => ({ ...prev, [id]: 'downloading' }));
    try {
      await voicePackManager.installModule(item.module.id, undefined, (pct, detail) => {
        const normalized = pct > 1 ? pct / 100 : pct;
        setProgressById((prev) => ({
          ...prev,
          [id]: Math.max(0.02, Math.min(1, normalized || 0)),
        }));
        if (detail?.state) {
          setPhaseById((prev) => ({ ...prev, [id]: detail.state! }));
        } else if (normalized >= 0.995) {
          setPhaseById((prev) => ({ ...prev, [id]: 'verifying' }));
        }
      });
      const nextDone = new Set(doneIds).add(id);
      setDoneIds((prev) => new Set(prev).add(id));
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (nextDone.size >= report.missingPacks.length) {
        onAllInstalled(report.meta.allReadyCopy);
      }
      return true;
    } catch (err) {
      setErrorById((prev) => ({
        ...prev,
        [id]: err instanceof Error ? err.message : 'Download failed',
      }));
      return false;
    } finally {
      setInstallingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const installAll = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    let okCount = 0;
    for (const item of remaining) {
      const ok = await installOne(item);
      if (ok) okCount += 1;
    }
    if (okCount === remaining.length) {
      onAllInstalled(report.meta.allReadyCopy);
    }
  };

  const anyBusy = installingIds.size > 0;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.surface,
          borderColor: `${theme.primary}55`,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <View style={{ flex: 1, paddingRight: 6 }}>
          <Text style={[styles.kicker, { color: theme.primary }]}>
            {report.meta.displayName.toUpperCase()} OFFLINE PACKS
          </Text>
          <Text style={[styles.copy, { color: theme.textSecondary }]}>
            {report.meta.missingPackCopy}
          </Text>
        </View>
        {onDismiss && !anyBusy ? (
          <TouchableOpacity onPress={onDismiss} hitSlop={8}>
            <Ionicons name="close" size={16} color={theme.textMuted} />
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.list}>
        {remaining.map((item) => {
          const id = item.module.id;
          const busy = installingIds.has(id);
          const pct = Math.round((progressById[id] || 0) * 100);
          const phase = phaseById[id] || 'downloading';
          const errMsg = errorById[id];
          return (
            <View
              key={id}
              style={[
                styles.row,
                { backgroundColor: theme.bg, borderColor: theme.cardBorder },
              ]}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.packTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={[styles.packSub, { color: errMsg ? '#EF4444' : theme.textMuted }]}>
                  {errMsg
                    ? `Retry · ${errMsg.slice(0, 40)}`
                    : busy
                      ? phase === 'verifying'
                        ? 'Verifying & loading model…'
                        : phase === 'retrying'
                          ? `Reconnecting… ${pct}%`
                          : `Downloading… ${pct}%`
                      : item.sizeLabel}
                </Text>
                {busy ? (
                  <View style={[styles.barTrack, { backgroundColor: theme.cardBorder }]}>
                    <View
                      style={[
                        styles.barFill,
                        { backgroundColor: theme.primary, width: `${Math.max(4, pct)}%` },
                      ]}
                    />
                  </View>
                ) : null}
              </View>

              <TouchableOpacity
                disabled={busy}
                onPress={() => void installOne(item)}
                style={[
                  styles.installBtn,
                  { backgroundColor: busy ? theme.primarySoft : theme.primary },
                ]}
              >
                {busy ? (
                  <ActivityIndicator size="small" color={theme.primary} />
                ) : (
                  <Text style={[styles.installText, { color: theme.primaryText }]}>
                    {errMsg ? 'Retry' : 'Install'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          );
        })}
      </View>

      {remaining.length >= 2 && (
        <TouchableOpacity
          disabled={anyBusy}
          onPress={() => void installAll()}
          style={[
            styles.installAllBtn,
            {
              backgroundColor: anyBusy ? theme.primarySoft : theme.primary,
              opacity: anyBusy ? 0.7 : 1,
            },
          ]}
        >
          <Ionicons
            name="cloud-download-outline"
            size={15}
            color={anyBusy ? theme.primary : theme.primaryText}
          />
          <Text
            style={[
              styles.installAllText,
              { color: anyBusy ? theme.primary : theme.primaryText },
            ]}
          >
            {anyBusy ? 'Installing…' : `Install All (${report.totalMissingLabel})`}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 11,
    marginTop: 8,
    gap: 8,
  },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  kicker: { fontSize: 10, fontWeight: '900', letterSpacing: 0.7 },
  copy: { fontSize: 11.5, lineHeight: 15.5, marginTop: 2 },
  list: { gap: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  packTitle: { fontSize: 12.5, fontWeight: '800' },
  packSub: { fontSize: 10.5, fontWeight: '600' },
  barTrack: { height: 4, borderRadius: 2, overflow: 'hidden', marginTop: 4 },
  barFill: { height: 4, borderRadius: 2 },
  installBtn: {
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 6,
    minWidth: 62,
    alignItems: 'center',
    justifyContent: 'center',
  },
  installText: { fontSize: 11.5, fontWeight: '800' },
  installAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 11,
    paddingVertical: 8,
  },
  installAllText: { fontSize: 12, fontWeight: '900' },
});
