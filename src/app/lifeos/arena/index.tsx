import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useNinjaBack } from '../../../hooks/use-ninja-back';
import { QrCodeMatrix } from '../../../components/guardian/QrCodeMatrix';
import { QrScannerModal } from '../../../components/guardian/QrScannerModal';
import { arenaEngine, GAME_REGISTRY } from '../../../services/games/arena-engine';
import {
  arenaMultiplayerService,
  type ArenaRoomState,
} from '../../../services/games/arena-multiplayer-service';
import { randomSeed } from '../../../services/games/seeded-rng';
import type { GameCategory, GameMetadata } from '../../../services/games/game-types';
import { MatchModeSheet } from '../../../components/arena/MatchModeSheet';
import type { NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

const DUAL_SUPPORTED_SLUGS = new Set([
  'sudoku',
  'mini-sudoku',
  'tile-1024',
  'memory-grid',
  'codebreaker',
]);

const CATEGORIES: { label: string; value: GameCategory | 'all' }[] = [
  { label: 'All Games', value: 'all' },
  { label: 'Viral Logic', value: 'logic' },
  { label: 'Speed & Reflex', value: 'speed' },
  { label: 'Mental Math', value: 'math' },
  { label: 'Memory', value: 'memory' },
  { label: 'Spatial', value: 'spatial' },
  { label: 'Chess Tactics', value: 'chess' },
];

export default function ArenaIndexScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { handleSmartBack } = useNinjaBack({ fallbackRoute: '/(tabs)/lifeos' });
  const [selectedCat, setSelectedCat] = useState<GameCategory | 'all'>('all');
  const [statsMap, setStatsMap] = useState<Record<string, { highScore: number; bestStars: number }>>({});
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [activeRoom, setActiveRoom] = useState<ArenaRoomState | null>(null);
  const [roomGameSlug, setRoomGameSlug] = useState('sudoku');
  const [modeSheetGame, setModeSheetGame] = useState<GameMetadata | null>(null);

  useEffect(() => {
    let isMounted = true;
    (async () => {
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

  const filteredGames =
    selectedCat === 'all'
      ? GAME_REGISTRY
      : GAME_REGISTRY.filter(g => g.category === selectedCat);

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={handleSmartBack} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Neuro Arena</Text>
        <View style={styles.headerBadge}>
          <Text style={styles.headerBadgeText}>DOJO TRAINING</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Arena Banner */}
        <View style={styles.heroCard}>
          <Text style={styles.heroHeadline}>Daily Brain Sprints &amp; 2P Duels</Text>
          <Text style={styles.heroDesc}>
            Play Sudoku, 1024, Memory Matrix &amp; Codebreaker solo, 2-player on one phone, or challenge friends via QR/Wi-Fi &amp; Online Rooms.
          </Text>

          <View style={styles.heroActions}>
            <TouchableOpacity
              style={[styles.playBtn, styles.heroPrimaryBtn]}
              activeOpacity={0.82}
              onPress={() => router.push('/lifeos/arena/dual-math' as any)}
            >
              <Ionicons name="people" size={14} color="#06120E" style={{ marginRight: 5 }} />
              <Text style={styles.playBtnText}>2P Split Duel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.playBtn, styles.heroSecondaryBtn]}
              activeOpacity={0.82}
              onPress={async () => {
                const room = await arenaMultiplayerService.createRoom(roomGameSlug);
                setActiveRoom(room);
                setRoomModalOpen(true);
              }}
            >
              <Ionicons name="qr-code" size={14} color="#F8FAFC" style={{ marginRight: 5 }} />
              <Text style={styles.heroSecondaryBtnText}>Create Room</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.playBtn, styles.heroSecondaryBtn]}
              activeOpacity={0.82}
              onPress={() => setScannerOpen(true)}
            >
              <Ionicons name="scan" size={14} color="#F8FAFC" style={{ marginRight: 5 }} />
              <Text style={styles.heroSecondaryBtnText}>Join Room</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Category Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {CATEGORIES.map(cat => {
            const active = selectedCat === cat.value;
            return (
              <TouchableOpacity
                key={cat.value}
                style={[styles.filterChip, active && styles.filterChipActive]}
                onPress={() => setSelectedCat(cat.value)}
                activeOpacity={0.7}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {cat.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Games Grid */}
        <View style={styles.gamesGrid}>
          {filteredGames.map(game => {
            const stats = statsMap[game.slug] || { highScore: 0, bestStars: 0 };

            return (
              <View key={game.slug} style={styles.gameCard}>
                <View style={styles.gameTopRow}>
                  {game.badge ? (
                    <View style={styles.badgePill}>
                      <Text style={styles.badgeText}>{game.badge}</Text>
                    </View>
                  ) : (
                    <View style={styles.categoryPill}>
                      <Text style={styles.categoryText}>{game.category.toUpperCase()}</Text>
                    </View>
                  )}

                  <View style={styles.starsRow}>
                    {[1, 2, 3].map(s => (
                      <Ionicons
                        key={s}
                        name={s <= stats.bestStars ? 'star' : 'star-outline'}
                        size={14}
                        color={s <= stats.bestStars ? '#F59E0B' : '#334155'}
                      />
                    ))}
                  </View>
                </View>

                <Text style={styles.gameName}>{game.name}</Text>
                <Text style={styles.gameDesc} numberOfLines={2}>
                  {game.description}
                </Text>

                <View style={styles.gameFooter}>
                  <View style={styles.metaRow}>
                    <Ionicons name="timer-outline" size={14} color="#64748B" />
                    <Text style={styles.metaText}>{game.timeLimitSeconds}s</Text>
                    {stats.highScore > 0 && (
                      <Text style={styles.highScoreText}>• Best: {stats.highScore}</Text>
                    )}
                  </View>

                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {DUAL_SUPPORTED_SLUGS.has(game.slug) ? (
                      <TouchableOpacity
                        style={[styles.playBtn, { backgroundColor: '#1E293B' }]}
                        onPress={() =>
                          router.push(
                            `/lifeos/arena/${game.slug}?mode=2p_local&seed=${randomSeed()}` as any
                          )
                        }
                        activeOpacity={0.8}
                      >
                        <Ionicons name="people" size={13} color="#38BDF8" style={{ marginRight: 4 }} />
                        <Text style={[styles.playBtnText, { color: '#38BDF8' }]}>2P</Text>
                      </TouchableOpacity>
                    ) : null}

                    <TouchableOpacity
                      style={styles.playBtn}
                      onPress={() => setModeSheetGame(game)}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="play" size={14} color="#070A11" style={{ marginRight: 4 }} />
                      <Text style={styles.playBtnText}>Play</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>

      <MatchModeSheet
        game={modeSheetGame}
        onClose={() => setModeSheetGame(null)}
        onLaunch={(params) => {
          setModeSheetGame(null);
          const q = new URLSearchParams();
          q.set('mode', params.mode);
          if (params.seed) q.set('seed', String(params.seed));
          if (params.botTier) q.set('botTier', params.botTier);
          if (params.lanOffer) q.set('roomCode', params.lanOffer.roomCode);
          if (params.p1Name) q.set('p1Name', params.p1Name);
          if (params.p2Name) q.set('p2Name', params.p2Name);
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
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={styles.headerTitle}>Challenge Room (Same Wi-Fi / Online)</Text>
              <TouchableOpacity onPress={() => setRoomModalOpen(false)}>
                <Ionicons name="close" size={22} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
              {[
                { slug: 'sudoku', label: 'Sudoku' },
                { slug: 'tile-1024', label: '1024' },
                { slug: 'memory-grid', label: 'Memory' },
                { slug: 'codebreaker', label: 'Codebreaker' },
              ].map((g) => (
                <TouchableOpacity
                  key={g.slug}
                  style={[styles.filterChip, roomGameSlug === g.slug && styles.filterChipActive]}
                  onPress={async () => {
                    setRoomGameSlug(g.slug);
                    setActiveRoom(await arenaMultiplayerService.createRoom(g.slug));
                  }}
                >
                  <Text style={[styles.filterText, roomGameSlug === g.slug && styles.filterTextActive]}>
                    {g.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {activeRoom ? (
              <View style={{ alignItems: 'center', gap: 10 }}>
                <QrCodeMatrix
                  value={arenaMultiplayerService.buildRoomQrPayload(activeRoom)}
                  size={165}
                />
                <Text style={{ color: '#00E699', fontSize: 20, fontWeight: '900', letterSpacing: 1.5 }}>
                  {activeRoom.roomCode}
                </Text>
                <Text style={{ color: '#94A3B8', fontSize: 12, textAlign: 'center' }}>
                  Seed #{activeRoom.seed} · Friend scans QR or enters {activeRoom.roomCode} to play the exact same puzzle!
                </Text>
                <TouchableOpacity
                  style={[styles.playBtn, { width: '100%', justifyContent: 'center', paddingVertical: 13 }]}
                  onPress={() => {
                    setRoomModalOpen(false);
                    router.push(
                      `/lifeos/arena/${activeRoom.gameSlug}?mode=room&seed=${activeRoom.seed}&roomId=${activeRoom.roomId}&roomCode=${activeRoom.roomCode}` as any
                    );
                  }}
                >
                  <Text style={styles.playBtnText}>Start Room Match</Text>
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
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.bg,
  },
  header: {
    paddingTop: 52,
    paddingHorizontal: 20,
    paddingBottom: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.bg,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: theme.textPrimary,
    fontSize: 18,
    fontWeight: '800',
  },
  headerBadge: {
    backgroundColor: theme.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
  },
  headerBadgeText: {
    color: theme.primary,
    fontSize: 10,
    fontWeight: '700',
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 60,
  },
  heroCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    marginBottom: 18,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  heroHeadline: {
    color: theme.textPrimary,
    fontSize: 19,
    fontWeight: '800',
    marginBottom: 6,
  },
  heroDesc: {
    color: theme.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  heroActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
    flexWrap: 'wrap',
  },
  heroPrimaryBtn: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: theme.primary,
  },
  heroSecondaryBtn: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: theme.surfaceElevated,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  heroSecondaryBtnText: {
    color: theme.textPrimary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  filterRow: {
    gap: 8,
    marginBottom: 18,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  filterChipActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderColor: theme.primary,
  },
  filterText: {
    color: theme.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  filterTextActive: {
    color: theme.primary,
    fontWeight: '700',
  },
  gamesGrid: {
    gap: 12,
  },
  gameCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  gameTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  badgePill: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeText: {
    color: theme.warning,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  categoryPill: {
    backgroundColor: theme.cardBorder,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  categoryText: {
    color: theme.textSecondary,
    fontSize: 10,
    fontWeight: '700',
  },
  starsRow: {
    flexDirection: 'row',
    gap: 2,
  },
  gameName: {
    color: theme.textPrimary,
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 4,
  },
  gameDesc: {
    color: theme.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 14,
  },
  gameFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.04)',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    color: theme.textMuted,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  highScoreText: {
    color: theme.warning,
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  playBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  playBtnText: {
    color: '#06120E',
    fontSize: 12.5,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.85)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: theme.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    paddingBottom: 32,
    borderTopWidth: 1,
    borderColor: 'rgba(0,230,153,0.22)',
  },
});
