import { describe, expect, it } from "vitest";
import { QUESTIONS } from "@/data/questions";
import { buildLeaderboard } from "@/game/awards";
import {
  HOT_SEAT_GUESS_POINTS,
  MOST_LIKELY_2P_AGREE_BONUS,
  MOST_LIKELY_2P_PREDICT_POINTS,
  advanceRound,
  computeBlitzSpeedBonus,
  createSession,
  getActiveRoundMode,
  getBlitzQuestionsForRound,
  getCurrentActor,
  getHotSeatRoundIndices,
  isFinaleBonusRound,
  revealRound,
  submitTurn,
  unlockCurtain,
} from "@/game/engine";
import type { Audience, GameLength, Player } from "@/game/types";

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

/**
 * Plays a complete Hot Seat session where each player `pid` guesses right on the rounds
 * listed in `hitPredicate(pid, roundIndex, occurrenceForPlayer)`.
 */
function runHotSeat(
  players: Player[],
  gameLength: GameLength,
  audience: Audience,
  hitPredicate: (playerId: string, roundIndex: number, playerGuessIdx: number) => boolean
) {
  let { session } = createSession({
    audience,
    mode: "hot_seat",
    gameLength,
    players,
    allQuestions: QUESTIONS,
    rng: makeRng(42),
  });

  const guessCounts: Record<string, number> = {};
  for (const p of players) guessCounts[p.id] = 0;

  for (let r = 0; r < session.totalRounds; r++) {
    expect(isFinaleBonusRound(session)).toBe(false);
    const queue = [...session.turnQueue];
    const hostChoice = r % 4;
    for (let ti = 0; ti < queue.length; ti++) {
      const actor = queue[ti];
      session = unlockCurtain(session, session.turnToken);
      if (actor.role === "hot_seat") {
        session = submitTurn(session, session.turnToken, {
          kind: "hot_seat",
          optionIndex: hostChoice,
        });
      } else {
        const gIdx = guessCounts[actor.playerId];
        guessCounts[actor.playerId] = gIdx + 1;
        const shouldHit = hitPredicate(actor.playerId, r, gIdx);
        session = submitTurn(session, session.turnToken, {
          kind: "hot_seat",
          optionIndex: shouldHit ? hostChoice : (hostChoice + 1) % 4,
        });
      }
    }
    session = revealRound(session, session.turnToken);
    session = advanceRound(session, session.turnToken);
  }

  expect(session.phase).toBe("FINAL_RESULTS");
  return { session, guessCounts };
}

function runMostLikely2P(
  players: [Player, Player],
  gameLength: GameLength,
  roundChoices: Array<{
    p1Vote: string;
    p1Pred: string;
    p2Vote: string;
    p2Pred: string;
  }>
) {
  let { session } = createSession({
    audience: "couples",
    mode: "most_likely_to",
    gameLength,
    players,
    allQuestions: QUESTIONS,
    rng: makeRng(99),
  });

  for (let r = 0; r < session.totalRounds; r++) {
    const choice = roundChoices[r % roundChoices.length];
    const queue = [...session.turnQueue];
    for (const actor of queue) {
      session = unlockCurtain(session, session.turnToken);
      const isP1 = actor.playerId === players[0].id;
      session = submitTurn(session, session.turnToken, {
        kind: "most_likely_to",
        targetPlayerId: isP1 ? choice.p1Vote : choice.p2Vote,
        predictedPartnerVoteId: isP1 ? choice.p1Pred : choice.p2Pred,
      });
    }
    session = revealRound(session, session.turnToken);
    session = advanceRound(session, session.turnToken);
  }

  expect(session.phase).toBe("FINAL_RESULTS");
  return session;
}

