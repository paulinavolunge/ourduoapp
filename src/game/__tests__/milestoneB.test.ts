import { describe, expect, it } from "vitest";
import { QUESTIONS } from "@/data/questions";
import {
  buildAwards,
  buildCompatibilityBreakdown,
  buildLeaderboard,
} from "@/game/awards";
import {
  BLITZ_MATCH_POINTS,
  BLITZ_TIMER_MS,
  MIND_READER_HIT_POINTS,
  MIND_READER_TARGET_BONUS_2P,
  MIND_READER_TARGET_BONUS_MULTI,
  MIND_READER_TWIN_TELEPATHY_BONUS,
  advanceRound,
  buildTurnQueue,
  canSkipQuestion,
  computeBlitzSpeedBonus,
  createSession,
  getActiveRoundMode,
  getBlitzQuestionsForRound,
  getCurrentQuestion,
  revealRound,
  skipCurrentQuestion,
  submitTurn,
  unlockCurtain,
} from "@/game/engine";
import { pickCommentary } from "@/game/commentary";
import type { Audience, GameMode, Player } from "@/game/types";

function makePlayers(count: number, prefix = "P"): Player[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `${prefix.toLowerCase()}-${i + 1}`,
    name: `${prefix}${i + 1}`,
    emoji: "cat",
    color: "#7C3AED",
  }));
}

function deterministicRng() {
  let seed = 1337;
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

describe("Milestone B: Mind Reader & This or That Blitz", () => {
  it("never assigns a player to target themselves in mind_reader", () => {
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
    expect(buildAwards(session).some((a) => a.id === "shared-braincell")).toBe(true);
  });

  it("runs a 4-player Friends Mind Reader round with multi target bonus", () => {
    const players = makePlayers(4, "F");
    let { session } = createSession({
      audience: "friends",
      mode: "mind_reader",
      players,
      allQuestions: QUESTIONS,
      requestedRounds: 1,
      rng: deterministicRng(),
    });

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

  it("computes Blitz speed bonus, compatibility breakdown, and ties", () => {
    expect(computeBlitzSpeedBonus(0)).toBe(20);
    expect(computeBlitzSpeedBonus(BLITZ_TIMER_MS / 2)).toBe(10);
    expect(computeBlitzSpeedBonus(BLITZ_TIMER_MS)).toBe(0);

    const players = makePlayers(2, "Duo");
    let { session } = createSession({
      audience: "couples",
      mode: "this_or_that",
      gameLength: "quick",
      players,
      allQuestions: QUESTIONS,
      requestedRounds: 4,
      rng: deterministicRng(),
    });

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
        optionIndex: idx < 3 ? 0 : 1,
        elapsedMs: 9000,
        speedBonus: computeBlitzSpeedBonus(9000),
      })),
    });

    session = revealRound(session, session.turnToken);
    expect(session.scores["duo-1"]).toBe(3 * BLITZ_MATCH_POINTS + 4 * 15);
    expect(session.scores["duo-2"]).toBe(3 * BLITZ_MATCH_POINTS);

    const compat = buildCompatibilityBreakdown(session)!;
    expect(compat.overallPercent).toBe(75);
    expect(compat.matchedQuestions.length).toBe(3);
    expect(compat.differentQuestions.length).toBe(1);
    expect(buildLeaderboard(session)[0].player.id).toBe("duo-1");
  });
});

