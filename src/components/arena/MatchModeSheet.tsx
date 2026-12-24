import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { GameMetadata } from '../../services/games/game-types';
import { BOT_TIERS, type BotTier } from '../../services/games/bot-opponent-engine';
import { lanMultiplayerService, type LanRoomOffer } from '../../services/games/lan-multiplayer-service';
import { arenaMultiplayerService } from '../../services/games/arena-multiplayer-service';
import { randomSeed } from '../../services/games/seeded-rng';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

const SPLIT_REFLEX_SLUGS = new Set(['dual-math', 'math-blitz', 'math-sprint', 'mindsnap', 'stroop-clash']);

interface MatchModeSheetProps {
  game: GameMetadata | null;
  onClose: () => void;
  onLaunch: (params: {
    slug: string;
    mode: 'solo' | 'bot' | '2p_local' | '2p_split' | 'lan' | 'room';
    seed?: number;
    botTier?: BotTier;
    lanOffer?: LanRoomOffer;
    isLanHost?: boolean;
    p1Name?: string;
    p2Name?: string;
  }) => void;
  onCreateOnlineRoom: (slug: string) => void;
  onJoinOnlineRoom?: (code: string, fallbackSlug: string) => void;
}

export function MatchModeSheet({
  game,
  onClose,
  onLaunch,
  onCreateOnlineRoom,
  onJoinOnlineRoom,
}: MatchModeSheetProps) {
  const styles = useThemedStyles(createStyles);
  const [selectedBot, setSelectedBot] = useState<BotTier>('club');
  const [lanScanning, setLanScanning] = useState(false);
  const [lanOffers, setLanOffers] = useState<LanRoomOffer[]>([]);
  const [lanHostOffer, setLanHostOffer] = useState<LanRoomOffer | null>(null);
  const [lanPeerName, setLanPeerName] = useState<string | null>(null);
  const [show2PSetup, setShow2PSetup] = useState(false);
  const [p1Name, setP1Name] = useState('Player 1');
  const [p2Name, setP2Name] = useState('Player 2');
  const [joinCodeInput, setJoinCodeInput] = useState('');

  useEffect(() => {
    if (!game) {
      lanMultiplayerService.stopAll();
    } else {
      void arenaMultiplayerService.get2PProfiles().then((p) => {
        setP1Name(p.p1Name);
        setP2Name(p.p2Name);
      });
    }
  }, [game]);

  const handleClose = () => {
    setLanScanning(false);
    setLanOffers([]);
    setLanHostOffer(null);
    setLanPeerName(null);
    lanMultiplayerService.stopAll();
    onClose();
  };

  if (!game) return null;

  const supportsSplit = SPLIT_REFLEX_SLUGS.has(game.slug);

  const handleHostLan = async () => {
    const seed = randomSeed();
    const offer = await lanMultiplayerService.hostLanRoom(game.slug, seed, 15, (peer) => {
      setLanPeerName(peer);
    });
    if (offer) setLanHostOffer(offer);
  };

  const handleScanLan = async () => {
    setLanScanning(true);
    setLanOffers([]);
    const stop = await lanMultiplayerService.discoverLanRooms((offer) => {
      setLanOffers((prev) =>
        prev.some((x) => x.roomCode === offer.roomCode) ? prev : [...prev, offer]
      );
    });
    setTimeout(() => {
      stop();
      setLanScanning(false);
    }, 3500);
  };

  return (
    <Modal visible={Boolean(game)} transparent animationType="slide" onRequestClose={handleClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{game.name}</Text>
              <Text style={styles.sub} numberOfLines={2}>{game.description}</Text>
            </View>
            <TouchableOpacity onPress={handleClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#8B949E" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {/* 1. Offline Solo */}
            <TouchableOpacity
              style={styles.modeCard}
              onPress={() => onLaunch({ slug: game.slug, mode: 'solo', seed: randomSeed() })}
            >
              <Ionicons name="person-outline" size={20} color="#10B981" />
              <View style={styles.modeText}>
                <Text style={styles.modeTitle}>Offline Solo</Text>
                <Text style={styles.modeDesc}>Levels 1–100 · Works with zero internet</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#8B949E" />
            </TouchableOpacity>

            {/* 2. Vs Bot (AI) */}
            <View style={styles.modeCardCol}>
              <View style={styles.modeRowTop}>
                <Ionicons name="hardware-chip-outline" size={20} color="#38BDF8" />
                <View style={styles.modeText}>
                  <Text style={styles.modeTitle}>Play vs Bot (AI)</Text>
                  <Text style={styles.modeDesc}>Race an adaptive AI on the exact same seed</Text>
                </View>
                <TouchableOpacity
                  style={styles.actionPill}
                  onPress={() =>
                    onLaunch({ slug: game.slug, mode: 'bot', botTier: selectedBot, seed: randomSeed() })
                  }
                >
                  <Text style={styles.actionPillText}>Start</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.tierRow}>
                {(Object.keys(BOT_TIERS) as BotTier[]).map((t) => (
                  <TouchableOpacity
                    key={t}
                    style={[styles.tierChip, selectedBot === t && styles.tierChipActive]}
                    onPress={() => setSelectedBot(t)}
                  >
                    <Text style={[styles.tierText, selectedBot === t && styles.tierTextActive]}>
                      {BOT_TIERS[t].label.replace(' Bot', '')}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* 3. 2P Same Mobile */}
            <View style={styles.modeCardCol}>
              <TouchableOpacity
                style={styles.modeRowTop}
                onPress={() => setShow2PSetup((v) => !v)}
              >
                <Ionicons name="people-outline" size={20} color="#F59E0B" />
                <View style={styles.modeText}>
                  <Text style={styles.modeTitle}>
                    {supportsSplit ? '2P Same Phone (180° Split-Screen)' : '2P Same Phone (Pass & Play)'}
                  </Text>
                  <Text style={styles.modeDesc}>
                    {supportsSplit
                      ? 'Live head-to-head on opposite halves of one screen'
                      : 'Enter player names & solve the identical seeded board'}
                  </Text>
                </View>
                <Ionicons name={show2PSetup ? 'chevron-up' : 'chevron-down'} size={18} color="#8B949E" />
              </TouchableOpacity>
              {show2PSetup && (
                <View style={styles.twoPBox}>
                  <View style={styles.twoPInputs}>
                    <TextInput
                      style={styles.twoPInput}
                      value={p1Name}
                      onChangeText={setP1Name}
                      placeholder="Player 1 Name"
                      placeholderTextColor="#64748B"
                    />
                    <TouchableOpacity
                      style={styles.swapBtn}
                      onPress={() => {
                        setP1Name(p2Name);
                        setP2Name(p1Name);
                      }}
                    >
                      <Ionicons name="swap-horizontal" size={16} color="#F59E0B" />
                    </TouchableOpacity>
                    <TextInput
                      style={styles.twoPInput}
                      value={p2Name}
                      onChangeText={setP2Name}
                      placeholder="Player 2 Name"
                      placeholderTextColor="#64748B"
                    />
                  </View>
                  <TouchableOpacity
                    style={styles.twoPStartBtn}
                    onPress={() => {
                      const cleanP1 = p1Name.trim() || 'Player 1';
                      const cleanP2 = p2Name.trim() || 'Player 2';
                      void arenaMultiplayerService.save2PProfiles({
                        p1Name: cleanP1,
                        p2Name: cleanP2,
                        p1Color: '#10B981',
                        p2Color: '#38BDF8',
                      });
                      onLaunch({
                        slug: game.slug,
                        mode: supportsSplit ? '2p_split' : '2p_local',
                        seed: randomSeed(),
                        p1Name: cleanP1,
                        p2Name: cleanP2,
                      });
                    }}
                  >
                    <Text style={styles.actionPillText}>Start 2P Duel →</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {/* 4. Same Wi-Fi / Hotspot LAN (Mini Militia Style) */}
            <View style={styles.modeCardCol}>
              <View style={styles.modeRowTop}>
                <Ionicons name="wifi-outline" size={20} color="#A78BFA" />
                <View style={styles.modeText}>
                  <Text style={styles.modeTitle}>Same Wi-Fi / Hotspot LAN</Text>
                  <Text style={styles.modeDesc}>Mini Militia-style local discovery (no internet)</Text>
                </View>
              </View>

              {lanHostOffer ? (
                <View style={styles.lanBox}>
                  <Text style={styles.lanInfo}>
                    Hosting {lanHostOffer.roomCode} @ {lanHostOffer.hostIp}
                    {lanPeerName ? `\nJoined: ${lanPeerName}` : '\nWaiting for nearby player...'}
                  </Text>
                  <TouchableOpacity
                    style={styles.actionPill}
                    onPress={() => {
                      lanMultiplayerService.sendPacket({
                        type: 'START',
                        senderName: lanHostOffer.hostName,
                        payload: { seed: lanHostOffer.seed, level: lanHostOffer.level },
                      });
                      onLaunch({
                        slug: game.slug,
                        mode: 'lan',
                        seed: lanHostOffer.seed,
                        lanOffer: lanHostOffer,
                        isLanHost: true,
                      });
                    }}
                  >
                    <Text style={styles.actionPillText}>Launch LAN Match</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.tierRow}>
                  <TouchableOpacity style={styles.lanBtn} onPress={() => void handleHostLan()}>
                    <Text style={styles.lanBtnText}>Host Hotspot</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.lanBtn} onPress={() => void handleScanLan()}>
                    {lanScanning ? (
                      <ActivityIndicator size="small" color="#F0F6FC" />
                    ) : (
                      <Text style={styles.lanBtnText}>Scan Nearby</Text>
                    )}
                  </TouchableOpacity>
                </View>
              )}

              {lanOffers.map((offer) => (
                <TouchableOpacity
                  key={offer.roomCode}
                  style={styles.lanOfferRow}
                  onPress={() => {
                    const ok = lanMultiplayerService.connectToLanRoom(offer);
                    if (ok) {
                      onLaunch({
                        slug: game.slug,
                        mode: 'lan',
                        seed: offer.seed,
                        lanOffer: offer,
                        isLanHost: false,
                      });
                    }
                  }}
                >
                  <Text style={styles.lanInfo}>{offer.hostName} ({offer.roomCode})</Text>
                  <Text style={styles.joinText}>Join →</Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* 5. Online Room (Mobile <-> Web) */}
            <View style={styles.modeCardCol}>
              <TouchableOpacity
                style={styles.modeRowTop}
                onPress={() => {
                  onClose();
                  onCreateOnlineRoom(game.slug);
                }}
              >
                <Ionicons name="globe-outline" size={20} color="#10B981" />
                <View style={styles.modeText}>
                  <Text style={styles.modeTitle}>Online Room (Mobile ↔ Web)</Text>
                  <Text style={styles.modeDesc}>Create waiting lobby &amp; synced timer duel</Text>
                </View>
                <View style={styles.actionPill}>
                  <Text style={styles.actionPillText}>Create</Text>
                </View>
              </TouchableOpacity>
              {onJoinOnlineRoom && (
                <View style={styles.joinRow}>
                  <TextInput
                    style={styles.joinInput}
                    value={joinCodeInput}
                    onChangeText={setJoinCodeInput}
                    placeholder="Enter Room Code (e.g. ARENA-4821)"
                    placeholderTextColor="#64748B"
                    autoCapitalize="characters"
                  />
                  <TouchableOpacity
                    style={[styles.joinBtn, !joinCodeInput.trim() && { opacity: 0.4 }]}
                    disabled={!joinCodeInput.trim()}
                    onPress={() => {
                      const code = joinCodeInput.trim();
                      setJoinCodeInput('');
                      onClose();
                      onJoinOnlineRoom(code, game.slug);
                    }}
                  >
                    <Text style={styles.actionPillText}>Join</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: theme.bg, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18, maxHeight: '85%', borderTopWidth: 1, borderColor: theme.cardBorder },
  header: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 14, gap: 12 },
  title: { color: theme.textPrimary, fontSize: 19, fontWeight: '900' },
  sub: { color: theme.textSecondary, fontSize: 12, marginTop: 3 },
  closeBtn: { padding: 6, borderRadius: 10, backgroundColor: theme.surface },
  modeCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: theme.surface, padding: 14, borderRadius: 20, borderWidth: 1, borderColor: theme.cardBorder },
  modeCardCol: { backgroundColor: theme.surface, padding: 14, borderRadius: 20, borderWidth: 1, borderColor: theme.cardBorder, gap: 10 },
  modeRowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  modeText: { flex: 1 },
  modeTitle: { color: theme.textPrimary, fontSize: 14, fontWeight: '800' },
  modeDesc: { color: theme.textSecondary, fontSize: 11, marginTop: 2 },
  actionPill: { backgroundColor: theme.primary, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  actionPillText: { color: theme.primaryText, fontWeight: '900', fontSize: 12 },
  tierRow: { flexDirection: 'row', gap: 8 },
  tierChip: { flex: 1, paddingVertical: 8, borderRadius: 8, backgroundColor: theme.bg, alignItems: 'center', borderWidth: 1, borderColor: theme.cardBorder },
  tierChipActive: { borderColor: theme.info, backgroundColor: theme.glassSurface ?? theme.surfaceElevated },
  tierText: { color: theme.textSecondary, fontSize: 11, fontWeight: '800' },
  tierTextActive: { color: theme.info },
  lanBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, backgroundColor: theme.bg, alignItems: 'center', borderWidth: 1, borderColor: theme.cardBorder },
  lanBtnText: { color: theme.textPrimary, fontSize: 12, fontWeight: '800' },
  lanBox: { backgroundColor: theme.bg, padding: 10, borderRadius: 10, gap: 8, borderWidth: 1, borderColor: theme.cardBorder },
  lanInfo: { color: theme.textPrimary, fontSize: 12, fontWeight: '700' },
  lanOfferRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: theme.bg, padding: 10, borderRadius: 10 },
  joinText: { color: theme.primary, fontWeight: '900', fontSize: 12 },
  twoPBox: { gap: 8, paddingTop: 4 },
  twoPInputs: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  twoPInput: {
    flex: 1,
    backgroundColor: theme.bg,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: theme.textPrimary,
    fontSize: 12.5,
    fontWeight: '700',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  swapBtn: {
    padding: 8,
    borderRadius: 10,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  twoPStartBtn: {
    backgroundColor: theme.warning,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  joinRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  joinInput: {
    flex: 1,
    backgroundColor: theme.bg,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: theme.textPrimary,
    fontSize: 12,
    fontWeight: '700',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  joinBtn: {
    backgroundColor: theme.info,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
});
