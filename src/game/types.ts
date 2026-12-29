export type Audience = "couples" | "friends" | "family";

export type GameMode =
  | "hot_seat"
  | "most_likely_to"
  | "mind_reader"
  | "this_or_that";

export interface AudienceMeta {
  id: Audience;
  label: string;
  tagline: string;
  min: number;
  max: number;
  emoji: string;
  defaultNames: string[];
}

export const AUDIENCE_LIMITS: Record<Audience, AudienceMeta> = {
  couples: {
    id: "couples",
    label: "Couples",
    tagline: "Just the two of you",
    min: 2,
    max: 2,
    emoji: "💛",
    defaultNames: ["Alex", "Sam"],
  },
  friends: {
    id: "friends",
    label: "Friends",
    tagline: "2–12 players · bold & funny",
    min: 2,
    max: 12,
    emoji: "⚡",
    defaultNames: ["Maya", "Jordan", "Devon"],
  },
  family: {
    id: "family",
    label: "Family",
    tagline: "2–16 players · all-ages fun",
    min: 2,
    max: 16,
    emoji: "🏡",
    defaultNames: ["Mom", "Dad", "Taylor"],
  },
};

export interface GameModeMeta {
  id: GameMode;
  title: string;
  shortTitle: string;
  hook: string;
  badge: string;
  defaultRounds: number;
  estMinutes: string;
}

export const GAME_MODES: GameModeMeta[] = [
  {
    id: "hot_seat",
    title: "Hot Seat",
    shortTitle: "Hot Seat",
    hook: "One secret answer. Everyone else tries to read you.",
    badge: "Most Popular",
    defaultRounds: 6,
    estMinutes: "5 min",
  },
  {
    id: "most_likely_to",
    title: "Who's Most Likely To",
    shortTitle: "Most Likely",
    hook: "Secret finger-pointing, vote bars & cheeky roasts.",
    badge: "Group Laughs",
    defaultRounds: 6,
    estMinutes: "4 min",
  },
  {
    id: "mind_reader",
    title: "Mind Reader",
    shortTitle: "Mind Reader",
    hook: "Lock your move, then predict your target's pick.",
    badge: "Big Points",
    defaultRounds: 4,
    estMinutes: "5 min",
  },
  {
    id: "this_or_that",
    title: "This or That Blitz",
    shortTitle: "Blitz",
    hook: "Rapid 7-choice sprint + compatibility breakdown.",
    badge: "Fast Pace",
    defaultRounds: 7,
    estMinutes: "3 min",
  },
];

export const PLAYER_AVATAR_EMOJIS = [
  "🦊", "🐼", "🐙", "🐸", "🦁", "🐨", "🐯", "🐧",
  "🦄", "🐝", "🦋", "🐢", "🦉", "🐳", "🦩", "🦖",
  "🍕", "🌮", "🍩", "🍉", "☕", "🍿", "🎸", "🎲",
];

export const PLAYER_COLORS = [
  "#D64226", // Coral
  "#1958E6", // Cobalt
  "#147A5E", // Forest Teal
  "#C47506", // Marigold
  "#B5336A", // Berry
  "#35688F", // Slate Blue
  "#8A5226", // Cinnamon
  "#4A6E2A", // Olive
  "#6C45A8", // Plum
  "#1D7480", // Lagoon
  "#B84343", // Brick
  "#2F509E", // Indigo
  "#9E6A10", // Ochre
  "#297A4B", // Pine
  "#A13B7B", // Orchid
  "#4B5568", // Charcoal Blue
];

export interface Player {
  id: string;
  name: string;
  emoji: string;
  color: string;
}

export interface GameQuestion {
  id: string;
  mode: GameMode;
  audiences: Audience[];
  /** Shown to guessers/voters; may contain {player} for hot_seat */
  prompt: string;
  /** Shown to the Hot Seat player themselves */
  selfPrompt?: string;
  /** 4 options for hot_seat/mind_reader, 2 options for this_or_that, omitted for most_likely_to */
  options?: [string, string, string, string] | [string, string];
  spiceTag: string;
}

export type SessionPhase =
  | "HANDOFF"
  | "ACTIVE_TURN"
  | "ROUND_READY"
  | "ROUND_REVEAL"
  | "FINAL_RESULTS";

export interface TurnActor {
  playerId: string;
  role: "hot_seat" | "guesser" | "voter" | "mind_reader" | "blitz_runner";
  targetPlayerId?: string;
}

export interface HotSeatSubmission {
  kind: "hot_seat";
  optionIndex: number;
}

export interface MostLikelySubmission {
  kind: "most_likely_to";
  targetPlayerId: string;
}

