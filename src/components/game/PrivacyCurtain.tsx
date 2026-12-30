import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { EyeOff, Home, Sparkles } from "lucide-react";
import { APP_BRAND } from "@/config/brand";
import type {
  Audience,
  PlayableCardMode,
  Player,
  TurnActor,
} from "@/game/types";
import { ExpressiveAvatar } from "@/components/game/illustrations";
import { SoundToggleButton } from "@/components/game/SoundToggleButton";

interface PrivacyCurtainProps {
  audience: Audience;
  cardMode: PlayableCardMode;
  actor: TurnActor;
  player: Player;
  targetPlayer?: Player;
  roundIndex: number;
  totalRounds: number;
  isBonusRound: boolean;
  isSprintMode?: boolean;
  isTwoPlayer?: boolean;
  turnToken: number;
  muted: boolean;
  onToggleMute: () => void;
  onUnlock: (turnToken: number) => void;
  onExit: () => void;
}

function getRoleLabel(
  cardMode: PlayableCardMode,
  actor: TurnActor,
  targetName?: string,
  isTwoPlayer = false
): { pill: string; shortHint: string } {
  if (cardMode === "hot_seat") {
    return actor.role === "hot_seat"
      ? { pill: "Hot Seat", shortHint: "Answer honestly — keep a poker face." }
      : { pill: `Guess ${targetName ?? "them"}`, shortHint: `Pick what ${targetName ?? "they"} chose.` };
  }
  if (cardMode === "most_likely_to") {
    if (isTwoPlayer) {
      return { pill: "Vote & Predict", shortHint: "Vote first, then guess their vote." };
    }
    return { pill: "Secret Vote", shortHint: "Tap who fits best." };
  }
  if (cardMode === "mind_reader") {
    return {
      pill: `Read ${targetName ?? "target"}`,
      shortHint: `Answer for yourself, then guess ${targetName ?? "them"}.`,
    };
  }
  return { pill: "Fast Blitz", shortHint: "Quick gut choices — beat the timer!" };
}

export function PrivacyCurtain({
  audience,
  cardMode,
  actor,
  player,
  targetPlayer,
  roundIndex,
  totalRounds,
  isBonusRound,
  isSprintMode = false,
  isTwoPlayer = false,
  turnToken,
  muted,
  onToggleMute,
  onUnlock,
  onExit,
}: PrivacyCurtainProps) {
  // Brief 320ms mount shield prevents accidental double-tap from previous player
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    setArmed(false);
    const id = window.setTimeout(() => setArmed(true), 320);
    return () => window.clearTimeout(id);
  }, [turnToken]);

  const role = getRoleLabel(cardMode, actor, targetPlayer?.name, isTwoPlayer);
  const showHint = roundIndex === 0;

  return (
    <div
      data-audience={audience}
      className="min-h-[100dvh] aud-curtain safe-top safe-bottom flex flex-col"
    >
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 py-3">
        <header className="flex items-center justify-between">
          <button
            type="button"
            onClick={onExit}
            aria-label="Back to home"
            className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-white/25 bg-white/15 text-white hover:bg-white/25 backdrop-blur-md"
          >
            <Home className="h-4 w-4" />
          </button>

          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/20 px-3.5 py-1.5 text-xs font-bold backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5 text-yellow-300" />
            <span>{APP_BRAND.name}</span>
            <span className="opacity-50">·</span>
            <span>
              {isSprintMode
                ? "Blitz"
                : isBonusRound
                ? "2× Finale"
                : `R${roundIndex + 1}/${totalRounds}`}
            </span>
          </div>

          <SoundToggleButton muted={muted} onToggle={onToggleMute} variant="dark" />
        </header>

        <main className="flex flex-1 flex-col items-center justify-center text-center py-6">
          <motion.div
            key={turnToken}
            initial={{ opacity: 0, scale: 0.9, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 280, damping: 22 }}
            className="w-full"
          >
            <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-yellow-300 mb-4">
              Pass the phone to
            </p>

            <motion.div
              animate={{ y: [0, -5, 0] }}
              transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
              className="mx-auto mb-4 flex justify-center drop-shadow-2xl"
            >
              <ExpressiveAvatar avatar={player.emoji} size={112} reaction="wink" />
            </motion.div>

            <h1 className="font-display text-4xl font-bold tracking-tight text-white mb-4">
              {player.name}
            </h1>

            <div className="mx-auto inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/20 px-4 py-1.5 text-xs font-extrabold text-yellow-200 backdrop-blur-md">
              <EyeOff className="h-3.5 w-3.5" />
              {role.pill}
            </div>

            {showHint && (
              <p className="mt-3 text-sm font-semibold text-white/75 max-w-[260px] mx-auto">
                {role.shortHint}
              </p>
            )}
          </motion.div>
        </main>

        <footer className="pb-2">
          <button
            type="button"
            id="unlock-turn-btn"
            disabled={!armed}
            onClick={() => onUnlock(turnToken)}
            className="flex h-16 w-full items-center justify-center rounded-2xl curtain-cta font-display text-xl font-bold disabled:opacity-65"
          >
            {armed ? `I'm ${player.name} — Go!` : "Hold on..."}
          </button>
        </footer>
      </div>
    </div>
  );
}
