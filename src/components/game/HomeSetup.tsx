import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Play,
  Plus,
  RotateCcw,
  Trash2,
  X,
  ArrowRight,
  Zap,
  Sparkles,
  Heart,
  Sun,
} from "lucide-react";
import { APP_BRAND } from "@/config/brand";
import {
  AUDIENCE_LIMITS,
  GAME_MODES,
  PLAYER_COLORS,
  type Audience,
  type GameLength,
  type GameMode,
  type GameSessionState,
  type Player,
} from "@/game/types";
import {
  AVATAR_IDS,
  ExpressiveAvatar,
  HeroEmblem,
  ModeIllustration,
  getNextAvatarId,
} from "@/components/game/illustrations";
import { SoundToggleButton } from "@/components/game/SoundToggleButton";
import { cn } from "@/lib/utils";
import { haptics } from "@/platform/haptics";
import { sound } from "@/lib/sound";

const AUDIENCE_ICONS: Record<Audience, { Icon: typeof Heart; inactiveColor: string }> = {
  couples: { Icon: Heart, inactiveColor: "text-rose-500" },
  friends: { Icon: Zap, inactiveColor: "text-indigo-600" },
  family: { Icon: Sun, inactiveColor: "text-amber-500" },
};

interface HomeSetupProps {
  audience: Audience;
  mode: GameMode;
  gameLength: GameLength;
  players: Player[];
  muted: boolean;
  resumableSession: GameSessionState | null;
  onToggleMute: () => void;
  onSelectAudience: (audience: Audience) => void;
  onSelectMode: (mode: GameMode) => void;
  onSelectLength: (length: GameLength) => void;
  onUpdatePlayers: (players: Player[]) => void;
  onPlayNow: () => void;
  onResumeSession: () => void;
  onDiscardSession: () => void;
}

