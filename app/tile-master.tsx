import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Animated,
  Platform,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { COLORS } from "@/constants/colors";

const COLS = 7;
const ROWS = 10;
const TILE_COLORS = [
  { bg: COLORS.red, border: "#FF6B6B", id: "R" },
  { bg: COLORS.cyan, border: "#80FFFF", id: "C" },
  { bg: COLORS.purple, border: "#C77DFF", id: "P" },
  { bg: COLORS.green, border: "#80FF80", id: "G" },
  { bg: COLORS.yellow, border: "#FFFF80", id: "Y" },
  { bg: COLORS.orange, border: "#FFA060", id: "O" },
];

type Tile = { colorId: string; bg: string; border: string } | null;

function randomTile(): Tile {
  const c = TILE_COLORS[Math.floor(Math.random() * TILE_COLORS.length)];
  return { colorId: c.id, bg: c.bg, border: c.border };
}

function generateBoard(): Tile[][] {
  return Array(ROWS).fill(null).map(() =>
    Array(COLS).fill(null).map(() => randomTile())
  );
}

function findGroup(board: Tile[][], r: number, c: number): { r: number; c: number }[] {
  const tile = board[r][c];
  if (!tile) return [];
  const visited = new Set<string>();
  const group: { r: number; c: number }[] = [];
  const queue = [{ r, c }];
  while (queue.length > 0) {
    const { r: cr, c: cc } = queue.shift()!;
    const key = `${cr},${cc}`;
    if (visited.has(key)) continue;
    visited.add(key);
    const t = board[cr][cc];
    if (!t || t.colorId !== tile.colorId) continue;
    group.push({ r: cr, c: cc });
    const neighbors = [
      { r: cr - 1, c: cc }, { r: cr + 1, c: cc },
      { r: cr, c: cc - 1 }, { r: cr, c: cc + 1 },
    ];
    for (const n of neighbors) {
      if (n.r >= 0 && n.r < ROWS && n.c >= 0 && n.c < COLS && !visited.has(`${n.r},${n.c}`)) {
        queue.push(n);
      }
    }
  }
  return group;
}

function applyGravity(board: Tile[][]): Tile[][] {
  const newBoard = board.map(r => [...r]);
  for (let c = 0; c < COLS; c++) {
    const tiles = newBoard.map(row => row[c]).filter(t => t !== null) as Tile[];
    const nulls = Array(ROWS - tiles.length).fill(null);
    const newCol = [...nulls, ...tiles];
    for (let r = 0; r < ROWS; r++) newBoard[r][c] = newCol[r];
  }
  return newBoard;
}

function countNonEmpty(board: Tile[][]): number {
  return board.flat().filter(Boolean).length;
}

