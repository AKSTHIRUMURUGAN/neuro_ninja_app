import React, { useState, useEffect, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useNinjaBack } from '../../../hooks/use-ninja-back';
import { QrCodeMatrix } from '../../../components/guardian/QrCodeMatrix';
import { QrScannerModal } from '../../../components/guardian/QrScannerModal';
import { arenaEngine, GAME_REGISTRY } from '../../../services/games/arena-engine';
import {
  arenaMultiplayerService,
  type ArenaRoomState,
} from '../../../services/games/arena-multiplayer-service';
import type { GameCategory, GameMetadata } from '../../../services/games/game-types';
import { MatchModeSheet } from '../../../components/arena/MatchModeSheet';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { cleanGameTitle, resolveArenaIcon } from '../../../constants/arena-icons';
import { resolveMascotSource } from '../../../constants/mascots';
import { useNinjaAlert } from '../../../context/ninja-alert-context';
import { hexToRgba, type NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

const REAL_GAME_SLUGS = new Set([
  'queens',
  'tango',
  'sudoku',
  'mini-sudoku',
  'tile-1024',
  'memory-grid',
  'codebreaker',
  'dual-math',
  'mindsnap',
  'reaction-test',
  'math-blitz',
  'cross-math',
  'pinpoint',
  'memory-match',
  'chess-tactics',
  'chess-ai',
  'zip',
  'patches',
  'crossclimb',
  'wend',
  'logic-grid',
  'kenken',
  'schulte-grid',
  'wordle',
  'minesweeper',
  'connect-4',
  'dots-and-boxes',
  'dual-n-back',
  'sliding-15',
  'pattern-builder',
  'odd-one-out',
  'flash-anzan',
]);

const FALLBACK_ICON_MAP: Record<string, { icon: string; color: string }> = {
  kenken: { icon: 'calculator-outline', color: '#F59E0B' },
  wordle: { icon: 'text-outline', color: '#10B981' },
  minesweeper: { icon: 'flag-outline', color: '#EF4444' },
  'connect-4': { icon: 'apps-outline', color: '#0EA5E9' },
  'dots-and-boxes': { icon: 'grid-outline', color: '#8B5CF6' },
  'dual-n-back': { icon: 'sync-outline', color: '#6366F1' },
  'sliding-15': { icon: 'albums-outline', color: '#14B8A6' },
  'pattern-builder': { icon: 'shapes-outline', color: '#EC4899' },
  'odd-one-out': { icon: 'eye-outline', color: '#E09F3E' },
  'flash-anzan': { icon: 'flash-outline', color: '#06B6D4' },
};

const DUAL_SUPPORTED_SLUGS = new Set([
  'sudoku',
  'mini-sudoku',
  'tile-1024',
  'memory-grid',
  'codebreaker',
  'schulte-grid',
  'chess-ai',
]);

const CATEGORIES: { label: string; value: GameCategory | 'all' }[] = [
  { label: 'All', value: 'all' },
  { label: 'Logic', value: 'logic' },
  { label: 'Speed', value: 'speed' },
  { label: 'Math', value: 'math' },
  { label: 'Memory', value: 'memory' },
  { label: 'Spatial', value: 'spatial' },
  { label: 'Chess', value: 'chess' },
];

export default function ArenaIndexScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();
  const router = useRouter();
  const { handleSmartBack } = useNinjaBack({ fallbackRoute: '/(tabs)/lifeos' });

  const [selectedCat, setSelectedCat] = useState<GameCategory | 'all'>('all');
  const [statsMap, setStatsMap] = useState<
    Record<string, { highScore: number; bestStars: number }>
  >({});
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [activeRoom, setActiveRoom] = useState<ArenaRoomState | null>(null);
  const [roomGameSlug, setRoomGameSlug] = useState('sudoku');
  const [modeSheetGame, setModeSheetGame] = useState<GameMetadata | null>(null);

  useEffect(() => {
    let isMounted = true;
    void (async () => {
      try {
        const map: Record<string, { highScore: number; bestStars: number }> = {};
        for (const g of GAME_REGISTRY) {
          const stats = await arenaEngine.getGameStats(g.slug);
          map[g.slug] = { highScore: stats.highScore, bestStars: stats.bestStars };
        }
        if (isMounted) setStatsMap(map);
      } catch (e) {
        console.warn('[ArenaIndex] stats error:', e);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  const filteredGames = useMemo(() => {
    const verified = GAME_REGISTRY.filter((g) => REAL_GAME_SLUGS.has(g.slug));
    return selectedCat === 'all'
      ? verified
      : verified.filter((g) => g.category === selectedCat);
  }, [selectedCat]);

  const totalStars = useMemo(
    () => Object.values(statsMap).reduce((acc, s) => acc + (s.bestStars || 0), 0),
    [statsMap]
  );

  const handleOpenGame = (game: GameMetadata) => {
    void Haptics.selectionAsync();
    if (DUAL_SUPPORTED_SLUGS.has(game.slug)) {
      setModeSheetGame(game);
    } else {
      router.push(`/lifeos/arena/${game.slug}` as any);
    }
  };

  const handleRandomSprint = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const pool = filteredGames.length > 0 ? filteredGames : GAME_REGISTRY;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    router.push(`/lifeos/arena/${pick.slug}` as any);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <CozyScreenBackdrop moduleColor={theme.moduleColors?.focus} />

      {/* Calm Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.iconPill} onPress={handleSmartBack} activeOpacity={0.75}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>COZY BRAIN ARCADE</Text>
          <Text style={styles.headerTitle}>Neuro Arena</Text>
        </View>
        <TouchableOpacity
          style={styles.iconPill}
          onPress={() => setScannerOpen(true)}
          accessibilityLabel="Scan friend QR code"
        >
          <Ionicons name="qr-code-outline" size={19} color={theme.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* #1 FLAGSHIP MAIN GAME — CHESS HERO CARD */}
        <View style={styles.heroCard}>
          <View style={styles.heroRow}>
            <View style={{ flex: 1, gap: 6 }}>
              <View style={styles.statPillsRow}>
                <View style={styles.flagshipBadge}>
                  <Ionicons name="trophy" size={11} color="#E09F3E" />
                  <Text style={styles.flagshipBadgeText}>MAIN GAME</Text>
                </View>
                <View style={styles.statPill}>
                  <Ionicons name="star" size={12} color="#E09F3E" />
                  <Text style={styles.statPillText}>{totalStars} stars</Text>
                </View>
              </View>
              <Text style={styles.heroHeadline}>Ninja Chess</Text>
              <Text style={styles.heroDesc}>
                Pro 8×8 Chess vs calibrated AI bots, Chess Clock, Undo, Move History &amp; Tactics Puzzles.
              </Text>
            </View>
            <Image
              source={resolveArenaIcon('chess-ai')}
              style={styles.heroMascot}
              contentFit="contain"
              cachePolicy="memory-disk"
            />
          </View>

          <View style={styles.heroActions}>
            <TouchableOpacity
              style={styles.heroPrimaryBtn}
              activeOpacity={0.86}
              onPress={() => router.push('/lifeos/arena/chess-ai' as any)}
            >
              <Ionicons name="play" size={14} color={theme.primaryText} />
              <Text style={styles.heroPrimaryText}>Play vs AI</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.heroSecondaryBtn}
              activeOpacity={0.86}
              onPress={() => router.push('/lifeos/arena/chess-tactics' as any)}
            >
              <Ionicons name="flash-outline" size={14} color={theme.primary} />
              <Text style={styles.heroSecondaryText}>Tactics</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.heroSecondaryBtn}
              activeOpacity={0.86}
              onPress={async () => {
                const room = await arenaMultiplayerService.createRoom('chess-ai');
                setActiveRoom(room);
                setRoomModalOpen(true);
                showToast({
                  title: 'Challenge room ready!',
                  message: `Share code ${room.roomCode} with a friend.`,
                  mood: 'celebrate',
                });
              }}
            >
              <Ionicons name="people-outline" size={14} color={theme.primary} />
              <Text style={styles.heroSecondaryText}>2P Room</Text>
            </TouchableOpacity>
          </View>
        </View>

        <Text style={styles.sectionHeader}>QUICK BRAIN GAMES ({filteredGames.length})</Text>

        {/* Compact Category Filter Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterStrip}
          contentContainerStyle={styles.filterContent}
        >
          {CATEGORIES.map((cat) => {
            const active = selectedCat === cat.value;
            return (
              <TouchableOpacity
                key={cat.value}
                style={[styles.filterPill, active && styles.filterPillActive]}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setSelectedCat(cat.value);
                }}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {cat.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* 2-Column Glossy 3D Clay Game Grid */}
        <View style={styles.grid}>
          {filteredGames.map((game) => {
            const iconSrc = resolveArenaIcon(game.slug);
            const stats = statsMap[game.slug];
            const isDual = DUAL_SUPPORTED_SLUGS.has(game.slug);
            const cleanTitle = cleanGameTitle(game.name);
            const stars = stats?.bestStars ?? 0;

            return (
              <TouchableOpacity
                key={game.slug}
                style={styles.gameCard}
                activeOpacity={0.86}
                onPress={() => handleOpenGame(game)}
              >
                {isDual && (
                  <View style={styles.dualBadge}>
                    <Text style={styles.dualBadgeText}>2P</Text>
                  </View>
                )}

                <View
                  style={[
                    styles.iconHalo,
                    !iconSrc && FALLBACK_ICON_MAP[game.slug]
                      ? {
                          backgroundColor: hexToRgba(
                            FALLBACK_ICON_MAP[game.slug].color,
                            theme.isDark ? 0.22 : 0.14
                          ),
                        }
                      : null,
                  ]}
                >
                  {iconSrc ? (
                    <Image
                      source={iconSrc}
                      style={styles.clayIcon}
                      contentFit="contain"
                      cachePolicy="memory-disk"
                    />
                  ) : (
                    <Ionicons
                      name={(FALLBACK_ICON_MAP[game.slug]?.icon ?? 'game-controller-outline') as any}
                      size={32}
                      color={FALLBACK_ICON_MAP[game.slug]?.color ?? theme.primary}
                    />
                  )}
                </View>

                <Text style={styles.gameTitle} numberOfLines={1}>
                  {cleanTitle}
                </Text>

                <View style={styles.cardMetaRow}>
                  <View style={styles.starRow}>
                    {[0, 1, 2].map((i) => (
                      <Ionicons
                        key={i}
                        name={i < stars ? 'star' : 'star-outline'}
                        size={11}
                        color={i < stars ? '#E09F3E' : theme.textMuted}
                      />
                    ))}
                  </View>
                  {stats && stats.highScore > 0 ? (
                    <Text style={styles.scoreText}>{stats.highScore}</Text>
                  ) : (
                    <Text style={styles.catTag}>{game.category}</Text>
                  )}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      {/* Solo / Bot / 2P / LAN / Online Match Mode Sheet */}
      <MatchModeSheet
        game={modeSheetGame}
        onClose={() => setModeSheetGame(null)}
        onLaunch={(params) => {
          setModeSheetGame(null);
          const q = new URLSearchParams();
          q.set('mode', params.mode);
          if (params.seed !== undefined) q.set('seed', String(params.seed));
          if (params.botTier) q.set('botTier', params.botTier);
          if (params.isLanHost !== undefined) q.set('lanHost', params.isLanHost ? '1' : '0');
          if (params.p1Name) q.set('p1', params.p1Name);
          if (params.p2Name) q.set('p2', params.p2Name);
          router.push(`/lifeos/arena/${params.slug}?${q.toString()}` as any);
        }}
        onCreateOnlineRoom={(slug) => {
          void (async () => {
            const room = await arenaMultiplayerService.createRoom(slug);
            router.push(
              `/lifeos/arena/${room.gameSlug}?mode=room&roomId=${encodeURIComponent(room.roomId)}&roomCode=${encodeURIComponent(room.roomCode)}&seed=${room.seed}` as any
            );
          })();
        }}
        onJoinOnlineRoom={(code, fallbackSlug) => {
          void (async () => {
            const room = await arenaMultiplayerService.joinRoom(code, fallbackSlug);
            router.push(
              `/lifeos/arena/${room.gameSlug}?mode=room&roomId=${encodeURIComponent(room.roomId)}&roomCode=${encodeURIComponent(room.roomCode)}&seed=${room.seed}` as any
            );
          })();
        }}
      />

      {/* Create Challenge Room QR Modal */}
      <Modal
        visible={roomModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setRoomModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Challenge Room</Text>
              <TouchableOpacity style={styles.iconPill} onPress={() => setRoomModalOpen(false)}>
                <Ionicons name="close" size={20} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.roomGamesRow}>
              {[
                { slug: 'sudoku', label: 'Sudoku' },
                { slug: 'tile-1024', label: '1024' },
                { slug: 'memory-grid', label: 'Memory' },
                { slug: 'codebreaker', label: 'Codebreaker' },
              ].map((g) => {
                const active = roomGameSlug === g.slug;
                return (
                  <TouchableOpacity
                    key={g.slug}
                    style={[styles.filterPill, active && styles.filterPillActive]}
                    onPress={async () => {
                      setRoomGameSlug(g.slug);
                      setActiveRoom(await arenaMultiplayerService.createRoom(g.slug));
                    }}
                  >
                    <Text style={[styles.filterText, active && styles.filterTextActive]}>
                      {g.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {activeRoom ? (
              <View style={styles.qrCenter}>
                <View style={styles.qrFrame}>
                  <QrCodeMatrix
                    value={arenaMultiplayerService.buildRoomQrPayload(activeRoom)}
                    size={165}
                  />
                </View>
                <Text style={styles.roomCodeText}>{activeRoom.roomCode}</Text>
                <Text style={styles.roomSubText}>
                  Seed #{activeRoom.seed} · Friend scans QR or enters {activeRoom.roomCode} to play the exact same puzzle!
                </Text>
                <TouchableOpacity
                  style={styles.startRoomBtn}
                  onPress={() => {
                    setRoomModalOpen(false);
                    router.push(
                      `/lifeos/arena/${activeRoom.gameSlug}?mode=room&seed=${activeRoom.seed}&roomId=${activeRoom.roomId}&roomCode=${activeRoom.roomCode}` as any
                    );
                  }}
                >
                  <Text style={styles.heroPrimaryText}>Start Room Match</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>

      <QrScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScanned={async (raw) => {
          setScannerOpen(false);
          const room = await arenaMultiplayerService.joinRoom(raw, roomGameSlug);
          router.push(
            `/lifeos/arena/${room.gameSlug}?mode=room&seed=${room.seed}&roomId=${room.roomId}&roomCode=${room.roomCode}` as any
          );
        }}
      />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: theme.bg },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 10,
      gap: 12,
    },
    iconPill: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    kicker: { fontSize: 9.5, fontWeight: '800', color: theme.primary, letterSpacing: 1.2 },
    headerTitle: { fontSize: 22, fontWeight: '900', color: theme.textPrimary },
    scrollContent: { paddingHorizontal: 16, paddingBottom: 36, gap: 12 },
    heroCard: {
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 26,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 16,
      gap: 12,
    },
    heroRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    heroHeadline: { fontSize: 18, fontWeight: '900', color: theme.textPrimary },
    heroDesc: { fontSize: 12.5, lineHeight: 17, color: theme.textSecondary },
    heroMascot: { width: 88, height: 88 },
    flagshipBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: hexToRgba('#E09F3E', theme.isDark ? 0.22 : 0.14),
      borderWidth: 1,
      borderColor: hexToRgba('#E09F3E', 0.4),
    },
    flagshipBadgeText: { fontSize: 9.5, fontWeight: '900', color: '#E09F3E', letterSpacing: 0.8 },
    sectionHeader: {
      fontSize: 10.5,
      fontWeight: '800',
      letterSpacing: 1.1,
      color: theme.textMuted,
      marginTop: 2,
    },
    statPillsRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
    statPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    statPillText: { fontSize: 11, fontWeight: '700', color: theme.textSecondary },
    heroActions: { flexDirection: 'row', gap: 8 },
    heroPrimaryBtn: {
      flex: 1.3,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 11,
      borderRadius: 999,
      backgroundColor: theme.primary,
    },
    heroPrimaryText: { fontSize: 12.5, fontWeight: '900', color: theme.primaryText },
    heroSecondaryBtn: {
      flex: 0.9,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingVertical: 11,
      borderRadius: 999,
      backgroundColor: theme.primarySoft,
      borderWidth: 1,
      borderColor: hexToRgba(theme.primary, 0.35),
    },
    heroSecondaryText: { fontSize: 12, fontWeight: '800', color: theme.primary },
    filterStrip: { flexGrow: 0, flexShrink: 0, maxHeight: 40 },
    filterContent: { gap: 8, alignItems: 'center' },
    filterPill: {
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    filterPillActive: { backgroundColor: theme.primary, borderColor: theme.primary },
    filterText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
    filterTextActive: { color: theme.primaryText, fontWeight: '800' },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      rowGap: 12,
    },
    gameCard: {
      width: '48.2%',
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 12,
      paddingVertical: 14,
      alignItems: 'center',
      gap: 8,
      shadowColor: theme.ambientGlow ?? theme.primarySoft,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: theme.isDark ? 0.3 : 0.14,
      shadowRadius: 14,
      elevation: theme.isDark ? 4 : 2,
    },
    dualBadge: {
      position: 'absolute',
      top: 10,
      right: 10,
      paddingHorizontal: 7,
      paddingVertical: 2.5,
      borderRadius: 999,
      backgroundColor: theme.primarySoft,
      borderWidth: 1,
      borderColor: hexToRgba(theme.primary, 0.35),
    },
    dualBadgeText: { fontSize: 9.5, fontWeight: '900', color: theme.primary },
    iconHalo: {
      width: 78,
      height: 78,
      borderRadius: 26,
      backgroundColor: hexToRgba(theme.primary, theme.isDark ? 0.14 : 0.08),
      alignItems: 'center',
      justifyContent: 'center',
    },
    clayIcon: { width: 68, height: 68 },
    gameTitle: {
      fontSize: 13.5,
      fontWeight: '800',
      color: theme.textPrimary,
      textAlign: 'center',
    },
    cardMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      width: '100%',
      paddingHorizontal: 2,
    },
    starRow: { flexDirection: 'row', gap: 2 },
    scoreText: { fontSize: 11, fontWeight: '800', color: theme.primary },
    catTag: {
      fontSize: 10,
      fontWeight: '700',
      color: theme.textMuted,
      textTransform: 'capitalize',
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.36)',
      justifyContent: 'flex-end',
    },
    modalSheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      padding: 18,
      paddingBottom: 28,
      gap: 12,
    },
    modalHandle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.cardBorder,
    },
    modalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    modalTitle: { fontSize: 19, fontWeight: '900', color: theme.textPrimary },
    roomGamesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    qrCenter: { alignItems: 'center', gap: 10, marginTop: 4 },
    qrFrame: {
      padding: 12,
      borderRadius: 20,
      backgroundColor: '#FFFFFF',
    },
    roomCodeText: {
      color: theme.primary,
      fontSize: 22,
      fontWeight: '900',
      letterSpacing: 1.5,
    },
    roomSubText: {
      color: theme.textSecondary,
      fontSize: 12,
      textAlign: 'center',
      lineHeight: 17,
    },
    startRoomBtn: {
      width: '100%',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 14,
      borderRadius: 999,
      backgroundColor: theme.primary,
      marginTop: 4,
    },
  });
