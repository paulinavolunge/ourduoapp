import { createEmptyPlayerStats } from "@/game/awards";
import { pickCommentary } from "@/game/commentary";
import { dedupeKeepLatest, drawSessionDeck } from "@/game/deck";
import {
  AUDIENCE_LIMITS,
  GAME_MODES,
  PLAYER_AVATAR_EMOJIS,
  PLAYER_COLORS,
  type Audience,
  type BlitzPick,
  type BlitzPromptBreakdown,
  type BlitzRoundResult,
  type BlitzSubmission,
  type GameLength,
  type GameMode,
  type GameQuestion,
  type GameSessionState,
  type HotSeatRoundResult,
  type HotSeatSubmission,
  type MindReaderRoundResult,
  type MindReaderSubmission,
  type MostLikelyRoundResult,
  type MostLikelySubmission,
  type MostLikelyTwoPlayerRead,
  type PlayableCardMode,
  type Player,
  type PlayerStats,
  type TurnActor,
  type TurnSubmission,
} from "@/game/types";

export const HOT_SEAT_GUESS_POINTS = 100;
export const HOT_SEAT_STREAK_BONUS = 25;
export const HOT_SEAT_HOST_OPEN_BOOK_2P = 50;
export const HOT_SEAT_HOST_PER_HIT_MULTI = 40;
export const HOT_SEAT_HOST_MYSTERY_WILDCARD = 50;
export const MOST_LIKELY_CONSENSUS_POINTS = 100;
export const MOST_LIKELY_2P_PREDICT_POINTS = 100;
export const MOST_LIKELY_2P_AGREE_BONUS = 50;
export const MIND_READER_HIT_POINTS = 120;
export const MIND_READER_TARGET_BONUS_2P = 30;
export const MIND_READER_TARGET_BONUS_MULTI = 25;
export const MIND_READER_TWIN_TELEPATHY_BONUS = 40;
export const BLITZ_TIMER_MS = 8000;
export const BLITZ_MAX_SPEED_BONUS = 20;
export const BLITZ_MATCH_POINTS = 100;

export function computeBlitzSpeedBonus(elapsedMs: number): number {
  const clamped = Math.max(0, elapsedMs);
  if (clamped >= BLITZ_TIMER_MS) return 0;
  return Math.round(((BLITZ_TIMER_MS - clamped) / BLITZ_TIMER_MS) * BLITZ_MAX_SPEED_BONUS);
}

export function getActiveRoundMode(session: GameSessionState): PlayableCardMode {
  if (session.mode === "party_mix") {
    return session.questions[session.roundIndex]?.mode ?? "hot_seat";
  }
  return session.mode;
}

export function getHotSeatRoundIndices(session: GameSessionState): number[] {
  if (session.mode === "hot_seat") {
    return session.questions.map((_, idx) => idx);
  }
  if (session.mode === "party_mix") {
    const indices: number[] = [];
    session.questions.forEach((q, idx) => {
      if (q.mode === "hot_seat") indices.push(idx);
    });
    return indices;
  }
  return [];
}

export function isFinaleBonusRound(session: GameSessionState): boolean {
  if (session.mode === "this_or_that") return false;
  if (getActiveRoundMode(session) === "hot_seat") return false;
  return session.totalRounds >= 3 && session.roundIndex === session.totalRounds - 1;
}

export interface CreateSessionInput {
  audience: Audience;
  mode: GameMode;
  gameLength?: GameLength;
  players: Player[];
  allQuestions: GameQuestion[];
  seenIds?: string[];
  requestedRounds?: number;
  rng?: () => number;
}

export interface CreateSessionOutput {
  session: GameSessionState;
  updatedSeenIds: string[];
}

export function sanitizePlayers(audience: Audience, rawPlayers: Player[]): Player[] {
  const limits = AUDIENCE_LIMITS[audience];
  const trimmed = rawPlayers
    .map((p, idx) => ({
      id: p.id || `${audience}-p-${idx + 1}`,
      name: (p.name || "").trim().slice(0, 18) || `Player ${idx + 1}`,
      emoji: p.emoji || PLAYER_AVATAR_EMOJIS[idx % PLAYER_AVATAR_EMOJIS.length],
      color: p.color || PLAYER_COLORS[idx % PLAYER_COLORS.length],
    }))
    .slice(0, limits.max);

  const seen = new Set<string>();
  return trimmed.map((p, idx) => {
    let id = p.id;
    while (seen.has(id)) {
      id = `${p.id}-${idx}`;
    }
    seen.add(id);
    return { ...p, id };
  });
}