describe("v2.1 Overhaul: Skip Question, Party Mix, Rematch & Commentary", () => {
  it("skips a question in-place on Turn 1 without penalty and resets to Turn 1 on later turns", () => {
    const players = makePlayers(3, "Sk");
    let { session } = createSession({
      audience: "friends",
      mode: "hot_seat",
      gameLength: "quick",
      players,
      allQuestions: QUESTIONS,
      rng: deterministicRng(),
    });

    expect(canSkipQuestion(session)).toBe(true);
    session = unlockCurtain(session, session.turnToken);
    const originalId = getCurrentQuestion(session)!.id;
    session = skipCurrentQuestion(session, session.turnToken);

    expect(session.phase).toBe("ACTIVE_TURN");
    expect(session.turnIndex).toBe(0);
    expect(getCurrentQuestion(session)!.id).not.toBe(originalId);
    expect(Object.values(session.scores).every((s) => s === 0)).toBe(true);

    // Submit Turn 1 then skip on Turn 2 -> resets round to HANDOFF Turn 0 cleanly
    session = submitTurn(session, session.turnToken, { kind: "hot_seat", optionIndex: 0 });
    session = unlockCurtain(session, session.turnToken);
    const midId = getCurrentQuestion(session)!.id;
    session = skipCurrentQuestion(session, session.turnToken);
    expect(session.phase).toBe("HANDOFF");
    expect(session.turnIndex).toBe(0);
    expect(Object.keys(session.submissions).length).toBe(0);
    expect(getCurrentQuestion(session)!.id).not.toBe(midId);
  });

  it("plays a full Party Mix game alternating modes with zero repeats", () => {
    const players = makePlayers(3, "Mix");
    let { session } = createSession({
      audience: "family",
      mode: "party_mix",
      gameLength: "quick",
      players,
      allQuestions: QUESTIONS,
      rng: deterministicRng(),
    });

    expect(session.totalRounds).toBe(4);
    const modesSeen = new Set(session.questions.map((q) => q.mode));
    expect(modesSeen.size).toBe(4); // hot_seat, most_likely_to, mind_reader, this_or_that

    for (let r = 0; r < session.totalRounds; r++) {
      const m = getActiveRoundMode(session);
      const queue = [...session.turnQueue];
      for (const actor of queue) {
        session = unlockCurtain(session, session.turnToken);
        if (m === "hot_seat") {
          session = submitTurn(session, session.turnToken, { kind: "hot_seat", optionIndex: 0 });
        } else if (m === "most_likely_to") {
          session = submitTurn(session, session.turnToken, {
            kind: "most_likely_to",
            targetPlayerId: players[0].id,
          });
        } else if (m === "mind_reader") {
          session = submitTurn(session, session.turnToken, {
            kind: "mind_reader",
            ownOptionIndex: 0,
            targetPlayerId: actor.targetPlayerId!,
            predictedOptionIndex: 0,
          });
        } else {
          session = submitTurn(session, session.turnToken, {
            kind: "this_or_that",
            picks: getBlitzQuestionsForRound(session).map((q) => ({
              questionId: q.id,
              optionIndex: 0,
              elapsedMs: 1500,
              speedBonus: computeBlitzSpeedBonus(1500),
            })),
          });
        }
      }
      session = revealRound(session, session.turnToken);
      session = advanceRound(session, session.turnToken);
    }

    expect(session.phase).toBe("FINAL_RESULTS");
    expect(session.roundHistory.length).toBe(4);
  });

  it("avoids repeating questions on rematch across all 3 audiences and 5 modes", () => {
    const rng = deterministicRng();
    const audiences: Audience[] = ["couples", "friends", "family"];
    const modes: GameMode[] = [
      "hot_seat",
      "most_likely_to",
      "mind_reader",
      "this_or_that",
      "party_mix",
    ];

    for (const audience of audiences) {
      for (const mode of modes) {
        const players = makePlayers(audience === "couples" ? 2 : 3, "R");
        const first = createSession({
          audience,
          mode,
          gameLength: "quick",
          players,
          allQuestions: QUESTIONS,
          seenIds: [],
          rng,
        });
        const rematch = createSession({
          audience,
          mode,
          gameLength: "quick",
          players,
          allQuestions: QUESTIONS,
          seenIds: first.updatedSeenIds,
          rng,
        });
        const firstIds = new Set(first.session.questions.map((q) => q.id));
        for (const q of rematch.session.questions) {
          expect(firstIds.has(q.id), `${audience}/${mode} repeated ${q.id}`).toBe(false);
        }
      }
    }
  });

  it("picks audience-tailored humorous commentary without repeating lines back-to-back", () => {
    const first = pickCommentary("hot_seat_none_right", "couples", [], { player: "Alex" });
    const second = pickCommentary("hot_seat_none_right", "couples", first.updatedUsed, {
      player: "Sam",
    });
    expect(first.text).not.toBe(second.text);
    expect(first.text).toContain("stranger");
  });
});
