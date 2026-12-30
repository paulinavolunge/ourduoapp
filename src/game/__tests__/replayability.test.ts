import { describe, expect, it, vi } from "vitest";
import { QUESTIONS } from "@/data/questions";
import {
  advanceRound,
  BLITZ_MATCH_POINTS,
  canSkipQuestion,
  computeBlitzSpeedBonus,
  createSession,
  getActiveRoundMode,
  getBlitzQuestionsForRound,
  getCurrentActor,
  getCurrentQuestion,
  revealRound,
  skipCurrentQuestion,
  submitTurn,
  unlockCurtain,
} from "@/game/engine";
import { dedupeKeepLatest, drawSessionDeck, getFilteredPool } from "@/game/deck";
import { loadSeenQuestionIds, saveSeenQuestionIds } from "@/game/storage";
import type { Audience, GameMode, Player } from "@/game/types";

function makePlayers(count: number, prefix = "P"): Player[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `${prefix.toLowerCase()}-${i + 1}`,
    name: `${prefix}${i + 1}`,
    emoji: "fox",
    color: "#EC4880",
  }));
}

function makeRng(seedStart: number) {
  let seed = seedStart;
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function createMemoryLocalStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => {
      map.delete(k);
    },
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

const AUDIENCES: Audience[] = ["couples", "friends", "family"];
const ALL_MODES: GameMode[] = [
  "hot_seat",
  "most_likely_to",
  "mind_reader",
  "this_or_that",
  "party_mix",
];

describe("v2.2 Replayability: Full rematches, exhaustion anti-repeat, swaps & Party Mix Blitz", () => {
  it("runs 3 consecutive Full games with ZERO repeats across all 3 audiences and 5 modes", () => {
    const rng = makeRng(2026);
    for (const audience of AUDIENCES) {
      for (const mode of ALL_MODES) {
        const players = makePlayers(audience === "couples" ? 2 : 3, "F");
        let seen: string[] = [];
        const allPicked = new Set<string>();
        const expectedRounds =
          mode === "mind_reader" ? 5 : mode === "party_mix" ? 7 : 6;

        for (let g = 0; g < 3; g++) {
          const { session, updatedSeenIds } = createSession({
            audience,
            mode,
            gameLength: "full",
            players,
            allQuestions: QUESTIONS,
            seenIds: seen,
            rng,
          });
          expect(session.totalRounds, `${audience}/${mode} g=${g}`).toBe(expectedRounds);
          expect(session.exhaustedReshuffle, `${audience}/${mode} g=${g} exhausted early`).toBe(false);

          for (const q of session.questions) {
            expect(
              allPicked.has(q.id),
              `${audience}/${mode} repeated ${q.id} across first 3 Full games`
            ).toBe(false);
            allPicked.add(q.id);
          }
          seen = updatedSeenIds;
        }
        expect(allPicked.size).toBe(expectedRounds * 3);
      }
    }
  });

  it("avoids consecutive-game repeats across 12 Full games including deck exhaustion reshuffles", () => {
    for (const seed of [101, 404, 999]) {
      const rng = makeRng(seed);
      for (const audience of AUDIENCES) {
        for (const mode of ALL_MODES) {
          const players = makePlayers(audience === "couples" ? 2 : 3, "M");
          let seen: string[] = [];
          let prevIds = new Set<string>();
          let sawExhaustion = false;

          const gameCount = mode === "party_mix" ? 20 : 12;
          for (let g = 0; g < gameCount; g++) {
            const { session, updatedSeenIds } = createSession({
              audience,
              mode,
              gameLength: "full",
              players,
              allQuestions: QUESTIONS,
              seenIds: seen,
              rng,
            });
            if (session.exhaustedReshuffle) sawExhaustion = true;

            const currentIds = new Set(session.questions.map((q) => q.id));
            expect(currentIds.size).toBe(session.totalRounds);

            for (const id of currentIds) {
              expect(
                prevIds.has(id),
                `seed=${seed} ${audience}/${mode} game=${g} consecutive repeat: ${id}`
              ).toBe(false);
            }

            prevIds = currentIds;
            seen = updatedSeenIds;
          }
          expect(sawExhaustion, `${audience}/${mode} should cross reshuffle boundary`).toBe(true);
        }
      }
    }
  });

  it("avoids consecutive-game repeats across repeated Quick games including deck exhaustion", () => {
    const rng = makeRng(777);
    for (const audience of AUDIENCES) {
      for (const mode of ALL_MODES) {
        const players = makePlayers(audience === "couples" ? 2 : 3, "Q");
        let seen: string[] = [];
        let prevIds = new Set<string>();
        let sawExhaustion = false;

        const gameCount = mode === "party_mix" ? 30 : 12;
        for (let g = 0; g < gameCount; g++) {
          const { session, updatedSeenIds } = createSession({
            audience,
            mode,
            gameLength: "quick",
            players,
            allQuestions: QUESTIONS,
            seenIds: seen,
            rng,
          });
          if (session.exhaustedReshuffle) sawExhaustion = true;

          const currentIds = new Set(session.questions.map((q) => q.id));
          for (const id of currentIds) {
            expect(
              prevIds.has(id),
              `quick ${audience}/${mode} g=${g} repeated ${id}`
            ).toBe(false);
          }
          prevIds = currentIds;
          seen = updatedSeenIds;
        }
        expect(sawExhaustion, `quick ${audience}/${mode} should exhaust`).toBe(true);
      }
    }
  });

  it("records both pickedSoFar and refill IDs in updatedSeenIds when a pool exhausts", () => {
    const miniPool = getFilteredPool(QUESTIONS, "couples", "hot_seat").slice(0, 7);
    // Mark 5 of 7 seen so 2 remain unseen and drawing 4 triggers exhaustion reshuffle
    const seenInput = miniPool.slice(0, 5).map((q) => q.id);
    const res = drawSessionDeck(miniPool, "couples", "hot_seat", 4, seenInput, makeRng(11));

    expect(res.exhaustedReshuffle).toBe(true);
    expect(res.deck.length).toBe(4);
    expect(new Set(res.updatedSeenIds).size).toBe(4);
    for (const q of res.deck) {
      expect(res.updatedSeenIds.includes(q.id)).toBe(true);
    }
  });

  it("persists swapped-in and swapped-out questions so neither repeats in the next Full rematch", () => {
    const mockStorage = createMemoryLocalStorage();
    vi.stubGlobal("window", { localStorage: mockStorage });
    try {
      const rng = makeRng(314);
      const players = makePlayers(2, "Sw");
      const first = createSession({
        audience: "couples",
        mode: "hot_seat",
        gameLength: "full",
        players,
        allQuestions: QUESTIONS,
        seenIds: loadSeenQuestionIds("couples", "hot_seat"),
        rng,
      });

      let session = first.session;
      saveSeenQuestionIds(session.audience, session.mode, session.seenQuestionIds);

      const originalFirstId = getCurrentQuestion(session)!.id;
      session = unlockCurtain(session, session.turnToken);
      session = skipCurrentQuestion(session, session.turnToken);
      const swappedInFirstId = getCurrentQuestion(session)!.id;
      expect(swappedInFirstId).not.toBe(originalFirstId);
      expect(session.seenQuestionIds.includes(swappedInFirstId)).toBe(true);
      saveSeenQuestionIds(session.audience, session.mode, session.seenQuestionIds);

      // Swap a second time
      session = skipCurrentQuestion(session, session.turnToken);
      const swappedInSecondId = getCurrentQuestion(session)!.id;
      expect(swappedInSecondId).not.toBe(swappedInFirstId);
      saveSeenQuestionIds(session.audience, session.mode, session.seenQuestionIds);

      const persisted = loadSeenQuestionIds("couples", "hot_seat");
      expect(persisted.includes(originalFirstId)).toBe(true);
      expect(persisted.includes(swappedInFirstId)).toBe(true);
      expect(persisted.includes(swappedInSecondId)).toBe(true);

      const rematch = createSession({
        audience: "couples",
        mode: "hot_seat",
        gameLength: "full",
        players,
        allQuestions: QUESTIONS,
        seenIds: persisted,
        rng,
      });
      const rematchIds = new Set(rematch.session.questions.map((q) => q.id));
      expect(rematchIds.has(originalFirstId)).toBe(false);
      expect(rematchIds.has(swappedInFirstId)).toBe(false);
      expect(rematchIds.has(swappedInSecondId)).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("shares seen history across Party Mix and individual modes so switching modes never repeats immediately", () => {
    const mockStorage = createMemoryLocalStorage();
    vi.stubGlobal("window", { localStorage: mockStorage });
    try {
      const rng = makeRng(555);
      const players = makePlayers(3, "Xm");
      const mix = createSession({
        audience: "friends",
        mode: "party_mix",
        gameLength: "full",
        players,
        allQuestions: QUESTIONS,
        seenIds: loadSeenQuestionIds("friends", "party_mix"),
        rng,
      });
      saveSeenQuestionIds("friends", "party_mix", mix.updatedSeenIds);
      const mixIds = new Set(mix.session.questions.map((q) => q.id));

      for (const m of ["hot_seat", "most_likely_to", "mind_reader", "this_or_that"] as const) {
        const next = createSession({
          audience: "friends",
          mode: m,
          gameLength: "full",
          players,
          allQuestions: QUESTIONS,
          seenIds: loadSeenQuestionIds("friends", m),
          rng,
        });
        for (const q of next.session.questions) {
          expect(mixIds.has(q.id), `party_mix -> ${m} repeated ${q.id}`).toBe(false);
        }
        saveSeenQuestionIds("friends", m, next.updatedSeenIds);
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("supports swapping and playing single-card Blitz rounds inside Full Party Mix (including 2x Finale)", () => {
    const rng = makeRng(808);
    const players = makePlayers(3, "Pm");
    let { session } = createSession({
      audience: "family",
      mode: "party_mix",
      gameLength: "full",
      players,
      allQuestions: QUESTIONS,
      rng,
    });

    expect(session.totalRounds).toBe(7);
    const modesSeen = new Set(session.questions.map((q) => q.mode));
    expect(modesSeen.size).toBe(4); // hot_seat, most_likely_to, mind_reader, this_or_that

    let sawBlitzRound = false;
    let swappedBlitz = false;

    for (let r = 0; r < session.totalRounds; r++) {
      const m = getActiveRoundMode(session);
      if (m === "this_or_that") {
        sawBlitzRound = true;
        expect(getBlitzQuestionsForRound(session).length).toBe(1);
        if (!swappedBlitz && canSkipQuestion(session)) {
          const oldId = getCurrentQuestion(session)!.id;
          session = skipCurrentQuestion(session, session.turnToken);
          expect(getCurrentQuestion(session)!.id).not.toBe(oldId);
          expect(getCurrentQuestion(session)!.mode).toBe("this_or_that");
          swappedBlitz = true;
        }
      }

      const queueCopy = [...session.turnQueue];
      for (const actor of queueCopy) {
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
          const blitzQs = getBlitzQuestionsForRound(session);
          session = submitTurn(session, session.turnToken, {
            kind: "this_or_that",
            picks: blitzQs.map((q) => ({
              questionId: q.id,
              optionIndex: 0,
              elapsedMs: 4000,
              speedBonus: computeBlitzSpeedBonus(4000),
            })),
          });
        }
      }

      session = revealRound(session, session.turnToken);
      if (m === "this_or_that" && session.lastResult?.kind === "this_or_that") {
        expect(session.lastResult.prompts.length).toBe(1);
        const expectedMult = session.lastResult.isBonusRound ? 2 : 1;
        expect(session.lastResult.matchBonuses[players[0].id]).toBe(
          BLITZ_MATCH_POINTS * expectedMult
        );
      }

      session = advanceRound(session, session.turnToken);
      if (r < session.totalRounds - 1) {
        // Critical: a mid-game Blitz round must NOT prematurely end Party Mix
        expect(session.phase).toBe("HANDOFF");
      }
    }

    expect(sawBlitzRound).toBe(true);
    expect(swappedBlitz).toBe(true);
    expect(session.phase).toBe("FINAL_RESULTS");
    expect(session.roundHistory.length).toBe(7);
  });

  it("deduplicates chronologically while keeping the latest occurrence at the tail", () => {
    expect(dedupeKeepLatest(["a", "b", "c", "a", "d", "b"])).toEqual(["c", "a", "d", "b"]);
  });
});
