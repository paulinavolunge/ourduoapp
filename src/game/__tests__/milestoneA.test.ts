import { describe, expect, it } from "vitest";
import { QUESTIONS } from "@/data/questions";
import {
  buildAwards,
  buildLeaderboard,
  computeSessionSummaryMetrics,
  computeSurprisingMoment,
} from "@/game/awards";
import { drawSessionDeck } from "@/game/deck";
import {
  HOT_SEAT_GUESS_POINTS,
  MOST_LIKELY_2P_AGREE_BONUS,
  MOST_LIKELY_2P_PREDICT_POINTS,
  MOST_LIKELY_CONSENSUS_POINTS,
  advanceRound,
  createSession,
  getCurrentActor,
  revealRound,
  submitTurn,
  unlockCurtain,
  validatePlayerCount,
} from "@/game/engine";
import type { Player } from "@/game/types";

function makePlayers(count: number, prefix = "P"): Player[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `${prefix.toLowerCase()}-${i + 1}`,
    name: `${prefix}${i + 1}`,
    emoji: "fox",
    color: "#EC4880",
  }));
}

function deterministicRng() {
  let seed = 42;
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

describe("Milestone A: Deck & limits", () => {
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
      const result = drawSessionDeck(QUESTIONS, "couples", "hot_seat", 5, seen, rng);
      expect(result.deck.length).toBe(5);
      expect(new Set(result.deck.map((q) => q.id)).size).toBe(5);
      if (result.exhaustedReshuffle) sawExhaustion = true;
      seen = result.updatedSeenIds;
    }

    expect(sawExhaustion).toBe(true);
  });
});

