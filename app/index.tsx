import React, { useEffect, useRef } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  Animated,
  Platform,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { COLORS } from "@/constants/colors";

const GAMES = [
  {
    id: "word-mosaic",
    title: "Word Mosaic",
    subtitle: "2026",
    description: "Guess the hidden word in 6 tries. 3D tiles reveal your fate.",
    icon: "grid-outline" as const,
    iconPack: "ionicons",
    accent: COLORS.cyan,
    gradient: ["#003D40", "#050510"] as [string, string],
    tag: "FEATURED",
  },
  {
    id: "word-puzzle",
    title: "Word Puzzle",
    subtitle: "SEARCH",
    description: "Find hidden words in the letter grid before time runs out.",
    icon: "text",
    iconPack: "material",
    accent: COLORS.purple,
    gradient: ["#2D1260", "#050510"] as [string, string],
    tag: "NEW",
  },
  {
    id: "sort-match",
    title: "Sort & Match",
    subtitle: "DRAG DROP",
    description: "Match shapes by color, form, and alphabet. Quick thinking wins.",
    icon: "shapes-outline" as const,
    iconPack: "ionicons",
    accent: COLORS.pink,
    gradient: ["#400020", "#050510"] as [string, string],
    tag: "CHALLENGE",
  },
  {
    id: "block-blast",
    title: "Block Blast",
    subtitle: "PUZZLE",
    description: "Place blocks to fill rows and columns. Clear the board for maximum score.",
    icon: "apps" as const,
    iconPack: "ionicons",
    accent: COLORS.orange,
    gradient: ["#3A2000", "#050510"] as [string, string],
    tag: "STRATEGY",
  },
  {
    id: "word-connect",
    title: "Word Connect",
    subtitle: "SWIPE",
    description: "Swipe through letter circles to spell hidden words.",
    icon: "link" as const,
    iconPack: "ionicons",
    accent: "#00E5CC",
    gradient: ["#003D38", "#050510"] as [string, string],
    tag: "WORD",
  },
  {
    id: "shooting-game",
    title: "Space Blaster",
    subtitle: "SHOOTER",
    description: "Dodge and blast alien invaders in this retro space shooter.",
    icon: "rocket" as const,
    iconPack: "ionicons",
    accent: "#FF4444",
    gradient: ["#3A0000", "#050510"] as [string, string],
    tag: "ACTION",
  },
  {
    id: "word-search-pro",
    title: "Word Search Pro",
    subtitle: "EXPERT",
    description: "Expert-level word search with drag selection and combo scoring.",
    icon: "search" as const,
    iconPack: "ionicons",
    accent: "#B388FF",
    gradient: ["#1A0A40", "#050510"] as [string, string],
    tag: "PRO",
  },
  {
    id: "tile-master",
    title: "Tile Master",
    subtitle: "MATCH",
    description: "Tap groups of matching tiles to clear them. Bigger groups = bigger scores.",
    icon: "color-palette" as const,
    iconPack: "ionicons",
    accent: "#00FF88",
    gradient: ["#003A20", "#050510"] as [string, string],
    tag: "CASUAL",
  },
  {
    id: "casino",
    title: "Casino Challenger",
    subtitle: "LUCKY",
    description: "Spin the reels. Match symbols to win coins. Feel the rush.",
    icon: "diamond" as const,
    iconPack: "ionicons",
    accent: "#FFD700",
    gradient: ["#2A2000", "#050510"] as [string, string],
    tag: "LUCK",
  },
];

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const glowAnim = useRef(new Animated.Value(0)).current;
  const titleScale = useRef(new Animated.Value(0.8)).current;
  const cardAnims = useRef(GAMES.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    Animated.spring(titleScale, {
      toValue: 1,
      friction: 5,
      tension: 80,
      useNativeDriver: true,
    }).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, { toValue: 1, duration: 2000, useNativeDriver: true }),
        Animated.timing(glowAnim, { toValue: 0, duration: 2000, useNativeDriver: true }),
      ])
    ).start();

    GAMES.forEach((_, i) => {
      setTimeout(() => {
        Animated.spring(cardAnims[i], {
          toValue: 1,
          friction: 6,
          tension: 100,
          useNativeDriver: true,
        }).start();
      }, 100 + i * 80);
    });
  }, []);

  const handleGamePress = (gameId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push(`/${gameId}` as any);
  };

  const glowOpacity = glowAnim.interpolate({ inputRange: [0, 1], outputRange: [0.3, 0.7] });

  return (
    <View style={[styles.container, { paddingTop: Platform.OS === "web" ? 67 : insets.top }]}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 34 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Animated.View style={[styles.titleGlow, { opacity: glowOpacity }]} />
          <Animated.Text style={[styles.year, { transform: [{ scale: titleScale }] }]}>
            2026
          </Animated.Text>
          <Animated.Text style={[styles.title, { transform: [{ scale: titleScale }] }]}>
            GAME VAULT
          </Animated.Text>
          <Text style={styles.subtitle}>{GAMES.length} games · Pick your battle</Text>
        </View>

        <View style={styles.cardsContainer}>
          {GAMES.map((game, i) => (
            <Animated.View
              key={game.id}
              style={{
                opacity: cardAnims[i],
                transform: [
                  {
                    translateY: cardAnims[i].interpolate({
                      inputRange: [0, 1],
                      outputRange: [30, 0],
                    }),
                  },
                ],
              }}
            >
              <Pressable
                onPress={() => handleGamePress(game.id)}
                style={({ pressed }) => [
                  styles.card,
                  { opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
                ]}
              >
                <LinearGradient
                  colors={game.gradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.cardGradient}
                >
                  <View style={[styles.cardBorder, { borderColor: game.accent + "30" }]}>
                    <View style={styles.cardInner}>
                      <View style={[styles.iconBox, { backgroundColor: game.accent + "20", borderColor: game.accent + "50" }]}>
                        {game.iconPack === "ionicons" ? (
                          <Ionicons name={game.icon as any} size={26} color={game.accent} />
                        ) : (
                          <MaterialCommunityIcons name={game.icon as any} size={26} color={game.accent} />
                        )}
                      </View>
                      <View style={styles.cardText}>
                        <Text style={[styles.cardSubtitle, { color: game.accent }]}>{game.subtitle}</Text>
                        <Text style={styles.cardTitle}>{game.title}</Text>
                        <Text style={styles.cardDesc} numberOfLines={1}>{game.description}</Text>
                      </View>
                      <View style={styles.cardRight}>
                        <View style={[styles.tag, { backgroundColor: game.accent + "20", borderColor: game.accent + "40" }]}>
                          <Text style={[styles.tagText, { color: game.accent }]}>{game.tag}</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={game.accent + "80"} />
                      </View>
                    </View>
                  </View>
                </LinearGradient>
              </Pressable>
            </Animated.View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  scrollContent: { paddingHorizontal: 16 },
  header: {
    alignItems: "center",
    paddingTop: 20,
    paddingBottom: 24,
    position: "relative",
  },
  titleGlow: {
    position: "absolute",
    top: 10,
    width: 200,
    height: 60,
    borderRadius: 100,
    backgroundColor: COLORS.cyan,
    transform: [{ scaleX: 2.5 }, { scaleY: 0.3 }],
    opacity: 0.1,
  },
  year: {
    fontSize: 11,
    fontFamily: "Inter_700Bold",
    letterSpacing: 8,
    color: COLORS.cyan,
    marginBottom: 2,
  },
  title: {
    fontSize: 34,
    fontFamily: "Inter_700Bold",
    color: COLORS.text,
    letterSpacing: 4,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: COLORS.textSecondary,
    marginTop: 6,
    letterSpacing: 0.5,
  },
  cardsContainer: { gap: 10 },
  card: { borderRadius: 16, overflow: "hidden" },
  cardGradient: { borderRadius: 16 },
  cardBorder: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  cardInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconBox: {
    width: 52,
    height: 52,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  cardText: { flex: 1 },
  cardSubtitle: {
    fontSize: 9,
    fontFamily: "Inter_700Bold",
    letterSpacing: 2.5,
    marginBottom: 2,
  },
  cardTitle: {
    fontSize: 17,
    fontFamily: "Inter_700Bold",
    color: COLORS.text,
    letterSpacing: 0.2,
  },
  cardDesc: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  cardRight: {
    alignItems: "flex-end",
    gap: 8,
    flexShrink: 0,
  },
  tag: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 20,
    borderWidth: 1,
  },
  tagText: {
    fontSize: 8,
    fontFamily: "Inter_700Bold",
    letterSpacing: 1,
  },
});
