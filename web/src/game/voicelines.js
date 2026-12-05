// What people say in play: the townsfolk greet the player when he walks up to them, shout
// when he bumps them or knocks them over with a car, cry out at gunfire and when they are
// hurt, complain when a car is taken, when he drives past too fast, when he waves a gun at
// them or wears a mask, and say what they think of the weather; drivers shout when he hits
// or cuts across them; the police shout when the wanted level rises and their officers are
// out, call the chase on the radio and say so when they lose him; shopkeepers and the
// keepers of the going-out places greet him; and the one he plays says what is on their
// mind (charvoice.js). The lines themselves are in dialogue_*.js, chosen by dialogue.js
// (no line again soon; by persona, district, weather, hour and what the player is doing);
// the queue that keeps them from overlapping is in audio/speech.js; the speaker turns to
// the player and talks with hands, head and mouth (game.people.speak).
//
// It listens at the places where those things already happen (game.onPedHit, peds.shoved /
// peds.shot, police.crime, game.onCarHit) and looks at the wanted level and the people near
// the player a few times a second; nothing here runs per person per frame.

import { POLICE_NAME, CITY_NAME } from '../data/cities/index.js';
import { Dialogue, personaOf, AGE_OF, PERSONAS } from './dialogue.js';
import { voiceKey } from '../audio/speech.js';
import { momentOf, doingOf } from './dialogue_ctx.js';
import { CharVoice } from './charvoice.js';

export function installVoiceLines(game) {
    const V = new VoiceLines(game);
    game.voiceLines = V;
    game.systems.push(V);
    return V;
}

// how each situation is said: the mood, whether it is a reaction ('ped': cuts chatter) or chatter ('greet')
const WAYS = {
    bumped: { kind: 'ped', emo: 'angry', mood: 'angry' },
    hit: { kind: 'ped', emo: 'angry', mood: 'angry' },
    gunfire: { kind: 'ped', emo: 'scared', mood: 'angry' },
    hurt: { kind: 'ped', emo: 'hurt', mood: 'angry' },
    carjack: { kind: 'ped', emo: 'angry', mood: 'angry' },
    speeding: { kind: 'ped', emo: 'angry', mood: 'angry' },
    gunpoint: { kind: 'ped', emo: 'scared', mood: 'angry' },
    wanted: { kind: 'greet', emo: 'calm', mood: 'talk' },
    taxi: { kind: 'greet', emo: 'shout', mood: 'wave' },
    mask: { kind: 'greet', emo: 'joking', mood: 'talk' },
    weather: { kind: 'greet', emo: 'calm', mood: 'talk' },
    greet: { kind: 'greet', emo: 'calm', mood: 'talk' },
    // (round 22: the scenes of street life, game/streetlife.js)
    sceneBusk: { kind: 'greet', emo: 'joking', mood: 'talk' }, sceneFilm: { kind: 'greet', emo: 'calm', mood: 'talk' }, scenePhoto: { kind: 'greet', emo: 'joking', mood: 'talk' },
    sceneProtest: { kind: 'greet', emo: 'shout', mood: 'angry' }, sceneCart: { kind: 'greet', emo: 'calm', mood: 'talk' }, sceneWedding: { kind: 'greet', emo: 'joking', mood: 'talk' },
    sceneBus: { kind: 'greet', emo: 'calm', mood: 'talk' }, sceneArgue: { kind: 'ped', emo: 'angry', mood: 'angry' },
};

export class VoiceLines {
    constructor(game) {
        this.game = game;
        this.perfName = 'voices';
        this.t = 0;
        this.scanT = 0;
        this.wanted = 0;
        this.greeted = new WeakSet();
        this.lastGunLine = -99;
        this.lastCopLine = -99;
        this.lastWit = {};           // witness situation -> time
        this.vid = 0;
        const g = game, peds = g.peds;
        this.D = g.dialogue = new Dialogue();
        this.char = g.charVoice = new CharVoice(g);
        g.systems.push(this.char);
        // knocked over by the player's car
        const hit = g.onPedHit;
        g.onPedHit = (p, v) => { if (hit) hit(p, v); if (v === g.vehicle) this.ped(p, 'hit', 0.9); };
        if (peds) {
            const shoved = peds.shoved.bind(peds);
            peds.shoved = (p, fx, fz) => { shoved(p, fx, fz); if (g.mode === 'foot') this.ped(p, 'bumped'); };
            const shot = peds.shot.bind(peds);
            peds.shot = (p, dmg, dx, dz, head) => {
                const dead = shot(p, dmg, dx, dz, head);
                if (!dead) this.ped(p, 'hurt'); else { const P = g.playerPos(); this.char.shotKill(head, (p.x - P.x) ** 2 + (p.z - P.z) ** 2 > 900); }
                this.gunfire(p.x, p.z, p);
                return dead;
            };
        }
        // a car taken: the one it was taken from, or someone who saw it
        if (g.police) {
            const crime = g.police.crime.bind(g.police);
            g.police.crime = (type, pos, ...rest) => {
                const r = crime(type, pos, ...rest);
                if (type === 'carjack' && pos) this.nearestSays(pos.x, pos.z, 18, 'carjack', 0.6);
                return r;
            };
            // busted: the officer says so
            const bust = g.police.bust.bind(g.police);
            g.police.bust = (...a) => { this.copSays('arrest', 40, false, 0.2); return bust(...a); };
        }
        // the driver of a car the player's car hits
        if (g.onCarHit) {
            const car = g.onCarHit;
            g.onCarHit = (a, b, impact, vaN, vbN) => {
                const r = car(a, b, impact, vaN, vbN);
                const mine = g.vehicle;
                if (mine && impact > 4 && (a === mine || b === mine)) { const o = a === mine ? b : a; if (o && o.npc && !o.policeCar) this.driverSays(o, 'crash', 0.5); }
                return r;
            };
        }
    }

