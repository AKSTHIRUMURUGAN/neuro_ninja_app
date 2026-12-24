import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { QrCodeMatrix } from '../guardian/QrCodeMatrix';
import type { GameMetadata } from '../../services/games/game-types';
import { BOT_TIERS, type BotTier } from '../../services/games/bot-opponent-engine';
import {
  lanMultiplayerService,
  type LanRoomOffer,
} from '../../services/games/lan-multiplayer-service';
import {
  arenaMultiplayerService,
  type ArenaRoomState,
} from '../../services/games/arena-multiplayer-service';
import { randomSeed } from '../../services/games/seeded-rng';
import { cleanGameTitle, resolveArenaIcon } from '../../constants/arena-icons';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';

export type LobbyTabId = 'solo' | 'local' | 'lan' | 'online';

const SPLIT_REFLEX_SLUGS = new Set([
  'dual-math',
  'math-blitz',
  'math-sprint',
  'mindsnap',
  'stroop-clash',
]);

export interface UnifiedArenaLobbySheetProps {
  visible: boolean;
  game: GameMetadata | null;
  initialTab?: LobbyTabId;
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
  onCreateOnlineRoom: (slug: string, preCreated?: ArenaRoomState) => void;
  onJoinOnlineRoom?: (code: string, fallbackSlug: string) => void;
  onOpenQrScanner?: () => void;
}

