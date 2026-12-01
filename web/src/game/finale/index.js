// The final heist, "The Meridian Job" (game.finale): what the board may offer, the plan, the
// crew's loyalty, the ending, and the rewards. The job itself is a mission of the missions
// system (story/chapters_c1.js FINALE); its steps read the plan from the story's flags:
//   fplan  'tunnel' | 'loud' | 'inside'   the way in (each opened by a prep job)
//   fesc   'car' | 'boat' | 'heli'        the way out (the boat by a prep job; the helicopter
//                                         is a hook for wave C: game.heliGetaway)
//
//   game.finale.options()       { plans: [{ id, name, open, why }], escapes: [...] }
//   game.finale.plan            { plan, esc } chosen on the board (kept in the save)
//   game.finale.choose(k, v)    set the plan or the way out
//   game.finale.board()         open the board (finale/board.js)
//   game.finale.go()            start the job with the plan chosen
//   game.finale.loyalty()       the crew's loyalty: the choices of the chapters (+ crew skills)
//   game.finale.decideEnding()  { key, name, text, score } (sets the flag fending)
//   game.finale.reward()        the money, the property and the unique car (once)
// Kept in the missions' save (state.c1), so it needs no save field of its own.

import { FINALE, LOYALTY, C1_ENDINGS, FINALE_TAKE, UNIQUE_CAR, PREP } from '../story/chapters_c1.js';
import { FinaleBoard } from './board.js';

export const PLANS = [
    { id: 'tunnel', name: 'Quiet: through the storm drain', note: 'Tomas drills up into the vault floor from the drain under the avenue. Slow, silent, nobody upstairs knows.', prep: 'fp_tunnel' },
    { id: 'loud', name: 'Loud: with a distraction', note: 'Dez blacks out the Civic Centre and fills the sky with fireworks; the crew takes the front door while the police look the wrong way.', prep: 'fp_noise' },
    { id: 'inside', name: 'Inside job: the auditor\'s badge', note: 'Lena walks in as the night auditor and opens the vault corridor from the security desk. The best take, if nobody looks twice.', prep: 'fp_inside' },
];
export const ESCAPES = [
    { id: 'car', name: 'By car', note: 'Mara drives the getaway: a fast car, the hills, and the police behind.', prep: null },
    { id: 'boat', name: 'By boat', note: 'A fast boat waiting in the canal. The police wait on the roads.', prep: 'fp_wheels' },
    { id: 'heli', name: 'By helicopter', note: 'A helicopter waits by the vault: fly it, pick the crew up from a roof and lose the police helicopter. (Needs the helicopters: not in the Mini edition.)', prep: null, hook: true },
];

export class Finale {
    constructor(game) {
        this.game = game;
        this.M = game.missions;
        this.boardUi = new FinaleBoard(game, this);
    }
    get st() {
        const s = this.M.state;
        if (!s.c1 || typeof s.c1 !== 'object') s.c1 = {};
        return s.c1;
    }
    get plan() {
        const s = this.st;
        if (!s.plan || typeof s.plan !== 'object') s.plan = {};
        const p = s.plan, o = this.options();
        if (!o.plans.some((x) => x.id === p.plan && x.open)) { const f = o.plans.find((x) => x.open); p.plan = f ? f.id : null; }
        if (!o.escapes.some((x) => x.id === p.esc && x.open)) p.esc = 'car';
        return p;
    }
    options() {
        const M = this.M;
        const plans = PLANS.map((p) => ({ ...p, open: M.isDone(p.prep), why: M.isDone(p.prep) ? '' : `Prep job first: ${M.defs.get(p.prep) ? M.defs.get(p.prep).name : p.prep}` }));
        const heli = this.game.heliGetaway && typeof this.game.heliGetaway.start === 'function';
        const escapes = ESCAPES.map((e) => {
            const open = e.hook ? !!heli : !e.prep || M.isDone(e.prep);
            return { ...e, open, why: open ? '' : e.hook ? 'Coming with the helicopter getaways' : `Prep job first: ${M.defs.get(e.prep) ? M.defs.get(e.prep).name : e.prep}` };
        });
        return { plans, escapes };
    }
    choose(k, v) {
        const o = this.options(), p = this.plan;
        if (k === 'plan' && o.plans.some((x) => x.id === v && x.open)) p.plan = v;
        if (k === 'esc' && o.escapes.some((x) => x.id === v && x.open)) p.esc = v;
        return p;
    }
    // Why the job cannot start now ('' when it can).
    why() {
        const M = this.M, def = M.defs.get(FINALE.id);
        if (!def) return 'No final heist';
        if (M.current) return 'A mission is under way';
        const lock = M.locked(def);
        if (lock) return lock;
        if (!this.plan.plan) return 'Do a prep job first: it opens a way in';
        return '';
    }
    board() { this.boardUi.open(); }
    // Start the job with the plan on the board.
    go(force = false) {
        const M = this.M, p = this.plan, f = M.state.flags;
        if (!force) { const why = this.why(); if (why) { this.game.ui.message(why, 3); return false; } }
        f.fplan = p.plan || 'tunnel'; f.fesc = p.esc || 'car';
        delete f.fending;
        return M.start(FINALE.id, { force: true, board: true });
    }

