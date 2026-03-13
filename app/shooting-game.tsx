import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
  Dimensions,
  Animated,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { COLORS } from "@/constants/colors";

const { width: SW } = Dimensions.get("window");
const GAME_W = Math.min(SW - 32, 360);
const GAME_H = GAME_W * 1.5;
const PLAYER_W = 44;
const ENEMY_SIZE = 34;
const BULLET_SIZE = 6;
const PLAYER_SPEED = GAME_W / 6;
const ENEMY_TYPES = [
  { color: COLORS.red, shape: "diamond", pts: 10 },
  { color: COLORS.purple, shape: "square", pts: 20 },
  { color: COLORS.cyan, shape: "triangle", pts: 30 },
  { color: COLORS.yellow, shape: "star", pts: 50 },
];

interface Enemy {
  id: number;
  x: number;
  y: number;
  type: typeof ENEMY_TYPES[0];
  speed: number;
  hp: number;
}

interface Bullet {
  id: number;
  x: number;
  y: number;
}

interface Explosion {
  id: number;
  x: number;
  y: number;
  color: string;
  anim: Animated.Value;
}

let nextId = 0;

export default function ShootingGameScreen() {
  const insets = useSafeAreaInsets();
  const [playerX, setPlayerX] = useState(GAME_W / 2 - PLAYER_W / 2);
  const [enemies, setEnemies] = useState<Enemy[]>([]);
  const [bullets, setBullets] = useState<Bullet[]>([]);
  const [explosions, setExplosions] = useState<Explosion[]>([]);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [level, setLevel] = useState(1);
  const [gameState, setGameState] = useState<"idle" | "playing" | "dead" | "over">("idle");
  const [best, setBest] = useState(0);
  const playerXRef = useRef(playerX);
  const enemiesRef = useRef(enemies);
  const bulletsRef = useRef(bullets);
  const scoreRef = useRef(score);
  const livesRef = useRef(lives);
  const levelRef = useRef(level);
  const gameStateRef = useRef(gameState);
  const loopRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const spawnRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const shootRef = useRef<ReturnType<typeof setInterval> | null>(null);

  playerXRef.current = playerX;
  enemiesRef.current = enemies;
  bulletsRef.current = bullets;
  scoreRef.current = score;
  livesRef.current = lives;
  levelRef.current = level;
  gameStateRef.current = gameState;

  useEffect(() => {
    AsyncStorage.getItem("shooter_best").then(v => v && setBest(parseInt(v)));
    return () => stopLoop();
  }, []);

  const stopLoop = () => {
    if (loopRef.current) clearInterval(loopRef.current);
    if (spawnRef.current) clearInterval(spawnRef.current);
    if (shootRef.current) clearInterval(shootRef.current);
  };

  const addExplosion = (x: number, y: number, color: string) => {
    const anim = new Animated.Value(1);
    const exp: Explosion = { id: nextId++, x, y, color, anim };
    setExplosions(prev => [...prev, exp]);
    Animated.timing(anim, { toValue: 0, duration: 500, useNativeDriver: true }).start(() => {
      setExplosions(prev => prev.filter(e => e.id !== exp.id));
    });
  };

  const startGame = () => {
    setPlayerX(GAME_W / 2 - PLAYER_W / 2);
    setEnemies([]);
    setBullets([]);
    setExplosions([]);
    setScore(0);
    setLives(3);
    setLevel(1);
    setGameState("playing");
    gameStateRef.current = "playing";
    livesRef.current = 3;
    scoreRef.current = 0;
    levelRef.current = 1;

    shootRef.current = setInterval(() => {
      setBullets(prev => [
        ...prev,
        { id: nextId++, x: playerXRef.current + PLAYER_W / 2 - BULLET_SIZE / 2, y: GAME_H - 80 }
      ]);
    }, 500);

    spawnRef.current = setInterval(() => {
      if (gameStateRef.current !== "playing") return;
      const type = ENEMY_TYPES[Math.floor(Math.random() * ENEMY_TYPES.length)];
      const lvl = levelRef.current;
      setEnemies(prev => [...prev, {
        id: nextId++,
        x: Math.random() * (GAME_W - ENEMY_SIZE),
        y: -ENEMY_SIZE,
        type,
        speed: 1.2 + lvl * 0.4,
        hp: lvl >= 3 ? 2 : 1,
      }]);
    }, Math.max(600, 1400 - level * 100));

    loopRef.current = setInterval(() => {
      if (gameStateRef.current !== "playing") return;

      setBullets(prev => {
        const moved = prev.map(b => ({ ...b, y: b.y - 12 })).filter(b => b.y > -20);
        return moved;
      });

      setEnemies(prev => {
        const moved = prev.map(e => ({ ...e, y: e.y + e.speed }));

        const reachedBottom = moved.filter(e => e.y > GAME_H - 60);
        if (reachedBottom.length > 0) {
          const newLives = livesRef.current - reachedBottom.length;
          livesRef.current = Math.max(0, newLives);
          setLives(Math.max(0, newLives));
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          if (newLives <= 0) {
            setGameState("over");
            gameStateRef.current = "over";
            stopLoop();
            if (scoreRef.current > 0) {
              AsyncStorage.getItem("shooter_best").then(v => {
                const b = parseInt(v ?? "0");
                if (scoreRef.current > b) {
                  AsyncStorage.setItem("shooter_best", String(scoreRef.current));
                  setBest(scoreRef.current);
                }
              });
            }
          }
          return moved.filter(e => e.y <= GAME_H - 60);
        }

        const curBullets = bulletsRef.current;
        const hitBulletIds = new Set<number>();
        const hitEnemyIds = new Set<number>();

        for (const bullet of curBullets) {
          for (const enemy of moved) {
            if (
              bullet.x < enemy.x + ENEMY_SIZE &&
              bullet.x + BULLET_SIZE > enemy.x &&
              bullet.y < enemy.y + ENEMY_SIZE &&
              bullet.y + BULLET_SIZE > enemy.y
            ) {
              hitBulletIds.add(bullet.id);
              if (enemy.hp <= 1) {
                hitEnemyIds.add(enemy.id);
                const pts = enemy.type.pts;
                scoreRef.current += pts;
                setScore(s => {
                  const ns = s + pts;
                  if (Math.floor(ns / 500) > Math.floor(s / 500)) {
                    levelRef.current = Math.min(8, levelRef.current + 1);
                    setLevel(l => Math.min(8, l + 1));
                  }
                  return ns;
                });
                addExplosion(enemy.x, enemy.y, enemy.type.color);
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              } else {
                enemy.hp -= 1;
              }
              break;
            }
          }
        }

        setBullets(prev => prev.filter(b => !hitBulletIds.has(b.id)));
        return moved.filter(e => !hitEnemyIds.has(e.id));
      });
    }, 40);
  };

  const moveLeft = () => {
    setPlayerX(x => Math.max(0, x - PLAYER_SPEED));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const moveRight = () => {
    setPlayerX(x => Math.min(GAME_W - PLAYER_W, x + PLAYER_SPEED));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const renderEnemy = (enemy: Enemy) => {
    const s = ENEMY_SIZE;
    if (enemy.type.shape === "diamond") {
      return (
        <View key={enemy.id} style={[styles.enemy, { left: enemy.x, top: enemy.y }]}>
          <View style={{ width: s * 0.7, height: s * 0.7, backgroundColor: enemy.type.color, transform: [{ rotate: "45deg" }], borderRadius: 3 }} />
        </View>
      );
    }
    if (enemy.type.shape === "triangle") {
      return (
        <View key={enemy.id} style={[styles.enemy, { left: enemy.x, top: enemy.y }]}>
          <View style={{ width: 0, height: 0, borderLeftWidth: s / 2, borderRightWidth: s / 2, borderBottomWidth: s * 0.85, borderLeftColor: "transparent", borderRightColor: "transparent", borderBottomColor: enemy.type.color }} />
        </View>
      );
    }
    return (
      <View key={enemy.id} style={[styles.enemy, { left: enemy.x, top: enemy.y }]}>
        <View style={{ width: s * 0.8, height: s * 0.8, backgroundColor: enemy.type.color, borderRadius: enemy.type.shape === "square" ? 4 : s * 0.4 }} />
      </View>
    );
  };

  return (
    <View style={[styles.container, { paddingTop: Platform.OS === "web" ? 67 : insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => { stopLoop(); router.back(); }} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={COLORS.red} />
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>SPACE BLASTER</Text>
          <Text style={[styles.headerSub, { color: COLORS.red }]}>LVL {level}</Text>
        </View>
        <View style={styles.statsBox}>
          <Text style={[styles.statScore, { color: COLORS.red }]}>{score}</Text>
          <View style={styles.livesRow}>
            {Array(3).fill(0).map((_, i) => (
              <Ionicons key={i} name="heart" size={14} color={i < lives ? COLORS.red : COLORS.border} />
            ))}
          </View>
        </View>
      </View>

      <View style={styles.gameArea}>
        <View style={[styles.gameCanvas, { width: GAME_W, height: GAME_H }]}>
          {[...Array(12)].map((_, i) => (
            <View key={i} style={[styles.star, {
              left: Math.random() * GAME_W,
              top: (i * GAME_H / 12) % GAME_H,
              opacity: 0.1 + Math.random() * 0.3,
            }]} />
          ))}

          {enemies.map(renderEnemy)}

          {bullets.map(b => (
            <View key={b.id} style={[styles.bullet, { left: b.x, top: b.y }]} />
          ))}

          {explosions.map(exp => (
            <Animated.View
              key={exp.id}
              style={[
                styles.explosion,
                { left: exp.x - 10, top: exp.y - 10, borderColor: exp.color, opacity: exp.anim, transform: [{ scale: exp.anim.interpolate({ inputRange: [0, 1], outputRange: [2, 0.5] }) }] },
              ]}
            />
          ))}

          {gameState === "playing" && (
            <View style={[styles.player, { left: playerX, bottom: 20 }]}>
              <View style={styles.playerBody} />
              <View style={styles.playerCockpit} />
              <View style={styles.playerWingL} />
              <View style={styles.playerWingR} />
              <View style={[styles.playerEngine, { backgroundColor: COLORS.cyan }]} />
            </View>
          )}

          {(gameState === "idle" || gameState === "over") && (
            <View style={styles.overlay}>
              {gameState === "over" && (
                <>
                  <Text style={styles.overlayTitle}>GAME OVER</Text>
                  <Text style={styles.overlayScore}>Score: {score}</Text>
                  <Text style={styles.overlayBest}>Best: {best}</Text>
                </>
              )}
              {gameState === "idle" && (
                <>
                  <Text style={styles.overlayTitle}>SPACE{"\n"}BLASTER</Text>
                  <Text style={styles.overlayHint}>Tap arrows to move · Auto-shoots</Text>
                </>
              )}
              <Pressable onPress={startGame} style={styles.startBtn}>
                <Text style={styles.startBtnText}>{gameState === "over" ? "RETRY" : "START"}</Text>
                <Ionicons name="rocket" size={16} color={COLORS.bg} />
              </Pressable>
            </View>
          )}
        </View>

        {gameState === "playing" && (
          <View style={styles.controls}>
            <Pressable onPressIn={moveLeft} onPress={moveLeft} style={styles.controlBtn}>
              <Ionicons name="chevron-back" size={32} color={COLORS.cyan} />
            </Pressable>
            <Text style={styles.controlHint}>MOVE</Text>
            <Pressable onPressIn={moveRight} onPress={moveRight} style={styles.controlBtn}>
              <Ionicons name="chevron-forward" size={32} color={COLORS.cyan} />
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#00000F" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#1A0000",
  },
  backBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  headerCenter: { flex: 1, alignItems: "center" },
  headerTitle: { fontSize: 16, fontFamily: "Inter_700Bold", color: COLORS.text, letterSpacing: 3 },
  headerSub: { fontSize: 10, fontFamily: "Inter_700Bold", letterSpacing: 4 },
  statsBox: { width: 70, alignItems: "flex-end", gap: 4 },
  statScore: { fontSize: 18, fontFamily: "Inter_700Bold" },
  livesRow: { flexDirection: "row", gap: 4 },
  gameArea: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16 },
  gameCanvas: {
    borderWidth: 1,
    borderColor: "#1A001A",
    borderRadius: 8,
    backgroundColor: "#00000F",
    overflow: "hidden",
    position: "relative",
  },
  star: { position: "absolute", width: 2, height: 2, borderRadius: 1, backgroundColor: "#FFFFFF" },
  enemy: { position: "absolute", width: ENEMY_SIZE, height: ENEMY_SIZE, alignItems: "center", justifyContent: "center" },
  bullet: {
    position: "absolute",
    width: BULLET_SIZE,
    height: BULLET_SIZE * 3,
    backgroundColor: COLORS.cyan,
    borderRadius: BULLET_SIZE,
    shadowColor: COLORS.cyan,
    shadowOpacity: 1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
  },
  explosion: {
    position: "absolute",
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 3,
  },
  player: { position: "absolute", width: PLAYER_W, height: 50, alignItems: "center" },
  playerBody: { width: 16, height: 34, backgroundColor: COLORS.cyan, borderRadius: 4, position: "absolute", top: 8 },
  playerCockpit: { width: 10, height: 12, backgroundColor: "#00AAFF", borderRadius: 5, position: "absolute", top: 0 },
  playerWingL: { position: "absolute", left: 2, top: 20, width: 10, height: 20, backgroundColor: COLORS.purple, borderRadius: 3, transform: [{ rotate: "-15deg" }] },
  playerWingR: { position: "absolute", right: 2, top: 20, width: 10, height: 20, backgroundColor: COLORS.purple, borderRadius: 3, transform: [{ rotate: "15deg" }] },
  playerEngine: { position: "absolute", bottom: 0, width: 8, height: 8, borderRadius: 4 },
  overlay: {
    position: "absolute",
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(0,0,0,0.85)",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  overlayTitle: { fontSize: 32, fontFamily: "Inter_700Bold", color: COLORS.red, letterSpacing: 4, textAlign: "center" },
  overlayScore: { fontSize: 20, fontFamily: "Inter_600SemiBold", color: COLORS.text },
  overlayBest: { fontSize: 14, fontFamily: "Inter_400Regular", color: COLORS.textSecondary },
  overlayHint: { fontSize: 13, fontFamily: "Inter_400Regular", color: COLORS.textSecondary, textAlign: "center" },
  startBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.red,
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 100,
    marginTop: 8,
  },
  startBtnText: { fontSize: 16, fontFamily: "Inter_700Bold", color: COLORS.bg, letterSpacing: 2 },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 24,
  },
  controlBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.surface,
    borderWidth: 2,
    borderColor: COLORS.cyan + "60",
    alignItems: "center",
    justifyContent: "center",
  },
  controlHint: { fontSize: 11, fontFamily: "Inter_700Bold", color: COLORS.textMuted, letterSpacing: 2 },
});
