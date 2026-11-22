// What people say in play: the townsfolk greet the player when he walks up to them,
// shout when he bumps them or knocks them over with a car, cry out at gunfire and when
// they are hurt, and complain when a car is taken; the police shout when the wanted level
// rises and their officers are out, and say so on the radio when they lose him. The lines
// themselves and the queue that keeps them from overlapping are in audio/speech.js; the
// speaker turns to the player and talks with hands, head and mouth (game.people.speak).
//
// It listens at the places where those things already happen (game.onPedHit,
// peds.shoved / peds.shot, police.crime) and looks at the wanted level and the people
// near the player a few times a second; nothing here runs per person per frame.

import { LINES } from '../audio/speech.js';

export function installVoiceLines(game) {
    const V = new VoiceLines(game);
    game.voiceLines = V;
    game.systems.push(V);
    return V;
}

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
        const g = game, peds = g.peds;
        // knocked over by the player's car
        const hit = g.onPedHit;
        g.onPedHit = (p, v) => { if (hit) hit(p, v); if (v === g.vehicle) this.ped(p, 'hit', 0.9); };
        if (peds) {
            const shoved = peds.shoved.bind(peds);
            peds.shoved = (p, fx, fz) => { shoved(p, fx, fz); if (g.mode === 'foot') this.ped(p, 'bumped'); };
            const shot = peds.shot.bind(peds);
            peds.shot = (p, dmg, dx, dz, head) => {
                const dead = shot(p, dmg, dx, dz, head);
                if (!dead) this.ped(p, 'hurt');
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
        }
    }

    get speech() { const A = this.game.audio; return A && A.ok ? A.speech : null; }

    // A townsperson says a line of a list (after a moment, as people do).
    ped(p, list, delay = 0.25) {
        const sp = this.speech;
        if (!sp || !p || p.mode === 'dead') return null;
        const text = sp.pick(LINES[list], list);
        return sp.say(text, { kind: 'ped', who: `ped${p.slot}`, female: !!(p.look && p.look.female), pitch: p.look && p.look.voice, at: { x: p.x, y: p.y || 0, z: p.z }, actor: p, delay });
    }
    nearestSays(x, z, r, list, delay) {
        const peds = this.game.peds;
        if (!peds) return;
        let best = null, bd = r * r;
        for (const p of peds.list) {
            if (p.mode === 'dead' || p.mode === 'down') continue;
            const d = (p.x - x) ** 2 + (p.z - z) ** 2;
            if (d < bd) { bd = d; best = p; }
        }
        if (best) this.ped(best, list, delay);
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
        if (w > this.wanted && w > 0) this.copShout(game, 90);
        else if (w > 0 && this.t - this.lastCopLine > 9 && game.officers && game.officers.list && game.officers.list.some((o) => o.mode === 'out')) this.copShout(game, 60, true);
        if (w === 0 && this.wanted > 0) sp.say(sp.pick(LINES.policeLost, 'lost'), { kind: 'police', who: 'dispatch', female: true, name: 'Police radio' });
        this.wanted = w;
        // gunfire from the player: someone near cries out
        if (W && W.lastShot > game.realTime - 0.5 && game.mode === 'foot') { const P = game.playerPos(); this.gunfire(P.x, P.z, null); }
        // a greeting: the player walks up to someone, unarmed and calm
        if (game.mode !== 'foot' || w > 0 || !game.peds) return;
        const pl = game.player, armed = W && (W.aim > 0.3 || W.raise > 0.5 || W.lastShot > game.realTime - 5);       // (a gun up, or just fired)
        if (!pl || (pl.speed || 0) > 3.2 || armed) return;
        const P = game.playerPos();
        for (const p of game.peds.list) {
            if (p.mode !== 'walk' && p.mode !== 'idle' && p.mode !== 'wait') continue;
            const d2 = (p.x - P.x) ** 2 + (p.z - P.z) ** 2;
            if (d2 > 2.8 * 2.8 || this.greeted.has(p)) continue;
            this.greeted.add(p);
            if (Math.random() > 0.45) continue;
            const h = game.hour, list = h < 11.5 && h >= 4 ? LINES.greet.morning : h < 18 ? LINES.greet.day : LINES.greet.evening;
            // they stop for it
            if (p.mode === 'walk') { p.mode = 'idle'; p.idle = 2.5; }
            sp.say(sp.pick(list, 'greet'), { kind: 'greet', who: `ped${p.slot}`, female: !!(p.look && p.look.female), at: { x: p.x, y: p.y || 0, z: p.z }, actor: p, mood: 'talk' });
            break;
        }
    }

    copShout(game, r, onFoot) {
        const sp = this.speech, P = game.playerPos();
        let at = null, bd = r * r;
        if (onFoot && game.officers) for (const o of game.officers.list) { if (o.mode !== 'out') continue; const d = (o.x - P.x) ** 2 + (o.z - P.z) ** 2; if (d < bd) { bd = d; at = { x: o.x, y: o.y || 0, z: o.z }; } }
        if (!at && game.police) for (const u of game.police.units) { const c = u.car && u.car.group && u.car.group.position; if (!c) continue; const d = (c.x - P.x) ** 2 + (c.z - P.z) ** 2; if (d < bd) { bd = d; at = { x: c.x, y: c.y, z: c.z }; } }
        if (!at) return;
        this.lastCopLine = this.t;
        sp.say(sp.pick(LINES.police, 'police'), { kind: 'police', who: 'cop' + (Math.random() < 0.5 ? 'A' : 'B'), female: false, name: 'Police', at });
    }
}
