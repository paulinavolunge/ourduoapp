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

export const MIX_MODES: PlayableCardMode[] = [
  "hot_seat",
  "most_likely_to",
  "mind_reader",
  "this_or_that",
];

/**
 * Deduplicates IDs while keeping the LATEST occurrence at the tail,
 * preserving chronological recency order.
 */
export function dedupeKeepLatest(ids: string[]): string[] {
  const seen = new Set<string>();
  const reversed: string[] = [];
  for (let i = ids.length - 1; i >= 0; i--) {
    const id = ids[i];
    if (!seen.has(id)) {
      seen.add(id);
      reversed.push(id);
    }
  }
  return reversed.reverse();
}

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

interface SinglePoolDraw {
  deck: GameQuestion[];
  unseenReserve: GameQuestion[];
  olderSeenReserve: GameQuestion[];
  recentSeenReserve: GameQuestion[];
  nextPoolSeenIds: string[];
  exhausted: boolean;
}

function drawFromSingleModePool(
  pool: GameQuestion[],
  count: number,
  poolSeenChronological: string[],
  rng: () => number
): SinglePoolDraw {
  const effectiveCount = Math.max(0, Math.min(count, pool.length));
  if (effectiveCount === 0) {
    return {
      deck: [],
      unseenReserve: [],
      olderSeenReserve: [],
      recentSeenReserve: [],
      nextPoolSeenIds: poolSeenChronological,
      exhausted: false,
    };
  }

  const byId = new Map(pool.map((q) => [q.id, q]));
  const cleanSeen = dedupeKeepLatest(poolSeenChronological).filter((id) => byId.has(id));
  const poolSeenSet = new Set(cleanSeen);

  const unseen = shuffleArray(
    pool.filter((q) => !poolSeenSet.has(q.id)),
    rng
  );

  if (unseen.length >= effectiveCount) {
    const deck = unseen.slice(0, effectiveCount);
    const unseenReserve = unseen.slice(effectiveCount);
    const recentCount = Math.min(effectiveCount, cleanSeen.length);
    const recentIds = cleanSeen.slice(cleanSeen.length - recentCount);
    const olderIds = cleanSeen.slice(0, cleanSeen.length - recentCount);
    const olderSeenReserve = shuffleArray(
      olderIds.map((id) => byId.get(id)!).filter(Boolean),
      rng
    );
    const recentSeenReserve = shuffleArray(
      recentIds.map((id) => byId.get(id)!).filter(Boolean),
      rng
    );
    const nextPoolSeenIds = dedupeKeepLatest([
      ...cleanSeen,
      ...deck.map((q) => q.id),
    ]);
    return {
      deck,
      unseenReserve,
      olderSeenReserve,
      recentSeenReserve,
      nextPoolSeenIds,
      exhausted: false,
    };
  }

  // Unseen pool exhausted — use every remaining unseen question first,
  // then refill from the OLDEST seen questions while excluding the most recent game(s)
  // whenever enough cards exist to prevent consecutive-game repeats.
  const pickedSoFar = unseen;
  const pickedIds = new Set(pickedSoFar.map((q) => q.id));
  const needed = effectiveCount - pickedSoFar.length;

  const seenCandidates = cleanSeen
    .filter((id) => !pickedIds.has(id))
    .map((id) => byId.get(id)!)
    .filter(Boolean);

  // Include any pool card somehow absent from both unseen and cleanSeen defensively
  const seenCandidateIds = new Set(seenCandidates.map((q) => q.id));
  const fallbackExtras = pool.filter(
    (q) => !pickedIds.has(q.id) && !seenCandidateIds.has(q.id)
  );
  const orderedCandidates = [...fallbackExtras, ...seenCandidates];

  const desiredExclude = Math.max(effectiveCount + 2, Math.floor(pool.length / 2));
  const maxExclude = Math.max(0, orderedCandidates.length - needed);
  const excludeCount = Math.min(desiredExclude, maxExclude);

  const olderCandidates = orderedCandidates.slice(
    0,
    orderedCandidates.length - excludeCount
  );
  const excludedRecentCandidates = orderedCandidates.slice(
    orderedCandidates.length - excludeCount
  );

  const olderShuffled = shuffleArray(olderCandidates, rng);
  const refill = olderShuffled.slice(0, needed);
  const deck = shuffleArray([...pickedSoFar, ...refill], rng);
  const olderSeenReserve = olderShuffled.slice(needed);
  const recentSeenReserve = shuffleArray(excludedRecentCandidates, rng);

  // Reset this pool's seen list to ALL cards dealt in the new deck (both pickedSoFar and refill)
  const nextPoolSeenIds = deck.map((q) => q.id);

  return {
    deck,
    unseenReserve: [],
    olderSeenReserve,
    recentSeenReserve,
    nextPoolSeenIds,
    exhausted: true,
  };
}

