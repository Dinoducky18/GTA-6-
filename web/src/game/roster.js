// The four people the game can be played as, and switching between them.
//
// Each has their own looks, home, car, money, guns (a Loadout), skills, wardrobe, wanted
// level and criminal record. One is played; the other three get on with their day: at
// home at night, on a bench near home in the morning, at the place they haunt in the
// afternoon, outside a shop in the evening.
//
// A character who is not played is plain data and needs no world round them: a position,
// what they are doing, and where their car is (`away`). Once a second the routine moves
// that position towards the place the hour calls for (an anchor: a pair of coordinates
// worked out once, by rule, when the world there was to hand, and kept in the save), at
// walking or driving pace. Only when the played character comes near, or the player
// switches to them, is the world asked anything: then they are put on the pavement, on
// the bench, or in their car in a lane, with their car at the nearest kerb.
//
// Nothing is placed by coordinates in the code: homes and haunts are chosen by rule
// (crime/places.js: the kind of building, the kind of area, the nearest road, the
// nearest bench).
//
// Skills are numbers from 0 to 1 with small effects:
//   driving   grip and brakes of whatever is driven (up to +12 % and +10 %), quicker at the wires
//   shooting  spread and recoil (up to -35 % and -30 %)
//   stealth   how far off a crime is noticed (up to -40 %), pockets and locks
//   strength  blows with fists and melee weapons (up to +60 %), damage taken (up to -25 %)
//
// For other systems (missions):
//   roster.refusal(i)      null if the game would switch to character i now, else the reason
//   roster.request(i)      switch with the camera's flight (false, and the reason on screen, if refused)
//   roster.apply(i)        switch at once, no flight, no questions (game.switchCharacter(i) asks first)
//   game.noSwitch = 'why'  forbid switching (a mission); null allows it again

import { MINI } from '../core/edition.js';
import { CITYMAP, CITY_DEF } from '../data/cities/index.js';
import './citycast.js';      // (round 21: a city's four as people: body, hair, voice, starting clothes)
import { Loadout } from './loadout.js';
import { PROP } from '../world/lots.js';
import { CharWheel } from './charwheel.js';
import { OUTFITS } from '../crime/record.js';
import { prebuild } from '../vehicles/carprebuild.js';
import { saveLook, restoreDamage } from '../vehicles/crumple.js';
import { pinBody, isBuilt } from '../vehicles/carbody.js';
import { pairOf } from './dialogue.js';
import { START_CASH, startCash, migrateMoney, usd, money } from './prices.js';   // (round 31: starting cash $20,000-$100,000 by who they are; reasons in prices.js)

// look: what the figure is made from; face: a few words for whoever fits a detailed face later
export const CAST = [
    {
        id: 'mara', name: 'Mara Vance', short: 'Mara',
        story: 'Drove a taxi out of the rank under the towers until the firm folded; she kept the habit of knowing every street.',
        face: 'A woman of about thirty, light brown skin, long straight black hair, quick dark eyes; medium height and build.',
        look: { id: 'mara', skin: 0xc68c64, shirt: 0x00abeb, pants: 0x1d2a44, hair: 0x1a1410, height: 1, width: 1, build: 1, belly: 1, female: true, hairStyle: 1, sleeves: 0, shorts: false, shoes: 0xe8e8e8 },
        own: { name: 'Sky-blue top and navy jeans' },
        skills: { driving: 0.8, shooting: 0.4, stealth: 0.4, strength: 0.3 },
        money: START_CASH.mara, car: { kind: 'muscle', paint: 0xc8102e, finish: 'metallic', rim: 'five', rimColor: 0x2a2a2a, tint: 0.35, tune: {} },
        kit: [['glock17', 2]], home: 0, haunt: 'taxi', doing: 'by the taxi rank, watching the cars go by',
    },
    {
        id: 'dez', name: 'Dez Okafor', short: 'Dez',
        story: 'Worked the cranes on the night shift until a container went missing with his name on the paperwork.',
        face: 'A big man in his forties, very dark skin, shaved head, a short grey-flecked beard, a broken nose; tall and heavy in the shoulder.',
        look: { id: 'dez', skin: 0x4a3022, shirt: 0xd8a020, pants: 0x3a3a3a, hair: 0x14100c, height: 1.08, width: 1.1, build: 1.3, belly: 1.15, female: false, hairStyle: 2, sleeves: 0, shorts: false, shoes: 0x3a2a1c },
        own: { name: 'Work shirt and grey trousers' },
        skills: { driving: 0.4, shooting: 0.3, stealth: 0.2, strength: 0.95 },
        money: START_CASH.dez, car: { kind: 'pickup', paint: 0x16335f, finish: 'gloss', rim: 'five', rimColor: 0xc8ccd0, tint: 0.3, tune: {} },
        kit: [['crowbar', 0], ['bat', 0]], home: 3, haunt: 'chop', doing: 'talking engines outside the breakers',
    },
    {
        id: 'lena', name: 'Lena Sorokin', short: 'Lena',
        story: 'A biathlete who missed the national team by one target, and has been making up for that shot ever since.',
        face: 'A woman in her late twenties, pale skin, long ash-blonde hair worn tied back, grey eyes, high cheekbones; slight and upright.',
        look: { id: 'lena', skin: 0xf1c8a8, shirt: 0xf2f2f2, pants: 0x1a1a1a, hair: 0xd8c890, height: 0.98, width: 0.92, build: 0.86, belly: 1, female: true, hairStyle: 1, sleeves: 1, shorts: false, shoes: 0x141414 },
        own: { name: 'White shirt and black trousers' },
        skills: { driving: 0.45, shooting: 0.95, stealth: 0.5, strength: 0.2 },
        money: START_CASH.lena, car: { kind: 'hatch', paint: 0xc8ccd2, finish: 'metallic', rim: 'five', rimColor: 0x2a2a2a, tint: 0.4, tune: {} },
        kit: [['glock17', 2], ['r700', 2]], home: 2, haunt: 'gunshop', doing: 'outside the gun shop, waiting for a lane on the range',
    },
    {
        id: 'tomas', name: 'Tomas Reyes', short: 'Tomas',
        story: 'Fitted locks and alarms for twenty years; he knows which of them were only ever a sticker in the window.',
        face: 'A man of fifty-five, olive-brown skin, grey hair under a dark cap, a grey moustache, reading glasses on a cord; small and neat.',
        look: { id: 'tomas', skin: 0x9a6a46, shirt: 0x3a3a40, pants: 0x2a2a2a, hair: 0x8a8a8a, hat: 0x1c1d21, height: 0.95, width: 0.98, build: 1, belly: 1.08, female: false, hairStyle: 3, sleeves: 1, shorts: false, shoes: 0x141414 },
        own: { name: 'Dark jacket and cap' },
        skills: { driving: 0.5, shooting: 0.3, stealth: 0.95, strength: 0.4 },
        money: START_CASH.tomas, car: { kind: 'van', paint: 0xf2f2f0, finish: 'gloss', rim: 'five', rimColor: 0xc8ccd0, tint: 0.2, tune: {} },
        kit: [['knife', 0], ['lockpick', 0]], home: 1, haunt: 'hardware', doing: 'looking over the padlocks at the hardware shop',
    },
];

