import React, { useState, useRef, useCallback, useEffect } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Animated,
  PanResponder,
  Platform,
  ScrollView,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { COLORS } from "@/constants/colors";

type ShapeType = "circle" | "square" | "triangle" | "diamond";

interface BinDef {
  id: string;
  color: string;
  colorName: string;
  shape: ShapeType;
  letter: string;
  label: string;
  iconBg: string;
}

interface ItemDef {
  id: string;
  color: string;
  colorName: string;
  shape: ShapeType;
  letter: string;
  binId: string;
  isCorrect: boolean;
}

const BIN_DEFS: BinDef[] = [
  { id: "red-circle", color: COLORS.red, colorName: "RED", shape: "circle", letter: "R", label: "RED", iconBg: "#2A0A0A" },
  { id: "blue-square", color: COLORS.cyan, colorName: "BLUE", shape: "square", letter: "B", label: "BLUE", iconBg: "#0A1A2A" },
  { id: "green-tri", color: COLORS.green, colorName: "GREEN", shape: "triangle", letter: "G", label: "GREEN", iconBg: "#0A2A0A" },
  { id: "yellow-dia", color: COLORS.yellow, colorName: "YELLOW", shape: "diamond", letter: "Y", label: "YELLOW", iconBg: "#2A2A0A" },
];

const generateItems = (level: number): ItemDef[] => {
  const correctItems: ItemDef[] = BIN_DEFS.map(bin => ({
    id: `${bin.id}-correct-${Date.now()}-${Math.random()}`,
    color: bin.color,
    colorName: bin.colorName,
    shape: bin.shape,
    letter: bin.letter,
    binId: bin.id,
    isCorrect: true,
  }));

  const distractors: ItemDef[] = [
    { id: `d1-${Date.now()}`, color: COLORS.red, colorName: "RED", shape: "square", letter: "S", binId: "", isCorrect: false },
    { id: `d2-${Date.now()}`, color: COLORS.cyan, colorName: "BLUE", shape: "circle", letter: "C", binId: "", isCorrect: false },
    { id: `d3-${Date.now()}`, color: COLORS.green, colorName: "GREEN", shape: "diamond", letter: "D", binId: "", isCorrect: false },
    { id: `d4-${Date.now()}`, color: COLORS.yellow, colorName: "YELLOW", shape: "triangle", letter: "T", binId: "", isCorrect: false },
  ];

  const extra: ItemDef[] = level >= 2 ? [
    { id: `e1-${Date.now()}`, color: COLORS.red, colorName: "RED", shape: "circle", letter: "X", binId: "", isCorrect: false },
    { id: `e2-${Date.now()}`, color: COLORS.cyan, colorName: "BLUE", shape: "square", letter: "Z", binId: "", isCorrect: false },
  ] : [];

  const all = [...correctItems, ...distractors, ...extra];
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all;
};

function ShapeView({ shape, color, letter, size = 52 }: { shape: ShapeType; color: string; letter: string; size?: number }) {
  const s = size;
  if (shape === "circle") {
    return (
      <View style={{ width: s, height: s, borderRadius: s / 2, backgroundColor: color + "25", borderWidth: 2.5, borderColor: color, alignItems: "center", justifyContent: "center", shadowColor: color, shadowOpacity: 0.5, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } }}>
        <Text style={{ fontSize: s * 0.38, fontFamily: "Inter_700Bold", color }}>{letter}</Text>
      </View>
    );
  }
  if (shape === "square") {
    return (
      <View style={{ width: s, height: s, borderRadius: 8, backgroundColor: color + "25", borderWidth: 2.5, borderColor: color, alignItems: "center", justifyContent: "center", shadowColor: color, shadowOpacity: 0.5, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } }}>
        <Text style={{ fontSize: s * 0.38, fontFamily: "Inter_700Bold", color }}>{letter}</Text>
      </View>
    );
  }
  if (shape === "triangle") {
    return (
      <View style={{ width: s, height: s, alignItems: "center", justifyContent: "center" }}>
        <View style={{ width: 0, height: 0, borderLeftWidth: s / 2, borderRightWidth: s / 2, borderBottomWidth: s * 0.85, borderLeftColor: "transparent", borderRightColor: "transparent", borderBottomColor: color + "40", position: "absolute", top: 0 }} />
        <View style={{ width: 0, height: 0, borderLeftWidth: s / 2 - 3, borderRightWidth: s / 2 - 3, borderBottomWidth: s * 0.85 - 3, borderLeftColor: "transparent", borderRightColor: "transparent", borderBottomColor: color + "20", position: "absolute", top: 4 }} />
        <Text style={{ fontSize: s * 0.32, fontFamily: "Inter_700Bold", color, marginTop: s * 0.25, zIndex: 10 }}>{letter}</Text>
      </View>
    );
  }
  if (shape === "diamond") {
    return (
      <View style={{ width: s, height: s, alignItems: "center", justifyContent: "center" }}>
        <View style={{ width: s * 0.65, height: s * 0.65, backgroundColor: color + "25", borderWidth: 2.5, borderColor: color, transform: [{ rotate: "45deg" }], shadowColor: color, shadowOpacity: 0.5, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } }} />
        <Text style={{ position: "absolute", fontSize: s * 0.34, fontFamily: "Inter_700Bold", color }}>{letter}</Text>
      </View>
    );
  }
  return null;
}

