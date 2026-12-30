import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import confetti from "canvas-confetti";
import { ArrowRight, Check, Home, Sparkles, Trophy, X } from "lucide-react";
import { APP_BRAND } from "@/config/brand";
import type {
  Audience,
  PlayableCardMode,
  Player,
  RoundResult,
} from "@/game/types";
import {
  ExpressiveAvatar,
  getAvatarEmojiFallback,
} from "@/components/game/illustrations";
import { SoundToggleButton } from "@/components/game/SoundToggleButton";
import { haptics } from "@/platform/haptics";
import { sound } from "@/lib/sound";
import { cn } from "@/lib/utils";

interface RoundRevealViewProps {
  audience: Audience;
  cardMode: PlayableCardMode;
  players: Player[];
  phase: "ROUND_READY" | "ROUND_REVEAL";
  roundIndex: number;
  totalRounds: number;
  isBonusRound: boolean;
  nextIsBonusRound?: boolean;
  isSprintMode?: boolean;
  turnToken: number;
  result: RoundResult | null;
  muted: boolean;
  onToggleMute: () => void;
  onReveal: (turnToken: number) => void;
  onAdvance: (turnToken: number) => void;
  onExit: () => void;
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

function fireConfetti(audience: Audience) {
  if (prefersReducedMotion()) return;
  const palettes: Record<Audience, string[]> = {
    couples: ["#FF8B73", "#EC4880", "#C084FC", "#FDE047"],
    friends: ["#7C3AED", "#2563EB", "#38BDF8", "#FDE047"],
    family: ["#10B981", "#14B8A6", "#FDE047", "#FB7185"],
  };
  try {
    void confetti({
      particleCount: 80,
      spread: 70,
      origin: { y: 0.56 },
      colors: palettes[audience],
      disableForReducedMotion: true,
    });
  } catch {
    // ignore in environments without canvas
  }
}

export function RoundRevealView({
  audience,
  cardMode,
  players,
  phase,
  roundIndex,
  totalRounds,
  isBonusRound,
  nextIsBonusRound = false,
  isSprintMode = false,
  turnToken,
  result,
  muted,
  onToggleMute,
  onReveal,
  onAdvance,
  onExit,
}: RoundRevealViewProps) {
  const [pulseStep, setPulseStep] = useState(3);
  const timersRef = useRef<number[]>([]);
  const revealedRef = useRef(false);

  const clearTimers = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  };

  // Auto-run brief skippable suspense countdown when ROUND_READY arrives
  useEffect(() => {
    if (phase !== "ROUND_READY") return;
    clearTimers();
    revealedRef.current = false;

    if (prefersReducedMotion()) {
      timersRef.current = [
        window.setTimeout(() => {
          if (!revealedRef.current) {
            revealedRef.current = true;
            onReveal(turnToken);
          }
        }, 80),
      ];
      return clearTimers;
    }

    setPulseStep(3);
    sound.drumroll();
    timersRef.current = [
      window.setTimeout(() => {
        sound.tick(false);
        setPulseStep(2);
      }, 310),
      window.setTimeout(() => {
        sound.tick(true);
        setPulseStep(1);
      }, 620),
      window.setTimeout(() => {
        if (!revealedRef.current) {
          revealedRef.current = true;
          onReveal(turnToken);
        }
      }, 950),
    ];

    return clearTimers;
  }, [phase, turnToken, onReveal]);

  useEffect(() => {
    if (phase !== "ROUND_REVEAL" || !result) return;
    let isCelebration = false;
    if (result.kind === "hot_seat") {
      isCelebration = result.guesses.some((g) => g.correct);
    } else if (result.kind === "most_likely_to") {
      isCelebration =
        !result.isTotalChaos ||
        Boolean(result.twoPlayerReads?.some((r) => r.predictionCorrect));
    } else if (result.kind === "mind_reader") {
      isCelebration = result.entries.some((e) => e.correct);
    } else if (result.kind === "this_or_that") {
      isCelebration = result.prompts.some(
        (p) => p.optionAVoters.length >= 2 || p.optionBVoters.length >= 2
      );
    }

    sound.reveal(isCelebration);
    if (isCelebration) {
      haptics.reveal();
      fireConfetti(audience);
    } else {
      haptics.playfulMiss();
    }
  }, [phase, result, audience]);