// (round 23f) Miami's four as they are, kept before another city's four take their places (the grand heists bring them along)
export const MIAMI_CAST = CAST.slice();
// (round 21) Another city has its own four (data/cities/<id>.js `cast`, the same shape and order). Each takes the
// place of the Miami character in the same position, whose id the game's other pieces know (voices, the phone's
// contacts, the crew's lines): the id stays, everything a player sees is the city's own. The city's own id is `cityId`.
if (CITYMAP && CITY_DEF.cast && CITY_DEF.cast.length === CAST.length) {
    CITY_DEF.cast.forEach((c, i) => { const old = CAST[i]; CAST[i] = { ...old, ...c, money: startCash(old.id, c.id), id: old.id, cityId: c.id, look: { ...old.look, ...c.look, id: old.look.id }, car: { ...old.car, ...c.car }, skills: { ...old.skills, ...c.skills } }; });
}

const GREET = [
    ['"Still in one piece, then."', '"Just about."'],
    ['"Keeping out of trouble?"', '"Out of sight, anyway."'],
    ['"You owe me a drink."', '"Put it on the list."'],
    ['"Seen the others?"', '"Not since last week."'],
    ['"Quiet today."', '"Give it an hour."'],
];
const WALK = 1.45, DRIVE = 11;
const HAND = usd('reward', 500);      // (round 31) what G hands another character: $4,000 in 2026 dollars
const num = (v) => Number.isFinite(v);
const spot = (o) => (o && num(o.x) && num(o.z) ? { x: o.x, z: o.z, yaw: num(o.yaw) ? o.yaw : 0 } : null);

export class Roster {
    constructor(game) {
        this.game = game;
        this.world = game.world;
        // a Loadout each (the first is the one the game made for its single character)
        game.loadouts[0].name = CAST[0].name;
        for (let i = 1; i < CAST.length; i++) if (!game.loadouts[i]) game.loadouts[i] = new Loadout(CAST[i].name);
        this.chars = CAST.map((def, i) => ({ i, def, name: def.name, own: def.own, money: def.money, car: { ...def.car }, carObj: null, carDamage: 0, wanted: 0, desc: null, wardrobe: [], outfit: 'own', anchors: {}, away: null, actor: null, shown: null, homeMarker: null }));
        this.tickT = 0; this.nearT = 0; this.resolveT = 0;
        this.switches = 0;
        this.wheel = new CharWheel(game, this);
        // strength: blows hurt a little less
        const W = game.weapons, dmg = W.damagePlayer.bind(W);
        W.damagePlayer = (n, ...from) => dmg(n * (1 - 0.25 * this.skill('strength')), ...from);     // (where it came from goes on to the HUD)
        // driving: what is driven grips and brakes a little better
        const enter = game.onEnterVehicle, exit = game.onExitVehicle;
        game.onEnterVehicle = (v) => { if (enter) enter(v); this.tuneFor(v, true); };
        game.onExitVehicle = (v) => { if (exit) exit(v); this.tuneFor(v, false); };
        this.resolve();
    }

    get cur() { return this.chars[this.game.who]; }
    skill(name) { const s = this.cur.def.skills; return s[name] || 0; }
    // a multiplier that falls from 1 as the skill rises: 1 - k * skill
    skillMul(name, k) { return 1 - k * this.skill(name); }

    tuneFor(v, on) {
        if (!v || v.type !== 'car' || !v.spec) return;
        if (v.skillBase) { v.spec.grip = v.skillBase.grip; v.spec.brake = v.skillBase.brake; v.skillBase = null; }
        if (on) { const s = this.skill('driving'); v.skillBase = { grip: v.spec.grip, brake: v.spec.brake }; v.spec.grip *= 1 + 0.12 * s; v.spec.brake *= 1 + 0.1 * s; }
    }

    // What each character starts a new game with.
    kits() {
        const g = this.game;
        CAST.forEach((def, i) => {
            const L = g.loadouts[i];
            if (!L) return;
            L.name = def.name;
            if (i === 0) return;         // (the first keeps the game's own starting kit)
            L.inv = {}; L.ammo = {}; L.pick = {}; L.current = null;
            for (const [id, boxes] of def.kit) L.give(id, boxes);
            L.current = def.kit[0][0];
        });
    }

