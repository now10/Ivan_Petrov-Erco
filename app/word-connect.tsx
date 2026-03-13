import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  PanResponder,
  Animated,
  Platform,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { COLORS } from "@/constants/colors";

const ROUNDS = [
  {
    letters: ["S", "T", "A", "R", "E", "C", "N"],
    words: ["STAR", "STARE", "CREST", "TRACE", "CRANE", "CENT", "CANE", "TERN", "NEAR", "EARN", "RATE"],
    hint: "Celestial vibes",
  },
  {
    letters: ["O", "C", "E", "A", "N", "W", "V"],
    words: ["OCEAN", "WAVE", "COVE", "OVEN", "VANE", "ONCE", "CONE", "CAVE"],
    hint: "Water world",
  },
  {
    letters: ["L", "I", "G", "H", "T", "N", "S"],
    words: ["LIGHT", "NIGHT", "STING", "THING", "HINT", "SING", "SHIN", "SIGH", "TINS"],
    hint: "Illuminated",
  },
  {
    letters: ["P", "L", "A", "N", "E", "T", "S"],
    words: ["PLANET", "PLANT", "PLATE", "SLANT", "PANEL", "TALES", "LANES", "PLANE"],
    hint: "Cosmic scale",
  },
];

const CIRCLE_RADIUS = 110;

function getLetterPositions(count: number, cx: number, cy: number) {
  return Array.from({ length: count }, (_, i) => {
    const angle = (2 * Math.PI * i) / count - Math.PI / 2;
    return {
      x: cx + CIRCLE_RADIUS * Math.cos(angle),
      y: cy + CIRCLE_RADIUS * Math.sin(angle),
    };
  });
}

