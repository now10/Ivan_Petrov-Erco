import React, { useState, useCallback, useEffect, useRef } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  Platform,
  Animated,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { COLORS } from "@/constants/colors";

const GRID = 8;

const PIECES = [
  { shape: [[1, 1], [1, 1]], color: COLORS.cyan, name: "SQ2" },
  { shape: [[1, 1, 1]], color: COLORS.purple, name: "L3H" },
  { shape: [[1], [1], [1]], color: COLORS.pink, name: "L3V" },
  { shape: [[1, 1, 1, 1]], color: COLORS.orange, name: "L4H" },
  { shape: [[1], [1], [1], [1]], color: "#FFD700", name: "L4V" },
  { shape: [[1, 1, 1], [1, 0, 0]], color: COLORS.green, name: "LR" },
  { shape: [[1, 1, 1], [0, 0, 1]], color: "#00BFFF", name: "LL" },
  { shape: [[1, 0], [1, 1]], color: "#FF6B9D", name: "S1" },
  { shape: [[0, 1], [1, 1]], color: "#B388FF", name: "S2" },
  { shape: [[1, 1], [1, 0]], color: "#00E676", name: "Z1" },
  { shape: [[1, 1, 1], [0, 1, 0]], color: COLORS.yellow, name: "T3" },
  { shape: [[1]], color: COLORS.cyan, name: "SQ1" },
  { shape: [[1, 1], [0, 1], [0, 1]], color: COLORS.orange, name: "J3" },
  { shape: [[1, 1, 1], [1, 0, 0], [1, 0, 0]], color: COLORS.pink, name: "L3C" },
];

type Grid = (string | null)[][];

function emptyGrid(): Grid {
  return Array(GRID).fill(null).map(() => Array(GRID).fill(null));
}

function randomPiece() {
  return PIECES[Math.floor(Math.random() * PIECES.length)];
}

function canPlace(grid: Grid, piece: typeof PIECES[0], row: number, col: number) {
  for (let r = 0; r < piece.shape.length; r++) {
    for (let c = 0; c < piece.shape[r].length; c++) {
      if (!piece.shape[r][c]) continue;
      const nr = row + r;
      const nc = col + c;
      if (nr >= GRID || nc >= GRID || nr < 0 || nc < 0) return false;
      if (grid[nr][nc]) return false;
    }
  }
  return true;
}

function placePiece(grid: Grid, piece: typeof PIECES[0], row: number, col: number): Grid {
  const newGrid = grid.map(r => [...r]);
  for (let r = 0; r < piece.shape.length; r++) {
    for (let c = 0; c < piece.shape[r].length; c++) {
      if (piece.shape[r][c]) {
        newGrid[row + r][col + c] = piece.color;
      }
    }
  }
  return newGrid;
}

function clearLines(grid: Grid): { newGrid: Grid; linesCleared: number } {
  let newGrid = grid.map(r => [...r]);
  let linesCleared = 0;

  const fullRows: number[] = [];
  for (let r = 0; r < GRID; r++) {
    if (newGrid[r].every(cell => cell !== null)) fullRows.push(r);
  }
  for (const r of fullRows) {
    newGrid[r] = Array(GRID).fill(null);
    linesCleared++;
  }

  const fullCols: number[] = [];
  for (let c = 0; c < GRID; c++) {
    if (newGrid.every(row => row[c] !== null)) fullCols.push(c);
  }
  for (const c of fullCols) {
    for (let r = 0; r < GRID; r++) newGrid[r][c] = null;
    linesCleared++;
  }

  return { newGrid, linesCleared };
}

function hasAnyMove(grid: Grid, pieces: typeof PIECES) {
  for (const piece of pieces) {
    if (!piece) continue;
    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        if (canPlace(grid, piece, r, c)) return true;
      }
    }
  }
  return false;
}