    // ------------------------------------------------------------------ looks
    // The look a character's figure is made from: their own, in the outfit they have on.
    lookOf(c) {
        const l = { ...c.def.look };
        const o = OUTFITS.find((x) => x.id === c.outfit);
        // (what they own and have on, their hair and tattoos: style.js; an outfit of the old clothes shops goes over it)
        const st = this.game.style;
        if (st) st.dress(c.i, l, o || null);
        if (o) { l.shirt = o.shirt; l.pants = o.pants; l.sleeves = o.sleeves; l.shorts = o.shorts; l.outfit = o.id; }      // (id: their own face and body, humanroster.js; outfit: the cut of the clothes)
        return l;
    }
    applyLook() {
        const pe = this.game.people;
        if (pe && pe.setPlayerLook) pe.setPlayerLook(this.lookOf(this.cur));
    }
    // Put on an outfit that hangs in the wardrobe ('own': what they usually wear).
    wear(id) {
        const c = this.cur;
        if (id !== 'own' && !c.wardrobe.includes(id)) return false;
        if (c.outfit === id) return true;
        c.outfit = id;
        if (this.game.style) this.game.style.changed();
        this.applyLook();
        return true;
    }

    // E at the door of a character's home.
    atHome(i) {
        const g = this.game;
        if (i !== g.who) { const a = this.chars[i].away; g.ui.message(`${this.chars[i].name} lives here${a && a.pose === 'inside' ? ', and is in' : ''}`, 2.5); return; }
        if (g.style) g.style.openWardrobe(); else g.crimes.screen.open('wardrobe', null);
    }