export function validatePlayerCount(audience: Audience, count: number): string | null {
  const limits = AUDIENCE_LIMITS[audience];
  if (count < limits.min) {
    return `${limits.label} needs at least ${limits.min} players.`;
  }
  if (count > limits.max) {
    return `${limits.label} allows up to ${limits.max} players.`;
  }
  return null;
}

export function buildTurnQueue(
  cardMode: PlayableCardMode,
  players: Player[],
  roundIndex: number
): TurnActor[] {
  const n = players.length;
  if (n < 2) return [];

  if (cardMode === "hot_seat") {
    const hotSeatIdx = roundIndex % n;
    const queue: TurnActor[] = [
      { playerId: players[hotSeatIdx].id, role: "hot_seat" },
    ];
    for (let offset = 1; offset < n; offset++) {
      const idx = (hotSeatIdx + offset) % n;
      queue.push({
        playerId: players[idx].id,
        role: "guesser",
        targetPlayerId: players[hotSeatIdx].id,
      });
    }
    return queue;
  }

  if (cardMode === "most_likely_to") {
    const startIdx = roundIndex % n;
    return Array.from({ length: n }, (_, offset) => ({
      playerId: players[(startIdx + offset) % n].id,
      role: "voter" as const,
    }));
  }

  if (cardMode === "mind_reader") {
    const step = (roundIndex % (n - 1)) + 1;
    const startIdx = roundIndex % n;
    return Array.from({ length: n }, (_, offset) => {
      const playerIdx = (startIdx + offset) % n;
      const targetIdx = (playerIdx + step) % n;
      return {
        playerId: players[playerIdx].id,
        role: "mind_reader" as const,
        targetPlayerId: players[targetIdx].id,
      };
    });
  }

  return players.map((p) => ({
    playerId: p.id,
    role: "blitz_runner" as const,
  }));
}

export function createSession(input: CreateSessionInput): CreateSessionOutput {
  const {
    audience,
    mode,
    gameLength = "quick",
    allQuestions,
    seenIds = [],
    rng = Math.random,
  } = input;
  const players = sanitizePlayers(audience, input.players);
  const validationError = validatePlayerCount(audience, players.length);
  if (validationError) {
    throw new Error(validationError);
  }

  const modeMeta = GAME_MODES.find((m) => m.id === mode);
  const defaultLen =
    gameLength === "full" ? modeMeta?.fullRounds ?? 6 : modeMeta?.quickRounds ?? 3;
  const requestedRounds = input.requestedRounds ?? defaultLen;
  const { deck, reserve, updatedSeenIds, exhaustedReshuffle } = drawSessionDeck(
    allQuestions,
    audience,
    mode,
    requestedRounds,
    seenIds,
    rng
  );

  if (deck.length === 0) {
    throw new Error(`No questions available for ${audience} / ${mode}.`);
  }

  const scores: Record<string, number> = {};
  const stats: Record<string, PlayerStats> = {};
  for (const player of players) {
    scores[player.id] = 0;
    stats[player.id] = createEmptyPlayerStats();
  }

  const firstCardMode: PlayableCardMode = mode === "party_mix" ? deck[0].mode : mode;

  const session: GameSessionState = {
    id: `sess-${Date.now()}-${Math.floor(rng() * 1e6)}`,
    audience,
    mode,
    gameLength,
    players,
    questions: deck,
    reserveQuestions: reserve,
    exhaustedReshuffle,
    roundIndex: 0,
    totalRounds: deck.length,
    phase: "HANDOFF",
    turnQueue: buildTurnQueue(firstCardMode, players, 0),
    turnIndex: 0,
    turnToken: 1,
    submissions: {},
    scores,
    stats,
    roundHistory: [],
    lastResult: null,
    usedCommentaries: [],
    seenQuestionIds: updatedSeenIds,
    createdAt: Date.now(),
  };

  return { session, updatedSeenIds };
}

export function getCurrentActor(session: GameSessionState): TurnActor | null {
  return session.turnQueue[session.turnIndex] ?? null;
}

export function getCurrentQuestion(session: GameSessionState): GameQuestion | null {
  return session.questions[session.roundIndex] ?? null;
}

export function getBlitzQuestionsForRound(session: GameSessionState): GameQuestion[] {
  if (session.mode === "this_or_that") {
    return session.questions;
  }
  const current = session.questions[session.roundIndex];
  return current ? [current] : [];
}