export function HomeSetup({
  audience,
  mode,
  gameLength,
  players,
  muted,
  resumableSession,
  onToggleMute,
  onSelectAudience,
  onSelectMode,
  onSelectLength,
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
    haptics.light();
    const nextIdx = players.length;
    const nextPlayer: Player = {
      id: `${audience}-p-${Date.now()}-${nextIdx}`,
      name: trimmed,
      emoji: AVATAR_IDS[(nextIdx + 4) % AVATAR_IDS.length],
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

  const handleCycleAvatar = (id: string) => {
    sound.tap();
    haptics.light();
    onUpdatePlayers(
      players.map((p) =>
        p.id === id ? { ...p, emoji: getNextAvatarId(p.emoji) } : p
      )
    );
  };

  const handleRemovePlayer = (id: string) => {
    if (players.length <= limits.min) return;
    sound.tap();
    onUpdatePlayers(players.filter((p) => p.id !== id));
  };

  const validationOk =
    players.length >= limits.min && players.length <= limits.max;

  const coreModes = GAME_MODES.filter((m) => m.id !== "party_mix");
  const partyMixMeta = GAME_MODES.find((m) => m.id === "party_mix")!;
  const selectedModeMeta = GAME_MODES.find((m) => m.id === mode) ?? GAME_MODES[0];
  const selectedRounds =
    gameLength === "full"
      ? selectedModeMeta.fullRounds
      : selectedModeMeta.quickRounds;

  return (
    <div
      data-audience={audience}
      className="min-h-[100dvh] aud-surface safe-top flex flex-col"
    >
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pb-32">
        {/* Clean minimal brand header */}
        <header className="flex items-center justify-between pt-1.5 pb-1">
          <div className="inline-flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl aud-gradient-bg shadow-sm">
              <Sparkles className="h-4 w-4" />
            </span>
            <span className="font-display text-lg font-bold tracking-tight aud-ink-dark">
              {APP_BRAND.name}
            </span>
          </div>
          <SoundToggleButton muted={muted} onToggle={onToggleMute} />
        </header>

        {/* Hero with animated custom emblem & requested headline */}
        <section className="text-center pb-3.5">
          <motion.div
            animate={{ y: [0, -3, 0] }}
            transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
            className="mx-auto mb-1.5 flex justify-center scale-90"
          >
            <HeroEmblem audience={audience} />
          </motion.div>

          <h1 className="font-display text-[1.72rem] leading-[1.08] font-bold tracking-[-0.02em] aud-ink-dark px-1">
            {APP_BRAND.heroHeadlinePrefix}
            <span className="inline-block rounded-xl aud-accent-pill px-2 py-0.5 -rotate-1 shadow-sm">
              {APP_BRAND.heroHeadlineEmphasis}
            </span>
            {APP_BRAND.heroHeadlineSuffix}
          </h1>
          <p className="mt-1.5 text-[13px] font-bold opacity-70 aud-ink-dark">
            {APP_BRAND.tagline}
          </p>
        </section>

        {/* Resume unfinished match */}
        {resumableSession && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-3 flex items-center justify-between gap-2 rounded-3xl soft-card px-4 py-2"
          >
            <button
              type="button"
              id="resume-game-btn"
              onClick={onResumeSession}
              className="flex flex-1 items-center gap-2.5 text-left min-w-0"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl aud-accent-pill">
                <RotateCcw className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-extrabold aud-ink-dark truncate">
                  Resume {GAME_MODES.find((m) => m.id === resumableSession.mode)?.shortTitle}
                </p>
                <p className="text-[11px] font-bold opacity-65">
                  Round {resumableSession.roundIndex + 1} of {resumableSession.totalRounds}
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={onDiscardSession}
              aria-label="Discard saved game"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl hover:bg-black/5 opacity-60 hover:opacity-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}

        {/* Audience pills with high-contrast Lucide icons */}
        <section className="mb-3.5" aria-label="Choose audience">
          <div className="grid grid-cols-3 gap-1.5 rounded-[1.4rem] bg-white/75 p-1.5 backdrop-blur-md border border-white shadow-sm">
            {(["couples", "friends", "family"] as Audience[]).map((id) => {
              const meta = AUDIENCE_LIMITS[id];
              const { Icon, inactiveColor } = AUDIENCE_ICONS[id];
              const active = audience === id;
              return (
                <button
                  key={id}
                  type="button"
                  id={`audience-${id}`}
                  onClick={() => {
                    sound.tap();
                    haptics.light();
                    onSelectAudience(id);
                  }}
                  className={cn(
                    "flex flex-col items-center justify-center rounded-2xl py-2 px-1 transition-all gap-1",
                    active
                      ? "aud-gradient-bg shadow-md"
                      : "aud-ink-dark opacity-75 hover:opacity-100"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4",
                      active ? "text-white fill-white/30" : inactiveColor
                    )}
                  />
                  <span className="font-display text-xs font-semibold leading-none">
                    {meta.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Expressive Player Setup */}
        <section className="soft-card rounded-[1.6rem] p-3.5 mb-3.5" aria-label="Players">
          <div className="flex items-center justify-between mb-2.5">
            <h2 className="font-display text-[15px] font-bold aud-ink-dark">
              {isCouples ? "Who's playing?" : `Your crew (${players.length}/${limits.max})`}
            </h2>
            <span className="text-[11px] font-bold aud-text">
              Tap face to swap
            </span>
          </div>

          {isCouples ? (
            <div className="grid grid-cols-2 gap-2.5">
              {players.slice(0, 2).map((player, idx) => (
                <div
                  key={player.id}
                  className="flex flex-col items-center gap-1.5 rounded-2xl bg-white/90 border border-black/5 px-3 py-2 shadow-sm"
                >
                  <button
                    type="button"
                    onClick={() => handleCycleAvatar(player.id)}
                    aria-label={`Change avatar for ${player.name}`}
                    className="transition-transform active:scale-90 hover:scale-105"
                  >
                    <ExpressiveAvatar avatar={player.emoji} size={44} reaction="happy" />
                  </button>
                  <input
                    id={`couple-player-${idx + 1}`}
                    type="text"
                    value={player.name}
                    maxLength={18}
                    onChange={(e) => handleRenamePlayer(player.id, e.target.value)}
                    placeholder={`Player ${idx + 1}`}
                    className="w-full text-center font-display text-[15px] font-bold aud-ink-dark bg-transparent border-b-2 border-transparent focus:border-[var(--aud-border-active)] focus:outline-none pb-0.5"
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
                  placeholder={canAddMore ? "Add a name..." : `Max ${limits.max} reached`}
                  className="h-11 flex-1 min-w-0 rounded-2xl bg-white/95 border-2 border-black/5 px-3.5 text-sm font-bold aud-ink-dark placeholder:opacity-45 focus:border-[var(--aud-border-active)] focus:outline-none disabled:opacity-50"
                />
                <button
                  type="button"
                  id="add-player-btn"
                  onClick={handleAddPlayer}
                  disabled={!canAddMore || !newPlayerName.trim()}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl aud-gradient-bg shadow-sm active:scale-95 disabled:opacity-40"
                  aria-label="Add player"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>

              <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto pr-0.5">
                {players.map((player) => (
                  <div
                    key={player.id}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white border border-black/5 py-1 pl-1 pr-2.5 text-xs font-extrabold aud-ink-dark shadow-sm"
                  >
                    <button
                      type="button"
                      onClick={() => handleCycleAvatar(player.id)}
                      className="active:scale-90 transition-transform"
                      aria-label={`Change avatar for ${player.name}`}
                    >
                      <ExpressiveAvatar avatar={player.emoji} size={26} />
                    </button>
                    <span className="max-w-[100px] truncate">{player.name}</span>
                    {players.length > limits.min && (
                      <button
                        type="button"
                        onClick={() => handleRemovePlayer(player.id)}
                        className="ml-0.5 rounded-full p-0.5 opacity-45 hover:opacity-100"
                        aria-label={`Remove ${player.name}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Quick vs Full Length Switcher */}
        <section className="mb-3.5 flex items-center justify-between gap-2 px-0.5">
          <h2 className="font-display text-base font-bold aud-ink-dark">
            Pick a game
          </h2>
          <div className="inline-flex rounded-full bg-white/80 p-1 border border-white shadow-sm">
            <button
              type="button"
              id="length-quick"
              onClick={() => {
                sound.tap();
                haptics.light();
                onSelectLength("quick");
              }}
              className={cn(
                "rounded-full px-3 py-1 text-[11px] font-extrabold transition-all",
                gameLength === "quick"
                  ? "aud-gradient-bg shadow-sm"
                  : "aud-ink-dark opacity-65"
              )}
            >
              Quick
            </button>
            <button
              type="button"
              id="length-full"
              onClick={() => {
                sound.tap();
                haptics.light();
                onSelectLength("full");
              }}
              className={cn(
                "rounded-full px-3 py-1 text-[11px] font-extrabold transition-all",
                gameLength === "full"
                  ? "aud-gradient-bg shadow-sm"
                  : "aud-ink-dark opacity-65"
              )}
            >
              Full
            </button>
          </div>
        </section>

        {/* 4 Illustrated Mode Cards */}
        <section aria-label="Game modes" className="grid grid-cols-2 gap-2.5 mb-2.5">
          {coreModes.map((m) => {
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                id={`mode-${m.id}`}
                onClick={() => {
                  sound.tap();
                  haptics.light();
                  onSelectMode(m.id);
                }}
                className={cn(
                  "flex flex-col items-start rounded-3xl p-3 text-left transition-all active:scale-[0.98]",
                  active ? "soft-card-active" : "soft-card hover:bg-white"
                )}
              >
                <div className="flex w-full items-start justify-between gap-1 mb-2">
                  <ModeIllustration mode={m.id} />
                  {active && (
                    <span className="rounded-full aud-accent-pill px-2 py-0.5 text-[10px] font-extrabold">
                      Ready
                    </span>
                  )}
                </div>
                <span className="font-display text-[15px] font-bold leading-tight aud-ink-dark">
                  {m.shortTitle}
                </span>
                <span className="mt-1 text-[11.5px] font-bold leading-snug opacity-70 aud-ink-dark">
                  {m.hook}
                </span>
              </button>
            );
          })}
        </section>

        {/* Featured Party Mix Full-Width Card */}
        <button
          type="button"
          id="mode-party_mix"
          onClick={() => {
            sound.tap();
            haptics.light();
            onSelectMode("party_mix");
          }}
          className={cn(
            "flex w-full items-center gap-3 rounded-3xl p-3.5 text-left transition-all active:scale-[0.98] mb-5",
            mode === "party_mix" ? "soft-card-active" : "soft-card hover:bg-white"
          )}
        >
          <ModeIllustration mode="party_mix" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="font-display text-base font-bold aud-ink-dark">
                {partyMixMeta.title}
              </span>
              <span className="inline-flex items-center gap-0.5 rounded-full aud-accent-pill px-2 py-0.5 text-[10px] font-extrabold">
                <Zap className="h-2.5 w-2.5" />
                Surprise
              </span>
            </div>
            <p className="text-xs font-bold opacity-70 aud-ink-dark">
              {partyMixMeta.hook}
            </p>
          </div>
        </button>

        {/* Discreet footer link preserving classic Supabase Duo Account routes */}
        <footer className="mt-auto pt-1 pb-2 text-center">
          <Link
            to="/auth"
            className="inline-flex items-center gap-1 text-xs font-bold aud-ink-dark opacity-45 hover:opacity-80 transition-opacity"
          >
            {APP_BRAND.classicAccountLabel}
            <ArrowRight className="h-3 w-3" />
          </Link>
        </footer>
      </div>

      {/* Sticky Bottom Start CTA */}
      <div className="fixed bottom-0 inset-x-0 z-20 safe-bottom bg-gradient-to-t from-white/95 via-white/85 to-transparent pt-4">
        <div className="mx-auto max-w-md px-4">
          <button
            type="button"
            id="play-now-btn"
            disabled={!validationOk}
            onClick={onPlayNow}
            className="flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl soft-cta font-display text-lg font-bold tracking-tight disabled:opacity-45"
          >
            <Play className="h-5 w-5 fill-current" />
            Play {selectedModeMeta.shortTitle} · {selectedRounds} {selectedModeMeta.id === "this_or_that" ? "picks" : "rounds"}
          </button>
        </div>
      </div>
    </div>
  );
}
