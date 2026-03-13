import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Animated,
  Platform,
  Alert,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { COLORS } from "@/constants/colors";

const WORDS = [
  "CRANE", "SLATE", "AUDIO", "STARE", "BLAST", "CLOUD", "FLAME",
  "GRACE", "JUICE", "KNIFE", "LIGHT", "MAGIC", "NORTH", "OCEAN",
  "PLANT", "QUEEN", "RIVER", "STONE", "TIGER", "ULTRA", "VAPOR",
  "WATER", "XENON", "YOUNG", "ZEBRA", "BRAVE", "CHEST", "DRIFT",
  "EARTH", "FROST", "GLOBE", "HEART", "IVORY", "JAPAN", "KIWIS",
  "LUNAR", "MAPLE", "NIGHT", "OLIVE", "PIZZA", "QUILL", "RAINY",
  "SHAKE", "TOAST", "UNION", "VIOLA", "WHEAT", "YACHT", "ZESTY",
  "ANGEL", "BEACH", "CRISP", "DANCE", "EAGLE", "FLUTE", "GRANT",
];

type TileStatus = "empty" | "typing" | "correct" | "present" | "absent";

const KEYBOARD_ROWS = [
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
  ["ENTER", "Z", "X", "C", "V", "B", "N", "M", "⌫"],
];

function getTileColors(status: TileStatus, accent: string) {
  switch (status) {
    case "correct":
      return { bg: "#1A3D1A", border: COLORS.green, text: COLORS.green, glow: COLORS.green };
    case "present":
      return { bg: "#3D3A00", border: COLORS.yellow, text: COLORS.yellow, glow: COLORS.yellow };
    case "absent":
      return { bg: "#1A1A2E", border: "#2D2D4A", text: "#555577", glow: "transparent" };
    case "typing":
      return { bg: "#0D0D2B", border: accent, text: COLORS.text, glow: accent };
    default:
      return { bg: "#08082A", border: "#1A1A3A", text: "transparent", glow: "transparent" };
  }
}

