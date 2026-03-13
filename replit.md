# Game Vault 2026

A collection of 9 polished mobile games built with Expo React Native, targeting iOS and Android with a futuristic 2026 neon dark aesthetic featuring glassmorphism and 3D effects.

## Games

### 1. Word Mosaic 2026 (`/word-mosaic`)
- Wordle-style 5-letter word guessing game, 6 attempts per round
- 3D tile flip animations, QWERTY keyboard, streak tracking

### 2. Word Puzzle (`/word-puzzle`)
- Tap-to-select word search on a 9×9 grid
- 3 categories: SPACE, OCEAN, NEON, 120-second timer

### 3. Sort & Match (`/sort-match`)
- Drag-and-drop matching by color/shape/alphabet
- PanResponder-based dragging with spring-back animations

### 4. Block Blast (`/block-blast`)
- Place shaped pieces on 8×8 grid, clear full rows/columns
- 3 piece slots, gravity-cleared combo multipliers

### 5. Word Connect (`/word-connect`)
- Swipe through letter circles to spell hidden words
- 4 rounds with different themes, progress tracking

### 6. Space Blaster (`/shooting-game`)
- Auto-shooting space shooter with moving enemies
- Tap left/right arrows to dodge, 3 lives, level scaling

### 7. Word Search Pro (`/word-search-pro`)
- Expert 11×11 drag-select word search
- 4 categories (NATURE, TECH, COSMOS, OCEAN), countdown timer, combo scoring

### 8. Tile Master (`/tile-master`)
- Tap groups of 2+ matching tiles to remove them
- 30-move budget, gravity refill, score multiplier for large groups

### 9. Casino Challenger (`/casino`)
- 3-reel slot machine with animated spinning
- 8 symbols, jackpots, configurable bets (5–100 coins), coin persistence

## Architecture

- **Frontend**: Expo Router with Stack navigation (no tabs)
- **State**: Local component state + AsyncStorage for scores/persistence
- **Styling**: 2026 futuristic dark theme, neon accents, LinearGradient cards
- **Navigation**: Stack-based from Home (`/`) to each game
- **Animations**: Animated API, PanResponder for gestures

## File Structure

```
app/
  _layout.tsx         # Root Stack layout (all 9 routes registered)
  index.tsx           # Home hub screen with 9 game cards
  word-mosaic.tsx     # Game 1
  word-puzzle.tsx     # Game 2
  sort-match.tsx      # Game 3
  block-blast.tsx     # Game 4
  word-connect.tsx    # Game 5
  shooting-game.tsx   # Game 6
  word-search-pro.tsx # Game 7
  tile-master.tsx     # Game 8
  casino.tsx          # Game 9
  (tabs)/             # Legacy stub, redirects to /
constants/
  colors.ts           # Design tokens: neon dark palette
```

## Design System

- Background: `#050510` (deep space dark)
- Surface: `#0D0D2B`, Surface Elevated: `#12123A`
- Neon accents: Cyan `#00F5FF`, Purple `#A855F7`, Pink `#FF006E`, Green `#39FF14`, Yellow `#FFE600`, Orange `#FF6B00`, Red `#FF3B5C`
- Typography: Inter (400Regular, 600SemiBold, 700Bold)

## Tech Stack

- Expo SDK 54 with New Architecture enabled
- expo-linear-gradient for depth effects
- expo-haptics for tactile feedback
- @react-native-async-storage/async-storage for persistence
- PanResponder for drag-and-drop / swipe interactions
- Animated API for spring, flip, pulse animations
