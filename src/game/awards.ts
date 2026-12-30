import type {
  BlitzSubmission,
  CompatibilityBreakdown,
  GameAward,
  GameQuestion,
  GameSessionState,
  LeaderboardEntry,
  PairwiseCompatibility,
  PlayerStats,
  SessionSummaryMetrics,
  SurprisingMoment,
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
      const aRate =
        a.stats.predictionAttempts > 0
          ? a.stats.correctPredictions / a.stats.predictionAttempts
          : 0;
      const bRate =
        b.stats.predictionAttempts > 0
          ? b.stats.correctPredictions / b.stats.predictionAttempts
          : 0;
      if (Math.abs(bRate - aRate) > 1e-9) return bRate - aRate;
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

  const hasPredictions = session.players.some(
    (p) => (session.stats[p.id]?.predictionAttempts ?? 0) > 0
  );
  const hasVotes = session.players.some(
    (p) => (session.stats[p.id]?.votesReceived ?? 0) > 0
  );

  if (hasPredictions) {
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
        subtitle: `${formatNames(twin.ids)} matched & predicted ${twin.value}×!`,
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
        subtitle: `Everyone saw right through ${formatNames(openBook.ids)}.`,
        tone: "primary",
      });
    }

    if (
      mystery.ids.length > 0 &&
      !(mystery.ids.length === openBook.ids.length && mystery.ids.every((id) => openBook.ids.includes(id)))
    ) {
      awards.push({
        id: "international-mystery",
        title: "Wildcard Enigma",
        emoji: "🕵️",
        playerIds: mystery.ids,
        subtitle: `${formatNames(mystery.ids)} kept everyone guessing.`,
        tone: "marigold",
      });
    }
  }

  if (hasVotes) {
    const mostVoted = topIdsBy(session, (_id, st) => st.votesReceived, 1);
    if (mostVoted.ids.length > 0) {
      awards.push({
        id: "main-character",
        title: "Main Character Energy",
        emoji: "🎯",
        playerIds: mostVoted.ids,
        subtitle: `${formatNames(mostVoted.ids)} took ${mostVoted.value} total ${mostVoted.value === 1 ? "vote" : "votes"}.`,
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
        subtitle: `${formatNames(selfVoter.ids)} self-reported ${selfVoter.value}×!`,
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
        subtitle: `${formatNames(hiveMind.ids)} called the verdict ${hiveMind.value}×.`,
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
        subtitle: `${formatNames(fastest.ids)} averaged ${(fastest.value / 1000).toFixed(1)}s per pick.`,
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
        subtitle: `${formatNames(hiveMind.ids)} synced on ${hiveMind.value} choices.`,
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

/**
 * Only returns real, non-fabricated accuracy / sync metrics derived strictly from played rounds.
 */
export function computeSessionSummaryMetrics(
  session: GameSessionState
): SessionSummaryMetrics[] {
  const metrics: SessionSummaryMetrics[] = [];
  const totalAttempts = session.players.reduce(
    (sum, p) => sum + (session.stats[p.id]?.predictionAttempts ?? 0),
    0
  );
  const totalCorrect = session.players.reduce(
    (sum, p) => sum + (session.stats[p.id]?.correctPredictions ?? 0),
    0
  );

  if (totalAttempts > 0) {
    const pct = Math.round((totalCorrect / totalAttempts) * 100);
    metrics.push({
      label: "Read Accuracy",
      value: `${pct}%`,
      sublabel: `${totalCorrect} of ${totalAttempts} guesses`,
    });
  }

  const mlRounds = session.roundHistory.filter((r) => r.kind === "most_likely_to");
  if (mlRounds.length > 0) {
    const unanimous = mlRounds.filter((r) => r.isUnanimous).length;
    metrics.push({
      label: "Unanimous Votes",
      value: `${unanimous}/${mlRounds.length}`,
      sublabel: unanimous === mlRounds.length ? "Total hive mind" : "Agreed rounds",
    });
  }

  const compat = buildCompatibilityBreakdown(session);
  if (compat) {
    metrics.push({
      label: compat.isTwoPlayer ? "Compatibility" : "Group Sync",
      value: `${compat.overallPercent}%`,
      sublabel: compat.verdictTitle,
    });
  }

  metrics.push({
    label: "Rounds Played",
    value: `${session.mode === "this_or_that" ? session.questions.length : session.roundHistory.length}`,
    sublabel: session.gameLength === "quick" ? "Quick game" : "Full game",
  });

  return metrics.slice(0, 2);
}

/**
 * Picks the single most surprising real moment from the played match.
 */
export function computeSurprisingMoment(
  session: GameSessionState
): SurprisingMoment | null {
  const nameOf = (id: string) =>
    session.players.find((p) => p.id === id)?.name ?? "Someone";

  // Priority 1: Hot Seat round where ZERO players guessed right
  for (const r of session.roundHistory) {
    if (r.kind === "hot_seat" && r.guesses.every((g) => !g.correct)) {
      const secret = r.question.options?.[r.secretOptionIndex] ?? "";
      return {
        badge: "Biggest Curveball",
        headline: r.displayPrompt,
        detail: `${nameOf(r.hotSeatPlayerId)} picked "${secret}" — nobody saw it coming.`,
      };
    }
  }

  // Priority 2: Twin Telepathy in Mind Reader
  for (const r of session.roundHistory) {
    if (r.kind === "mind_reader") {
      const twin = r.entries.find((e) => e.twinTelepathy);
      if (twin) {
        const opt = r.question.options?.[twin.targetActualOptionIndex] ?? "";
        return {
          badge: "Uncanny Mind-Meld",
          headline: r.displayPrompt,
          detail: `${nameOf(twin.playerId)} & ${nameOf(twin.targetPlayerId)} both picked "${opt}" and called it.`,
        };
      }
    }
  }

  // Priority 3: Unanimous Most Likely To roast
  for (const r of session.roundHistory) {
    if (r.kind === "most_likely_to" && r.isUnanimous && r.winnerIds[0]) {
      return {
        badge: "Unanimous Verdict",
        headline: r.displayPrompt,
        detail: `Every single vote pointed straight at ${nameOf(r.winnerIds[0])}.`,
      };
    }
  }

  // Priority 4: Most divisive Blitz prompt
  for (const r of session.roundHistory) {
    if (r.kind === "this_or_that") {
      const split = r.prompts.find((p) => p.optionAVoters.length > 0 && p.optionBVoters.length > 0);
      if (split && split.question.options) {
        return {
          badge: "Biggest Split",
          headline: split.question.prompt,
          detail: `"${split.question.options[0]}" (${split.optionAVoters.length}) vs "${split.question.options[1]}" (${split.optionBVoters.length}).`,
        };
      }
    }
  }

  // Priority 5: First Hot Seat reveal where everyone nailed it
  for (const r of session.roundHistory) {
    if (r.kind === "hot_seat" && r.isAllCorrect) {
      const secret = r.question.options?.[r.secretOptionIndex] ?? "";
      return {
        badge: "Total Open Book",
        headline: r.displayPrompt,
        detail: `Everyone immediately knew ${nameOf(r.hotSeatPlayerId)} would pick "${secret}".`,
      };
    }
  }

  return null;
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
    if (overallPercent >= 85) {
      verdictTitle = "One Shared Braincell";
      verdictSubtitle = "Scary levels of sync. Practically finishing sentences.";
    } else if (overallPercent >= 66) {
      verdictTitle = "Seriously In Sync";
      verdictSubtitle = "Same wavelength almost everywhere — with a little spice.";
    } else if (overallPercent >= 40) {
      verdictTitle = "Chaotic Balance";
      verdictSubtitle = "Half mind-meld, half lively dinner debate.";
    } else if (overallPercent >= 20) {
      verdictTitle = "Electric Opposites";
      verdictSubtitle = "Almost zero overlap — never a boring day.";
    } else {
      verdictTitle = "Two Separate Planets";
      verdictSubtitle = "Remarkable dedication to opposite instincts!";
    }
  } else {
    if (overallPercent >= 75) {
      verdictTitle = "Telepathic Squad";
      verdictSubtitle = "The whole table shares one unstoppable instinct.";
    } else if (overallPercent >= 55) {
      verdictTitle = "Mostly In Sync";
      verdictSubtitle = "Solid common ground with a couple glorious holdouts.";
    } else {
      verdictTitle = "Glorious Debate Club";
      verdictSubtitle = "Zero groupthink detected — good luck picking dinner.";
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