    get speech() { const A = this.game.audio; return A && A.ok ? A.speech : null; }

    // A townsperson says a line of a situation (after a moment, as people do).
    ped(p, list, delay = 0.25) {
        const sp = this.speech, g = this.game;
        if (!sp || !p || p.mode === 'dead') return null;
        const persona = personaOf(p.look, p.slot), W = WAYS[list] || WAYS.bumped;
        const text = this.D.line(`ped.${list}`, momentOf(g, { x: p.x, z: p.z, p: persona }), `ped${p.slot}`);
        if (!text) return null;
        return sp.say(text, { kind: W.kind, who: voiceKey(p), female: !!(p.look && p.look.female), pitch: p.look && p.look.voice, at: { x: p.x, y: p.y || 0, z: p.z }, actor: p, delay, emo: W.emo, mood: W.mood, age: AGE_OF[persona] });
    }
    nearestSays(x, z, r, list, delay) {
        const p = this.nearest(x, z, r);
        if (p) this.ped(p, list, delay);
    }
    nearest(x, z, r) {
        const peds = this.game.peds;
        let best = null, bd = r * r;
        if (!peds) return null;
        for (const p of peds.list) {
            if (p.mode === 'dead' || p.mode === 'down') continue;
            const d = (p.x - x) ** 2 + (p.z - z) ** 2;
            if (d < bd) { bd = d; best = p; }
        }
        return best;
    }
    // gunfire near people: one of them cries out (not every shot)
    gunfire(x, z, except) {
        if (this.t - this.lastGunLine < 4) return;
        const peds = this.game.peds;
        if (!peds) return;
        for (const p of peds.list) {
            if (p === except || p.mode === 'dead' || p.mode === 'down') continue;
            if ((p.x - x) ** 2 + (p.z - z) ** 2 < 25 * 25) { this.lastGunLine = this.t; this.ped(p, 'gunfire'); return; }
        }
    }

    // The driver of a car says a line of a situation ('crash', 'cutoff', 'honk').
    driverSays(car, list, delay = 0.4) {
        const sp = this.speech, g = this.game;
        if (!sp || !car || !car.group) return null;
        if (!car._vid) car._vid = ++this.vid;
        const persona = PERSONAS[car._vid % PERSONAS.length], pos = car.group.position;
        const text = this.D.line(`driver.${list}`, momentOf(g, { x: pos.x, z: pos.z, p: persona }), `drv${car._vid}`);
        if (!text) return null;
        return sp.say(text, { kind: 'ped', who: `drv${car._vid}`, female: car._vid % 3 === 0, at: { x: pos.x, y: pos.y, z: pos.z }, delay, emo: 'angry', age: AGE_OF[persona] });
    }

    // A shopkeeper or the keeper of a going-out place says a line of a deck as the player comes in.
    keeperSays(deck, who, kind, vars) {
        const sp = this.speech, g = this.game;
        if (!sp) return null;
        const P = g.playerPos(), text = this.D.line(deck, momentOf(g, { x: P.x, z: P.z }), who, vars);
        if (!text) return null;
        return sp.say(text, { kind: 'greet', who, female: who.length % 2 === 0, name: kind === 'bar' ? 'Barman' : kind === 'club' ? 'Doorman' : kind === 'gym' ? 'Gym' : 'Keeper', at: { x: P.x, y: P.y, z: P.z }, type: 'keeper', sub: true, delay: 0.8 });
    }

