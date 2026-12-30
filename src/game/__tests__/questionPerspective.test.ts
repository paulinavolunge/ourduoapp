import { describe, expect, it } from "vitest";
import { QUESTIONS } from "@/data/questions";
import { formatMindReaderTargetPrompt, formatQuestionPrompt, getRevealPrompt } from "@/game/engine";
import { getFilteredPool } from "@/game/deck";
import type { Audience, PlayableCardMode } from "@/game/types";

const FIRST_PERSON_RE = /\b(i|i'm|i'd|i'll|i've|me|my|mine|myself|we|we're|we'd|we'll|us|our|ours)\b/i;
const SECOND_PERSON_RE = /\b(you|you're|you'd|you'll|you've|your|yours|yourself)\b/i;

describe("Question perspective & quality regression suite", () => {
  it("contains 240+ genuinely unique questions with valid options for every mode", () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(240);
    const ids = new Set<string>();
    const normalizedPrompts = new Set<string>();

    for (const q of QUESTIONS) {
      expect(ids.has(q.id), `Duplicate id: ${q.id}`).toBe(false);
      ids.add(q.id);
      expect(q.audiences.length).toBeGreaterThanOrEqual(1);

      const primaryPrompt = (q.selfPrompt ?? q.prompt ?? "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ");
      expect(primaryPrompt.length, `Empty prompt on ${q.id}`).toBeGreaterThan(5);
      expect(
        normalizedPrompts.has(primaryPrompt),
        `Duplicate prompt on ${q.id}: ${primaryPrompt}`
      ).toBe(false);
      normalizedPrompts.add(primaryPrompt);

      if (q.mode === "hot_seat") {
        expect(q.selfPrompt, q.id).toBeTruthy();
        expect(q.guessPrompt, q.id).toContain("{player}");
        expect(q.revealPrompt, q.id).toBeTruthy();
        expect(q.options?.length, q.id).toBe(4);
      } else if (q.mode === "mind_reader") {
        expect(q.selfPrompt, q.id).toBeTruthy();
        expect(q.targetPrompt, q.id).toContain("{target}");
        expect(q.revealPrompt, q.id).toBeTruthy();
        expect(q.options?.length, q.id).toBe(4);
        // Mind Reader must never use partner placeholders since both answer the same prompt
        expect(q.selfPrompt).not.toContain("{partner}");
        expect(q.targetPrompt).not.toContain("{partner}");
      } else if (q.mode === "this_or_that") {
        expect(q.options?.length, q.id).toBe(2);
        expect((q.prompt ?? "").length, q.id).toBeLessThanOrEqual(50);
      } else if (q.mode === "most_likely_to") {
        expect(q.prompt, q.id).toBeTruthy();
        expect(q.options).toBeUndefined();
      }
    }
  });

  it("ensures every option string is short, aloud-readable, and 100% pronoun-free", () => {
    for (const q of QUESTIONS) {
      if (!q.options) continue;
      for (const opt of q.options) {
        expect(opt.trim().length, `${q.id} empty option`).toBeGreaterThan(2);
        expect(opt.length, `${q.id} too long: ${opt}`).toBeLessThanOrEqual(42);
        expect(FIRST_PERSON_RE.test(opt), `${q.id} 1st-person pronoun in option "${opt}"`).toBe(false);
        expect(SECOND_PERSON_RE.test(opt), `${q.id} 2nd-person pronoun in option "${opt}"`).toBe(false);
      }
    }
  });

  it("ensures revealPrompt is neutral third-person with zero unresolved placeholders or I/you pronouns", () => {
    for (const q of QUESTIONS) {
      const rendered = getRevealPrompt(q, { playerName: "Alex", partnerName: "Sam" });
      expect(rendered.includes("{"), `${q.id} unresolved placeholder: ${rendered}`).toBe(false);
      expect(FIRST_PERSON_RE.test(rendered), `${q.id} 1st-person in reveal: ${rendered}`).toBe(false);
      expect(SECOND_PERSON_RE.test(rendered), `${q.id} 2nd-person in reveal: ${rendered}`).toBe(false);
    }
  });

  it("keeps Alex/Sam hot_seat & partnerScoped prompts pointing to the exact same subject", () => {
    const surpriseQ = QUESTIONS.find((q) => q.id === "hs-c-06")!;
    expect(surpriseQ).toBeDefined();

    // Alex is in the Hot Seat; Sam predicts Alex
    const alexView = formatQuestionPrompt(surpriseQ, "hot_seat", {
      playerName: "Alex",
      partnerName: "Sam",
    });
    const samView = formatQuestionPrompt(surpriseQ, "guesser", {
      playerName: "Alex",
      partnerName: "Sam",
    });
    const revealView = getRevealPrompt(surpriseQ, {
      playerName: "Alex",
      partnerName: "Sam",
    });

    expect(alexView).toBe("How do you accidentally give away a surprise?");
    expect(samView).toBe("How does Alex accidentally give away a surprise?");
    expect(revealView).toBe("How Alex accidentally gives away a surprise");
    // Sam must NOT be asked how Alex realizes Sam is planning a surprise!
    expect(samView.toLowerCase()).not.toContain("sam");
    expect(samView.toLowerCase()).toContain("alex");

    // Verify all non-partnerScoped hot_seat questions keep the subject purely on Alex
    for (const hq of QUESTIONS.filter((q) => q.mode === "hot_seat" && !q.partnerScoped)) {
      const host = formatQuestionPrompt(hq, "hot_seat", { playerName: "Alex", partnerName: "Sam" });
      const guesser = formatQuestionPrompt(hq, "guesser", { playerName: "Alex", partnerName: "Sam" });
      const reveal = getRevealPrompt(hq, { playerName: "Alex", partnerName: "Sam" });
      expect(host, hq.id).not.toContain("{");
      expect(guesser, hq.id).toContain("Alex");
      expect(guesser.toLowerCase(), hq.id).not.toContain("sam");
      expect(guesser, hq.id).not.toContain("{");
      expect(reveal, hq.id).toContain("Alex");
      expect(reveal, hq.id).not.toContain("{");
    }

    // Verify partnerScoped questions resolve consistently across host/guesser/reveal
    const partnerQuestions = QUESTIONS.filter((q) => q.partnerScoped);
    expect(partnerQuestions.length).toBeGreaterThanOrEqual(6);
    for (const pq of partnerQuestions) {
      expect(pq.audiences).toEqual(["couples"]);
      const host = formatQuestionPrompt(pq, "hot_seat", { playerName: "Alex", partnerName: "Sam" });
      const guesser = formatQuestionPrompt(pq, "guesser", { playerName: "Alex", partnerName: "Sam" });
      const reveal = getRevealPrompt(pq, { playerName: "Alex", partnerName: "Sam" });

      expect(host).toContain("Sam");
      expect(host).not.toContain("{");
      expect(guesser).toContain("Alex");
      expect(guesser).not.toContain("{");
      expect(reveal).toContain("Alex");
      expect(reveal).toContain("Sam");
      expect(reveal).not.toContain("{");
    }
  });

  it("renders Mind Reader step 1 & step 2 cleanly with zero unresolved tokens", () => {
    for (const q of QUESTIONS.filter((item) => item.mode === "mind_reader")) {
      const step1 = formatQuestionPrompt(q, "mind_reader", { targetName: "Jordan" });
      const step2 = formatMindReaderTargetPrompt(q, "Jordan");
      expect(step1).not.toContain("{");
      expect(step2).toContain("Jordan");
      expect(step2).not.toContain("{");
    }
  });

  it("strictly isolates couples-only questions from friends and family and guarantees >= 20 per audience/mode", () => {
    const couplesOnly = QUESTIONS.filter(
      (q) => q.audiences.length === 1 && q.audiences[0] === "couples"
    );
    expect(couplesOnly.length).toBeGreaterThanOrEqual(80);
    for (const q of couplesOnly) {
      expect(q.audiences.includes("family")).toBe(false);
      expect(q.audiences.includes("friends")).toBe(false);
    }

    const audiences: Audience[] = ["couples", "friends", "family"];
    const modes: PlayableCardMode[] = ["hot_seat", "most_likely_to", "mind_reader", "this_or_that"];
    for (const a of audiences) {
      for (const m of modes) {
        expect(getFilteredPool(QUESTIONS, a, m).length, `${a}/${m}`).toBeGreaterThanOrEqual(20);
      }
    }
  });
});
