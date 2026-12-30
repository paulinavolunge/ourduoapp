import type { AvatarId } from "@/components/game/illustrations";

export type Audience = "couples" | "friends" | "family";

export type PlayableCardMode =
  | "hot_seat"
  | "most_likely_to"
  | "mind_reader"
  | "this_or_that";

export type GameMode = PlayableCardMode | "party_mix";

export type GameLength = "quick" | "full";

export interface AudienceMeta {
  id: Audience;
  label: string;
  tagline: string;
  min: number;
  max: number;
  emoji: string;
  defaultNames: string[];
  defaultAvatars: AvatarId[];
}

export const AUDIENCE_LIMITS: Record<Audience, AudienceMeta> = {
  couples: {
    id: "couples",
    label: "Couples",
    tagline: "Just the two of you",
    min: 2,
    max: 2,
    emoji: "💕",
    defaultNames: ["Alex", "Sam"],
    defaultAvatars: ["fox", "cat"],
  },
  friends: {
    id: "friends",
    label: "Friends",
    tagline: "2–12 players",
    min: 2,
    max: 12,
    emoji: "⚡",
    defaultNames: ["Maya", "Jordan", "Devon"],
    defaultAvatars: ["star", "cool", "wink"],
  },
  family: {
    id: "family",
    label: "Family",
    tagline: "2–16 players",
    min: 2,
    max: 16,
    emoji: "☀️",
    defaultNames: ["Mom", "Dad", "Taylor"],
    defaultAvatars: ["sunny", "bear", "dino"],
  },
};

export interface GameModeMeta {
  id: GameMode;
  title: string;
  shortTitle: string;
  hook: string;
  badge: string;
  quickRounds: number;
  fullRounds: number;
}

export const GAME_MODES: GameModeMeta[] = [
  {
    id: "hot_seat",
    title: "Hot Seat",
    shortTitle: "Hot Seat",
    hook: "One secret pick. Others guess.",
    badge: "Classic",
    quickRounds: 3,
    fullRounds: 6,
  },
  {
    id: "most_likely_to",
    title: "Most Likely To",
    shortTitle: "Most Likely",
    hook: "Secret votes & instant roasts.",
    badge: "Funniest",
    quickRounds: 3,
    fullRounds: 6,
  },
  {
    id: "mind_reader",
    title: "Mind Reader",
    shortTitle: "Mind Reader",
    hook: "Pick yours, predict theirs.",
    badge: "Deep Sync",
    quickRounds: 3,
    fullRounds: 5,
  },
  {
    id: "this_or_that",
    title: "This or That Blitz",
    shortTitle: "Blitz",
    hook: "Fast choices & sync score.",
    badge: "Fast",
    quickRounds: 4,
    fullRounds: 6,
  },
  {
    id: "party_mix",
    title: "Party Mix",
    shortTitle: "Party Mix",
    hook: "Random shuffle of every mode!",
    badge: "Surprise",
    quickRounds: 4,
    fullRounds: 7,
  },
];

export const PLAYER_AVATAR_EMOJIS = [
  "fox", "cat", "bear", "bunny", "sunny", "blush",
  "star", "wink", "dino", "owl", "cool", "alien",
];

export const PLAYER_COLORS = [
  "#EC4880", // Blush Rose
  "#7C3AED", // Electric Purple
  "#10B981", // Mint
  "#2563EB", // Vibrant Blue
  "#F97316", // Peach Coral
  "#14B8A6", // Turquoise
  "#F59E0B", // Sunshine
  "#A855F7", // Lavender
  "#EF4444", // Berry Red
  "#0EA5E9", // Sky
  "#6366F1", // Indigo
  "#059669", // Emerald
  "#DB2777", // Magenta
  "#D97706", // Amber
  "#8B5CF6", // Violet
  "#0D9488", // Teal
];

export interface Player {
  id: string;
  name: string;
  emoji: string;
  color: string;
}

/**
 * Perspective-safe question model:
 * - hot_seat: selfPrompt (to host), guessPrompt (to guessers, {player}, {partner}, {partner_pos}),
 *   revealPrompt (neutral third-person, zero "you"/"I").
 * - mind_reader: selfPrompt (Step 1), targetPrompt (Step 2, {target}), revealPrompt (neutral).
 * - most_likely_to / this_or_that: prompt (identical for every player & reveal).
 * All option strings must be short, vivid, and 100% pronoun-free.
 */
export interface GameQuestion {
  id: string;
  mode: PlayableCardMode;
  audiences: Audience[];
  prompt?: string;
  selfPrompt?: string;
  guessPrompt?: string;
  targetPrompt?: string;
  revealPrompt?: string;
  options?: [string, string, string, string] | [string, string];
  spiceTag: string;
  /** True only when the question uses {partner} / {partner_pos} in 2-player Couples */
  partnerScoped?: boolean;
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
  /** Required when session.players.length === 2: who this player predicts the other player voted for */
  predictedPartnerVoteId?: string;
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
  displayPrompt: string;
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
  isBonusRound: boolean;
  commentary: string;
  isMysteryWildcard: boolean;
  isAllCorrect: boolean;
}

export interface MostLikelyTwoPlayerRead {
  playerId: string;
  partnerId: string;
  votedForId: string;
  predictedPartnerVoteId: string;
  actualPartnerVoteId: string;
  predictionCorrect: boolean;
  agreedWithPartner: boolean;
  pointsEarned: number;
}

export interface MostLikelyRoundResult {
  kind: "most_likely_to";
  roundIndex: number;
  question: GameQuestion;
  displayPrompt: string;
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
  isBonusRound: boolean;
  scoreDeltas: Record<string, number>;
  twoPlayerReads?: MostLikelyTwoPlayerRead[];
  commentary: string;
}

export interface MindReaderRoundResult {
  kind: "mind_reader";
  roundIndex: number;
  question: GameQuestion;
  displayPrompt: string;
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
  isBonusRound: boolean;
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
  isBonusRound: boolean;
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

export interface SurprisingMoment {
  badge: string;
  headline: string;
  detail: string;
}

export interface SessionSummaryMetrics {
  label: string;
  value: string;
  sublabel: string;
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
  gameLength: GameLength;
  players: Player[];
  questions: GameQuestion[];
  reserveQuestions: GameQuestion[];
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
  usedCommentaries: string[];
  seenQuestionIds: string[];
  createdAt: number;
}
