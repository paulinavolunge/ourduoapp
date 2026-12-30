import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QUESTIONS } from "@/data/questions";
import {
  advanceRound,
  canSkipQuestion,
  computeBlitzSpeedBonus,
  createSession,
  getActiveRoundMode,
  getBlitzQuestionsForRound,
  getCurrentActor,
  getCurrentQuestion,
  isFinaleBonusRound,
  revealRound,
  submitTurn,
  unlockCurtain,
} from "@/game/engine";
import { ActiveTurnView } from "@/components/game/ActiveTurnView";
import { PrivacyCurtain } from "@/components/game/PrivacyCurtain";
import { RoundRevealView } from "@/components/game/RoundRevealView";
import { FinalResultsView } from "@/components/game/FinalResultsView";
import type { Audience, GameMode, Player } from "@/game/types";

function renderCurrent(session: ReturnType<typeof createSession>["session"]) {
  const activeCardMode = getActiveRoundMode(session);
  const bonusRound = isFinaleBonusRound(session);
  const actor = getCurrentActor(session);
  const currentPlayer = actor ? session.players.find((p) => p.id === actor.playerId) : undefined;
  const targetPlayer = actor?.targetPlayerId ? session.players.find((p) => p.id === actor.targetPlayerId) : undefined;
  const partnerPlayer =
    session.players.length === 2 && currentPlayer
      ? session.players.find((p) => p.id !== currentPlayer.id)
      : undefined;
  const question = getCurrentQuestion(session);

  if (session.phase === "HANDOFF" && actor && currentPlayer) {
    return renderToStaticMarkup(
      React.createElement(PrivacyCurtain, {
        audience: session.audience,
        cardMode: activeCardMode,
        actor,
        player: currentPlayer,
        targetPlayer,
        roundIndex: session.roundIndex,
        totalRounds: session.totalRounds,
        isBonusRound: bonusRound,
        isSprintMode: session.mode === "this_or_that",
        isTwoPlayer: session.players.length === 2,
        turnToken: session.turnToken,
        muted: false,
        onToggleMute: () => {},
        onUnlock: () => {},
        onExit: () => {},
      })
    );
  }
  if (session.phase === "ACTIVE_TURN" && actor && currentPlayer && question) {
    return renderToStaticMarkup(
      React.createElement(ActiveTurnView, {
        audience: session.audience,
        cardMode: activeCardMode,
        actor,
        player: currentPlayer,
        players: session.players,
        partnerPlayer,
        targetPlayer,
        question,
        allQuestions: getBlitzQuestionsForRound(session),
        roundIndex: session.roundIndex,
        totalRounds: session.totalRounds,
        isBonusRound: bonusRound,
        canSkip: canSkipQuestion(session),
        turnToken: session.turnToken,
        muted: false,
        onToggleMute: () => {},
        onSubmit: () => {},
        onSkip: () => {},
        onExit: () => {},
      })
    );
  }
  if (session.phase === "ROUND_READY" || session.phase === "ROUND_REVEAL") {
    return renderToStaticMarkup(
      React.createElement(RoundRevealView, {
        audience: session.audience,
        cardMode: activeCardMode,
        players: session.players,
        phase: session.phase,
        roundIndex: session.roundIndex,
        totalRounds: session.totalRounds,
        isBonusRound: bonusRound,
        nextIsBonusRound: false,
        isSprintMode: session.mode === "this_or_that",
        turnToken: session.turnToken,
        result: session.lastResult,
        muted: false,
        onToggleMute: () => {},
        onReveal: () => {},
        onAdvance: () => {},
        onExit: () => {},
      })
    );
  }
  return renderToStaticMarkup(
    React.createElement(FinalResultsView, {
      session,
      muted: false,
      onToggleMute: () => {},
      onRematch: () => {},
      onSwitchMode: () => {},
      onGoHome: () => {},
    })
  );
}

describe("SSR render smoke test across all 5 modes and 3 audiences", () => {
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
      it(`renders every phase of ${audience}/${mode} without throwing`, () => {
        const players: Player[] =
          audience === "couples"
            ? [
                { id: "p-1", name: "Alex", emoji: "fox", color: "#EC4880" },
                { id: "p-2", name: "Sam", emoji: "cat", color: "#7C3AED" },
              ]
            : [
                { id: "p-1", name: "Maya", emoji: "star", color: "#7C3AED" },
                { id: "p-2", name: "Jordan", emoji: "cool", color: "#2563EB" },
                { id: "p-3", name: "Devon", emoji: "wink", color: "#10B981" },
              ];

        let { session } = createSession({
          audience,
          mode,
          gameLength: "quick",
          players,
          allQuestions: QUESTIONS,
        });

        let safety = 0;
        while (session.phase !== "FINAL_RESULTS" && safety < 50) {
          safety += 1;
          expect(renderCurrent(session).length).toBeGreaterThan(50);

          if (session.phase === "HANDOFF") {
            session = unlockCurtain(session, session.turnToken);
          } else if (session.phase === "ACTIVE_TURN") {
            const m = getActiveRoundMode(session);
            const actor = getCurrentActor(session)!;
            if (m === "hot_seat") {
              session = submitTurn(session, session.turnToken, { kind: "hot_seat", optionIndex: 0 });
            } else if (m === "most_likely_to") {
              session = submitTurn(session, session.turnToken, {
                kind: "most_likely_to",
                targetPlayerId: players[0].id,
                ...(players.length === 2 ? { predictedPartnerVoteId: players[0].id } : {}),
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
          } else if (session.phase === "ROUND_READY") {
            session = revealRound(session, session.turnToken);
          } else if (session.phase === "ROUND_REVEAL") {
            session = advanceRound(session, session.turnToken);
          }
        }
        expect(session.phase).toBe("FINAL_RESULTS");
        expect(renderCurrent(session).length).toBeGreaterThan(50);
      });
    }
  }
});