function BinIcon({ bin }: { bin: BinDef }) {
  return (
    <View style={{ width: 30, height: 30, alignItems: "center", justifyContent: "center" }}>
      <ShapeView shape={bin.shape} color={bin.color} letter={bin.letter} size={28} />
    </View>
  );
}

interface DraggableItemProps {
  item: ItemDef;
  onDrop: (itemId: string, x: number, y: number) => void;
  isDropped: boolean;
  isWrong: boolean;
}

function DraggableItem({ item, onDrop, isDropped, isWrong }: DraggableItemProps) {
  const pan = useRef(new Animated.ValueXY()).current;
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const isDroppedRef = useRef(isDropped);
  const onDropRef = useRef(onDrop);
  const itemRef = useRef(item);

  isDroppedRef.current = isDropped;
  onDropRef.current = onDrop;
  itemRef.current = item;

  useEffect(() => {
    if (isWrong) {
      Animated.sequence([
        Animated.timing(shakeAnim, { toValue: 12, duration: 60, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: -12, duration: 60, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: 8, duration: 60, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: 0, duration: 60, useNativeDriver: true }),
      ]).start(() => {
        Animated.spring(pan, { toValue: { x: 0, y: 0 }, friction: 5, useNativeDriver: false }).start();
      });
    }
  }, [isWrong]);

  useEffect(() => {
    if (isDropped) {
      Animated.parallel([
        Animated.timing(scale, { toValue: 0, duration: 300, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0, duration: 300, useNativeDriver: true }),
      ]).start();
    }
  }, [isDropped]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !isDroppedRef.current,
      onPanResponderGrant: () => {
        pan.setOffset({ x: (pan.x as any)._value, y: (pan.y as any)._value });
        pan.setValue({ x: 0, y: 0 });
        Animated.spring(scale, { toValue: 1.15, friction: 5, useNativeDriver: true }).start();
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      },
      onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], { useNativeDriver: false }),
      onPanResponderRelease: (evt, gesture) => {
        pan.flattenOffset();
        Animated.spring(scale, { toValue: 1, friction: 5, useNativeDriver: true }).start();
        onDropRef.current(itemRef.current.id, gesture.moveX, gesture.moveY);
      },
    })
  ).current;

  return (
    <Animated.View
      {...panResponder.panHandlers}
      style={[
        styles.draggable,
        {
          transform: [
            { translateX: pan.x },
            { translateY: pan.y },
            { scale },
            { translateX: shakeAnim },
          ],
          opacity,
          zIndex: 999,
        },
      ]}
    >
      <View style={[styles.itemCard, { borderColor: item.color + "50", backgroundColor: item.color + "10" }]}>
        <ShapeView shape={item.shape} color={item.color} letter={item.letter} size={44} />
      </View>
    </Animated.View>
  );
}