export default function TileMasterScreen() {
  const insets = useSafeAreaInsets();
  const [board, setBoard] = useState<Tile[][]>(generateBoard);
  const [highlighted, setHighlighted] = useState<Set<string>>(new Set());
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [moves, setMoves] = useState(30);
  const [gameState, setGameState] = useState<"playing" | "won" | "over">("playing");
  const [lastPts, setLastPts] = useState(0);
  const ptsAnim = useRef(new Animated.Value(0)).current;
  const scoreAnim = useRef(new Animated.Value(1)).current;
  const tileAnims = useRef<Animated.Value[][]>(
    Array(ROWS).fill(null).map(() => Array(COLS).fill(null).map(() => new Animated.Value(1)))
  ).current;

  useEffect(() => {
    AsyncStorage.getItem("tilemaster_best").then(v => v && setBest(parseInt(v)));
  }, []);

  const showPoints = (pts: number) => {
    setLastPts(pts);
    ptsAnim.setValue(1);
    Animated.parallel([
      Animated.timing(ptsAnim, { toValue: 0, duration: 1000, useNativeDriver: true }),
    ]).start();
    Animated.sequence([
      Animated.timing(scoreAnim, { toValue: 1.2, duration: 100, useNativeDriver: true }),
      Animated.timing(scoreAnim, { toValue: 1, duration: 100, useNativeDriver: true }),
    ]).start();
  };

  const handleTilePress = useCallback((r: number, c: number) => {
    if (gameState !== "playing" || !board[r][c]) return;
    const group = findGroup(board, r, c);
    if (group.length < 2) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      setHighlighted(new Set());
      return;
    }
    const groupKey = `${r},${c}`;
    const isHighlighted = highlighted.has(groupKey);
    const groupSet = new Set(group.map(g => `${g.r},${g.c}`));

    if (!isHighlighted || highlighted.size !== groupSet.size || ![...highlighted].every(k => groupSet.has(k))) {
      setHighlighted(groupSet);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      return;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const pts = group.length * group.length * 10;
    const newScore = score + pts;
    setScore(newScore);
    showPoints(pts);

    group.forEach(({ r: gr, c: gc }) => {
      Animated.sequence([
        Animated.timing(tileAnims[gr][gc], { toValue: 1.3, duration: 80, useNativeDriver: true }),
        Animated.timing(tileAnims[gr][gc], { toValue: 0, duration: 120, useNativeDriver: true }),
      ]).start(() => { tileAnims[gr][gc].setValue(1); });
    });

    setTimeout(() => {
      let newBoard = board.map(row => [...row]);
      group.forEach(({ r: gr, c: gc }) => { newBoard[gr][gc] = null; });
      newBoard = applyGravity(newBoard);
      setBoard(newBoard);
      setHighlighted(new Set());

      const remaining = countNonEmpty(newBoard);
      const newMoves = moves - 1;
      setMoves(newMoves);

      if (remaining === 0) {
        setGameState("won");
        const bonus = newMoves * 50;
        const finalScore = newScore + bonus;
        setScore(finalScore);
        if (finalScore > best) {
          setBest(finalScore);
          AsyncStorage.setItem("tilemaster_best", String(finalScore));
        }
      } else if (newMoves <= 0) {
        setGameState("over");
        if (newScore > best) {
          setBest(newScore);
          AsyncStorage.setItem("tilemaster_best", String(newScore));
        }
      }
    }, 200);
  }, [board, highlighted, gameState, score, moves, best, tileAnims]);

  const resetGame = () => {
    setBoard(generateBoard());
    setHighlighted(new Set());
    setScore(0);
    setMoves(30);
    setGameState("playing");
    tileAnims.forEach(row => row.forEach(a => a.setValue(1)));
  };

  const colorCounts = TILE_COLORS.map(tc => ({
    ...tc,
    count: board.flat().filter(t => t?.colorId === tc.id).length,
  }));

  return (
    <View style={[styles.container, { paddingTop: Platform.OS === "web" ? 67 : insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color="#00FF88" />
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>TILE MASTER</Text>
          <Text style={[styles.headerSub, { color: "#00FF88" }]}>MATCH</Text>
        </View>
        <View style={styles.statsBox}>
          <Animated.Text style={[styles.scoreVal, { transform: [{ scale: scoreAnim }] }]}>{score}</Animated.Text>
          <Text style={styles.bestText}>BEST: {best}</Text>
        </View>
      </View>

      <View style={styles.topBar}>
        <View style={styles.movesBox}>
          <Ionicons name="swap-horizontal" size={14} color={moves <= 5 ? COLORS.red : COLORS.textSecondary} />
          <Text style={[styles.movesText, { color: moves <= 5 ? COLORS.red : COLORS.text }]}>{moves}</Text>
          <Text style={styles.movesLabel}>MOVES</Text>
        </View>
        <View style={styles.colorCounts}>
          {colorCounts.filter(c => c.count > 0).map(c => (
            <View key={c.id} style={styles.colorCount}>
              <View style={[styles.colorDot, { backgroundColor: c.bg }]} />
              <Text style={styles.colorCountText}>{c.count}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.hintText}>TAP TWICE TO CLEAR</Text>
      </View>

      <Animated.Text style={[styles.ptsText, { opacity: ptsAnim, transform: [{ translateY: ptsAnim.interpolate({ inputRange: [0, 1], outputRange: [-40, 0] }) }] }]}>
        +{lastPts}
      </Animated.Text>

      <View style={styles.boardContainer}>
        <View style={styles.board}>
          {board.map((row, r) => (
            <View key={r} style={styles.boardRow}>
              {row.map((tile, c) => {
                const key = `${r},${c}`;
                const isHighlighted = highlighted.has(key);
                const anim = tileAnims[r][c];
                return (
                  <Pressable key={c} onPress={() => handleTilePress(r, c)}>
                    <Animated.View
                      style={[
                        styles.tile,
                        tile
                          ? { backgroundColor: tile.bg + "DD", borderColor: tile.border + (isHighlighted ? "FF" : "60") }
                          : { backgroundColor: COLORS.surface + "40", borderColor: "transparent" },
                        isHighlighted && tile && { shadowColor: tile.bg, shadowOpacity: 0.8, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
                        { transform: [{ scale: anim }] },
                      ]}
                    >
                      {tile && isHighlighted && (
                        <View style={styles.tileShine} />
                      )}
                    </Animated.View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      </View>

      {(gameState === "won" || gameState === "over") && (
        <View style={styles.overlay}>
          <Text style={[styles.overlayTitle, { color: gameState === "won" ? "#00FF88" : COLORS.red }]}>
            {gameState === "won" ? "CLEARED!" : "GAME OVER"}
          </Text>
          <Text style={styles.overlayScore}>Score: {score}</Text>
          {gameState === "won" && <Text style={styles.overlayBonus}>+{moves * 50} bonus</Text>}
          <Pressable onPress={resetGame} style={[styles.restartBtn, { backgroundColor: gameState === "won" ? "#00FF88" : COLORS.red }]}>
            <Text style={styles.restartBtnText}>PLAY AGAIN</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const TILE_SIZE = Math.floor((Math.min(360, 400) - 32) / COLS) - 3;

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
  statsBox: { width: 80, alignItems: "flex-end" },
  scoreVal: { fontSize: 22, fontFamily: "Inter_700Bold", color: "#00FF88" },
  bestText: { fontSize: 9, fontFamily: "Inter_700Bold", color: COLORS.textMuted, letterSpacing: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 12,
  },
  movesBox: { flexDirection: "row", alignItems: "center", gap: 4 },
  movesText: { fontSize: 18, fontFamily: "Inter_700Bold" },
  movesLabel: { fontSize: 9, fontFamily: "Inter_700Bold", color: COLORS.textMuted, letterSpacing: 1 },
  colorCounts: { flex: 1, flexDirection: "row", flexWrap: "wrap", gap: 8 },
  colorCount: { flexDirection: "row", alignItems: "center", gap: 3 },
  colorDot: { width: 8, height: 8, borderRadius: 4 },
  colorCountText: { fontSize: 11, fontFamily: "Inter_700Bold", color: COLORS.textSecondary },
  hintText: { fontSize: 9, fontFamily: "Inter_700Bold", color: COLORS.textMuted, letterSpacing: 1 },
  ptsText: {
    position: "absolute",
    top: 120,
    alignSelf: "center",
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    color: "#00FF88",
    zIndex: 50,
  },
  boardContainer: { flex: 1, alignItems: "center", justifyContent: "center", padding: 12 },
  board: { gap: 3 },
  boardRow: { flexDirection: "row", gap: 3 },
  tile: {
    width: TILE_SIZE,
    height: TILE_SIZE,
    borderRadius: 6,
    borderWidth: 1.5,
    overflow: "hidden",
    position: "relative",
  },
  tileShine: {
    position: "absolute",
    top: 2,
    left: 2,
    right: 2,
    height: "40%",
    backgroundColor: "rgba(255,255,255,0.25)",
    borderRadius: 4,
  },
  overlay: {
    position: "absolute",
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(5,5,16,0.92)",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    zIndex: 100,
  },
  overlayTitle: { fontSize: 36, fontFamily: "Inter_700Bold", letterSpacing: 4 },
  overlayScore: { fontSize: 24, fontFamily: "Inter_600SemiBold", color: COLORS.text },
  overlayBonus: { fontSize: 16, fontFamily: "Inter_400Regular", color: COLORS.green },
  restartBtn: { paddingHorizontal: 32, paddingVertical: 14, borderRadius: 100, marginTop: 8 },
  restartBtnText: { fontSize: 14, fontFamily: "Inter_700Bold", color: COLORS.bg, letterSpacing: 2 },
});
