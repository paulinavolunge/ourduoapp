import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { EyeOff, Hand, ShieldCheck, Home } from "lucide-react";
import type { Audience, GameMode, Player, TurnActor } from "@/game/types";
import { SoundToggleButton } from "@/components/game/SoundToggleButton";

interface PrivacyCurtainProps {
  audience: Audience;
  mode: GameMode;
  actor: TurnActor;
  player: Player;
  targetPlayer?: Player;
  roundIndex: number;
  totalRounds: number;
  turnIndex: number;
  turnCount: number;
  turnToken: number;
  muted: boolean;
  onToggleMute: () => void;
  onUnlock: (turnToken: number) => void;
  onExit: () => void;
}

function getRoleCopy(
  mode: GameMode,
  actor: TurnActor,
  targetName?: string
): { eyebrow: string; headline: string; hint: string } {
  if (mode === "hot_seat") {
    if (actor.role === "hot_seat") {
      return {
        eyebrow: "Hot Seat Turn",
        headline: "Answer secretly for yourself",
        hint: "Keep a poker face — everyone else will try to predict your pick.",
      };
    }
    return {
      eyebrow: "Prediction Turn",
      headline: `Guess what ${targetName ?? "they"} picked`,
      hint: "Don't peek! Lock your guess and pass the phone along.",
    };
  }
  if (mode === "most_likely_to") {
    return {
      eyebrow: "Secret Ballot",
      headline: "Point a finger privately",
      hint: "No one sees your vote until the courtroom reveal.",
    };
  }
  if (mode === "mind_reader") {
    return {
      eyebrow: "Mind Reader Turn",
      headline: `Answer & read ${targetName ?? "your target"}`,
      hint: "Pick your own move first, then predict theirs.",
    };
  }
  return {
    eyebrow: "Rapid Blitz Sprint",
    headline: "7 quick dilemmas · 8s each",
    hint: "Trust your gut! Faster picks earn extra bonus points.",
  };
}

export function PrivacyCurtain({
  audience,
  mode,
  actor,
  player,
  targetPlayer,
  roundIndex,
  totalRounds,
  turnIndex,
  turnCount,
  turnToken,
  muted,
  onToggleMute,
  onUnlock,
  onExit,
}: PrivacyCurtainProps) {
  // 400ms input-shield prevents accidental double-tap from previous player unlocking the curtain
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    setArmed(false);
    const id = window.setTimeout(() => setArmed(true), 400);
    return () => window.clearTimeout(id);
  }, [turnToken]);

  const copy = getRoleCopy(mode, actor, targetPlayer?.name);

  return (
    <div
      data-audience={audience}
      className="min-h-[100dvh] bg-curtain text-curtain-foreground safe-top safe-bottom flex flex-col"
    >
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 py-3">
        {/* Top bar */}
        <header className="flex items-center justify-between">
          <button
            type="button"
            onClick={onExit}
            aria-label="Back to home"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border-2 border-white/20 bg-white/10 text-curtain-foreground hover:bg-white/20"
          >
            <Home className="h-4 w-4" />
          </button>

          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-bold tracking-wide text-curtain-foreground/90">
            <ShieldCheck className="h-3.5 w-3.5 text-marigold" />
            {mode === "this_or_that"
              ? `Player ${turnIndex + 1} of ${turnCount}`
              : `Round ${roundIndex + 1}/${totalRounds} · Turn ${turnIndex + 1}/${turnCount}`}
          </div>

          <SoundToggleButton muted={muted} onToggle={onToggleMute} variant="dark" />
        </header>

        {/* Center handoff card */}
        <main className="flex flex-1 flex-col items-center justify-center text-center py-6">
          <motion.div
            key={turnToken}
            initial={{ opacity: 0, scale: 0.92, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 22 }}
            className="w-full"
          >
            <div className="mx-auto mb-5 flex items-center justify-center gap-2 text-xs font-extrabold uppercase tracking-[0.14em] text-marigold">
              <Hand className="h-4 w-4" />
              Pass the phone to
            </div>

            <div
              className="mx-auto mb-5 flex h-28 w-28 items-center justify-center rounded-[2rem] border-4 border-white/15 text-6xl shadow-xl"
              style={{ backgroundColor: player.color }}
            >
              <span aria-hidden="true">{player.emoji}</span>
            </div>

            <h1 className="font-display text-4xl font-extrabold tracking-tight text-curtain-foreground mb-4">
              {player.name}
            </h1>

            <div className="mx-auto max-w-xs rounded-3xl border border-white/15 bg-curtain-surface px-5 py-4">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-marigold mb-1">
                <EyeOff className="h-3.5 w-3.5" />
                {copy.eyebrow}
              </span>
              <p className="font-display text-lg font-bold text-curtain-foreground leading-snug">
                {copy.headline}
              </p>
              <p className="mt-1.5 text-xs font-medium text-curtain-foreground/70 leading-relaxed">
                {copy.hint}
              </p>
            </div>
          </motion.div>
        </main>

        {/* Unlock button */}
        <footer className="pb-2">
          <button
            type="button"
            id="unlock-turn-btn"
            disabled={!armed}
            onClick={() => onUnlock(turnToken)}
            className="flex h-16 w-full items-center justify-center rounded-2xl bg-marigold text-marigold-foreground btn-tactile-dark font-display text-lg font-extrabold tracking-tight disabled:opacity-60"
          >
            {armed ? `I'm ${player.name} — Show My Turn` : "Handoff ready in a moment..."}
          </button>
          <p className="mt-2.5 text-center text-[11px] font-semibold text-curtain-foreground/55">
            Previous answers are completely hidden while this screen is up.
          </p>
        </footer>
      </div>
    </div>
  );
}
