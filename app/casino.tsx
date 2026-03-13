import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Animated,
  Platform,
  ScrollView,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { COLORS } from "@/constants/colors";

const SYMBOLS = [
  { id: "cherry", icon: "🍒", color: COLORS.red, pts: 2, label: "CHERRY" },
  { id: "lemon", icon: "🍋", color: COLORS.yellow, pts: 3, label: "LEMON" },
  { id: "orange", icon: "🍊", color: COLORS.orange, pts: 4, label: "ORANGE" },
  { id: "diamond", icon: "💎", color: COLORS.cyan, pts: 8, label: "DIAMOND" },
  { id: "seven", icon: "7️⃣", color: COLORS.red, pts: 15, label: "LUCKY 7" },
  { id: "star", icon: "⭐", color: COLORS.yellow, pts: 20, label: "STAR" },
  { id: "gold", icon: "🪙", color: "#FFD700", pts: 12, label: "GOLD" },
  { id: "bell", icon: "🔔", color: COLORS.orange, pts: 6, label: "BELL" },
];

const REEL_VISIBLE = 3;
const SYMBOL_H = 80;

function randomSymbol() {
  return SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)];
}

function spinReel(): typeof SYMBOLS[0][] {
  return Array.from({ length: 20 }, () => randomSymbol());
}

const BET_OPTIONS = [5, 10, 25, 50, 100];

const PAYOUTS: Record<string, number> = {
  "3same": 10,
  "2same": 2,
  "3star": 50,
  "3seven": 100,
};

interface WinResult {
  type: string;
  multiplier: number;
  symbols: string[];
  message: string;
}

function evaluateSpin(results: typeof SYMBOLS[0][]): WinResult | null {
  const ids = results.map(r => r.id);
  if (ids[0] === ids[1] && ids[1] === ids[2]) {
    if (ids[0] === "seven") return { type: "3seven", multiplier: 100, symbols: ids, message: "JACKPOT! TRIPLE LUCKY 7!" };
    if (ids[0] === "star") return { type: "3star", multiplier: 50, symbols: ids, message: "MEGA WIN! TRIPLE STAR!" };
    if (ids[0] === "diamond") return { type: "3same", multiplier: 15, symbols: ids, message: "BIG WIN! TRIPLE DIAMOND!" };
    return { type: "3same", multiplier: 10, symbols: ids, message: `WIN! TRIPLE ${results[0].label}!` };
  }
  if (ids[0] === ids[1] || ids[1] === ids[2] || ids[0] === ids[2]) {
    return { type: "2same", multiplier: 2, symbols: ids, message: "PAIR! SMALL WIN!" };
  }
  return null;
}

