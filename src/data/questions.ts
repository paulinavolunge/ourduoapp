import type { GameQuestion } from "@/game/types";
import { HOT_SEAT_QUESTIONS } from "@/data/questions/hotSeat";
import { MOST_LIKELY_QUESTIONS } from "@/data/questions/mostLikelyTo";
import { MIND_READER_QUESTIONS } from "@/data/questions/mindReader";
import { THIS_OR_THAT_QUESTIONS } from "@/data/questions/thisOrThat";

/**
 * Curated, conversational, perspective-verified question bank (252 unique prompts).
 *
 * Breakdown by primary author pool (some neutral prompts are shared across compatible audiences):
 * - Hot Seat:           63 unique (21 Couples, 21 Friends, 21 Family)
 * - Most Likely To:     63 unique (21 Couples, 21 Friends, 21 Family)
 * - Mind Reader:        63 unique (21 Couples, 21 Friends, 21 Family)
 * - This or That Blitz: 63 unique (21 Couples, 21 Friends, 21 Family)
 *
 * Strict invariants verified by automated regression tests:
 * 1. hot_seat: selfPrompt talks to host, guessPrompt talks to guessers about {player},
 *    revealPrompt is neutral third-person (zero "you"/"I"). Same scenario, same subject!
 * 2. mind_reader: selfPrompt (Step 1), targetPrompt (Step 2 about {target}),
 *    revealPrompt (neutral). Zero {partner} placeholders inside mind_reader.
 * 3. Options across ALL modes are short (<= 42 chars), vivid, aloud-readable, and pronoun-free.
 * 4. Couples-only romantic/partner prompts NEVER appear in friends or family.
 */
export const QUESTIONS: GameQuestion[] = [
  ...HOT_SEAT_QUESTIONS,
  ...MOST_LIKELY_QUESTIONS,
  ...MIND_READER_QUESTIONS,
  ...THIS_OR_THAT_QUESTIONS,
];