export default function SortMatchScreen() {
  const insets = useSafeAreaInsets();
  const [level, setLevel] = useState(1);
  const [items, setItems] = useState<ItemDef[]>(() => generateItems(1));
  const [droppedSet, setDroppedSet] = useState<Set<string>>(new Set());
  const [wrongSet, setWrongSet] = useState<Set<string>>(new Set());
  const [binGlow, setBinGlow] = useState<Record<string, "idle" | "success" | "error">>({});
  const [score, setScore] = useState(0);
  const [totalScore, setTotalScore] = useState(0);
  const [gameState, setGameState] = useState<"playing" | "won">("playing");
  const binLayoutsRef = useRef<Record<string, { x: number; y: number; width: number; height: number }>>({});
  const binGlowAnims = useRef<Record<string, Animated.Value>>({});
  const binViewRefs = useRef<Record<string, View | null>>({});

  BIN_DEFS.forEach(bin => {
    if (!binGlowAnims.current[bin.id]) {
      binGlowAnims.current[bin.id] = new Animated.Value(0);
    }
  });

  useEffect(() => {
    AsyncStorage.getItem("sortmatch_score").then(v => v && setTotalScore(parseInt(v)));
  }, []);

  const correctCount = items.filter(i => i.isCorrect).length;
  const droppedCorrectCount = items.filter(i => i.isCorrect && droppedSet.has(i.id)).length;

  useEffect(() => {
    if (droppedCorrectCount > 0 && droppedCorrectCount === correctCount && gameState === "playing") {
      setGameState("won");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const newTotal = totalScore + score + level * 100;
      setTotalScore(newTotal);
      AsyncStorage.setItem("sortmatch_score", String(newTotal));
    }
  }, [droppedCorrectCount, correctCount, gameState, score, level, totalScore]);

  const flashBin = (binId: string, type: "success" | "error") => {
    const anim = binGlowAnims.current[binId];
    if (!anim) return;
    Animated.sequence([
      Animated.timing(anim, { toValue: 1, duration: 150, useNativeDriver: false }),
      Animated.timing(anim, { toValue: 0, duration: 400, useNativeDriver: false }),
    ]).start();
    setBinGlow(prev => ({ ...prev, [binId]: type }));
    setTimeout(() => setBinGlow(prev => ({ ...prev, [binId]: "idle" })), 600);
  };

  const handleDrop = useCallback((itemId: string, dropX: number, dropY: number) => {
    const item = items.find(i => i.id === itemId);
    if (!item || droppedSet.has(itemId)) return;

    let matchedBinId: string | null = null;
    for (const bin of BIN_DEFS) {
      const layout = binLayoutsRef.current[bin.id];
      if (!layout) continue;
      if (
        dropX >= layout.x &&
        dropX <= layout.x + layout.width &&
        dropY >= layout.y &&
        dropY <= layout.y + layout.height
      ) {
        matchedBinId = bin.id;
        break;
      }
    }

    if (!matchedBinId) return;

    if (item.binId === matchedBinId && item.isCorrect) {
      flashBin(matchedBinId, "success");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setDroppedSet(prev => new Set([...prev, itemId]));
      setScore(s => s + 50);
    } else {
      flashBin(matchedBinId, "error");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setWrongSet(prev => {
        const next = new Set([...prev, itemId]);
        setTimeout(() => setWrongSet(p => { const n = new Set(p); n.delete(itemId); return n; }), 500);
        return next;
      });
    }
  }, [items, droppedSet]);

  const nextLevel = () => {
    const nextLvl = level + 1;
    setLevel(nextLvl);
    setItems(generateItems(nextLvl));
    setDroppedSet(new Set());
    setWrongSet(new Set());
    setGameState("playing");
    setScore(0);
    setBinGlow({});
  };

  const resetGame = () => {
    setLevel(1);
    setItems(generateItems(1));
    setDroppedSet(new Set());
    setWrongSet(new Set());
    setGameState("playing");
    setScore(0);
    setBinGlow({});
  };

  return (
    <View style={[styles.container, { paddingTop: Platform.OS === "web" ? 67 : insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={COLORS.pink} />
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>SORT & MATCH</Text>
          <Text style={[styles.headerSub, { color: COLORS.pink }]}>LEVEL {level}</Text>
        </View>
        <View style={styles.scoreBox}>
          <Text style={styles.scoreLabel}>SCORE</Text>
          <Text style={styles.scoreValue}>{totalScore + score}</Text>
        </View>
      </View>

      {gameState === "won" && (
        <View style={styles.wonBanner}>
          <Text style={styles.wonText}>LEVEL COMPLETE!</Text>
          <View style={styles.wonBtns}>
            <Pressable onPress={nextLevel} style={[styles.wonBtn, { backgroundColor: COLORS.green }]}>
              <Text style={styles.wonBtnText}>NEXT</Text>
              <Ionicons name="arrow-forward" size={14} color={COLORS.bg} />
            </Pressable>
            <Pressable onPress={resetGame} style={[styles.wonBtn, { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border }]}>
              <Ionicons name="refresh" size={14} color={COLORS.text} />
              <Text style={[styles.wonBtnText, { color: COLORS.text }]}>RESTART</Text>
            </Pressable>
          </View>
        </View>
      )}

      <View style={styles.progressBar}>
        <View style={[styles.progressFill, { width: `${(droppedCorrectCount / correctCount) * 100}%` as any, backgroundColor: COLORS.pink }]} />
      </View>

      <View style={styles.instructions}>
        <Text style={styles.instructionText}>
          Drag shapes to their matching bins  •  Match color + shape + letter
        </Text>
      </View>

      <View style={styles.itemsArea}>
        <View style={styles.itemsGrid}>
          {items.map((item) => (
            <DraggableItem
              key={item.id}
              item={item}
              onDrop={handleDrop}
              isDropped={droppedSet.has(item.id)}
              isWrong={wrongSet.has(item.id)}
            />
          ))}
        </View>
      </View>

      <View style={[styles.binsArea, { paddingBottom: Platform.OS === "web" ? 34 : insets.bottom + 12 }]}>
        <Text style={styles.binsLabel}>BINS — DROP HERE</Text>
        <View style={styles.binsRow}>
          {BIN_DEFS.map((bin) => {
            const glowAnim = binGlowAnims.current[bin.id];
            const glowState = binGlow[bin.id] || "idle";
            const glowColor = glowState === "success" ? COLORS.green : glowState === "error" ? COLORS.red : bin.color;

            return (
              <Animated.View
                key={bin.id}
                ref={(ref) => { if (ref) binViewRefs.current[bin.id] = ref as any; }}
                onLayout={() => {
                  setTimeout(() => {
                    const viewRef = binViewRefs.current[bin.id] as any;
                    if (viewRef?.measure) {
                      viewRef.measure((_fx: number, _fy: number, w: number, h: number, px: number, py: number) => {
                        binLayoutsRef.current[bin.id] = { x: px, y: py, width: w, height: h };
                      });
                    }
                  }, 100);
                }}
                style={[
                  styles.bin,
                  {
                    borderColor: glowAnim
                      ? glowAnim.interpolate({ inputRange: [0, 1], outputRange: [bin.color + "40", glowColor] })
                      : bin.color + "40",
                    backgroundColor: glowAnim
                      ? glowAnim.interpolate({ inputRange: [0, 1], outputRange: [bin.color + "10", glowColor + "25"] })
                      : bin.color + "10",
                  },
                ]}
              >
                <BinIcon bin={bin} />
                <Text style={[styles.binLabel, { color: bin.color }]}>{bin.letter}</Text>
                <Text style={[styles.binSubLabel, { color: bin.color + "80" }]}>{bin.label}</Text>
                {droppedSet.has(items.find(i => i.binId === bin.id && i.isCorrect)?.id ?? "") && (
                  <View style={styles.binCheck}>
                    <Ionicons name="checkmark-circle" size={18} color={COLORS.green} />
                  </View>
                )}
              </Animated.View>
            );
          })}
        </View>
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
  scoreBox: {
    width: 70,
    alignItems: "flex-end",
  },
  scoreLabel: {
    fontSize: 9,
    fontFamily: "Inter_700Bold",
    color: COLORS.textMuted,
    letterSpacing: 2,
  },
  scoreValue: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
    color: COLORS.pink,
  },
  progressBar: {
    height: 3,
    backgroundColor: COLORS.border,
  },
  progressFill: {
    height: 3,
    borderRadius: 2,
  },
  instructions: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    alignItems: "center",
  },
  instructionText: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: COLORS.textMuted,
    textAlign: "center",
    letterSpacing: 0.5,
  },
  wonBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: "#0A2A0A",
    borderBottomWidth: 1,
    borderBottomColor: COLORS.green + "40",
  },
  wonText: {
    fontSize: 15,
    fontFamily: "Inter_700Bold",
    color: COLORS.green,
    letterSpacing: 1.5,
  },
  wonBtns: {
    flexDirection: "row",
    gap: 8,
  },
  wonBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  wonBtnText: {
    fontSize: 11,
    fontFamily: "Inter_700Bold",
    color: COLORS.bg,
    letterSpacing: 1,
  },
  itemsArea: {
    flex: 1,
    paddingHorizontal: 16,
    justifyContent: "center",
  },
  itemsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  draggable: {
    zIndex: 999,
  },
  itemCard: {
    width: 68,
    height: 68,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  binsArea: {
    paddingHorizontal: 12,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 8,
  },
  binsLabel: {
    fontSize: 9,
    fontFamily: "Inter_700Bold",
    color: COLORS.textMuted,
    letterSpacing: 3,
    textAlign: "center",
  },
  binsRow: {
    flexDirection: "row",
    gap: 8,
  },
  bin: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    gap: 4,
    position: "relative",
    minHeight: 90,
  },
  binLabel: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    letterSpacing: 2,
  },
  binSubLabel: {
    fontSize: 9,
    fontFamily: "Inter_700Bold",
    letterSpacing: 1.5,
  },
  binCheck: {
    position: "absolute",
    top: 6,
    right: 6,
  },
});