describe("Milestone A: Hot Seat end-to-end (opportunity-normalized fair scoring)", () => {
  it("scores a 2-player Couples Quick perfect game fairly at 300 vs 300 regardless of turn order", () => {
    const players = makePlayers(2, "Couple");
    let { session } = createSession({
      audience: "couples",
      mode: "hot_seat",
      gameLength: "quick",
      players,
      allQuestions: QUESTIONS,
      requestedRounds: 3,
      rng: deterministicRng(),
    });

    // Round 1: Couple1 host, Couple2 guesses RIGHT (1/2 -> 150)
    session = unlockCurtain(session, session.turnToken);
    session = submitTurn(session, session.turnToken, { kind: "hot_seat", optionIndex: 2 });
    session = unlockCurtain(session, session.turnToken);
    session = submitTurn(session, session.turnToken, { kind: "hot_seat", optionIndex: 2 });
    session = revealRound(session, session.turnToken);
    expect(session.scores["couple-2"]).toBe(150);
    expect(session.scores["couple-1"]).toBe(0);
    session = advanceRound(session, session.turnToken);

    // Round 2: Couple2 host, Couple1 guesses RIGHT (1/1 -> 300)
    session = unlockCurtain(session, session.turnToken);
    session = submitTurn(session, session.turnToken, { kind: "hot_seat", optionIndex: 1 });
    session = unlockCurtain(session, session.turnToken);
    session = submitTurn(session, session.turnToken, { kind: "hot_seat", optionIndex: 1 });
    session = revealRound(session, session.turnToken);
    expect(session.scores["couple-1"]).toBe(300);
    session = advanceRound(session, session.turnToken);

    // Round 3 (no 2x Finale bias on Hot Seat): Couple1 host, Couple2 guesses RIGHT (2/2 -> 300)
    session = unlockCurtain(session, session.turnToken);
    session = submitTurn(session, session.turnToken, { kind: "hot_seat", optionIndex: 0 });
    session = unlockCurtain(session, session.turnToken);
    session = submitTurn(session, session.turnToken, { kind: "hot_seat", optionIndex: 0 });
    session = revealRound(session, session.turnToken);
    expect(session.lastResult?.isBonusRound).toBe(false);
    expect(session.scores["couple-1"]).toBe(HOT_SEAT_GUESS_POINTS * 3);
    expect(session.scores["couple-2"]).toBe(HOT_SEAT_GUESS_POINTS * 3);
    session = advanceRound(session, session.turnToken);
    expect(session.phase).toBe("FINAL_RESULTS");

    expect(buildAwards(session).length).toBeGreaterThan(0);
    expect(computeSessionSummaryMetrics(session)[0].value).toBe("100%");
    expect(computeSurprisingMoment(session)).not.toBeNull();
  });

  it("tracks Mystery Wildcard flag and awards fair normalized guess scores in a 5-player game", () => {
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
    if (session.lastResult?.kind === "hot_seat") {
      expect(session.lastResult.isMysteryWildcard).toBe(true);
      expect(session.lastResult.hotSeatPointsEarned).toBe(0);
    }
    expect(session.scores["friend-1"]).toBe(0);
    expect(computeSurprisingMoment(session)?.badge).toBe("Biggest Curveball");
    session = advanceRound(session, session.turnToken);

    // Round 2: Friend1 (1 opp, sessionBudget=200) & Friend3 (2 opps, 1/2=100) match Friend2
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
    // queue order for round 2: Friend2(host), Friend3(guess), Friend4(guess), Friend5(guess), Friend1(guess)
    expect(session.scores["friend-3"]).toBe(100);
    expect(session.scores["friend-4"]).toBe(100);
    expect(session.scores["friend-5"]).toBe(0);
    expect(session.scores["friend-1"]).toBe(0);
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
  it("handles 2-player Vote & Predict consensus AND split rounds with clear winner or genuine tie", () => {
    const players = makePlayers(2, "Duo");
    let { session } = createSession({
      audience: "couples",
      mode: "most_likely_to",
      players,
      allQuestions: QUESTIONS,
      requestedRounds: 2,
      rng: deterministicRng(),
    });

    // Round 1: Both vote duo-1 AND both predict duo-1 (100 + 50 = 150 each)
    for (let i = 0; i < 2; i++) {
      session = unlockCurtain(session, session.turnToken);
      session = submitTurn(session, session.turnToken, {
        kind: "most_likely_to",
        targetPlayerId: "duo-1",
        predictedPartnerVoteId: "duo-1",
      });
    }
    session = revealRound(session, session.turnToken);
    const agreePerfect = MOST_LIKELY_2P_PREDICT_POINTS + MOST_LIKELY_2P_AGREE_BONUS;
    expect(session.scores["duo-1"]).toBe(agreePerfect);
    expect(session.scores["duo-2"]).toBe(agreePerfect);
    expect(session.lastResult?.kind === "most_likely_to" && session.lastResult.isUnanimous).toBe(true);
    session = advanceRound(session, session.turnToken);

    // Round 2: Split votes (duo-1 votes duo-2, duo-2 votes duo-1); ONLY duo-1 predicts right!
    for (let i = 0; i < 2; i++) {
      const actor = getCurrentActor(session)!;
      const other = players.find((p) => p.id !== actor.playerId)!;
      session = unlockCurtain(session, session.turnToken);
      session = submitTurn(session, session.turnToken, {
        kind: "most_likely_to",
        targetPlayerId: other.id,
        predictedPartnerVoteId: "duo-1",
      });
    }
    session = revealRound(session, session.turnToken);
    expect(session.lastResult?.kind === "most_likely_to" && session.lastResult.isTotalChaos).toBe(true);
    expect(session.scores["duo-1"]).toBe(agreePerfect + MOST_LIKELY_2P_PREDICT_POINTS);
    expect(session.scores["duo-2"]).toBe(agreePerfect);
    session = advanceRound(session, session.turnToken);

    const board = buildLeaderboard(session);
    expect(board[0].player.id).toBe("duo-1");
    expect(board[0].rank).toBe(1);
    expect(board[0].isTied).toBe(false);
    expect(board[1].rank).toBe(2);
  });

  it("handles tied 2-way winners in 4-player game and full 16-player Family session", () => {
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
    if (s4.lastResult?.kind === "most_likely_to") {
      expect(s4.lastResult.isTie).toBe(true);
      expect(s4.lastResult.winnerIds).toEqual(["fam-1", "fam-2"]);
    }
    for (const p of players4) {
      expect(s4.scores[p.id]).toBe(MOST_LIKELY_CONSENSUS_POINTS);
    }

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
  });
});
