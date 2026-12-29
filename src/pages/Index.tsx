import { useEffect, useState } from "react";
import { toast } from "sonner";
import { QUESTIONS } from "@/data/questions";
import { buildLeaderboard } from "@/game/awards";
import {
  advanceRound,
  createSession,
  getCurrentActor,
  getCurrentQuestion,
  revealRound,
  submitTurn,
  unlockCurtain,
} from "@/game/engine";
import {
  loadActiveSession,
  loadHistoryStats,
  loadPrefs,
  loadRoster,
  loadSeenQuestionIds,
  recordCompletedGame,
  saveActiveSession,
  savePrefs,
  saveRoster,
  saveSeenQuestionIds,
  type HistoryStats,
} from "@/game/storage";
import type {
  Audience,
  GameMode,
  GameSessionState,
  Player,
  TurnSubmission,
} from "@/game/types";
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
  const [players, setPlayers] = useState<Player[]>(() =>
    loadRoster(initialPrefs.lastAudience)
  );
  const [session, setSession] = useState<GameSessionState | null>(null);
  const [resumableSession, setResumableSession] =
    useState<GameSessionState | null>(() => loadActiveSession());
  const [muted, setMuted] = useState<boolean>(() => isSoundMuted());
  const [historyStats, setHistoryStats] = useState<HistoryStats>(() =>
    loadHistoryStats()
  );
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);

  // Sync active session into localStorage so refreshes can recover cleanly without leaking answers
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
    savePrefs({ lastAudience: nextAudience, lastMode: mode });
    setPlayers(loadRoster(nextAudience));
  };

  const handleSelectMode = (nextMode: GameMode) => {
    setMode(nextMode);
    savePrefs({ lastAudience: audience, lastMode: nextMode });
  };

  const handleUpdatePlayers = (nextPlayers: Player[]) => {
    setPlayers(nextPlayers);
    saveRoster(audience, nextPlayers);
  };

  const startNewGame = (
    targetAudience: Audience,
    targetMode: GameMode,
    targetPlayers: Player[]
  ) => {
    unlockSound();
    try {
      const seenIds = loadSeenQuestionIds(targetAudience, targetMode);
      const { session: nextSession, updatedSeenIds } = createSession({
        audience: targetAudience,
        mode: targetMode,
        players: targetPlayers,
        allQuestions: QUESTIONS,
        seenIds,
      });
      saveSeenQuestionIds(targetAudience, targetMode, updatedSeenIds);
      savePrefs({ lastAudience: targetAudience, lastMode: targetMode });
      saveRoster(targetAudience, nextSession.players);
      setAudience(targetAudience);
      setMode(targetMode);
      setPlayers(nextSession.players);
      setResumableSession(null);
      setSession(nextSession);

      if (nextSession.exhaustedReshuffle) {
        toast.info("Fresh shuffle! You played through the deck and reshuffled.");
      }
      sound.curtainOpen();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not start game. Check players."
      );
    }
  };

  const handleUnlockCurtain = (turnToken: number) => {
    unlockSound();
    sound.curtainOpen();
    setSession((prev) => (prev ? unlockCurtain(prev, turnToken) : prev));
  };

  const handleSubmitTurn = (turnToken: number, submission: TurnSubmission) => {
    setSession((prev) => (prev ? submitTurn(prev, turnToken, submission) : prev));
  };

  const handleRevealRound = (turnToken: number) => {
    setSession((prev) => (prev ? revealRound(prev, turnToken) : prev));
  };

  const handleAdvanceRound = (turnToken: number) => {
    setSession((prev) => {
      if (!prev) return prev;
      const next = advanceRound(prev, turnToken);
      if (prev.phase !== "FINAL_RESULTS" && next.phase === "FINAL_RESULTS") {
        const winners = buildLeaderboard(next)
          .filter((e) => e.rank === 1)
          .map((e) => e.player.name);
        setHistoryStats(recordCompletedGame(next.mode, winners));
      }
      return next;
    });
  };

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
    setPlayers(resumableSession.players);
    setSession(resumableSession);
  };

  const handleDiscardSession = () => {
    sound.tap();
    saveActiveSession(null);
    setResumableSession(null);
  };

  // HOME SCREEN
  if (!session) {
    return (
      <HomeSetup
        audience={audience}
        mode={mode}
        players={players}
        muted={muted}
        resumableSession={resumableSession}
        gamesCompleted={historyStats.gamesCompleted}
        onToggleMute={handleToggleMute}
        onSelectAudience={handleSelectAudience}
        onSelectMode={handleSelectMode}
        onUpdatePlayers={handleUpdatePlayers}
        onPlayNow={() => startNewGame(audience, mode, players)}
        onResumeSession={handleResumeSession}
        onDiscardSession={handleDiscardSession}
      />
    );
  }

  // FINAL RESULTS SCREEN
  if (session.phase === "FINAL_RESULTS") {
    return (
      <FinalResultsView
        session={session}
        muted={muted}
        onToggleMute={handleToggleMute}
        onRematch={() =>
          startNewGame(session.audience, session.mode, session.players)
        }
        onSwitchMode={(nextMode) =>
          startNewGame(session.audience, nextMode, session.players)
        }
        onGoHome={() => {
          setSession(null);
        }}
      />
    );
  }

  const actor = getCurrentActor(session);
  const currentPlayer = actor
    ? session.players.find((p) => p.id === actor.playerId)
    : undefined;
  const targetPlayer = actor?.targetPlayerId
    ? session.players.find((p) => p.id === actor.targetPlayerId)
    : undefined;
  const question = getCurrentQuestion(session);

  return (
    <>
      {session.phase === "HANDOFF" && actor && currentPlayer && (
        <PrivacyCurtain
          audience={session.audience}
          mode={session.mode}
          actor={actor}
          player={currentPlayer}
          targetPlayer={targetPlayer}
          roundIndex={session.roundIndex}
          totalRounds={session.totalRounds}
          turnIndex={session.turnIndex}
          turnCount={session.turnQueue.length}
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
          mode={session.mode}
          actor={actor}
          player={currentPlayer}
          players={session.players}
          targetPlayer={targetPlayer}
          question={question}
          allQuestions={session.questions}
          roundIndex={session.roundIndex}
          totalRounds={session.totalRounds}
          turnToken={session.turnToken}
          muted={muted}
          onToggleMute={handleToggleMute}
          onSubmit={handleSubmitTurn}
          onExit={handleExitRequest}
        />
      )}

      {(session.phase === "ROUND_READY" || session.phase === "ROUND_REVEAL") && (
        <RoundRevealView
          audience={session.audience}
          mode={session.mode}
          players={session.players}
          phase={session.phase}
          roundIndex={session.roundIndex}
          totalRounds={session.totalRounds}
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
        <AlertDialogContent className="max-w-[330px] rounded-3xl border-2 border-border bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-xl font-extrabold">
              Pause &amp; return home?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm font-medium text-muted-foreground">
              Your game progress is saved on this device so you can resume later without exposing secret answers.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row gap-2 sm:justify-end">
            <AlertDialogCancel className="mt-0 flex-1 rounded-xl border-2 font-bold">
              Keep Playing
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmExit}
              className="flex-1 rounded-xl bg-foreground text-background font-bold hover:bg-foreground/90"
            >
              Pause &amp; Exit
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
