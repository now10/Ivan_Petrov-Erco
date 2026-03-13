import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  PanResponder,
  Platform,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { COLORS } from "@/constants/colors";

const GRID_SIZE = 11;
const CELL_GAP = 2;
const DIRECTIONS = [
  { dr: 0, dc: 1 }, { dr: 1, dc: 0 }, { dr: 1, dc: 1 },
  { dr: -1, dc: 1 }, { dr: 0, dc: -1 }, { dr: -1, dc: 0 },
];
const ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const FOUND_COLORS = ["#FF006E", "#00F5FF", "#A855F7", "#39FF14", "#FFE600", "#FF6B00", "#00E5CC", "#B388FF"];

const LEVELS = [
  { name: "NATURE", color: COLORS.green, words: ["FOREST", "RIVER", "STONE", "BLOOM", "FROST", "EAGLE", "STORM", "GROVE"], time: 180 },
  { name: "TECH", color: COLORS.cyan, words: ["PIXEL", "LASER", "ROBOT", "DRONE", "CLOUD", "CODEC", "NEXUS", "STACK"], time: 150 },
  { name: "COSMOS", color: COLORS.purple, words: ["QUASAR", "NEBULA", "COMET", "ORBIT", "LUNAR", "SOLAR", "PULSAR", "NOVA"], time: 200 },
  { name: "OCEAN", color: "#00BFFF", words: ["CORAL", "SHARK", "WHALE", "TRENCH", "ABYSS", "SURGE", "BRINE", "KELP"], time: 160 },
];

interface Cell { letter: string; wordIds: number[] }
interface PlacedWord { word: string; cells: { r: number; c: number }[]; found: boolean; color: string }

function generateGrid(words: string[]): { grid: Cell[][]; placed: PlacedWord[] } {
  const grid: Cell[][] = Array(GRID_SIZE).fill(null).map(() =>
    Array(GRID_SIZE).fill(null).map(() => ({ letter: "", wordIds: [] }))
  );
  const placed: PlacedWord[] = [];
  for (const word of words) {
    let success = false;
    for (let attempt = 0; attempt < 200 && !success; attempt++) {
      const dir = DIRECTIONS[Math.floor(Math.random() * DIRECTIONS.length)];
      const maxR = GRID_SIZE - (dir.dr >= 0 ? word.length * Math.abs(dir.dr) : 0);
      const minR = dir.dr < 0 ? word.length * Math.abs(dir.dr) : 0;
      const maxC = GRID_SIZE - (dir.dc >= 0 ? word.length * Math.abs(dir.dc) : 0);
      const minC = dir.dc < 0 ? word.length * Math.abs(dir.dc) : 0;
      if (maxR <= minR || maxC <= minC) continue;
      const startR = Math.floor(Math.random() * (maxR - minR)) + minR;
      const startC = Math.floor(Math.random() * (maxC - minC)) + minC;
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
        placed.push({ word, cells, found: false, color: FOUND_COLORS[placed.length % FOUND_COLORS.length] });
        success = true;
      }
    }
  }
  for (let r = 0; r < GRID_SIZE; r++)
    for (let c = 0; c < GRID_SIZE; c++)
      if (!grid[r][c].letter) grid[r][c].letter = ALPHA[Math.floor(Math.random() * ALPHA.length)];
  return { grid, placed };
}

