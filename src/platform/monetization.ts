/**
 * Lightweight monetization seam for future Android packaging + Google AdMob integration.
 * No live ad SDKs or network requests are included yet.
 *
 * Placement rule: Only consider post-match hooks (between finished games),
 * never during a round, turn handoff, or reveal.
 */

export interface MatchCompletedContext {
  audience: "couples" | "friends" | "family";
  mode: string;
  playerCount: number;
  gamesCompletedTotal: number;
}

export function onMatchCompletedHook(_ctx: MatchCompletedContext): void {
  // Future Capacitor AdMob preload / frequency-cap tracking hook.
}

export function canShowInterstitialBetweenGames(_gamesCompletedTotal: number): boolean {
  // Live ads intentionally disabled for prototype validation.
  return false;
}