export interface MindReaderSubmission {
  kind: "mind_reader";
  ownOptionIndex: number;
  targetPlayerId: string;
  predictedOptionIndex: number;
}

export interface BlitzPick {
  questionId: string;
  optionIndex: 0 | 1;
  elapsedMs: number;
  speedBonus: number;
}

export interface BlitzSubmission {
  kind: "this_or_that";
  picks: BlitzPick[];
}

export type TurnSubmission =
  | HotSeatSubmission
  | MostLikelySubmission
  | MindReaderSubmission
  | BlitzSubmission;

export interface HotSeatRoundResult {
  kind: "hot_seat";
  roundIndex: number;
  question: GameQuestion;
  hotSeatPlayerId: string;
  secretOptionIndex: number;
  guesses: Array<{
    playerId: string;
    optionIndex: number;
    correct: boolean;
    streakBonus: number;
    pointsEarned: number;
  }>;
  hotSeatPointsEarned: number;
  commentary: string;
  isMysteryWildcard: boolean;
  isAllCorrect: boolean;
}

export interface MostLikelyRoundResult {
  kind: "most_likely_to";
  roundIndex: number;
  question: GameQuestion;
  tally: Array<{
    playerId: string;
    votes: number;
    voters: string[];
    isWinner: boolean;
  }>;
  winnerIds: string[];
  maxVotes: number;
  isTie: boolean;
  isTotalChaos: boolean;
  isUnanimous: boolean;
  scoreDeltas: Record<string, number>;
  commentary: string;
}

export interface MindReaderRoundResult {
  kind: "mind_reader";
  roundIndex: number;
  question: GameQuestion;
  entries: Array<{
    playerId: string;
    ownOptionIndex: number;
    targetPlayerId: string;
    targetActualOptionIndex: number;
    predictedOptionIndex: number;
    correct: boolean;
    twinTelepathy: boolean;
    pointsEarned: number;
  }>;
  targetBonuses: Record<string, number>;
  commentary: string;
}

export interface BlitzPromptBreakdown {
  question: GameQuestion;
  optionAVoters: string[];
  optionBVoters: string[];
  winningSide: 0 | 1 | "tie";
  isDivisive: boolean;
}

export interface BlitzRoundResult {
  kind: "this_or_that";
  prompts: BlitzPromptBreakdown[];
  speedBonuses: Record<string, number>;
  matchBonuses: Record<string, number>;
  commentary: string;
}

export type RoundResult =
  | HotSeatRoundResult
  | MostLikelyRoundResult
  | MindReaderRoundResult
  | BlitzRoundResult;

export interface PlayerStats {
  correctPredictions: number;
  predictionAttempts: number;
  timesPredictedCorrectly: number;
  timesInHotSeatOrTarget: number;
  votesReceived: number;
  selfVotes: number;
  consensusHits: number;
  hotStreak: number;
  twinTelepathies: number;
  fastestBlitzAvgMs: number;
}

export interface GameAward {
  id: string;
  title: string;
  emoji: string;
  playerIds: string[];
  subtitle: string;
  tone: "primary" | "cobalt" | "teal" | "marigold";
}

export interface LeaderboardEntry {
  player: Player;
  score: number;
  rank: number;
  isTied: boolean;
  stats: PlayerStats;
}

export interface PairwiseCompatibility {
  playerAId: string;
  playerBId: string;
  matchedCount: number;
  totalCount: number;
  percent: number;
}

export interface CompatibilityBreakdown {
  isTwoPlayer: boolean;
  overallPercent: number;
  verdictTitle: string;
  verdictSubtitle: string;
  pairs: PairwiseCompatibility[];
  twins: PairwiseCompatibility[];
  opposites: PairwiseCompatibility[];
  mostDivisiveQuestion: GameQuestion | null;
  matchedQuestions: Array<{ question: GameQuestion; optionText: string }>;
  differentQuestions: Array<{
    question: GameQuestion;
    playerAChoice: string;
    playerBChoice: string;
  }>;
}

export interface GameSessionState {
  id: string;
  audience: Audience;
  mode: GameMode;
  players: Player[];
  questions: GameQuestion[];
  exhaustedReshuffle: boolean;
  roundIndex: number;
  totalRounds: number;
  phase: SessionPhase;
  turnQueue: TurnActor[];
  turnIndex: number;
  turnToken: number;
  submissions: Record<string, TurnSubmission>;
  scores: Record<string, number>;
  stats: Record<string, PlayerStats>;
  roundHistory: RoundResult[];
  lastResult: RoundResult | null;
  createdAt: number;
}