export function canSkipQuestion(session: GameSessionState): boolean {
  if (session.mode === "this_or_that") return false;
  if (session.phase !== "ACTIVE_TURN" && session.phase !== "HANDOFF") return false;
  const activeMode = getActiveRoundMode(session);
  return session.reserveQuestions.some((q) => q.mode === activeMode);
}

/**
 * Replaces the current question with a fresh reserve question matching the active round mode.
 * Zero points added or deducted; resets partial round submissions so everyone answers the SAME prompt.
 */
export function skipCurrentQuestion(
  session: GameSessionState,
  turnToken: number
): GameSessionState {
  if (session.turnToken !== turnToken || !canSkipQuestion(session)) {
    return session;
  }
  const activeMode = getActiveRoundMode(session);
  const reserveIdx = session.reserveQuestions.findIndex((q) => q.mode === activeMode);
  if (reserveIdx === -1) return session;

  const replacement = session.reserveQuestions[reserveIdx];
  const nextReserve = [
    ...session.reserveQuestions.slice(0, reserveIdx),
    ...session.reserveQuestions.slice(reserveIdx + 1),
  ];
  const nextQuestions = session.questions.map((q, idx) =>
    idx === session.roundIndex ? replacement : q
  );
  const nextSeenQuestionIds = dedupeKeepLatest([
    ...(session.seenQuestionIds ?? session.questions.map((q) => q.id)),
    replacement.id,
  ]);

  // If still on Player 1's active turn, swap seamlessly in-place with zero extra handoff click
  const keepActive = session.turnIndex === 0 && session.phase === "ACTIVE_TURN";

  return {
    ...session,
    questions: nextQuestions,
    reserveQuestions: nextReserve,
    seenQuestionIds: nextSeenQuestionIds,
    submissions: {},
    turnIndex: 0,
    phase: keepActive ? "ACTIVE_TURN" : "HANDOFF",
    turnToken: session.turnToken + 1,
  };
}

export function unlockCurtain(
  session: GameSessionState,
  turnToken: number
): GameSessionState {
  if (session.phase !== "HANDOFF" || session.turnToken !== turnToken) {
    return session;
  }
  return {
    ...session,
    phase: "ACTIVE_TURN",
    turnToken: session.turnToken + 1,
  };
}

export function submitTurn(
  session: GameSessionState,
  turnToken: number,
  submission: TurnSubmission
): GameSessionState {
  if (session.phase !== "ACTIVE_TURN" || session.turnToken !== turnToken) {
    return session;
  }
  const actor = getCurrentActor(session);
  if (!actor || session.submissions[actor.playerId]) return session;

  const cardMode = getActiveRoundMode(session);

  if (cardMode === "hot_seat") {
    if (submission.kind !== "hot_seat") return session;
    const q = getCurrentQuestion(session);
    const maxOpt = q?.options?.length ?? 4;
    if (submission.optionIndex < 0 || submission.optionIndex >= maxOpt) return session;
  } else if (cardMode === "most_likely_to") {
    if (submission.kind !== "most_likely_to") return session;
    if (!session.players.some((p) => p.id === submission.targetPlayerId)) return session;
    if (session.players.length === 2) {
      if (
        !submission.predictedPartnerVoteId ||
        !session.players.some((p) => p.id === submission.predictedPartnerVoteId)
      ) {
        return session;
      }
    }
  } else if (cardMode === "mind_reader") {
    if (submission.kind !== "mind_reader") return session;
    const q = getCurrentQuestion(session);
    const maxOpt = q?.options?.length ?? 4;
    if (
      submission.ownOptionIndex < 0 ||
      submission.ownOptionIndex >= maxOpt ||
      submission.predictedOptionIndex < 0 ||
      submission.predictedOptionIndex >= maxOpt ||
      submission.targetPlayerId !== actor.targetPlayerId
    ) {
      return session;
    }
  } else if (cardMode === "this_or_that") {
    if (submission.kind !== "this_or_that") return session;
    const blitzQuestions = getBlitzQuestionsForRound(session);
    if (submission.picks.length !== blitzQuestions.length) return session;
    const validIds = new Set(blitzQuestions.map((q) => q.id));
    const seenPickIds = new Set<string>();
    for (const pick of submission.picks) {
      if (!validIds.has(pick.questionId) || seenPickIds.has(pick.questionId)) return session;
      if (pick.optionIndex !== 0 && pick.optionIndex !== 1) return session;
      seenPickIds.add(pick.questionId);
    }
  } else {
    return session;
  }

  const nextSubmissions: Record<string, TurnSubmission> = {
    ...session.submissions,
    [actor.playerId]: submission,
  };
  const nextTurnIndex = session.turnIndex + 1;
  const allSubmitted = nextTurnIndex >= session.turnQueue.length;

  return {
    ...session,
    submissions: nextSubmissions,
    turnIndex: allSubmitted ? session.turnIndex : nextTurnIndex,
    phase: allSubmitted ? "ROUND_READY" : "HANDOFF",
    turnToken: session.turnToken + 1,
  };
}

