import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, Check, Home, RefreshCw, Timer, Zap } from "lucide-react";
import {
  BLITZ_TIMER_MS,
  computeBlitzSpeedBonus,
  formatMindReaderTargetPrompt,
  formatQuestionPrompt,
} from "@/game/engine";
import type {
  Audience,
  BlitzPick,
  GameQuestion,
  PlayableCardMode,
  Player,
  TurnActor,
  TurnSubmission,
} from "@/game/types";
import { ExpressiveAvatar } from "@/components/game/illustrations";
import { SoundToggleButton } from "@/components/game/SoundToggleButton";
import { haptics } from "@/platform/haptics";
import { sound } from "@/lib/sound";
import { cn } from "@/lib/utils";

interface ActiveTurnViewProps {
  audience: Audience;
  cardMode: PlayableCardMode;
  actor: TurnActor;
  player: Player;
  players: Player[];
  partnerPlayer?: Player;
  targetPlayer?: Player;
  question: GameQuestion;
  allQuestions: GameQuestion[];
  roundIndex: number;
  totalRounds: number;
  isBonusRound: boolean;
  canSkip: boolean;
  turnToken: number;
  muted: boolean;
  onToggleMute: () => void;
  onSubmit: (turnToken: number, submission: TurnSubmission) => void;
  onSkip: (turnToken: number) => void;
  onExit: () => void;
}

const LETTERS = ["A", "B", "C", "D"];

