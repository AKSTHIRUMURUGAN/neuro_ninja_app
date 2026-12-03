import React, { useState, useEffect } from 'react';
import { View, StyleSheet, TouchableOpacity, Text } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useNinjaBack } from '../../../hooks/use-ninja-back';
import { QueensGame } from '../../../components/arena/QueensGame';
import { TangoGame } from '../../../components/arena/TangoGame';
import { MindSnapGame } from '../../../components/arena/MindSnapGame';
import { MathBlitzGame } from '../../../components/arena/MathBlitzGame';
import { ChessTacticsGame } from '../../../components/arena/ChessTacticsGame';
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

export default function GamePlayerScreen() {
  const { handleSmartBack } = useNinjaBack({ fallbackRoute: '/lifeos/arena' });
  const { slug, seed: seedParam, mode: modeParam, roomId, roomCode, botTier } =
    useLocalSearchParams<{
      slug: string;
      seed?: string;
      mode?: string;
      roomId?: string;
      roomCode?: string;
      botTier?: string;
    }>();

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

  const botState = useBotOpponent(playMode === 'bot' ? activeBotTier || 'club' : undefined, playMode === 'bot' && !botResult);

  useEffect(() => {
    if (playMode !== 'lan') return;
    const unsub = lanMultiplayerService.onPacket((pkt) => {
      if (pkt.type === 'FINISH' && pkt.payload) {
        setLanPeerResult({ name: pkt.senderName, score: Number(pkt.payload.score || 0) });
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
      if (active && next) setRemoteRoom(next);
    };
    void poll();
    const iv = setInterval(() => { void poll(); }, 1500);
    return () => {
      active = false;
      clearInterval(iv);
    };
  }, [playMode, roomCode]);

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
        ? 'Player 1'
        : 'Player 2'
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
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={handleSmartBack} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={20} color="#F8FAFC" />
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
        <View style={{ paddingHorizontal: 16, paddingVertical: 8, backgroundColor: '#161B22', borderBottomWidth: 1, borderBottomColor: '#262C36', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: '#38BDF8', fontSize: 12, fontWeight: '800' }}>
            🤖 {botState.config.label} ({botState.config.elo})
          </Text>
          <Text style={{ color: '#F0F6FC', fontSize: 12, fontWeight: '800' }}>
            {botState.botProgress}% · {botState.botScore} pts
          </Text>
        </View>
      )}

      {playMode === 'room' && remoteRoom && (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 8, backgroundColor: '#111827', borderBottomWidth: 1, borderBottomColor: '#1E293B' }}>
          <Text style={{ color: '#94A3B8', fontSize: 12, fontWeight: '700' }}>
            {remoteRoom.players.map((p) => `${p.name}: ${p.score}`).join('  vs  ')}
          </Text>
          {remoteRoom.status === 'waiting' && roomCode && (
            <TouchableOpacity
              onPress={() => void arenaMultiplayerService.startRoom(roomCode).then((r) => r && setRemoteRoom(r))}
              style={{ backgroundColor: '#10B981', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 }}
            >
              <Text style={{ color: '#052E16', fontWeight: '900', fontSize: 11 }}>Start Match</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      <View style={styles.content}>
        {playMode === 'bot' && botResult ? (
          <View style={styles.centerCard}>
            <Text style={styles.bigEmoji}>{botResult.playerScore >= botResult.botScore ? '🏆' : '🤖'}</Text>
            <Text style={styles.cardTitle}>
              {botResult.playerScore >= botResult.botScore ? 'You Beat the Bot!' : `${botState.config?.label ?? 'Bot'} Wins!`}
            </Text>
            <Text style={styles.cardSub}>
              You: {botResult.playerScore} pts ({botResult.duration}s){'\n'}
              {botState.config?.label ?? 'Bot'}: {botResult.botScore} pts
            </Text>
            <TouchableOpacity style={styles.primaryBtn} onPress={handleSmartBack}>
              <Text style={styles.primaryBtnText}>Back to Arena</Text>
            </TouchableOpacity>
          </View>
        ) : playMode === 'lan' && lanLocalResult ? (
          <View style={styles.centerCard}>
            <Text style={styles.bigEmoji}>📡</Text>
            <Text style={styles.cardTitle}>LAN Match Finished!</Text>
            <Text style={styles.cardSub}>
              Your Score: {lanLocalResult.score} pts ({lanLocalResult.duration}s){'\n'}
              {lanPeerResult ? `${lanPeerResult.name}: ${lanPeerResult.score} pts` : 'Waiting for LAN opponent to finish...'}
            </Text>
            <TouchableOpacity style={styles.primaryBtn} onPress={handleSmartBack}>
              <Text style={styles.primaryBtnText}>Back to Arena</Text>
            </TouchableOpacity>
          </View>
        ) : playMode === 'room' && remoteRoom?.status === 'completed' ? (
          <View style={styles.centerCard}>
            <Text style={styles.bigEmoji}>🏆</Text>
            <Text style={styles.cardTitle}>Room Match Complete!</Text>
            <Text style={styles.cardSub}>
              {remoteRoom.players
                .slice()
                .sort((a, b) => b.score - a.score)
                .map((p, idx) => `${idx === 0 ? '👑 ' : ''}${p.name}: ${p.score} pts`)
                .join('\n')}
            </Text>
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => {
                if (roomCode) {
                  void arenaMultiplayerService.rematchRoom(roomCode).then((r) => {
                    if (r) {
                      setRemoteRoom(r);
                      setRoomSubmitted(null);
                    }
                  });
                }
              }}
            >
              <Text style={styles.primaryBtnText}>Rematch</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: '#1E293B', marginTop: 8 }]} onPress={handleSmartBack}>
              <Text style={[styles.primaryBtnText, { color: '#E2E8F0' }]}>Back to Arena</Text>
            </TouchableOpacity>
          </View>
        ) : playMode === '2p_local' && duelTurn === 'handoff' ? (
          <View style={styles.centerCard}>
            <Text style={styles.bigEmoji}>🤝</Text>
            <Text style={styles.cardTitle}>Player 1 Finished!</Text>
            <Text style={styles.cardSub}>
              Score: {p1Result?.score ?? 0} · Time: {p1Result?.duration ?? 0}s
            </Text>
            <Text style={styles.cardDesc}>
              Hand the phone to Player 2 to play the exact same seeded board!
            </Text>
            <TouchableOpacity style={styles.primaryBtn} onPress={() => setDuelTurn('p2')}>
              <Text style={styles.primaryBtnText}>Start Player 2 Turn</Text>
            </TouchableOpacity>
          </View>
        ) : playMode === '2p_local' && duelTurn === 'results' ? (
          <View style={styles.centerCard}>
            <Text style={styles.bigEmoji}>🏆</Text>
            <Text style={styles.cardTitle}>
              {(p1Result?.score ?? 0) === (p2Result?.score ?? 0)
                ? 'Draw Match!'
                : (p1Result?.score ?? 0) > (p2Result?.score ?? 0)
                  ? 'Player 1 Wins!'
                  : 'Player 2 Wins!'}
            </Text>
            <Text style={styles.cardSub}>
              Player 1: {p1Result?.score ?? 0} pts ({p1Result?.duration ?? 0}s){'\n'}
              Player 2: {p2Result?.score ?? 0} pts ({p2Result?.duration ?? 0}s)
            </Text>
            <TouchableOpacity style={styles.primaryBtn} onPress={handleSmartBack}>
              <Text style={styles.primaryBtnText}>Back to Arena</Text>
            </TouchableOpacity>
          </View>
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
                ? 'Synced with online room leaderboard!'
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
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#070A11' },
  header: {
    paddingTop: 52,
    paddingHorizontal: 20,
    paddingBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#070A11',
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#0E1523',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleText: { color: '#F8FAFC', fontSize: 16, fontWeight: '800' },
  content: { flex: 1 },
  centerCard: {
    margin: 24,
    padding: 24,
    borderRadius: 16,
    backgroundColor: '#0E1523',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
    alignItems: 'center',
    gap: 10,
  },
  bigEmoji: { fontSize: 44 },
  cardTitle: { color: '#F8FAFC', fontSize: 22, fontWeight: '800' },
  cardSub: {
    color: '#10B981',
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    lineHeight: 22,
  },
  cardDesc: { color: '#94A3B8', fontSize: 13, textAlign: 'center', lineHeight: 19 },
  primaryBtn: {
    marginTop: 10,
    backgroundColor: '#10B981',
    paddingHorizontal: 24,
    paddingVertical: 13,
    borderRadius: 12,
  },
  primaryBtnText: { color: '#06120E', fontSize: 14, fontWeight: '800' },
});
