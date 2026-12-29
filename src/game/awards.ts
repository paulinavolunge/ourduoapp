import type {
  BlitzSubmission,
  CompatibilityBreakdown,
  GameAward,
  GameQuestion,
  GameSessionState,
  LeaderboardEntry,
  PairwiseCompatibility,
  PlayerStats,
} from "@/game/types";

export function createEmptyPlayerStats(): PlayerStats {
  return {
    correctPredictions: 0,
    predictionAttempts: 0,
    timesPredictedCorrectly: 0,
    timesInHotSeatOrTarget: 0,
    votesReceived: 0,
    selfVotes: 0,
    consensusHits: 0,
    hotStreak: 0,
    twinTelepathies: 0,
    fastestBlitzAvgMs: 0,
  };
}

export function buildLeaderboard(session: GameSessionState): LeaderboardEntry[] {
  const sorted = [...session.players]
    .map((player) => ({
      player,
      score: session.scores[player.id] ?? 0,
      stats: session.stats[player.id] ?? createEmptyPlayerStats(),
    }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.stats.correctPredictions !== a.stats.correctPredictions) {
        return b.stats.correctPredictions - a.stats.correctPredictions;
      }
      if (b.stats.consensusHits !== a.stats.consensusHits) {
        return b.stats.consensusHits - a.stats.consensusHits;
      }
      return a.player.name.localeCompare(b.player.name);
    });

  const scoreCounts = new Map<number, number>();
  for (const item of sorted) {
    scoreCounts.set(item.score, (scoreCounts.get(item.score) ?? 0) + 1);
  }

  let lastScore: number | null = null;
  let lastRank = 0;

  return sorted.map((item, idx) => {
    const rank = item.score === lastScore ? lastRank : idx + 1;
    lastScore = item.score;
    lastRank = rank;
    return {
      ...item,
      rank,
      isTied: (scoreCounts.get(item.score) ?? 0) > 1,
    };
  });
}

function topIdsBy(
  session: GameSessionState,
  selector: (playerId: string, stats: PlayerStats) => number,
  minValue = 1
): { ids: string[]; value: number } {
  let maxVal = minValue - 1;
  let ids: string[] = [];
  for (const player of session.players) {
    const st = session.stats[player.id] ?? createEmptyPlayerStats();
    const val = selector(player.id, st);
    if (val > maxVal) {
      maxVal = val;
      ids = [player.id];
    } else if (val === maxVal && val >= minValue) {
      ids.push(player.id);
    }
  }
  return { ids: maxVal >= minValue ? ids : [], value: maxVal };
}

function lowIdsBy(
  session: GameSessionState,
  filter: (st: PlayerStats) => boolean,
  selector: (st: PlayerStats) => number
): { ids: string[]; value: number } {
  let minVal = Number.POSITIVE_INFINITY;
  let ids: string[] = [];
  for (const player of session.players) {
    const st = session.stats[player.id] ?? createEmptyPlayerStats();
    if (!filter(st)) continue;
    const val = selector(st);
    if (val < minVal) {
      minVal = val;
      ids = [player.id];
    } else if (val === minVal) {
      ids.push(player.id);
    }
  }
  return { ids: Number.isFinite(minVal) ? ids : [], value: minVal };
}

