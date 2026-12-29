import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Cloud,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Users,
  X,
  Flame,
  Target,
  Brain,
  Zap,
} from "lucide-react";
import {
  AUDIENCE_LIMITS,
  GAME_MODES,
  PLAYER_AVATAR_EMOJIS,
  PLAYER_COLORS,
  type Audience,
  type GameMode,
  type GameSessionState,
  type Player,
} from "@/game/types";
import { SoundToggleButton } from "@/components/game/SoundToggleButton";
import { cn } from "@/lib/utils";
import { sound } from "@/lib/sound";

interface HomeSetupProps {
  audience: Audience;
  mode: GameMode;
  players: Player[];
  muted: boolean;
  resumableSession: GameSessionState | null;
  gamesCompleted: number;
  onToggleMute: () => void;
  onSelectAudience: (audience: Audience) => void;
  onSelectMode: (mode: GameMode) => void;
  onUpdatePlayers: (players: Player[]) => void;
  onPlayNow: () => void;
  onResumeSession: () => void;
  onDiscardSession: () => void;
}

const MODE_ICONS: Record<GameMode, typeof Flame> = {
  hot_seat: Flame,
  most_likely_to: Target,
  mind_reader: Brain,
  this_or_that: Zap,
};

export function HomeSetup({
  audience,
  mode,
  players,
  muted,
  resumableSession,
  gamesCompleted,
  onToggleMute,
  onSelectAudience,
  onSelectMode,
  onUpdatePlayers,
  onPlayNow,
  onResumeSession,
  onDiscardSession,
}: HomeSetupProps) {
  const [newPlayerName, setNewPlayerName] = useState("");
  const limits = AUDIENCE_LIMITS[audience];
  const canAddMore = players.length < limits.max;
  const isCouples = audience === "couples";

  const handleAddPlayer = () => {
    const trimmed = newPlayerName.trim().slice(0, 18);
    if (!trimmed || !canAddMore) return;
    sound.tap();
    const nextIdx = players.length;
    const nextPlayer: Player = {
      id: `${audience}-p-${Date.now()}-${nextIdx}`,
      name: trimmed,
      emoji: PLAYER_AVATAR_EMOJIS[(nextIdx + 3) % PLAYER_AVATAR_EMOJIS.length],
      color: PLAYER_COLORS[nextIdx % PLAYER_COLORS.length],
    };
    onUpdatePlayers([...players, nextPlayer]);
    setNewPlayerName("");
  };

  const handleRenamePlayer = (id: string, name: string) => {
    onUpdatePlayers(
      players.map((p) => (p.id === id ? { ...p, name: name.slice(0, 18) } : p))
    );
  };

  const handleCycleEmoji = (id: string) => {
    sound.tap();
    onUpdatePlayers(
      players.map((p) => {
        if (p.id !== id) return p;
        const idx = PLAYER_AVATAR_EMOJIS.indexOf(p.emoji);
        const nextEmoji =
          PLAYER_AVATAR_EMOJIS[(idx + 1) % PLAYER_AVATAR_EMOJIS.length];
        return { ...p, emoji: nextEmoji };
      })
    );
  };

  const handleRemovePlayer = (id: string) => {
    if (players.length <= limits.min) return;
    sound.tap();
    onUpdatePlayers(players.filter((p) => p.id !== id));
  };

  const validationOk =
    players.length >= limits.min && players.length <= limits.max;

  const selectedModeMeta = GAME_MODES.find((m) => m.id === mode) ?? GAME_MODES[0];

  return (
    <div
      data-audience={audience}
      className="min-h-[100dvh] bg-paper text-foreground safe-top flex flex-col"
    >
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pb-28">
        {/* Top bar */}
        <header className="flex items-center justify-between pt-2 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl aud-bg shadow-sm">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <span className="font-display text-xl font-extrabold tracking-tight leading-none block">
                SyncUp
              </span>
              <span className="text-[11px] font-semibold text-muted-foreground leading-tight block">
                {gamesCompleted > 0
                  ? `${gamesCompleted} ${gamesCompleted === 1 ? "game" : "games"} played locally`
                  : "Pass & play · no signup"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/auth"
              title="Existing Cloud Duo Login"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border-2 border-border bg-card px-3 text-xs font-bold text-foreground hover:bg-secondary transition-colors"
            >
              <Cloud className="h-3.5 w-3.5" />
              <span className="hidden min-[380px]:inline">Cloud</span>
            </Link>
            <SoundToggleButton muted={muted} onToggle={onToggleMute} />
          </div>
        </header>

        {/* Hero */}
        <section className="mb-5">
          <h1 className="font-display text-[2.15rem] leading-[1.03] font-extrabold tracking-[-0.03em] text-foreground">
            One phone. Big laughs.
          </h1>
          <p className="mt-1.5 text-sm font-medium text-muted-foreground">
            Pick your crew, enter names, and start passing in seconds.
          </p>
        </section>

        {/* Resume Banner if unfinished game exists */}
        {resumableSession && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-4 flex items-center justify-between gap-2 rounded-2xl border-2 border-marigold bg-marigold-light px-3.5 py-2.5"
          >
            <button
              type="button"
              id="resume-game-btn"
              onClick={onResumeSession}
              className="flex flex-1 items-center gap-2 text-left min-w-0"
            >
              <RotateCcw className="h-4 w-4 shrink-0 text-foreground" />
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-foreground truncate">
                  Resume {GAME_MODES.find((m) => m.id === resumableSession.mode)?.shortTitle}
                </p>
                <p className="text-[11px] font-semibold text-foreground/75 truncate">
                  Round {resumableSession.roundIndex + 1} of {resumableSession.totalRounds} ·{" "}
                  {resumableSession.players.length} players
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={onDiscardSession}
              aria-label="Discard saved game"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/70 text-foreground hover:bg-white"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}

        {/* Audience Selector */}
        <section className="mb-4" aria-label="Choose audience">
          <div className="grid grid-cols-3 gap-2 rounded-2xl bg-secondary p-1.5 border border-border">
            {(["couples", "friends", "family"] as Audience[]).map((id) => {
              const meta = AUDIENCE_LIMITS[id];
              const active = audience === id;
              return (
                <button
                  key={id}
                  type="button"
                  id={`audience-${id}`}
                  onClick={() => {
                    sound.tap();
                    onSelectAudience(id);
                  }}
                  className={cn(
                    "flex flex-col items-center justify-center rounded-xl py-2.5 px-1 text-center transition-all",
                    active
                      ? "bg-card text-foreground font-extrabold shadow-sm border border-border"
                      : "text-muted-foreground font-bold hover:text-foreground"
                  )}
                >
                  <span className="text-base leading-none mb-1">{meta.emoji}</span>
                  <span className="text-xs tracking-tight">{meta.label}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 px-1 text-[11px] font-semibold aud-text-deep">
            {limits.tagline} · Strictly {limits.label.toLowerCase()}-safe questions
          </p>
        </section>

        {/* Quick Player Entry */}
        <section className="card-tactile rounded-3xl p-4 mb-5" aria-label="Players">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-base font-bold flex items-center gap-1.5">
              <Users className="h-4 w-4 aud-text" />
              Players
            </h2>
            <span className="rounded-full aud-tint-bg px-2.5 py-0.5 text-[11px] font-extrabold">
              {players.length} / {limits.max}
            </span>
          </div>

          {isCouples ? (
            <div className="grid grid-cols-2 gap-2.5">
              {players.slice(0, 2).map((player, idx) => (
                <div
                  key={player.id}
                  className="flex flex-col gap-1.5 rounded-2xl border-2 border-border bg-background p-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground">
                      Player {idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCycleEmoji(player.id)}
                      aria-label={`Change avatar for ${player.name}`}
                      className="flex h-7 w-7 items-center justify-center rounded-lg bg-card border border-border text-sm active:scale-95"
                      title="Tap to swap avatar"
                    >
                      {player.emoji}
                    </button>
                  </div>
                  <input
                    id={`couple-player-${idx + 1}`}
                    type="text"
                    value={player.name}
                    maxLength={18}
                    onChange={(e) => handleRenamePlayer(player.id, e.target.value)}
                    placeholder={`Name ${idx + 1}`}
                    className="w-full bg-transparent text-sm font-bold text-foreground placeholder:text-muted-foreground/60 focus:outline-none"
                  />
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex gap-2">
                <input
                  id="add-player-input"
                  type="text"
                  value={newPlayerName}
                  maxLength={18}
                  disabled={!canAddMore}
                  onChange={(e) => setNewPlayerName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddPlayer();
                    }
                  }}
                  placeholder={canAddMore ? "Add player name..." : `Max ${limits.max} reached`}
                  className="h-11 flex-1 min-w-0 rounded-xl border-2 border-border bg-background px-3 text-sm font-bold placeholder:text-muted-foreground/60 focus:border-foreground focus:outline-none disabled:opacity-50"
                />
                <button
                  type="button"
                  id="add-player-btn"
                  onClick={handleAddPlayer}
                  disabled={!canAddMore || !newPlayerName.trim()}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl aud-bg btn-tactile disabled:opacity-40"
                  aria-label="Add player"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>

              <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto pr-1">
                {players.map((player) => (
                  <div
                    key={player.id}
                    className="inline-flex items-center gap-1.5 rounded-full border-2 border-border bg-background py-1 pl-1.5 pr-2 text-xs font-bold"
                  >
                    <button
                      type="button"
                      onClick={() => handleCycleEmoji(player.id)}
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-card border border-border text-xs"
                      aria-label={`Swap emoji for ${player.name}`}
                    >
                      {player.emoji}
                    </button>
                    <span className="max-w-[110px] truncate">{player.name}</span>
                    {players.length > limits.min && (
                      <button
                        type="button"
                        onClick={() => handleRemovePlayer(player.id)}
                        className="ml-0.5 flex h-5 w-5 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
                        aria-label={`Remove ${player.name}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <p className="text-[11px] font-medium text-muted-foreground">
                Tap any avatar emoji to switch it.
              </p>
            </div>
          )}
        </section>

        {/* Game Mode Selector */}
        <section aria-label="Choose game mode" className="mb-4">
          <div className="flex items-baseline justify-between mb-2.5 px-1">
            <h2 className="font-display text-base font-bold">Choose Game Mode</h2>
            <span className="text-[11px] font-semibold text-muted-foreground">
              {selectedModeMeta.defaultRounds} rounds · {selectedModeMeta.estMinutes}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {GAME_MODES.map((m) => {
              const Icon = MODE_ICONS[m.id];
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  id={`mode-${m.id}`}
                  onClick={() => {
                    sound.tap();
                    onSelectMode(m.id);
                  }}
                  className={cn(
                    "relative flex flex-col items-start rounded-2xl border-2 p-3 text-left transition-all",
                    active
                      ? "aud-border aud-tint-bg shadow-[0_3px_0_hsl(var(--aud-ink))]"
                      : "border-border bg-card shadow-[0_3px_0_hsl(32_22%_83%)] hover:border-foreground/30"
                  )}
                >
                  <div className="flex w-full items-center justify-between mb-2">
                    <div
                      className={cn(
                        "flex h-8 w-8 items-center justify-center rounded-xl",
                        active ? "aud-bg" : "bg-secondary text-foreground"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <span
                      className={cn(
                        "text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-md",
                        active
                          ? "bg-card/85 aud-text-deep"
                          : "bg-secondary text-muted-foreground"
                      )}
                    >
                      {m.badge}
                    </span>
                  </div>
                  <span className="font-display text-[15px] font-bold leading-tight text-foreground">
                    {m.shortTitle}
                  </span>
                  <span className="mt-1 text-[11px] font-medium leading-snug text-muted-foreground line-clamp-2">
                    {m.hook}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Sticky Bottom Play CTA */}
      <div className="fixed bottom-0 inset-x-0 z-20 border-t border-border/80 bg-background/95 backdrop-blur-sm safe-bottom">
        <div className="mx-auto max-w-md px-4 pt-3">
          <button
            type="button"
            id="play-now-btn"
            disabled={!validationOk}
            onClick={onPlayNow}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl aud-bg btn-tactile font-display text-lg font-extrabold tracking-tight disabled:opacity-45"
          >
            <Play className="h-5 w-5 fill-current" />
            Play {selectedModeMeta.shortTitle}
          </button>
        </div>
      </div>
    </div>
  );
}
