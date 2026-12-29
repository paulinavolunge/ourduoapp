import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import confetti from "canvas-confetti";
import {
  Award,
  Flame,
  Home,
  RotateCcw,
  Share2,
  Shuffle,
  Sparkles,
  Trophy,
} from "lucide-react";
import { APP_BRAND } from "@/config/brand";
import {
  buildAwards,
  buildCompatibilityBreakdown,
  buildLeaderboard,
  computeSessionSummaryMetrics,
  computeSurprisingMoment,
} from "@/game/awards";
import { GAME_MODES, type GameMode, type GameSessionState } from "@/game/types";
import { ExpressiveAvatar } from "@/components/game/illustrations";
import { ShareResultsModal } from "@/components/game/ShareResultsModal";
import { SoundToggleButton } from "@/components/game/SoundToggleButton";
import { haptics } from "@/platform/haptics";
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
  primary: "bg-rose-50 border-rose-200",
  cobalt: "bg-indigo-50 border-indigo-200",
  teal: "bg-emerald-50 border-emerald-200",
  marigold: "bg-amber-50 border-amber-200",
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
  const [shareOpen, setShareOpen] = useState(false);

  const leaderboard = buildLeaderboard(session);
  const awards = buildAwards(session);
  const metrics = computeSessionSummaryMetrics(session);
  const surprisingMoment = computeSurprisingMoment(session);
  const compatibility = buildCompatibilityBreakdown(session);
  const champions = leaderboard.filter((e) => e.rank === 1);
  const isCoChampions = champions.length > 1;
  const getPlayer = (id: string) => session.players.find((p) => p.id === id);

  useEffect(() => {
    sound.fanfare();
    haptics.success();
    try {
      void confetti({
        particleCount: 110,
        spread: 85,
        origin: { y: 0.42 },
        colors: ["#FF8B73", "#EC4880", "#8B5CF6", "#10B981", "#FDE047"],
        disableForReducedMotion: true,
      });
    } catch {
      // ignore
    }
  }, []);

  return (
    <div
      data-audience={session.audience}
      className="min-h-[100dvh] aud-surface safe-top flex flex-col"
    >
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pb-36">
        <header className="flex items-center justify-between pt-2 pb-4">
          <button
            type="button"
            onClick={onGoHome}
            aria-label="Back to home"
            className="inline-flex h-10 w-10 items-center justify-center rounded-2xl soft-pill-btn"
          >
            <Home className="h-4 w-4" />
          </button>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-wider aud-ink-dark shadow-sm">
            <Trophy className="h-3.5 w-3.5 aud-text" />
            {APP_BRAND.name} Finale
          </span>

          <SoundToggleButton muted={muted} onToggle={onToggleMute} />
        </header>

        {/* Animated Winner Celebration */}
        <motion.section
          initial={{ opacity: 0, scale: 0.92, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 250, damping: 20 }}
          className="rounded-[2rem] aud-curtain p-6 text-center mb-4 shadow-xl border border-white/15"
        >
          <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-yellow-300 mb-3">
            {isCoChampions ? "Co-Champions!" : "Table Champion"}
          </p>

          <div className="flex items-center justify-center gap-3 mb-3">
            {champions.slice(0, 3).map((c) => (
              <motion.div
                key={c.player.id}
                animate={{ y: [0, -6, 0] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
              >
                <ExpressiveAvatar
                  avatar={c.player.emoji}
                  size={champions.length > 1 ? 66 : 82}
                  reaction="crowned"
                />
              </motion.div>
            ))}
          </div>

          <h1 className="font-display text-3xl font-bold tracking-tight text-white leading-tight">
            {champions.map((c) => c.player.name).join(" & ")}
          </h1>
          <p className="mt-1 font-display text-lg font-bold text-yellow-300">
            {champions[0]?.score ?? 0} pts
          </p>
        </motion.section>

        {/* Real Summary Metrics (Zero fabricated stats) */}
        {metrics.length > 0 && (
          <section className="grid grid-cols-2 gap-2.5 mb-4">
            {metrics.map((m) => (
              <div
                key={m.label}
                className="soft-card rounded-3xl p-4 text-center"
              >
                <p className="font-display text-3xl font-bold aud-text leading-none">
                  {m.value}
                </p>
                <p className="mt-1.5 text-xs font-extrabold aud-ink-dark">
                  {m.label}
                </p>
                <p className="text-[11px] font-bold opacity-60">{m.sublabel}</p>
              </div>
            ))}
          </section>
        )}

        {/* Most Surprising Moment */}
        {surprisingMoment && (
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 }}
            className="rounded-3xl bg-gradient-to-br from-amber-50 via-yellow-50 to-orange-50 border-2 border-amber-200 p-4 mb-4 shadow-sm"
          >
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-800 mb-1">
              <Sparkles className="h-3.5 w-3.5" />
              {surprisingMoment.badge}
            </div>
            <p className="font-display text-base font-bold text-[#2A173B] leading-snug">
              {surprisingMoment.headline}
            </p>
            <p className="mt-1 text-xs font-bold text-[#2A173B]/80 leading-snug">
              {surprisingMoment.detail}
            </p>
          </motion.section>
        )}

        {/* Compatibility Breakdown (This or That Blitz) */}
        {compatibility && (
          <section className="soft-card rounded-[2rem] p-4 mb-4">
            <h2 className="font-display text-base font-bold aud-ink-dark mb-2.5">
              {compatibility.isTwoPlayer ? "Where You Split" : "Squad Breakdown"}
            </h2>
            {compatibility.isTwoPlayer ? (
              <div className="space-y-2 text-xs">
                {compatibility.differentQuestions.length === 0 ? (
                  <p className="font-bold opacity-75">
                    Zero splits — literally identical instincts!
                  </p>
                ) : (
                  compatibility.differentQuestions.slice(0, 4).map((d) => (
                    <div
                      key={d.question.id}
                      className="rounded-2xl bg-white/80 border border-black/5 p-3"
                    >
                      <p className="font-extrabold aud-ink-dark mb-1">
                        {d.question.prompt}
                      </p>
                      <p className="font-bold opacity-75 leading-snug">
                        {session.players[0].name}: {d.playerAChoice} ·{" "}
                        {session.players[1].name}: {d.playerBChoice}
                      </p>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 mb-1">
                    Twins
                  </p>
                  {compatibility.twins.slice(0, 2).map((t) => (
                    <p key={`${t.playerAId}-${t.playerBId}`} className="font-bold">
                      {getPlayer(t.playerAId)?.name} &amp; {getPlayer(t.playerBId)?.name} ({t.percent}%)
                    </p>
                  ))}
                </div>
                {compatibility.opposites.length > 0 && (
                  <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-rose-800 mb-1">
                      Opposites
                    </p>
                    {compatibility.opposites.slice(0, 2).map((o) => (
                      <p key={`${o.playerAId}-${o.playerBId}`} className="font-bold">
                        {getPlayer(o.playerAId)?.name} &amp; {getPlayer(o.playerBId)?.name} ({o.percent}%)
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* Personalized Awards */}
        {awards.length > 0 && (
          <section className="mb-4">
            <h2 className="font-display text-base font-bold aud-ink-dark flex items-center gap-1.5 mb-2.5 px-1">
              <Award className="h-4 w-4 aud-text" />
              Awards
            </h2>
            <div className="space-y-2">
              {awards.map((award) => (
                <div
                  key={award.id}
                  className={cn(
                    "flex items-center gap-3 rounded-2xl border-2 p-3",
                    AWARD_TONE_CLASSES[award.tone] ?? "bg-white border-black/5"
                  )}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-xl shadow-sm">
                    {award.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-sm font-bold aud-ink-dark leading-tight">
                      {award.title}
                    </p>
                    <p className="text-xs font-bold aud-ink-dark/75 leading-snug mt-0.5">
                      {award.subtitle}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Ranked Individual Scores */}
        <section className="soft-card rounded-[2rem] p-4 mb-4">
          <h2 className="font-display text-base font-bold aud-ink-dark flex items-center gap-1.5 mb-3">
            <Flame className="h-4 w-4 aud-text" />
            Scoreboard
          </h2>
          <div className="space-y-2">
            {leaderboard.map((entry) => (
              <div
                key={entry.player.id}
                className={cn(
                  "flex items-center gap-3 rounded-2xl px-3 py-2.5",
                  entry.rank === 1
                    ? "bg-amber-50 border-2 border-amber-300"
                    : "bg-white/80 border border-black/5"
                )}
              >
                <span className="w-8 shrink-0 text-center font-display text-sm font-bold aud-ink-dark">
                  {entry.isTied ? `T-${entry.rank}` : `#${entry.rank}`}
                </span>
                <ExpressiveAvatar
                  avatar={entry.player.emoji}
                  size={34}
                  reaction={entry.rank === 1 ? "crowned" : "happy"}
                />
                <span className="min-w-0 flex-1 truncate text-sm font-extrabold aud-ink-dark">
                  {entry.player.name}
                </span>
                <span className="font-display text-base font-bold aud-ink-dark shrink-0">
                  {entry.score}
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
            className="soft-card rounded-3xl p-4 mb-4"
          >
            <p className="text-xs font-extrabold uppercase tracking-wider opacity-60 mb-2.5">
              Same crew, different game:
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
                    "rounded-2xl px-3 py-2.5 text-left text-xs font-extrabold transition-all",
                    m.id === session.mode
                      ? "soft-card-active"
                      : "soft-pill-btn aud-ink-dark"
                  )}
                >
                  {m.shortTitle}
                </button>
              ))}
            </div>
          </motion.section>
        )}
      </div>

      {/* Bottom Sticky Celebration Actions */}
      <div className="fixed bottom-0 inset-x-0 z-20 safe-bottom bg-gradient-to-t from-white/95 via-white/90 to-transparent pt-4">
        <div className="mx-auto max-w-md px-4 space-y-2">
          <button
            type="button"
            id="rematch-btn"
            onClick={() => {
              sound.lockIn();
              haptics.medium();
              onRematch();
            }}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl soft-cta font-display text-lg font-bold"
          >
            <RotateCcw className="h-5 w-5" />
            Play Again
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              id="switch-mode-btn"
              onClick={() => {
                sound.tap();
                setShowModePicker((v) => !v);
              }}
              className="flex h-11 items-center justify-center gap-1.5 rounded-2xl soft-pill-btn text-xs font-extrabold aud-ink-dark"
            >
              <Shuffle className="h-3.5 w-3.5" />
              Try Another Mode
            </button>
            <button
              type="button"
              id="share-results-btn"
              onClick={() => {
                sound.tap();
                setShareOpen(true);
              }}
              className="flex h-11 items-center justify-center gap-1.5 rounded-2xl soft-pill-btn text-xs font-extrabold aud-ink-dark"
            >
              <Share2 className="h-3.5 w-3.5" />
              Share Results
            </button>
          </div>
        </div>
      </div>

      <ShareResultsModal
        open={shareOpen}
        onOpenChange={setShareOpen}
        session={session}
        champions={champions}
        metrics={metrics}
        surprisingMoment={surprisingMoment}
      />
    </div>
  );
}