/**
 * Perspective-safe prompt formatter for EVERY turn role & Reveal screen.
 * Guarantees the exact same subject & scenario across host, guesser, and reveal.
 */
export function formatQuestionPrompt(
  question: GameQuestion,
  role: TurnActor["role"],
  names: { playerName?: string; partnerName?: string; targetName?: string } = {}
): string {
  const playerName = names.playerName ?? "them";
  const partnerName = names.partnerName ?? "your partner";
  const targetName = names.targetName ?? playerName;

  if (question.mode === "hot_seat") {
    if (role === "hot_seat") {
      return (question.selfPrompt ?? question.prompt ?? "")
        .replaceAll("{partner}", partnerName)
        .replaceAll("{player}", "you");
    }
    return (question.guessPrompt ?? question.prompt ?? "")
      .replaceAll("{player}", playerName)
      .replaceAll("{partner}", "you");
  }

  if (question.mode === "mind_reader") {
    return (question.selfPrompt ?? question.prompt ?? "")
      .replaceAll("{target}", targetName);
  }

  return question.prompt ?? "";
}

export function formatMindReaderTargetPrompt(
  question: GameQuestion,
  targetName: string
): string {
  return (question.targetPrompt ?? question.prompt ?? "").replaceAll("{target}", targetName);
}

export function getRevealPrompt(
  question: GameQuestion,
  names: { playerName?: string; partnerName?: string } = {}
): string {
  const base = question.revealPrompt ?? question.prompt ?? "";
  return base
    .replaceAll("{player}", names.playerName ?? "They")
    .replaceAll("{partner}", names.partnerName ?? "their partner");
}

