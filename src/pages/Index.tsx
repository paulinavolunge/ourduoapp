import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { QUESTIONS } from "@/data/questions";
import { buildLeaderboard } from "@/game/awards";
import {
  advanceRound,
  canSkipQuestion,
  createSession,
  getActiveRoundMode,
  getBlitzQuestionsForRound,
  getCurrentActor,
  getCurrentQuestion,
  isFinaleBonusRound,
  revealRound,
  skipCurrentQuestion,
  submitTurn,
  unlockCurtain,
} from "@/game/engine";
import {
  loadActiveSession,
  loadPrefs,
  loadRoster,
  loadSeenQuestionIds,
  recordCompletedGame,
  saveActiveSession,
  savePrefs,
  saveRoster,
  saveSeenQuestionIds,
} from "@/game/storage";
import type {
  Audience,
  GameLength,
  GameMode,
  GameSessionState,
  Player,
  TurnSubmission,
} from "@/game/types";
import { onMatchCompletedHook } from "@/platform/monetization";
import { isSoundMuted, setSoundMuted, sound, unlockSound } from "@/lib/sound";
import { HomeSetup } from "@/components/game/HomeSetup";
import { PrivacyCurtain } from "@/components/game/PrivacyCurtain";
import { ActiveTurnView } from "@/components/game/ActiveTurnView";
import { RoundRevealView } from "@/components/game/RoundRevealView";
import { FinalResultsView } from "@/components/game/FinalResultsView";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export default function Index() {
  const initialPrefs = loadPrefs();
  const [audience, setAudience] = useState<Audience>(initialPrefs.lastAudience);
  const [mode, setMode] = useState<GameMode>(initialPrefs.lastMode);
  const [gameLength, setGameLength] = useState<GameLength>(
    initialPrefs.lastLength
  );
  const [players, setPlayers] = useState<Player[]>(() =>
    loadRoster(initialPrefs.lastAudience)
  );
  const [session, setSession] = useState<GameSessionState | null>(null);
  const [resumableSession, setResumableSession] =
    useState<GameSessionState | null>(() => loadActiveSession());
  const [muted, setMuted] = useState<boolean>(() => isSoundMuted());
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);

  // Save active game safely (FINAL_RESULTS clears resumable match)
  useEffect(() => {
    if (!session) return;
    if (session.phase === "FINAL_RESULTS") {
      saveActiveSession(null);
      setResumableSession(null);
    } else {
      saveActiveSession(session);
    }
  }, [session]);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
    if (!next) {
      unlockSound();
      sound.tap();
    }
  };

  const handleSelectAudience = (nextAudience: Audience) => {
    setAudience(nextAudience);
    savePrefs({ lastAudience: nextAudience, lastMode: mode, lastLength: gameLength });
    setPlayers(loadRoster(nextAudience));
  };

  const handleSelectMode = (nextMode: GameMode) => {
    setMode(nextMode);
    savePrefs({ lastAudience: audience, lastMode: nextMode, lastLength: gameLength });
  };

  const handleSelectLength = (nextLength: GameLength) => {
    setGameLength(nextLength);
    savePrefs({ lastAudience: audience, lastMode: mode, lastLength: nextLength });
  };

  const handleUpdatePlayers = (nextPlayers: Player[]) => {
    setPlayers(nextPlayers);
    saveRoster(audience, nextPlayers);
  };

  const startNewGame = (
    targetAudience: Audience,
    targetMode: GameMode,
    targetLength: GameLength,
    targetPlayers: Player[]
  ) => {
    unlockSound();
    try {
      const seenIds = loadSeenQuestionIds(targetAudience, targetMode);
      const { session: nextSession, updatedSeenIds } = createSession({
        audience: targetAudience,
        mode: targetMode,
        gameLength: targetLength,
        players: targetPlayers,
        allQuestions: QUESTIONS,
        seenIds,
      });
      saveSeenQuestionIds(targetAudience, targetMode, updatedSeenIds);
      savePrefs({
        lastAudience: targetAudience,
        lastMode: targetMode,
        lastLength: targetLength,
      });
      saveRoster(targetAudience, nextSession.players);
      setAudience(targetAudience);
      setMode(targetMode);
      setGameLength(targetLength);
      setPlayers(nextSession.players);
      setResumableSession(null);
      setSession(nextSession);

      if (nextSession.exhaustedReshuffle) {
        toast.info("Fresh shuffle — deck reset with new order!");
      }
      sound.curtainOpen();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not start game."
      );
    }
  };

  const handleUnlockCurtain = useCallback((turnToken: number) => {
    unlockSound();
    sound.curtainOpen();
    setSession((prev) => (prev ? unlockCurtain(prev, turnToken) : prev));
  }, []);

  const handleSubmitTurn = useCallback(
    (turnToken: number, submission: TurnSubmission) => {
      setSession((prev) =>
        prev ? submitTurn(prev, turnToken, submission) : prev
      );
    },
    []
  );

  const handleSkipQuestion = useCallback((turnToken: number) => {
    setSession((prev) => {
      if (!prev) return prev;
      const next = skipCurrentQuestion(prev, turnToken);
      if (next !== prev) {
        saveSeenQuestionIds(next.audience, next.mode, next.seenQuestionIds);
        toast.success("Fresh question!", { duration: 1100 });
      }
      return next;
    });
  }, []);

  const handleRevealRound = useCallback((turnToken: number) => {
    setSession((prev) => (prev ? revealRound(prev, turnToken) : prev));
  }, []);

  const handleAdvanceRound = useCallback((turnToken: number) => {
    setSession((prev) => {
      if (!prev) return prev;
      const next = advanceRound(prev, turnToken);
      if (prev.phase !== "FINAL_RESULTS" && next.phase === "FINAL_RESULTS") {
        const winners = buildLeaderboard(next)
          .filter((e) => e.rank === 1)
          .map((e) => e.player.name);
        const updatedStats = recordCompletedGame(next.mode, winners);
        onMatchCompletedHook({
          audience: next.audience,
          mode: next.mode,
          playerCount: next.players.length,
          gamesCompletedTotal: updatedStats.gamesCompleted,
        });
      }
      return next;
    });
  }, []);

  const handleExitRequest = () => {
    if (!session || session.phase === "FINAL_RESULTS") {
      setSession(null);
      return;
    }
    setConfirmExitOpen(true);
  };

  const handleConfirmExit = () => {
    setConfirmExitOpen(false);
    if (session && session.phase !== "FINAL_RESULTS") {
      saveActiveSession(session);
      setResumableSession(loadActiveSession());
    }
    setSession(null);
  };

  const handleResumeSession = () => {
    if (!resumableSession) return;
    unlockSound();
    sound.curtainOpen();
    setAudience(resumableSession.audience);
    setMode(resumableSession.mode);
    setGameLength(resumableSession.gameLength);
    setPlayers(resumableSession.players);
    setSession(resumableSession);
  };

  const handleDiscardSession = () => {
    sound.tap();
    saveActiveSession(null);
    setResumableSession(null);
  };

  if (!session) {
    return (
      <HomeSetup
        audience={audience}
        mode={mode}
        gameLength={gameLength}
        players={players}
        muted={muted}
        resumableSession={resumableSession}
        onToggleMute={handleToggleMute}
        onSelectAudience={handleSelectAudience}
        onSelectMode={handleSelectMode}
        onSelectLength={handleSelectLength}
        onUpdatePlayers={handleUpdatePlayers}
        onPlayNow={() => startNewGame(audience, mode, gameLength, players)}
        onResumeSession={handleResumeSession}
        onDiscardSession={handleDiscardSession}
      />
    );
  }

  if (session.phase === "FINAL_RESULTS") {
    return (
      <FinalResultsView
        session={session}
        muted={muted}
        onToggleMute={handleToggleMute}
        onRematch={() =>
          startNewGame(
            session.audience,
            session.mode,
            session.gameLength,
            session.players
          )
        }
        onSwitchMode={(nextMode) =>
          startNewGame(
            session.audience,
            nextMode,
            session.gameLength,
            session.players
          )
        }
        onGoHome={() => setSession(null)}
      />
    );
  }

  const activeCardMode = getActiveRoundMode(session);
  const bonusRound = isFinaleBonusRound(session);
  const actor = getCurrentActor(session);
  const currentPlayer = actor
    ? session.players.find((p) => p.id === actor.playerId)
    : undefined;
  const targetPlayer = actor?.targetPlayerId
    ? session.players.find((p) => p.id === actor.targetPlayerId)
    : undefined;
  const partnerPlayer =
    session.players.length === 2 && currentPlayer
      ? session.players.find((p) => p.id !== currentPlayer.id)
      : undefined;
  const question = getCurrentQuestion(session);

  const nextRoundIdx = session.roundIndex + 1;
  const nextRoundCardMode =
    session.mode === "party_mix"
      ? session.questions[nextRoundIdx]?.mode
      : session.mode;
  const nextIsBonusRound =
    session.totalRounds >= 3 &&
    nextRoundIdx === session.totalRounds - 1 &&
    session.mode !== "this_or_that" &&
    nextRoundCardMode !== "hot_seat";

  return (
    <>
      {session.phase === "HANDOFF" && actor && currentPlayer && (
        <PrivacyCurtain
          audience={session.audience}
          cardMode={activeCardMode}
          actor={actor}
          player={currentPlayer}
          targetPlayer={targetPlayer}
          roundIndex={session.roundIndex}
          totalRounds={session.totalRounds}
          isBonusRound={bonusRound}
          isSprintMode={session.mode === "this_or_that"}
          isTwoPlayer={session.players.length === 2}
          turnToken={session.turnToken}
          muted={muted}
          onToggleMute={handleToggleMute}
          onUnlock={handleUnlockCurtain}
          onExit={handleExitRequest}
        />
      )}

      {session.phase === "ACTIVE_TURN" && actor && currentPlayer && question && (
        <ActiveTurnView
          audience={session.audience}
          cardMode={activeCardMode}
          actor={actor}
          player={currentPlayer}
          players={session.players}
          partnerPlayer={partnerPlayer}
          targetPlayer={targetPlayer}
          question={question}
          allQuestions={getBlitzQuestionsForRound(session)}
          roundIndex={session.roundIndex}
          totalRounds={session.totalRounds}
          isBonusRound={bonusRound}
          canSkip={canSkipQuestion(session)}
          turnToken={session.turnToken}
          muted={muted}
          onToggleMute={handleToggleMute}
          onSubmit={handleSubmitTurn}
          onSkip={handleSkipQuestion}
          onExit={handleExitRequest}
        />
      )}

      {(session.phase === "ROUND_READY" || session.phase === "ROUND_REVEAL") && (
        <RoundRevealView
          audience={session.audience}
          cardMode={activeCardMode}
          players={session.players}
          phase={session.phase}
          roundIndex={session.roundIndex}
          totalRounds={session.totalRounds}
          isBonusRound={bonusRound}
          nextIsBonusRound={nextIsBonusRound}
          isSprintMode={session.mode === "this_or_that"}
          turnToken={session.turnToken}
          result={session.lastResult}
          muted={muted}
          onToggleMute={handleToggleMute}
          onReveal={handleRevealRound}
          onAdvance={handleAdvanceRound}
          onExit={handleExitRequest}
        />
      )}

      <AlertDialog open={confirmExitOpen} onOpenChange={setConfirmExitOpen}>
        <AlertDialogContent className="max-w-[330px] rounded-3xl border-0 soft-card p-5">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-xl font-bold aud-ink-dark">
              Pause this game?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm font-bold opacity-70">
              Your round is saved so you can pick right back up with no peeking.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row gap-2 sm:justify-end">
            <AlertDialogCancel className="mt-0 flex-1 rounded-2xl border-2 font-bold">
              Keep Playing
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmExit}
              className="flex-1 rounded-2xl aud-gradient-bg font-bold border-0"
            >
              Pause
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