    // ------------------------------------------------------------------ anchors: the places of a character's day
    // Worked out by rule where the world is to hand; plain coordinates afterwards.
    // only: one character's index (all of them when left out)
    resolve(only = -1) {
        const g = this.game, P = g.crimes && g.crimes.places;
        if (!P) return;
        for (const c of this.chars) {
            if (only >= 0 && c.i !== only) continue;
            const A = c.anchors;
            try {
                if (!A.home) {
                    const h = P.home(c.def.home);
                    if (h) A.home = { x: h.x, z: h.z, yaw: h.yaw, mx: h.x + h.out.x * 0.9, mz: h.z + h.out.z * 0.9 };
                }
                if (A.home && !c.homeMarker && g.activities) {
                    const m = g.activities.addMarker('home', A.home.mx ?? A.home.x, A.home.mz ?? A.home.z, 1.6, { name: `${c.def.short}'s place`, foot: true });
                    m.use = () => this.atHome(c.i);
                    m.hint = `E: ${c.def.short}'s place (the wardrobe)`;
                    m.hintDrive = `${c.def.short}'s place`;
                    c.homeMarker = m;
                    if (g.parked) g.parked.clearAround(m.x, m.z, 2.5);
                }
                if (!A.home) continue;
                const home = A.home;
                if (A.bench === undefined) {
                    // a free bench near home to sit on
                    A.bench = null;
                    const taken = new Set(g.people ? g.people.benches : []);
                    let bd = 260 * 260;
                    for (const p of this.world.content.props || []) {
                        if (p.type !== PROP.BENCH || taken.has(p) || p.broken) continue;
                        if (this.chars.some((o) => o !== c && o.anchors.bench && o.anchors.bench.x === p.x && o.anchors.bench.z === p.z)) continue;
                        const d = (p.x - home.x) ** 2 + (p.z - home.z) ** 2;
                        if (d < bd) { bd = d; A.bench = { x: p.x, z: p.z, y: p.y, yaw: p.rot || 0 }; }
                    }
                }
                if (!A.haunt) {
                    const nearest = (list) => { let best = null, bd = 1e12; for (const s of list || []) { if (!s) continue; const d = (s.x - home.x) ** 2 + (s.z - home.z) ** 2; if (d < bd) { bd = d; best = s; } } return best; };
                    let at = null;
                    if (c.def.haunt === 'taxi') at = nearest(this.world.content.spots && this.world.content.spots.taxi);
                    else if (c.def.haunt === 'chop') at = nearest(P.chops.map((p) => p.marker || p));
                    else if (c.def.haunt === 'gunshop') at = nearest(g.gunshop ? g.gunshop.markers : []);
                    else at = nearest(P.hardware.map((p) => p.marker || p));
                    if (at) A.haunt = this.pavement(at.x, at.z, 3.5 + c.i);
                }
                if (A.evening === undefined) {
                    let best = null, bd = 1e12;
                    for (const s of P.stores) { const d = (s.x - home.x) ** 2 + (s.z - home.z) ** 2; if (d < bd) { bd = d; best = s; } }
                    A.evening = best ? { ...this.pavement(best.x + best.out.x * 1.5, best.z + best.out.z * 1.5, -3 - c.i), name: best.name } : null;
                }
            } catch (e) { /* the world there is not to hand yet: try again later */ }
        }
    }
    // A point on the pavement near (x, z), a little way along from it, facing the road.
    pavement(x, z, along = 0) {
        const plan = this.world.plan, nr = plan.nearestRoad(x, z, 200);
        if (!nr) return { x, z, yaw: 0 };
        const dx = x - nr.x, dz = z - nr.z, d = Math.hypot(dx, dz) || 1;
        const e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b], ex = (B.x - A.x) / e.len, ez = (B.z - A.z) / e.len;
        // (along the road, or back the other way, or less far: not into the next building)
        const P = this.game.crimes && this.game.crimes.places;
        for (const k of [along, -along, along / 2, -along / 2, 0]) {
            const px = x + ex * k, pz = z + ez * k;
            if (!P || k === 0 || !P.wallNear(px, pz, 0.6)) return { x: px, z: pz, yaw: Math.atan2(-dx / d, -dz / d) };
        }
        return { x, z, yaw: Math.atan2(-dx / d, -dz / d) };
    }

    // ------------------------------------------------------------------ the routine (plain data, no world)
    // What the hour says a character should be doing: [anchor, pose, a few words]
    scheduled(c) {
        const h = this.game.hour, A = c.anchors;
        if (h < 7) return ['home', 'inside', 'at home, asleep'];
        if (h < 9) return ['home', 'inside', 'at home, over breakfast'];
        if (h >= 20.5) return ['home', 'inside', 'at home for the night'];
        if (h < 12) return A.bench ? ['bench', 'sit', 'on a bench near home, reading the paper'] : ['home', 'stand', 'on the doorstep with a coffee'];
        if (h < 17) return A.haunt ? ['haunt', 'stand', c.def.doing] : ['home', 'stand', 'on the doorstep, watching the street'];
        return A.evening ? ['evening', 'stand', `outside ${A.evening.name}, in no hurry to go home`] : ['home', 'stand', 'on the doorstep, watching the street'];
    }

    // A character is left where they stand: from now on they are data.
    leave(c, x, z, yaw, veh, drove) {
        c.away = { x, z, yaw, pose: 'stand', doing: 'just here', onWay: false, drove: !!drove, veh: veh ? { x: veh.x, z: veh.z, yaw: veh.yaw || 0 } : null, t: this.game.playTime };
    }

    // Move one character's data on by the time that has passed.
    tick(c) {
        const g = this.game, a = c.away;
        if (!a) return;
        if (a.hold) { a.t = g.playTime; return; }       // (a mission has them wait where they are: missions.js placeChar)
        const dt = Math.max(0, g.playTime - a.t);
        a.t = g.playTime;
        if (c.wanted > 0) { a.cool = (a.cool || 0) + dt; if (a.cool > 25) { a.cool = 0; c.wanted--; } }
        const [key, pose, doing] = this.scheduled(c);
        const A = c.anchors[key] || c.anchors.home;
        if (!A) { a.pose = 'stand'; a.doing = 'waiting'; return; }
        let left = dt;
        for (let leg = 0; leg < 2; leg++) {
            let T = A, toCar = false;
            const far = Math.hypot(T.x - a.x, T.z - a.z);
            // a long way: by car. It is taken if it stands near by, fetched first if it does not
            if (!a.drove && a.veh && far > 150) { if (Math.hypot(a.veh.x - a.x, a.veh.z - a.z) < 60) a.drove = true; else { T = a.veh; toCar = true; } }
            const dx = T.x - a.x, dz = T.z - a.z, d = Math.hypot(dx, dz), speed = a.drove ? DRIVE : WALK;
            const step = speed * left;
            if (d <= step + 1.5) {
                left -= d / speed;
                a.x = T.x; a.z = T.z; a.yaw = T.yaw || 0; a.onWay = false;
                if (toCar) { a.drove = true; a.doing = 'getting into the car'; a.pose = 'stand'; continue; }
                a.pose = pose; a.doing = doing; a.key = key;
                // the car is at the kerb near by (where exactly is settled when someone is there to see it)
                if (a.drove) { a.veh = { x: T.x, z: T.z, yaw: T.yaw || 0, near: true }; a.drove = false; }
            } else {
                a.x += dx / d * step; a.z += dz / d * step; a.yaw = Math.atan2(dx, dz); a.onWay = true; a.key = null;
                a.pose = a.drove ? 'drive' : 'stand';
                a.doing = a.drove ? `driving: ${doing.split(',')[0]} is where ${c.def.short} is headed` : toCar ? 'walking back to the car' : `on foot, on the way ${key === 'home' ? 'home' : 'across town'}`;
                if (a.drove) a.veh = { x: a.x, z: a.z, yaw: a.yaw };
            }
            break;
        }
    }

    // Where a character who is not played is, as the world shows it: on the pavement, on
    // the bench, or in the car in a lane; and where the car stands. Asks the world (roads,
    // kerbs), so only for someone the player is near or is about to become.
    present(c) {
        const g = this.game, a = c.away, plan = this.world.plan;
        const out = { x: a.x, z: a.z, yaw: a.yaw, pose: a.pose, doing: a.doing, inCar: false, bench: null, car: a.veh ? { x: a.veh.x, z: a.veh.z, yaw: a.veh.yaw } : null };
        try {
            if (a.onWay) {
                const nr = plan.nearestRoad(a.x, a.z, 300);
                if (nr && a.drove) { const sp = g.laneSpot(nr.edge, nr.t); out.x = sp.x; out.z = sp.z; out.yaw = sp.yaw; out.inCar = true; out.car = { x: sp.x, z: sp.z, yaw: sp.yaw }; }
                else if (nr) { const k = g.activities ? g.activities.kerbSpot(nr.x, nr.z) : null; if (k) { out.x = k.x - Math.cos(k.yaw) * 3.4; out.z = k.z + Math.sin(k.yaw) * 3.4; out.yaw = k.yaw; } }
            } else if (a.pose === 'sit' && c.anchors.bench) out.bench = c.anchors.bench;
            if (out.car && !out.inCar && (a.veh.near || !a.veh.kerbed)) {
                const k = g.activities ? g.activities.kerbSpot(out.car.x, out.car.z, 0, 300) : null;
                if (k) { const s = 6 + c.i * 0.5; out.car = { x: k.x + Math.sin(k.yaw) * s, z: k.z + Math.cos(k.yaw) * s, yaw: k.yaw }; }
            }
        } catch (e) { /* the roads there are not to hand: the plain position will do */ }
        return out;
    }

    // ------------------------------------------------------------------ a new game, a loaded one
    started(save) {
        const g = this.game, s = save && save.roster && typeof save.roster === 'object' ? save.roster : null;
        this.resolve();
        for (const c of this.chars) {
            if (c.actor) { g.people.release(c.actor); c.actor = null; }
            c.carObj = null; c.shown = null;
            c.money = c.def.money; c.car = { ...c.def.car }; c.carDamage = 0; c.carLook = null; c.wanted = 0; c.desc = null; c.wardrobe = []; c.outfit = 'own'; c.away = null;
            const d = s && Array.isArray(s.chars) ? s.chars[c.i] : null;
            if (d && typeof d === 'object') {
                if (num(d.money)) c.money = migrateMoney(d.money, c.def.money, save.econ);      // (round 31: an older save's money raised to the starting cash if below it)
                if (d.car && typeof d.car === 'object' && typeof d.car.kind === 'string') c.car = { ...c.def.car, ...d.car };
                if (Array.isArray(d.wardrobe)) c.wardrobe = d.wardrobe.filter((id) => OUTFITS.some((o) => o.id === id));
                if (d.outfit === 'own' || c.wardrobe.includes(d.outfit)) c.outfit = d.outfit;
                if (num(d.wanted)) c.wanted = Math.max(0, Math.min(2, d.wanted | 0));
                // (what the police know of how they look, while they are wanted: as response.load reads it)
                if (c.wanted > 0 && d.desc && typeof d.desc === 'object') c.desc = { shirt: d.desc.shirt | 0, pants: d.desc.pants | 0, car: d.desc.car || null, name: String(d.desc.name || ''), paint: d.desc.paint | 0, plate: String(d.desc.plate || ''), who: d.desc.who | 0 };
                if (num(d.carDamage)) c.carDamage = d.carDamage;
                if (d.carLook && typeof d.carLook === 'object') c.carLook = d.carLook;      // (how the damage looks: vehicles/crumple.js)
                // (anchors are plain coordinates: a save made where the world was loaded serves where it is not)
                if (d.anchors && typeof d.anchors === 'object') for (const k of ['home', 'bench', 'haunt', 'evening']) { const p = spot(d.anchors[k]); if (p && !c.anchors[k]) c.anchors[k] = { ...d.anchors[k], ...p }; }
                const a = d.away && spot(d.away);
                if (a) c.away = { ...a, pose: typeof d.away.pose === 'string' ? d.away.pose : 'stand', doing: String(d.away.doing || ''), onWay: !!d.away.onWay, drove: !!d.away.drove, parked: !!d.away.parked, veh: spot(d.away.veh), t: g.playTime };
            }
            if (c.i !== g.who && !c.away) {
                // nobody has played them yet: at home, the car outside
                const h = c.anchors.home || { x: 0, z: 0, yaw: 0 };
                c.away = { x: h.x, z: h.z, yaw: h.yaw || 0, pose: 'inside', doing: 'at home', onWay: false, drove: false, parked: true, veh: { x: h.x, z: h.z, yaw: 0, near: true }, t: g.playTime - 1e5 };
            }
        }
        // the four cars are spawned in one frame when a character is switched to or met:
        // their full bodies are grown now, off the main thread, and kept
        for (const o of this.chars) { pinBody(o.car.kind); prebuild.want(o.car.kind, 0, { whole: true }); }
        const c = this.cur;
        c.money = g.money;
        c.car = g.carConfig || c.car;
        c.carObj = g.ownCar;
        // (the car the save held, as damaged as it was: a new body is spawned for it)
        if (c.carDamage > 0.05 && g.ownCar) restoreDamage(g.ownCar, c.carDamage, c.carLook, g.settings.softBody);
        c.away = null;
        this.applyLook();
        this.tickT = 0; this.nearT = 0;
        for (const o of this.chars) if (o.away) this.tick(o);
        this.wheel.reset();
    }

    serialize() {
        const g = this.game;
        this.stash();
        return {
            chars: this.chars.map((c) => {
                const a = c.away;
                return {
                    money: Math.round(c.money), wardrobe: c.wardrobe, outfit: c.outfit, wanted: c.wanted, desc: c.wanted > 0 ? c.desc : null, car: c.car, carDamage: +(c.carObj ? c.carObj.damage || 0 : c.carDamage).toFixed(2), carLook: (c.carObj ? saveLook(c.carObj) : c.carLook) || undefined, anchors: c.anchors,
                    away: c.i === g.who || !a ? null : { x: Math.round(a.x * 10) / 10, z: Math.round(a.z * 10) / 10, yaw: +(a.yaw || 0).toFixed(2), pose: a.pose, doing: a.doing, onWay: a.onWay, drove: a.drove, parked: !!a.parked, veh: a.veh ? { x: Math.round(a.veh.x * 10) / 10, z: Math.round(a.veh.z * 10) / 10, yaw: +(a.veh.yaw || 0).toFixed(2) } : null },
                };
            }),
        };
    }

    // The played character's own things, kept on the character (money, car).
    stash() {
        const g = this.game, c = this.cur;
        c.money = g.money;
        if (g.carConfig) c.car = g.carConfig;
        c.carObj = g.ownCar || null;
    }

    // ------------------------------------------------------------------ switching
    // Why the game will not switch now (null: it will).
    // (phone: the phone asks the same questions, but a job's shift does not stop it: its Jobs app, the dispatch contact and the cab are for then)
    refusal(i, phone = false) {
        const g = this.game, W = g.weapons, pol = g.police;
        if (i === g.who) return `You are ${this.cur.name}`;
        // (round 26: a mission's own switch step may switch in Mini too: game.missionSwitch, set by missions/steps.js; the heists need it)
        if (MINI && !CITYMAP && !phone && !g.missionSwitch) return 'One character in the Mini edition';      // (round 15: no switching; round 23: the phone is not a switch; round 24: in a Content pack city the four switch, as its story and heists need)
        if (!this.chars[i]) return 'Nobody there';
        if (g.noSwitch) return typeof g.noSwitch === 'string' ? g.noSwitch : 'Not during this mission';
        if (W && W.down) return 'Not now';
        if (pol && pol.wanted >= 3) return `Not during a police chase: ${this.cur.def.short} has ${pol.wanted} stars to lose first`;
        const v = g.vehicle;
        if (g.mode === 'drive' && v && (v.type === 'plane' || v.type === 'heli' ? v.group.position.y - this.world.groundAt(v.group.position.x, v.group.position.z, 1e9) > 3 : v.airTime > 0.4)) return 'Not in the air';
        if (g.mode === 'foot' && !g.player.onGround && !g.player.swimming) return 'Not in the air';
        if (g.activities && g.activities.current && !(phone && g.activities.current.kind === 'shift')) { const k = g.activities.current.kind; return k === 'race' ? 'Not during a race' : k === 'propjob' ? 'Not during a job (E gives it up)' : k === 'proptrouble' ? 'Not while your business is in trouble' : 'Not during a taxi shift (E ends it)'; }
        if (g.range && g.range.active) return 'Not on the shooting range';
        if (g.people && g.people.seq.active) return 'Not while getting in or out of a car';
        const C = g.crimes;
        if (C && (C.action || C.freeze || C.burglary.inside)) return 'Finish what you are doing first';
        return null;
    }
    allowed(i) { return this.refusal(i) === null; }

    // Ask for a switch: refused with the reason on screen, or begun (the camera flies there).
    request(i) {
        const g = this.game, why = this.refusal(i);
        if (why) { g.ui.message(why, 3); if (g.audio) g.audio.beep(3); this.lastRefusal = why; return false; }
        this.lastRefusal = null;
        this.wheel.begin(i);
        return true;
    }

    // Where character i will be when switched to (plain data: the world there can be asked for in advance).
    whereabouts(i) { const c = this.chars[i]; if (c.away) this.tick(c); return c.away ? { x: c.away.x, z: c.away.z } : null; }

    // The swap itself (the camera, if it is flying, is high above the map when this happens).
    apply(i) {
        const g = this.game, pol = g.police, C = g.crimes, from = this.cur, to = this.chars[i];
        if (to === from || !to) return null;
        // leave the one who was played where they are
        this.stash();
        const v = g.vehicle, P = g.playerPos();
        const own = g.ownCar;
        const inOwn = g.mode === 'drive' && v && v === own;
        const drove = !!(own && !own.wreck && (inOwn || own.group.position.distanceTo(P) < 60));
        this.leave(from, P.x, P.z, g.mode === 'drive' && v ? v.yaw : g.player.yaw, own ? { x: own.group.position.x, z: own.group.position.z, yaw: own.yaw } : null, drove);
        from.wanted = pol ? Math.min(2, pol.wanted) : 0;
        from.desc = C ? C.response.desc : null;
        if (own) { from.carDamage = own.damage || 0; from.carLook = saveLook(own); }
        if (g.mode === 'drive' && v) {
            // out of the seat (the car stays where it is)
            v.controls.throttle = 0; v.controls.brake = 1; v.controls.handbrake = 1; v.controls.steer = 0;
            v.vel.set(0, 0, 0); if (v.angVel) v.angVel.set(0, 0, 0);
            if (g.onExitVehicle) g.onExitVehicle(v);
            v.driver = null; v.npcBrake = true;
            g.vehicle = null; g.mode = 'foot';
        }
        // (their car goes with them: it is drawn again wherever the player next meets them)
        if (own) { g.removeVehicle(own); from.carObj = null; }
        // nobody is after the new one (yet); what the last one did stays on their own sheet
        if (pol) { pol.wanted = 0; pol.gunCrime = false; pol.seenTimer = 0; pol.bustTimer = 0; for (const u of pol.units.slice()) g.removeVehicle(u.car); pol.units.length = 0; }
        if (g.officers) g.officers.clear();
        if (C) { for (const p of C.wits.slice()) C.silence(p, 'you were gone before they had finished phoning'); C.response.clearHeat(); C.carcrime.noEvade = true; C.carcrime.lastWanted = 0; }
        // become the other
        this.tick(to);
        const w = this.present(to);
        if (to.actor) { g.people.release(to.actor); to.actor = null; }
        g.who = i;
        g.weapons.use(g.loadouts[i]);
        g.money = to.money;
        if (g.ui.setMoney) g.ui.setMoney(g.money, true);     // (their own money: no count-up, no "+$")
        g.carConfig = { ...to.car };
        this.applyLook();
        if (g.traffic) g.traffic.agents.length = 0;
        if (g.peds) for (let k = g.peds.list.length - 1; k >= 0; k--) g.peds.remove(k);
        // their car, at the kerb where they are (or under them, if they are driving)
        let car = to.carObj && g.vehicles.includes(to.carObj) ? to.carObj : null;
        const cs = w.car || { x: w.x + 4, z: w.z, yaw: w.yaw };
        if (!car) {
            if (g.parked) g.parked.clearAround(cs.x, cs.z, 6);
            car = g.spawnCar(to.car.kind, cs.x, cs.z, cs.yaw, { ...to.car, owned: true, physical: g.quality.name !== 'low' });
            if (to.carDamage > 0.05) restoreDamage(car, to.carDamage, to.carLook, g.settings.softBody);
        } else if (w.inCar) car.place(cs.x, this.world.groundAt(cs.x, cs.z), cs.z, cs.yaw);
        car.friend = undefined;
        to.carObj = car;
        g.ownCar = car;
        if (w.inCar) g.enterVehicle(car, true);
        else {
            let x = w.x, z = w.z;
            if (w.bench) { x += Math.sin(w.bench.yaw) * 0.6; z += Math.cos(w.bench.yaw) * 0.6; }       // up from the bench
            g.player.place(x, this.world.groundAt(x, z, 500), z, w.yaw);
            g.player.setVisible(true);
            g.player.knock = 0;
            g.rig.yaw = w.yaw; g.rig.pitch = -0.12; g.rig.mode = 0;
        }
        this.settle = 3;      // (the ground there may still be arriving: keep them on it for a moment)
        // (no county line was crossed: the game does not announce the county over their name)
        g.county = this.world.countyAt(w.x, w.z);
        // (they bring their own troubles with them)
        if (pol && to.wanted > 0) { pol.wanted = to.wanted; pol.lastSeen.set(w.x, 0, w.z); pol.seenTimer = 3; if (C && to.desc) C.response.desc = to.desc; }
        const doing = to.away ? to.away.doing : '';
        to.away = null; to.wanted = 0; to.desc = null; to.shown = null;
        this.switches++;
        this.arrived = { name: to.name, doing, story: to.def.story };
        this.nearT = 0;
        if (g.autosaveSoon) g.autosaveSoon('character');
        return w;
    }

    // ------------------------------------------------------------------ frame
    update(dt, game) {
        this.cur.money = game.money;
        // the others' day goes on: plain data, one of them a second
        this.tickT -= dt;
        if (this.tickT <= 0) {
            this.tickT = 0.35;
            this.turn = ((this.turn || 0) + 1) % this.chars.length;
            const c = this.chars[this.turn];
            if (c.i !== game.who && c.away) this.tick(c);
        }
        this.resolveT -= dt;
        // (the places of their days, found as the land arrives: one character at a time, a
        // second and a half apart, so that it is never four searches and markers in one frame)
        if (this.resolveT <= 0) {
            this.resolveT = 6;
            const n = this.chars.length;
            for (let k = 1; k <= n; k++) {
                const c = this.chars[((this.resolveAt || 0) + k) % n];
                if (c.anchors.home && c.anchors.haunt) continue;
                this.resolveAt = c.i; this.resolve(c.i); this.resolveT = 1.5;
                break;
            }
        }
        // just switched: stay on the ground while it arrives
        if (this.settle > 0) {
            this.settle -= dt;
            if (game.mode === 'foot') { const p = game.player.pos, gy = this.world.groundAt(p.x, p.z, 500); if (p.y < gy - 0.2) { p.y = gy; game.player.vel.y = 0; } }
        }
        const P = game.playerPos();
        this.nearT -= dt;
        if (this.nearT <= 0) {
            this.nearT = 1.2;
            let built = false;      // (one car built a tick: two in one frame were a long frame at the start of a game)
            for (const c of this.chars) {
                if (c.i === game.who || !c.away) continue;
                const a = c.away;
                const d = Math.hypot(a.x - P.x, a.z - P.z);
                const show = d < 110 && a.pose !== 'inside';
                if (show) {
                    c.shown = this.present(c);
                    if (!c.actor && game.people) { c.actor = game.people.actor(this.lookOf(c)); c.actor.update = (dtt, ac) => this.act(c, ac, dtt); }
                } else { if (c.actor) { game.people.release(c.actor); c.actor = null; } c.shown = null; }
                // their car, when the player is near enough to see it
                const vp = a.veh;
                // (its full body is grown off the main thread from 300 m, and only then is it spawned)
                const dv = vp ? Math.hypot(vp.x - P.x, vp.z - P.z) : 1e9;
                if (dv < 300) prebuild.want(c.car.kind, 0, { whole: true, urgent: dv < 150 });
                const ready = dv < 300 && isBuilt(c.car.kind, 0);      // (the body new Car needs; drawn whole once the worker has it)
                if (vp && !c.carObj && dv < 150 && ready && built) this.nearT = 0.25;
                else if (vp && !c.carObj && dv < 150 && ready) {
                    built = true;
                    const cs = (c.shown && c.shown.car) || this.present(c).car || vp;
                    if (game.parked) game.parked.clearAround(cs.x, cs.z, 5);
                    c.carObj = game.spawnCar(c.car.kind, cs.x, cs.z, cs.yaw, { ...c.car, owned: true, physical: false });
                    c.carObj.controls.handbrake = 1; c.carObj.friend = c.i;
                    if (c.carDamage > 0.05) restoreDamage(c.carObj, c.carDamage, c.carLook, game.settings.softBody);
                    a.veh = { x: cs.x, z: cs.z, yaw: cs.yaw, kerbed: true };
                } else if (c.carObj && c.carObj !== game.vehicle) {
                    const cp = c.carObj.group.position, far = cp.distanceTo(P) > 260;
                    // out of sight, or the routine has driven it off: data again
                    if (far || (a.drove && vp && Math.hypot(vp.x - cp.x, vp.z - cp.z) > 40)) {
                        if (!a.drove) a.veh = { x: cp.x, z: cp.z, yaw: c.carObj.yaw, kerbed: true };
                        c.carDamage = c.carObj.damage || 0; c.carLook = saveLook(c.carObj);
                        game.removeVehicle(c.carObj); c.carObj = null;
                    }
                }
            }
        }
        // someone to say hello to
        if (game.mode === 'foot' && !(game.crimes && game.crimes.action)) {
            for (const c of this.chars) {
                if (!c.actor || !c.shown) continue;
                if ((c.shown.x - P.x) ** 2 + (c.shown.z - P.z) ** 2 < 10.5) {
                    if (!c.offer) c.offer = { pri: 3, text: `E: say hello to ${c.def.short}   ·   G: hand ${c.def.short} ${money(HAND)}`, e: () => this.greet(c), g: () => this.give(c, HAND) };
                    if (game.crimes) game.crimes.offer(c.offer);
                    if (game.input.consume('greet')) this.greet(c);
                    break;
                }
            }
        }
        if (this.arrived && game.state === 'playing') {
            const a = this.arrived; this.arrived = null;
            game.ui.big(a.name.toUpperCase(), 2.6);
            game.ui.message(`${a.name}${a.doing ? `, ${a.doing}` : ''}. ${a.story}`, 8);
        }
    }

    // The figure of a character who is not being played.
    act(c, a, dt) {
        const w = c.shown, fig = a.fig, an = a.anim, g = this.game;
        if (!w) return;
        fig.visible = true; fig.detail = 1; fig.parent = null;
        const P = g.player.pos;
        const near = g.mode === 'foot' && (P.x - w.x) ** 2 + (P.z - w.z) ** 2 < 25;
        if (w.bench) {
            const b = w.bench;
            fig.pos.set(b.x + Math.sin(b.yaw) * -0.04, b.y + 0.47, b.z + Math.cos(b.yaw) * -0.04);
            fig.yaw = b.yaw;
            an.play('sit', { recline: 0.14, knee: 1.45, spread: 0.1 });
            if (!(c.waveT > 0)) an.playUpperBody('text');
        } else if (w.inCar) {
            // pulled in at the kerb, standing by the car
            const x = w.x - Math.cos(w.yaw) * 1.7, z = w.z + Math.sin(w.yaw) * 1.7;
            fig.pos.set(x, this.world.groundAt(x, z, 500), z);
            fig.yaw = w.yaw + Math.PI / 2;
            an.play('stand', {}, 0.3);
            if (!(c.waveT > 0)) an.playUpperBody('phone');
        } else {
            fig.pos.set(w.x, this.world.groundAt(w.x, w.z, 500), w.z);
            fig.yaw = near ? Math.atan2(P.x - w.x, P.z - w.z) : w.yaw;
            an.play('stand', {}, 0.3);
            if (!(c.waveT > 0)) an.playUpperBody(near ? null : c.i % 2 ? 'listen' : 'phone');
        }
        if (c.waveT > 0) { c.waveT -= dt; an.playUpperBody('wave'); }
    }

    greet(c) {
        const g = this.game, pe = g.people;
        if (this.greetT && g.realTime - this.greetT < 2.5) return;
        this.greetT = g.realTime;
        c.waveT = 1.8;
        if (pe && pe.playerAnim) pe.playerAnim.playUpperBody('wave', 1.6);
        // what they say to each other (dialogue_phone.js: a pair, no pair again soon), aloud and on screen
        const D = g.dialogue, pair = D ? pairOf(D.line('phone.greet', { f: [c.def.id] }, 'greet')) : null;
        let a, b;
        if (pair && pair[0] && pair[1]) { a = pair[0]; b = pair[1]; }
        else { const k = Math.floor(Math.random() * GREET.length); a = GREET[k][0].replace(/"/g, ''); b = GREET[k][1].replace(/"/g, ''); }
        g.ui.message(`${this.cur.def.short}: "${a}"   ${c.def.short}: "${b}"`, 4.5);
        const sp = g.audio && g.audio.ok ? g.audio.speech : null;
        if (sp) {
            const me = this.cur;
            sp.say(a, { kind: 'char', cls: 1, sub: true, who: me.def.short, female: !!(me.def.look && me.def.look.female), name: me.def.short, delay: 0.1 });
            sp.say(b, { kind: 'char', cls: 1, sub: true, who: c.def.short, female: !!(c.def.look && c.def.look.female), name: c.def.short, delay: 0.2 });
        }
        this.greeted = (this.greeted || 0) + 1;
    }
    give(c, sum) {
        const g = this.game;
        if (g.money < sum) { g.ui.message('You have not got it to give', 2); return; }
        g.money -= sum; c.money += sum;
        if (g.audio) g.audio.cash();
        c.waveT = 1.2;
        g.ui.message(`${money(sum)} for ${c.def.short} (who now has $${Math.round(c.money).toLocaleString('en-US')})`, 3.5);
    }

    blips(out) {
        const g = this.game;
        for (const c of this.chars) {
            if (c.i === g.who || !c.away) continue;
            const b = c.blip || (c.blip = { x: 0, z: 0, color: ['#00abeb', '#d8a020', '#f2f2f2', '#b0b4bc'][c.i], size: 4, cat: 'cast', icon: 'star', label: c.def.name, kind: 'one of your characters (Z: the character wheel)' });
            b.x = c.away.x; b.z = c.away.z;
            out.push(b);
        }
    }
    legend() { return '<span style="color:#d8a020">&#9679;</span> the others &nbsp; '; }
}

// Give a game its cast (after its crimes: homes and haunts come from crime/places.js).
export function installRoster(game) {
    if (game.ui && game.ui.mapCategory) game.ui.mapCategory('cast', { name: 'Your other characters', kind: 'one of your characters', color: '#d8a020', icon: 'star' });
    const r = new Roster(game);
    game.roster = r;
    game.systems.push(r);
    return r;
}
