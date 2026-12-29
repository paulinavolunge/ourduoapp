import { describe, expect, it } from "vitest";
import { QUESTIONS } from "@/data/questions";
import { buildAwards, buildCompatibilityBreakdown, buildLeaderboard } from "@/game/awards";
import {
  BLITZ_MATCH_POINTS,
  BLITZ_TIMER_MS,
  MIND_READER_HIT_POINTS,
  MIND_READER_TARGET_BONUS_2P,
  MIND_READER_TARGET_BONUS_MULTI,
  MIND_READER_TWIN_TELEPATHY_BONUS,
  advanceRound,
  buildTurnQueue,
  computeBlitzSpeedBonus,
  createSession,
  revealRound,
  submitTurn,
  unlockCurtain,
} from "@/game/engine";
import type { Audience, GameMode, Player } from "@/game/types";

function makePlayers(count: number, prefix = "P"): Player[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `${prefix.toLowerCase()}-${i + 1}`,
    name: `${prefix}${i + 1}`,
    emoji: "🦁",
    color: "#1958E6",
  }));
}

function deterministicRng() {
  let seed = 1337;
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

describe("Milestone B: Mind Reader end-to-end", () => {
  it("never assigns a player to target themselves across any group size or round", () => {
    for (const n of [2, 3, 5, 12, 16]) {
      const players = makePlayers(n, "M");
      for (let r = 0; r < 6; r++) {
        const queue = buildTurnQueue("mind_reader", players, r);
        expect(queue.length).toBe(n);
        for (const actor of queue) {
          expect(actor.targetPlayerId).toBeDefined();
          expect(actor.targetPlayerId).not.toBe(actor.playerId);
        }
      }
    }
  });

  it("awards Hit, Twin Telepathy, and Target bonus accurately in 2p Couples", () => {
    const players = makePlayers(2, "C");
    let { session } = createSession({
      audience: "couples",
      mode: "mind_reader",
      players,
      allQuestions: QUESTIONS,
      requestedRounds: 1,
      rng: deterministicRng(),
    });

    // Both pick option 2 for themselves AND predict option 2 -> double Twin Telepathy!
    for (const actor of session.turnQueue) {
      session = unlockCurtain(session, session.turnToken);
      session = submitTurn(session, session.turnToken, {
        kind: "mind_reader",
        ownOptionIndex: 2,
        targetPlayerId: actor.targetPlayerId!,
        predictedOptionIndex: 2,
      });
    }
    session = revealRound(session, session.turnToken);
    const expected =
      MIND_READER_HIT_POINTS +
      MIND_READER_TWIN_TELEPATHY_BONUS +
      MIND_READER_TARGET_BONUS_2P;
    expect(session.scores["c-1"]).toBe(expected);
    expect(session.scores["c-2"]).toBe(expected);

    const awards = buildAwards(session);
    expect(awards.some((a) => a.id === "shared-braincell")).toBe(true);
    session = advanceRound(session, session.turnToken);
    expect(session.phase).toBe("FINAL_RESULTS");
  });

  it("runs a 4-player Friends round with partial hits and multi target bonus", () => {
    const players = makePlayers(4, "F");
    let { session } = createSession({
      audience: "friends",
      mode: "mind_reader",
      players,
      allQuestions: QUESTIONS,
      requestedRounds: 1,
      rng: deterministicRng(),
    });

    // Everyone picks option 1 for themselves; only f-1 predicts option 1 accurately
    for (const actor of session.turnQueue) {
      session = unlockCurtain(session, session.turnToken);
      session = submitTurn(session, session.turnToken, {
        kind: "mind_reader",
        ownOptionIndex: 1,
        targetPlayerId: actor.targetPlayerId!,
        predictedOptionIndex: actor.playerId === "f-1" ? 1 : 0,
      });
    }
    const f1Target = session.turnQueue.find((a) => a.playerId === "f-1")!.targetPlayerId!;
    session = revealRound(session, session.turnToken);
    expect(session.scores["f-1"]).toBe(
      MIND_READER_HIT_POINTS + MIND_READER_TWIN_TELEPATHY_BONUS
    );
    expect(session.scores[f1Target]).toBe(MIND_READER_TARGET_BONUS_MULTI);
  });
});

describe("Milestone B: This or That Blitz end-to-end", () => {
  it("computes speed bonuses with Overtime floor at 0", () => {
    expect(computeBlitzSpeedBonus(0)).toBe(20);
    expect(computeBlitzSpeedBonus(BLITZ_TIMER_MS / 2)).toBe(10);
    expect(computeBlitzSpeedBonus(BLITZ_TIMER_MS)).toBe(0);
    expect(computeBlitzSpeedBonus(15000)).toBe(0);
  });

  it("computes 2-player Compatibility % and verdicts accurately", () => {
    const players = makePlayers(2, "Duo");
    let { session } = createSession({
      audience: "couples",
      mode: "this_or_that",
      players,
      allQuestions: QUESTIONS,
      requestedRounds: 7,
      rng: deterministicRng(),
    });

    // Duo1 picks all 0s fast; Duo2 picks first 5 as 0 and last 2 as 1 (5/7 = 71%)
    session = unlockCurtain(session, session.turnToken);
    session = submitTurn(session, session.turnToken, {
      kind: "this_or_that",
      picks: session.questions.map((q) => ({
        questionId: q.id,
        optionIndex: 0,
        elapsedMs: 2000,
        speedBonus: computeBlitzSpeedBonus(2000),
      })),
    });

    session = unlockCurtain(session, session.turnToken);
    session = submitTurn(session, session.turnToken, {
      kind: "this_or_that",
      picks: session.questions.map((q, idx) => ({
        questionId: q.id,
        optionIndex: idx < 5 ? 0 : 1,
        elapsedMs: 9000,
        speedBonus: computeBlitzSpeedBonus(9000),
      })),
    });

    session = revealRound(session, session.turnToken);
    expect(session.scores["duo-1"]).toBe(5 * BLITZ_MATCH_POINTS + 7 * 15);
    expect(session.scores["duo-2"]).toBe(5 * BLITZ_MATCH_POINTS);

    const compat = buildCompatibilityBreakdown(session)!;
    expect(compat.isTwoPlayer).toBe(true);
    expect(compat.overallPercent).toBe(71);
    expect(compat.matchedQuestions.length).toBe(5);
    expect(compat.differentQuestions.length).toBe(2);
    expect(compat.verdictTitle).toBe("Synced Up Soulmates");

    session = advanceRound(session, session.turnToken);
    expect(session.phase).toBe("FINAL_RESULTS");
  });

  it("handles 4-player Blitz ties, Brainwave Twins, Oil & Water, and Most Divisive Dilemma", () => {
    const players = makePlayers(4, "Sq");
    let { session } = createSession({
      audience: "friends",
      mode: "this_or_that",
      players,
      allQuestions: QUESTIONS,
      requestedRounds: 4,
      rng: deterministicRng(),
    });

    // Sq1 & Sq2 match 100% (all 0); Sq3 & Sq4 match 100% (all 1) -> exact 2-2 tie every prompt!
    for (let i = 0; i < 4; i++) {
      session = unlockCurtain(session, session.turnToken);
      const pickVal: 0 | 1 = i < 2 ? 0 : 1;
      session = submitTurn(session, session.turnToken, {
        kind: "this_or_that",
        picks: session.questions.map((q) => ({
          questionId: q.id,
          optionIndex: pickVal,
          elapsedMs: 4000,
          speedBonus: computeBlitzSpeedBonus(4000),
        })),
      });
    }

    session = revealRound(session, session.turnToken);
    // In a 2-2 tie, maxSide = 2 >= 2 so everyone earns match points
    for (const p of players) {
      expect(session.scores[p.id]).toBe(4 * BLITZ_MATCH_POINTS + 4 * 10);
    }

    const compat = buildCompatibilityBreakdown(session)!;
    expect(compat.isTwoPlayer).toBe(false);
    expect(compat.twins.length).toBe(2); // (sq1,sq2) and (sq3,sq4) at 100%
    expect(compat.opposites.length).toBe(4); // all cross pairs at 0%
    expect(compat.mostDivisiveQuestion).not.toBeNull();

    const board = buildLeaderboard(session);
    expect(board.every((e) => e.rank === 1 && e.isTied)).toBe(true);
  });

  it("supports clean rematches without repeating questions across back-to-back sessions for all 4 modes", () => {
    const rng = deterministicRng();
    const audiences: Audience[] = ["couples", "friends", "family"];
    const modes: GameMode[] = ["hot_seat", "most_likely_to", "mind_reader", "this_or_that"];

    for (const audience of audiences) {
      for (const mode of modes) {
        const players = makePlayers(audience === "couples" ? 2 : 3, "R");
        const first = createSession({
          audience,
          mode,
          players,
          allQuestions: QUESTIONS,
          seenIds: [],
          requestedRounds: 4,
          rng,
        });
        const rematch = createSession({
          audience,
          mode,
          players,
          allQuestions: QUESTIONS,
          seenIds: first.updatedSeenIds,
          requestedRounds: 4,
          rng,
        });

        const firstIds = new Set(first.session.questions.map((q) => q.id));
        const rematchIds = rematch.session.questions.map((q) => q.id);
        for (const id of rematchIds) {
          expect(firstIds.has(id)).toBe(false);
        }
        // Rematch starts at score 0 for every player
        expect(Object.values(rematch.session.scores).every((s) => s === 0)).toBe(true);
      }
    }
  });
});