export default function WordMosaicScreen() {
  const insets = useSafeAreaInsets();
  const [targetWord] = useState(() => WORDS[Math.floor(Math.random() * WORDS.length)]);
  const [board, setBoard] = useState<string[][]>(
    Array(6).fill(null).map(() => Array(5).fill(""))
  );
  const [statuses, setStatuses] = useState<TileStatus[][]>(
    Array(6).fill(null).map(() => Array(5).fill("empty" as TileStatus))
  );
  const [currentRow, setCurrentRow] = useState(0);
  const [currentCol, setCurrentCol] = useState(0);
  const [gameState, setGameState] = useState<"playing" | "won" | "lost">("playing");
  const [keyStatuses, setKeyStatuses] = useState<Record<string, string>>({});
  const [streak, setStreak] = useState(0);
  const [wins, setWins] = useState(0);

  const flipAnims = useRef(
    Array(6).fill(null).map(() => Array(5).fill(null).map(() => new Animated.Value(0)))
  ).current;
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const bounceAnims = useRef(Array(5).fill(null).map(() => new Animated.Value(1))).current;

  useEffect(() => {
    AsyncStorage.getItem("mosaic_stats").then((data) => {
      if (data) {
        const stats = JSON.parse(data);
        setStreak(stats.streak ?? 0);
        setWins(stats.wins ?? 0);
      }
    });
  }, []);

  const shakeRow = useCallback(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 8, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  }, [shakeAnim]);

  const animateTileBounce = useCallback((col: number) => {
    Animated.sequence([
      Animated.timing(bounceAnims[col], { toValue: 1.15, duration: 70, useNativeDriver: true }),
      Animated.timing(bounceAnims[col], { toValue: 1, duration: 70, useNativeDriver: true }),
    ]).start();
  }, [bounceAnims]);

  const animateRowFlip = useCallback((rowIndex: number, newStatuses: TileStatus[], onDone: () => void) => {
    const animations = newStatuses.map((_, colIndex) =>
      Animated.sequence([
        Animated.delay(colIndex * 100),
        Animated.timing(flipAnims[rowIndex][colIndex], {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
      ])
    );
    Animated.parallel(animations).start(onDone);
  }, [flipAnims]);

  const evaluateGuess = useCallback((guess: string): TileStatus[] => {
    const result: TileStatus[] = Array(5).fill("absent");
    const targetChars = targetWord.split("");
    const guessChars = guess.split("");
    const usedTarget: boolean[] = Array(5).fill(false);
    const usedGuess: boolean[] = Array(5).fill(false);

    guessChars.forEach((ch, i) => {
      if (ch === targetChars[i]) {
        result[i] = "correct";
        usedTarget[i] = true;
        usedGuess[i] = true;
      }
    });
    guessChars.forEach((ch, i) => {
      if (usedGuess[i]) return;
      targetChars.forEach((tc, j) => {
        if (!usedTarget[j] && ch === tc && result[i] === "absent") {
          result[i] = "present";
          usedTarget[j] = true;
        }
      });
    });
    return result;
  }, [targetWord]);

  const submitGuess = useCallback(() => {
    const guess = board[currentRow].join("");
    if (guess.length < 5) { shakeRow(); return; }
    if (!WORDS.includes(guess) && guess.length === 5) {
    }
    const newStatuses = evaluateGuess(guess);
    const updatedStatuses = statuses.map((row, ri) =>
      ri === currentRow ? newStatuses : row
    );
    animateRowFlip(currentRow, newStatuses, () => {
      setStatuses(updatedStatuses);
      const newKeyStatuses = { ...keyStatuses };
      guess.split("").forEach((ch, i) => {
        const prev = newKeyStatuses[ch];
        const next: TileStatus = newStatuses[i];
        if (prev === "correct") return;
        if (next === "correct") {
          newKeyStatuses[ch] = "correct";
        } else if (next === "present" && prev !== "correct") {
          newKeyStatuses[ch] = "present";
        } else if (!prev) {
          newKeyStatuses[ch] = "absent";
        }
      });
      setKeyStatuses(newKeyStatuses);

      if (newStatuses.every((s) => s === "correct")) {
        setGameState("won");
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        const newWins = wins + 1;
        const newStreak = streak + 1;
        setWins(newWins);
        setStreak(newStreak);
        AsyncStorage.setItem("mosaic_stats", JSON.stringify({ wins: newWins, streak: newStreak }));
      } else if (currentRow >= 5) {
        setGameState("lost");
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        AsyncStorage.setItem("mosaic_stats", JSON.stringify({ wins, streak: 0 }));
        setStreak(0);
      } else {
        setCurrentRow((r) => r + 1);
        setCurrentCol(0);
      }
    });
  }, [board, currentRow, statuses, evaluateGuess, animateRowFlip, keyStatuses, wins, streak, shakeRow]);

  const handleKey = useCallback((key: string) => {
    if (gameState !== "playing") return;
    if (key === "ENTER") { submitGuess(); return; }
    if (key === "⌫") {
      if (currentCol === 0) return;
      const newBoard = board.map((row, ri) =>
        ri === currentRow ? row.map((cell, ci) => ci === currentCol - 1 ? "" : cell) : row
      );
      setBoard(newBoard);
      setCurrentCol((c) => c - 1);
      return;
    }
    if (currentCol >= 5) return;
    animateTileBounce(currentCol);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const newBoard = board.map((row, ri) =>
      ri === currentRow ? row.map((cell, ci) => ci === currentCol ? key : cell) : row
    );
    setBoard(newBoard);
    const newStatuses = statuses.map((row, ri) =>
      ri === currentRow ? row.map((s, ci) => ci === currentCol ? "typing" : s) : row
    );
    setStatuses(newStatuses);
    setCurrentCol((c) => c + 1);
  }, [gameState, currentRow, currentCol, board, statuses, submitGuess, animateTileBounce]);

  const resetGame = () => {
    setBoard(Array(6).fill(null).map(() => Array(5).fill("")));
    setStatuses(Array(6).fill(null).map(() => Array(5).fill("empty" as TileStatus)));
    setCurrentRow(0);
    setCurrentCol(0);
    setGameState("playing");
    setKeyStatuses({});
    flipAnims.forEach(row => row.forEach(anim => anim.setValue(0)));
  };

  const getKeyColor = (key: string) => {
    const s = keyStatuses[key];
    if (s === "correct") return { bg: "#1A3D1A", border: COLORS.green, text: COLORS.green };
    if (s === "present") return { bg: "#3D3A00", border: COLORS.yellow, text: COLORS.yellow };
    if (s === "absent") return { bg: "#111125", border: "#1E1E3A", text: "#3A3A5A" };
    return { bg: "#1A1A40", border: "#2D2D6B", text: COLORS.text };
  };

  return (
    <View style={[styles.container, { paddingTop: Platform.OS === "web" ? 67 : insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={COLORS.cyan} />
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>WORD MOSAIC</Text>
          <Text style={styles.headerSub}>2026</Text>
        </View>
        <View style={styles.statsRow}>
          <View style={styles.statPill}>
            <Ionicons name="flame" size={12} color={COLORS.orange} />
            <Text style={[styles.statText, { color: COLORS.orange }]}>{streak}</Text>
          </View>
          <View style={styles.statPill}>
            <Ionicons name="trophy" size={12} color={COLORS.yellow} />
            <Text style={[styles.statText, { color: COLORS.yellow }]}>{wins}</Text>
          </View>
        </View>
      </View>

      {gameState !== "playing" && (
        <View style={[styles.resultBanner, { backgroundColor: gameState === "won" ? "#0A2A0A" : "#2A0A0A" }]}>
          <Text style={[styles.resultText, { color: gameState === "won" ? COLORS.green : COLORS.red }]}>
            {gameState === "won" ? "BRILLIANT! ✦" : `THE WORD WAS ${targetWord}`}
          </Text>
          <Pressable onPress={resetGame} style={styles.newGameBtn}>
            <Text style={styles.newGameText}>NEW GAME</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.boardContainer}>
        {board.map((row, rowIndex) => {
          const isCurrentRow = rowIndex === currentRow && gameState === "playing";
          return (
            <Animated.View
              key={rowIndex}
              style={[
                styles.boardRow,
                isCurrentRow && { transform: [{ translateX: shakeAnim }] },
              ]}
            >
              {row.map((letter, colIndex) => {
                const status = statuses[rowIndex][colIndex];
                const colors = getTileColors(status, COLORS.cyan);
                const isFlipped = flipAnims[rowIndex][colIndex];

                const frontRotate = isFlipped.interpolate({
                  inputRange: [0, 0.5, 1],
                  outputRange: ["0deg", "-90deg", "-90deg"],
                });
                const backRotate = isFlipped.interpolate({
                  inputRange: [0, 0.5, 1],
                  outputRange: ["90deg", "90deg", "0deg"],
                });

                const isTypingCell = isCurrentRow && colIndex === currentCol - 1 && letter !== "";
                const scale = isCurrentRow && colIndex < currentCol
                  ? bounceAnims[colIndex]
                  : new Animated.Value(1);

                return (
                  <Animated.View key={colIndex} style={[styles.tileWrapper, { transform: [{ scale }] }]}>
                    <Animated.View
                      style={[
                        styles.tileInner,
                        {
                          transform: [{ perspective: 1000 }, { rotateX: frontRotate }],
                          backgroundColor: "#0D0D2B",
                          borderColor: status === "empty" ? "#1A1A3A" : COLORS.cyan + "60",
                        },
                      ]}
                    >
                      <Text style={styles.tileLetter}>{letter}</Text>
                    </Animated.View>
                    <Animated.View
                      style={[
                        styles.tileInner,
                        StyleSheet.absoluteFill,
                        {
                          transform: [{ perspective: 1000 }, { rotateX: backRotate }],
                          backgroundColor: colors.bg,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      {colors.glow !== "transparent" && (
                        <View style={[StyleSheet.absoluteFill, styles.tileGlow, { shadowColor: colors.glow }]} />
                      )}
                      <Text style={[styles.tileLetter, { color: colors.text }]}>{letter}</Text>
                    </Animated.View>
                    <View style={[styles.tile3DDepth, { borderColor: colors.border + "40" }]} />
                    <View style={[styles.tile3DRight, { borderColor: colors.border + "30" }]} />
                  </Animated.View>
                );
              })}
            </Animated.View>
          );
        })}
      </View>

      <View style={[styles.keyboard, { paddingBottom: Platform.OS === "web" ? 34 : insets.bottom + 8 }]}>
        {KEYBOARD_ROWS.map((row, rowIndex) => (
          <View key={rowIndex} style={styles.keyRow}>
            {row.map((key) => {
              const kc = getKeyColor(key);
              const isWide = key === "ENTER" || key === "⌫";
              return (
                <Pressable
                  key={key}
                  onPress={() => handleKey(key)}
                  style={({ pressed }) => [
                    styles.key,
                    isWide && styles.keyWide,
                    {
                      backgroundColor: kc.bg,
                      borderColor: kc.border,
                      opacity: pressed ? 0.7 : 1,
                      transform: [{ scale: pressed ? 0.93 : 1 }],
                    },
                  ]}
                >
                  <Text style={[styles.keyText, { color: kc.text }, isWide && styles.keyTextWide]}>
                    {key}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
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
    color: COLORS.cyan,
    letterSpacing: 4,
  },
  statsRow: {
    flexDirection: "row",
    gap: 8,
    width: 80,
    justifyContent: "flex-end",
  },
  statPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  statText: {
    fontSize: 12,
    fontFamily: "Inter_700Bold",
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
    backgroundColor: COLORS.cyan,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
  },
  newGameText: {
    fontSize: 11,
    fontFamily: "Inter_700Bold",
    color: COLORS.bg,
    letterSpacing: 1.5,
  },
  boardContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
  },
  boardRow: {
    flexDirection: "row",
    gap: 6,
  },
  tileWrapper: {
    width: 56,
    height: 56,
    position: "relative",
  },
  tileInner: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 3,
    bottom: 3,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    backfaceVisibility: "hidden",
  },
  tileGlow: {
    borderRadius: 8,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 8,
  },
  tile3DDepth: {
    position: "absolute",
    bottom: 0,
    left: 3,
    right: 0,
    height: 6,
    borderRadius: 3,
    borderWidth: 1,
    backgroundColor: "#050510",
  },
  tile3DRight: {
    position: "absolute",
    top: 3,
    right: 0,
    bottom: 0,
    width: 6,
    borderRadius: 3,
    borderWidth: 1,
    backgroundColor: "#050510",
  },
  tileLetter: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
    color: COLORS.text,
    textAlign: "center",
  },
  keyboard: {
    paddingHorizontal: 6,
    gap: 6,
  },
  keyRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 4,
  },
  key: {
    height: 50,
    minWidth: 32,
    flex: 1,
    maxWidth: 38,
    borderRadius: 7,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  keyWide: {
    maxWidth: 56,
    flex: 1.5,
  },
  keyText: {
    fontSize: 13,
    fontFamily: "Inter_700Bold",
  },
  keyTextWide: {
    fontSize: 11,
    letterSpacing: 0.5,
  },
});