function evaluateHotSeatRound(session: GameSessionState): {
  result: HotSeatRoundResult;
  scores: Record<string, number>;
  stats: Record<string, PlayerStats>;
  usedCommentaries: string[];
} {
  const question = getCurrentQuestion(session)!;
  const hotSeatActor = session.turnQueue[0];
  const hotSeatPlayer = session.players.find((p) => p.id === hotSeatActor.playerId)!;
  const partnerPlayer =
    session.players.length === 2
      ? session.players.find((p) => p.id !== hotSeatPlayer.id)
      : undefined;
  const hostSubmission = session.submissions[hotSeatPlayer.id] as HotSeatSubmission;
  const secretOptionIndex = hostSubmission.optionIndex;
  const isBonusRound = false;

  const hotSeatIndices = getHotSeatRoundIndices(session);
  const K = Math.max(1, hotSeatIndices.length);
  const sessionBudget = K * HOT_SEAT_GUESS_POINTS;

  const countGuessOpportunities = (pid: string): number => {
    let opps = 0;
    for (let occ = 0; occ < K; occ++) {
      const hostId = session.players[occ % session.players.length].id;
      if (hostId !== pid) opps += 1;
    }
    return opps;
  };

  const countPriorHotSeatHits = (pid: string): number => {
    let hits = 0;
    for (const r of session.roundHistory) {
      if (r.kind === "hot_seat") {
        const g = r.guesses.find((entry) => entry.playerId === pid);
        if (g?.correct) hits += 1;
      }
    }
    return hits;
  };

  const scores = { ...session.scores };
  const stats: Record<string, PlayerStats> = {};
  for (const p of session.players) {
    stats[p.id] = { ...(session.stats[p.id] ?? createEmptyPlayerStats()) };
  }

  const guesses: HotSeatRoundResult["guesses"] = [];
  let correctCount = 0;

  for (const actor of session.turnQueue.slice(1)) {
    const sub = session.submissions[actor.playerId] as HotSeatSubmission;
    const correct = sub.optionIndex === secretOptionIndex;
    const pStats = stats[actor.playerId];
    pStats.predictionAttempts += 1;

    const streakBonus = 0;
    let pointsEarned = 0;

    if (correct) {
      correctCount += 1;
      pStats.correctPredictions += 1;
      pStats.hotStreak += 1;

      const opps = Math.max(1, countGuessOpportunities(actor.playerId));
      const prevHits = countPriorHotSeatHits(actor.playerId);
      pointsEarned =
        Math.round((sessionBudget * (prevHits + 1)) / opps) -
        Math.round((sessionBudget * prevHits) / opps);
      scores[actor.playerId] = (scores[actor.playerId] ?? 0) + pointsEarned;
    } else {
      pStats.hotStreak = 0;
    }

    guesses.push({
      playerId: actor.playerId,
      optionIndex: sub.optionIndex,
      correct,
      streakBonus,
      pointsEarned,
    });
  }

  const totalGuessers = guesses.length;
  const isTwoPlayer = session.players.length === 2;
  const isMysteryWildcard = !isTwoPlayer && correctCount === 0;
  const isAllCorrect = totalGuessers > 0 && correctCount === totalGuessers;

  // When K >= 2 (all standalone Quick/Full Hot Seat games and multi-Hot-Seat Party Mix),
  // every player gets guessing opportunities normalized to the exact same sessionBudget,
  // so host bonus is 0 (no turn-order skew or dependency on others' guesses).
  // When K === 1 (e.g. a 1-Hot-Seat-card Party Mix or single-round test), the host has 0
  // guessing opportunities, so award proportional share of HOT_SEAT_GUESS_POINTS.
  const hostGuessOpps = countGuessOpportunities(hotSeatPlayer.id);
  const hotSeatPointsEarned =
    hostGuessOpps === 0 && totalGuessers > 0
      ? Math.round((HOT_SEAT_GUESS_POINTS * correctCount) / totalGuessers)
      : 0;

  scores[hotSeatPlayer.id] = (scores[hotSeatPlayer.id] ?? 0) + hotSeatPointsEarned;
  stats[hotSeatPlayer.id].timesInHotSeatOrTarget += 1;
  stats[hotSeatPlayer.id].timesPredictedCorrectly += correctCount;

  const bucket = isAllCorrect
    ? "hot_seat_all_right"
    : correctCount === 0
    ? "hot_seat_none_right"
    : correctCount > totalGuessers / 2
    ? "hot_seat_most_right"
    : "hot_seat_split";

  const { text: commentary, updatedUsed } = pickCommentary(
    bucket,
    session.audience,
    session.usedCommentaries,
    { player: hotSeatPlayer.name }
  );

  const displayPrompt = getRevealPrompt(question, {
    playerName: hotSeatPlayer.name,
    partnerName: partnerPlayer?.name,
  });

  return {
    result: {
      kind: "hot_seat",
      roundIndex: session.roundIndex,
      question,
      displayPrompt,
      hotSeatPlayerId: hotSeatPlayer.id,
      secretOptionIndex,
      guesses,
      hotSeatPointsEarned,
      isBonusRound,
      commentary,
      isMysteryWildcard,
      isAllCorrect,
    },
    scores,
    stats,
    usedCommentaries: updatedUsed,
  };
}

