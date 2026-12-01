import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { GameHUD } from './GameHUD';
import { GameResultsModal } from './GameResultsModal';
import { arenaEngine } from '../../services/games/arena-engine';
import { mulberry32, seededShuffle } from '../../services/games/seeded-rng';

interface SudokuGameProps {
  onBack: () => void;
  gridSize?: 9 | 6;
  seed?: number;
  playerLabel?: string;
  onMatchFinish?: (score: number, durationSeconds: number) => void;
}

function generateSeededSudoku(size: 9 | 6, seed: number) {
  const rng = mulberry32(seed);
  const boxRows = size === 9 ? 3 : 2;
  const boxCols = 3;

  // Base valid Latin Sudoku pattern + seeded row/col/band/digit permutations
  const pattern = (r: number, c: number) =>
    (boxCols * (r % boxRows) + Math.floor(r / boxRows) + c) % size;

  const rBands = seededShuffle(
    Array.from({ length: size / boxRows }, (_, i) => i),
    rng
  );
  const rows: number[] = [];
  for (const b of rBands) {
    const inner = seededShuffle(
      Array.from({ length: boxRows }, (_, i) => b * boxRows + i),
      rng
    );
    rows.push(...inner);
  }

  const cBands = seededShuffle(
    Array.from({ length: size / boxCols }, (_, i) => i),
    rng
  );
  const cols: number[] = [];
  for (const b of cBands) {
    const inner = seededShuffle(
      Array.from({ length: boxCols }, (_, i) => b * boxCols + i),
      rng
    );
    cols.push(...inner);
  }

  const nums = seededShuffle(
    Array.from({ length: size }, (_, i) => i + 1),
    rng
  );

  const solution: number[][] = rows.map((r) => cols.map((c) => nums[pattern(r, c)]));
  const givensCount = size === 9 ? 38 : 18;
  const allCells = seededShuffle(
    Array.from({ length: size * size }, (_, i) => i),
    rng
  );
  const keepSet = new Set(allCells.slice(0, givensCount));

  const puzzle = solution.map((row, r) =>
    row.map((val, c) => (keepSet.has(r * size + c) ? val : 0))
  );

  return { puzzle, solution };
}

