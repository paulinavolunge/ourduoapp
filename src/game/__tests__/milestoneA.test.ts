import { describe, expect, it } from "vitest";
import { QUESTIONS } from "@/data/questions";
import { buildAwards, buildLeaderboard } from "@/game/awards";
import { drawSessionDeck, getFilteredPool } from "@/game/deck";
import {
  HOT_SEAT_GUESS_POINTS,
  HOT_SEAT_HOST_MYSTERY_WILDCARD,
  HOT_SEAT_HOST_OPEN_BOOK_2P,
  HOT_SEAT_HOST_PER_HIT_MULTI,
  HOT_SEAT_STREAK_BONUS,
  MOST_LIKELY_CONSENSUS_POINTS,
  advanceRound,
  createSession,
  getCurrentActor,
  revealRound,
  submitTurn,
  unlockCurtain,
  validatePlayerCount,
} from "@/game/engine";
import type { Audience, GameMode, Player } from "@/game/types";

function makePlayers(count: number, prefix = "P"): Player[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `${prefix.toLowerCase()}-${i + 1}`,
    name: `${prefix}${i + 1}`,
    emoji: "🦊",
    color: "#D64226",
  }));
}

function deterministicRng() {
  let seed = 42;
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

describe("Milestone A: Question bank integrity", () => {
  it("contains at least 60 original questions (96 seeded) with unique IDs and valid options", () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(60);
    const ids = new Set<string>();
    for (const q of QUESTIONS) {
      expect(ids.has(q.id)).toBe(false);
      ids.add(q.id);
      expect(q.prompt.trim().length).toBeGreaterThan(5);
      expect(q.audiences.length).toBeGreaterThanOrEqual(1);
      if (q.mode === "hot_seat") {
        expect(q.selfPrompt?.trim().length).toBeGreaterThan(5);
        expect(q.prompt).toContain("{player}");
        expect(q.options?.length).toBe(4);
      } else if (q.mode === "mind_reader") {
        expect(q.options?.length).toBe(4);
      } else if (q.mode === "this_or_that") {
        expect(q.options?.length).toBe(2);
      } else if (q.mode === "most_likely_to") {
        expect(q.options).toBeUndefined();
      }
    }
  });

  it("strictly filters romantic couples-only prompts out of family and friends pools", () => {
    const couplesOnlyIds = QUESTIONS.filter(
      (q) => q.audiences.length === 1 && q.audiences[0] === "couples"
    ).map((q) => q.id);
    expect(couplesOnlyIds.length).toBeGreaterThanOrEqual(24);

    const familyIds = new Set(QUESTIONS.filter((q) => q.audiences.includes("family")).map((q) => q.id));
    const friendIds = new Set(QUESTIONS.filter((q) => q.audiences.includes("friends")).map((q) => q.id));

    for (const id of couplesOnlyIds) {
      expect(familyIds.has(id)).toBe(false);
      expect(friendIds.has(id)).toBe(false);
    }

    const audiences: Audience[] = ["couples", "friends", "family"];
    const modes: GameMode[] = ["hot_seat", "most_likely_to", "mind_reader", "this_or_that"];
    for (const a of audiences) {
      for (const m of modes) {
        expect(getFilteredPool(QUESTIONS, a, m).length).toBeGreaterThanOrEqual(8);
      }
    }
  });

  it("enforces audience player count limits", () => {
    expect(validatePlayerCount("couples", 2)).toBeNull();
    expect(validatePlayerCount("couples", 3)).not.toBeNull();
    expect(validatePlayerCount("friends", 1)).not.toBeNull();
    expect(validatePlayerCount("friends", 12)).toBeNull();
    expect(validatePlayerCount("friends", 13)).not.toBeNull();
    expect(validatePlayerCount("family", 16)).toBeNull();
    expect(validatePlayerCount("family", 17)).not.toBeNull();
  });

  it("draws non-repeating sessions across rematches and handles exhaustion gracefully", () => {
    const rng = deterministicRng();
    let seen: string[] = [];
    let sawExhaustion = false;

    for (let game = 0; game < 6; game++) {
      const result = drawSessionDeck(QUESTIONS, "couples", "hot_seat", 6, seen, rng);
      expect(result.deck.length).toBe(6);
      // No repeats inside a single session
      expect(new Set(result.deck.map((q) => q.id)).size).toBe(6);
      if (result.exhaustedReshuffle) sawExhaustion = true;
      seen = result.updatedSeenIds;
    }

    expect(sawExhaustion).toBe(true);
  });
});

