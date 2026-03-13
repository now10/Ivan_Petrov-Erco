import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Animated,
  Platform,
  PanResponder,
  LayoutChangeEvent,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { COLORS } from "@/constants/colors";

const GRID_SIZE = 9;
const DIRECTIONS = [
  { dr: 0, dc: 1 },
  { dr: 1, dc: 0 },
  { dr: 1, dc: 1 },
  { dr: 0, dc: -1 },
];

const WORD_CATEGORIES = [
  {
    name: "SPACE",
    color: COLORS.purple,
    words: ["COMET", "ORBIT", "LUNAR", "NOVA", "STAR", "MARS", "MOON"],
  },
  {
    name: "OCEAN",
    color: COLORS.cyan,
    words: ["CORAL", "SHARK", "WHALE", "TIDAL", "REEF", "WAVE", "DEEP"],
  },
  {
    name: "NEON",
    color: COLORS.pink,
    words: ["LASER", "PIXEL", "GLOW", "FLUX", "BEAM", "PULSE", "RAY"],
  },
];

const ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

interface Cell {
  letter: string;
  wordIds: number[];
}

interface PlacedWord {
  word: string;
  cells: { r: number; c: number }[];
  found: boolean;
}

function generateGrid(words: string[]): { grid: Cell[][]; placed: PlacedWord[] } {
  const grid: Cell[][] = Array(GRID_SIZE)
    .fill(null)
    .map(() =>
      Array(GRID_SIZE)
        .fill(null)
        .map(() => ({ letter: "", wordIds: [] }))
    );
  const placed: PlacedWord[] = [];

  for (const word of words) {
    let success = false;
    for (let attempt = 0; attempt < 100 && !success; attempt++) {
      const dir = DIRECTIONS[Math.floor(Math.random() * DIRECTIONS.length)];
      const maxR = dir.dr === 0 ? GRID_SIZE - 1 : GRID_SIZE - word.length;
      const maxC = dir.dc === 0 ? GRID_SIZE - 1 : dir.dc === 1 ? GRID_SIZE - word.length : word.length - 1;
      if (maxR < 0 || maxC < 0) continue;
      const startR = Math.floor(Math.random() * (maxR + 1));
      const startC = dir.dc === -1
        ? Math.floor(Math.random() * (GRID_SIZE - word.length)) + word.length - 1
        : Math.floor(Math.random() * (maxC + 1));
      const cells: { r: number; c: number }[] = [];
      let canPlace = true;
      for (let i = 0; i < word.length; i++) {
        const r = startR + dir.dr * i;
        const c = startC + dir.dc * i;
        if (r < 0 || r >= GRID_SIZE || c < 0 || c >= GRID_SIZE) { canPlace = false; break; }
        if (grid[r][c].letter !== "" && grid[r][c].letter !== word[i]) { canPlace = false; break; }
        cells.push({ r, c });
      }
      if (canPlace) {
        const wordId = placed.length;
        cells.forEach(({ r, c }, i) => {
          grid[r][c].letter = word[i];
          grid[r][c].wordIds.push(wordId);
        });
        placed.push({ word, cells, found: false });
        success = true;
      }
    }
  }

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (!grid[r][c].letter) {
        grid[r][c].letter = ALPHA[Math.floor(Math.random() * ALPHA.length)];
      }
    }
  }
  return { grid, placed };
}

