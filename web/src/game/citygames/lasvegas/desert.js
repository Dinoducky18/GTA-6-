// Las Vegas (round 22): "Dry Lake Dash", a race by car through gates in the open desert round the city.
// The course is found by rule, once: it starts where a street leaves town for the desert of the belt
// (data/cities/lasvegas.js belt: the four desert districts), and its gates stand on a loop that runs out into
// the desert, round and back, each on dry land in the desert. Of the streets that leave town, the one whose
// loop lies farthest from every road is taken. No coordinate is written here.
import { DISTRICTS } from '../../../world/plan.js';
import { usd } from '../../prices.js';

const GATES = 8, OUT = 380, WIDE = 250, GATE_R = 16;
const PAY = { GOLD: usd('reward', 3000), SILVER: usd('reward', 1800), BRONZE: usd('reward', 1000) };      // (round 31: 2026 dollars, prices.js)
const mmss = (s) => { const m = Math.floor(s / 60), ss = Math.floor(s % 60); return `${m}:${ss < 10 ? '0' : ''}${ss}`; };

// the course: { start: { x, z, yaw } (the marker, in the lane), gates: [{ x, z }], labels, length, par } or null
export function findCourse(game, CG) {
    const w = game.world, plan = w.plan;
    const desert = (x, z) => { const d = DISTRICTS[plan.district(x, z)]; return !!(d && d.belt && d.kind === 'forest'); };
    const dry = (x, z) => desert(x, z) && plan.heightAt(x, z) > 0.3 && w.onLand(x, z);
    // the streets that cross from town into the desert
    const cross = [];
    for (const e of plan.edges) {
        if (!e || e.overWater || e.causeway) continue;
        const A = plan.nodes[e.a], B = plan.nodes[e.b];
        if (!A || !B || A.dead || B.dead) continue;
        const a = desert(A.x, A.z), b = desert(B.x, B.z);
        if (a !== b) cross.push(a ? [B, A] : [A, B]);
    }
    let best = null, bs = -1;
    const step = Math.max(1, Math.floor(cross.length / 48));
    for (let c = 0; c < cross.length; c += step) {
        const inn = cross[c][0], out = cross[c][1], len = Math.hypot(out.x - inn.x, out.z - inn.z);
        if (len < 1) continue;
        const ux = (out.x - inn.x) / len, uz = (out.z - inn.z) / len, cx = out.x + ux * (OUT + 50), cz = out.z + uz * (OUT + 50);
        const gates = []; let score = 0, px = out.x, pz = out.z, ph = plan.heightAt(px, pz), length = 0, ok = true;
        for (let k = 1; k <= GATES && ok; k++) {
            const a = k * 2 * Math.PI / GATES; let found = false;
            for (const f of [1, 0.8, 0.62]) {
                // (the last gate is the first's distance out from the street, whatever the loop's size)
                const fo = k === GATES ? 1 : f, x = cx - ux * Math.cos(a) * OUT * fo - uz * Math.sin(a) * WIDE * f, z = cz - uz * Math.cos(a) * OUT * fo + ux * Math.sin(a) * WIDE * f;
                if (!dry(x, z)) continue;
                const h = plan.heightAt(x, z), d = Math.hypot(x - px, z - pz);
                if (Math.abs(h - ph) > d * 0.22) continue;      // (too steep a way from the gate before)
                const nr = plan.nearestRoad(x, z, 160);
                score += nr ? Math.min(160, nr.dist) : 160;
                gates.push({ x, z }); length += d; px = x; pz = z; ph = h; found = true;
                break;
            }
            ok = found;
        }
        if (!ok || score <= bs) continue;
        bs = score; best = { inn, out, gates, length };
    }
    if (!best) return null;
    const mx = (best.inn.x + best.out.x) / 2, mz = (best.inn.z + best.out.z) / 2, k = CG.kerb(mx, mz, 'lane', 60);
    const start = k && Math.hypot(k.x - mx, k.z - mz) < 30 ? { x: k.x, z: k.z, yaw: Math.atan2(best.out.x - best.inn.x, best.out.z - best.inn.z) } : { x: mx, z: mz, yaw: Math.atan2(best.out.x - best.inn.x, best.out.z - best.inn.z) };
    const length = best.length + Math.hypot(best.gates[0].x - start.x, best.gates[0].z - start.z) - Math.hypot(best.gates[0].x - best.out.x, best.gates[0].z - best.out.z);
    return { start, gates: best.gates, labels: best.gates.map((g, i) => (i === GATES - 1 ? 'The finish' : `Gate ${i + 1} of ${GATES}`)), length, par: Math.round(length / 16) };
}

export function desertDash(CG, game) {
    let course;      // (undefined: not looked for yet; null: this map has no such place)
    const find = () => { if (course === undefined) { try { course = findCourse(game, CG); } catch (e) { console.warn('Dry Lake Dash:', e && e.message); course = null; } } return course; };
    return {
        id: 'lv_desert', name: 'Dry Lake Dash', blurb: 'A race by car through the gates in the open desert', kind: 'drive', color: 0xe8a040, r: 5, unit: 's',
        at: () => { const c = find(); return c ? c.start : null; },
        start(run) {
            const c = find();
            if (!c) { game.ui.message('No course in this desert', 3); return false; }
            run.s = { c, i: 0 };
            return true;
        },
        update(run, dt, cg) {
            const s = run.s, c = s.c, g = cg.game;
            if (g.mode !== 'drive' || !g.vehicle) return 'fail:You left the car';
            if (cg.near(c.gates[s.i], GATE_R)) {
                s.i++;
                if (g.audio) g.audio.beep(1);
                if (s.i >= c.gates.length) {
                    const t = run.t, medal = cg.medal(t, [c.par, c.par * 1.3, c.par * 1.7], true);
                    run.result = { score: t, unit: 's', low: true, pay: PAY[medal] || usd('reward', 400), medal, text: `${mmss(t)} over ${(c.length / 1000).toFixed(1)} km of desert (par ${mmss(c.par)})` };
                    return 'done';
                }
            }
            const p = c.gates[s.i];
            cg.route(p, c.labels[s.i]);
            cg.gate(p, s.i + 1 < c.gates.length ? c.gates[s.i + 1] : null);
            run.timer = run.t; run.note = c.labels[s.i];
            if (run.t > c.par * 6) return 'fail:Out of time';
            return undefined;
        },
        end() {},
        auto(run, cg) { cg.tp(run.s.c.gates[run.s.i]); },
    };
}