export function buildAwards(session: GameSessionState): GameAward[] {
  const awards: GameAward[] = [];
  const nameOf = (id: string) =>
    session.players.find((p) => p.id === id)?.name ?? "Someone";
  const formatNames = (ids: string[]) =>
    ids.length === 1 ? nameOf(ids[0]) : ids.map(nameOf).join(" & ");

  if (session.mode === "hot_seat" || session.mode === "mind_reader") {
    const bestReader = topIdsBy(session, (_id, st) => st.correctPredictions, 1);
    if (bestReader.ids.length > 0) {
      awards.push({
        id: "psychic-menace",
        title: "Certified Mind Reader",
        emoji: "🔮",
        playerIds: bestReader.ids,
        subtitle: `${formatNames(bestReader.ids)} nailed ${bestReader.value} secret ${bestReader.value === 1 ? "read" : "reads"}.`,
        tone: "cobalt",
      });
    }

    const twin = topIdsBy(session, (_id, st) => st.twinTelepathies, 1);
    if (twin.ids.length > 0) {
      awards.push({
        id: "shared-braincell",
        title: "Shared Braincell",
        emoji: "🧠",
        playerIds: twin.ids,
        subtitle: `Same answer + right guess ${twin.value}×! Spooky sync.`,
        tone: "teal",
      });
    }

    const openBook = topIdsBy(session, (_id, st) => st.timesPredictedCorrectly, 1);
    const mystery = lowIdsBy(
      session,
      (st) => st.timesInHotSeatOrTarget >= 1,
      (st) => st.timesPredictedCorrectly / Math.max(1, st.timesInHotSeatOrTarget)
    );

    if (openBook.ids.length > 0) {
      awards.push({
        id: "open-book",
        title: "Total Open Book",
        emoji: "📖",
        playerIds: openBook.ids,
        subtitle: `Everyone saw straight through ${formatNames(openBook.ids)}.`,
        tone: "primary",
      });
    }

    if (
      mystery.ids.length > 0 &&
      !(mystery.ids.length === openBook.ids.length && mystery.ids.every((id) => openBook.ids.includes(id)))
    ) {
      awards.push({
        id: "international-mystery",
        title: "Unreadable Enigma",
        emoji: "🕵️",
        playerIds: mystery.ids,
        subtitle: `${formatNames(mystery.ids)} kept the room totally guessing.`,
        tone: "marigold",
      });
    }
  }

  if (session.mode === "most_likely_to") {
    const mostVoted = topIdsBy(session, (_id, st) => st.votesReceived, 1);
    if (mostVoted.ids.length > 0) {
      awards.push({
        id: "main-character",
        title: "Main Character Energy",
        emoji: "🎯",
        playerIds: mostVoted.ids,
        subtitle: `${formatNames(mostVoted.ids)} took ${mostVoted.value} total ${mostVoted.value === 1 ? "nomination" : "nominations"}.`,
        tone: "primary",
      });
    }

    const selfVoter = topIdsBy(session, (_id, st) => st.selfVotes, 1);
    if (selfVoter.ids.length > 0) {
      awards.push({
        id: "self-reporter",
        title: "Honest Suspect",
        emoji: "🙋",
        playerIds: selfVoter.ids,
        subtitle: `Self-reported ${selfVoter.value}× without blinking.`,
        tone: "marigold",
      });
    }

    const hiveMind = topIdsBy(session, (_id, st) => st.consensusHits, 1);
    if (hiveMind.ids.length > 0) {
      awards.push({
        id: "hive-mind",
        title: "Room Read Champion",
        emoji: "⚡",
        playerIds: hiveMind.ids,
        subtitle: `Landed on the winning vote ${hiveMind.value}×.`,
        tone: "teal",
      });
    }
  }

  if (session.mode === "this_or_that") {
    const fastest = lowIdsBy(
      session,
      (st) => st.fastestBlitzAvgMs > 0,
      (st) => st.fastestBlitzAvgMs
    );
    if (fastest.ids.length > 0) {
      awards.push({
        id: "quick-draw",
        title: "Fastest Gut Instinct",
        emoji: "⚡",
        playerIds: fastest.ids,
        subtitle: `Averaged ${(fastest.value / 1000).toFixed(1)}s per dilemma!`,
        tone: "marigold",
      });
    }

    const hiveMind = topIdsBy(session, (_id, st) => st.consensusHits, 1);
    if (hiveMind.ids.length > 0) {
      awards.push({
        id: "wavelength-mvp",
        title: "Vibe Magnet",
        emoji: "🧲",
        playerIds: hiveMind.ids,
        subtitle: `Matched the group on ${hiveMind.value} choices.`,
        tone: "cobalt",
      });
    }
  }

  if (awards.length === 0 && session.players.length > 0) {
    const board = buildLeaderboard(session);
    const winners = board.filter((b) => b.rank === 1).map((b) => b.player.id);
    awards.push({
      id: "chaos-award",
      title: "Certified Chaos Crew",
      emoji: "🎉",
      playerIds: winners,
      subtitle: "Zero predictability, maximum laughs.",
      tone: "primary",
    });
  }

  return awards.slice(0, 4);
}

