import type { Audience, GameMode, GameQuestion } from "@/game/types";

export function bucketKey(audience: Audience, mode: GameMode): string {
  return `${audience}:${mode}`;
}

export function shuffleArray<T>(items: T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface DrawDeckResult {
  deck: GameQuestion[];
  updatedSeenIds: string[];
  exhaustedReshuffle: boolean;
}

export function getFilteredPool(
  questions: GameQuestion[],
  audience: Audience,
  mode: GameMode
): GameQuestion[] {
  return questions.filter((q) => q.mode === mode && q.audiences.includes(audience));
}

/**
 * Draws `requestedCount` unique questions for `(audience, mode)`.
 * Prioritizes unseen questions first. If the unseen pool runs out mid-draw,
 * reshuffles previously-seen questions (excluding already picked IDs in this
 * session) so no question repeats within a single session.
 */
export function drawSessionDeck(
  questions: GameQuestion[],
  audience: Audience,
  mode: GameMode,
  requestedCount: number,
  seenIds: string[] = [],
  rng: () => number = Math.random
): DrawDeckResult {
  const pool = getFilteredPool(questions, audience, mode);
  const effectiveCount = Math.max(0, Math.min(requestedCount, pool.length));

  if (effectiveCount === 0) {
    return { deck: [], updatedSeenIds: [], exhaustedReshuffle: false };
  }

  const seenSet = new Set(seenIds);
  const unseen = shuffleArray(
    pool.filter((q) => !seenSet.has(q.id)),
    rng
  );

  if (unseen.length >= effectiveCount) {
    const deck = unseen.slice(0, effectiveCount);
    const chosenIds = deck.map((q) => q.id);
    const updatedSeenIds = Array.from(new Set([...seenIds.filter((id) => pool.some((p) => p.id === id)), ...chosenIds]));
    return {
      deck,
      updatedSeenIds,
      exhaustedReshuffle: false,
    };
  }

  // Pool exhausted — take every remaining unseen card first, then reshuffle the rest
  const pickedSoFar = unseen;
  const pickedIds = new Set(pickedSoFar.map((q) => q.id));
  const refillPool = shuffleArray(
    pool.filter((q) => !pickedIds.has(q.id)),
    rng
  );
  const needed = effectiveCount - pickedSoFar.length;
  const refill = refillPool.slice(0, needed);
  const deck = [...pickedSoFar, ...refill];

  return {
    deck,
    updatedSeenIds: refill.map((q) => q.id),
    exhaustedReshuffle: true,
  };
}
