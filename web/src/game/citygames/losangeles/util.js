// Small things the Los Angeles activities share: a time as words, money as words, a street vehicle or not,
// the way by road between two points.
import { RouteSearch } from '../../nav.js';

export const clock = (s) => { const m = Math.floor(s / 60), ss = Math.floor(s % 60); return `${m}:${ss < 10 ? '0' : ''}${ss}`; };
export const cash = (n) => '$' + Math.round(n).toLocaleString('en-US');
// a car or a motorbike under the player (not a boat, a plane or a helicopter): the vehicle, or null
export function wheels(game) {
    const v = game.mode === 'drive' ? game.vehicle : null;
    return v && (v.type === 'car' || v.type === 'bike') ? v : null;
}

// The way by road from one point to another, as the route search of the waypoints finds it (nav.js): the
// points where it turns, or null when there is none. yaw: the way a car at the start is facing (not given:
// either way along its street). Not for update(): it makes the list it returns.
let search = null;
export function way(game, from, to, yaw) {
    const plan = game.world.plan;
    if (!search || search.plan !== plan) search = new RouteSearch(plan);
    const facing = yaw !== undefined;
    if (!search.begin(from.x, from.z, to.x, to.z, true, facing ? Math.sin(yaw) : 0, facing ? Math.cos(yaw) : 0)) return null;
    let st = search.state;
    for (let i = 0; i < 600 && st === 'busy'; i++) st = search.step(2000);
    if (st !== 'done') return null;
    const pts = search.points([]);
    return pts.length > 1 ? pts : null;
}
// A point every `gap` metres along a way (the list from way()), and the way's whole length as .len.
export function along(pts, gap) {
    const out = [];
    let len = 0, acc = 0;
    for (let k = 1; k < pts.length; k++) {
        const a = pts[k - 1], b = pts[k], d = Math.hypot(b.x - a.x, b.z - a.z);
        for (let at = gap - acc; at < d; at += gap) out.push({ x: a.x + (b.x - a.x) * at / d, z: a.z + (b.z - a.z) * at / d });
        acc = (acc + d) % gap; len += d;
    }
    out.len = len;
    return out;
}