function evaluateMostLikelyRound(session: GameSessionState): {
  result: MostLikelyRoundResult;
  scores: Record<string, number>;
  stats: Record<string, PlayerStats>;
  usedCommentaries: string[];
} {
  const question = getCurrentQuestion(session)!;
  const isBonusRound = isFinaleBonusRound(session);
  const mult = isBonusRound ? 2 : 1;
  const scores = { ...session.scores };
  const stats: Record<string, PlayerStats> = {};
  const votersByTarget: Record<string, string[]> = {};

  for (const p of session.players) {
    stats[p.id] = { ...(session.stats[p.id] ?? createEmptyPlayerStats()) };
    votersByTarget[p.id] = [];
  }

  for (const p of session.players) {
    const sub = session.submissions[p.id] as MostLikelySubmission;
    if (!sub) continue;
    votersByTarget[sub.targetPlayerId].push(p.id);
    stats[sub.targetPlayerId].votesReceived += 1;
    if (sub.targetPlayerId === p.id) {
      stats[p.id].selfVotes += 1;
    }
  }

  let maxVotes = 0;
  for (const p of session.players) {
    maxVotes = Math.max(maxVotes, votersByTarget[p.id].length);
  }

  const winnerIds =
    maxVotes > 0
      ? session.players
          .filter((p) => votersByTarget[p.id].length === maxVotes)
          .map((p) => p.id)
      : [];

  const isTwoPlayer = session.players.length === 2;
  const isTotalChaos = maxVotes <= 1;
  const isTie = !isTotalChaos && winnerIds.length > 1;
  const isUnanimous = maxVotes === session.players.length && winnerIds.length === 1;

  const scoreDeltas: Record<string, number> = {};
  for (const p of session.players) {
    scoreDeltas[p.id] = 0;
  }

  let twoPlayerReads: MostLikelyTwoPlayerRead[] | undefined;

  if (isTwoPlayer) {
    const [p1, p2] = session.players;
    const sub1 = session.submissions[p1.id] as MostLikelySubmission;
    const sub2 = session.submissions[p2.id] as MostLikelySubmission;
    const agreed = sub1.targetPlayerId === sub2.targetPlayerId;

    const buildRead = (
      self: Player,
      partner: Player,
      selfSub: MostLikelySubmission,
      partnerSub: MostLikelySubmission
    ): MostLikelyTwoPlayerRead => {
      const predictionCorrect =
        selfSub.predictedPartnerVoteId === partnerSub.targetPlayerId;
      const pts =
        ((predictionCorrect ? MOST_LIKELY_2P_PREDICT_POINTS : 0) +
          (agreed ? MOST_LIKELY_2P_AGREE_BONUS : 0)) *
        mult;

      scores[self.id] = (scores[self.id] ?? 0) + pts;
      scoreDeltas[self.id] = pts;
      stats[self.id].predictionAttempts += 1;
      stats[partner.id].timesInHotSeatOrTarget += 1;
      if (predictionCorrect) {
        stats[self.id].correctPredictions += 1;
        stats[partner.id].timesPredictedCorrectly += 1;
      }
      if (agreed) {
        stats[self.id].consensusHits += 1;
      }

      return {
        playerId: self.id,
        partnerId: partner.id,
        votedForId: selfSub.targetPlayerId,
        predictedPartnerVoteId: selfSub.predictedPartnerVoteId ?? "",
        actualPartnerVoteId: partnerSub.targetPlayerId,
        predictionCorrect,
        agreedWithPartner: agreed,
        pointsEarned: pts,
      };
    };

    twoPlayerReads = [
      buildRead(p1, p2, sub1, sub2),
      buildRead(p2, p1, sub2, sub1),
    ];
  } else if (!isTotalChaos) {
    for (const wId of winnerIds) {
      for (const voterId of votersByTarget[wId]) {
        const pts = MOST_LIKELY_CONSENSUS_POINTS * mult;
        scores[voterId] = (scores[voterId] ?? 0) + pts;
        scoreDeltas[voterId] = pts;
        stats[voterId].consensusHits += 1;
      }
    }
  }

  const nameOf = (id: string) =>
    session.players.find((p) => p.id === id)?.name ?? "Someone";

  let bucket: Parameters<typeof pickCommentary>[0] = "most_likely_majority";
  if (isTwoPlayer && isTotalChaos) {
    const [p1, p2] = session.players;
    const v1 = (session.submissions[p1.id] as MostLikelySubmission).targetPlayerId;
    const v2 = (session.submissions[p2.id] as MostLikelySubmission).targetPlayerId;
    bucket = v1 === p1.id && v2 === p2.id ? "most_likely_self_double" : "most_likely_chaos_split";
  } else if (isUnanimous) {
    bucket = "most_likely_unanimous";
  } else if (isTotalChaos) {
    bucket = "most_likely_chaos_split";
  } else if (isTie) {
    bucket = "most_likely_tie";
  }

  const { text: commentary, updatedUsed } = pickCommentary(
    bucket,
    session.audience,
    session.usedCommentaries,
    {
      winner: winnerIds[0] ? nameOf(winnerIds[0]) : undefined,
      winners: winnerIds.map(nameOf).join(" & "),
    }
  );

  const tally: MostLikelyRoundResult["tally"] = session.players
    .map((p) => ({
      playerId: p.id,
      votes: votersByTarget[p.id].length,
      voters: votersByTarget[p.id],
      isWinner: !isTotalChaos && winnerIds.includes(p.id),
    }))
    .sort((a, b) => b.votes - a.votes || a.playerId.localeCompare(b.playerId));

  return {
    result: {
      kind: "most_likely_to",
      roundIndex: session.roundIndex,
      question,
      displayPrompt: getRevealPrompt(question),
      tally,
      winnerIds,
      maxVotes,
      isTie,
      isTotalChaos,
      isUnanimous,
      isBonusRound,
      scoreDeltas,
      twoPlayerReads,
      commentary,
    },
    scores,
    stats,
    usedCommentaries: updatedUsed,
  };
}