export default function WordPuzzleScreen() {
  const insets = useSafeAreaInsets();
  const [categoryIndex, setCategoryIndex] = useState(0);
  const category = WORD_CATEGORIES[categoryIndex];
  const [{ grid, placed }, setGame] = useState<{ grid: Cell[][]; placed: PlacedWord[] }>(() =>
    generateGrid(category.words.slice(0, 6))
  );
  const [foundWords, setFoundWords] = useState<boolean[]>([]);
  const [selecting, setSelecting] = useState(false);
  const [selStart, setSelStart] = useState<{ r: number; c: number } | null>(null);
  const [selEnd, setSelEnd] = useState<{ r: number; c: number } | null>(null);
  const [timer, setTimer] = useState(120);
  const [gameState, setGameState] = useState<"playing" | "won" | "lost">("playing");
  const [totalFound, setTotalFound] = useState(0);
  const [wins, setWins] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cellGlowAnims = useRef(
    Array(GRID_SIZE).fill(null).map(() => Array(GRID_SIZE).fill(null).map(() => new Animated.Value(0)))
  ).current;

  const targetWords = category.words.slice(0, 6);

  useEffect(() => {
    AsyncStorage.getItem("puzzle_wins").then(v => v && setWins(parseInt(v)));
  }, []);

  useEffect(() => {
    if (gameState !== "playing") {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    timerRef.current = setInterval(() => {
      setTimer(t => {
        if (t <= 1) {
          setGameState("lost");
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [gameState]);

  const resetGame = useCallback((newCatIndex?: number) => {
    const ci = newCatIndex !== undefined ? newCatIndex : categoryIndex;
    setCategoryIndex(ci);
    const cat = WORD_CATEGORIES[ci];
    setGame(generateGrid(cat.words.slice(0, 6)));
    setFoundWords([]);
    setSelStart(null);
    setSelEnd(null);
    setSelecting(false);
    setTimer(120);
    setGameState("playing");
    cellGlowAnims.forEach(row => row.forEach(a => a.setValue(0)));
  }, [categoryIndex, cellGlowAnims]);

  const getSelectedCells = (start: { r: number; c: number } | null, end: { r: number; c: number } | null): { r: number; c: number }[] => {
    if (!start || !end) return [];
    const dr = end.r - start.r;
    const dc = end.c - start.c;
    const len = Math.max(Math.abs(dr), Math.abs(dc));
    if (len === 0) return [start];
    const stepR = dr === 0 ? 0 : dr / Math.abs(dr);
    const stepC = dc === 0 ? 0 : dc / Math.abs(dc);
    if (Math.abs(dr) !== 0 && Math.abs(dc) !== 0 && Math.abs(dr) !== Math.abs(dc)) return [];
    return Array.from({ length: len + 1 }, (_, i) => ({
      r: start.r + stepR * i,
      c: start.c + stepC * i,
    }));
  };

  const handleCellPress = useCallback((r: number, c: number) => {
    if (gameState !== "playing") return;
    if (!selecting) {
      setSelecting(true);
      setSelStart({ r, c });
      setSelEnd({ r, c });
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } else {
      setSelEnd({ r, c });
      const selected = getSelectedCells(selStart, { r, c });
      if (selected.length < 2) {
        setSelecting(false);
        setSelStart(null);
        setSelEnd(null);
        return;
      }
      const selectedWord = selected.map(cell => grid[cell.r][cell.c].letter).join("");
      const wordIndex = targetWords.indexOf(selectedWord);
      if (wordIndex !== -1 && !foundWords[wordIndex]) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        const newFoundWords = [...foundWords];
        newFoundWords[wordIndex] = true;
        setFoundWords(newFoundWords);
        const newFound = totalFound + 1;
        setTotalFound(newFound);
        selected.forEach(({ r: cr, c: cc }) => {
          Animated.timing(cellGlowAnims[cr][cc], { toValue: 1, duration: 300, useNativeDriver: false }).start();
        });
        if (newFoundWords.every(Boolean) || newFoundWords.filter(Boolean).length === targetWords.length) {
          setGameState("won");
          const newWins = wins + 1;
          setWins(newWins);
          AsyncStorage.setItem("puzzle_wins", String(newWins));
        }
      } else {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      }
      setSelecting(false);
      setSelStart(null);
      setSelEnd(null);
    }
  }, [gameState, selecting, selStart, grid, targetWords, foundWords, totalFound, cellGlowAnims, wins]);

  const handleCellHover = useCallback((r: number, c: number) => {
    if (selecting && selStart) {
      setSelEnd({ r, c });
    }
  }, [selecting, selStart]);

  const selectedCells = getSelectedCells(selStart, selEnd);
  const selectedSet = new Set(selectedCells.map(c => `${c.r},${c.c}`));

  const minutes = Math.floor(timer / 60);
  const seconds = timer % 60;
  const timerColor = timer < 30 ? COLORS.red : timer < 60 ? COLORS.yellow : COLORS.cyan;

  return (
    <View style={[styles.container, { paddingTop: Platform.OS === "web" ? 67 : insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={category.color} />
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>WORD PUZZLE</Text>
          <Text style={[styles.headerSub, { color: category.color }]}>{category.name}</Text>
        </View>
        <View style={styles.timerBox}>
          <Ionicons name="time" size={14} color={timerColor} />
          <Text style={[styles.timerText, { color: timerColor }]}>
            {minutes}:{String(seconds).padStart(2, "0")}
          </Text>
        </View>
      </View>

      <View style={styles.categoryRow}>
        {WORD_CATEGORIES.map((cat, i) => (
          <Pressable
            key={cat.name}
            onPress={() => resetGame(i)}
            style={[
              styles.catBtn,
              categoryIndex === i && { backgroundColor: cat.color + "25", borderColor: cat.color },
            ]}
          >
            <Text style={[styles.catText, { color: categoryIndex === i ? cat.color : COLORS.textMuted }]}>
              {cat.name}
            </Text>
          </Pressable>
        ))}
      </View>

      {gameState !== "playing" && (
        <View style={[styles.resultBanner, { backgroundColor: gameState === "won" ? "#0A2A0A" : "#2A0A0A" }]}>
          <Text style={[styles.resultText, { color: gameState === "won" ? COLORS.green : COLORS.red }]}>
            {gameState === "won" ? `FOUND ALL ${targetWords.length} WORDS!` : "TIME'S UP!"}
          </Text>
          <Pressable onPress={() => resetGame()} style={[styles.newGameBtn, { backgroundColor: category.color }]}>
            <Text style={styles.newGameBtnText}>NEW GAME</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.gridContainer}>
        {grid.map((row, r) => (
          <View key={r} style={styles.gridRow}>
            {row.map((cell, c) => {
              const isSelected = selectedSet.has(`${r},${c}`);
              const foundWordIndex = placed.findIndex(pw => pw.cells.some(pc => pc.r === r && pc.c === c));
              const isFound = foundWordIndex !== -1 && foundWords[foundWordIndex];
              const glowAnim = cellGlowAnims[r][c];
              const bgColor = glowAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [COLORS.surface, category.color + "35"],
              });
              const borderColor = glowAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [COLORS.border, category.color],
              });

              return (
                <Pressable
                  key={c}
                  onPress={() => handleCellPress(r, c)}
                  onPressIn={() => handleCellHover(r, c)}
                >
                  <Animated.View
                    style={[
                      styles.cell,
                      { backgroundColor: bgColor, borderColor: isSelected ? category.color : borderColor },
                      isSelected && { borderColor: category.color },
                    ]}
                  >
                    {isSelected && (
                      <View style={[StyleSheet.absoluteFill, styles.cellHighlight, { backgroundColor: category.color + "30" }]} />
                    )}
                    <Text
                      style={[
                        styles.cellLetter,
                        isFound && { color: category.color },
                        isSelected && { color: category.color },
                      ]}
                    >
                      {cell.letter}
                    </Text>
                  </Animated.View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      <View style={[styles.wordList, { paddingBottom: Platform.OS === "web" ? 34 : insets.bottom + 8 }]}>
        <View style={styles.wordListHeader}>
          <Text style={styles.wordListTitle}>FIND THESE WORDS</Text>
          <View style={styles.winsBox}>
            <Ionicons name="trophy" size={12} color={COLORS.yellow} />
            <Text style={styles.winsText}>{wins}</Text>
          </View>
        </View>
        <View style={styles.wordChips}>
          {targetWords.map((word, i) => (
            <View
              key={word}
              style={[
                styles.wordChip,
                foundWords[i] && { backgroundColor: category.color + "20", borderColor: category.color },
              ]}
            >
              {foundWords[i] && <Ionicons name="checkmark" size={12} color={category.color} />}
              <Text
                style={[
                  styles.wordChipText,
                  foundWords[i] && { color: category.color, textDecorationLine: "line-through" },
                ]}
              >
                {word}
              </Text>
            </View>
          ))}
        </View>
        <Text style={styles.hintText}>
          {selecting ? "Tap end cell to complete selection" : "Tap start, then tap end of word"}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCenter: {
    flex: 1,
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
    color: COLORS.text,
    letterSpacing: 3,
  },
  headerSub: {
    fontSize: 10,
    fontFamily: "Inter_700Bold",
    letterSpacing: 4,
  },
  timerBox: {
    width: 70,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 4,
  },
  timerText: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
    letterSpacing: 1,
  },
  categoryRow: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  catBtn: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
  },
  catText: {
    fontSize: 11,
    fontFamily: "Inter_700Bold",
    letterSpacing: 1.5,
  },
  resultBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  resultText: {
    fontSize: 13,
    fontFamily: "Inter_700Bold",
    letterSpacing: 1,
    flex: 1,
  },
  newGameBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
  },
  newGameBtnText: {
    fontSize: 11,
    fontFamily: "Inter_700Bold",
    color: COLORS.bg,
    letterSpacing: 1.5,
  },
  gridContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
  },
  gridRow: {
    flexDirection: "row",
  },
  cell: {
    width: 36,
    height: 36,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
    margin: 1,
    borderRadius: 5,
  },
  cellHighlight: {
    borderRadius: 5,
  },
  cellLetter: {
    fontSize: 14,
    fontFamily: "Inter_700Bold",
    color: COLORS.textSecondary,
  },
  wordList: {
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 8,
  },
  wordListHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  wordListTitle: {
    fontSize: 10,
    fontFamily: "Inter_700Bold",
    color: COLORS.textMuted,
    letterSpacing: 2,
  },
  winsBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  winsText: {
    fontSize: 12,
    fontFamily: "Inter_700Bold",
    color: COLORS.yellow,
  },
  wordChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  wordChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  wordChipText: {
    fontSize: 12,
    fontFamily: "Inter_700Bold",
    color: COLORS.textSecondary,
    letterSpacing: 1,
  },
  hintText: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: COLORS.textMuted,
    textAlign: "center",
  },
});
