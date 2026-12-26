import React, { useState, useEffect, useRef } from 'react';
import { LifeOSMascotChatFab } from '../../../components/lifeos/LifeOSMascotChatFab';
import { View, StyleSheet, TouchableOpacity, Text, ActivityIndicator } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useNinjaBack } from '../../../hooks/use-ninja-back';
import { ArenaWaitingLobby } from '../../../components/arena/ArenaWaitingLobby';
import { ArenaVersusBar } from '../../../components/arena/ArenaVersusBar';
import { EmojiReactionBar, type FloatingEmojiItem } from '../../../components/arena/EmojiReactionBar';
import { VersusResultsModal } from '../../../components/arena/VersusResultsModal';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { QueensGame } from '../../../components/arena/QueensGame';
import { TangoGame } from '../../../components/arena/TangoGame';
import { MindSnapGame } from '../../../components/arena/MindSnapGame';
import { MathBlitzGame } from '../../../components/arena/MathBlitzGame';
import { ChessTacticsGame } from '../../../components/arena/ChessTacticsGame';
import { ChessEngineMatch } from '../../../components/dojo/chess-engine-match';
import { SudokuGame } from '../../../components/arena/SudokuGame';
import { Tile1024Game } from '../../../components/arena/Tile1024Game';
import { MemoryMatrixGame } from '../../../components/arena/MemoryMatrixGame';
import { CodebreakerGame } from '../../../components/arena/CodebreakerGame';
import { SplitMathDuelGame } from '../../../components/arena/SplitMathDuelGame';
import { WordleGame } from '../../../components/arena/WordleGame';
import { MinesweeperGame } from '../../../components/arena/MinesweeperGame';
import { Connect4Game } from '../../../components/arena/Connect4Game';
import { DotsAndBoxesGame } from '../../../components/arena/DotsAndBoxesGame';
import { DualNBackGame } from '../../../components/arena/DualNBackGame';
import { Sliding15Game } from '../../../components/arena/Sliding15Game';
import { ReactionTestGame } from '../../../components/arena/ReactionTestGame';
import { MemoryMatchGame } from '../../../components/arena/MemoryMatchGame';
import { PinpointGame } from '../../../components/arena/PinpointGame';
import {
  CrossMathArenaGame,
  ZipArenaGame,
  WendArenaGame,
  SchulteArenaGame,
  UniversalArenaDrill,
} from '../../../components/arena/SeededArenaGames';
import {
  PatchesArenaGame,
  LogicGridArenaGame,
  KenKenArenaGame,
} from '../../../components/arena/InteractivePuzzleGames';
import {
  PatternBuilderArenaGame,
  OddOneOutArenaGame,
  FlashAnzanArenaGame,
} from '../../../components/arena/VisualDrillGames';
import { SplitReflexDuelGame } from '../../../components/arena/SplitReflexDuelGame';
import { resolveMobileSlug } from '../../../services/games/arena-engine';
import { arenaMultiplayerService, type ArenaRoomState } from '../../../services/games/arena-multiplayer-service';
import { useBotOpponent, type BotTier } from '../../../services/games/bot-opponent-engine';
import { lanMultiplayerService } from '../../../services/games/lan-multiplayer-service';
import type { NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

export default function GamePlayerScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { handleSmartBack } = useNinjaBack({ fallbackRoute: '/lifeos/arena' });
  const { slug, seed: seedParam, mode: modeParam, roomId, roomCode, botTier, p1Name: p1Param, p2Name: p2Param } =
    useLocalSearchParams<{
      slug: string;
      seed?: string;
      mode?: string;
      roomId?: string;
      roomCode?: string;
      botTier?: string;
      p1Name?: string;
      p2Name?: string;
    }>();

  const p1Name = p1Param?.trim() || 'Player 1';
  const p2Name = p2Param?.trim() || 'Player 2';

  const parsedSeed = seedParam && !Number.isNaN(Number(seedParam)) ? Number(seedParam) : undefined;
  const playMode =
    modeParam === '2p_local' ||
    modeParam === '2p_split' ||
    modeParam === 'bot' ||
    modeParam === 'lan' ||
    modeParam === 'room'
      ? modeParam
      : 'solo';
  const activeBotTier = (botTier === 'rookie' || botTier === 'club' || botTier === 'master' || botTier === 'sensei'
    ? botTier
    : undefined) as BotTier | undefined;

  // 2-Player Pass-and-Play state
  const [duelTurn, setDuelTurn] = useState<'p1' | 'handoff' | 'p2' | 'results'>('p1');
  const [p1Result, setP1Result] = useState<{ score: number; duration: number } | null>(null);
  const [p2Result, setP2Result] = useState<{ score: number; duration: number } | null>(null);
  const [roomSubmitted, setRoomSubmitted] = useState<{
    score: number;
    duration: number;
    onlineSynced: boolean;
  } | null>(null);
  const [remoteRoom, setRemoteRoom] = useState<ArenaRoomState | null>(null);
  const [botResult, setBotResult] = useState<{ playerScore: number; botScore: number; duration: number } | null>(null);
  const [lanPeerResult, setLanPeerResult] = useState<{ name: string; score: number } | null>(null);
  const [lanLocalResult, setLanLocalResult] = useState<{ score: number; duration: number } | null>(null);
  const [peekP1Score, setPeekP1Score] = useState(false);
  const [syncTimeLeftSec, setSyncTimeLeftSec] = useState<number | null>(null);
  const [floatingEmojis, setFloatingEmojis] = useState<FloatingEmojiItem[]>([]);
  const [localReady, setLocalReady] = useState(true);
  const [localChatMsgs, setLocalChatMsgs] = useState<
    { id: string; senderId: string; senderName: string; text: string; ts: number; isQuick?: boolean }[]
  >([]);
  const roomStartedFallbackMsRef = useRef<number | null>(null);
  const seenEmojiIdsRef = useRef<Set<string>>(new Set());

  const botState = useBotOpponent(playMode === 'bot' ? activeBotTier || 'club' : undefined, playMode === 'bot' && !botResult);

  useEffect(() => {
    if (playMode !== 'lan') return;
    const unsub = lanMultiplayerService.onPacket((pkt) => {
      if (pkt.type === 'FINISH' && pkt.payload) {
        setLanPeerResult({ name: pkt.senderName, score: Number(pkt.payload.score || 0) });
      } else if (pkt.type === 'CHAT' && pkt.payload?.text) {
        setLocalChatMsgs((prev) => [
          ...prev.slice(-19),
          {
            id: `lmsg_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            senderId: pkt.senderName,
            senderName: pkt.senderName,
            text: String(pkt.payload?.text),
            ts: Date.now(),
            isQuick: Boolean(pkt.payload?.isQuick),
          },
        ]);
      } else if (pkt.type === 'EMOJI' && pkt.payload?.emoji) {
        const id = `lan_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
        setFloatingEmojis((prev) => [
          ...prev.slice(-3),
          { id, emoji: String(pkt.payload?.emoji), senderName: pkt.senderName },
        ]);
      }
    });
    return () => {
      unsub();
      lanMultiplayerService.stopAll();
    };
  }, [playMode]);

  useEffect(() => {
    if (playMode !== 'room' || !roomCode) return;
    let active = true;
    const poll = async () => {
      const next = await arenaMultiplayerService.fetchRoom(roomCode);
      if (!active || !next) return;
      setRemoteRoom(next);
      if (next.status === 'in_progress' && !roomStartedFallbackMsRef.current) {
        roomStartedFallbackMsRef.current = next.matchStartedAtMs ?? Date.now();
      }
      if (next.emojiReactions && next.emojiReactions.length > 0) {
        const fresh = next.emojiReactions.filter(
          (r) => !seenEmojiIdsRef.current.has(r.id) && r.senderId !== next.localPlayerId
        );
        if (fresh.length > 0) {
          fresh.forEach((r) => seenEmojiIdsRef.current.add(r.id));
          setFloatingEmojis((prev) => [
            ...prev.slice(-3),
            ...fresh.map((r) => ({ id: r.id, emoji: r.emoji, senderName: r.senderName })),
          ]);
        }
      }
    };
    void poll();
    const iv = setInterval(() => { void poll(); }, 1500);
    return () => {
      active = false;
      clearInterval(iv);
    };
  }, [playMode, roomCode]);

  // Simultaneous synchronized countdown for Online Room
  useEffect(() => {
    if (playMode !== 'room' || remoteRoom?.status !== 'in_progress') {
      return;
    }
    const startMs = remoteRoom.matchStartedAtMs ?? roomStartedFallbackMsRef.current ?? Date.now();
    const durationMs = remoteRoom.matchDurationMs ?? 90_000;
    const endsAt = startMs + durationMs;

    const tick = () => {
      const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setSyncTimeLeftSec(left);
      if (left === 0 && !roomSubmitted && roomId) {
        const localPlayer = remoteRoom.players.find((p) => p.userId === remoteRoom.localPlayerId);
        void arenaMultiplayerService
          .submitRoomScore(roomId, localPlayer?.score ?? 0, Math.round(durationMs / 1000))
          .then((remote) => {
            setRoomSubmitted({
              score: localPlayer?.score ?? 0,
              duration: Math.round(durationMs / 1000),
              onlineSynced: Boolean(remote),
            });
          });
      }
    };
    tick();
    const iv = setInterval(tick, 500);
    return () => clearInterval(iv);
  }, [playMode, remoteRoom?.status, remoteRoom?.matchStartedAtMs, remoteRoom?.matchDurationMs, remoteRoom?.players, remoteRoom?.localPlayerId, roomSubmitted, roomId]);

  const localSlot = remoteRoom?.players.findIndex((p) => p.userId === remoteRoom.localPlayerId) ?? 0;
  const effectiveSeed = remoteRoom?.seed ?? parsedSeed;
  const handleTurnMove = roomCode
    ? (payload: Record<string, unknown>) => {
        void arenaMultiplayerService.submitTurnMove(roomCode, payload).then((next) => {
          if (next) setRemoteRoom(next);
        });
      }
    : undefined;

  const handleMatchFinish =
    playMode === '2p_local'
      ? (score: number, duration: number) => {
          if (duelTurn === 'p1') {
            setP1Result({ score, duration });
            setDuelTurn('handoff');
          } else if (duelTurn === 'p2') {
            setP2Result({ score, duration });
            setDuelTurn('results');
          }
        }
      : playMode === 'bot'
        ? (score: number, duration: number) => {
            setBotResult({ playerScore: score, botScore: botState.botScore, duration });
          }
        : playMode === 'lan'
          ? (score: number, duration: number) => {
              setLanLocalResult({ score, duration });
              lanMultiplayerService.sendPacket({
                type: 'FINISH',
                senderName: 'Player',
                payload: { score, duration },
              });
            }
          : playMode === 'room' && roomId
            ? (score: number, duration: number) => {
                void arenaMultiplayerService.submitRoomScore(roomId, score, duration).then((remote) => {
                  setRoomSubmitted({ score, duration, onlineSynced: Boolean(remote) });
                });
              }
            : undefined;

  const playerLabel =
    playMode === '2p_local'
      ? duelTurn === 'p1'
        ? p1Name
        : p2Name
      : playMode === 'room' && roomCode
        ? `Room ${roomCode}`
        : undefined;

  const renderGame = () => {
    const resolved = resolveMobileSlug(slug || 'sudoku');
    const key = `${resolved}-${playMode}-${duelTurn}-${parsedSeed ?? 'default'}`;
    if (playMode === '2p_split') {
      return <SplitReflexDuelGame key={key} slug={resolved} seed={parsedSeed} onBack={handleSmartBack} />;
    }
    switch (resolved) {
      case 'sudoku':
        return (
          <SudokuGame
            key={key}
            gridSize={9}
            seed={parsedSeed}
            playerLabel={playerLabel}
            onMatchFinish={handleMatchFinish}
            onBack={handleSmartBack}
          />
        );
      case 'mini-sudoku':
        return (
          <SudokuGame
            key={key}
            gridSize={6}
            seed={parsedSeed}
            playerLabel={playerLabel}
            onMatchFinish={handleMatchFinish}
            onBack={handleSmartBack}
          />
        );
      case 'tile-1024':
        return (
          <Tile1024Game
            key={key}
            seed={parsedSeed}
            playerLabel={playerLabel}
            onMatchFinish={handleMatchFinish}
            onBack={handleSmartBack}
          />
        );
      case 'memory-grid':
        return (
          <MemoryMatrixGame
            key={key}
            seed={parsedSeed}
            playerLabel={playerLabel}
            onMatchFinish={handleMatchFinish}
            onBack={handleSmartBack}
          />
        );
      case 'codebreaker':
        return (
          <CodebreakerGame
            key={key}
            seed={parsedSeed}
            playerLabel={playerLabel}
            onMatchFinish={handleMatchFinish}
            onBack={handleSmartBack}
          />
        );
      case 'dual-math':
        return <SplitMathDuelGame seed={parsedSeed} onBack={handleSmartBack} />;
      case 'queens':
        return (
          <QueensGame
            key={key}
            seed={parsedSeed}
            playerLabel={playerLabel}
            onMatchFinish={handleMatchFinish}
            onBack={handleSmartBack}
          />
        );
      case 'tango':
        return (
          <TangoGame
            key={key}
            seed={parsedSeed}
            playerLabel={playerLabel}
            onMatchFinish={handleMatchFinish}
            onBack={handleSmartBack}
          />
        );
      case 'mindsnap':
        return <MindSnapGame key={key} onBack={handleSmartBack} />;
      case 'math-blitz':
        return <MathBlitzGame key={key} onBack={handleSmartBack} />;
      case 'chess-tactics':
        return <ChessTacticsGame key={key} onBack={handleSmartBack} />;
      case 'chess-ai':
        return (
          <View style={{ flex: 1 }}>
            <ChessEngineMatch
              key={key}
              onGameOver={(winner) => {
                handleMatchFinish?.(
                  winner === 'player' ? 500 : winner === 'draw' ? 250 : 100,
                  120
                );
              }}
            />
          </View>
        );
      case 'reaction-test':
        return <ReactionTestGame key={key} playerLabel={playerLabel} onMatchFinish={handleMatchFinish} onBack={handleSmartBack} />;
      case 'memory-match':
        return <MemoryMatchGame key={key} seed={parsedSeed} playerLabel={playerLabel} onMatchFinish={handleMatchFinish} onBack={handleSmartBack} />;
      case 'pinpoint':
        return <PinpointGame key={key} seed={parsedSeed} playerLabel={playerLabel} onMatchFinish={handleMatchFinish} onBack={handleSmartBack} />;
      case 'cross-math':
        return <CrossMathArenaGame key={key} seed={parsedSeed} playerLabel={playerLabel} onMatchFinish={handleMatchFinish} onBack={handleSmartBack} />;
      case 'zip':
        return <ZipArenaGame key={key} seed={parsedSeed} playerLabel={playerLabel} onMatchFinish={handleMatchFinish} onBack={handleSmartBack} />;
      case 'wend':
      case 'crossclimb':
        return <WendArenaGame key={key} slug={resolved} seed={parsedSeed} playerLabel={playerLabel} onMatchFinish={handleMatchFinish} onBack={handleSmartBack} />;
      case 'schulte-grid':
        return <SchulteArenaGame key={key} seed={parsedSeed} playerLabel={playerLabel} onMatchFinish={handleMatchFinish} onBack={handleSmartBack} />;
      case 'wordle':
        return <WordleGame key={key} seed={parsedSeed} playerLabel={playerLabel} onMatchFinish={handleMatchFinish} onBack={handleSmartBack} />;
      case 'minesweeper':
        return <MinesweeperGame key={key} seed={parsedSeed} playerLabel={playerLabel} onMatchFinish={handleMatchFinish} onBack={handleSmartBack} />;
      case 'connect-4':
        return (
          <Connect4Game
            key={key}
            playerLabel={playerLabel}
            p1Name={p1Name}
            p2Name={p2Name}
            remoteBoard={playMode === 'room' ? (remoteRoom?.boardState as any) : undefined}
            localPlayerSlot={localSlot >= 0 ? localSlot : 0}
            onTurnMove={handleTurnMove}
            onBack={handleSmartBack}
          />
        );
      case 'dots-and-boxes':
        return (
          <DotsAndBoxesGame
            key={key}
            playerLabel={playerLabel}
            p1Name={p1Name}
            p2Name={p2Name}
            remoteBoard={playMode === 'room' ? (remoteRoom?.boardState as any) : undefined}
            localPlayerSlot={localSlot >= 0 ? localSlot : 0}
            onTurnMove={handleTurnMove}
            onBack={handleSmartBack}
          />
        );
      case 'dual-n-back':
        return <DualNBackGame key={key} seed={parsedSeed} playerLabel={playerLabel} onMatchFinish={handleMatchFinish} onBack={handleSmartBack} />;
      case 'sliding-15':
        return <Sliding15Game key={key} seed={parsedSeed} playerLabel={playerLabel} onMatchFinish={handleMatchFinish} onBack={handleSmartBack} />;
      case 'pattern-builder':
        return <PatternBuilderArenaGame key={key} seed={parsedSeed} playerLabel={playerLabel} onMatchFinish={handleMatchFinish} onBack={handleSmartBack} />;
      case 'odd-one-out':
        return <OddOneOutArenaGame key={key} seed={parsedSeed} playerLabel={playerLabel} onMatchFinish={handleMatchFinish} onBack={handleSmartBack} />;
      case 'flash-anzan':
        return <FlashAnzanArenaGame key={key} seed={parsedSeed} playerLabel={playerLabel} onMatchFinish={handleMatchFinish} onBack={handleSmartBack} />;
      case 'patches':
        return <PatchesArenaGame key={key} seed={parsedSeed} playerLabel={playerLabel} onMatchFinish={handleMatchFinish} onBack={handleSmartBack} />;
      case 'logic-grid':
        return <LogicGridArenaGame key={key} seed={parsedSeed} playerLabel={playerLabel} onMatchFinish={handleMatchFinish} onBack={handleSmartBack} />;
      case 'kenken':
        return <KenKenArenaGame key={key} seed={parsedSeed} playerLabel={playerLabel} onMatchFinish={handleMatchFinish} onBack={handleSmartBack} />;
      default:
        return <UniversalArenaDrill key={key} slug={resolved} seed={parsedSeed} playerLabel={playerLabel} onMatchFinish={handleMatchFinish} onBack={handleSmartBack} />;
    }
  };

  return (
    <View style={styles.container}>
      <CozyScreenBackdrop moduleColor={theme.moduleColors?.focus} />
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={handleSmartBack} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.titleText}>
          {playMode === '2p_local'
            ? '2P Pass & Play Duel'
            : playMode === 'room'
              ? `Room ${roomCode || 'Challenge'}`
              : 'Match Arena'}
        </Text>
        <View style={{ width: 38 }} />
      </View>

      {playMode === 'bot' && botState.config && !botResult && (
        <ArenaVersusBar
          leftName="You"
          leftScore={0}
          leftColor="#10B981"
          leftActive
          rightName={botState.config.label}
          rightScore={botState.botScore}
          rightColor="#38BDF8"
          statusLabel={`${botState.botProgress}%`}
        />
      )}

      {playMode === '2p_local' && duelTurn !== 'results' && (
        <ArenaVersusBar
          leftName={p1Name}
          leftScore={p1Result?.score ?? 0}
          leftColor="#10B981"
          leftActive={duelTurn === 'p1'}
          rightName={p2Name}
          rightScore={p2Result?.score ?? 0}
          rightColor="#38BDF8"
          rightActive={duelTurn === 'p2'}
          statusLabel={duelTurn === 'handoff' ? 'HANDOFF' : 'PASS & PLAY'}
        />
      )}

      {playMode === 'room' && remoteRoom && remoteRoom.status === 'in_progress' && (
        <ArenaVersusBar
          leftName={remoteRoom.players[0]?.name || 'Host'}
          leftScore={remoteRoom.players[0]?.score ?? 0}
          leftColor="#10B981"
          leftActive
          rightName={remoteRoom.players[1]?.name || 'Opponent'}
          rightScore={remoteRoom.players[1]?.score ?? 0}
          rightColor="#38BDF8"
          rightActive={Boolean(remoteRoom.players[1])}
          syncTimeLeftSec={syncTimeLeftSec}
        />
      )}

      <View style={styles.content}>
        {playMode === 'room' && !remoteRoom ? (
          <View style={styles.centerCard}>
            <ActivityIndicator size="large" color="#10B981" />
            <Text style={styles.cardTitle}>Connecting to Room...</Text>
            <Text style={styles.cardDesc}>Joining {roomCode || 'lobby'}...</Text>
          </View>
        ) : playMode === 'room' && remoteRoom?.status === 'waiting' ? (
          <ArenaWaitingLobby
            room={remoteRoom}
            gameTitle={resolveMobileSlug(slug || 'sudoku').toUpperCase()}
            qrPayload={arenaMultiplayerService.buildRoomQrPayload(remoteRoom)}
            transport={remoteRoom.onlineSynced ? 'online' : 'offline_local'}
            chatMessages={[...(remoteRoom.chatMessages ?? []), ...localChatMsgs].slice(-12)}
            localReady={localReady}
            onToggleReady={() => {
              const next = !localReady;
              setLocalReady(next);
              if (roomCode) {
                void arenaMultiplayerService.setPlayerReady(roomCode, next).then((r) => {
                  if (r) setRemoteRoom(r);
                });
              }
            }}
            onSendChat={(text, isQuick) => {
              setLocalChatMsgs((prev) => [
                ...prev.slice(-19),
                {
                  id: `me_${Date.now()}`,
                  senderId: remoteRoom.localPlayerId ?? 'me',
                  senderName: 'You',
                  text,
                  ts: Date.now(),
                  isQuick,
                },
              ]);
              if (roomCode) {
                void arenaMultiplayerService.sendChatMessage(roomCode, text, isQuick);
              }
            }}
            onSendEmoji={(emoji) => {
              setFloatingEmojis((prev) => [
                ...prev.slice(-3),
                { id: `me_${Date.now()}`, emoji, senderName: 'You' },
              ]);
              if (roomCode) {
                void arenaMultiplayerService.sendEmojiReaction(roomCode, emoji);
              }
            }}
            onStartMatch={() => {
              if (roomCode) {
                void arenaMultiplayerService.startRoom(roomCode, 90_000).then((r) => {
                  if (r) setRemoteRoom(r);
                });
              }
            }}
            onLeave={handleSmartBack}
          />
        ) : playMode === 'bot' && botResult ? (
          <VersusResultsModal
            visible
            gameTitle={resolveMobileSlug(slug || 'sudoku').toUpperCase()}
            leftPlayer={{ name: 'You', score: botResult.playerScore, durationSeconds: botResult.duration, color: '#10B981', isLocal: true }}
            rightPlayer={{ name: botState.config?.label ?? 'Bot', score: botResult.botScore, color: '#38BDF8' }}
            onRematch={() => setBotResult(null)}
            onExit={handleSmartBack}
          />
        ) : playMode === 'lan' && lanLocalResult ? (
          <VersusResultsModal
            visible
            gameTitle={resolveMobileSlug(slug || 'sudoku').toUpperCase()}
            leftPlayer={{ name: 'You', score: lanLocalResult.score, durationSeconds: lanLocalResult.duration, color: '#10B981', isLocal: true }}
            rightPlayer={{ name: lanPeerResult?.name ?? 'LAN Opponent', score: lanPeerResult?.score ?? 0, color: '#38BDF8' }}
            onExit={handleSmartBack}
          />
        ) : playMode === 'room' && remoteRoom?.status === 'completed' ? (
          <VersusResultsModal
            visible
            gameTitle={resolveMobileSlug(slug || 'sudoku').toUpperCase()}
            leftPlayer={{
              name: remoteRoom.players[0]?.name || 'Player 1',
              score: remoteRoom.players[0]?.score ?? 0,
              durationSeconds: remoteRoom.players[0]?.durationSeconds,
              color: '#10B981',
              isLocal: remoteRoom.players[0]?.userId === remoteRoom.localPlayerId,
            }}
            rightPlayer={{
              name: remoteRoom.players[1]?.name || 'Player 2',
              score: remoteRoom.players[1]?.score ?? 0,
              durationSeconds: remoteRoom.players[1]?.durationSeconds,
              color: '#38BDF8',
              isLocal: remoteRoom.players[1]?.userId === remoteRoom.localPlayerId,
            }}
            onRematch={() => {
              if (roomCode) {
                void arenaMultiplayerService.rematchRoom(roomCode).then((r) => {
                  if (r) {
                    setRemoteRoom(r);
                    setRoomSubmitted(null);
                    roomStartedFallbackMsRef.current = null;
                    setSyncTimeLeftSec(null);
                  }
                });
              }
            }}
            onExit={handleSmartBack}
          />
        ) : playMode === '2p_local' && duelTurn === 'handoff' ? (
          <View style={styles.centerCard}>
            <Text style={styles.bigEmoji}>🤝</Text>
            <Text style={styles.cardTitle}>{p1Name} Finished!</Text>
            <TouchableOpacity
              onPress={() => setPeekP1Score((v) => !v)}
              style={{ paddingHorizontal: 14, paddingVertical: 6, borderRadius: 10, backgroundColor: '#1E293B' }}
            >
              <Text style={{ color: '#38BDF8', fontSize: 12.5, fontWeight: '800' }}>
                {peekP1Score
                  ? `Target Score: ${p1Result?.score ?? 0} pts (${p1Result?.duration ?? 0}s)`
                  : `🔒 Score Hidden — Tap to Peek`}
              </Text>
            </TouchableOpacity>
            <Text style={styles.cardDesc}>
              Hand the phone to {p2Name} to play the exact same seeded board!
            </Text>
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => {
                setPeekP1Score(false);
                setDuelTurn('p2');
              }}
            >
              <Text style={styles.primaryBtnText}>I&apos;m {p2Name} — Start Turn!</Text>
            </TouchableOpacity>
          </View>
        ) : playMode === '2p_local' && duelTurn === 'results' ? (
          <VersusResultsModal
            visible
            gameTitle={resolveMobileSlug(slug || 'sudoku').toUpperCase()}
            leftPlayer={{ name: p1Name, score: p1Result?.score ?? 0, durationSeconds: p1Result?.duration, color: '#10B981' }}
            rightPlayer={{ name: p2Name, score: p2Result?.score ?? 0, durationSeconds: p2Result?.duration, color: '#38BDF8' }}
            onRematch={() => {
              setP1Result(null);
              setP2Result(null);
              setDuelTurn('p1');
            }}
            onExit={handleSmartBack}
          />
        ) : roomSubmitted ? (
          <View style={styles.centerCard}>
            <Text style={styles.bigEmoji}>⚔️</Text>
            <Text style={styles.cardTitle}>Room Score Locked!</Text>
            <Text style={styles.cardSub}>
              Room: {roomCode || roomId} · Seed #{parsedSeed}{'\n'}
              Your Score: {roomSubmitted.score} pts ({roomSubmitted.duration}s)
            </Text>
            <Text style={styles.cardDesc}>
              {roomSubmitted.onlineSynced
                ? 'Waiting for opponent to finish — results podium will appear automatically!'
                : 'Compare this score & time with your friend on the same seeded board!'}
            </Text>
            <TouchableOpacity style={styles.primaryBtn} onPress={handleSmartBack}>
              <Text style={styles.primaryBtnText}>Back to Arena</Text>
            </TouchableOpacity>
          </View>
        ) : (
          renderGame()
        )}
      </View>

      {(playMode === 'room' || playMode === 'lan') &&
        remoteRoom?.status !== 'waiting' &&
        remoteRoom?.status !== 'completed' &&
        !lanLocalResult && (
          <EmojiReactionBar
            incomingReactions={floatingEmojis}
            onSendEmoji={(emoji) => {
              if (playMode === 'room' && roomCode) {
                void arenaMultiplayerService.sendEmojiReaction(roomCode, emoji);
              } else if (playMode === 'lan') {
                lanMultiplayerService.sendPacket({
                  type: 'EMOJI',
                  senderName: 'Opponent',
                  payload: { emoji },
                });
              }
            }}
          />
        )}
      <LifeOSMascotChatFab buddy="padippu" domain="Arena Challenge" />
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg },
  header: {
    paddingTop: 52,
    paddingHorizontal: 20,
    paddingBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.bg,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.glassSurface ?? theme.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleText: { color: theme.textPrimary, fontSize: 16, fontWeight: '800' },
  content: { flex: 1 },
  centerCard: {
    margin: 24,
    padding: 24,
    borderRadius: 24,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
    alignItems: 'center',
    gap: 10,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  bigEmoji: { fontSize: 44 },
  cardTitle: { color: theme.textPrimary, fontSize: 22, fontWeight: '800' },
  cardSub: {
    color: theme.primary,
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    lineHeight: 22,
  },
  cardDesc: { color: theme.textSecondary, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  primaryBtn: {
    marginTop: 10,
    backgroundColor: theme.primary,
    paddingHorizontal: 24,
    paddingVertical: 13,
    borderRadius: 12,
  },
  primaryBtnText: { color: '#06120E', fontSize: 14, fontWeight: '800' },
});