export default function BlockBlastScreen() {
  const insets = useSafeAreaInsets();
  const [grid, setGrid] = useState<Grid>(emptyGrid);
  const [pieces, setPieces] = useState(() => [randomPiece(), randomPiece(), randomPiece()]);
  const [selected, setSelected] = useState<number | null>(null);
  const [preview, setPreview] = useState<{ r: number; c: number } | null>(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [combo, setCombo] = useState(0);
  const scoreAnim = useRef(new Animated.Value(1)).current;
  const [flashCells, setFlashCells] = useState<Set<string>>(new Set());

  useEffect(() => {
    AsyncStorage.getItem("blockblast_best").then(v => v && setBest(parseInt(v)));
  }, []);

  const animateScore = () => {
    Animated.sequence([
      Animated.timing(scoreAnim, { toValue: 1.3, duration: 120, useNativeDriver: true }),
      Animated.timing(scoreAnim, { toValue: 1, duration: 120, useNativeDriver: true }),
    ]).start();
  };

  const handleCellPress = useCallback((row: number, col: number) => {
    if (selected === null || gameOver) return;
    const piece = pieces[selected];
    if (!piece) return;
    if (!canPlace(grid, piece, row, col)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    let newGrid = placePiece(grid, piece, row, col);
    const { newGrid: clearedGrid, linesCleared } = clearLines(newGrid);

    if (linesCleared > 0) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const flashSet = new Set<string>();
      for (let r = 0; r < GRID; r++) {
        if (clearedGrid[r].every(c => c === null) && newGrid[r].some(c => c !== null)) {
          for (let c = 0; c < GRID; c++) flashSet.add(`${r},${c}`);
        }
      }
      setFlashCells(flashSet);
      setTimeout(() => setFlashCells(new Set()), 400);
    }

    const newCombo = linesCleared > 0 ? combo + 1 : 0;
    setCombo(newCombo);

    const pts = linesCleared > 0
      ? linesCleared * 100 * (newCombo > 1 ? newCombo : 1)
      : piece.shape.flat().filter(Boolean).length * 5;
    const newScore = score + pts;
    setScore(newScore);
    animateScore();

    if (newScore > best) {
      setBest(newScore);
      AsyncStorage.setItem("blockblast_best", String(newScore));
    }

    const newPieces = pieces.map((p, i) => i === selected ? null : p) as (typeof PIECES[0] | null)[];
    const allNull = newPieces.every(p => p === null);
    const finalPieces = allNull
      ? [randomPiece(), randomPiece(), randomPiece()]
      : newPieces;

    setGrid(clearedGrid);
    setPieces(finalPieces as typeof PIECES);
    setSelected(null);
    setPreview(null);

    if (!hasAnyMove(clearedGrid, finalPieces.filter(Boolean) as typeof PIECES)) {
      setGameOver(true);
    }
  }, [selected, pieces, grid, score, best, combo]);

  const resetGame = () => {
    setGrid(emptyGrid());
    setPieces([randomPiece(), randomPiece(), randomPiece()]);
    setSelected(null);
    setPreview(null);
    setScore(0);
    setGameOver(false);
    setCombo(0);
  };

  const selectedPiece = selected !== null ? pieces[selected] : null;

  return (
    <View style={[styles.container, { paddingTop: Platform.OS === "web" ? 67 : insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={COLORS.orange} />
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>BLOCK BLAST</Text>
          <Text style={[styles.headerSub, { color: COLORS.orange }]}>PUZZLE</Text>
        </View>
        <View style={styles.scoreArea}>
          <Animated.Text style={[styles.scoreValue, { transform: [{ scale: scoreAnim }] }]}>
            {score}
          </Animated.Text>
          <Text style={styles.bestText}>BEST: {best}</Text>
        </View>
      </View>

      {combo > 1 && (
        <View style={styles.comboBanner}>
          <Text style={styles.comboText}>🔥 COMBO x{combo}!</Text>
        </View>
      )}

      <View style={styles.gridWrapper}>
        <View style={styles.gridContainer}>
          {grid.map((row, r) => (
            <View key={r} style={styles.gridRow}>
              {row.map((cell, c) => {
                const isFlash = flashCells.has(`${r},${c}`);
                const isPreview = selectedPiece && preview &&
                  canPlace(grid, selectedPiece, preview.r, preview.c) &&
                  r >= preview.r && r < preview.r + selectedPiece.shape.length &&
                  c >= preview.c && c < preview.c + selectedPiece.shape[0]?.length &&
                  selectedPiece.shape[r - preview.r]?.[c - preview.c];

                return (
                  <Pressable
                    key={c}
                    onPress={() => handleCellPress(r, c)}
                    onPressIn={() => selected !== null && setPreview({ r, c })}
                    style={[
                      styles.cell,
                      cell && { backgroundColor: cell, borderColor: cell + "80" },
                      !cell && { backgroundColor: COLORS.surface, borderColor: COLORS.border },
                      !!(isPreview && selectedPiece) && { backgroundColor: selectedPiece!.color + "60", borderColor: selectedPiece!.color },
                      isFlash && { backgroundColor: "#FFFFFF" },
                    ]}
                  >
                    {cell && <View style={[styles.cellInner, { backgroundColor: cell + "40" }]} />}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      </View>

      {gameOver && (
        <View style={styles.gameOverOverlay}>
          <Text style={styles.gameOverTitle}>GAME OVER</Text>
          <Text style={styles.gameOverScore}>Score: {score}</Text>
          <Pressable onPress={resetGame} style={styles.restartBtn}>
            <Text style={styles.restartBtnText}>PLAY AGAIN</Text>
          </Pressable>
        </View>
      )}

      <View style={[styles.pieceSelector, { paddingBottom: Platform.OS === "web" ? 34 : insets.bottom + 8 }]}>
        <Text style={styles.pieceSelectorLabel}>
          {selected !== null ? `PIECE ${selected + 1} SELECTED — TAP GRID` : "TAP A PIECE TO SELECT"}
        </Text>
        <View style={styles.piecesRow}>
          {pieces.map((piece, i) => (
            <Pressable
              key={i}
              onPress={() => {
                if (!piece || gameOver) return;
                setSelected(i === selected ? null : i);
                setPreview(null);
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              }}
              style={[
                styles.pieceCard,
                selected === i && { borderColor: piece?.color ?? COLORS.cyan, backgroundColor: (piece?.color ?? COLORS.cyan) + "15" },
                !piece && { opacity: 0.2 },
              ]}
            >
              {piece && (
                <View style={styles.pieceGrid}>
                  {piece.shape.map((row, r) => (
                    <View key={r} style={styles.pieceRow}>
                      {row.map((cell, c) => (
                        <View
                          key={c}
                          style={[
                            styles.pieceCell,
                            cell
                              ? { backgroundColor: piece.color, borderColor: piece.color + "80" }
                              : { backgroundColor: "transparent", borderColor: "transparent" },
                          ]}
                        />
                      ))}
                    </View>
                  ))}
                </View>
              )}
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  headerCenter: { flex: 1, alignItems: "center" },
  headerTitle: { fontSize: 16, fontFamily: "Inter_700Bold", color: COLORS.text, letterSpacing: 3 },
  headerSub: { fontSize: 10, fontFamily: "Inter_700Bold", letterSpacing: 4 },
  scoreArea: { width: 80, alignItems: "flex-end" },
  scoreValue: { fontSize: 22, fontFamily: "Inter_700Bold", color: COLORS.orange },
  bestText: { fontSize: 9, fontFamily: "Inter_700Bold", color: COLORS.textMuted, letterSpacing: 1 },
  comboBanner: {
    backgroundColor: "#FF6B0020",
    paddingVertical: 6,
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: COLORS.orange + "40",
  },
  comboText: { fontSize: 14, fontFamily: "Inter_700Bold", color: COLORS.orange, letterSpacing: 2 },
  gridWrapper: { flex: 1, alignItems: "center", justifyContent: "center", padding: 12 },
  gridContainer: { gap: 2 },
  gridRow: { flexDirection: "row", gap: 2 },
  cell: {
    width: 38,
    height: 38,
    borderRadius: 5,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  cellInner: { position: "absolute", top: 2, left: 2, right: 2, bottom: 2, borderRadius: 3 },
  gameOverOverlay: {
    position: "absolute",
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(5,5,16,0.9)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 100,
    gap: 16,
  },
  gameOverTitle: { fontSize: 36, fontFamily: "Inter_700Bold", color: COLORS.red, letterSpacing: 4 },
  gameOverScore: { fontSize: 20, fontFamily: "Inter_600SemiBold", color: COLORS.text },
  restartBtn: { backgroundColor: COLORS.orange, paddingHorizontal: 32, paddingVertical: 14, borderRadius: 100 },
  restartBtnText: { fontSize: 14, fontFamily: "Inter_700Bold", color: COLORS.bg, letterSpacing: 2 },
  pieceSelector: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 10,
  },
  pieceSelectorLabel: { fontSize: 10, fontFamily: "Inter_700Bold", color: COLORS.textMuted, letterSpacing: 2, textAlign: "center" },
  piecesRow: { flexDirection: "row", gap: 12, justifyContent: "center" },
  pieceCard: {
    flex: 1,
    maxWidth: 110,
    minHeight: 80,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: "center",
    justifyContent: "center",
    padding: 8,
  },
  pieceGrid: { gap: 2 },
  pieceRow: { flexDirection: "row", gap: 2 },
  pieceCell: { width: 18, height: 18, borderRadius: 3, borderWidth: 1 },
});