describe("Scoring Fairness Regression Suite", () => {
  describe("2-player Most Likely To (Vote & Predict)", () => {
    it("allows P1 wins, P2 wins, and genuine ties across Quick and Full games", () => {
      const players = makePlayers(2, "C") as [Player, Player];
      const [p1, p2] = players;

      for (const length of ["quick", "full"] as const) {
        let p1Wins = 0;
        let p2Wins = 0;
        let ties = 0;

        // Sweep distinct per-round outcome patterns (both right, P1 right only, P2 right only, both wrong)
        // across agree and split votes
        const patterns = [
          // P1 predicts P2 correctly; P2 misses P1
          { p1Vote: p1.id, p1Pred: p2.id, p2Vote: p2.id, p2Pred: p2.id },
          // P2 predicts P1 correctly; P1 misses P2
          { p1Vote: p1.id, p1Pred: p1.id, p2Vote: p2.id, p2Pred: p1.id },
          // Agree + both predict right
          { p1Vote: p1.id, p1Pred: p1.id, p2Vote: p1.id, p2Pred: p1.id },
          // Split + both miss
          { p1Vote: p1.id, p1Pred: p1.id, p2Vote: p2.id, p2Pred: p2.id },
        ];

        for (const pat of patterns) {
          const rounds = length === "quick" ? 3 : 6;
          const s = runMostLikely2P(
            players,
            length,
            Array.from({ length: rounds }, () => pat)
          );
          if (s.scores[p1.id] > s.scores[p2.id]) p1Wins += 1;
          else if (s.scores[p2.id] > s.scores[p1.id]) p2Wins += 1;
          else ties += 1;
        }

        // Also test a mixed-round Quick/Full run where P1 and P2 disagree on predictions
        const sMix = runMostLikely2P(players, length, [
          { p1Vote: p1.id, p1Pred: p2.id, p2Vote: p2.id, p2Pred: p2.id },
          { p1Vote: p1.id, p1Pred: p1.id, p2Vote: p1.id, p2Pred: p2.id },
          { p1Vote: p2.id, p1Pred: p1.id, p2Vote: p1.id, p2Pred: p1.id },
        ]);
        expect(sMix.scores[p1.id]).toBeGreaterThan(sMix.scores[p2.id]);

        expect(p1Wins).toBeGreaterThanOrEqual(1);
        expect(p2Wins).toBeGreaterThanOrEqual(1);
        expect(ties).toBeGreaterThanOrEqual(1);
      }
    });

    it("rejects 2-player Most Likely To submissions missing predictedPartnerVoteId", () => {
      const players = makePlayers(2, "V") as [Player, Player];
      let { session } = createSession({
        audience: "couples",
        mode: "most_likely_to",
        gameLength: "quick",
        players,
        allQuestions: QUESTIONS,
        rng: makeRng(1),
      });
      session = unlockCurtain(session, session.turnToken);
      const before = session;
      expect(
        submitTurn(session, session.turnToken, {
          kind: "most_likely_to",
          targetPlayerId: players[0].id,
        })
      ).toBe(before);
    });

    it("produces exact mirrored scores when player order is reversed and equal scores on perfect play", () => {
      const p1: Player = { id: "alex", name: "Alex", emoji: "fox", color: "#EC4880" };
      const p2: Player = { id: "sam", name: "Sam", emoji: "cat", color: "#7C3AED" };

      for (const length of ["quick", "full"] as const) {
        const rounds = length === "quick" ? 3 : 6;
        // Perfect performance: both agree and predict right every round (incl. 2x finale)
        const sPerf = runMostLikely2P([p1, p2], length, [
          { p1Vote: p1.id, p1Pred: p1.id, p2Vote: p1.id, p2Pred: p1.id },
        ]);
        const expectedTotal =
          (rounds + 1) * (MOST_LIKELY_2P_PREDICT_POINTS + MOST_LIKELY_2P_AGREE_BONUS);
        expect(sPerf.scores[p1.id]).toBe(expectedTotal);
        expect(sPerf.scores[p2.id]).toBe(expectedTotal);
        const perfBoard = buildLeaderboard(sPerf);
        expect(perfBoard[0].rank).toBe(1);
        expect(perfBoard[1].rank).toBe(1);
        expect(perfBoard[0].isTied).toBe(true);

        // Asymmetric performance reversed order
        const forward = runMostLikely2P([p1, p2], length, [
          { p1Vote: p1.id, p1Pred: p2.id, p2Vote: p2.id, p2Pred: p2.id }, // Alex +100, Sam 0
          { p1Vote: p2.id, p1Pred: p2.id, p2Vote: p2.id, p2Pred: p1.id }, // agree +50 each, Alex +100
        ]);
        const reversed = runMostLikely2P([p2, p1], length, [
          { p1Vote: p2.id, p1Pred: p2.id, p2Vote: p1.id, p2Pred: p2.id }, // Sam 0, Alex +100
          { p1Vote: p2.id, p1Pred: p1.id, p2Vote: p2.id, p2Pred: p2.id }, // agree +50 each, Alex +100
        ]);
        expect(forward.scores[p1.id]).toBe(reversed.scores[p1.id]);
        expect(forward.scores[p2.id]).toBe(reversed.scores[p2.id]);
      }
    });
  });

  describe("Hot Seat turn-order & opportunity-normalized fairness", () => {
    it("gives identical scores under perfect performance across 2, 3, 4, 5, 12, and 16 players (Quick & Full)", () => {
      const cases: Array<{ n: number; audience: Audience; length: GameLength; expected: number }> = [
        { n: 2, audience: "couples", length: "quick", expected: 3 * HOT_SEAT_GUESS_POINTS }, // 300 vs 300 (was 250 vs 400)
        { n: 2, audience: "couples", length: "full", expected: 6 * HOT_SEAT_GUESS_POINTS },  // 600 vs 600 (was 625 vs 550)
        { n: 3, audience: "friends", length: "quick", expected: 3 * HOT_SEAT_GUESS_POINTS },
        { n: 3, audience: "friends", length: "full", expected: 6 * HOT_SEAT_GUESS_POINTS },
        { n: 4, audience: "friends", length: "quick", expected: 3 * HOT_SEAT_GUESS_POINTS },
        { n: 4, audience: "friends", length: "full", expected: 6 * HOT_SEAT_GUESS_POINTS },
        { n: 5, audience: "friends", length: "quick", expected: 3 * HOT_SEAT_GUESS_POINTS },
        { n: 5, audience: "friends", length: "full", expected: 6 * HOT_SEAT_GUESS_POINTS },
        { n: 12, audience: "friends", length: "quick", expected: 3 * HOT_SEAT_GUESS_POINTS },
        { n: 12, audience: "friends", length: "full", expected: 6 * HOT_SEAT_GUESS_POINTS },
        { n: 16, audience: "family", length: "quick", expected: 3 * HOT_SEAT_GUESS_POINTS },
        { n: 16, audience: "family", length: "full", expected: 6 * HOT_SEAT_GUESS_POINTS },
      ];

      for (const c of cases) {
        const players = makePlayers(c.n, "P");
        const { session } = runHotSeat(players, c.length, c.audience, () => true);
        for (const p of players) {
          expect(
            session.scores[p.id],
            `n=${c.n} ${c.length} player=${p.id} unfair score`
          ).toBe(c.expected);
        }
        const board = buildLeaderboard(session);
        expect(board.every((e) => e.rank === 1 && e.isTied)).toBe(true);
      }
    });

    it("produces identical player scores regardless of reversed player order", () => {
      for (const length of ["quick", "full"] as const) {
        // 2-player: Alex gets 100%, Sam gets 0%
        const a: Player = { id: "alex", name: "Alex", emoji: "fox", color: "#EC4880" };
        const s: Player = { id: "sam", name: "Sam", emoji: "cat", color: "#7C3AED" };

        const fwd100 = runHotSeat([a, s], length, "couples", (pid) => pid === "alex");
        const rev100 = runHotSeat([s, a], length, "couples", (pid) => pid === "alex");
        expect(fwd100.session.scores["alex"]).toBe(rev100.session.scores["alex"]);
        expect(fwd100.session.scores["sam"]).toBe(rev100.session.scores["sam"]);

        // 2-player: both get 100%
        const fwdBoth = runHotSeat([a, s], length, "couples", () => true);
        const revBoth = runHotSeat([s, a], length, "couples", () => true);
        expect(fwdBoth.session.scores["alex"]).toBe(revBoth.session.scores["alex"]);
        expect(fwdBoth.session.scores["sam"]).toBe(revBoth.session.scores["sam"]);
        expect(fwdBoth.session.scores["alex"]).toBe(fwdBoth.session.scores["sam"]);
      }

      // Larger groups reversed: unequal turn counts (4p Quick: 2 vs 3 guesses; 5p Full: 4 vs 5 guesses; 8p Full: 5 vs 6 guesses)
      for (const [n, length] of [
        [3, "quick"],
        [4, "quick"],
        [4, "full"],
        [5, "full"],
        [8, "full"],
      ] as const) {
        const fwdPlayers = makePlayers(n, "G");
        const revPlayers = [...fwdPlayers].reverse();

        // First half (by ID) hits 100%; second half hits 0%
        const isTop = (pid: string) => Number(pid.split("-")[1]) <= Math.floor(n / 2);
        const fwd = runHotSeat(fwdPlayers, length, "friends", (pid) => isTop(pid));
        const rev = runHotSeat(revPlayers, length, "friends", (pid) => isTop(pid));

        for (const p of fwdPlayers) {
          expect(
            fwd.session.scores[p.id],
            `n=${n} ${length} reversed mismatch for ${p.id}`
          ).toBe(rev.session.scores[p.id]);
        }
      }
    });

    it("normalizes unequal turn opportunities so equal accuracy yields equal score and genuine ties", () => {
      // 4-player Quick (3 rounds): P1..P3 guess 2 times, P4 guesses 3 times (never hosts!)
      const players4 = makePlayers(4, "U");
      const { session: s4, guessCounts } = runHotSeat(
        players4,
        "quick",
        "friends",
        (pid, _r, gIdx) => {
          // Every player hits 100% -> P1..P3 hit 2/2, P4 hits 3/3
          return pid !== "u-999" && gIdx >= 0;
        }
      );
      expect(guessCounts["u-1"]).toBe(2);
      expect(guessCounts["u-4"]).toBe(3);
      expect(s4.scores["u-1"]).toBe(300);
      expect(s4.scores["u-2"]).toBe(300);
      expect(s4.scores["u-3"]).toBe(300);
      expect(s4.scores["u-4"]).toBe(300);

      // Higher accuracy strictly beats lower accuracy despite fewer guesses:
      // u-1 hits 2/2 (100% -> 300), u-4 hits 2/3 (67% -> 200)
      const { session: s4Acc } = runHotSeat(
        players4,
        "quick",
        "friends",
        (pid, _r, gIdx) => {
          if (pid === "u-1") return true;        // 2/2 = 100%
          if (pid === "u-2") return gIdx === 0;  // 1/2 = 50%
          if (pid === "u-3") return gIdx === 1;  // 1/2 = 50% (different round!)
          return gIdx < 2;                       // 2/3 = 67%
        }
      );
      expect(s4Acc.scores["u-1"]).toBe(300);
      expect(s4Acc.scores["u-4"]).toBe(200);
      expect(s4Acc.scores["u-2"]).toBe(150);
      expect(s4Acc.scores["u-3"]).toBe(150);
      const board = buildLeaderboard(s4Acc);
      expect(board[0].player.id).toBe("u-1");
      expect(board[1].player.id).toBe("u-4");
      expect(board[2].rank).toBe(3);
      expect(board[3].rank).toBe(3);
      expect(board[2].isTied).toBe(true);
      expect(board[3].isTied).toBe(true);

      // 2-player Full (6 rounds): both hit 2/3 (on different rounds) -> genuine tie 400 vs 400!
      const players2 = makePlayers(2, "T");
      const { session: s2Tie } = runHotSeat(
        players2,
        "full",
        "couples",
        (pid, _r, gIdx) => (pid === "t-1" ? gIdx < 2 : gIdx > 0)
      );
      expect(s2Tie.scores["t-1"]).toBe(400);
      expect(s2Tie.scores["t-2"]).toBe(400);
      const tieBoard = buildLeaderboard(s2Tie);
      expect(tieBoard[0].rank).toBe(1);
      expect(tieBoard[1].rank).toBe(1);
      expect(tieBoard[0].isTied).toBe(true);
    });
  });

  describe("Cross-mode & Party Mix symmetry", () => {
    it("never places hot_seat in the Party Mix 2x Finale slot and scores perfect runs equally", () => {
      for (const n of [2, 4]) {
        const audience: Audience = n === 2 ? "couples" : "friends";
        for (const length of ["quick", "full"] as const) {
          const players = makePlayers(n, "PM");
          let { session } = createSession({
            audience,
            mode: "party_mix",
            gameLength: length,
            players,
            allQuestions: QUESTIONS,
            rng: makeRng(2026 + n),
          });

          // Finale round must never be hot_seat
          if (session.totalRounds >= 3) {
            expect(session.questions[session.totalRounds - 1].mode).not.toBe("hot_seat");
          }

          // Verify Hot Seat hosts alternate evenly in Party Mix
          const hsIndices = getHotSeatRoundIndices(session);
          expect(hsIndices.length).toBeGreaterThanOrEqual(1);

          for (let r = 0; r < session.totalRounds; r++) {
            const m = getActiveRoundMode(session);
            const queue = [...session.turnQueue];
            if (m === "hot_seat") {
              const occ = hsIndices.indexOf(r);
              expect(queue[0].playerId).toBe(players[occ % n].id);
            }
            for (const actor of queue) {
              session = unlockCurtain(session, session.turnToken);
              if (m === "hot_seat") {
                session = submitTurn(session, session.turnToken, { kind: "hot_seat", optionIndex: 0 });
              } else if (m === "most_likely_to") {
                session = submitTurn(session, session.turnToken, {
                  kind: "most_likely_to",
                  targetPlayerId: players[0].id,
                  ...(n === 2 ? { predictedPartnerVoteId: players[0].id } : {}),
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
                    elapsedMs: 2000,
                    speedBonus: computeBlitzSpeedBonus(2000),
                  })),
                });
              }
            }
            session = revealRound(session, session.turnToken);
            session = advanceRound(session, session.turnToken);
          }

          // Under identical perfect play across every mode, all players tie for #1!
          const firstScore = session.scores[players[0].id];
          for (const p of players) {
            expect(
              session.scores[p.id],
              `party_mix n=${n} ${length} player=${p.id}`
            ).toBe(firstScore);
          }
          expect(buildLeaderboard(session).every((e) => e.rank === 1 && e.isTied)).toBe(true);
        }
      }
    });
  });
});