export function buildCompatibilityBreakdown(
  session: GameSessionState
): CompatibilityBreakdown | null {
  if (session.mode !== "this_or_that" || session.players.length < 2) {
    return null;
  }

  const pickMaps = new Map<string, Map<string, 0 | 1>>();
  for (const player of session.players) {
    const sub = session.submissions[player.id] as BlitzSubmission | undefined;
    const map = new Map<string, 0 | 1>();
    if (sub && sub.kind === "this_or_that") {
      for (const pick of sub.picks) {
        map.set(pick.questionId, pick.optionIndex);
      }
    }
    pickMaps.set(player.id, map);
  }

  const pairs: PairwiseCompatibility[] = [];
  for (let i = 0; i < session.players.length; i++) {
    for (let j = i + 1; j < session.players.length; j++) {
      const pA = session.players[i];
      const pB = session.players[j];
      const mapA = pickMaps.get(pA.id)!;
      const mapB = pickMaps.get(pB.id)!;
      let matched = 0;
      let total = 0;
      for (const q of session.questions) {
        const a = mapA.get(q.id);
        const b = mapB.get(q.id);
        if (a !== undefined && b !== undefined) {
          total += 1;
          if (a === b) matched += 1;
        }
      }
      pairs.push({
        playerAId: pA.id,
        playerBId: pB.id,
        matchedCount: matched,
        totalCount: total,
        percent: total > 0 ? Math.round((matched / total) * 100) : 0,
      });
    }
  }

  const overallPercent =
    pairs.length > 0
      ? Math.round(pairs.reduce((acc, p) => acc + p.percent, 0) / pairs.length)
      : 0;

  const maxPct = pairs.reduce((m, p) => Math.max(m, p.percent), 0);
  const minPct = pairs.reduce((m, p) => Math.min(m, p.percent), 100);
  const twins = pairs.filter((p) => p.percent === maxPct);
  const opposites =
    minPct < maxPct ? pairs.filter((p) => p.percent === minPct) : [];

  let mostDivisiveQuestion: GameQuestion | null = null;
  let smallestDiff = Number.POSITIVE_INFINITY;
  for (const q of session.questions) {
    let aCount = 0;
    let bCount = 0;
    for (const p of session.players) {
      const v = pickMaps.get(p.id)?.get(q.id);
      if (v === 0) aCount += 1;
      if (v === 1) bCount += 1;
    }
    if (aCount + bCount === 0) continue;
    const diff = Math.abs(aCount - bCount);
    if (diff < smallestDiff) {
      smallestDiff = diff;
      mostDivisiveQuestion = q;
    }
  }

  const matchedQuestions: CompatibilityBreakdown["matchedQuestions"] = [];
  const differentQuestions: CompatibilityBreakdown["differentQuestions"] = [];
  const isTwoPlayer = session.players.length === 2;

  if (isTwoPlayer) {
    const [pA, pB] = session.players;
    const mapA = pickMaps.get(pA.id)!;
    const mapB = pickMaps.get(pB.id)!;
    for (const q of session.questions) {
      const a = mapA.get(q.id);
      const b = mapB.get(q.id);
      if (a === undefined || b === undefined || !q.options) continue;
      if (a === b) {
        matchedQuestions.push({ question: q, optionText: q.options[a] });
      } else {
        differentQuestions.push({
          question: q,
          playerAChoice: q.options[a],
          playerBChoice: q.options[b],
        });
      }
    }
  }

  let verdictTitle: string;
  let verdictSubtitle: string;
  if (isTwoPlayer) {
    if (overallPercent >= 86) {
      verdictTitle = "One Shared Braincell";
      verdictSubtitle = "Scary levels of sync. Are you sure you aren't clones?";
    } else if (overallPercent >= 71) {
      verdictTitle = "Synced Up Soulmates";
      verdictSubtitle = "Same wavelength almost everywhere — with just enough spice.";
    } else if (overallPercent >= 43) {
      verdictTitle = "Chaotic Balance";
      verdictSubtitle = "Half mind-meld, half lively debate. Prime road-trip duo.";
    } else if (overallPercent >= 20) {
      verdictTitle = "Electric Opposites";
      verdictSubtitle = "You keep life interesting by almost never agreeing.";
    } else {
      verdictTitle = "Two Separate Planets";
      verdictSubtitle = "Remarkable commitment to opposite instincts!";
    }
  } else {
    if (overallPercent >= 75) {
      verdictTitle = "Telepathic Squad";
      verdictSubtitle = "Your whole table shares one unstoppable instinct.";
    } else if (overallPercent >= 55) {
      verdictTitle = "Mostly In Sync";
      verdictSubtitle = "Solid common ground with a couple glorious holdouts.";
    } else {
      verdictTitle = "Glorious Debate Club";
      verdictSubtitle = "Zero groupthink detected — dinner debates guaranteed.";
    }
  }

  return {
    isTwoPlayer,
    overallPercent,
    verdictTitle,
    verdictSubtitle,
    pairs,
    twins,
    opposites,
    mostDivisiveQuestion,
    matchedQuestions,
    differentQuestions,
  };
}