/**
 * Draws `requestedCount` unique questions for `(audience, mode)` plus a prioritized `reserve`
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
    return { deck: [], reserve: [], updatedSeenIds: dedupeKeepLatest(seenIds), exhaustedReshuffle: false };
  }

  const cleanAllSeen = dedupeKeepLatest(seenIds);
  const poolIds = new Set(pool.map((p) => p.id));
  const otherPoolSeenIds = cleanAllSeen.filter((id) => !poolIds.has(id));

  if (mode === "party_mix") {
    const modeRotation = shuffleArray([...MIX_MODES], rng);
    const modePools: Record<PlayableCardMode, GameQuestion[]> = {
      hot_seat: pool.filter((q) => q.mode === "hot_seat"),
      most_likely_to: pool.filter((q) => q.mode === "most_likely_to"),
      mind_reader: pool.filter((q) => q.mode === "mind_reader"),
      this_or_that: pool.filter((q) => q.mode === "this_or_that"),
    };

    const quotas: Record<PlayableCardMode, number> = {
      hot_seat: 0,
      most_likely_to: 0,
      mind_reader: 0,
      this_or_that: 0,
    };

    let assigned = 0;
    let cursor = 0;
    const maxLoops = effectiveCount * MIX_MODES.length + MIX_MODES.length;
    while (assigned < effectiveCount && cursor < maxLoops) {
      const m = modeRotation[cursor % modeRotation.length];
      cursor += 1;
      if (quotas[m] < modePools[m].length) {
        quotas[m] += 1;
        assigned += 1;
      }
    }

    const drawnByMode: Record<PlayableCardMode, GameQuestion[]> = {
      hot_seat: [],
      most_likely_to: [],
      mind_reader: [],
      this_or_that: [],
    };
    const unseenRes: GameQuestion[] = [];
    const olderRes: GameQuestion[] = [];
    const recentRes: GameQuestion[] = [];
    const nextMixSeenParts: string[] = [];
    let exhaustedReshuffle = false;

    for (const m of MIX_MODES) {
      const mPool = modePools[m];
      const mPoolIds = new Set(mPool.map((q) => q.id));
      const mSeen = cleanAllSeen.filter((id) => mPoolIds.has(id));
      if (quotas[m] > 0) {
        const res = drawFromSingleModePool(mPool, quotas[m], mSeen, rng);
        drawnByMode[m] = res.deck;
        unseenRes.push(...res.unseenReserve);
        olderRes.push(...res.olderSeenReserve);
        recentRes.push(...res.recentSeenReserve);
        nextMixSeenParts.push(...res.nextPoolSeenIds);
        if (res.exhausted) exhaustedReshuffle = true;
      } else {
        const mSeenSet = new Set(mSeen);
        const mById = new Map(mPool.map((q) => [q.id, q]));
        unseenRes.push(...mPool.filter((q) => !mSeenSet.has(q.id)));
        olderRes.push(...mSeen.map((id) => mById.get(id)!).filter(Boolean));
        nextMixSeenParts.push(...mSeen);
      }
    }

    // Interleave drawn cards across modeRotation so consecutive rounds stay varied
    const deck: GameQuestion[] = [];
    let turn = 0;
    while (deck.length < effectiveCount && turn < effectiveCount * MIX_MODES.length + 4) {
      const m = modeRotation[turn % modeRotation.length];
      turn += 1;
      if (drawnByMode[m].length > 0) {
        deck.push(drawnByMode[m].shift()!);
      }
    }

    // Never place hot_seat on the 2x Finale slot so every player competes equally in the finale
    if (deck.length >= 3 && deck[deck.length - 1].mode === "hot_seat") {
      for (let i = deck.length - 2; i >= 0; i--) {
        if (deck[i].mode !== "hot_seat") {
          [deck[i], deck[deck.length - 1]] = [deck[deck.length - 1], deck[i]];
          break;
        }
      }
    }

    const reserve = [
      ...shuffleArray(unseenRes, rng),
      ...shuffleArray(olderRes, rng),
      ...shuffleArray(recentRes, rng),
    ];

    const updatedSeenIds = dedupeKeepLatest([
      ...otherPoolSeenIds,
      ...nextMixSeenParts,
    ]);

    return { deck, reserve, updatedSeenIds, exhaustedReshuffle };
  }

  const poolSeenChronological = cleanAllSeen.filter((id) => poolIds.has(id));
  const res = drawFromSingleModePool(pool, effectiveCount, poolSeenChronological, rng);

  const reserve = [
    ...res.unseenReserve,
    ...res.olderSeenReserve,
    ...res.recentSeenReserve,
  ];
  const updatedSeenIds = dedupeKeepLatest([
    ...otherPoolSeenIds,
    ...res.nextPoolSeenIds,
  ]);

  return {
    deck: res.deck,
    reserve,
    updatedSeenIds,
    exhaustedReshuffle: res.exhausted,
  };
}
