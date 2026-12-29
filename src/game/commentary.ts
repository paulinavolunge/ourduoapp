import type { Audience } from "@/game/types";

export type CommentaryBucket =
  | "hot_seat_all_right"
  | "hot_seat_most_right"
  | "hot_seat_split"
  | "hot_seat_none_right"
  | "most_likely_unanimous"
  | "most_likely_majority"
  | "most_likely_tie"
  | "most_likely_chaos_split"
  | "most_likely_self_double"
  | "mind_reader_perfect"
  | "mind_reader_twin"
  | "mind_reader_partial"
  | "mind_reader_none"
  | "blitz_high_sync"
  | "blitz_mixed"
  | "blitz_opposite";

const SHARED_LINES: Record<CommentaryBucket, string[]> = {
  hot_seat_all_right: [
    "Okay, who's been reading whose diary?",
    "Not even a poker face could save {player}.",
    "Total mind-meld. You guys spend way too much time together.",
  ],
  hot_seat_most_right: [
    "Majority cracked the code on {player}!",
    "{player} is officially easier to read than a restaurant menu.",
    "Pretty impressive — {player} has tells.",
  ],
  hot_seat_split: [
    "Half the table knows {player}. Half just met them today.",
    "The room is officially divided on {player} lore.",
    "Ooh, somebody just unlocked a new fun fact about {player}.",
  ],
  hot_seat_none_right: [
    "Nobody saw that coming.",
    "Plot twist of the night! {player} stays unpredictable.",
    "Zero correct guesses. {player} just won the mystery award.",
  ],
  most_likely_unanimous: [
    "Zero hesitation. Case closed.",
    "Guilty as charged — unanimous verdict!",
    "Didn't even need to deliberate on that one.",
  ],
  most_likely_majority: [
    "The vote is in — {winner} takes the crown.",
    "Sorry {winner}, the evidence was overwhelming.",
    "Majority rules, and {winner} can't argue with math.",
  ],
  most_likely_tie: [
    "Deadlock! {winners} share the spotlight today.",
    "Two suspects, zero clarity. Iconic tie.",
    "Even the voters couldn't pick just one chaos icon.",
  ],
  most_likely_chaos_split: [
    "Total anarchy — not a single vote matched!",
    "Well, nobody agrees on anything tonight.",
    "Pure courtroom chaos. Recount immediately!",
  ],
  most_likely_self_double: [
    "Double confession! You both turned yourselves in.",
    "Respect the brutal honesty from both sides.",
  ],
  mind_reader_perfect: [
    "Okay, who's been reading whose diary?",
    "Scary accuracy. Every single read landed!",
    "Are you guys secretly rehearsing before this?",
  ],
  mind_reader_twin: [
    "Same answer AND right guess! Spooky levels of sync.",
    "One shared braincell spotted in the wild.",
    "Twin energy unlocked — that was uncanny.",
  ],
  mind_reader_partial: [
    "Some psychic legends, some wild guesses!",
    "A few nailed it, a few got totally curveballed.",
    "Half telepathy, half comedy.",
  ],
  mind_reader_none: [
    "Nobody saw that coming.",
    "Zero reads hit! Everyone is keeping secrets tonight.",
    "Plot twist! Time to catch up on each other's brains.",
  ],
  blitz_high_sync: [
    "Your instincts are eerily synced up.",
    "Basically one braincell running on fast mode.",
  ],
  blitz_mixed: [
    "Half mind-meld, half lively dinner debate.",
    "Just enough agreement — and just enough spice.",
  ],
  blitz_opposite: [
    "Wildly opposite instincts. Zero groupthink detected!",
    "Wait… did you even read the same choices?",
  ],
};

const AUDIENCE_LINES: Partial<Record<Audience, Partial<Record<CommentaryBucket, string[]>>>> = {
  couples: {
    hot_seat_none_right: [
      "Apparently you've been dating a stranger.",
      "Nobody saw that coming — date night debrief required!",
    ],
    hot_seat_all_right: [
      "Okay, who's been reading whose diary?",
      "Certified power couple energy right there.",
    ],
    most_likely_chaos_split: [
      "Spider-Man pointing meme! You blamed each other instantly.",
      "Apparently you've been dating a stranger.",
    ],
    mind_reader_none: [
      "Apparently you've been dating a stranger.",
      "Twist! Turns out there's still plenty to learn.",
    ],
  },
  friends: {
    hot_seat_none_right: [
      "That friendship just took a plot twist.",
      "Nobody saw that coming — group chat is gonna remember this.",
    ],
    most_likely_unanimous: [
      "The group chat has spoken. Unanimous roast!",
      "Instant consensus — sorry {winner}, no defense allowed.",
    ],
    most_likely_majority: [
      "That friendship just took a plot twist.",
      "The jury says {winner} owns this title forever.",
    ],
    mind_reader_none: [
      "That friendship just took a plot twist.",
      "Zero hits — fake friends or legendary poker faces?",
    ],
  },
  family: {
    most_likely_unanimous: [
      "The family has spoken.",
      "Even across generations, everyone knew instantly!",
    ],
    most_likely_majority: [
      "The family has spoken. Sorry {winner}!",
      "Classic family lore just got confirmed.",
    ],
    hot_seat_none_right: [
      "Nobody saw that coming — the family is shocked!",
      "Plot twist at the kitchen table!",
    ],
  },
};

export interface PickCommentaryResult {
  text: string;
  updatedUsed: string[];
}

export function pickCommentary(
  bucket: CommentaryBucket,
  audience: Audience,
  used: string[],
  vars: { player?: string; winner?: string; winners?: string } = {}
): PickCommentaryResult {
  const audienceExtras = AUDIENCE_LINES[audience]?.[bucket] ?? [];
  const base = SHARED_LINES[bucket] ?? [];
  const pool = [...audienceExtras, ...base];
  const usedSet = new Set(used);

  const unseen = pool.filter((template) => !usedSet.has(template));
  const chosenTemplate =
    unseen.length > 0 ? unseen[0] : pool[used.length % pool.length] ?? "What a round!";

  const text = chosenTemplate
    .replaceAll("{player}", vars.player ?? "them")
    .replaceAll("{winner}", vars.winner ?? "someone")
    .replaceAll("{winners}", vars.winners ?? "two players");

  return {
    text,
    updatedUsed: [...used, chosenTemplate],
  };
}
