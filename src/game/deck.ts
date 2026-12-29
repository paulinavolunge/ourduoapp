import type { Audience, GameMode, GameQuestion, PlayableCardMode } from "@/game/types";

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
  reserve: GameQuestion[];
  updatedSeenIds: string[];
  exhaustedReshuffle: boolean;
}

const MIX_MODES: PlayableCardMode[] = ["hot_seat", "most_likely_to", "mind_reader"];

export function getFilteredPool(
  questions: GameQuestion[],
  audience: Audience,
  mode: GameMode
): GameQuestion[] {
  if (mode === "party_mix") {
    return questions.filter(
      (q) => MIX_MODES.includes(q.mode) && q.audiences.includes(audience)
    );
  }
  return questions.filter((q) => q.mode === mode && q.audiences.includes(audience));
}

/**
 * Draws `requestedCount` unique questions for `(audience, mode)` plus a shuffled `reserve`
 * array used for penalty-free Skip/Swap Question without repeating within a session.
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
    return { deck: [], reserve: [], updatedSeenIds: [], exhaustedReshuffle: false };
  }

  const seenSet = new Set(seenIds);
  const poolIds = new Set(pool.map((p) => p.id));

  let deck: GameQuestion[] = [];
  let reserve: GameQuestion[] = [];
  let exhaustedReshuffle = false;
  let updatedSeenIds: string[] = [];

  if (mode === "party_mix") {
    // Interleave hot_seat -> most_likely_to -> mind_reader for lively variety
    const buckets: Record<PlayableCardMode, GameQuestion[]> = {
      hot_seat: [],
      most_likely_to: [],
      mind_reader: [],
      this_or_that: [],
    };
    const fallbackBuckets: Record<PlayableCardMode, GameQuestion[]> = {
      hot_seat: [],
      most_likely_to: [],
      mind_reader: [],
      this_or_that: [],
    };

    for (const m of MIX_MODES) {
      const mPool = pool.filter((q) => q.mode === m);
      buckets[m] = shuffleArray(mPool.filter((q) => !seenSet.has(q.id)), rng);
      fallbackBuckets[m] = shuffleArray(mPool.filter((q) => seenSet.has(q.id)), rng);
    }

    const pickedIds = new Set<string>();
    const refillUsedIds: string[] = [];
    let turn = 0;

    while (deck.length < effectiveCount && turn < effectiveCount * 4) {
      const m = MIX_MODES[turn % MIX_MODES.length];
      turn += 1;
      if (buckets[m].length > 0) {
        const next = buckets[m].shift()!;
        deck.push(next);
        pickedIds.add(next.id);
      } else if (fallbackBuckets[m].length > 0) {
        const next = fallbackBuckets[m].shift()!;
        deck.push(next);
        pickedIds.add(next.id);
        refillUsedIds.push(next.id);
        exhaustedReshuffle = true;
      }
    }

    reserve = shuffleArray(
      pool.filter((q) => !pickedIds.has(q.id)),
      rng
    );

    if (exhaustedReshuffle) {
      updatedSeenIds = refillUsedIds;
    } else {
      updatedSeenIds = Array.from(
        new Set([...seenIds.filter((id) => poolIds.has(id)), ...deck.map((q) => q.id)])
      );
    }

    return { deck, reserve, updatedSeenIds, exhaustedReshuffle };
  }

  const unseen = shuffleArray(
    pool.filter((q) => !seenSet.has(q.id)),
    rng
  );

  if (unseen.length >= effectiveCount) {
    deck = unseen.slice(0, effectiveCount);
    const chosenIds = new Set(deck.map((q) => q.id));
    reserve = [
      ...unseen.slice(effectiveCount),
      ...shuffleArray(pool.filter((q) => seenSet.has(q.id) && !chosenIds.has(q.id)), rng),
    ];
    updatedSeenIds = Array.from(
      new Set([...seenIds.filter((id) => poolIds.has(id)), ...deck.map((q) => q.id)])
    );
    return { deck, reserve, updatedSeenIds, exhaustedReshuffle: false };
  }

  // Unseen pool exhausted — use all unseen first, then reshuffle remaining
  const pickedSoFar = unseen;
  const pickedIds = new Set(pickedSoFar.map((q) => q.id));
  const refillPool = shuffleArray(
    pool.filter((q) => !pickedIds.has(q.id)),
    rng
  );
  const needed = effectiveCount - pickedSoFar.length;
  const refill = refillPool.slice(0, needed);
  deck = [...pickedSoFar, ...refill];
  reserve = refillPool.slice(needed);
  exhaustedReshuffle = true;
  updatedSeenIds = refill.map((q) => q.id);

  return { deck, reserve, updatedSeenIds, exhaustedReshuffle };
}