export default function WordConnectScreen() {
  const insets = useSafeAreaInsets();
  const [roundIndex, setRoundIndex] = useState(0);
  const round = ROUNDS[roundIndex];
  const [selected, setSelected] = useState<number[]>([]);
  const [found, setFound] = useState<string[]>([]);
  const [current, setCurrent] = useState("");
  const [result, setResult] = useState<"" | "correct" | "wrong" | "short">("");
  const [score, setScore] = useState(0);
  const [wins, setWins] = useState(0);
  const [containerSize, setContainerSize] = useState({ w: 300, h: 300 });
  const resultAnim = useRef(new Animated.Value(0)).current;
  const letterAnims = useRef(round.letters.map(() => new Animated.Value(1))).current;

  const cx = containerSize.w / 2;
  const cy = containerSize.h / 2;
  const positions = getLetterPositions(round.letters.length, cx, cy);

  useEffect(() => {
    AsyncStorage.getItem("wordconnect_wins").then(v => v && setWins(parseInt(v)));
  }, []);

  useEffect(() => {
    letterAnims.forEach((a, i) => {
      setTimeout(() => {
        Animated.spring(a, { toValue: 1, friction: 4, tension: 100, useNativeDriver: true }).start();
      }, i * 60);
    });
  }, [roundIndex]);

  const showResult = (type: "correct" | "wrong" | "short") => {
    setResult(type);
    Animated.sequence([
      Animated.timing(resultAnim, { toValue: 1, duration: 150, useNativeDriver: true }),
      Animated.timing(resultAnim, { toValue: 0, duration: 500, useNativeDriver: true }),
    ]).start();
    setTimeout(() => setResult(""), 700);
  };

  const submitWord = useCallback(() => {
    if (selected.length < 2) {
      setSelected([]);
      setCurrent("");
      return;
    }
    const word = selected.map(i => round.letters[i]).join("");
    if (word.length < 2) {
      setSelected([]); setCurrent(""); return;
    }
    if (found.includes(word)) {
      showResult("short");
      setSelected([]); setCurrent(""); return;
    }
    if (round.words.includes(word)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showResult("correct");
      const newFound = [...found, word];
      setFound(newFound);
      const pts = word.length * 20;
      setScore(s => s + pts);
      letterAnims.forEach(a => {
        Animated.sequence([
          Animated.timing(a, { toValue: 1.2, duration: 100, useNativeDriver: true }),
          Animated.timing(a, { toValue: 1, duration: 100, useNativeDriver: true }),
        ]).start();
      });
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showResult("wrong");
    }
    setSelected([]);
    setCurrent("");
  }, [selected, round, found, letterAnims]);

  const getLetterIndexAt = (px: number, py: number): number => {
    for (let i = 0; i < positions.length; i++) {
      const dx = px - positions[i].x;
      const dy = py - positions[i].y;
      if (Math.sqrt(dx * dx + dy * dy) < 32) return i;
    }
    return -1;
  };

  const panRef = useRef({ x: 0, y: 0 });

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        const { locationX, locationY } = e.nativeEvent;
        panRef.current = { x: locationX, y: locationY };
        const idx = getLetterIndexAt(locationX, locationY);
        if (idx !== -1) {
          setSelected([idx]);
          setCurrent(round.letters[idx]);
        }
      },
      onPanResponderMove: (e) => {
        const { locationX, locationY } = e.nativeEvent;
        const idx = getLetterIndexAt(locationX, locationY);
        if (idx !== -1) {
          setSelected(prev => {
            if (prev.includes(idx)) return prev;
            const next = [...prev, idx];
            setCurrent(next.map(i => round.letters[i]).join(""));
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            return next;
          });
        }
      },
      onPanResponderRelease: () => {
        submitWord();
      },
    })
  ).current;

  const nextRound = () => {
    const next = (roundIndex + 1) % ROUNDS.length;
    setRoundIndex(next);
    setFound([]);
    setCurrent("");
    setSelected([]);
    const newWins = wins + 1;
    setWins(newWins);
    AsyncStorage.setItem("wordconnect_wins", String(newWins));
    letterAnims.forEach(a => a.setValue(0));
  };

  const allFound = ROUNDS[roundIndex].words.filter(w => found.includes(w));
  const progress = allFound.length / round.words.length;

  const resultColor = result === "correct" ? COLORS.green : result === "wrong" ? COLORS.red : COLORS.yellow;
  const resultText = result === "correct" ? "NICE!" : result === "wrong" ? "NOT A WORD" : "ALREADY FOUND";

  return (
    <View style={[styles.container, { paddingTop: Platform.OS === "web" ? 67 : insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color="#00E5CC" />
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>WORD CONNECT</Text>
          <Text style={[styles.headerSub, { color: "#00E5CC" }]}>{round.hint}</Text>
        </View>
        <View style={styles.statsBox}>
          <Text style={[styles.statsScore, { color: "#00E5CC" }]}>{score}</Text>
          <View style={styles.winsRow}>
            <Ionicons name="trophy" size={11} color={COLORS.yellow} />
            <Text style={styles.winsText}>{wins}</Text>
          </View>
        </View>
      </View>

      <View style={styles.progressContainer}>
        <View style={[styles.progressBar, { width: `${progress * 100}%` as any }]} />
        <Text style={styles.progressLabel}>{allFound.length}/{round.words.length} WORDS</Text>
      </View>

      <View style={styles.currentWordContainer}>
        <Animated.Text style={[styles.currentWord, result && { color: resultColor, opacity: resultAnim }]}>
          {current || (result ? resultText : "SWIPE TO CONNECT")}
        </Animated.Text>
      </View>

      <View
        style={styles.circleContainer}
        onLayout={e => setContainerSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        {...panResponder.panHandlers}
      >
        {selected.length > 1 && selected.map((idx, i) => {
          if (i === 0) return null;
          const from = positions[selected[i - 1]];
          const to = positions[idx];
          const dx = to.x - from.x;
          const dy = to.y - from.y;
          const len = Math.sqrt(dx * dx + dy * dy);
          const angle = Math.atan2(dy, dx) * 180 / Math.PI;
          return (
            <View
              key={`line-${i}`}
              style={{
                position: "absolute",
                left: from.x,
                top: from.y - 2,
                width: len,
                height: 4,
                backgroundColor: "#00E5CC60",
                borderRadius: 2,
                transform: [{ rotate: `${angle}deg` }, { translateX: 0 }],
                transformOrigin: "left center",
              }}
            />
          );
        })}

        {positions.map((pos, i) => {
          const isSelected = selected.includes(i);
          const anim = letterAnims[i];
          return (
            <Animated.View
              key={i}
              style={[
                styles.letterCircle,
                {
                  left: pos.x - 28,
                  top: pos.y - 28,
                  backgroundColor: isSelected ? "#00E5CC25" : COLORS.surfaceElevated,
                  borderColor: isSelected ? "#00E5CC" : COLORS.borderBright,
                  transform: [{ scale: anim }],
                },
              ]}
            >
              <Text style={[styles.letterText, isSelected && { color: "#00E5CC" }]}>
                {round.letters[i]}
              </Text>
            </Animated.View>
          );
        })}

        <Pressable
          style={styles.centerCircle}
          onPress={submitWord}
        >
          <Text style={styles.centerIcon}>✓</Text>
        </Pressable>
      </View>

      <View style={[styles.foundWordsSection, { paddingBottom: Platform.OS === "web" ? 34 : insets.bottom + 8 }]}>
        <View style={styles.foundHeader}>
          <Text style={styles.foundLabel}>FOUND WORDS</Text>
          {allFound.length === round.words.length && (
            <Pressable onPress={nextRound} style={styles.nextBtn}>
              <Text style={styles.nextBtnText}>NEXT ROUND</Text>
              <Ionicons name="arrow-forward" size={12} color={COLORS.bg} />
            </Pressable>
          )}
        </View>
        <View style={styles.foundChips}>
          {round.words.map(word => (
            <View
              key={word}
              style={[
                styles.wordChip,
                found.includes(word) && { backgroundColor: "#00E5CC20", borderColor: "#00E5CC" },
              ]}
            >
              <Text style={[styles.wordChipText, found.includes(word) && { color: "#00E5CC" }]}>
                {found.includes(word) ? word : "·".repeat(word.length)}
              </Text>
            </View>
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
  headerSub: { fontSize: 10, fontFamily: "Inter_400Regular", letterSpacing: 1 },
  statsBox: { width: 60, alignItems: "flex-end" },
  statsScore: { fontSize: 18, fontFamily: "Inter_700Bold" },
  winsRow: { flexDirection: "row", alignItems: "center", gap: 3 },
  winsText: { fontSize: 11, fontFamily: "Inter_700Bold", color: COLORS.yellow },
  progressContainer: {
    height: 3,
    backgroundColor: COLORS.border,
    position: "relative",
  },
  progressBar: { height: 3, backgroundColor: "#00E5CC", borderRadius: 2 },
  progressLabel: {
    position: "absolute",
    right: 8,
    top: 6,
    fontSize: 9,
    fontFamily: "Inter_700Bold",
    color: COLORS.textMuted,
    letterSpacing: 1,
  },
  currentWordContainer: {
    alignItems: "center",
    paddingVertical: 16,
    minHeight: 52,
  },
  currentWord: {
    fontSize: 26,
    fontFamily: "Inter_700Bold",
    color: COLORS.text,
    letterSpacing: 4,
    textAlign: "center",
  },
  circleContainer: {
    flex: 1,
    position: "relative",
    marginHorizontal: 20,
  },
  letterCircle: {
    position: "absolute",
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  letterText: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    color: COLORS.text,
  },
  centerCircle: {
    position: "absolute",
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#00E5CC20",
    borderWidth: 2,
    borderColor: "#00E5CC",
    alignItems: "center",
    justifyContent: "center",
  },
  centerIcon: {
    fontSize: 24,
    color: "#00E5CC",
    fontFamily: "Inter_700Bold",
  },
  foundWordsSection: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 8,
  },
  foundHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  foundLabel: { fontSize: 10, fontFamily: "Inter_700Bold", color: COLORS.textMuted, letterSpacing: 2 },
  nextBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#00E5CC",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  nextBtnText: { fontSize: 11, fontFamily: "Inter_700Bold", color: COLORS.bg, letterSpacing: 1 },
  foundChips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  wordChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  wordChipText: {
    fontSize: 13,
    fontFamily: "Inter_700Bold",
    color: COLORS.textMuted,
    letterSpacing: 1.5,
  },
});