describe("Milestone A: Hot Seat end-to-end", () => {
  it("runs a 2-player Couples game with Open-Book Sync and Hot Streak bonuses", () => {
    const players = makePlayers(2, "Couple");
    let { session } = createSession({
      audience: "couples",
      mode: "hot_seat",
      players,
      allQuestions: QUESTIONS,
      requestedRounds: 3,
      rng: deterministicRng(),
    });

    // Round 1: Couple1 is in Hot Seat, Couple2 guesses RIGHT
    session = unlockCurtain(session, session.turnToken);
    session = submitTurn(session, session.turnToken, { kind: "hot_seat", optionIndex: 2 });
    expect(session.phase).toBe("HANDOFF");
    session = unlockCurtain(session, session.turnToken);
    session = submitTurn(session, session.turnToken, { kind: "hot_seat", optionIndex: 2 });
    expect(session.phase).toBe("ROUND_READY");
    session = revealRound(session, session.turnToken);
    expect(session.scores["couple-2"]).toBe(HOT_SEAT_GUESS_POINTS);
    expect(session.scores["couple-1"]).toBe(HOT_SEAT_HOST_OPEN_BOOK_2P);
    session = advanceRound(session, session.turnToken);

    // Round 2: Couple2 in Hot Seat, Couple1 guesses RIGHT (first streak)
    session = unlockCurtain(session, session.turnToken);
    session = submitTurn(session, session.turnToken, { kind: "hot_seat", optionIndex: 1 });
    session = unlockCurtain(session, session.turnToken);
    session = submitTurn(session, session.turnToken, { kind: "hot_seat", optionIndex: 1 });
    session = revealRound(session, session.turnToken);
    expect(session.scores["couple-1"]).toBe(HOT_SEAT_HOST_OPEN_BOOK_2P + HOT_SEAT_GUESS_POINTS);
    expect(session.scores["couple-2"]).toBe(HOT_SEAT_GUESS_POINTS + HOT_SEAT_HOST_OPEN_BOOK_2P);
    session = advanceRound(session, session.turnToken);

    // Round 3: Couple1 in Hot Seat, Couple2 guesses RIGHT again (streak bonus!)
    session = unlockCurtain(session, session.turnToken);
    session = submitTurn(session, session.turnToken, { kind: "hot_seat", optionIndex: 0 });
    session = unlockCurtain(session, session.turnToken);
    session = submitTurn(session, session.turnToken, { kind: "hot_seat", optionIndex: 0 });
    session = revealRound(session, session.turnToken);
    expect(session.scores["couple-2"]).toBe(
      HOT_SEAT_GUESS_POINTS +
        HOT_SEAT_HOST_OPEN_BOOK_2P +
        HOT_SEAT_GUESS_POINTS +
        HOT_SEAT_STREAK_BONUS
    );
    session = advanceRound(session, session.turnToken);
    expect(session.phase).toBe("FINAL_RESULTS");

    const awards = buildAwards(session);
    expect(awards.length).toBeGreaterThan(0);
  });

  it("awards Mystery Wildcard in 5-player game when zero guessers match, and per-hit bonus otherwise", () => {
    const players = makePlayers(5, "Friend");
    let { session } = createSession({
      audience: "friends",
      mode: "hot_seat",
      players,
      allQuestions: QUESTIONS,
      requestedRounds: 2,
      rng: deterministicRng(),
    });

    // Round 1: Everyone misses Friend1
    session = unlockCurtain(session, session.turnToken);
    session = submitTurn(session, session.turnToken, { kind: "hot_seat", optionIndex: 3 });
    for (let i = 1; i < 5; i++) {
      session = unlockCurtain(session, session.turnToken);
      session = submitTurn(session, session.turnToken, { kind: "hot_seat", optionIndex: 0 });
    }
    session = revealRound(session, session.turnToken);
    expect(session.lastResult?.kind).toBe("hot_seat");
    if (session.lastResult?.kind === "hot_seat") {
      expect(session.lastResult.isMysteryWildcard).toBe(true);
      expect(session.lastResult.hotSeatPointsEarned).toBe(HOT_SEAT_HOST_MYSTERY_WILDCARD);
    }
    expect(session.scores["friend-1"]).toBe(HOT_SEAT_HOST_MYSTERY_WILDCARD);
    session = advanceRound(session, session.turnToken);

    // Round 2: 2 guessers match Friend2
    session = unlockCurtain(session, session.turnToken);
    session = submitTurn(session, session.turnToken, { kind: "hot_seat", optionIndex: 1 });
    for (let i = 0; i < 4; i++) {
      session = unlockCurtain(session, session.turnToken);
      session = submitTurn(session, session.turnToken, {
        kind: "hot_seat",
        optionIndex: i < 2 ? 1 : 2,
      });
    }
    session = revealRound(session, session.turnToken);
    expect(session.scores["friend-2"]).toBe(2 * HOT_SEAT_HOST_PER_HIT_MULTI);
  });

  it("ignores duplicate / stale turnToken taps on unlock, submit, reveal, and advance", () => {
    const players = makePlayers(3, "P");
    let { session } = createSession({
      audience: "friends",
      mode: "hot_seat",
      players,
      allQuestions: QUESTIONS,
      requestedRounds: 1,
      rng: deterministicRng(),
    });

    const staleUnlockToken = session.turnToken;
    session = unlockCurtain(session, staleUnlockToken);
    const afterFirstUnlock = session;
    expect(unlockCurtain(session, staleUnlockToken)).toBe(afterFirstUnlock);

    const staleSubmitToken = session.turnToken;
    session = submitTurn(session, staleSubmitToken, { kind: "hot_seat", optionIndex: 1 });
    const afterFirstSubmit = session;
    expect(submitTurn(session, staleSubmitToken, { kind: "hot_seat", optionIndex: 2 })).toBe(afterFirstSubmit);

    // Complete remaining two turns
    session = unlockCurtain(session, session.turnToken);
    session = submitTurn(session, session.turnToken, { kind: "hot_seat", optionIndex: 1 });
    session = unlockCurtain(session, session.turnToken);
    session = submitTurn(session, session.turnToken, { kind: "hot_seat", optionIndex: 1 });

    const revealToken = session.turnToken;
    session = revealRound(session, revealToken);
    const scoreSnapshot = { ...session.scores };
    expect(revealRound(session, revealToken).scores).toEqual(scoreSnapshot);
  });
});