function evaluateMindReaderRound(session: GameSessionState): {
  result: MindReaderRoundResult;
  scores: Record<string, number>;
  stats: Record<string, PlayerStats>;
  usedCommentaries: string[];
} {
  const question = getCurrentQuestion(session)!;
  const isBonusRound = isFinaleBonusRound(session);
  const mult = isBonusRound ? 2 : 1;
  const scores = { ...session.scores };
  const stats: Record<string, PlayerStats> = {};
  const targetBonuses: Record<string, number> = {};

  for (const p of session.players) {
    stats[p.id] = { ...(session.stats[p.id] ?? createEmptyPlayerStats()) };
    targetBonuses[p.id] = 0;
  }

  const isTwoPlayer = session.players.length === 2;
  const targetBonusPerHit =
    (isTwoPlayer ? MIND_READER_TARGET_BONUS_2P : MIND_READER_TARGET_BONUS_MULTI) * mult;

  const entries: MindReaderRoundResult["entries"] = [];
  let totalHits = 0;

  for (const actor of session.turnQueue) {
    const sub = session.submissions[actor.playerId] as MindReaderSubmission;
    const targetSub = session.submissions[sub.targetPlayerId] as MindReaderSubmission;
    const targetActualOptionIndex = targetSub.ownOptionIndex;
    const correct = sub.predictedOptionIndex === targetActualOptionIndex;
    const twinTelepathy = correct && sub.ownOptionIndex === targetActualOptionIndex;

    stats[actor.playerId].predictionAttempts += 1;
    stats[sub.targetPlayerId].timesInHotSeatOrTarget += 1;

    let pointsEarned = 0;
    if (correct) {
      totalHits += 1;
      stats[actor.playerId].correctPredictions += 1;
      stats[sub.targetPlayerId].timesPredictedCorrectly += 1;
      pointsEarned =
        (MIND_READER_HIT_POINTS + (twinTelepathy ? MIND_READER_TWIN_TELEPATHY_BONUS : 0)) *
        mult;
      if (twinTelepathy) {
        stats[actor.playerId].twinTelepathies += 1;
      }
      scores[actor.playerId] = (scores[actor.playerId] ?? 0) + pointsEarned;

      targetBonuses[sub.targetPlayerId] += targetBonusPerHit;
      scores[sub.targetPlayerId] = (scores[sub.targetPlayerId] ?? 0) + targetBonusPerHit;
    }

    entries.push({
      playerId: actor.playerId,
      ownOptionIndex: sub.ownOptionIndex,
      targetPlayerId: sub.targetPlayerId,
      targetActualOptionIndex,
      predictedOptionIndex: sub.predictedOptionIndex,
      correct,
      twinTelepathy,
      pointsEarned,
    });
  }

  const twinCount = entries.filter((e) => e.twinTelepathy).length;
  const bucket =
    twinCount > 0
      ? "mind_reader_twin"
      : totalHits === entries.length
      ? "mind_reader_perfect"
      : totalHits === 0
      ? "mind_reader_none"
      : "mind_reader_partial";

  const { text: commentary, updatedUsed } = pickCommentary(
    bucket,
    session.audience,
    session.usedCommentaries
  );

  return {
    result: {
      kind: "mind_reader",
      roundIndex: session.roundIndex,
      question,
      displayPrompt: getRevealPrompt(question),
      entries,
      targetBonuses,
      isBonusRound,
      commentary,
    },
    scores,
    stats,
    usedCommentaries: updatedUsed,
  };
}