export default function CasinoScreen() {
  const insets = useSafeAreaInsets();
  const [coins, setCoins] = useState(500);
  const [bet, setBet] = useState(10);
  const [spinning, setSpinning] = useState(false);
  const [reels, setReels] = useState([spinReel(), spinReel(), spinReel()]);
  const [result, setResult] = useState<WinResult | null>(null);
  const [resultIndices, setResultIndices] = useState([0, 0, 0]);
  const [winHistory, setWinHistory] = useState<{ coins: number; msg: string }[]>([]);
  const [totalWon, setTotalWon] = useState(0);
  const [totalSpins, setTotalSpins] = useState(0);
  const reelAnims = useRef([
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
  ]).current;
  const winAnim = useRef(new Animated.Value(0)).current;
  const coinAnim = useRef(new Animated.Value(1)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    AsyncStorage.getItem("casino_data").then(v => {
      if (v) {
        const data = JSON.parse(v);
        setCoins(data.coins ?? 500);
        setTotalWon(data.totalWon ?? 0);
        setTotalSpins(data.totalSpins ?? 0);
      }
    });

    Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, { toValue: 1, duration: 1500, useNativeDriver: true }),
        Animated.timing(glowAnim, { toValue: 0, duration: 1500, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  const saveData = useCallback((c: number, tw: number, ts: number) => {
    AsyncStorage.setItem("casino_data", JSON.stringify({ coins: c, totalWon: tw, totalSpins: ts }));
  }, []);

  const spin = useCallback(() => {
    if (spinning || coins < bet) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    setSpinning(true);
    setResult(null);
    const newCoins = coins - bet;
    setCoins(newCoins);

    const newReels = [spinReel(), spinReel(), spinReel()];
    const finalIndices = newReels.map(reel => Math.floor(reel.length - REEL_VISIBLE));
    setReels(newReels);

    reelAnims.forEach(anim => anim.setValue(0));

    const spinDurations = [800, 1100, 1400];

    const anims = reelAnims.map((anim, i) =>
      Animated.timing(anim, {
        toValue: -(finalIndices[i] * SYMBOL_H),
        duration: spinDurations[i],
        useNativeDriver: true,
      })
    );

    Animated.stagger(200, anims).start(() => {
      const spinResult = newReels.map((reel, i) => reel[finalIndices[i]]);
      setResultIndices(finalIndices);
      const win = evaluateSpin(spinResult);
      const newTotalSpins = totalSpins + 1;

      let finalCoins = newCoins;
      let newTotalWon = totalWon;

      if (win) {
        const earned = bet * win.multiplier;
        finalCoins = newCoins + earned;
        newTotalWon = totalWon + earned;
        setCoins(finalCoins);
        setTotalWon(newTotalWon);
        setWinHistory(prev => [{ coins: earned, msg: win.message }, ...prev].slice(0, 5));
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Animated.sequence([
          Animated.timing(winAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
          Animated.timing(winAnim, { toValue: 0.7, duration: 100, useNativeDriver: true }),
          Animated.timing(winAnim, { toValue: 1, duration: 100, useNativeDriver: true }),
          Animated.delay(2000),
          Animated.timing(winAnim, { toValue: 0, duration: 400, useNativeDriver: true }),
        ]).start();
      }

      Animated.sequence([
        Animated.timing(coinAnim, { toValue: 1.2, duration: 100, useNativeDriver: true }),
        Animated.timing(coinAnim, { toValue: 1, duration: 100, useNativeDriver: true }),
      ]).start();

      setResult(win);
      setTotalSpins(newTotalSpins);
      setSpinning(false);
      saveData(finalCoins, newTotalWon, newTotalSpins);

      if (finalCoins <= 0) {
        setTimeout(() => setCoins(100), 2000);
        setTimeout(() => {
          setCoins(100);
          saveData(100, newTotalWon, newTotalSpins);
        }, 2000);
      }
    });
  }, [spinning, coins, bet, reelAnims, winAnim, coinAnim, totalSpins, totalWon, saveData]);

  const glowOpacity = glowAnim.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] });

  const getReelSymbols = (reel: typeof SYMBOLS[0][], idx: number) => {
    const start = Math.max(0, idx - 1);
    return reel.slice(start, start + REEL_VISIBLE);
  };

  return (
    <View style={[styles.container, { paddingTop: Platform.OS === "web" ? 67 : insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color="#FFD700" />
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>CASINO CHALLENGER</Text>
          <Text style={styles.headerSub}>LUCKY</Text>
        </View>
        <Animated.View style={[styles.coinBox, { transform: [{ scale: coinAnim }] }]}>
          <Ionicons name="diamond" size={16} color="#FFD700" />
          <Text style={styles.coinText}>{coins}</Text>
        </Animated.View>
      </View>

      <View style={styles.statsBar}>
        <View style={styles.statItem}>
          <Text style={styles.statLabel}>SPINS</Text>
          <Text style={styles.statValue}>{totalSpins}</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statLabel}>TOTAL WON</Text>
          <Text style={[styles.statValue, { color: COLORS.green }]}>{totalWon}</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statLabel}>BEST BET</Text>
          <Text style={[styles.statValue, { color: "#FFD700" }]}>{bet}</Text>
        </View>
      </View>

      <View style={styles.machineBody}>
        <Animated.View style={[styles.glowRing, { opacity: glowOpacity }]} />

        <Animated.View
          style={[
            styles.winBanner,
            {
              opacity: winAnim,
              transform: [{ scale: winAnim.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }],
            },
          ]}
        >
          <Text style={styles.winText}>{result?.message ?? ""}</Text>
        </Animated.View>

        <View style={styles.reelsContainer}>
          {[0, 1, 2].map(reelIdx => (
            <View key={reelIdx} style={styles.reelWindow}>
              <View style={styles.reelMask}>
                <Animated.View
                  style={[
                    styles.reelTrack,
                    { transform: [{ translateY: reelAnims[reelIdx] }] },
                  ]}
                >
                  {reels[reelIdx].map((sym, i) => (
                    <View
                      key={i}
                      style={[
                        styles.symbolCell,
                        i === resultIndices[reelIdx] && !spinning && result && {
                          borderColor: sym.color,
                          backgroundColor: sym.color + "20",
                        },
                      ]}
                    >
                      <Text style={styles.symbolIcon}>{sym.icon}</Text>
                    </View>
                  ))}
                </Animated.View>
              </View>
              <View style={styles.reelLine} pointerEvents="none" />
            </View>
          ))}
        </View>

        <View style={styles.paylineIndicator}>
          <View style={styles.paylineArrow} />
          <Text style={styles.paylineText}>PAYLINE</Text>
          <View style={styles.paylineArrow} />
        </View>
      </View>

      <View style={styles.betRow}>
        <Text style={styles.betLabel}>BET</Text>
        {BET_OPTIONS.map(b => (
          <Pressable
            key={b}
            onPress={() => { if (!spinning) { setBet(b); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } }}
            style={[styles.betBtn, bet === b && { backgroundColor: "#FFD70030", borderColor: "#FFD700" }]}
          >
            <Text style={[styles.betBtnText, bet === b && { color: "#FFD700" }]}>{b}</Text>
          </Pressable>
        ))}
      </View>

      <Pressable
        onPress={spin}
        disabled={spinning || coins < bet}
        style={[
          styles.spinBtn,
          (spinning || coins < bet) && { opacity: 0.5 },
        ]}
      >
        <Ionicons name={spinning ? "refresh" : "play"} size={22} color={COLORS.bg} />
        <Text style={styles.spinBtnText}>{spinning ? "SPINNING..." : `SPIN  —  ${bet} COINS`}</Text>
      </Pressable>

      {winHistory.length > 0 && (
        <View style={[styles.historySection, { paddingBottom: Platform.OS === "web" ? 34 : insets.bottom + 8 }]}>
          <Text style={styles.historyLabel}>RECENT WINS</Text>
          {winHistory.map((w, i) => (
            <View key={i} style={styles.historyItem}>
              <Text style={styles.historyMsg}>{w.msg}</Text>
              <Text style={[styles.historyCoins, { color: COLORS.green }]}>+{w.coins}</Text>
            </View>
          ))}
        </View>
      )}

      {coins <= 0 && (
        <View style={styles.brokeOverlay}>
          <Text style={styles.brokeTitle}>OUT OF COINS!</Text>
          <Text style={styles.brokeText}>Free refill incoming...</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0800" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#2A2000",
  },
  backBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  headerCenter: { flex: 1, alignItems: "center" },
  headerTitle: { fontSize: 14, fontFamily: "Inter_700Bold", color: "#FFD700", letterSpacing: 2 },
  headerSub: { fontSize: 9, fontFamily: "Inter_700Bold", color: COLORS.orange, letterSpacing: 4 },
  coinBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#2A1A00",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#FFD70040",
  },
  coinText: { fontSize: 16, fontFamily: "Inter_700Bold", color: "#FFD700" },
  statsBar: {
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#1A1000",
  },
  statItem: { flex: 1, alignItems: "center" },
  statLabel: { fontSize: 9, fontFamily: "Inter_700Bold", color: "#66551A", letterSpacing: 1 },
  statValue: { fontSize: 15, fontFamily: "Inter_700Bold", color: COLORS.text },
  machineBody: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
    paddingVertical: 16,
  },
  glowRing: {
    position: "absolute",
    width: 280,
    height: 180,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: "#FFD700",
    shadowColor: "#FFD700",
    shadowOpacity: 1,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 0 },
  },
  winBanner: {
    position: "absolute",
    top: 10,
    backgroundColor: "#2A1A00",
    borderWidth: 1,
    borderColor: "#FFD700",
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 100,
    zIndex: 10,
  },
  winText: { fontSize: 13, fontFamily: "Inter_700Bold", color: "#FFD700", letterSpacing: 1, textAlign: "center" },
  reelsContainer: {
    flexDirection: "row",
    gap: 8,
    backgroundColor: "#150E00",
    padding: 12,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: "#3A2800",
  },
  reelWindow: { width: 80, alignItems: "center", position: "relative" },
  reelMask: { width: 76, height: SYMBOL_H, overflow: "hidden", borderRadius: 8, backgroundColor: "#0A0600" },
  reelTrack: { width: 76 },
  symbolCell: {
    width: 76,
    height: SYMBOL_H,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "transparent",
  },
  symbolIcon: { fontSize: 36 },
  reelLine: {
    position: "absolute",
    top: SYMBOL_H / 2 - 1,
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: "#FFD70040",
  },
  paylineIndicator: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
  },
  paylineArrow: { width: 20, height: 2, backgroundColor: "#FFD70060" },
  paylineText: { fontSize: 9, fontFamily: "Inter_700Bold", color: "#66551A", letterSpacing: 2 },
  betRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: "#1A1000",
  },
  betLabel: { fontSize: 10, fontFamily: "Inter_700Bold", color: "#66551A", letterSpacing: 2, marginRight: 4 },
  betBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#2A2000",
    alignItems: "center",
    backgroundColor: "#100A00",
  },
  betBtnText: { fontSize: 12, fontFamily: "Inter_700Bold", color: COLORS.textSecondary },
  spinBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#FFD700",
    marginHorizontal: 16,
    paddingVertical: 16,
    borderRadius: 100,
    justifyContent: "center",
    marginBottom: 12,
  },
  spinBtnText: { fontSize: 16, fontFamily: "Inter_700Bold", color: "#0A0800", letterSpacing: 1.5 },
  historySection: {
    paddingHorizontal: 16,
    gap: 4,
    borderTopWidth: 1,
    borderTopColor: "#1A1000",
    paddingTop: 8,
  },
  historyLabel: { fontSize: 9, fontFamily: "Inter_700Bold", color: "#66551A", letterSpacing: 2 },
  historyItem: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  historyMsg: { fontSize: 11, fontFamily: "Inter_400Regular", color: COLORS.textSecondary, flex: 1 },
  historyCoins: { fontSize: 12, fontFamily: "Inter_700Bold" },
  brokeOverlay: {
    position: "absolute",
    bottom: 80,
    left: 20,
    right: 20,
    backgroundColor: "#2A0A00",
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
    borderWidth: 1,
    borderColor: COLORS.red,
  },
  brokeTitle: { fontSize: 18, fontFamily: "Inter_700Bold", color: COLORS.red },
  brokeText: { fontSize: 12, fontFamily: "Inter_400Regular", color: COLORS.textSecondary },
});
