import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import confetti from "canvas-confetti";
import {
  ArrowRight,
  Check,
  Eye,
  Home,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";
import type {
  Audience,
  GameMode,
  Player,
  RoundResult,
} from "@/game/types";
import { SoundToggleButton } from "@/components/game/SoundToggleButton";
import { sound } from "@/lib/sound";
import { cn } from "@/lib/utils";

interface RoundRevealViewProps {
  audience: Audience;
  mode: GameMode;
  players: Player[];
  phase: "ROUND_READY" | "ROUND_REVEAL";
  roundIndex: number;
  totalRounds: number;
  turnToken: number;
  result: RoundResult | null;
  muted: boolean;
  onToggleMute: () => void;
  onReveal: (turnToken: number) => void;
  onAdvance: (turnToken: number) => void;
  onExit: () => void;
}

function fireConfetti(audience: Audience) {
  const palettes: Record<Audience, string[]> = {
    couples: ["#D64226", "#F4A261", "#FFD6C4", "#161925"],
    friends: ["#1958E6", "#E08A0A", "#93C5FD", "#161925"],
    family: ["#147A5E", "#E08A0A", "#A7F3D0", "#D64226"],
  };
  try {
    void confetti({
      particleCount: 85,
      spread: 68,
      origin: { y: 0.58 },
      colors: palettes[audience],
      disableForReducedMotion: true,
    });
  } catch {
    // ignore in non-canvas environments
  }
}

export function RoundRevealView({
  audience,
  mode,
  players,
  phase,
  roundIndex,
  totalRounds,
  turnToken,
  result,
  muted,
  onToggleMute,
  onReveal,
  onAdvance,
  onExit,
}: RoundRevealViewProps) {
  const [countdown, setCountdown] = useState<number | null>(null);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  };

  useEffect(() => {
    clearTimers();
    setCountdown(null);
    return clearTimers;
  }, [turnToken]);

  useEffect(() => {
    if (phase !== "ROUND_REVEAL" || !result) return;
    let isCelebration = false;
    if (result.kind === "hot_seat") {
      isCelebration = result.guesses.some((g) => g.correct);
    } else if (result.kind === "most_likely_to") {
      isCelebration = !result.isTotalChaos;
    } else if (result.kind === "mind_reader") {
      isCelebration = result.entries.some((e) => e.correct);
    } else if (result.kind === "this_or_that") {
      isCelebration = result.prompts.some((p) => p.optionAVoters.length >= 2 || p.optionBVoters.length >= 2);
    }

    sound.reveal(isCelebration);
    if (isCelebration) {
      fireConfetti(audience);
    }
  }, [phase, result, audience]);

  const startCountdownReveal = () => {
    if (countdown !== null) return;
    clearTimers();
    sound.drumroll();
    setCountdown(3);
    timersRef.current = [
      window.setTimeout(() => {
        sound.tick(false);
        setCountdown(2);
      }, 360),
      window.setTimeout(() => {
        sound.tick(true);
        setCountdown(1);
      }, 720),
      window.setTimeout(() => {
        setCountdown(null);
        onReveal(turnToken);
      }, 1080),
    ];
  };

  const getPlayer = (id: string) => players.find((p) => p.id === id);
  const isFinalRound =
    mode === "this_or_that" || roundIndex + 1 >= totalRounds;

  // ROUND_READY suspense gate
  if (phase === "ROUND_READY") {
    return (
      <div
        data-audience={audience}
        className="min-h-[100dvh] bg-curtain text-curtain-foreground safe-top safe-bottom flex flex-col"
      >
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 py-3">
          <header className="flex items-center justify-between">
            <button
              type="button"
              onClick={onExit}
              aria-label="Back to home"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border-2 border-white/20 bg-white/10 text-curtain-foreground hover:bg-white/20"
            >
              <Home className="h-4 w-4" />
            </button>
            <span className="rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-bold">
              {mode === "this_or_that"
                ? "All sprints locked!"
                : `Round ${roundIndex + 1} of ${totalRounds} · All locked!`}
            </span>
            <SoundToggleButton muted={muted} onToggle={onToggleMute} variant="dark" />
          </header>

          <main className="flex flex-1 flex-col items-center justify-center text-center">
            {countdown !== null ? (
              <motion.div
                key={countdown}
                initial={{ scale: 0.45, opacity: 0 }}
                animate={{ scale: 1.1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 320, damping: 16 }}
                className="flex h-36 w-36 items-center justify-center rounded-full bg-marigold text-marigold-foreground shadow-2xl"
              >
                <span className="font-display text-7xl font-extrabold leading-none">
                  {countdown}
                </span>
              </motion.div>
            ) : (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="max-w-xs"
              >
                <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-3xl bg-marigold text-marigold-foreground shadow-lg">
                  <Sparkles className="h-10 w-10" />
                </div>
                <h1 className="font-display text-4xl font-extrabold tracking-tight leading-[1.06] mb-3">
                  Everyone look at the screen!
                </h1>
                <p className="text-sm font-medium text-curtain-foreground/75">
                  Every secret answer is sealed. Gather around and brace yourselves for the reveal.
                </p>
              </motion.div>
            )}
          </main>

          <footer className="pb-2 space-y-2">
            <button
              type="button"
              id="reveal-round-btn"
              disabled={countdown !== null}
              onClick={startCountdownReveal}
              className="flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-marigold text-marigold-foreground btn-tactile-dark font-display text-xl font-extrabold disabled:opacity-60"
            >
              <Eye className="h-5 w-5" />
              {countdown !== null ? "Revealing..." : "3… 2… 1… Reveal!"}
            </button>
            {countdown === null && (
              <button
                type="button"
                id="reveal-instant-btn"
                onClick={() => onReveal(turnToken)}
                className="w-full py-2 text-xs font-bold text-curtain-foreground/65 hover:text-curtain-foreground"
              >
                Skip countdown &amp; reveal now
              </button>
            )}
          </footer>
        </div>
      </div>
    );
  }

  if (!result) return null;

  return (
    <div
      data-audience={audience}
      className="min-h-[100dvh] bg-paper text-foreground safe-top flex flex-col"
    >
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pb-28">
        <header className="flex items-center justify-between pt-2 pb-4">
          <button
            type="button"
            onClick={onExit}
            aria-label="Back to home"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border-2 border-border bg-card text-foreground hover:bg-secondary"
          >
            <Home className="h-4 w-4" />
          </button>
          <span className="rounded-full aud-tint-bg px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider">
            {mode === "this_or_that"
              ? "Grand Blitz Reveal"
              : `Round ${roundIndex + 1} of ${totalRounds} Reveal`}
          </span>
          <SoundToggleButton muted={muted} onToggle={onToggleMute} />
        </header>

        {/* HOT SEAT REVEAL */}
        {result.kind === "hot_seat" && (() => {
          const host = getPlayer(result.hotSeatPlayerId);
          const options = result.question.options ?? [];
          const secretText = options[result.secretOptionIndex];
          return (
            <motion.main
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col gap-3.5"
            >
              <div className="rounded-3xl bg-curtain text-curtain-foreground p-5 border-2 border-foreground shadow-[0_4px_0_hsl(228_30%_6%)]">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-marigold mb-1.5">
                  {host?.emoji} {host?.name}&apos;s Secret Answer
                </p>
                <p className="text-xs font-medium text-curtain-foreground/75 mb-3 leading-snug">
                  {result.question.prompt.replaceAll("{player}", host?.name ?? "them")}
                </p>
                <motion.div
                  initial={{ scale: 0.9, rotateX: 35 }}
                  animate={{ scale: 1, rotateX: 0 }}
                  transition={{ type: "spring", stiffness: 240, damping: 18, delay: 0.1 }}
                  className="rounded-2xl bg-marigold text-marigold-foreground px-4 py-3.5"
                >
                  <p className="font-display text-xl font-extrabold leading-tight">
                    &ldquo;{secretText}&rdquo;
                  </p>
                </motion.div>
                {result.hotSeatPointsEarned > 0 && (
                  <p className="mt-2.5 text-xs font-extrabold text-marigold">
                    {host?.name} earned +{result.hotSeatPointsEarned} pts
                    {result.isMysteryWildcard ? " (Mystery Wildcard!)" : ""}
                  </p>
                )}
              </div>

              <div className="rounded-2xl border-2 aud-soft-border aud-tint-bg px-4 py-3">
                <p className="text-sm font-extrabold leading-snug">{result.commentary}</p>
              </div>

              <div className="card-tactile rounded-3xl p-4 space-y-2.5">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
                  Who read {host?.name}&apos;s mind?
                </h2>
                {result.guesses.map((g, idx) => {
                  const gp = getPlayer(g.playerId);
                  return (
                    <motion.div
                      key={g.playerId}
                      initial={{ opacity: 0, x: -12 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.15 + idx * 0.08 }}
                      className={cn(
                        "flex items-center gap-3 rounded-2xl border-2 p-3",
                        g.correct
                          ? "border-success bg-success-light"
                          : "border-border bg-background"
                      )}
                    >
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg text-white"
                        style={{ backgroundColor: gp?.color }}
                      >
                        {gp?.emoji}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-extrabold truncate">{gp?.name}</p>
                        <p className="text-xs font-semibold text-foreground/75 truncate">
                          Guessed: {options[g.optionIndex]}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-extrabold shrink-0",
                          g.correct
                            ? "bg-success text-success-foreground"
                            : "bg-secondary text-muted-foreground"
                        )}
                      >
                        {g.correct ? (
                          <>
                            <Check className="h-3 w-3" />+{g.pointsEarned}
                          </>
                        ) : (
                          <>
                            <X className="h-3 w-3" />0
                          </>
                        )}
                      </span>
                    </motion.div>
                  );
                })}
              </div>
            </motion.main>
          );
        })()}

        {/* MOST LIKELY TO REVEAL */}
        {result.kind === "most_likely_to" && (
          <motion.main
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col gap-3.5"
          >
            <div className="card-tactile rounded-3xl p-5">
              <span className="rounded-full aud-tint-bg px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider">
                {result.isTotalChaos
                  ? "Courtroom Anarchy"
                  : result.isUnanimous
                  ? "Unanimous Verdict"
                  : result.isTie
                  ? "Deadlock Tie"
                  : "Majority Verdict"}
              </span>
              <h1 className="font-display text-xl font-extrabold leading-snug mt-2.5">
                {result.question.prompt}
              </h1>
            </div>

            <div className="rounded-2xl border-2 border-marigold bg-marigold-light px-4 py-3">
              <p className="text-sm font-extrabold leading-snug text-foreground">
                {result.commentary}
              </p>
            </div>

            <div className="card-tactile rounded-3xl p-4 space-y-3">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
                Vote Breakdown
              </h2>
              {result.tally.map((entry, idx) => {
                const candidate = getPlayer(entry.playerId);
                const pct =
                  players.length > 0
                    ? Math.round((entry.votes / players.length) * 100)
                    : 0;
                return (
                  <div key={entry.playerId} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm text-white"
                          style={{ backgroundColor: candidate?.color }}
                        >
                          {candidate?.emoji}
                        </span>
                        <span className="truncate text-sm font-extrabold">
                          {candidate?.name}
                        </span>
                        {entry.isWinner && (
                          <span className="rounded-md bg-marigold px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-marigold-foreground shrink-0">
                            {result.isTie ? "Tied" : "Winner"}
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-extrabold text-foreground shrink-0">
                        {entry.votes} {entry.votes === 1 ? "vote" : "votes"}
                      </span>
                    </div>

                    <div className="h-3.5 w-full overflow-hidden rounded-full bg-secondary border border-border">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{
                          duration: 0.45,
                          delay: 0.1 + idx * 0.08,
                          ease: "easeOut",
                        }}
                        className="h-full rounded-full"
                        style={{
                          backgroundColor: entry.isWinner
                            ? candidate?.color ?? "hsl(var(--aud-ink))"
                            : "hsl(228 14% 62%)",
                        }}
                      />
                    </div>

                    {entry.voters.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {entry.voters.map((vid) => {
                          const vp = getPlayer(vid);
                          const delta = result.scoreDeltas[vid] ?? 0;
                          return (
                            <span
                              key={vid}
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold border",
                                delta > 0
                                  ? "border-success/40 bg-success-light text-foreground"
                                  : "border-border bg-background text-muted-foreground"
                              )}
                            >
                              {vp?.emoji} {vp?.name}
                              {delta > 0 && <strong className="text-success">+{delta}</strong>}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </motion.main>
        )}

        {/* MIND READER REVEAL */}
        {result.kind === "mind_reader" && (() => {
          const options = result.question.options ?? [];
          return (
            <motion.main
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col gap-3.5"
            >
              <div className="card-tactile rounded-3xl p-5">
                <h1 className="font-display text-lg font-extrabold leading-snug">
                  {result.question.prompt}
                </h1>
              </div>

              <div className="rounded-2xl border-2 aud-soft-border aud-tint-bg px-4 py-3">
                <p className="text-sm font-extrabold leading-snug">{result.commentary}</p>
              </div>

              <div className="space-y-2.5">
                {result.entries.map((entry, idx) => {
                  const predictor = getPlayer(entry.playerId);
                  const target = getPlayer(entry.targetPlayerId);
                  return (
                    <motion.div
                      key={entry.playerId}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.12 + idx * 0.1 }}
                      className={cn(
                        "rounded-3xl border-2 p-4 shadow-[0_3px_0_hsl(32_22%_83%)]",
                        entry.twinTelepathy
                          ? "border-success bg-success-light"
                          : entry.correct
                          ? "aud-border bg-card"
                          : "border-border bg-card"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <p className="text-xs font-extrabold truncate">
                          {predictor?.emoji} {predictor?.name} → {target?.emoji}{" "}
                          {target?.name}
                        </p>
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 text-xs font-extrabold shrink-0",
                            entry.twinTelepathy
                              ? "bg-success text-success-foreground"
                              : entry.correct
                              ? "aud-bg"
                              : "bg-secondary text-muted-foreground"
                          )}
                        >
                          {entry.twinTelepathy
                            ? `TWIN +${entry.pointsEarned}`
                            : entry.correct
                            ? `HIT +${entry.pointsEarned}`
                            : "Missed"}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-foreground/80">
                        Predicted: <strong>{options[entry.predictedOptionIndex]}</strong>
                      </p>
                      <p className="text-xs font-semibold text-foreground/80 mt-0.5">
                        {target?.name} actually picked:{" "}
                        <strong>{options[entry.targetActualOptionIndex]}</strong>
                      </p>
                    </motion.div>
                  );
                })}
              </div>
            </motion.main>
          );
        })()}

        {/* THIS OR THAT BLITZ REVEAL */}
        {result.kind === "this_or_that" && (
          <motion.main
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col gap-3.5"
          >
            <div className="rounded-2xl border-2 aud-soft-border aud-tint-bg px-4 py-3">
              <p className="text-sm font-extrabold leading-snug">{result.commentary}</p>
            </div>

            <div className="space-y-2.5">
              {result.prompts.map((item, idx) => {
                const aCount = item.optionAVoters.length;
                const bCount = item.optionBVoters.length;
                const total = Math.max(1, aCount + bCount);
                const aPct = Math.round((aCount / total) * 100);
                return (
                  <motion.div
                    key={item.question.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    className="card-tactile-flat rounded-2xl p-3.5"
                  >
                    <p className="text-xs font-extrabold text-foreground mb-2">
                      {idx + 1}. {item.question.prompt}
                    </p>
                    <div className="flex justify-between text-[11px] font-bold mb-1 gap-2">
                      <span className="truncate aud-text-deep">
                        {item.question.options?.[0]} ({aCount})
                      </span>
                      <span className="truncate text-foreground">
                        ({bCount}) {item.question.options?.[1]}
                      </span>
                    </div>
                    <div className="flex h-3 w-full overflow-hidden rounded-full bg-foreground">
                      <div
                        className="h-full aud-bg transition-all duration-500"
                        style={{ width: `${aPct}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex justify-between text-[11px]">
                      <span>
                        {item.optionAVoters.map((id) => getPlayer(id)?.emoji).join(" ")}
                      </span>
                      <span>
                        {item.optionBVoters.map((id) => getPlayer(id)?.emoji).join(" ")}
                      </span>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </motion.main>
        )}
      </div>

      {/* Bottom Advance Bar */}
      <div className="fixed bottom-0 inset-x-0 z-20 border-t border-border/80 bg-background/95 backdrop-blur-sm safe-bottom">
        <div className="mx-auto max-w-md px-4 pt-3">
          <button
            type="button"
            id="next-round-btn"
            onClick={() => {
              sound.tap();
              onAdvance(turnToken);
            }}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl aud-bg btn-tactile font-display text-lg font-extrabold"
          >
            {isFinalRound ? (
              <>
                <Trophy className="h-5 w-5" />
                See Final Leaderboard
              </>
            ) : (
              <>
                Next Round ({roundIndex + 2} of {totalRounds})
                <ArrowRight className="h-5 w-5" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