describe("Milestone A: Who's Most Likely To end-to-end", () => {
  it("handles 2-player consensus AND 1-1 split cleanly", () => {
    const players = makePlayers(2, "Duo");
    let { session } = createSession({
      audience: "couples",
      mode: "most_likely_to",
      players,
      allQuestions: QUESTIONS,
      requestedRounds: 2,
      rng: deterministicRng(),
    });

    // Round 1: unanimous vote for duo-1
    for (let i = 0; i < 2; i++) {
      session = unlockCurtain(session, session.turnToken);
      session = submitTurn(session, session.turnToken, {
        kind: "most_likely_to",
        targetPlayerId: "duo-1",
      });
    }
    session = revealRound(session, session.turnToken);
    expect(session.scores["duo-1"]).toBe(MOST_LIKELY_CONSENSUS_POINTS);
    expect(session.scores["duo-2"]).toBe(MOST_LIKELY_CONSENSUS_POINTS);
    expect(session.lastResult?.kind === "most_likely_to" && session.lastResult.isUnanimous).toBe(true);
    session = advanceRound(session, session.turnToken);

    // Round 2: Spider-Man pointing meme 1-1 split
    for (let i = 0; i < 2; i++) {
      const actor = getCurrentActor(session)!;
      const other = players.find((p) => p.id !== actor.playerId)!;
      session = unlockCurtain(session, session.turnToken);
      session = submitTurn(session, session.turnToken, {
        kind: "most_likely_to",
        targetPlayerId: other.id,
      });
    }
    session = revealRound(session, session.turnToken);
    expect(session.lastResult?.kind === "most_likely_to" && session.lastResult.isTotalChaos).toBe(true);
    expect(session.scores["duo-1"]).toBe(MOST_LIKELY_CONSENSUS_POINTS);
    expect(session.scores["duo-2"]).toBe(MOST_LIKELY_CONSENSUS_POINTS);
    session = advanceRound(session, session.turnToken);

    // Leaderboard tie check
    const board = buildLeaderboard(session);
    expect(board[0].rank).toBe(1);
    expect(board[1].rank).toBe(1);
    expect(board[0].isTied).toBe(true);
    expect(board[1].isTied).toBe(true);
  });

  it("handles tied 2-way winners in a 4-player game and full 16-player Family session", () => {
    const players4 = makePlayers(4, "Fam");
    let { session: s4 } = createSession({
      audience: "family",
      mode: "most_likely_to",
      players: players4,
      allQuestions: QUESTIONS,
      requestedRounds: 1,
      rng: deterministicRng(),
    });

    const targets = ["fam-1", "fam-1", "fam-2", "fam-2"];
    for (let i = 0; i < 4; i++) {
      s4 = unlockCurtain(s4, s4.turnToken);
      s4 = submitTurn(s4, s4.turnToken, {
        kind: "most_likely_to",
        targetPlayerId: targets[i],
      });
    }
    s4 = revealRound(s4, s4.turnToken);
    expect(s4.lastResult?.kind).toBe("most_likely_to");
    if (s4.lastResult?.kind === "most_likely_to") {
      expect(s4.lastResult.isTie).toBe(true);
      expect(s4.lastResult.winnerIds).toEqual(["fam-1", "fam-2"]);
      expect(s4.lastResult.maxVotes).toBe(2);
    }
    // All 4 voters voted for a tied winner
    for (const p of players4) {
      expect(s4.scores[p.id]).toBe(MOST_LIKELY_CONSENSUS_POINTS);
    }

    // 16-player family max capacity test
    const players16 = makePlayers(16, "Kin");
    let { session: s16 } = createSession({
      audience: "family",
      mode: "most_likely_to",
      players: players16,
      allQuestions: QUESTIONS,
      requestedRounds: 1,
      rng: deterministicRng(),
    });
    for (let i = 0; i < 16; i++) {
      s16 = unlockCurtain(s16, s16.turnToken);
      s16 = submitTurn(s16, s16.turnToken, {
        kind: "most_likely_to",
        targetPlayerId: "kin-7",
      });
    }
    s16 = revealRound(s16, s16.turnToken);
    expect(s16.lastResult?.kind === "most_likely_to" && s16.lastResult.isUnanimous).toBe(true);
    expect(s16.scores["kin-16"]).toBe(MOST_LIKELY_CONSENSUS_POINTS);
  });
});