export default function WordSearchProScreen() {
  const insets = useSafeAreaInsets();
  const [levelIdx, setLevelIdx] = useState(0);
  const level = LEVELS[levelIdx];
  const [gameData, setGameData] = useState(() => generateGrid(level.words));
  const [foundWords, setFoundWords] = useState<string[]>([]);
  const [timer, setTimer] = useState(level.time);
  const [gameState, setGameState] = useState<"playing" | "won" | "lost">("playing");
  const [score, setScore] = useState(0);
  const [totalScore, setTotalScore] = useState(0);
  const [selPath, setSelPath] = useState<{ r: number; c: number }[]>([]);
  const [cellSize, setCellSize] = useState(28);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Refs for stale-closure-safe panResponder access
  const isSelectingRef = useRef(false);
  const selPathRef = useRef<{ r: number; c: number }[]>([]);
  const lastCellRef = useRef("");
  const cellSizeRef = useRef(cellSize);
  const gameDataRef = useRef(gameData);
  const levelRef = useRef(level);
  const foundWordsRef = useRef(foundWords);
  const timerValRef = useRef(timer);
  const scoreRef = useRef(score);
  const totalScoreRef = useRef(totalScore);
  const gameStateRef = useRef(gameState);

  cellSizeRef.current = cellSize;
  gameDataRef.current = gameData;
  levelRef.current = level;
  foundWordsRef.current = foundWords;
  timerValRef.current = timer;
  scoreRef.current = score;
  totalScoreRef.current = totalScore;
  gameStateRef.current = gameState;

  useEffect(() => {
    AsyncStorage.getItem("wsp_total").then(v => v && setTotalScore(parseInt(v)));
  }, []);

  useEffect(() => {
    if (gameState !== "playing") { if (timerRef.current) clearInterval(timerRef.current); return; }
    timerRef.current = setInterval(() => {
      setTimer(t => {
        if (t <= 1) { setGameState("lost"); return 0; }
        return t - 1;
      });
    }, 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [gameState]);

  const getCellAt = useCallback((lx: number, ly: number): { r: number; c: number } | null => {
    const cs = cellSizeRef.current;
    const step = cs + CELL_GAP;
    const c = Math.floor(lx / step);
    const r = Math.floor(ly / step);
    if (r >= 0 && r < GRID_SIZE && c >= 0 && c < GRID_SIZE) return { r, c };
    return null;
  }, []);

  const isValidStep = (path: { r: number; c: number }[], newCell: { r: number; c: number }): boolean => {
    if (path.length === 0) return true;
    if (path.some(p => p.r === newCell.r && p.c === newCell.c)) return false;
    if (path.length === 1) return true;
    const dr1 = path[1].r - path[0].r;
    const dc1 = path[1].c - path[0].c;
    const last = path[path.length - 1];
    const dr2 = newCell.r - last.r;
    const dc2 = newCell.c - last.c;
    if (Math.abs(dr2) > 1 || Math.abs(dc2) > 1) return false;
    return dr1 === dr2 && dc1 === dc2;
  };

  const checkAndSubmit = useCallback((path: { r: number; c: number }[]) => {
    if (path.length < 2) return;
    const gd = gameDataRef.current;
    const lv = levelRef.current;
    const fw = foundWordsRef.current;
    const t = timerValRef.current;
    const s = scoreRef.current;
    const ts = totalScoreRef.current;

    const word = path.map(p => gd.grid[p.r][p.c].letter).join("");
    const revWord = word.split("").reverse().join("");
    const match = lv.words.find(w => (w === word || w === revWord) && !fw.includes(w));
    if (match) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const pts = match.length * 30 + Math.floor(t / 10);
      const newScore = s + pts;
      scoreRef.current = newScore;
      setScore(newScore);
      setFoundWords(prev => {
        const newFound = [...prev, match];
        if (newFound.length === lv.words.length) {
          setGameState("won");
          const total = ts + newScore;
          totalScoreRef.current = total;
          setTotalScore(total);
          AsyncStorage.setItem("wsp_total", String(total));
        }
        return newFound;
      });
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    }
  }, []);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => gameStateRef.current === "playing",
      onPanResponderGrant: (e) => {
        const { locationX, locationY } = e.nativeEvent;
        const cell = getCellAt(locationX, locationY);
        if (cell) {
          isSelectingRef.current = true;
          selPathRef.current = [cell];
          lastCellRef.current = `${cell.r},${cell.c}`;
          setSelPath([cell]);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
      },
      onPanResponderMove: (e) => {
        if (!isSelectingRef.current) return;
        const { locationX, locationY } = e.nativeEvent;
        const cell = getCellAt(locationX, locationY);
        if (!cell) return;
        const key = `${cell.r},${cell.c}`;
        if (key === lastCellRef.current) return;
        lastCellRef.current = key;
        const newPath = selPathRef.current;
        if (isValidStep(newPath, cell)) {
          const updated = [...newPath, cell];
          selPathRef.current = updated;
          setSelPath([...updated]);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
      },
      onPanResponderRelease: () => {
        const path = selPathRef.current;
        checkAndSubmit(path);
        isSelectingRef.current = false;
        selPathRef.current = [];
        lastCellRef.current = "";
        setSelPath([]);
      },
      onPanResponderTerminate: () => {
        isSelectingRef.current = false;
        selPathRef.current = [];
        setSelPath([]);
      },
    })
  ).current;

  const resetLevel = (newLevelIdx?: number) => {
    const idx = newLevelIdx ?? levelIdx;
    setLevelIdx(idx);
    const newLevel = LEVELS[idx];
    const newData = generateGrid(newLevel.words);
    setGameData(newData);
    setFoundWords([]);
    setTimer(newLevel.time);
    setGameState("playing");
    setScore(0);
    setSelPath([]);
    selPathRef.current = [];
    isSelectingRef.current = false;
    scoreRef.current = 0;
  };

  const nextLevel = () => resetLevel((levelIdx + 1) % LEVELS.length);

  const selSet = new Set(selPath.map(p => `${p.r},${p.c}`));
  const mins = Math.floor(timer / 60);
  const secs = timer % 60;
  const timerColor = timer < 30 ? COLORS.red : timer < 60 ? COLORS.yellow : level.color;

  const getFoundColorForCell = (r: number, c: number): string | null => {
    for (const pw of gameData.placed) {
      if (foundWords.includes(pw.word) && pw.cells.some(pc => pc.r === r && pc.c === c)) return pw.color;
    }
    return null;
  };

  return (
    <View style={[styles.container, { paddingTop: Platform.OS === "web" ? 67 : insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color="#B388FF" />
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>WORD SEARCH PRO</Text>
          <Text style={[styles.headerSub, { color: level.color }]}>{level.name}</Text>
        </View>
        <View style={styles.timerBox}>
          <Ionicons name="time-outline" size={14} color={timerColor} />
          <Text style={[styles.timerText, { color: timerColor }]}>{mins}:{String(secs).padStart(2, "0")}</Text>
        </View>
      </View>

      <View style={styles.topBar}>
        <View style={styles.levelRow}>
          {LEVELS.map((l, i) => (
            <Pressable key={l.name} onPress={() => resetLevel(i)} style={[styles.levelBtn, levelIdx === i && { backgroundColor: l.color + "20", borderColor: l.color }]}>
              <Text style={[styles.levelBtnText, { color: levelIdx === i ? l.color : COLORS.textMuted }]}>{l.name}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.scoreRow}>
          <Text style={styles.scoreLabel}>SCORE</Text>
          <Text style={[styles.scoreValue, { color: level.color }]}>{totalScore + score}</Text>
        </View>
      </View>

      {(gameState === "won" || gameState === "lost") && (
        <View style={[styles.resultBanner, { backgroundColor: gameState === "won" ? "#0A2A0A" : "#2A0A0A" }]}>
          <Text style={[styles.resultText, { color: gameState === "won" ? COLORS.green : COLORS.red }]}>
            {gameState === "won" ? `ALL ${level.words.length} WORDS FOUND! 🎉` : "TIME'S UP!"}
          </Text>
          <View style={styles.resultBtns}>
            {gameState === "won" && (
              <Pressable onPress={nextLevel} style={[styles.resetBtn, { backgroundColor: level.color, marginRight: 6 }]}>
                <Text style={styles.resetBtnText}>NEXT</Text>
              </Pressable>
            )}
            <Pressable onPress={() => resetLevel()} style={[styles.resetBtn, { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: level.color }]}>
              <Text style={[styles.resetBtnText, { color: level.color }]}>RETRY</Text>
            </Pressable>
          </View>
        </View>
      )}

      <View
        style={styles.gridArea}
        onLayout={e => {
          const w = e.nativeEvent.layout.width - 16;
          const cs = Math.floor((w - (GRID_SIZE - 1) * CELL_GAP) / GRID_SIZE);
          setCellSize(Math.max(20, cs));
          cellSizeRef.current = Math.max(20, cs);
        }}
      >
        <View
          style={styles.grid}
          {...panResponder.panHandlers}
        >
          {gameData.grid.map((row, r) => (
            <View key={r} style={styles.gridRow}>
              {row.map((cell, c) => {
                const isSel = selSet.has(`${r},${c}`);
                const foundColor = getFoundColorForCell(r, c);
                return (
                  <View
                    key={c}
                    style={[
                      styles.cell,
                      { width: cellSize, height: cellSize },
                      { backgroundColor: foundColor ? foundColor + "30" : COLORS.surface, borderColor: foundColor ? foundColor : COLORS.border },
                      isSel && { backgroundColor: level.color + "40", borderColor: level.color },
                    ]}
                  >
                    <Text style={[
                      styles.cellLetter,
                      { fontSize: Math.max(9, cellSize * 0.42) },
                      !!foundColor && { color: foundColor },
                      isSel && { color: level.color },
                    ]}>
                      {cell.letter}
                    </Text>
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </View>

      <View style={[styles.wordList, { paddingBottom: Platform.OS === "web" ? 34 : insets.bottom + 8 }]}>
        <Text style={styles.wordListLabel}>
          {foundWords.length}/{level.words.length} FOUND · DRAG ACROSS LETTERS
        </Text>
        <View style={styles.wordChips}>
          {level.words.map((word) => {
            const f = foundWords.includes(word);
            const fc = gameData.placed.find(p => p.word === word)?.color;
            return (
              <View key={word} style={[styles.wordChip, f && { backgroundColor: (fc ?? level.color) + "20", borderColor: fc ?? level.color }]}>
                {f && <Ionicons name="checkmark" size={10} color={fc ?? level.color} />}
                <Text style={[styles.wordChipText, f && { color: fc ?? level.color, textDecorationLine: "line-through" }]}>
                  {word}
                </Text>
              </View>
            );
          })}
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
  headerTitle: { fontSize: 15, fontFamily: "Inter_700Bold", color: COLORS.text, letterSpacing: 2 },
  headerSub: { fontSize: 10, fontFamily: "Inter_700Bold", letterSpacing: 4 },
  timerBox: { width: 70, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 4 },
  timerText: { fontSize: 16, fontFamily: "Inter_700Bold", letterSpacing: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 8,
  },
  levelRow: { flex: 1, flexDirection: "row", gap: 4 },
  levelBtn: { flex: 1, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: COLORS.border, alignItems: "center" },
  levelBtnText: { fontSize: 9, fontFamily: "Inter_700Bold", letterSpacing: 1 },
  scoreRow: { alignItems: "flex-end" },
  scoreLabel: { fontSize: 9, fontFamily: "Inter_700Bold", color: COLORS.textMuted, letterSpacing: 1 },
  scoreValue: { fontSize: 16, fontFamily: "Inter_700Bold" },
  resultBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  resultText: { fontSize: 12, fontFamily: "Inter_700Bold", letterSpacing: 0.5, flex: 1 },
  resultBtns: { flexDirection: "row", alignItems: "center" },
  resetBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  resetBtnText: { fontSize: 11, fontFamily: "Inter_700Bold", color: COLORS.bg, letterSpacing: 1.5 },
  gridArea: { flex: 1, padding: 8, alignItems: "center", justifyContent: "center" },
  grid: { gap: CELL_GAP },
  gridRow: { flexDirection: "row", gap: CELL_GAP },
  cell: { borderWidth: 1, borderRadius: 4, alignItems: "center", justifyContent: "center" },
  cellLetter: { fontFamily: "Inter_700Bold", color: COLORS.textSecondary },
  wordList: {
    paddingHorizontal: 14,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 6,
  },
  wordListLabel: { fontSize: 9, fontFamily: "Inter_700Bold", color: COLORS.textMuted, letterSpacing: 2 },
  wordChips: { flexDirection: "row", flexWrap: "wrap", gap: 5 },
  wordChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  wordChipText: { fontSize: 11, fontFamily: "Inter_700Bold", color: COLORS.textSecondary, letterSpacing: 1 },
});