function evaluateBlitzRound(session: GameSessionState): {
  result: BlitzRoundResult;
  scores: Record<string, number>;
  stats: Record<string, PlayerStats>;
  usedCommentaries: string[];
} {
  const blitzQuestions = getBlitzQuestionsForRound(session);
  const isBonusRound = isFinaleBonusRound(session);
  const mult = isBonusRound ? 2 : 1;
  const scores = { ...session.scores };
  const stats: Record<string, PlayerStats> = {};
  const speedBonuses: Record<string, number> = {};
  const matchBonuses: Record<string, number> = {};

  for (const p of session.players) {
    stats[p.id] = { ...(session.stats[p.id] ?? createEmptyPlayerStats()) };
    const sub = session.submissions[p.id] as BlitzSubmission;
    const speedSum = sub.picks.reduce((acc, pk) => acc + Math.max(0, pk.speedBonus), 0) * mult;
    const avgMs =
      sub.picks.length > 0
        ? Math.round(
            sub.picks.reduce((acc, pk) => acc + Math.max(0, pk.elapsedMs), 0) /
              sub.picks.length
          )
        : 0;
    speedBonuses[p.id] = speedSum;
    matchBonuses[p.id] = 0;
    if (avgMs > 0) {
      stats[p.id].fastestBlitzAvgMs =
        stats[p.id].fastestBlitzAvgMs > 0
          ? Math.min(stats[p.id].fastestBlitzAvgMs, avgMs)
          : avgMs;
    }
    scores[p.id] = (scores[p.id] ?? 0) + speedSum;
  }

  const prompts: BlitzPromptBreakdown[] = [];
  let totalUnanimous = 0;

  for (const q of blitzQuestions) {
    const optionAVoters: string[] = [];
    const optionBVoters: string[] = [];
    for (const p of session.players) {
      const sub = session.submissions[p.id] as BlitzSubmission;
      const pick = sub.picks.find((pk: BlitzPick) => pk.questionId === q.id);
      if (pick?.optionIndex === 0) optionAVoters.push(p.id);
      else if (pick?.optionIndex === 1) optionBVoters.push(p.id);
    }

    const aLen = optionAVoters.length;
    const bLen = optionBVoters.length;
    let winningSide: 0 | 1 | "tie" = "tie";
    if (aLen > bLen) winningSide = 0;
    else if (bLen > aLen) winningSide = 1;

    const maxSide = Math.max(aLen, bLen);
    if (maxSide >= 2) {
      const winners =
        winningSide === 0
          ? optionAVoters
          : winningSide === 1
          ? optionBVoters
          : [...optionAVoters, ...optionBVoters];
      for (const id of winners) {
        const pts = BLITZ_MATCH_POINTS * mult;
        matchBonuses[id] += pts;
        scores[id] = (scores[id] ?? 0) + pts;
        stats[id].consensusHits += 1;
      }
      if (aLen === session.players.length || bLen === session.players.length) {
        totalUnanimous += 1;
      }
    }

    prompts.push({
      question: q,
      optionAVoters,
      optionBVoters,
      winningSide,
      isDivisive: aLen > 0 && bLen > 0 && Math.abs(aLen - bLen) <= 1,
    });
  }

  const ratio = blitzQuestions.length > 0 ? totalUnanimous / blitzQuestions.length : 0;
  const bucket =
    ratio >= 0.7 ? "blitz_high_sync" : ratio >= 0.3 ? "blitz_mixed" : "blitz_opposite";
  const { text: commentary, updatedUsed } = pickCommentary(
    bucket,
    session.audience,
    session.usedCommentaries
  );

  return {
    result: {
      kind: "this_or_that",
      prompts,
      speedBonuses,
      matchBonuses,
      isBonusRound,
      commentary,
    },
    scores,
    stats,
    usedCommentaries: updatedUsed,
  };
}

export function revealRound(
  session: GameSessionState,
  turnToken: number
): GameSessionState {
  if (session.phase !== "ROUND_READY" || session.turnToken !== turnToken) {
    return session;
  }

  const cardMode = getActiveRoundMode(session);
  const outcome =
    cardMode === "hot_seat"
      ? evaluateHotSeatRound(session)
      : cardMode === "most_likely_to"
      ? evaluateMostLikelyRound(session)
      : cardMode === "mind_reader"
      ? evaluateMindReaderRound(session)
      : cardMode === "this_or_that"
      ? evaluateBlitzRound(session)
      : null;

  if (!outcome) return session;

  return {
    ...session,
    phase: "ROUND_REVEAL",
    turnToken: session.turnToken + 1,
    scores: outcome.scores,
    stats: outcome.stats,
    lastResult: outcome.result,
    roundHistory: [...session.roundHistory, outcome.result],
    usedCommentaries: outcome.usedCommentaries,
  };
}

export function advanceRound(
  session: GameSessionState,
  turnToken: number
): GameSessionState {
  if (session.phase !== "ROUND_REVEAL" || session.turnToken !== turnToken) {
    return session;
  }

  const nextRoundIndex = session.roundIndex + 1;
  if (session.mode === "this_or_that" || nextRoundIndex >= session.totalRounds) {
    return {
      ...session,
      phase: "FINAL_RESULTS",
      turnToken: session.turnToken + 1,
    };
  }

  const nextCardMode: PlayableCardMode =
    session.mode === "party_mix"
      ? session.questions[nextRoundIndex].mode
      : session.mode;

  const queueRoundIndex =
    nextCardMode === "hot_seat"
      ? Math.max(0, getHotSeatRoundIndices(session).indexOf(nextRoundIndex))
      : nextRoundIndex;

  return {
    ...session,
    roundIndex: nextRoundIndex,
    phase: "HANDOFF",
    turnQueue: buildTurnQueue(nextCardMode, session.players, queueRoundIndex),
    turnIndex: 0,
    submissions: {},
    lastResult: null,
    turnToken: session.turnToken + 1,
  };
}
