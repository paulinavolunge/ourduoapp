import { dedupeKeepLatest } from "@/game/deck";
import {
  AUDIENCE_LIMITS,
  PLAYER_COLORS,
  type Audience,
  type GameLength,
  type GameMode,
  type GameSessionState,
  type Player,
} from "@/game/types";

const KEYS = {
  prefs: "syncup_v2_prefs",
  rosters: "syncup_v2_rosters",
  seen: "syncup_v2_seen_questions",
  activeSession: "syncup_v2_active_session",
  stats: "syncup_v2_history_stats",
} as const;

export interface GamePrefs {
  lastAudience: Audience;
  lastMode: GameMode;
  lastLength: GameLength;
}

export interface HistoryStats {
  gamesCompleted: number;
  lastPlayedAt: number | null;
  lastWinnerNames: string[];
  modeCounts: Partial<Record<GameMode, number>>;
}

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readJson<T>(key: string, fallback: T): T {
  const storage = getStorage();
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function createDefaultPlayers(audience: Audience): Player[] {
  const meta = AUDIENCE_LIMITS[audience];
  return meta.defaultNames.map((name, idx) => ({
    id: `${audience}-p-${idx + 1}`,
    name,
    emoji: meta.defaultAvatars[idx % meta.defaultAvatars.length],
    color: PLAYER_COLORS[(idx + (audience === "friends" ? 1 : audience === "family" ? 2 : 0)) % PLAYER_COLORS.length],
  }));
}

export function loadPrefs(): GamePrefs {
  const raw = readJson<Partial<GamePrefs>>(KEYS.prefs, {});
  const validAudiences: Audience[] = ["couples", "friends", "family"];
  const validModes: GameMode[] = [
    "hot_seat",
    "most_likely_to",
    "mind_reader",
    "this_or_that",
    "party_mix",
  ];
  const validLengths: GameLength[] = ["quick", "full"];
  return {
    lastAudience: validAudiences.includes(raw.lastAudience as Audience)
      ? (raw.lastAudience as Audience)
      : "couples",
    lastMode: validModes.includes(raw.lastMode as GameMode)
      ? (raw.lastMode as GameMode)
      : "hot_seat",
    lastLength: validLengths.includes(raw.lastLength as GameLength)
      ? (raw.lastLength as GameLength)
      : "quick",
  };
}

export function savePrefs(prefs: GamePrefs): void {
  writeJson(KEYS.prefs, prefs);
}

export function loadRoster(audience: Audience): Player[] {
  const all = readJson<Partial<Record<Audience, Player[]>>>(KEYS.rosters, {});
  const saved = all[audience];
  const limits = AUDIENCE_LIMITS[audience];
  if (!Array.isArray(saved) || saved.length < limits.min) {
    return createDefaultPlayers(audience);
  }
  const clean = saved
    .slice(0, limits.max)
    .map((p, idx) => ({
      id: typeof p.id === "string" && p.id ? p.id : `${audience}-p-${idx + 1}`,
      name: typeof p.name === "string" && p.name.trim() ? p.name.trim().slice(0, 18) : `Player ${idx + 1}`,
      emoji:
        typeof p.emoji === "string" && p.emoji
          ? p.emoji
          : limits.defaultAvatars[idx % limits.defaultAvatars.length],
      color: typeof p.color === "string" && p.color ? p.color : PLAYER_COLORS[idx % PLAYER_COLORS.length],
    }));
  return clean.length >= limits.min ? clean : createDefaultPlayers(audience);
}

export function saveRoster(audience: Audience, players: Player[]): void {
  const all = readJson<Partial<Record<Audience, Player[]>>>(KEYS.rosters, {});
  const limits = AUDIENCE_LIMITS[audience];
  all[audience] = players.slice(0, limits.max);
  writeJson(KEYS.rosters, all);
}

export function loadSeenQuestionIds(audience: Audience, _mode?: GameMode): string[] {
  const all = readJson<Record<string, string[]>>(KEYS.seen, {});
  const v2Key = `v2:${audience}`;
  const current = all[v2Key];
  if (Array.isArray(current)) {
    return dedupeKeepLatest(current);
  }
  // Migrate any legacy per-mode seen arrays for this audience
  const merged: string[] = [];
  const prefix = `${audience}:`;
  for (const [key, list] of Object.entries(all)) {
    if (key.startsWith(prefix) && Array.isArray(list)) {
      merged.push(...list);
    }
  }
  return dedupeKeepLatest(merged);
}

export function saveSeenQuestionIds(audience: Audience, _mode: GameMode, ids: string[]): void {
  const all = readJson<Record<string, string[]>>(KEYS.seen, {});
  all[`v2:${audience}`] = dedupeKeepLatest(ids);
  writeJson(KEYS.seen, all);
}

export function saveActiveSession(session: GameSessionState | null): void {
  const storage = getStorage();
  if (!storage) return;
  if (!session) {
    try {
      storage.removeItem(KEYS.activeSession);
    } catch {
      // ignore
    }
    return;
  }
  writeJson(KEYS.activeSession, session);
}

/**
 * Restores an active session safely. Any mid-turn ACTIVE_TURN state is forced
 * back to HANDOFF so refreshing the page can never leak another player's secret answer.
 */
export function loadActiveSession(): GameSessionState | null {
  const raw = readJson<GameSessionState | null>(KEYS.activeSession, null);
  if (
    !raw ||
    !Array.isArray(raw.players) ||
    raw.players.length < 2 ||
    !Array.isArray(raw.questions) ||
    raw.questions.length === 0
  ) {
    return null;
  }
  if (raw.phase === "FINAL_RESULTS") {
    return null;
  }
  // Ignore incompatible older schema sessions missing new prompt/reserve fields
  if (typeof raw.roundIndex !== "number" || !raw.questions[0]?.id) {
    return null;
  }
  return {
    ...raw,
    gameLength: raw.gameLength === "full" ? "full" : "quick",
    reserveQuestions: Array.isArray(raw.reserveQuestions) ? raw.reserveQuestions : [],
    usedCommentaries: Array.isArray(raw.usedCommentaries) ? raw.usedCommentaries : [],
    seenQuestionIds: Array.isArray(raw.seenQuestionIds)
      ? raw.seenQuestionIds
      : raw.questions.map((q) => q.id),
    phase: raw.phase === "ACTIVE_TURN" ? "HANDOFF" : raw.phase,
    turnToken: typeof raw.turnToken === "number" ? raw.turnToken + 1 : 1,
  };
}

export function loadHistoryStats(): HistoryStats {
  const raw = readJson<Partial<HistoryStats>>(KEYS.stats, {});
  return {
    gamesCompleted: typeof raw.gamesCompleted === "number" ? raw.gamesCompleted : 0,
    lastPlayedAt: typeof raw.lastPlayedAt === "number" ? raw.lastPlayedAt : null,
    lastWinnerNames: Array.isArray(raw.lastWinnerNames) ? raw.lastWinnerNames : [],
    modeCounts: raw.modeCounts && typeof raw.modeCounts === "object" ? raw.modeCounts : {},
  };
}

export function recordCompletedGame(mode: GameMode, winnerNames: string[]): HistoryStats {
  const current = loadHistoryStats();
  const next: HistoryStats = {
    gamesCompleted: current.gamesCompleted + 1,
    lastPlayedAt: Date.now(),
    lastWinnerNames: winnerNames,
    modeCounts: {
      ...current.modeCounts,
      [mode]: (current.modeCounts[mode] ?? 0) + 1,
    },
  };
  writeJson(KEYS.stats, next);
  return next;
}
