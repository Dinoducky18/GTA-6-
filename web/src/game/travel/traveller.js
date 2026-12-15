// The traveller record and the wallet's rules (round 22). No imports: plain storage and arithmetic.
//
// One record for all cities, in a key of its own ('sbs.traveller.v1'): it is not part of any city's saved
// game, so every city's saves stay as they were and old saves load unchanged.
//   { v: 1, visited: { <city>: times arrived }, flights, moved (dollars carried), fees (dollars paid),
//     stories: { <city>: the ending's name }, pending: [{ to, from, amount, at }] }
// `pending` is money in the air: taken from a character when the flight left, paid to the first character of
// the destination when a game is next started there. It is written before the page reloads, so a closed tab
// or a failed reload loses nothing.
//
// The wallet: at most CAP dollars a flight; the fee is RATE of what is carried (at least MIN), paid on top by
// the character who carries it.

import { usd } from '../prices.js';

export const TRAVEL_KEY = 'sbs.traveller.v1';
// (round 31: 2026 dollars, prices.js) the cap and the steps scale with what the game pays ('reward'); the least fee is a bank fee ('service')
export const WALLET = { cap: usd('reward', 25000), rate: 0.04, min: usd('service', 20), steps: [0, 500, 1000, 2500, 5000, 10000, 25000].map((n) => usd('reward', n)) };

export const feeOf = (n) => (n > 0 ? Math.max(WALLET.min, Math.round(n * WALLET.rate)) : 0);
// the most a character with `money` can carry (the amount and its fee must both be paid)
export function maxCarry(money) {
    money = Math.floor(Number.isFinite(money) ? money : 0);
    let n = Math.min(WALLET.cap, Math.floor(money / (1 + WALLET.rate)));
    while (n > 0 && n + feeOf(n) > money) n--;
    return Math.max(0, n);
}
export const blank = () => ({ v: 1, visited: {}, flights: 0, moved: 0, fees: 0, stories: {}, pending: [] });
const num = (v) => (Number.isFinite(v) && v >= 0 ? v : 0);
// whatever is stored, made whole (a record from an older build, a damaged one, none)
export function clean(r) {
    const o = blank();
    if (!r || typeof r !== 'object') return o;
    if (r.visited && typeof r.visited === 'object') for (const k of Object.keys(r.visited)) o.visited[k] = num(+r.visited[k]);
    o.flights = num(r.flights); o.moved = num(r.moved); o.fees = num(r.fees);
    if (r.stories && typeof r.stories === 'object') for (const k of Object.keys(r.stories)) if (r.stories[k]) o.stories[k] = String(r.stories[k]).slice(0, 80);
    if (Array.isArray(r.pending)) for (const p of r.pending) if (p && typeof p.to === 'string' && Number.isFinite(p.amount) && p.amount > 0) o.pending.push({ to: p.to, from: String(p.from || ''), amount: Math.round(p.amount), at: num(p.at) });
    return o;
}
export function readTraveller() {
    try { const s = window.localStorage.getItem(TRAVEL_KEY); return clean(s ? JSON.parse(s) : null); } catch (e) { return blank(); }
}
// true when it was stored (a full or blocked storage: false, and the caller keeps the money where it is)
export function writeTraveller(r) {
    try { window.localStorage.setItem(TRAVEL_KEY, JSON.stringify(r)); return window.localStorage.getItem(TRAVEL_KEY) !== null; } catch (e) { return false; }
}

// ---- the note a flight leaves for the page that loads next (which city, what was carried): the session's
// storage, and the local one with the time as a fallback (a browser that gives a file:// page no session storage)
const FLAG = 'sbs.flight';
export function leaveFlightNote(n) {
    const s = JSON.stringify({ ...n, at: Date.now() });
    let ok = false;
    try { window.sessionStorage.setItem(FLAG, s); ok = true; } catch (e) { /* the local one */ }
    try { window.localStorage.setItem(FLAG, s); ok = true; } catch (e) { /* none: a bare arrival */ }
    return ok;
}
export function takeFlightNote() {
    let s = null;
    try { s = window.sessionStorage.getItem(FLAG); window.sessionStorage.removeItem(FLAG); } catch (e) { s = null; }
    try { const l = window.localStorage.getItem(FLAG); window.localStorage.removeItem(FLAG); if (!s) s = l; } catch (e) { /* as it is */ }
    if (!s) return null;
    try { const n = JSON.parse(s); return n && typeof n.to === 'string' && Date.now() - (n.at || 0) < 10 * 60 * 1000 ? n : null; } catch (e) { return null; }
}