export function SudokuGame({
  onBack,
  gridSize = 9,
  seed = 104729,
  playerLabel,
  onMatchFinish,
}: SudokuGameProps) {
  const { puzzle, solution } = useMemo(() => generateSeededSudoku(gridSize, seed), [gridSize, seed]);

  const [board, setBoard] = useState<number[][]>(() => puzzle.map((r) => [...r]));
  const [notesMode, setNotesMode] = useState(false);
  const [notes, setNotes] = useState<Record<string, number[]>>({});
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const [hintsLeft, setHintsLeft] = useState(2);
  const [elapsed, setElapsed] = useState(0);
  const [finished, setFinished] = useState(false);
  const [resultsData, setResultsData] = useState({
    score: 0,
    stars: 3,
    coins: 0,
    xp: 0,
    duration: 0,
  });

  useEffect(() => {
    if (finished) return;
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [finished]);

  const finishGame = useCallback(
    async (won: boolean) => {
      if (finished) return;
      setFinished(true);
      const finalScore = won ? Math.max(250, 1200 - elapsed * 2 - mistakes * 100) : 120;
      if (onMatchFinish) {
        onMatchFinish(finalScore, elapsed);
        return;
      }
      const stars = won ? (mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1) : 1;
      const res = await arenaEngine.recordScore(
        gridSize === 9 ? 'sudoku' : 'mini-sudoku',
        finalScore,
        stars,
        'medium',
        elapsed
      );
      setResultsData({
        score: finalScore,
        stars,
        coins: res.coinsEarned,
        xp: res.xpEarned,
        duration: elapsed,
      });
    },
    [finished, elapsed, mistakes, onMatchFinish, gridSize]
  );

  const handleNumberInput = (num: number) => {
    if (!selected || finished) return;
    const [r, c] = selected;
    if (puzzle[r][c] !== 0) return;

    if (notesMode) {
      const key = `${r}-${c}`;
      setNotes((prev) => {
        const cur = prev[key] || [];
        const next = cur.includes(num) ? cur.filter((x) => x !== num) : [...cur, num];
        return { ...prev, [key]: next };
      });
      return;
    }

    const isCorrect = solution[r][c] === num;
    const nextBoard = board.map((row, ri) =>
      row.map((val, ci) => (ri === r && ci === c ? num : val))
    );
    setBoard(nextBoard);

    if (!isCorrect) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      const nextMistakes = mistakes + 1;
      setMistakes(nextMistakes);
      if (nextMistakes >= 4) {
        void finishGame(false);
      }
    } else {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const solved = nextBoard.every((row, ri) =>
        row.every((val, ci) => val === solution[ri][ci])
      );
      if (solved) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        void finishGame(true);
      }
    }
  };

  const handleHint = () => {
    if (hintsLeft <= 0 || finished) return;
    for (let r = 0; r < gridSize; r++) {
      for (let c = 0; c < gridSize; c++) {
        if (board[r][c] !== solution[r][c]) {
          const next = board.map((row, ri) =>
            row.map((v, ci) => (ri === r && ci === c ? solution[r][c] : v))
          );
          setBoard(next);
          setSelected([r, c]);
          setHintsLeft((h) => h - 1);
          return;
        }
      }
    }
  };

  const boxRows = gridSize === 9 ? 3 : 2;
  const boxCols = 3;

  return (
    <View style={styles.container}>
      <GameHUD
        score={Math.max(0, 1200 - elapsed * 2 - mistakes * 100)}
        timeLeft={elapsed}
        combo={mistakes}
        title={playerLabel ? `${playerLabel} · Mistakes: ${mistakes}/4` : `Sudoku · Mistakes: ${mistakes}/4`}
      />

      <View style={styles.boardWrap}>
        {board.map((row, r) => (
          <View key={r} style={styles.row}>
            {row.map((val, c) => {
              const isGiven = puzzle[r][c] !== 0;
              const isSel = selected?.[0] === r && selected?.[1] === c;
              const isRelated =
                selected && (selected[0] === r || selected[1] === c);
              const isWrong = val !== 0 && val !== solution[r][c];
              const cellNotes = notes[`${r}-${c}`] || [];
              const thickRight = (c + 1) % boxCols === 0 && c < gridSize - 1;
              const thickBottom = (r + 1) % boxRows === 0 && r < gridSize - 1;

              return (
                <TouchableOpacity
                  key={c}
                  activeOpacity={0.8}
                  onPress={() => setSelected([r, c])}
                  style={[
                    styles.cell,
                    gridSize === 6 && styles.cell6,
                    isRelated && styles.cellRelated,
                    isSel && styles.cellSelected,
                    thickRight && styles.thickRight,
                    thickBottom && styles.thickBottom,
                  ]}
                >
                  {val !== 0 ? (
                    <Text
                      style={[
                        styles.cellText,
                        gridSize === 6 && { fontSize: 20 },
                        isGiven && styles.givenText,
                        isWrong && styles.wrongText,
                      ]}
                    >
                      {val}
                    </Text>
                  ) : cellNotes.length > 0 ? (
                    <Text style={styles.noteText} numberOfLines={2}>
                      {cellNotes.join(' ')}
                    </Text>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>

      <View style={styles.toolsRow}>
        <TouchableOpacity
          style={[styles.toolBtn, notesMode && styles.toolBtnActive]}
          onPress={() => setNotesMode((n) => !n)}
        >
          <Ionicons name="pencil" size={16} color={notesMode ? '#070A11' : '#38BDF8'} />
          <Text style={[styles.toolText, notesMode && { color: '#070A11' }]}>
            Notes {notesMode ? 'ON' : 'OFF'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.toolBtn} onPress={handleHint}>
          <Ionicons name="bulb-outline" size={16} color="#F59E0B" />
          <Text style={styles.toolText}>Hint ({hintsLeft})</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.toolBtn}
          onPress={() => {
            if (!selected) return;
            const [r, c] = selected;
            if (puzzle[r][c] !== 0) return;
            setBoard((b) => b.map((row, ri) => row.map((v, ci) => (ri === r && ci === c ? 0 : v))));
          }}
        >
          <Ionicons name="backspace-outline" size={16} color="#94A3B8" />
          <Text style={styles.toolText}>Clear</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.numPad}>
        {Array.from({ length: gridSize }, (_, i) => i + 1).map((n) => (
          <TouchableOpacity
            key={n}
            style={styles.numBtn}
            onPress={() => handleNumberInput(n)}
          >
            <Text style={styles.numBtnText}>{n}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {!onMatchFinish ? (
        <GameResultsModal
          visible={finished}
          title={gridSize === 9 ? 'Sudoku Classic 9×9' : 'Mini Sudoku 6×6'}
          score={resultsData.score}
          stars={resultsData.stars}
          coinsEarned={resultsData.coins}
          xpEarned={resultsData.xp}
          durationSeconds={resultsData.duration}
          onPlayAgain={() => {
            setBoard(puzzle.map((r) => [...r]));
            setMistakes(0);
            setElapsed(0);
            setFinished(false);
          }}
          onExit={onBack}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 14, paddingBottom: 16 },
  boardWrap: {
    alignSelf: 'center',
    backgroundColor: '#0F1829',
    borderWidth: 2,
    borderColor: '#38BDF8',
    borderRadius: 8,
    overflow: 'hidden',
    marginVertical: 10,
  },
  row: { flexDirection: 'row' },
  cell: {
    width: 37,
    height: 37,
    borderWidth: 0.5,
    borderColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cell6: { width: 52, height: 52 },
  cellRelated: { backgroundColor: 'rgba(56,189,248,0.08)' },
  cellSelected: { backgroundColor: 'rgba(0,230,153,0.24)' },
  thickRight: { borderRightWidth: 2, borderRightColor: '#38BDF8' },
  thickBottom: { borderBottomWidth: 2, borderBottomColor: '#38BDF8' },
  cellText: { color: '#38BDF8', fontSize: 17, fontWeight: '800' },
  givenText: { color: '#F8FAFC' },
  wrongText: { color: '#EF4444' },
  noteText: { color: '#94A3B8', fontSize: 9, textAlign: 'center' },
  toolsRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  toolBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#0F1829',
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  toolBtnActive: { backgroundColor: '#00E699', borderColor: '#00E699' },
  toolText: { color: '#E2E8F0', fontSize: 12, fontWeight: '800' },
  numPad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
    justifyContent: 'center',
  },
  numBtn: {
    width: 36,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  numBtnText: { color: '#F8FAFC', fontSize: 18, fontWeight: '900' },
});
