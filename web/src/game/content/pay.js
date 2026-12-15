// What a Content pack mission or activity pays (round 31). The pack never names a dollar amount: it names a tier
// ('small', 'medium', 'big', 'finale'), and the money is worked out here from the game's own side jobs
// (missions/data.js MISSIONS: the middle of what they pay), so whoever changes the game's prices (the economy) changes
// the pack's pay with them, with nothing to edit in any pack.
//
//   tierPay(tier)    the dollars a first completion pays
//   tierRep(tier)    the reputation it gives
// (integration, round 31 economy rule) prices.js is imported first and the one fallback figure goes through it: the
// side jobs' pay is already in 2026 dollars (missions/data.js usd('reward', ...)), so the tiers follow it unchanged.
import { usd } from '../prices.js';
import { MISSIONS } from '../missions/data.js';

const K = { small: 0.6, medium: 1, big: 1.7, finale: 3.2 };
const REP = { small: 4, medium: 8, big: 14, finale: 28 };
let base = 0;
function median() {
    if (base) return base;
    const pays = MISSIONS.filter((m) => m.kind !== 'story' && m.reward && Number.isFinite(m.reward.money) && m.reward.money > 0).map((m) => m.reward.money).sort((a, b) => a - b);
    base = pays.length ? pays[Math.floor(pays.length / 2)] : usd('reward', 1500);
    return base;
}
export function tierPay(tier) { return Math.round(median() * (K[tier] || 1) / 50) * 50; }
export function tierRep(tier) { return REP[tier] || 6; }