    update(dt, game) {
        this.t += dt;
        const sp = this.speech;
        if (!sp) return;
        this.scanT -= dt;
        if (this.scanT > 0) return;
        this.scanT = 0.4;
        const pol = game.police, W = game.weapons;
        // the police: a shout as the wanted level rises (from the nearest car), a word on
        // the radio when they lose him, and now and then from the officers on foot
        const w = pol ? pol.wanted || 0 : 0;
        if (w > this.wanted && w > 0) { this.copShout(game, 90); if (this.wanted === 0) this.dispatchSays(); }
        else if (w > 0 && this.t - this.lastCopLine > 9 && game.officers && game.officers.list && game.officers.list.some((o) => o.mode === 'out')) this.copShout(game, 60, true);
        else if (w > 0 && this.t - this.lastCopLine > 13) this.copSays('chase', 60, false);
        if (w === 0 && this.wanted > 0) sp.say(this.D.line('cop.lost', null, 'dispatch'), { kind: 'police', who: 'dispatch', female: true, name: `${POLICE_NAME} radio`, type: 'radio', emo: 'calm' });
        this.wanted = w;
        // gunfire from the player: someone near cries out
        if (W && W.lastShot > game.realTime - 0.5 && game.mode === 'foot') { const P = game.playerPos(); this.gunfire(P.x, P.z, null); }
        if (!game.peds) return;
        const armed = W && (W.aim > 0.3 || W.raise > 0.5 || W.lastShot > game.realTime - 5);       // (a gun up, or just fired)
        // people who see what the player is doing: fast driving, a gun on them, the police, a taxi, a mask, the weather
        this.witness(game, w, W, armed);
        // a greeting: the player walks up to someone, unarmed and calm
        if (game.mode !== 'foot' || w > 0) return;
        const pl = game.player;
        if (!pl || (pl.speed || 0) > 3.2 || armed) return;
        const P = game.playerPos();
        for (const p of game.peds.list) {
            if (p.mode !== 'walk' && p.mode !== 'idle' && p.mode !== 'wait') continue;
            const d2 = (p.x - P.x) ** 2 + (p.z - P.z) ** 2;
            if (d2 > 2.8 * 2.8 || this.greeted.has(p)) continue;
            this.greeted.add(p);
            if (Math.random() > 0.45) continue;
            // they stop for it
            if (p.mode === 'walk') { p.mode = 'idle'; p.idle = 2.5; }
            this.ped(p, doingOf(game).includes('mask') ? 'mask' : 'greet', 0);
            break;
        }
    }

    // someone near the player says what the player's doing deserves (each at most every so often)
    witness(game, w, W, armed) {
        const t = this.t, last = this.lastWit;
        const f = doingOf(game);
        const P = game.playerPos();
        const when = (k, gap) => t - (last[k] || -99) > gap;
        let list = null, r = 12, gap = 20;
        if (game.mode === 'drive' && f.includes('taxi') && when('taxi', 40)) { list = 'taxi'; r = 14; gap = 40; }
        else if (game.mode === 'drive' && f.includes('fast') && when('speeding', 22)) { list = 'speeding'; r = 14; gap = 22; }
        else if (game.mode === 'foot' && f.includes('gun') && when('gunpoint', 14)) { list = 'gunpoint'; r = 8; gap = 14; }
        else if (w > 0 && when('wanted', 18)) { list = 'wanted'; r = 14; gap = 18; }
        else if (game.mode === 'foot' && f.includes('mask') && when('mask', 30) && !armed) { list = 'mask'; r = 6; gap = 30; }
        else if (game.mode === 'foot' && w === 0 && !armed && when('weather', 70) && this.weatherWorth(game)) { list = 'weather'; r = 7; gap = 70; }
        if (!list) return;
        const p = this.nearest(P.x, P.z, r);
        if (!p) return;
        last[list] = t + (Math.random() * gap * 0.3);
        this.ped(p, list, 0.3);
    }
    weatherWorth(game) { const w = game.world && game.world.weather; return !!w && w.kind !== 'clear' && w.kind !== 'partly'; }

    // a police shout or a radio call (the nearest unit, with its voice)
    copShout(game, r, onFoot) {
        const f = doingOf(game);
        this.copSays(onFoot ? 'foot' : 'rise', r, onFoot, 0, f);
    }
    copSays(list, r, onFoot, delay = 0, flags) {
        const g = this.game, sp = this.speech;
        if (!sp) return;
        const P = g.playerPos();
        let at = null, bd = r * r;
        if (onFoot && g.officers) for (const o of g.officers.list) { if (o.mode !== 'out') continue; const d = (o.x - P.x) ** 2 + (o.z - P.z) ** 2; if (d < bd) { bd = d; at = { x: o.x, y: o.y || 0, z: o.z }; } }
        if (!at && g.police) for (const u of g.police.units) { const c = u.car && u.car.group && u.car.group.position; if (!c) continue; const d = (c.x - P.x) ** 2 + (c.z - P.z) ** 2; if (d < bd) { bd = d; at = { x: c.x, y: c.y, z: c.z }; } }
        if (!at) return;
        this.lastCopLine = this.t;
        const ctx = momentOf(g, { f: flags || doingOf(g) });
        ctx.f = flags || ctx.f;
        const text = this.D.line(`cop.${list}`, ctx, 'cop');
        if (!text) return;
        sp.say(text, { kind: 'police', who: 'cop' + (Math.random() < 0.5 ? 'A' : 'B'), female: false, name: POLICE_NAME, at, emo: 'shout', type: 'cop', delay });
    }
    // the radio: a word from dispatch as the chase begins
    dispatchSays() {
        const sp = this.speech;
        if (!sp) return;
        const text = this.D.line('cop.dispatch', null, 'dispatch');
        if (text) sp.say(text, { kind: 'police', who: 'dispatch', female: true, name: `${POLICE_NAME} radio`, type: 'radio', emo: 'calm', delay: 2.2 });
    }
}