export function ActiveTurnView({
  audience,
  cardMode,
  actor,
  player,
  players,
  partnerPlayer,
  targetPlayer,
  question,
  allQuestions,
  roundIndex,
  totalRounds,
  isBonusRound,
  canSkip,
  turnToken,
  muted,
  onToggleMute,
  onSubmit,
  onSkip,
  onExit,
}: ActiveTurnViewProps) {
  const [lockedChoice, setLockedChoice] = useState<number | string | null>(null);

  // Mind Reader 2-substep state inside one private handoff
  const [mrStep, setMrStep] = useState<"own" | "predict">("own");
  const [mrOwn, setMrOwn] = useState<number | null>(null);
  const [mrPredict, setMrPredict] = useState<number | null>(null);

  // 2-player Most Likely To 2-substep Vote + Predict state
  const isTwoPlayerML = cardMode === "most_likely_to" && players.length === 2;
  const [mlStep, setMlStep] = useState<"vote" | "predict">("vote");
  const [mlOwnVote, setMlOwnVote] = useState<string | null>(null);

  // Blitz rapid sprint state
  const [blitzIdx, setBlitzIdx] = useState(0);
  const [blitzPicks, setBlitzPicks] = useState<BlitzPick[]>([]);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [blitzLocked, setBlitzLocked] = useState(false);

  const promptStartedAtRef = useRef<number>(Date.now());
  const lastTickSecRef = useRef<number | null>(null);
  const actionTimeoutRef = useRef<number | null>(null);

  const clearTimer = () => {
    if (actionTimeoutRef.current !== null) {
      window.clearTimeout(actionTimeoutRef.current);
      actionTimeoutRef.current = null;
    }
  };

  useEffect(() => {
    clearTimer();
    setLockedChoice(null);
    setMrStep("own");
    setMrOwn(null);
    setMrPredict(null);
    setMlStep("vote");
    setMlOwnVote(null);
    setBlitzIdx(0);
    setBlitzPicks([]);
    setElapsedMs(0);
    setBlitzLocked(false);
    promptStartedAtRef.current = Date.now();
    lastTickSecRef.current = null;
    return clearTimer;
  }, [turnToken, question.id]);

  // Blitz 8s countdown timer
  useEffect(() => {
    if (cardMode !== "this_or_that") return;
    promptStartedAtRef.current = Date.now();
    lastTickSecRef.current = null;
    setElapsedMs(0);

    const interval = window.setInterval(() => {
      const elapsed = Date.now() - promptStartedAtRef.current;
      setElapsedMs(elapsed);

      const remainingSec = Math.ceil((BLITZ_TIMER_MS - elapsed) / 1000);
      if (
        remainingSec <= 3 &&
        remainingSec >= 1 &&
        lastTickSecRef.current !== remainingSec
      ) {
        lastTickSecRef.current = remainingSec;
        sound.tick(remainingSec === 1);
      }
    }, 60);

    return () => window.clearInterval(interval);
  }, [cardMode, blitzIdx, turnToken]);

  const handleHotSeatTap = (optionIndex: number) => {
    if (lockedChoice !== null) return;
    setLockedChoice(optionIndex);
    sound.lockIn();
    haptics.medium();
    clearTimer();
    actionTimeoutRef.current = window.setTimeout(() => {
      onSubmit(turnToken, { kind: "hot_seat", optionIndex });
    }, 220);
  };

  const handleMostLikelyTap = (targetPlayerId: string) => {
    if (lockedChoice !== null) return;
    if (isTwoPlayerML) {
      if (mlStep === "vote") {
        setMlOwnVote(targetPlayerId);
        sound.tap();
        haptics.light();
        clearTimer();
        actionTimeoutRef.current = window.setTimeout(() => {
          setMlStep("predict");
        }, 190);
      } else if (mlOwnVote) {
        setLockedChoice(targetPlayerId);
        sound.lockIn();
        haptics.medium();
        clearTimer();
        actionTimeoutRef.current = window.setTimeout(() => {
          onSubmit(turnToken, {
            kind: "most_likely_to",
            targetPlayerId: mlOwnVote,
            predictedPartnerVoteId: targetPlayerId,
          });
        }, 220);
      }
      return;
    }
    setLockedChoice(targetPlayerId);
    sound.lockIn();
    haptics.medium();
    clearTimer();
    actionTimeoutRef.current = window.setTimeout(() => {
      onSubmit(turnToken, { kind: "most_likely_to", targetPlayerId });
    }, 220);
  };

  const handleMindReaderTap = (optionIndex: number) => {
    if (lockedChoice !== null) return;
    if (mrStep === "own") {
      setMrOwn(optionIndex);
      sound.tap();
      haptics.light();
      clearTimer();
      actionTimeoutRef.current = window.setTimeout(() => {
        setMrStep("predict");
      }, 200);
    } else if (actor.targetPlayerId && mrOwn !== null) {
      setMrPredict(optionIndex);
      setLockedChoice(optionIndex);
      sound.lockIn();
      haptics.medium();
      clearTimer();
      actionTimeoutRef.current = window.setTimeout(() => {
        onSubmit(turnToken, {
          kind: "mind_reader",
          ownOptionIndex: mrOwn,
          targetPlayerId: actor.targetPlayerId!,
          predictedOptionIndex: optionIndex,
        });
      }, 220);
    }
  };

  const handleBlitzChoice = (optionIndex: 0 | 1) => {
    if (blitzLocked) return;
    const currentQ = allQuestions[blitzIdx];
    if (!currentQ) return;

    setBlitzLocked(true);
    const elapsed = Math.max(0, Date.now() - promptStartedAtRef.current);
    const speedBonus = computeBlitzSpeedBonus(elapsed);
    sound.blitzPick(blitzIdx);
    haptics.light();

    const nextPick: BlitzPick = {
      questionId: currentQ.id,
      optionIndex,
      elapsedMs: elapsed,
      speedBonus,
    };
    const nextPicks = [...blitzPicks, nextPick];
    setBlitzPicks(nextPicks);

    if (nextPicks.length >= allQuestions.length) {
      sound.lockIn();
      haptics.success();
      onSubmit(turnToken, { kind: "this_or_that", picks: nextPicks });
      return;
    }

    clearTimer();
    actionTimeoutRef.current = window.setTimeout(() => {
      setBlitzIdx((i) => i + 1);
      setBlitzLocked(false);
    }, 280);
  };

  const hotSeatOrMindPrompt = formatQuestionPrompt(question, actor.role, {
    playerName: targetPlayer?.name,
    partnerName: partnerPlayer?.name,
    targetName: targetPlayer?.name,
  });

  const mrPredictPrompt =
    cardMode === "mind_reader" && targetPlayer
      ? formatMindReaderTargetPrompt(question, targetPlayer.name)
      : "";

  const blitzQuestion = allQuestions[blitzIdx];
  const remainingPct = Math.max(0, 100 - (elapsedMs / BLITZ_TIMER_MS) * 100);
  const isOvertime = elapsedMs >= BLITZ_TIMER_MS;

  return (
    <div
      data-audience={audience}
      className="min-h-[100dvh] aud-surface safe-top safe-bottom flex flex-col"
    >
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pb-6">
        {/* Clean compact top bar */}
        <header className="flex items-center justify-between pt-2 pb-4 gap-2">
          <button
            type="button"
            onClick={onExit}
            aria-label="Back to home"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl soft-pill-btn"
          >
            <Home className="h-4 w-4" />
          </button>

          <div className="inline-flex items-center gap-2 rounded-full bg-white/85 border border-white px-3 py-1 shadow-sm min-w-0">
            <ExpressiveAvatar avatar={player.emoji} size={24} />
            <span className="truncate text-xs font-extrabold aud-ink-dark">
              {player.name}
            </span>
            <span
              className={cn(
                "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold",
                isBonusRound ? "aud-accent-pill" : "bg-black/5 aud-ink-dark/80"
              )}
            >
              {cardMode === "this_or_that" && allQuestions.length > 1
                ? `${blitzIdx + 1}/${allQuestions.length}`
                : isBonusRound
                ? "2× Bonus"
                : `R${roundIndex + 1}/${totalRounds}`}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {canSkip && (
              <button
                type="button"
                id="skip-question-btn"
                onClick={() => {
                  sound.tap();
                  haptics.light();
                  onSkip(turnToken);
                }}
                aria-label="Swap question without penalty"
                title="Swap question"
                className="inline-flex h-10 items-center gap-1 rounded-2xl soft-pill-btn px-2.5 text-[11px] font-extrabold aud-ink-dark"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Swap</span>
              </button>
            )}
            <SoundToggleButton muted={muted} onToggle={onToggleMute} />
          </div>
        </header>

        {/* HOT SEAT — 1-Tap Auto-Lock */}
        {cardMode === "hot_seat" && question.options && (
          <main className="flex flex-1 flex-col">
            <motion.div
              key={question.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="soft-card rounded-[2rem] p-5 mb-4"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="rounded-full aud-tint-bg px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-wider">
                  {actor.role === "hot_seat"
                    ? "Your Answer"
                    : `Predict ${targetPlayer?.name ?? "Host"}`}
                </span>
                {isBonusRound && (
                  <span className="rounded-full aud-accent-pill px-2.5 py-0.5 text-[10px] font-extrabold">
                    2× PTS
                  </span>
                )}
              </div>
              <h1 className="font-display text-[1.42rem] leading-[1.2] font-bold aud-ink-dark">
                {hotSeatOrMindPrompt}
              </h1>
            </motion.div>

            <div className="flex flex-col gap-2.5">
              {question.options.map((opt, idx) => {
                const selected = lockedChoice === idx;
                return (
                  <motion.button
                    key={idx}
                    type="button"
                    id={`option-${idx}`}
                    whileTap={{ scale: 0.98 }}
                    disabled={lockedChoice !== null}
                    onClick={() => handleHotSeatTap(idx)}
                    className={cn(
                      "flex min-h-[60px] w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left transition-all",
                      selected ? "soft-card-active" : "soft-card hover:bg-white"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold",
                        selected ? "aud-gradient-bg" : "aud-tint-bg"
                      )}
                    >
                      {selected ? <Check className="h-4 w-4" /> : LETTERS[idx]}
                    </span>
                    <span className="text-[15px] font-extrabold leading-snug aud-ink-dark">
                      {opt}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </main>
        )}

        {/* MOST LIKELY TO — 1-Tap Vote (or 2-Step Vote + Predict for 2 players) */}
        {cardMode === "most_likely_to" && (
          <main className="flex flex-1 flex-col">
            {isTwoPlayerML && (
              <div className="mb-3 flex items-center gap-2">
                <div
                  className={cn(
                    "h-2 flex-1 rounded-full transition-colors",
                    mlStep === "vote" ? "aud-gradient-bg" : "bg-emerald-500"
                  )}
                />
                <div
                  className={cn(
                    "h-2 flex-1 rounded-full transition-colors",
                    mlStep === "predict" ? "aud-gradient-bg" : "bg-white/70"
                  )}
                />
              </div>
            )}

            <motion.div
              key={`${question.id}-${isTwoPlayerML ? mlStep : "vote"}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="soft-card rounded-[2rem] p-5 mb-4"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="rounded-full aud-tint-bg px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-wider">
                  {isTwoPlayerML
                    ? mlStep === "vote"
                      ? "1 of 2 · Your Vote"
                      : `2 of 2 · Predict ${partnerPlayer?.name ?? "Partner"}`
                    : "Secret Vote"}
                </span>
                <div className="flex items-center gap-2">
                  {isTwoPlayerML && mlStep === "predict" && (
                    <button
                      type="button"
                      onClick={() => {
                        sound.tap();
                        setMlStep("vote");
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-extrabold aud-text"
                    >
                      <ArrowLeft className="h-3 w-3" /> Back
                    </button>
                  )}
                  {isBonusRound && (
                    <span className="rounded-full aud-accent-pill px-2.5 py-0.5 text-[10px] font-extrabold">
                      2× PTS
                    </span>
                  )}
                </div>
              </div>
              <h1 className="font-display text-[1.42rem] leading-[1.18] font-bold aud-ink-dark">
                {isTwoPlayerML && mlStep === "predict"
                  ? `Who did ${partnerPlayer?.name ?? "they"} vote for?`
                  : question.prompt}
              </h1>
              {isTwoPlayerML && mlStep === "predict" && (
                <p className="mt-2 text-xs font-bold opacity-65 aud-ink-dark leading-snug">
                  {question.prompt}
                </p>
              )}
            </motion.div>

            <div
              className={cn(
                "grid gap-2.5",
                players.length <= 2 ? "grid-cols-1" : "grid-cols-2",
                players.length > 8 && "max-h-[56dvh] overflow-y-auto pr-0.5 pb-2"
              )}
            >
              {players.map((candidate) => {
                const selected = isTwoPlayerML
                  ? mlStep === "vote"
                    ? mlOwnVote === candidate.id
                    : lockedChoice === candidate.id
                  : lockedChoice === candidate.id;
                const isSelf = candidate.id === player.id;
                return (
                  <motion.button
                    key={candidate.id}
                    type="button"
                    id={isTwoPlayerML ? `ml-${mlStep}-${candidate.id}` : `vote-${candidate.id}`}
                    whileTap={{ scale: 0.97 }}
                    disabled={lockedChoice !== null}
                    onClick={() => handleMostLikelyTap(candidate.id)}
                    className={cn(
                      "flex items-center gap-3 rounded-2xl p-3.5 text-left transition-all",
                      players.length <= 2 ? "min-h-[76px]" : "min-h-[66px]",
                      selected ? "soft-card-active" : "soft-card hover:bg-white"
                    )}
                  >
                    <ExpressiveAvatar
                      avatar={candidate.emoji}
                      size={players.length <= 2 ? 48 : 38}
                      reaction={selected ? "excited" : "idle"}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-extrabold aud-ink-dark leading-tight break-words">
                        {candidate.name}
                      </p>
                      {isSelf && (
                        <p className="text-[10px] font-bold uppercase tracking-wider opacity-60">
                          You
                        </p>
                      )}
                    </div>
                    {selected && (
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full aud-gradient-bg">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </motion.button>
                );
              })}
            </div>
          </main>
        )}

        {/* MIND READER — Smooth 2-Step 1-Tap Flow */}
        {cardMode === "mind_reader" && question.options && (
          <main className="flex flex-1 flex-col">
            <div className="mb-3 flex items-center gap-2">
              <div
                className={cn(
                  "h-2 flex-1 rounded-full transition-colors",
                  mrStep === "own" ? "aud-gradient-bg" : "bg-emerald-500"
                )}
              />
              <div
                className={cn(
                  "h-2 flex-1 rounded-full transition-colors",
                  mrStep === "predict" ? "aud-gradient-bg" : "bg-white/70"
                )}
              />
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={`${question.id}-${mrStep}`}
                initial={{ opacity: 0, x: mrStep === "predict" ? 18 : -18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: mrStep === "predict" ? -18 : 18 }}
                transition={{ duration: 0.16 }}
                className="flex flex-col flex-1"
              >
                <div className="soft-card rounded-[2rem] p-5 mb-4">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="rounded-full aud-tint-bg px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-wider">
                      {mrStep === "own"
                        ? "1 of 2 · For Yourself"
                        : `2 of 2 · Guess ${targetPlayer?.name ?? "Target"}`}
                    </span>
                    {mrStep === "predict" && (
                      <button
                        type="button"
                        onClick={() => {
                          sound.tap();
                          setMrStep("own");
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-extrabold aud-text"
                      >
                        <ArrowLeft className="h-3 w-3" /> Back
                      </button>
                    )}
                  </div>
                  <h1 className="font-display text-[1.38rem] leading-[1.2] font-bold aud-ink-dark">
                    {mrStep === "own" ? hotSeatOrMindPrompt : mrPredictPrompt}
                  </h1>
                </div>

                <div className="flex flex-col gap-2.5">
                  {question.options.map((opt, idx) => {
                    const selected =
                      mrStep === "own" ? mrOwn === idx : mrPredict === idx;
                    return (
                      <motion.button
                        key={idx}
                        type="button"
                        id={`mr-${mrStep}-option-${idx}`}
                        whileTap={{ scale: 0.98 }}
                        disabled={lockedChoice !== null}
                        onClick={() => handleMindReaderTap(idx)}
                        className={cn(
                          "flex min-h-[58px] w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left transition-all",
                          selected ? "soft-card-active" : "soft-card hover:bg-white"
                        )}
                      >
                        <span
                          className={cn(
                            "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold",
                            selected ? "aud-gradient-bg" : "aud-tint-bg"
                          )}
                        >
                          {selected ? <Check className="h-4 w-4" /> : LETTERS[idx]}
                        </span>
                        <span className="text-[15px] font-extrabold leading-snug aud-ink-dark">
                          {opt}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </motion.div>
            </AnimatePresence>
          </main>
        )}

        {/* THIS OR THAT BLITZ */}
        {cardMode === "this_or_that" && blitzQuestion && blitzQuestion.options && (
          <main className="flex flex-1 flex-col justify-center pb-6">
            <div className="mb-4">
              <div className="flex items-center justify-between text-xs font-extrabold mb-1.5 aud-ink-dark">
                <span className="inline-flex items-center gap-1">
                  <Timer className="h-3.5 w-3.5" />
                  {isOvertime
                    ? "Overtime — pick fast!"
                    : `${((BLITZ_TIMER_MS - elapsedMs) / 1000).toFixed(1)}s`}
                </span>
                <span className="inline-flex items-center gap-1 aud-text">
                  <Zap className="h-3.5 w-3.5" />
                  {isOvertime ? "+0" : `+${computeBlitzSpeedBonus(elapsedMs)}`}
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-white/80 border border-white shadow-inner">
                <div
                  className={cn(
                    "h-full transition-[width] duration-75 rounded-full",
                    isOvertime
                      ? "bg-rose-500 w-full"
                      : remainingPct < 35
                      ? "bg-amber-400"
                      : "aud-gradient-bg"
                  )}
                  style={{ width: isOvertime ? "100%" : `${remainingPct}%` }}
                />
              </div>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={blitzQuestion.id}
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: -10 }}
                transition={{ duration: 0.14 }}
                className="flex flex-col gap-3"
              >
                <div className="text-center py-2">
                  <h1 className="font-display text-3xl font-bold leading-tight aud-ink-dark">
                    {blitzQuestion.prompt}
                  </h1>
                </div>

                <button
                  type="button"
                  id="blitz-option-0"
                  disabled={blitzLocked}
                  onClick={() => handleBlitzChoice(0)}
                  className="flex min-h-[128px] w-full flex-col items-center justify-center rounded-[2rem] soft-cta p-5 text-center disabled:opacity-75"
                >
                  <span className="font-display text-2xl font-bold leading-snug">
                    {blitzQuestion.options[0]}
                  </span>
                </button>

                <div className="flex items-center justify-center gap-3">
                  <div className="h-px flex-1 bg-black/10" />
                  <span className="font-display text-xs font-bold uppercase tracking-widest opacity-55">
                    or
                  </span>
                  <div className="h-px flex-1 bg-black/10" />
                </div>

                <button
                  type="button"
                  id="blitz-option-1"
                  disabled={blitzLocked}
                  onClick={() => handleBlitzChoice(1)}
                  className="flex min-h-[128px] w-full flex-col items-center justify-center rounded-[2rem] aud-curtain text-white p-5 text-center shadow-[0_5px_0_rgba(18,12,30,0.65),0_12px_26px_-8px_rgba(18,12,30,0.4)] active:translate-y-[3px] transition-transform disabled:opacity-75"
                >
                  <span className="font-display text-2xl font-bold leading-snug">
                    {blitzQuestion.options[1]}
                  </span>
                </button>
              </motion.div>
            </AnimatePresence>
          </main>
        )}
      </div>
    </div>
  );
}