    // ------------------------------------------------------------------ loyalty and the ending
    // The crew's own loyalty, if another piece keeps one (game.crewSkills): 0..1 or 0..100,
    // a number, a function or a { name: value } table. Maps to -2..+2.
    crewBonus() {
        const cs = this.game.crewSkills;
        let v = typeof cs?.loyalty === 'function' ? (() => { try { return cs.loyalty(); } catch (e) { return null; } })() : cs?.loyalty;
        if (v && typeof v === 'object') { const xs = Object.values(v).filter((x) => Number.isFinite(x)); v = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null; }
        if (!Number.isFinite(v)) return 0;
        const k = v > 1.5 ? v / 100 : v;
        return Math.max(-2, Math.min(2, Math.round((k - 0.5) * 4)));
    }
    loyalty() {
        const f = this.M.state.flags;
        let score = 0;
        const parts = [];
        for (const k of Object.keys(LOYALTY)) { const d = LOYALTY[k][f[k]]; if (Number.isFinite(d) && d) { score += d; parts.push(`${k}:${d > 0 ? '+' : ''}${d}`); } }
        const b = this.crewBonus();
        if (b) { score += b; parts.push(`crew:${b > 0 ? '+' : ''}${b}`); }
        return { score, parts };
    }
    decideEnding() {
        const f = this.M.state.flags, { score } = this.loyalty();
        const key = f.c1_split === 'heavy' && score < 0 ? 'fault' : score >= 4 ? 'together' : score >= 0 ? 'apart' : 'fault';
        f.fending = key;
        return { key, score, ...C1_ENDINGS[key] };
    }

    // ------------------------------------------------------------------ rewards (once, on the first pass)
    reward(res) {
        const g = this.game, M = this.M, s = this.st, f = M.state.flags;
        const lines = [];
        const end = C1_ENDINGS[f.fending] ? { key: f.fending, ...C1_ENDINGS[f.fending] } : this.decideEnding();
        s.ending = end.key; s.finished = true; s.endedAt = Math.round(g.playTime || 0);
        lines.push(`Ending: ${end.name}. ${end.text}`);
        // the take: the plan's, split by who stays (Dez takes two bags in "Fault Lines")
        const plan = f.fplan in FINALE_TAKE ? f.fplan : 'tunnel';
        const take = FINALE_TAKE[plan] * (M.current && M.current.wentLoud ? 0.9 : 1);
        if (res && res.first) {
            const ways = 4, share = Math.round(take / ways), mine = end.key === 'fault' ? Math.round(share * 0.75) : share;
            g.money += mine;
            const R = g.roster;
            if (R) for (let i = 0; i < 4; i++) if (i !== g.who && R.chars[i] && !(end.key === 'fault' && i === 1)) R.chars[i].money += share;
            lines.push(`Take: $${Math.round(take).toLocaleString('en-US')}; your share $${mine.toLocaleString('en-US')}${end.key === 'fault' ? ' (Dez took more than his)' : ''}`);
            // the unique car, in the garage of the home the job paid for
            const car = this.giveCar();
            const home = this.st.carHome && g.property && g.property.byId ? g.property.byId.get(this.st.carHome) : null;
            if (home) this.st.home = home.name;
            lines.push(car ? `${UNIQUE_CAR.name}: ${car}` : `${UNIQUE_CAR.name} could not be delivered (no garage free)`);
            s.rewarded = true;
        }
        lines.push('Free roam: Port Meridian is yours. Replay any chapter from the phone (Story app).');
        // the missions' list shows the ending of the whole story now
        M.state.ending = `c1_${end.key}`;
        return { end, lines };
    }
    giveCar() {
        const g = this.game, P = g.property, rec = { ...UNIQUE_CAR, tune: { ...UNIQUE_CAR.tune } };
        delete rec.name;
        this.st.car = UNIQUE_CAR.name;
        if (P && P.own && P.byId) {
            // a home of whoever is played (the job gives one): its garage
            const ids = Object.keys(P.own).filter((id) => { const site = P.byId.get(id); return site && site.type === 'home'; });
            ids.sort((a, b) => (P.own[b].w === g.who) - (P.own[a].w === g.who));
            for (const id of ids) {
                const site = P.byId.get(id), o = P.own[id];
                if (o.cars.length < site.slots) { o.cars.push(rec); site.ver++; this.st.carHome = id; return `in the garage at ${site.name}`; }
            }
        }
        // no garage: beside the player, his to keep
        try {
            const p = g.playerPos(), k = this.M.where.kerb(p.x + 6, p.z, 'kerb', 200) || { x: p.x + 6, z: p.z, yaw: 0 };
            const car = g.spawnCar(rec.kind, k.x, k.z, k.yaw || 0, { ...rec, owned: true });
            if (car) { car.owned = true; return 'parked beside you'; }
        } catch (e) { /* no car system */ }
        return null;
    }
}

export function installFinale(game) {
    if (!game.missions) return null;
    const F = new Finale(game);
    game.finale = F;
    return F;
}

void PREP;