export function UnifiedArenaLobbySheet({
  visible,
  game,
  initialTab = 'solo',
  onClose,
  onLaunch,
  onCreateOnlineRoom,
  onJoinOnlineRoom,
  onOpenQrScanner,
}: UnifiedArenaLobbySheetProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();

  const [tab, setTab] = useState<LobbyTabId>(initialTab);
  const [selectedBot, setSelectedBot] = useState<BotTier>('club');

  // 2P Local
  const [p1Name, setP1Name] = useState('Player 1');
  const [p2Name, setP2Name] = useState('Player 2');

  // LAN / Wi-Fi
  const [lanScanning, setLanScanning] = useState(false);
  const [lanOffers, setLanOffers] = useState<LanRoomOffer[]>([]);
  const [lanHostOffer, setLanHostOffer] = useState<LanRoomOffer | null>(null);
  const [lanPeerName, setLanPeerName] = useState<string | null>(null);
  const [lanUnavailable, setLanUnavailable] = useState(false);
  const [radarAnim] = useState(() => new Animated.Value(0.85));

  // Online Room
  const [onlineRoom, setOnlineRoom] = useState<ArenaRoomState | null>(null);
  const [creatingOnline, setCreatingOnline] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');

  useEffect(() => {
    if (!visible || !game) {
      lanMultiplayerService.stopAll();
      return;
    }
    const t = setTimeout(() => {
      setTab(initialTab);
      setOnlineRoom(null);
      setLanHostOffer(null);
      setLanPeerName(null);
      setLanOffers([]);
      setLanUnavailable(false);
    }, 0);
    void arenaMultiplayerService.get2PProfiles().then((p) => {
      setP1Name(p.p1Name);
      setP2Name(p.p2Name);
    });
    return () => clearTimeout(t);
  }, [visible, game, initialTab]);

  useEffect(() => {
    if (!lanScanning && !lanHostOffer) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(radarAnim, { toValue: 1.22, duration: 750, useNativeDriver: true }),
        Animated.timing(radarAnim, { toValue: 0.85, duration: 750, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [lanScanning, lanHostOffer, radarAnim]);

  const handleClose = () => {
    setLanScanning(false);
    setLanOffers([]);
    setLanHostOffer(null);
    setLanPeerName(null);
    setOnlineRoom(null);
    lanMultiplayerService.stopAll();
    onClose();
  };

  if (!visible || !game) return null;

  const activeSlug = game.slug;
  const displayTitle = cleanGameTitle(game.name);
  const supportsSplit = SPLIT_REFLEX_SLUGS.has(game.slug);
  const iconSrc = resolveArenaIcon(activeSlug);

  const handleHostLan = async () => {
    void Haptics.selectionAsync();
    const seed = randomSeed();
    const offer = await lanMultiplayerService.hostLanRoom(game.slug, seed, 15, (peer) => {
      setLanPeerName(peer);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    });
    if (!offer) {
      setLanUnavailable(true);
      showToast({
        title: 'LAN sockets unavailable on this build',
        message: 'Use the Standalone/Dev APK or switch to Online Room.',
        mood: 'thinking',
      });
      return;
    }
    setLanHostOffer(offer);
    showToast({ title: `Hosting ${offer.roomCode} on Wi-Fi!`, mood: 'happy' });
  };

  const handleScanLan = async () => {
    void Haptics.selectionAsync();
    setLanScanning(true);
    setLanOffers([]);
    setLanUnavailable(false);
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

  const handleCreateOnline = async () => {
    const slugToUse = game.slug;
    setCreatingOnline(true);
    try {
      const created = await arenaMultiplayerService.createRoom(slugToUse);
      setOnlineRoom(created);
      await Clipboard.setStringAsync(created.roomCode).catch(() => {});
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast({
        title: `${displayTitle} room ready!`,
        message: `Code ${created.roomCode} copied for your friend.`,
        mood: 'celebrate',
      });
    } finally {
      setCreatingOnline(false);
    }
  };

  const tabs: { id: LobbyTabId; label: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[] = [
    { id: 'solo', label: 'Solo/AI', icon: 'person-outline' },
    { id: 'local', label: '2P Local', icon: 'people-outline' },
    { id: 'lan', label: 'LAN', icon: 'wifi-outline' },
    { id: 'online', label: 'Online', icon: 'globe-outline' },
  ];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <View style={styles.backdrop}>
        <TouchableOpacity style={styles.dismissArea} activeOpacity={1} onPress={handleClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.header}>
            {iconSrc ? (
              <Image source={iconSrc} style={styles.gameIcon} contentFit="contain" />
            ) : (
              <View style={styles.gameIconFallback}>
                <Ionicons name="game-controller-outline" size={24} color={theme.primary} />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>COZY ARENA LOBBY</Text>
              <Text style={styles.title} numberOfLines={1}>{displayTitle}</Text>
            </View>
            <TouchableOpacity onPress={handleClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={theme.textPrimary} />
            </TouchableOpacity>
          </View>

          {/* 4-Tab Segmented Switcher */}
          <View style={styles.segment}>
            {tabs.map((t) => {
              const active = tab === t.id;
              return (
                <TouchableOpacity
                  key={t.id}
                  style={[styles.segBtn, active && styles.segBtnActive]}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setTab(t.id);
                    setOnlineRoom(null);
                  }}
                >
                  <Ionicons
                    name={t.icon}
                    size={13}
                    color={active ? theme.primaryText : theme.textSecondary}
                  />
                  <Text style={[styles.segText, active && styles.segTextActive]}>
                    {t.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            {/* TAB 1: SOLO & AI */}
            {tab === 'solo' && (
              <>
                <TouchableOpacity
                  style={styles.card}
                  activeOpacity={0.86}
                  onPress={() => {
                    handleClose();
                    onLaunch({ slug: game.slug, mode: 'solo', seed: randomSeed() });
                  }}
                >
                  <View style={[styles.iconCircle, { backgroundColor: hexToRgba('#10B981', 0.16) }]}>
                    <Ionicons name="play" size={18} color="#10B981" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>
                      {game.slug === 'chess-ai' ? 'Play vs Ninja Chess AI' : 'Offline Solo Run'}
                    </Text>
                    <Text style={styles.cardDesc}>
                      {game.slug === 'chess-ai'
                        ? 'Novice 600 to Sensei 1550 · Hints, Undo & Replay'
                        : 'Works completely offline · Earn XP & stars'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
                </TouchableOpacity>

                {game.slug !== 'chess-ai' && (
                  <View style={styles.cardCol}>
                    <View style={styles.cardTopRow}>
                      <View style={[styles.iconCircle, { backgroundColor: hexToRgba('#38BDF8', 0.16) }]}>
                        <MaterialCommunityIcons name="robot-outline" size={20} color="#0284C7" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.cardTitle}>Race vs AI Bot</Text>
                        <Text style={styles.cardDesc}>Same exact seeded puzzle as your opponent</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.pillBtn}
                        onPress={() => {
                          handleClose();
                          onLaunch({
                            slug: game.slug,
                            mode: 'bot',
                            botTier: selectedBot,
                            seed: randomSeed(),
                          });
                        }}
                      >
                        <Text style={styles.pillBtnText}>Start</Text>
                      </TouchableOpacity>
                    </View>
                    <View style={styles.chipRow}>
                      {(Object.keys(BOT_TIERS) as BotTier[]).map((t) => {
                        const active = selectedBot === t;
                        return (
                          <TouchableOpacity
                            key={t}
                            style={[styles.chip, active && styles.chipActive]}
                            onPress={() => setSelectedBot(t)}
                          >
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                              {BOT_TIERS[t].label.replace(' Bot', '')}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                )}
              </>
            )}

            {/* TAB 2: 2P SAME PHONE */}
            {tab === 'local' && (
              <View style={styles.cardCol}>
                <Text style={styles.cardTitle}>
                  {supportsSplit ? '180° Split-Screen Duel' : 'Pass & Play (Same Device)'}
                </Text>
                <Text style={styles.cardDesc}>
                  {supportsSplit
                    ? 'Head-to-head on opposite halves of one screen — zero internet needed.'
                    : 'Take turns on one phone with saved player names & identical puzzle seed.'}
                </Text>
                <View style={styles.inputPair}>
                  <TextInput
                    style={styles.input}
                    value={p1Name}
                    onChangeText={setP1Name}
                    placeholder="Player 1"
                    placeholderTextColor={theme.textMuted}
                  />
                  <TouchableOpacity
                    style={styles.swapBtn}
                    onPress={() => {
                      setP1Name(p2Name);
                      setP2Name(p1Name);
                    }}
                  >
                    <Ionicons name="swap-horizontal" size={16} color={theme.primary} />
                  </TouchableOpacity>
                  <TextInput
                    style={styles.input}
                    value={p2Name}
                    onChangeText={setP2Name}
                    placeholder="Player 2"
                    placeholderTextColor={theme.textMuted}
                  />
                </View>
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={() => {
                    const cleanP1 = p1Name.trim() || 'Player 1';
                    const cleanP2 = p2Name.trim() || 'Player 2';
                    void arenaMultiplayerService.save2PProfiles({
                      p1Name: cleanP1,
                      p2Name: cleanP2,
                      p1Color: '#10B981',
                      p2Color: '#38BDF8',
                    });
                    handleClose();
                    onLaunch({
                      slug: game.slug,
                      mode: supportsSplit ? '2p_split' : '2p_local',
                      seed: randomSeed(),
                      p1Name: cleanP1,
                      p2Name: cleanP2,
                    });
                  }}
                >
                  <Ionicons name="people" size={16} color={theme.primaryText} />
                  <Text style={styles.primaryBtnText}>Start 2P Match</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* TAB 3: LAN / WI-FI */}
            {tab === 'lan' && (
              <View style={styles.cardCol}>
                <View style={styles.radarHeader}>
                  <Animated.View
                    style={[
                      styles.radarCircle,
                      { transform: [{ scale: lanScanning || lanHostOffer ? radarAnim : 1 }] },
                    ]}
                  >
                    <Ionicons name="wifi" size={22} color="#7C3AED" />
                  </Animated.View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>Same Wi-Fi / Hotspot LAN</Text>
                    <Text style={styles.cardDesc}>
                      Local radar discovery — no internet required.
                    </Text>
                  </View>
                </View>

                {lanUnavailable && (
                  <View style={styles.warnBox}>
                    <Ionicons name="information-circle-outline" size={16} color="#D97706" />
                    <Text style={styles.warnText}>
                      LAN sockets need the standalone/dev APK. You can play right away using Online Room or 2P Local.
                    </Text>
                  </View>
                )}

                {lanHostOffer ? (
                  <View style={styles.lanActiveBox}>
                    <Text style={styles.lanCode}>{lanHostOffer.roomCode}</Text>
                    <Text style={styles.cardDesc}>
                      {lanPeerName
                        ? `${lanPeerName} joined your Wi-Fi room!`
                        : 'Waiting for a nearby friend to tap Scan…'}
                    </Text>
                    <TouchableOpacity
                      style={styles.primaryBtn}
                      onPress={() => {
                        lanMultiplayerService.sendPacket({
                          type: 'START',
                          senderName: lanHostOffer.hostName,
                          payload: { seed: lanHostOffer.seed, level: lanHostOffer.level },
                        });
                        handleClose();
                        onLaunch({
                          slug: game.slug,
                          mode: 'lan',
                          seed: lanHostOffer.seed,
                          lanOffer: lanHostOffer,
                          isLanHost: true,
                        });
                      }}
                    >
                      <Text style={styles.primaryBtnText}>Start LAN Match</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={styles.chipRow}>
                    <TouchableOpacity style={styles.lanBtn} onPress={() => void handleHostLan()}>
                      <Ionicons name="radio-outline" size={15} color={theme.textPrimary} />
                      <Text style={styles.lanBtnText}>Host Wi-Fi</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.lanBtn} onPress={() => void handleScanLan()}>
                      {lanScanning ? (
                        <ActivityIndicator size="small" color={theme.primary} />
                      ) : (
                        <>
                          <Ionicons name="search-outline" size={15} color={theme.textPrimary} />
                          <Text style={styles.lanBtnText}>Scan Nearby</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                )}

                {lanOffers.map((offer) => (
                  <TouchableOpacity
                    key={offer.roomCode}
                    style={styles.offerRow}
                    onPress={() => {
                      const ok = lanMultiplayerService.connectToLanRoom(offer);
                      if (ok) {
                        handleClose();
                        onLaunch({
                          slug: offer.gameSlug || game.slug,
                          mode: 'lan',
                          seed: offer.seed,
                          lanOffer: offer,
                          isLanHost: false,
                        });
                      }
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{offer.hostName}</Text>
                      <Text style={styles.cardDesc}>{offer.roomCode} · Tap to join</Text>
                    </View>
                    <Text style={styles.joinLink}>Join →</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* TAB 4: ONLINE ROOM */}
            {tab === 'online' && (
              <View style={styles.cardCol}>
                {onlineRoom ? (
                  <View style={styles.qrBox}>
                    <View style={styles.qrFrame}>
                      <QrCodeMatrix
                        value={arenaMultiplayerService.buildRoomQrPayload(onlineRoom)}
                        size={148}
                      />
                    </View>
                    <Text style={styles.lanCode}>{onlineRoom.roomCode}</Text>
                    <Text style={[styles.cardDesc, { textAlign: 'center' }]}>
                      {onlineRoom.onlineSynced ? 'Live synced room' : 'Offline room fallback'} · Share code or scan QR
                    </Text>
                    <TouchableOpacity
                      style={styles.primaryBtn}
                      onPress={() => {
                        const r = onlineRoom;
                        handleClose();
                        onCreateOnlineRoom(r.gameSlug, r);
                      }}
                    >
                      <Text style={styles.primaryBtnText}>Enter Waiting Lobby</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <>
                    <Text style={styles.cardTitle}>Online {displayTitle} Room</Text>
                    <Text style={styles.cardDesc}>
                      Create a private room for {displayTitle}, share the code or QR, and play live with your friend.
                    </Text>
                    <TouchableOpacity
                      style={styles.primaryBtn}
                      disabled={creatingOnline}
                      onPress={() => void handleCreateOnline()}
                    >
                      {creatingOnline ? (
                        <ActivityIndicator size="small" color={theme.primaryText} />
                      ) : (
                        <>
                          <Ionicons name="add-circle-outline" size={18} color={theme.primaryText} />
                          <Text style={styles.primaryBtnText}>
                            Create {displayTitle} Room &amp; QR
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>

                    <View style={styles.joinRow}>
                      <TextInput
                        style={[styles.input, { flex: 1 }]}
                        value={joinCodeInput}
                        onChangeText={setJoinCodeInput}
                        placeholder="Enter 6-char room code"
                        placeholderTextColor={theme.textMuted}
                        autoCapitalize="characters"
                      />
                      <TouchableOpacity
                        style={[styles.pillBtn, !joinCodeInput.trim() && { opacity: 0.45 }]}
                        disabled={!joinCodeInput.trim()}
                        onPress={() => {
                          const code = joinCodeInput.trim();
                          setJoinCodeInput('');
                          handleClose();
                          onJoinOnlineRoom?.(code, game.slug);
                        }}
                      >
                        <Text style={styles.pillBtnText}>Join</Text>
                      </TouchableOpacity>
                      {onOpenQrScanner && (
                        <TouchableOpacity
                          style={styles.qrIconBtn}
                          onPress={() => {
                            handleClose();
                            onOpenQrScanner();
                          }}
                        >
                          <Ionicons name="qr-code-outline" size={18} color={theme.primary} />
                        </TouchableOpacity>
                      )}
                    </View>
                  </>
                )}
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.48)', justifyContent: 'flex-end' },
    dismissArea: { flex: 1 },
    sheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 16,
      paddingTop: 10,
      paddingBottom: 28,
      maxHeight: '84%',
      gap: 12,
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.cardBorder,
    },
    header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    gameIcon: { width: 44, height: 44 },
    gameIconFallback: {
      width: 44,
      height: 44,
      borderRadius: 14,
      backgroundColor: theme.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    kicker: { fontSize: 9.5, fontWeight: '800', color: theme.primary, letterSpacing: 1.2 },
    title: { fontSize: 19, fontWeight: '900', color: theme.textPrimary },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    segment: {
      flexDirection: 'row',
      padding: 4,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 4,
    },
    segBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      paddingVertical: 8,
      borderRadius: 999,
    },
    segBtnActive: { backgroundColor: theme.primary },
    segText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary },
    segTextActive: { color: theme.primaryText, fontWeight: '800' },
    body: { gap: 10, paddingBottom: 8 },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 14,
    },
    cardCol: {
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 14,
      gap: 10,
    },
    cardTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    iconCircle: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cardTitle: { fontSize: 14, fontWeight: '800', color: theme.textPrimary },
    cardDesc: { fontSize: 11.5, color: theme.textSecondary, marginTop: 2 },
    chipRow: { flexDirection: 'row', gap: 8 },
    gamePickerRow: { gap: 6, paddingVertical: 2 },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    chipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
    chipText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary },
    chipTextActive: { color: theme.primaryText, fontWeight: '800' },
    pillBtn: {
      backgroundColor: theme.primary,
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pillBtnText: { color: theme.primaryText, fontSize: 12, fontWeight: '900' },
    primaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      backgroundColor: theme.primary,
      borderRadius: 999,
      paddingVertical: 13,
      width: '100%',
    },
    primaryBtnText: { color: theme.primaryText, fontSize: 13.5, fontWeight: '900' },
    inputPair: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    input: {
      flex: 1,
      height: 40,
      backgroundColor: theme.surface,
      borderRadius: 12,
      paddingHorizontal: 12,
      color: theme.textPrimary,
      fontSize: 12.5,
      fontWeight: '700',
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    swapBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radarHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    radarCircle: {
      width: 46,
      height: 46,
      borderRadius: 23,
      backgroundColor: hexToRgba('#7C3AED', 0.14),
      borderWidth: 1.5,
      borderColor: hexToRgba('#7C3AED', 0.35),
      alignItems: 'center',
      justifyContent: 'center',
    },
    warnBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: 10,
      borderRadius: 12,
      backgroundColor: hexToRgba('#F59E0B', 0.12),
      borderWidth: 1,
      borderColor: hexToRgba('#F59E0B', 0.3),
    },
    warnText: { flex: 1, fontSize: 11, fontWeight: '600', color: theme.textSecondary, lineHeight: 15 },
    lanBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 11,
      borderRadius: 14,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    lanBtnText: { fontSize: 12.5, fontWeight: '800', color: theme.textPrimary },
    lanActiveBox: { alignItems: 'center', gap: 8, paddingTop: 4 },
    lanCode: {
      fontSize: 22,
      fontWeight: '900',
      letterSpacing: 2.5,
      color: theme.textPrimary,
    },
    offerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 12,
      borderRadius: 14,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    joinLink: { fontSize: 12.5, fontWeight: '900', color: theme.primary },
    miniLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: theme.textMuted },
    qrBox: { alignItems: 'center', gap: 10, paddingTop: 4 },
    qrFrame: { backgroundColor: '#FFFFFF', padding: 10, borderRadius: 16 },
    joinRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
    qrIconBtn: {
      width: 40,
      height: 40,
      borderRadius: 12,
      backgroundColor: theme.primarySoft,
      borderWidth: 1,
      borderColor: hexToRgba(theme.primary, 0.3),
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
