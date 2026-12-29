import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, Check, Home, Lock, Timer, Zap } from "lucide-react";
import {
  BLITZ_TIMER_MS,
  computeBlitzSpeedBonus,
  formatQuestionPrompt,
} from "@/game/engine";
import type {
  Audience,
  BlitzPick,
  GameMode,
  GameQuestion,
  Player,
  TurnActor,
  TurnSubmission,
} from "@/game/types";
import { SoundToggleButton } from "@/components/game/SoundToggleButton";
import { sound } from "@/lib/sound";
import { cn } from "@/lib/utils";

interface ActiveTurnViewProps {
  audience: Audience;
  mode: GameMode;
  actor: TurnActor;
  player: Player;
  players: Player[];
  targetPlayer?: Player;
  question: GameQuestion;
  allQuestions: GameQuestion[];
  roundIndex: number;
  totalRounds: number;
  turnToken: number;
  muted: boolean;
  onToggleMute: () => void;
  onSubmit: (turnToken: number, submission: TurnSubmission) => void;
  onExit: () => void;
}

const OPTION_LETTERS = ["A", "B", "C", "D"];

export function ActiveTurnView({
  audience,
  mode,
  actor,
  player,
  players,
  targetPlayer,
  question,
  allQuestions,
  roundIndex,
  totalRounds,
  turnToken,
  muted,
  onToggleMute,
  onSubmit,
  onExit,
}: ActiveTurnViewProps) {
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);

  // Mind Reader 2-substep state inside the single private handoff
  const [mrStep, setMrStep] = useState<"own" | "predict">("own");
  const [mrOwn, setMrOwn] = useState<number | null>(null);
  const [mrPredict, setMrPredict] = useState<number | null>(null);

  // Blitz rapid sprint state
  const [blitzIdx, setBlitzIdx] = useState(0);
  const [blitzPicks, setBlitzPicks] = useState<BlitzPick[]>([]);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [blitzLocked, setBlitzLocked] = useState(false);
  const promptStartedAtRef = useRef<number>(Date.now());
  const lastTickSecRef = useRef<number | null>(null);
  const blitzTimeoutRef = useRef<number | null>(null);

  // Reset local selections cleanly on every new turnToken
  useEffect(() => {
    if (blitzTimeoutRef.current !== null) {
      window.clearTimeout(blitzTimeoutRef.current);
      blitzTimeoutRef.current = null;
    }
    setSelectedOption(null);
    setSelectedTargetId(null);
    setMrStep("own");
    setMrOwn(null);
    setMrPredict(null);
    setBlitzIdx(0);
    setBlitzPicks([]);
    setElapsedMs(0);
    setBlitzLocked(false);
    promptStartedAtRef.current = Date.now();
    lastTickSecRef.current = null;
    return () => {
      if (blitzTimeoutRef.current !== null) {
        window.clearTimeout(blitzTimeoutRef.current);
        blitzTimeoutRef.current = null;
      }
    };
  }, [turnToken]);

  // Blitz countdown timer (8s per prompt -> Overtime keeps play unblocked with 0 speed bonus)
  useEffect(() => {
    if (mode !== "this_or_that") return;
    promptStartedAtRef.current = Date.now();
    lastTickSecRef.current = null;
    setElapsedMs(0);

    const interval = window.setInterval(() => {
      const elapsed = Date.now() - promptStartedAtRef.current;
      setElapsedMs(elapsed);

      const remainingSec = Math.ceil((BLITZ_TIMER_MS - elapsed) / 1000);
      if (remainingSec <= 3 && remainingSec >= 1 && lastTickSecRef.current !== remainingSec) {
        lastTickSecRef.current = remainingSec;
        sound.tick(remainingSec === 1);
      }
    }, 60);

    return () => window.clearInterval(interval);
  }, [mode, blitzIdx, turnToken]);

  const handleBlitzChoice = (optionIndex: 0 | 1) => {
    if (blitzLocked) return;
    const currentQ = allQuestions[blitzIdx];
    if (!currentQ) return;

    setBlitzLocked(true);
    const elapsed = Math.max(0, Date.now() - promptStartedAtRef.current);
    const speedBonus = computeBlitzSpeedBonus(elapsed);
    sound.blitzPick(blitzIdx);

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
      onSubmit(turnToken, { kind: "this_or_that", picks: nextPicks });
      return;
    }

    // 320ms throttle avoids accidental double-tap skipping the next rapid card
    blitzTimeoutRef.current = window.setTimeout(() => {
      blitzTimeoutRef.current = null;
      setBlitzIdx((i) => i + 1);
      setBlitzLocked(false);
    }, 320);
  };

  const canLockStandard =
    (mode === "hot_seat" && selectedOption !== null) ||
    (mode === "most_likely_to" && selectedTargetId !== null) ||
    (mode === "mind_reader" && mrStep === "predict" && mrOwn !== null && mrPredict !== null);

  const handleLockStandard = () => {
    if (mode === "hot_seat" && selectedOption !== null) {
      sound.lockIn();
      onSubmit(turnToken, { kind: "hot_seat", optionIndex: selectedOption });
    } else if (mode === "most_likely_to" && selectedTargetId !== null) {
      sound.lockIn();
      onSubmit(turnToken, { kind: "most_likely_to", targetPlayerId: selectedTargetId });
    } else if (
      mode === "mind_reader" &&
      mrOwn !== null &&
      mrPredict !== null &&
      actor.targetPlayerId
    ) {
      sound.lockIn();
      onSubmit(turnToken, {
        kind: "mind_reader",
        ownOptionIndex: mrOwn,
        targetPlayerId: actor.targetPlayerId,
        predictedOptionIndex: mrPredict,
      });
    }
  };

  const promptText = formatQuestionPrompt(question, actor.role, targetPlayer?.name);
  const blitzQuestion = allQuestions[blitzIdx];
  const remainingPct = Math.max(0, 100 - (elapsedMs / BLITZ_TIMER_MS) * 100);
  const isOvertime = elapsedMs >= BLITZ_TIMER_MS;

  return (
    <div
      data-audience={audience}
      className="min-h-[100dvh] bg-paper text-foreground safe-top flex flex-col"
    >
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pb-28">
        {/* Top bar */}
        <header className="flex items-center justify-between pt-2 pb-4 gap-2">
          <button
            type="button"
            onClick={onExit}
            aria-label="Back to home"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-border bg-card text-foreground hover:bg-secondary"
          >
            <Home className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-2 rounded-full border-2 border-border bg-card px-3 py-1 min-w-0">
            <span
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs text-white"
              style={{ backgroundColor: player.color }}
            >
              {player.emoji}
            </span>
            <span className="truncate text-xs font-extrabold">{player.name}</span>
            <span className="text-[11px] font-bold text-muted-foreground shrink-0">
              {mode === "this_or_that"
                ? `${blitzIdx + 1}/${allQuestions.length}`
                : `R${roundIndex + 1}/${totalRounds}`}
            </span>
          </div>

          <SoundToggleButton muted={muted} onToggle={onToggleMute} />
        </header>

        {/* MODE 1: HOT SEAT */}
        {mode === "hot_seat" && question.options && (
          <main className="flex flex-1 flex-col">
            <div className="card-tactile rounded-3xl p-5 mb-4">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="rounded-full aud-tint-bg px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider">
                  {actor.role === "hot_seat"
                    ? "You're in the Hot Seat"
                    : `Read ${targetPlayer?.name ?? "Host"}`}
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {question.spiceTag}
                </span>
              </div>
              <h1 className="font-display text-[1.4rem] leading-[1.18] font-bold text-foreground">
                {promptText}
              </h1>
            </div>

            <div className="flex flex-col gap-2.5">
              {question.options.map((opt, idx) => {
                const selected = selectedOption === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    id={`option-${idx}`}
                    onClick={() => {
                      sound.tap();
                      setSelectedOption(idx);
                    }}
                    className={cn(
                      "flex min-h-[58px] w-full items-center gap-3 rounded-2xl border-2 px-3.5 py-3 text-left transition-all",
                      selected
                        ? "aud-border aud-tint-bg shadow-[0_3px_0_hsl(var(--aud-ink))]"
                        : "border-border bg-card shadow-[0_3px_0_hsl(32_22%_83%)] hover:border-foreground/30"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold",
                        selected ? "aud-bg" : "bg-secondary text-foreground"
                      )}
                    >
                      {selected ? <Check className="h-4 w-4" /> : OPTION_LETTERS[idx]}
                    </span>
                    <span className="text-sm font-bold leading-snug text-foreground">
                      {opt}
                    </span>
                  </button>
                );
              })}
            </div>
          </main>
        )}

        {/* MODE 2: WHO'S MOST LIKELY TO */}
        {mode === "most_likely_to" && (
          <main className="flex flex-1 flex-col">
            <div className="card-tactile rounded-3xl p-5 mb-4">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="rounded-full aud-tint-bg px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider">
                  Secret Vote
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {question.spiceTag}
                </span>
              </div>
              <h1 className="font-display text-[1.4rem] leading-[1.18] font-bold text-foreground">
                {question.prompt}
              </h1>
            </div>

            <div
              className={cn(
                "grid gap-2.5",
                players.length <= 2 ? "grid-cols-1" : "grid-cols-2",
                players.length > 8 && "max-h-[48dvh] overflow-y-auto pr-1 pb-2"
              )}
            >
              {players.map((candidate) => {
                const selected = selectedTargetId === candidate.id;
                const isSelf = candidate.id === player.id;
                return (
                  <button
                    key={candidate.id}
                    type="button"
                    id={`vote-${candidate.id}`}
                    onClick={() => {
                      sound.tap();
                      setSelectedTargetId(candidate.id);
                    }}
                    className={cn(
                      "flex items-center gap-3 rounded-2xl border-2 p-3 text-left transition-all",
                      players.length <= 2 ? "min-h-[72px]" : "min-h-[60px]",
                      selected
                        ? "aud-border aud-tint-bg shadow-[0_3px_0_hsl(var(--aud-ink))]"
                        : "border-border bg-card shadow-[0_3px_0_hsl(32_22%_83%)] hover:border-foreground/30"
                    )}
                  >
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xl text-white shadow-sm"
                      style={{ backgroundColor: candidate.color }}
                    >
                      {candidate.emoji}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-extrabold text-foreground">
                        {candidate.name}
                      </p>
                      {isSelf && (
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                          You (self-vote)
                        </p>
                      )}
                    </div>
                    {selected && (
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full aud-bg">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </main>
        )}

        {/* MODE 3: MIND READER (2-substep single pass) */}
        {mode === "mind_reader" && question.options && (
          <main className="flex flex-1 flex-col">
            <div className="mb-3 flex items-center gap-2">
              <div
                className={cn(
                  "h-2 flex-1 rounded-full",
                  mrStep === "own" ? "aud-bg" : "bg-success"
                )}
              />
              <div
                className={cn(
                  "h-2 flex-1 rounded-full",
                  mrStep === "predict" ? "aud-bg" : "bg-secondary"
                )}
              />
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={mrStep}
                initial={{ opacity: 0, x: mrStep === "predict" ? 20 : -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: mrStep === "predict" ? -20 : 20 }}
                transition={{ duration: 0.18 }}
              >
                <div className="card-tactile rounded-3xl p-5 mb-4">
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="rounded-full aud-tint-bg px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider">
                      {mrStep === "own"
                        ? "Step 1 · Your Own Pick"
                        : `Step 2 · Predict ${targetPlayer?.name ?? "Target"}`}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      {question.spiceTag}
                    </span>
                  </div>
                  <h1 className="font-display text-[1.32rem] leading-[1.2] font-bold text-foreground">
                    {question.prompt}
                  </h1>
                  {mrStep === "predict" && targetPlayer && (
                    <p className="mt-2 text-xs font-bold aud-text-deep">
                      What did {targetPlayer.emoji} {targetPlayer.name} pick for themselves?
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-2.5">
                  {question.options.map((opt, idx) => {
                    const selected =
                      mrStep === "own" ? mrOwn === idx : mrPredict === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        id={`mr-${mrStep}-option-${idx}`}
                        onClick={() => {
                          sound.tap();
                          if (mrStep === "own") {
                            setMrOwn(idx);
                          } else {
                            setMrPredict(idx);
                          }
                        }}
                        className={cn(
                          "flex min-h-[56px] w-full items-center gap-3 rounded-2xl border-2 px-3.5 py-3 text-left transition-all",
                          selected
                            ? "aud-border aud-tint-bg shadow-[0_3px_0_hsl(var(--aud-ink))]"
                            : "border-border bg-card shadow-[0_3px_0_hsl(32_22%_83%)] hover:border-foreground/30"
                        )}
                      >
                        <span
                          className={cn(
                            "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold",
                            selected ? "aud-bg" : "bg-secondary text-foreground"
                          )}
                        >
                          {selected ? <Check className="h-4 w-4" /> : OPTION_LETTERS[idx]}
                        </span>
                        <span className="text-sm font-bold leading-snug text-foreground">
                          {opt}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            </AnimatePresence>
          </main>
        )}

        {/* MODE 4: THIS OR THAT BLITZ */}
        {mode === "this_or_that" && blitzQuestion && blitzQuestion.options && (
          <main className="flex flex-1 flex-col justify-between py-2">
            <div>
              {/* Countdown bar */}
              <div className="mb-4">
                <div className="flex items-center justify-between text-[11px] font-extrabold mb-1.5">
                  <span className="inline-flex items-center gap-1 text-foreground">
                    <Timer className="h-3.5 w-3.5" />
                    {isOvertime ? "Overtime — tap your gut pick!" : `${((BLITZ_TIMER_MS - elapsedMs) / 1000).toFixed(1)}s`}
                  </span>
                  <span className="inline-flex items-center gap-1 aud-text-deep">
                    <Zap className="h-3 w-3" />
                    {isOvertime ? "+0 speed" : `+${computeBlitzSpeedBonus(elapsedMs)} speed`}
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-secondary border border-border">
                  <div
                    className={cn(
                      "h-full transition-[width] duration-75",
                      isOvertime
                        ? "bg-destructive w-full"
                        : remainingPct < 35
                        ? "bg-marigold"
                        : "aud-bg"
                    )}
                    style={{ width: isOvertime ? "100%" : `${remainingPct}%` }}
                  />
                </div>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={blitzQuestion.id}
                  initial={{ opacity: 0, scale: 0.96, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: -12 }}
                  transition={{ duration: 0.16 }}
                  className="flex flex-col gap-3"
                >
                  <div className="text-center py-2">
                    <span className="rounded-full aud-tint-bg px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider">
                      {blitzQuestion.spiceTag}
                    </span>
                    <h1 className="font-display text-3xl font-extrabold leading-tight tracking-tight mt-3">
                      {blitzQuestion.prompt}
                    </h1>
                  </div>

                  <button
                    type="button"
                    id="blitz-option-0"
                    disabled={blitzLocked}
                    onClick={() => handleBlitzChoice(0)}
                    className="flex min-h-[126px] w-full flex-col items-center justify-center rounded-3xl border-2 aud-border aud-bg p-5 text-center shadow-[0_5px_0_hsl(var(--aud-lip))] active:translate-y-[3px] active:shadow-[0_2px_0_hsl(var(--aud-lip))] transition-transform disabled:opacity-70"
                  >
                    <span className="text-[11px] font-extrabold uppercase tracking-[0.14em] opacity-80 mb-1.5">
                      Option A
                    </span>
                    <span className="font-display text-xl font-extrabold leading-snug">
                      {blitzQuestion.options[0]}
                    </span>
                  </button>

                  <div className="flex items-center justify-center gap-3">
                    <div className="h-px flex-1 bg-border" />
                    <span className="font-display text-xs font-extrabold uppercase tracking-widest text-muted-foreground">
                      or
                    </span>
                    <div className="h-px flex-1 bg-border" />
                  </div>

                  <button
                    type="button"
                    id="blitz-option-1"
                    disabled={blitzLocked}
                    onClick={() => handleBlitzChoice(1)}
                    className="flex min-h-[126px] w-full flex-col items-center justify-center rounded-3xl border-2 border-foreground bg-foreground text-background p-5 text-center shadow-[0_5px_0_hsl(228_30%_6%)] active:translate-y-[3px] active:shadow-[0_2px_0_hsl(228_30%_6%)] transition-transform disabled:opacity-70"
                  >
                    <span className="text-[11px] font-extrabold uppercase tracking-[0.14em] opacity-75 mb-1.5">
                      Option B
                    </span>
                    <span className="font-display text-xl font-extrabold leading-snug">
                      {blitzQuestion.options[1]}
                    </span>
                  </button>
                </motion.div>
              </AnimatePresence>
            </div>
          </main>
        )}
      </div>

      {/* Bottom Lock Bar for untimed modes */}
      {mode !== "this_or_that" && (
        <div className="fixed bottom-0 inset-x-0 z-20 border-t border-border/80 bg-background/95 backdrop-blur-sm safe-bottom">
          <div className="mx-auto max-w-md px-4 pt-3 flex gap-2.5">
            {mode === "mind_reader" && mrStep === "predict" && (
              <button
                type="button"
                onClick={() => {
                  sound.tap();
                  setMrStep("own");
                }}
                aria-label="Back to your answer"
                className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-border bg-card btn-tactile-neutral"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            )}

            {mode === "mind_reader" && mrStep === "own" ? (
              <button
                type="button"
                id="mr-next-btn"
                disabled={mrOwn === null}
                onClick={() => {
                  sound.tap();
                  setMrStep("predict");
                }}
                className="flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl aud-bg btn-tactile font-display text-lg font-extrabold disabled:opacity-40"
              >
                Next: Predict {targetPlayer?.name ?? "Target"}
              </button>
            ) : (
              <button
                type="button"
                id="lock-turn-btn"
                disabled={!canLockStandard}
                onClick={handleLockStandard}
                className="flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl aud-bg btn-tactile font-display text-lg font-extrabold disabled:opacity-40"
              >
                <Lock className="h-5 w-5" />
                Lock In &amp; Hide
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
