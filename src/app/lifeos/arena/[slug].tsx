import React, { useState } from 'react';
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
import { arenaMultiplayerService } from '../../../services/games/arena-multiplayer-service';

export default function GamePlayerScreen() {
  const { handleSmartBack } = useNinjaBack({ fallbackRoute: '/lifeos/arena' });
  const { slug, seed: seedParam, mode: modeParam, roomId, roomCode } =
    useLocalSearchParams<{
      slug: string;
      seed?: string;
      mode?: string;
      roomId?: string;
      roomCode?: string;
    }>();

  const parsedSeed = seedParam && !Number.isNaN(Number(seedParam)) ? Number(seedParam) : undefined;
  const playMode = modeParam === '2p_local' || modeParam === 'room' ? modeParam : 'solo';

  // 2-Player Pass-and-Play state
  const [duelTurn, setDuelTurn] = useState<'p1' | 'handoff' | 'p2' | 'results'>('p1');
  const [p1Result, setP1Result] = useState<{ score: number; duration: number } | null>(null);
  const [p2Result, setP2Result] = useState<{ score: number; duration: number } | null>(null);
  const [roomSubmitted, setRoomSubmitted] = useState<{
    score: number;
    duration: number;
    onlineSynced: boolean;
  } | null>(null);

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
    const key = `${slug}-${playMode}-${duelTurn}-${parsedSeed ?? 'default'}`;
    switch (slug) {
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
        return <QueensGame onBack={handleSmartBack} />;
      case 'tango':
        return <TangoGame onBack={handleSmartBack} />;
      case 'mindsnap':
        return <MindSnapGame onBack={handleSmartBack} />;
      case 'math-blitz':
        return <MathBlitzGame onBack={handleSmartBack} />;
      case 'chess-tactics':
        return <ChessTacticsGame onBack={handleSmartBack} />;
      default:
        return <SudokuGame onBack={handleSmartBack} />;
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

      <View style={styles.content}>
        {playMode === '2p_local' && duelTurn === 'handoff' ? (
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
