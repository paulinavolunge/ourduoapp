import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import confetti from "canvas-confetti";
import {
  Award,
  Flame,
  Home,
  RotateCcw,
  Shuffle,
  Trophy,
  HeartHandshake,
} from "lucide-react";
import {
  buildAwards,
  buildCompatibilityBreakdown,
  buildLeaderboard,
} from "@/game/awards";
import { GAME_MODES, type GameMode, type GameSessionState } from "@/game/types";
import { SoundToggleButton } from "@/components/game/SoundToggleButton";
import { sound } from "@/lib/sound";
import { cn } from "@/lib/utils";

interface FinalResultsViewProps {
  session: GameSessionState;
  muted: boolean;
  onToggleMute: () => void;
  onRematch: () => void;
  onSwitchMode: (mode: GameMode) => void;
  onGoHome: () => void;
}

const AWARD_TONE_CLASSES: Record<string, string> = {
  primary: "bg-primary-light border-primary/40",
  cobalt: "bg-accent-light border-accent/40",
  teal: "bg-success-light border-success/40",
  marigold: "bg-marigold-light border-marigold/50",
};

export function FinalResultsView({
  session,
  muted,
  onToggleMute,
  onRematch,
  onSwitchMode,
  onGoHome,
}: FinalResultsViewProps) {
  const [showModePicker, setShowModePicker] = useState(false);

  const leaderboard = buildLeaderboard(session);
  const awards = buildAwards(session);
  const compatibility = buildCompatibilityBreakdown(session);
  const champions = leaderboard.filter((e) => e.rank === 1);
  const isCoChampions = champions.length > 1;
  const getPlayer = (id: string) => session.players.find((p) => p.id === id);

  useEffect(() => {
    sound.fanfare();
    try {
      void confetti({
        particleCount: 110,
        spread: 80,
        origin: { y: 0.45 },
        colors: ["#D64226", "#1958E6", "#147A5E", "#E08A0A"],
        disableForReducedMotion: true,
      });
    } catch {
      // ignore
    }
  }, []);

  return (
    <div
      data-audience={session.audience}
      className="min-h-[100dvh] bg-paper text-foreground safe-top flex flex-col"
    >
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pb-32">
        <header className="flex items-center justify-between pt-2 pb-4">
          <button
            type="button"
            onClick={onGoHome}
            aria-label="Back to home"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border-2 border-border bg-card text-foreground hover:bg-secondary"
          >
            <Home className="h-4 w-4" />
          </button>
          <span className="rounded-full aud-tint-bg px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider">
            Final Results
          </span>
          <SoundToggleButton muted={muted} onToggle={onToggleMute} />
        </header>

        {/* Winner Banner */}
        <motion.section
          initial={{ opacity: 0, scale: 0.94, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="rounded-3xl bg-curtain text-curtain-foreground p-6 text-center mb-4 border-2 border-foreground shadow-[0_5px_0_hsl(228_30%_6%)]"
        >
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-marigold text-marigold-foreground">
            <Trophy className="h-6 w-6" />
          </div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-marigold mb-1">
            {isCoChampions ? "Co-Champions!" : "Table Champion"}
          </p>
          <h1 className="font-display text-3xl font-extrabold tracking-tight leading-tight">
            {champions.map((c) => `${c.player.emoji} ${c.player.name}`).join(" & ")}
          </h1>
          <p className="mt-1 text-sm font-bold text-curtain-foreground/75">
            {champions[0]?.score ?? 0} points
            {session.exhaustedReshuffle
              ? " · Fresh shuffle unlocked next round!"
              : ""}
          </p>
        </motion.section>

        {/* Compatibility Breakdown (This or That Blitz) */}
        {compatibility && (
          <section className="card-tactile rounded-3xl p-5 mb-4">
            <div className="flex items-center gap-2 mb-3">
              <HeartHandshake className="h-5 w-5 aud-text" />
              <h2 className="font-display text-lg font-extrabold">
                {compatibility.isTwoPlayer
                  ? "Compatibility Breakdown"
                  : "Group Wavelength"}
              </h2>
            </div>

            <div className="flex items-center gap-4 mb-4">
              <div className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-2xl aud-bg shadow-sm">
                <span className="font-display text-2xl font-extrabold leading-none">
                  {compatibility.overallPercent}%
                </span>
                <span className="text-[10px] font-bold opacity-85 mt-0.5">SYNC</span>
              </div>
              <div className="min-w-0">
                <p className="font-display text-lg font-extrabold leading-tight">
                  {compatibility.verdictTitle}
                </p>
                <p className="text-xs font-medium text-muted-foreground mt-1 leading-snug">
                  {compatibility.verdictSubtitle}
                </p>
              </div>
            </div>

            {compatibility.isTwoPlayer ? (
              <div className="space-y-2 text-xs">
                <p className="font-bold text-foreground">
                  Matched {compatibility.matchedQuestions.length} · Different{" "}
                  {compatibility.differentQuestions.length}
                </p>
                {compatibility.differentQuestions.slice(0, 3).map((d) => (
                  <div
                    key={d.question.id}
                    className="rounded-xl bg-background border border-border p-2.5"
                  >
                    <p className="font-bold text-foreground mb-1">{d.question.prompt}</p>
                    <p className="text-muted-foreground font-semibold">
                      {session.players[0].emoji} {d.playerAChoice} ·{" "}
                      {session.players[1].emoji} {d.playerBChoice}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-2xl bg-success-light border border-success/30 p-3">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-success mb-1">
                    Brainwave Twins
                  </p>
                  {compatibility.twins.slice(0, 2).map((t) => (
                    <p key={`${t.playerAId}-${t.playerBId}`} className="font-bold">
                      {getPlayer(t.playerAId)?.name} &amp; {getPlayer(t.playerBId)?.name}{" "}
                      ({t.percent}%)
                    </p>
                  ))}
                </div>
                {compatibility.opposites.length > 0 && (
                  <div className="rounded-2xl bg-primary-light border border-primary/30 p-3">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-primary mb-1">
                      Oil &amp; Water
                    </p>
                    {compatibility.opposites.slice(0, 2).map((o) => (
                      <p key={`${o.playerAId}-${o.playerBId}`} className="font-bold">
                        {getPlayer(o.playerAId)?.name} &amp; {getPlayer(o.playerBId)?.name}{" "}
                        ({o.percent}%)
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* Humorous Player Awards */}
        {awards.length > 0 && (
          <section className="mb-4">
            <h2 className="font-display text-base font-bold flex items-center gap-1.5 mb-2.5 px-1">
              <Award className="h-4 w-4 aud-text" />
              Totally Official Awards
            </h2>
            <div className="grid grid-cols-1 gap-2.5">
              {awards.map((award) => (
                <div
                  key={award.id}
                  className={cn(
                    "flex items-center gap-3 rounded-2xl border-2 p-3.5",
                    AWARD_TONE_CLASSES[award.tone] ?? "bg-card border-border"
                  )}
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-card border border-border text-2xl">
                    {award.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-sm font-extrabold leading-tight">
                      {award.title}
                    </p>
                    <p className="text-xs font-semibold text-foreground/80 mt-0.5 leading-snug">
                      {award.subtitle}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Ranked Leaderboard */}
        <section className="card-tactile rounded-3xl p-4 mb-4">
          <h2 className="font-display text-base font-bold flex items-center gap-1.5 mb-3">
            <Flame className="h-4 w-4 aud-text" />
            Final Scoreboard
          </h2>
          <div className="space-y-2">
            {leaderboard.map((entry) => (
              <div
                key={entry.player.id}
                className={cn(
                  "flex items-center gap-3 rounded-2xl border-2 px-3 py-2.5",
                  entry.rank === 1
                    ? "border-marigold bg-marigold-light"
                    : "border-border bg-background"
                )}
              >
                <span className="w-8 shrink-0 text-center font-display text-sm font-extrabold text-foreground">
                  {entry.isTied ? `T-${entry.rank}` : `#${entry.rank}`}
                </span>
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg text-white"
                  style={{ backgroundColor: entry.player.color }}
                >
                  {entry.player.emoji}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-extrabold">
                  {entry.player.name}
                </span>
                <span className="font-display text-base font-extrabold shrink-0">
                  {entry.score}
                  <span className="ml-0.5 text-[10px] font-bold text-muted-foreground">
                    pts
                  </span>
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Quick Mode Switcher */}
        {showModePicker && (
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="card-tactile rounded-3xl p-4 mb-4"
          >
            <p className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground mb-2.5">
              Keep the same crew, play:
            </p>
            <div className="grid grid-cols-2 gap-2">
              {GAME_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    sound.tap();
                    onSwitchMode(m.id);
                  }}
                  className={cn(
                    "rounded-xl border-2 px-3 py-2.5 text-left text-xs font-extrabold transition-colors",
                    m.id === session.mode
                      ? "aud-border aud-tint-bg"
                      : "border-border bg-background hover:border-foreground/40"
                  )}
                >
                  {m.shortTitle}
                </button>
              ))}
            </div>
          </motion.section>
        )}
      </div>

      {/* Bottom Sticky Actions */}
      <div className="fixed bottom-0 inset-x-0 z-20 border-t border-border/80 bg-background/95 backdrop-blur-sm safe-bottom">
        <div className="mx-auto max-w-md px-4 pt-3 space-y-2">
          <button
            type="button"
            id="rematch-btn"
            onClick={() => {
              sound.lockIn();
              onRematch();
            }}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl aud-bg btn-tactile font-display text-lg font-extrabold"
          >
            <RotateCcw className="h-5 w-5" />
            One-Tap Rematch
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              id="switch-mode-btn"
              onClick={() => {
                sound.tap();
                setShowModePicker((v) => !v);
              }}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl border-2 border-border bg-card text-xs font-extrabold btn-tactile-neutral"
            >
              <Shuffle className="h-3.5 w-3.5" />
              Switch Mode
            </button>
            <button
              type="button"
              id="results-home-btn"
              onClick={() => {
                sound.tap();
                onGoHome();
              }}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl border-2 border-border bg-card text-xs font-extrabold btn-tactile-neutral"
            >
              <Home className="h-3.5 w-3.5" />
              Edit Players
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
