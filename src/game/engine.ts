import { createEmptyPlayerStats } from "@/game/awards";
import { drawSessionDeck } from "@/game/deck";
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
  type GameMode,
  type GameQuestion,
  type GameSessionState,
  type HotSeatRoundResult,
  type HotSeatSubmission,
  type MindReaderRoundResult,
  type MindReaderSubmission,
  type MostLikelyRoundResult,
  type MostLikelySubmission,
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

export interface CreateSessionInput {
  audience: Audience;
  mode: GameMode;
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
  mode: GameMode,
  players: Player[],
  roundIndex: number
): TurnActor[] {
  const n = players.length;
  if (n < 2) return [];

  if (mode === "hot_seat") {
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

  if (mode === "most_likely_to") {
    const startIdx = roundIndex % n;
    return Array.from({ length: n }, (_, offset) => ({
      playerId: players[(startIdx + offset) % n].id,
      role: "voter" as const,
    }));
  }

  if (mode === "mind_reader") {
    // Rotating derangement: targetIndex is always != playerIndex and rotates each round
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

  if (mode === "this_or_that") {
    return players.map((p) => ({
      playerId: p.id,
      role: "blitz_runner" as const,
    }));
  }

  return [];
}

export function createSession(input: CreateSessionInput): CreateSessionOutput {
  const { audience, mode, allQuestions, seenIds = [], rng = Math.random } = input;
  const players = sanitizePlayers(audience, input.players);
  const validationError = validatePlayerCount(audience, players.length);
  if (validationError) {
    throw new Error(validationError);
  }

  const modeMeta = GAME_MODES.find((m) => m.id === mode);
  const requestedRounds = input.requestedRounds ?? modeMeta?.defaultRounds ?? 6;
  const { deck, updatedSeenIds, exhaustedReshuffle } = drawSessionDeck(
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

  const session: GameSessionState = {
    id: `sess-${Date.now()}-${Math.floor(rng() * 1e6)}`,
    audience,
    mode,
    players,
    questions: deck,
    exhaustedReshuffle,
    roundIndex: 0,
    totalRounds: deck.length,
    phase: "HANDOFF",
    turnQueue: buildTurnQueue(mode, players, 0),
    turnIndex: 0,
    turnToken: 1,
    submissions: {},
    scores,
    stats,
    roundHistory: [],
    lastResult: null,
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
  if (!actor) return session;
  if (session.submissions[actor.playerId]) {
    return session;
  }

  if (session.mode === "hot_seat") {
    if (submission.kind !== "hot_seat") return session;
    const q = getCurrentQuestion(session);
    const maxOpt = q?.options?.length ?? 4;
    if (submission.optionIndex < 0 || submission.optionIndex >= maxOpt) return session;
  } else if (session.mode === "most_likely_to") {
    if (submission.kind !== "most_likely_to") return session;
    if (!session.players.some((p) => p.id === submission.targetPlayerId)) return session;
  } else if (session.mode === "mind_reader") {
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
  } else if (session.mode === "this_or_that") {
    if (submission.kind !== "this_or_that") return session;
    if (submission.picks.length !== session.questions.length) return session;
    const validIds = new Set(session.questions.map((q) => q.id));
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

function evaluateHotSeatRound(session: GameSessionState): {
  result: HotSeatRoundResult;
  scores: Record<string, number>;
  stats: Record<string, PlayerStats>;
} {
  const question = getCurrentQuestion(session)!;
  const hotSeatActor = session.turnQueue[0];
  const hotSeatPlayer = session.players.find((p) => p.id === hotSeatActor.playerId)!;
  const hostSubmission = session.submissions[hotSeatPlayer.id] as HotSeatSubmission;
  const secretOptionIndex = hostSubmission.optionIndex;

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

    let streakBonus = 0;
    let pointsEarned = 0;

    if (correct) {
      correctCount += 1;
      pStats.correctPredictions += 1;
      if (pStats.hotStreak >= 1) {
        streakBonus = HOT_SEAT_STREAK_BONUS;
      }
      pStats.hotStreak += 1;
      pointsEarned = HOT_SEAT_GUESS_POINTS + streakBonus;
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

  let hotSeatPointsEarned = 0;
  if (isTwoPlayer) {
    hotSeatPointsEarned = correctCount === 1 ? HOT_SEAT_HOST_OPEN_BOOK_2P : 0;
  } else if (isMysteryWildcard) {
    hotSeatPointsEarned = HOT_SEAT_HOST_MYSTERY_WILDCARD;
  } else {
    hotSeatPointsEarned = correctCount * HOT_SEAT_HOST_PER_HIT_MULTI;
  }

  scores[hotSeatPlayer.id] = (scores[hotSeatPlayer.id] ?? 0) + hotSeatPointsEarned;
  stats[hotSeatPlayer.id].timesInHotSeatOrTarget += 1;
  stats[hotSeatPlayer.id].timesPredictedCorrectly += correctCount;

  let commentary: string;
  if (isTwoPlayer) {
    commentary =
      correctCount === 1
        ? `Telepathy alert! You read ${hotSeatPlayer.name} like a paperback.`
        : `Plot twist! ${hotSeatPlayer.name} just kept you guessing.`;
  } else if (isAllCorrect) {
    commentary = `Clean sweep! Literally everyone knows ${hotSeatPlayer.name} inside out.`;
  } else if (isMysteryWildcard) {
    commentary = `Complete enigma! Zero right guesses — ${hotSeatPlayer.name} steals a +${HOT_SEAT_HOST_MYSTERY_WILDCARD} Mystery Bonus!`;
  } else if (correctCount > totalGuessers / 2) {
    commentary = `${correctCount} of ${totalGuessers} nailed it — ${hotSeatPlayer.name} is surprisingly predictable.`;
  } else {
    commentary = `Only ${correctCount} of ${totalGuessers} got ${hotSeatPlayer.name} right. The lore runs deep!`;
  }

  return {
    result: {
      kind: "hot_seat",
      roundIndex: session.roundIndex,
      question,
      hotSeatPlayerId: hotSeatPlayer.id,
      secretOptionIndex,
      guesses,
      hotSeatPointsEarned,
      commentary,
      isMysteryWildcard,
      isAllCorrect,
    },
    scores,
    stats,
  };
}

function evaluateMostLikelyRound(session: GameSessionState): {
  result: MostLikelyRoundResult;
  scores: Record<string, number>;
  stats: Record<string, PlayerStats>;
} {
  const question = getCurrentQuestion(session)!;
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

  if (!isTotalChaos) {
    for (const wId of winnerIds) {
      for (const voterId of votersByTarget[wId]) {
        scores[voterId] = (scores[voterId] ?? 0) + MOST_LIKELY_CONSENSUS_POINTS;
        scoreDeltas[voterId] = MOST_LIKELY_CONSENSUS_POINTS;
        stats[voterId].consensusHits += 1;
      }
    }
  }

  const nameOf = (id: string) =>
    session.players.find((p) => p.id === id)?.name ?? "Someone";

  let commentary: string;
  if (isTwoPlayer) {
    if (isUnanimous) {
      commentary = `Unanimous verdict! You both immediately pinned ${nameOf(winnerIds[0])}.`;
    } else {
      const [p1, p2] = session.players;
      const v1 = (session.submissions[p1.id] as MostLikelySubmission).targetPlayerId;
      const v2 = (session.submissions[p2.id] as MostLikelySubmission).targetPlayerId;
      if (v1 === p1.id && v2 === p2.id) {
        commentary = "Double confession! You both turned yourselves in. Iconic.";
      } else {
        commentary = "Spider-Man pointing meme! You blamed each other instantly.";
      }
    }
  } else if (isUnanimous) {
    commentary = `GUILTY AS CHARGED! Every single vote hit ${nameOf(winnerIds[0])}!`;
  } else if (isTotalChaos) {
    commentary = "Total courtroom anarchy! Not even two people agreed on the suspect.";
  } else if (isTie) {
    commentary = `Deadlock! ${winnerIds.map(nameOf).join(" & ")} split the verdict with ${maxVotes} votes each.`;
  } else {
    commentary = `The people have spoken: ${nameOf(winnerIds[0])} wins the crown with ${maxVotes} votes!`;
  }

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
      tally,
      winnerIds,
      maxVotes,
      isTie,
      isTotalChaos,
      isUnanimous,
      scoreDeltas,
      commentary,
    },
    scores,
    stats,
  };
}

function evaluateMindReaderRound(session: GameSessionState): {
  result: MindReaderRoundResult;
  scores: Record<string, number>;
  stats: Record<string, PlayerStats>;
} {
  const question = getCurrentQuestion(session)!;
  const scores = { ...session.scores };
  const stats: Record<string, PlayerStats> = {};
  const targetBonuses: Record<string, number> = {};

  for (const p of session.players) {
    stats[p.id] = { ...(session.stats[p.id] ?? createEmptyPlayerStats()) };
    targetBonuses[p.id] = 0;
  }

  const isTwoPlayer = session.players.length === 2;
  const targetBonusPerHit = isTwoPlayer
    ? MIND_READER_TARGET_BONUS_2P
    : MIND_READER_TARGET_BONUS_MULTI;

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
      pointsEarned = MIND_READER_HIT_POINTS + (twinTelepathy ? MIND_READER_TWIN_TELEPATHY_BONUS : 0);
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
  let commentary: string;
  if (totalHits === entries.length) {
    commentary =
      twinCount > 0
        ? "FULL TELEPATHY! Everyone nailed their target with Twin Sync energy!"
        : "Scary accuracy! 100% of the room read each other's minds.";
  } else if (totalHits === 0) {
    commentary = "Zero mind reads landed! Apparently you're all full of plot twists.";
  } else {
    commentary = `${totalHits} of ${entries.length} secret reads hit the mark!`;
  }

  return {
    result: {
      kind: "mind_reader",
      roundIndex: session.roundIndex,
      question,
      entries,
      targetBonuses,
      commentary,
    },
    scores,
    stats,
  };
}

function evaluateBlitzRound(session: GameSessionState): {
  result: BlitzRoundResult;
  scores: Record<string, number>;
  stats: Record<string, PlayerStats>;
} {
  const scores = { ...session.scores };
  const stats: Record<string, PlayerStats> = {};
  const speedBonuses: Record<string, number> = {};
  const matchBonuses: Record<string, number> = {};

  for (const p of session.players) {
    stats[p.id] = { ...(session.stats[p.id] ?? createEmptyPlayerStats()) };
    const sub = session.submissions[p.id] as BlitzSubmission;
    const speedSum = sub.picks.reduce((acc, pk) => acc + Math.max(0, pk.speedBonus), 0);
    const avgMs =
      sub.picks.length > 0
        ? Math.round(sub.picks.reduce((acc, pk) => acc + Math.max(0, pk.elapsedMs), 0) / sub.picks.length)
        : 0;
    speedBonuses[p.id] = speedSum;
    matchBonuses[p.id] = 0;
    stats[p.id].fastestBlitzAvgMs = avgMs;
    scores[p.id] = (scores[p.id] ?? 0) + speedSum;
  }

  const prompts: BlitzPromptBreakdown[] = [];
  let totalUnanimousOrMatched = 0;

  for (const q of session.questions) {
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
        matchBonuses[id] += BLITZ_MATCH_POINTS;
        scores[id] = (scores[id] ?? 0) + BLITZ_MATCH_POINTS;
        stats[id].consensusHits += 1;
      }
      if (aLen === session.players.length || bLen === session.players.length) {
        totalUnanimousOrMatched += 1;
      }
    }

    const isDivisive = aLen > 0 && bLen > 0 && Math.abs(aLen - bLen) <= 1;
    prompts.push({
      question: q,
      optionAVoters,
      optionBVoters,
      winningSide,
      isDivisive,
    });
  }

  const commentary =
    totalUnanimousOrMatched === session.questions.length
      ? "Flawless victory! You agreed on literally EVERY single dilemma."
      : totalUnanimousOrMatched === 0
      ? "Zero unanimous sweeps — every choice sparked a debate!"
      : `${totalUnanimousOrMatched} of ${session.questions.length} dilemmas hit unanimous agreement!`;

  return {
    result: {
      kind: "this_or_that",
      prompts,
      speedBonuses,
      matchBonuses,
      commentary,
    },
    scores,
    stats,
  };
}

export function revealRound(
  session: GameSessionState,
  turnToken: number
): GameSessionState {
  if (session.phase !== "ROUND_READY" || session.turnToken !== turnToken) {
    return session;
  }

  const outcome =
    session.mode === "hot_seat"
      ? evaluateHotSeatRound(session)
      : session.mode === "most_likely_to"
      ? evaluateMostLikelyRound(session)
      : session.mode === "mind_reader"
      ? evaluateMindReaderRound(session)
      : session.mode === "this_or_that"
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

  return {
    ...session,
    roundIndex: nextRoundIndex,
    phase: "HANDOFF",
    turnQueue: buildTurnQueue(session.mode, session.players, nextRoundIndex),
    turnIndex: 0,
    submissions: {},
    lastResult: null,
    turnToken: session.turnToken + 1,
  };
}

export function formatQuestionPrompt(
  question: GameQuestion,
  role: TurnActor["role"],
  hotSeatName?: string
): string {
  if (role === "hot_seat" && question.selfPrompt) {
    return question.selfPrompt;
  }
  if (hotSeatName) {
    return question.prompt.replaceAll("{player}", hotSeatName);
  }
  return question.prompt;
}