  const skipSuspenseNow = () => {
    if (revealedRef.current) return;
    revealedRef.current = true;
    clearTimers();
    onReveal(turnToken);
  };

  const getPlayer = (id: string) => players.find((p) => p.id === id);
  const isFinalRound = isSprintMode || roundIndex + 1 >= totalRounds;

  // Brief auto-running suspense gate (tap anywhere to reveal instantly)
  if (phase === "ROUND_READY") {
    return (
      <div
        data-audience={audience}
        onClick={skipSuspenseNow}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") skipSuspenseNow();
        }}
        className="min-h-[100dvh] aud-curtain safe-top safe-bottom flex flex-col cursor-pointer"
      >
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-6 text-center">
          <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-yellow-300 mb-5">
            {isBonusRound ? "2× Finale Reveal" : "Everyone look!"}
          </p>
          <motion.div
            key={pulseStep}
            initial={{ scale: 0.55, opacity: 0 }}
            animate={{ scale: 1.08, opacity: 1 }}
            transition={{ type: "spring", stiffness: 320, damping: 16 }}
            className="flex h-36 w-36 items-center justify-center rounded-full bg-gradient-to-br from-yellow-300 via-amber-300 to-amber-500 text-[#22152E] shadow-2xl"
          >
            <span className="font-display text-7xl font-bold leading-none">
              {pulseStep}
            </span>
          </motion.div>
          <p className="mt-6 text-xs font-bold text-white/60">
            Tap anywhere to skip countdown
          </p>
        </div>
      </div>
    );
  }

  if (!result) return null;

  return (
    <div
      data-audience={audience}
      className="min-h-[100dvh] aud-surface safe-top flex flex-col"
    >
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pb-28">
        <header className="flex items-center justify-between pt-2 pb-4 gap-2">
          <button
            type="button"
            onClick={onExit}
            aria-label="Back to home"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl soft-pill-btn"
          >
            <Home className="h-4 w-4" />
          </button>

          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-wider shadow-sm",
              result.isBonusRound ? "aud-accent-pill" : "bg-white/85 aud-ink-dark"
            )}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {result.kind === "this_or_that"
              ? isSprintMode
                ? "Blitz Reveal"
                : result.isBonusRound
                ? "2× Blitz Finale"
                : `Round ${roundIndex + 1} · Blitz`
              : result.isBonusRound
              ? "2× Finale Reveal"
              : `Round ${roundIndex + 1} Reveal`}
          </span>

          <SoundToggleButton muted={muted} onToggle={onToggleMute} />
        </header>

        {/* HOT SEAT REVEAL */}
        {result.kind === "hot_seat" &&
          (() => {
            const host = getPlayer(result.hotSeatPlayerId);
            const options = result.question.options ?? [];
            const secretText = options[result.secretOptionIndex] ?? "";
            return (
              <motion.main
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex flex-col gap-3.5"
              >
                <div className="rounded-[2rem] aud-curtain p-5 shadow-xl border border-white/15">
                  <div className="flex items-center gap-3 mb-3">
                    <ExpressiveAvatar
                      avatar={host?.emoji ?? "fox"}
                      size={48}
                      reaction={result.isMysteryWildcard ? "crowned" : result.isAllCorrect ? "shocked" : "excited"}
                    />
                    <div className="min-w-0">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-yellow-300">
                        {host?.name}&apos;s Secret Pick
                      </p>
                      <p className="text-xs font-bold text-white/85 leading-snug">
                        {result.displayPrompt}
                      </p>
                    </div>
                  </div>

                  <motion.div
                    initial={{ scale: 0.9, y: 8 }}
                    animate={{ scale: 1, y: 0 }}
                    transition={{ type: "spring", stiffness: 260, damping: 18 }}
                    className="rounded-2xl bg-gradient-to-br from-yellow-300 to-amber-400 text-[#22152E] px-4 py-3.5 shadow-md"
                  >
                    <p className="font-display text-xl font-bold leading-snug">
                      &ldquo;{secretText}&rdquo;
                    </p>
                  </motion.div>

                  {result.hotSeatPointsEarned > 0 && (
                    <motion.p
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.25 }}
                      className="mt-2.5 text-xs font-extrabold text-yellow-200"
                    >
                      +{result.hotSeatPointsEarned} pts for {host?.name}
                      {result.isMysteryWildcard ? " · Mystery bonus!" : ""}
                    </motion.p>
                  )}
                </div>

                {/* Witty commentary */}
                <motion.div
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.14 }}
                  className="soft-card-active rounded-2xl px-4 py-3 text-center"
                >
                  <p className="font-display text-base font-bold aud-ink-dark leading-snug">
                    {result.commentary}
                  </p>
                </motion.div>

                {/* Full untruncated guesser cards */}
                <div className="soft-card rounded-[2rem] p-4 space-y-2.5">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider opacity-60 px-1">
                    Predictions
                  </p>
                  {result.guesses.map((g, idx) => {
                    const gp = getPlayer(g.playerId);
                    return (
                      <motion.div
                        key={g.playerId}
                        initial={{ opacity: 0, x: -12 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.18 + idx * 0.08 }}
                        className={cn(
                          "flex items-start gap-3 rounded-2xl p-3 border-2",
                          g.correct
                            ? "border-emerald-400 bg-emerald-50"
                            : "border-black/5 bg-white/80"
                        )}
                      >
                        <ExpressiveAvatar
                          avatar={gp?.emoji ?? "cat"}
                          size={40}
                          reaction={g.correct ? "excited" : "shocked"}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-extrabold aud-ink-dark">
                              {gp?.name}
                            </p>
                            <span
                              className={cn(
                                "inline-flex items-center gap-0.5 rounded-full px-2.5 py-0.5 text-xs font-extrabold shrink-0",
                                g.correct
                                  ? "bg-emerald-600 text-white"
                                  : "bg-black/10 aud-ink-dark/70"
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
                          </div>
                          {/* ZERO truncation so the full answer is always readable */}
                          <p className="mt-1 text-xs font-bold aud-ink-dark/80 leading-snug break-words">
                            {options[g.optionIndex]}
                          </p>
                        </div>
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
            <div className="soft-card rounded-[2rem] p-5">
              <span className="inline-block rounded-full aud-tint-bg px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-wider mb-2">
                {result.isTotalChaos
                  ? "Total Split"
                  : result.isUnanimous
                  ? "Unanimous!"
                  : result.isTie
                  ? "Tied Verdict"
                  : "Group Verdict"}
              </span>
              <h1 className="font-display text-xl font-bold leading-snug aud-ink-dark">
                {result.displayPrompt}
              </h1>
            </div>

            <div className="soft-card-active rounded-2xl px-4 py-3 text-center">
              <p className="font-display text-base font-bold aud-ink-dark leading-snug">
                {result.commentary}
              </p>
            </div>

            <div className="soft-card rounded-[2rem] p-4 space-y-3">
              {result.tally.map((entry, idx) => {
                const candidate = getPlayer(entry.playerId);
                const pct =
                  players.length > 0
                    ? Math.round((entry.votes / players.length) * 100)
                    : 0;
                return (
                  <div key={entry.playerId} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ExpressiveAvatar
                          avatar={candidate?.emoji ?? "fox"}
                          size={34}
                          reaction={entry.isWinner ? "crowned" : entry.votes > 0 ? "shocked" : "idle"}
                        />
                        <span className="text-sm font-extrabold aud-ink-dark break-words">
                          {candidate?.name}
                        </span>
                        {entry.isWinner && (
                          <span className="rounded-full aud-accent-pill px-2 py-0.5 text-[10px] font-extrabold shrink-0">
                            {result.isTie ? "Tied" : "Most Votes"}
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-extrabold aud-ink-dark shrink-0">
                        {entry.votes} {entry.votes === 1 ? "vote" : "votes"}
                      </span>
                    </div>

                    <div className="h-3.5 w-full overflow-hidden rounded-full bg-black/5">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.45, delay: 0.1 + idx * 0.08 }}
                        className="h-full rounded-full"
                        style={{
                          backgroundImage: entry.isWinner
                            ? "var(--aud-gradient)"
                            : undefined,
                          backgroundColor: entry.isWinner
                            ? undefined
                            : "rgba(42, 23, 59, 0.28)",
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
                                "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                                delta > 0
                                  ? "bg-emerald-100 text-emerald-900"
                                  : "bg-black/5 aud-ink-dark/75"
                              )}
                            >
                              {getAvatarEmojiFallback(vp?.emoji)} {vp?.name}
                              {delta > 0 && <strong>+{delta}</strong>}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {result.twoPlayerReads && result.twoPlayerReads.length > 0 && (
              <div className="soft-card rounded-[2rem] p-4 space-y-2.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider opacity-60 px-1">
                  Vote Predictions
                </p>
                {result.twoPlayerReads.map((read, idx) => {
                  const predictor = getPlayer(read.playerId);
                  const partner = getPlayer(read.partnerId);
                  const guessed = getPlayer(read.predictedPartnerVoteId);
                  const actual = getPlayer(read.actualPartnerVoteId);
                  return (
                    <motion.div
                      key={read.playerId}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.16 + idx * 0.08 }}
                      className={cn(
                        "flex items-start gap-3 rounded-2xl p-3 border-2",
                        read.predictionCorrect
                          ? "border-emerald-400 bg-emerald-50"
                          : "border-black/5 bg-white/80"
                      )}
                    >
                      <ExpressiveAvatar
                        avatar={predictor?.emoji ?? "fox"}
                        size={38}
                        reaction={read.predictionCorrect ? "excited" : "shocked"}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-extrabold aud-ink-dark">
                            {predictor?.name}
                          </p>
                          <span
                            className={cn(
                              "inline-flex items-center gap-0.5 rounded-full px-2.5 py-0.5 text-xs font-extrabold shrink-0",
                              read.pointsEarned > 0
                                ? "bg-emerald-600 text-white"
                                : "bg-black/10 aud-ink-dark/70"
                            )}
                          >
                            +{read.pointsEarned}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-bold aud-ink-dark/80 leading-snug">
                          Guessed {partner?.name} picked{" "}
                          <span className="aud-ink-dark font-extrabold">{guessed?.name}</span>
                          {!read.predictionCorrect && actual ? ` (actually ${actual.name})` : " ✓"}
                        </p>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </motion.main>
        )}

        {/* MIND READER REVEAL */}
        {result.kind === "mind_reader" &&
          (() => {
            const options = result.question.options ?? [];
            return (
              <motion.main
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex flex-col gap-3.5"
              >
                <div className="soft-card rounded-[2rem] p-5">
                  <h1 className="font-display text-xl font-bold leading-snug aud-ink-dark">
                    {result.displayPrompt}
                  </h1>
                </div>

                <div className="soft-card-active rounded-2xl px-4 py-3 text-center">
                  <p className="font-display text-base font-bold aud-ink-dark leading-snug">
                    {result.commentary}
                  </p>
                </div>

                <div className="space-y-2.5">
                  {result.entries.map((entry, idx) => {
                    const predictor = getPlayer(entry.playerId);
                    const target = getPlayer(entry.targetPlayerId);
                    return (
                      <motion.div
                        key={entry.playerId}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.1 + idx * 0.08 }}
                        className={cn(
                          "rounded-3xl p-4 border-2",
                          entry.twinTelepathy
                            ? "border-emerald-400 bg-emerald-50"
                            : "soft-card"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <ExpressiveAvatar
                              avatar={predictor?.emoji ?? "fox"}
                              size={32}
                              reaction={entry.correct ? "excited" : "shocked"}
                            />
                            <p className="text-xs font-extrabold aud-ink-dark leading-tight">
                              {predictor?.name} → {target?.name}
                            </p>
                          </div>
                          <span
                            className={cn(
                              "rounded-full px-2.5 py-0.5 text-xs font-extrabold shrink-0",
                              entry.twinTelepathy
                                ? "bg-emerald-600 text-white"
                                : entry.correct
                                ? "aud-gradient-bg"
                                : "bg-black/10 aud-ink-dark/70"
                            )}
                          >
                            {entry.twinTelepathy
                              ? `TWIN +${entry.pointsEarned}`
                              : entry.correct
                              ? `+${entry.pointsEarned}`
                              : "Missed"}
                          </span>
                        </div>

                        <p className="text-xs font-bold aud-ink-dark/80 leading-snug">
                          Guessed: <span className="aud-ink-dark font-extrabold">{options[entry.predictedOptionIndex]}</span>
                        </p>
                        <p className="text-xs font-bold aud-ink-dark/80 mt-1 leading-snug">
                          {target?.name} picked:{" "}
                          <span className="aud-ink-dark font-extrabold">{options[entry.targetActualOptionIndex]}</span>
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
            className="flex flex-col gap-3"
          >
            <div className="soft-card-active rounded-2xl px-4 py-3 text-center">
              <p className="font-display text-base font-bold aud-ink-dark leading-snug">
                {result.commentary}
              </p>
            </div>

            {result.prompts.map((item, idx) => {
              const aCount = item.optionAVoters.length;
              const bCount = item.optionBVoters.length;
              const total = Math.max(1, aCount + bCount);
              const aPct = Math.round((aCount / total) * 100);
              return (
                <motion.div
                  key={item.question.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.05 }}
                  className="soft-card rounded-3xl p-4"
                >
                  <p className="font-display text-sm font-bold aud-ink-dark mb-2">
                    {item.question.prompt}
                  </p>
                  <div className="flex justify-between text-xs font-extrabold gap-3 mb-1.5">
                    <span className="aud-text leading-snug">
                      {item.question.options?.[0]} ({aCount})
                    </span>
                    <span className="aud-ink-dark text-right leading-snug">
                      {item.question.options?.[1]} ({bCount})
                    </span>
                  </div>
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#241634]">
                    <div
                      className="h-full aud-gradient-bg transition-all duration-500"
                      style={{ width: `${aPct}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex justify-between text-[11px] font-bold opacity-80">
                    <span>
                      {item.optionAVoters.map((id) => getAvatarEmojiFallback(getPlayer(id)?.emoji)).join(" ")}
                    </span>
                    <span>
                      {item.optionBVoters.map((id) => getAvatarEmojiFallback(getPlayer(id)?.emoji)).join(" ")}
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </motion.main>
        )}

        <p className="mt-4 text-center text-[11px] font-bold opacity-40">
          {APP_BRAND.name}
        </p>
      </div>

      {/* Bottom Advance Bar */}
      <div className="fixed bottom-0 inset-x-0 z-20 safe-bottom bg-gradient-to-t from-white/95 via-white/85 to-transparent pt-4">
        <div className="mx-auto max-w-md px-4">
          <button
            type="button"
            id="next-round-btn"
            onClick={() => {
              sound.tap();
              haptics.light();
              onAdvance(turnToken);
            }}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl soft-cta font-display text-lg font-bold"
          >
            {isFinalRound ? (
              <>
                <Trophy className="h-5 w-5" />
                See Final Results
              </>
            ) : (
              <>
                {nextIsBonusRound
                  ? "Next: 2× Finale Round!"
                  : `Next Round (${roundIndex + 2}/${totalRounds})`}
                <ArrowRight className="h-5 w-5" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
