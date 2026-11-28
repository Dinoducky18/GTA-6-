// The going-out places as rooms: bars, night clubs, gyms, bowling alleys, arcades and
// cinemas. actsites.js chooses where they are; here each becomes the nearest building
// that suits it (found when the buildings round it have arrived, as the gun shops and
// the car dealers are: places.js), its marker moves to that building's door, and the
// room is furnished by the interiors (world/interiors/floorplan.js: vbar, vclub, vgym,
// vbowl, varcade, vfoyer and vhall). What is done in the rooms is here and in
// venue_games.js (darts, pool, the rhythm games, bowling), venue_arcade.js (the two
// cabinet games) and venue_films.js (the three films).
//
//   game.venues.sites            the places of these kinds ({ id, kind, name, x, z, venue })
//   game.venues.cur              the game being played, or null
//   game.venues.strength(who)    0 to 10, earned in the gym (a little a game day)
//   game.venues.drunk            seconds the last drinks still last
//   game.venues.serialize() / load(data)      the save's `venues` key
//
// Cost: nothing is made per place. The things that move (balls, pins, darts, the club's
// lights, cue and markers) are five instanced meshes made once and filled only in the
// room the player is in; the dartboard, the two playable cabinet screens, the cinema
// screen and the lettering over the door are five planes with a canvas each, drawn on
// only when what they show changes. All of it uses the interiors' furniture material
// and the plain textured material of the door signs: no new shader programs.

import * as THREE from 'three';
import { box, cyl, part, merge, SPHERE } from '../core/geom.js';
import { makeInstanced } from '../world/nearfield.js';
import { AMB } from '../world/interiors/material.js';
import { classify, partStoreys, styleName } from '../world/interiors/layout.js';
import { STATIONS } from '../audio/radio.js';
import { btn } from './panel.js';
import { Darts, Pool, Rhythm, Bowling, RHYTHMS, BOARD, cameraRoom } from './venue_games.js';
import { ArcadePlay, ARCADE, drawAttract } from './venue_arcade.js';
import { FILMS, drawIdleScreen } from './venue_films.js';
import { VenueLife } from './venue_life.js';

export const VENUE_KINDS = ['bar', 'club', 'gym', 'bowling', 'arcade', 'cinema'];
// the smallest building that will do: [short side, long side, the floor area wanted]
const NEED = { bar: [7.5, 8.5, 120], club: [10, 10.5, 190], gym: [8.5, 9.5, 150], bowling: [6, 12.8, 230], arcade: [7, 8.5, 120], cinema: [8.5, 13.5, 240] };
// opening hours [from, to) by the game's clock
export const HOURS = { bar: [11, 2], club: [16, 5], gym: [6, 22], bowling: [10, 24], arcade: [10, 24], cinema: [11, 24] };
const WHAT = { bar: 'bar: drinks, darts, pool', club: 'night club: the dance floor', gym: 'gym: weights, treadmill, punch bag', bowling: 'bowling alley', arcade: 'arcade: two games to play', cinema: 'cinema: three films' };
const CLUB_FEE = 15, CLUB_STATION = 0;        // (Neon Daydream FM: dance-pop, 124 beats a minute)
const DRINKS = [['Beer', 6, 1], ['Whisky', 9, 2], ['Rum and cola', 8, 1.5], ['Lemonade', 3, 0], ['Coffee', 3, -1]];
const hh = (h) => `${String(Math.floor(h) % 24).padStart(2, '0')}:00`;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3(), _e = new THREE.Euler();
const TILE_COLS = [0xff3fa4, 0x29d8ff, 0x9a4dff, 0xffd23f, 0x4dff9a, 0xff5a3a];

// A handful of instances of one shape, drawn with the interiors' furniture material.
class Inst {
    constructor(scene, geo, mat, cap, name) {
        geo.deleteAttribute('uv');
        const m = this.mesh = makeInstanced(geo, mat, cap, true, [{ name: 'aLamp', size: 1 }]);
        m.geometry.attributes.aLamp.array.fill(1);
        m.frustumCulled = false; m.visible = false; m.name = name;
        this.cap = cap; this.n = 0;
        scene.add(m);
    }
    // i-th instance at (x, y, z), turned by quaternion q (null: none), scaled, coloured
    put(i, x, y, z, q, sx, sy, sz, hex) {
        if (i >= this.cap) return;
        _m.compose(_p.set(x, y, z), q || _q.identity(), _s.set(sx, sy, sz));
        _m.toArray(this.mesh.instanceMatrix.array, i * 16);
        _c.setHex(hex);
        const c = this.mesh.instanceColor.array;
        c[i * 3] = _c.r; c[i * 3 + 1] = _c.g; c[i * 3 + 2] = _c.b;
    }
    show(n) {
        const m = this.mesh;
        if (n === 0 && m.count === 0) { m.visible = false; return; }
        m.count = Math.min(n, this.cap); m.visible = n > 0;
        m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
    }
}

// A plane with a canvas on it (the plain textured material of the signs over doors).
class Screen {
    constructor(scene, w, h, name) {
        const c = this.canvas = document.createElement('canvas');
        c.width = w; c.height = h;
        this.ctx = c.getContext('2d');
        this.ctx.fillStyle = '#000'; this.ctx.fillRect(0, 0, w, h);
        const tex = this.tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
        const m = this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
        m.visible = false; m.frustumCulled = false; m.name = name;
        scene.add(m);
    }
    // at (x, y, z) facing along (sin rot, cos rot), w by h metres
    place(x, y, z, rot, w, h) { const m = this.mesh; m.position.set(x, y, z); m.rotation.set(0, rot, 0); m.scale.set(w, h, 1); m.visible = true; }
    hide() { this.mesh.visible = false; }
    changed() { this.tex.needsUpdate = true; }
}

export class Venues {
    constructor(game) {
        const g = this.game = game;
        this.perfName = 'venues';
        this.modal = true;                 // (the club's lights and music go on while a game is played)
        this.map = g.activities.map;
        this.I = g.interiors;
        this.sites = this.map ? this.map.sites.filter((s) => VENUE_KINDS.includes(s.kind)) : [];
        this.rooms = new Map();            // building id -> the furnished room of a venue
        this.room = null;                  // the one the player is in (or nearest to)
        this.cur = null;                   // the game being played
        this.drunk = 0; this.drunkK = 0; this.duiT = 0;
        this.ticket = null;                // { site, film } bought at a cinema's counter
        this.film = null;                  // the film being shown
        this.data = { str: {}, day: {}, hi: {} };
        this.timer = 0; this.fastT = 0; this.t = 0; this.hudT = 0; this.hudKey = '';
        this.todo = [];                    // canvases still to be drawn for the room that was come to, one a frame
        this.music = { level: 0, muffle: 1 };
        this.cost = { ms: 0, max: 0, assign: 0, tick: 0, gameSum: 0, gameN: 0, gameMax: 0, last: null };      // the update's time (ms): smoothed, the longest; the longest giving of a building, and four-a-second pass
        this.buildKit();
        this.buildHud();
        this.handlers();
        this.life = new VenueLife(this);      // opponents, friends, owning a place, cards (venue_life.js)
        this.I.onFurnish.push((o, s, plan, F) => this.furnished(o, s, F));
        this.I.onClear.push((o, s) => this.cleared(o, s));
        // what Esc does while a game is on, and the game's own frame (game.js updateModal)
        this.shell = { update: (dt) => this.step(dt), close: () => this.quit('You stopped') };
        // (a click is taken when it is made: a quick one between two slow frames still throws the dart)
        if (g.canvas) g.canvas.addEventListener('mousedown', (e) => { if (this.cur && e.button === 0) this.clicked = true; });
        this.lib = { Bowling, FILMS, ARCADE };      // (for the test: the scoring rules, the films)
    }

    // ------------------------------------------------------------------ what is drawn
    buildKit() {
        const scene = this.game.scene, mat = this.I.matProp;
        const P = [1, 0.4, 0, 0], N = [1, 0.5, 0, 1];
        const pin = merge([cyl(0.055, 0.26, 0xffffff, 0, 0.16, 0, P, 10), cyl(0.03, 0.14, 0xffffff, 0, 0.34, 0, P, 8), cyl(0.036, 0.03, 0xc8102e, 0, 0.3, 0, [0, 0.5, 0, 0], 8), part(SPHERE(8, 6), 0xffffff, 0, 0.41, 0, 0, 0, 0, P, 0.036, 0.036, 0.036)]);
        const dart = merge([box(0.008, 0.008, 0.16, 0xc9a23a, 0, 0, 0.02, [0, 0.3, 0.8, 0]), box(0.05, 0.004, 0.06, 0xffffff, 0, 0, 0.11, P), box(0.004, 0.05, 0.06, 0xffffff, 0, 0, 0.11, P), box(0.003, 0.003, 0.05, 0xcfd4d8, 0, 0, -0.08, [0, 0.3, 0.9, 0])]);
        this.kit = {
            balls: new Inst(scene, merge([part(SPHERE(14, 10), 0xffffff, 0, 0, 0, 0, 0, 0, P)]), mat, 12, 'venue:balls'),
            pins: new Inst(scene, pin, mat, 10, 'venue:pins'),
            darts: new Inst(scene, dart, mat, 4, 'venue:darts'),
            glow: new Inst(scene, merge([box(1, 1, 1, 0xffffff, 0, 0, 0, N)]), mat, 64, 'venue:glow'),
            matte: new Inst(scene, merge([box(1, 1, 1, 0xffffff, 0, 0, 0, P)]), mat, 12, 'venue:matte'),
        };
        this.scr = {
            board: new Screen(scene, 256, 256, 'venue:dartboard'),
            sign: new Screen(scene, 512, 64, 'venue:sign'),
            cabA: new Screen(scene, 256, 192, 'venue:cabinet 1'),
            cabB: new Screen(scene, 256, 192, 'venue:cabinet 2'),
            film: new Screen(scene, 384, 192, 'venue:cinema screen'),
        };
        drawBoard(this.scr.board.ctx); this.scr.board.changed();
    }
    buildHud() {
        const $ = (id) => document.getElementById(id);
        this.el = { hud: $('venuehud'), title: $('vhtitle'), line: $('vhline'), keys: $('vhkeys'), lanes: $('vhlanes'), meter: $('vhmeter'), fill: $('vhfill'), flash: $('vhflash') };
    }
    // the three lines of the game's panel (written only when they change)
    hud(title, line, keys) {
        const k = title + '|' + line + '|' + keys;
        if (k === this.hudKey || !this.el.hud) return;
        this.hudKey = k;
        this.el.title.textContent = title; this.el.line.innerHTML = line; this.el.keys.textContent = keys;
    }
    flash(text, good) { const f = this.el.flash; if (!f) return; f.textContent = text; f.className = good ? 'good' : 'bad'; void f.offsetWidth; f.classList.add('go'); }
    meter(v) { if (!this.el.meter) return; if (v === null) { this.el.meter.classList.add('hidden'); return; } this.el.meter.classList.remove('hidden'); this.el.fill.style.width = `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%`; }

    // ------------------------------------------------------------------ which building
    // Every second: the places near the player that have no building yet get the nearest
    // one that suits (by the record alone: its size, its storeys, what it is).
    assign(P) {
        const g = this.game, reg = this.I.reg, places = g.places;
        if (!reg.ready || !places) return;
        for (const s of this.sites) {
            const dx = s.x - P.x, dz = s.z - P.z;
            if (dx * dx + dz * dz > 300 * 300) continue;
            if (s.venue) { if (places.taken.has(s.venue.id) && reg.special.get(s.venue.id)) continue; s.venue = null; }
            const id = this.pick(s);
            if (id < 0) continue;
            const p = places.set(id, s.kind, s.name, { venue: true, site: s });
            if (!p) continue;
            s.venue = p;
            // the marker goes to the door
            s.x = p.x; s.z = p.z; s.y = g.world.groundAt(p.x, p.z); s.r = 1.7;
            s.blip.x = p.x; s.blip.z = p.z;
            if (this.map) this.map.nearT = 0;
        }
    }
    pick(s) {
        const g = this.game, reg = this.I.reg, places = g.places, need = NEED[s.kind];
        let best = -1, bs = 1e9;
        for (const id of reg.near(s.x, s.z, 170, this._near || (this._near = []))) {
            if (places.taken.has(id) || reg.special.has(id) || g.progress.home === id) continue;
            const b = reg.rec(id), lo = Math.min(b.w, b.d), hi = Math.max(b.w, b.d);
            // (the Miami quarter's buildings stand wall to wall on their real footprints: a room's door can open
            // into the next building, so none of them is made a venue; its places of these kinds stay markers)
            if (b.id >= 0x6000000 && b.id < 0x7000000) continue;
            if (lo < need[0] || hi < need[1] || lo > 60 || hi > 90) continue;
            const d = reg.dist(id, s.x, s.z);
            if (d > 170) continue;
            const n = partStoreys(b).length, cls = classify(b, n), sn = styleName(b.style);
            if (cls === 'petrol' || cls === 'silo' || cls === 'parking' || cls === 'hotel' || cls === 'hangar' || /CHURCH|SCHOOL|HOSPITAL|POLICE|STADIUM/.test(sn)) continue;
            if (g.destruction && g.destruction.states && g.destruction.states.has(id)) continue;       // (a wreck is no place to go out)
            const shop = (b.flags & 1) === 1;
            // (not on a slope if it can be helped: the land comes up through a floor that is cut into a hill)
            const H = g.world.plan, hw = b.w / 2 - 1, hd = b.d / 2 - 1;
            let lo2 = 1e9, hi2 = -1e9;
            for (let k = 0; k < 5; k++) { const hh = H.heightAt(b.x + (k === 4 ? 0 : k & 1 ? hw : -hw), b.z + (k === 4 ? 0 : k & 2 ? hd : -hd)); if (hh < lo2) lo2 = hh; if (hh > hi2) hi2 = hh; }
            const slope = hi2 - lo2;
            const score = (slope > 0.6 ? 80 + slope * 40 : slope * 10) + d + Math.abs(b.w * b.d - need[2]) * 0.05 + (shop ? 0 : 30) + (n > 1 ? 25 + n * 4 : 0) + (cls === 'house' || cls === 'cabin' ? 45 : cls === 'barn' || cls === 'factory' ? 30 : 0);
            if (score < bs) { bs = score; best = id; }
        }
        return best;
    }
    venueOf(o) { const sp = o && o.B && o.B.special; return sp && sp.venue ? sp.site : null; }

    // ------------------------------------------------------------------ the door
    open(kind, hour = this.game.hour) { const [a, b] = HOURS[kind]; return a < b ? hour >= a && hour < b : hour >= a || hour < b; }
    feeDue(s) { return s.kind === 'club' && (this.game.hour >= 20 || this.game.hour < 5) && !(s.paid > this.game.playTime) && !this.owned(s) && !(this.game.sidelife && this.game.sidelife.clubFree()); }      // (a face the doorman knows gets in free: sidelife.js)
    // (a place the player owns lets him in free: the property piece, if it is in the game)
    owned(s) {
        if (this.life.owns(s)) return true;
        const pr = this.game.property;
        if (!pr || typeof pr.list !== 'function') return false;
        try { return pr.list().some((p) => p.owned && Math.hypot(p.x - s.x, p.z - s.z) < 30); } catch (e) { return false; }
    }
    wanted() { const p = this.game.police; return !!(p && p.wanted > 0); }
    why(s) {
        if (!this.open(s.kind)) return `${s.name} is closed (open ${hh(HOURS[s.kind][0])} to ${hh(HOURS[s.kind][1])})`;
        if (s.kind === 'club' && this.wanted()) return 'The doorman shakes his head: not with the police looking for you';
        if (this.feeDue(s)) return `E: pay $${CLUB_FEE} at the door of ${s.name}`;
        return '';
    }
    // Four times a second: the doors of the open venues are locked to a player who may not come in.
    doors() {
        const I = this.I, ins = I.inside;
        for (const [id, R] of this.rooms) {
            const o = R.o, s = R.site;
            const shut = !(ins && ins.o === o) && this.why(s) !== '';
            if (shut === R.shut) continue;
            R.shut = shut;
            for (const d of o.B.doors) { if (d.broken) continue; d.lock = shut; if (shut) { d.want = 0; d.held = false; } }
            I.doorsDirty = true;
            void id;
        }
    }
    payFee(s) {
        const g = this.game;
        if (g.money < CLUB_FEE) { g.ui.message(`The door is $${CLUB_FEE} tonight`, 2.5); return; }
        g.money -= CLUB_FEE; if (g.audio) g.audio.cash();
        s.paid = g.playTime + g.settings.dayMinutes * 60 * 0.5;       // (good until the morning)
        g.ui.message(`$${CLUB_FEE} paid: in you go`, 2.5);
        this.fastT = 0;
    }
    // What the marker at the door says (activities_map.js asks while the player stands in it).
    doorHint(s) {
        const w = this.why(s);
        if (w) return w;
        const vip = s.kind === 'club' && this.game.sidelife ? `  G: the VIP room (${this.game.sidelife.fame() >= 120 ? 'free for you' : '$150'})` : '';
        const known = s.kind === 'club' && this.game.sidelife && (this.game.hour >= 20 || this.game.hour < 5) && this.game.sidelife.clubFree() ? ' The doorman knows your face.' : '';
        return `${s.name}: ${WHAT[s.kind]}. Walk in.${known}${vip}`;
    }
    doorKey(s) { if (this.feeDue(s) && this.open(s.kind) && !this.wanted()) this.payFee(s); }       // (E at a club's door at night)

    // ------------------------------------------------------------------ the rooms
    furnished(o, st, F) {
        const s = this.venueOf(o);
        if (!s || st !== 0) return;
        const R = { o, F, site: s, kind: s.kind, shut: null, lanes: [], cabs: [], seats: [] };
        for (const it of F.items) {
            if (it.use === 'darts') { if (it.t === 'dartboard') R.board = it; }
            else if (it.use === 'pool') R.table = it;
            else if (it.use === 'dance') R.floor = it;
            else if (it.use === 'bowl') R.lanes.push(it);
            else if (it.use === 'arcade') R.cabs[it.n] = it;
            else if (it.use === 'screen') R.screen = it;
            else if (it.use === 'dj') R.dj = it;
        }
        if (s.kind === 'bowling' || s.kind === 'arcade') for (const it of F.items) if (it.use === 'buy' && it.t === 'shopcounter') it.use = 'vdesk';      // (its counter also sells the place)
        this.rooms.set(o.id, R);
        // the doorman of a club stands outside by the door
        const d = o.B.doors[0];
        if (s.kind === 'club' && d && this.game.people && !R.doorman) {
            const a = this.game.people.actor({ shirt: 0x141518, pants: 0x141518, sleeves: 1, build: 1.15 });
            const x = d.x + d.nx * 0.9 + d.tx * 1.2, z = d.z + d.nz * 0.9 + d.tz * 1.2;
            a.fig.pos.set(x, this.game.world.groundAt(x, z), z); a.fig.yaw = Math.atan2(d.nx, d.nz);
            a.update = (dt, act) => { act.anim.play('stand', {}, 0.3); if (this.wanted() && Math.hypot(this.game.player.pos.x - x, this.game.player.pos.z - z) < 5) act.anim.playUpperBody('shrug', 1); };
            R.doorman = a;
        }
        this.fastT = 0;
    }
    cleared(o, st) {
        const R = this.rooms.get(o.id);
        if (!R || st !== 0) return;
        // (the game is ended in its own next frame: game.js is in the middle of the window's update now)
        if (this.cur && this.cur.R === R) this.gone = true;
        if (this.film && this.film.R === R) this.endFilm(false);
        if (R.doorman) { this.game.people.release(R.doorman); R.doorman = null; }
        this.life.roomGone(R);
        this.rooms.delete(o.id);
        if (this.room === R) this.attach(null);
    }
    // The planes with a canvas go to the room the player is in (or the nearest one). They
    // are put in place at once; what each shows is drawn one canvas a frame after that
    // (lettering is the slow part of a canvas: never two of them in one frame).
    attach(R) {
        this.room = R;
        const S = this.scr, todo = this.todo;
        todo.length = 0;
        for (const k in S) S[k].hide();
        for (const k in this.kit) this.kit[k].show(0);
        if (!R) return;
        const o = R.o, d = o.B.doors[0], y0 = o.B.storeys[0].floor;
        // the lettering over the door
        if (d) {
            const name = R.site.name.toUpperCase(), w = Math.min(7, 0.36 * name.length + 1.2);
            S.sign.place(d.x + d.nx * 0.24, y0 + 3.0, d.z + d.nz * 0.24, Math.atan2(d.nx, d.nz), w, w / 8);
            S.sign.mesh.visible = false;
            todo.push(() => {
                const x = S.sign.ctx;
                x.fillStyle = '#051A53'; x.fillRect(0, 0, 512, 64);
                x.fillStyle = TILE_HEX[VENUE_KINDS.indexOf(R.kind)]; x.fillRect(0, 58, 512, 6);
                x.font = `900 ${name.length > 18 ? 34 : 42}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#FFC837';
                x.fillText(name, 256, 30);
                S.sign.changed(); S.sign.mesh.visible = true;
            });
        }
        const front = (it, up, out) => [it.x + Math.sin(it.rot) * out, it.y + up, it.z + Math.cos(it.rot) * out];
        if (R.board) { const [x, y, z] = front(R.board, 1.73, 0.032); S.board.place(x, y, z, R.board.rot, 0.8, 0.8); }
        R.cabs.forEach((it, n) => {
            if (!it) return;
            const sc = n === 0 ? S.cabA : S.cabB, [x, y, z] = front(it, 1.35, 0.12);
            sc.place(x, y, z, it.rot, 0.56, 0.44);
            sc.mesh.visible = false;
            todo.push(() => { drawAttract(sc.ctx, n, this.hi(n)); sc.changed(); sc.mesh.visible = true; });
        });
        if (R.screen) {
            const it = R.screen, k = it.sc || 1, [x, y, z] = front(it, 2.25 * k, 0.04 * k);
            S.film.place(x, y, z, it.rot, 5.8 * k, 2.9 * k);
            S.film.mesh.visible = false;
            todo.push(() => { if (!this.film) { drawIdleScreen(S.film.ctx, R.site.name, FILMS.map((f) => f.title)); S.film.changed(); } S.film.mesh.visible = true; });
        }
    }

    // ------------------------------------------------------------------ things to use
    handlers() {
        const g = this.game, H = this.I.handlers;
        const R = (o) => this.rooms.get(o.id);
        const best = (s, f, unit) => { const r = this.map.prog.acts[s.id]; return r && r[f] !== undefined ? ` (best ${r[f]}${unit})` : ''; };
        const lock0 = H.lock;
        H.lock = {
            label: (d, o) => { const s = this.venueOf(o); return s ? this.why(s) || 'The door is locked' : lock0.label(d, o); },
            use: (d, o) => { const s = this.venueOf(o); if (s) this.doorKey(s); else lock0.use(d, o); },
        };
        H.vdrink = { label: () => 'E: order at the bar', use: (it, o) => this.bar(R(o)) };
        H.darts = { label: (it, o) => `E: darts, 301 down ($5)${best(R(o).site, 'd', ' darts')}`, use: (it, o) => R(o).board && this.life.offer(R(o), 'Darts: 301 down', 5, () => new Darts(this, R(o), R(o).board)) };
        H.pool = { label: (it, o) => `E: a frame of pool ($5)${best(R(o).site, 'p', ' shots')}`, use: (it, o) => this.life.offer(R(o), 'Pool', 5, () => new Pool(this, R(o), it)) };
        H.dance = { label: (it, o) => `E: dance${best(R(o).site, 'b', ' in tips')}`, use: (it, o) => this.play(new Rhythm(this, R(o), it, 'dance')) };
        H.dj = { label: () => `The DJ is playing ${STATIONS[CLUB_STATION].name}`, use: () => g.ui.message('"Requests? It is all one long tune tonight."', 3) };
        for (const k of ['weights', 'treadmill', 'punchbag']) H[k] = { label: (it, o) => `E: ${RHYTHMS[k].offer} ($${RHYTHMS[k].cost})${best(R(o).site, RHYTHMS[k].field, RHYTHMS[k].unit)}`, use: (it, o) => this.fee(R(o), RHYTHMS[k].cost) && this.play(new Rhythm(this, R(o), it, k)) };
        H.karaoke = { label: (it, o) => `E: sing a song${best(R(o).site, 'k', ' in tips')}`, use: (it, o) => this.play(new Rhythm(this, R(o), it, 'karaoke')) };
        H.blackjack = { label: () => 'E: sit down at the blackjack table', use: (it, o) => this.life.blackjack(R(o)) };
        H.vdesk = { label: (it, o) => (this.life.owns(R(o).site) ? 'E: your till, and something to eat' : 'E: the counter (food and drink; the place is for sale)'), use: (it, o) => g.panel.open({ title: R(o).site.name, render: () => `<div class="opts">${btn('food', 0, 'Something to eat or drink', 0, 1)}${btn('office', 0, this.life.owns(R(o).site) ? 'The till' : 'Ask about buying the place', 0, 1)}</div>`, act: (d) => { const Rm = R(o); g.panel.close(); if (d.do === 'office') this.life.office(Rm); else this.I.interact.menu('buy'); return 'closed'; } }) };
        H.gymdesk = { label: () => `E: the trainer's desk (your strength: ${this.strength()} of 10)`, use: (it, o) => { g.ui.message(this.gainLeft() > 0 ? `"Finish a set cleanly and you get stronger: up to two points a day. You are at ${this.strength()} of 10."` : '"That is enough for today. Come back tomorrow."', 4.5); this.life.office(R(o)); } };
        H.bowl = { label: (it, o) => `E: bowl ten frames on lane ${it.lane + 1} ($8)${best(R(o).site, 'b', ' points')}`, use: (it, o) => this.life.offer(R(o), `Bowling, lane ${it.lane + 1}`, 8, () => new Bowling(this, R(o), it)) };
        H.arcade = { label: (it) => `E: play ${ARCADE[it.n].title} ($2)${this.hi(it.n).length ? ` (high score ${this.hi(it.n)[0]})` : ''}`, use: (it, o) => this.fee(R(o), 2) && this.play(new ArcadePlay(this, R(o), it)) };
        H.arcadebusy = { label: () => 'Somebody is on this one (the two by the door are free)', use: () => {} };
        H.ticket = { label: (it, o) => (this.ticket && this.ticket.site === R(o).site ? `Your ticket: "${FILMS[this.ticket.film].title}". Take a seat in the hall.` : 'E: buy a ticket ($12)'), use: (it, o) => this.tickets(R(o)) };
        H.cinemaseat = {
            label: (it, o) => (g.player.sitting ? null : this.ticket && this.ticket.site === R(o).site ? `E: sit down and watch "${FILMS[this.ticket.film].title}"` : 'E: sit down (the film starts when you have a ticket from the counter)'),
            use: (it, o) => { this.I.interact.sit(it); const Rm = R(o); if (this.ticket && this.ticket.site === Rm.site && Rm.screen) this.startFilm(Rm, it); },
        };
        H.screen = { label: () => null, use: () => {} };
    }
    // what a game costs here: nothing in the player's own place, or with a good friend along who pays
    fee(R, n) { return this.pay(this.life.free(R.site) ? 0 : n); }
    pay(n) {
        const g = this.game;
        if (g.state !== 'playing' || g.mode !== 'foot') return false;
        if (g.money < n) { g.ui.message(`That costs $${n}`, 2); return false; }
        g.money -= n;
        if (g.audio && n > 0) g.audio.cash();
        return true;
    }

    // ------------------------------------------------------------------ drinks
    bar(R) {
        const g = this.game, Lo = g.loadouts[g.who];
        g.panel.open({
            title: R.site.name,
            render: () => `<p>Health <b>${Math.round(Lo.health)}</b> / 100${this.drunk > 0 ? ` &middot; you feel the last one for another ${Math.ceil(this.drunk)} s` : ''}</p><p>A drink goes to your head for a minute: the room sways, and the police notice a driver who has had one.</p><div class="opts">${DRINKS.map(([n, p], i) => btn('drink', i, n, this.life.free(R.site) ? 0 : p, g.money)).join('')}${btn('office', 0, this.life.owns(R.site) ? 'The till' : 'Ask about buying the place', 0, 1)}</div>`,
            act: (d) => {
                if (d.do === 'office') { g.panel.close(); this.life.office(R); return 'closed'; }
                const [n, p, k] = DRINKS[Number(d.v)];
                if (!g.panel.pay(this.life.free(R.site) ? 0 : p)) return;
                this.life.round();
                Lo.health = Math.min(100, Lo.health + (k > 0 ? 10 : 5));
                if (k > 0) { this.drunk = Math.min(150, Math.max(this.drunk, 0) + 60); this.drunkK = Math.min(3, this.drunkK + k); g.ui.message(`${n}: it goes to your head`, 2.5); }
                else if (k < 0) { this.drunk = Math.max(0, this.drunk - 30); g.ui.message(`${n}: that clears the head a little`, 2.5); }
                else g.ui.message(n, 2);
                g.progress.drinks = (g.progress.drinks || 0) + 1;
            },
        });
    }
    // After the camera is placed (game.js): the sway of a drink.
    afterCamera(cam, dt) {
        if (this.drunk <= 0) return;
        const k = Math.min(1, this.drunk / 12) * Math.min(1.6, 0.5 + this.drunkK * 0.4), t = this.t;
        cam.rotateZ(Math.sin(t * 0.9) * 0.055 * k);
        cam.rotateX(Math.sin(t * 0.63 + 1) * 0.022 * k);
        cam.rotateY(Math.sin(t * 0.47 + 2) * 0.03 * k);
        void dt;
    }

    // ------------------------------------------------------------------ the cinema
    tickets(R) {
        const g = this.game;
        if (this.ticket && this.ticket.site === R.site) { g.ui.message('You have your ticket: take a seat in the hall', 2.5); return; }
        g.panel.open({
            title: R.site.name,
            render: () => `<p>Three short films tonight. A ticket is $12; the film starts when you sit down in the hall, and two hours go by. Get up to leave at any time.</p><div class="opts">${FILMS.map((f, i) => btn('film', i, `${f.title} <small>${f.kind}</small>`, this.life.free(R.site) ? 0 : 12, g.money)).join('')}${btn('office', 0, this.life.owns(R.site) ? 'The till' : 'Ask about buying the place', 0, 1)}</div>`,
            act: (d) => {
                if (d.do === 'office') { g.panel.close(); this.life.office(R); return 'closed'; }
                if (!g.panel.pay(this.life.free(R.site) ? 0 : 12)) return;
                this.ticket = { site: R.site, film: Number(d.v) };
                g.panel.close();
                g.ui.message(`A ticket for "${FILMS[this.ticket.film].title}": through the door to the hall, any seat`, 4);
                return 'closed';
            },
        });
    }
    startFilm(R, seat) {
        if (this.film) return;
        const g = this.game, f = FILMS[this.ticket.film], sc = R.screen;
        this.film = { R, f, t: 0, drawT: 0, seat, lampWas: R.o.lamp.get(0) };
        this.ticket = null;
        R.o.lamp.set(0, false);                 // the lights go down
        // look at the screen
        g.rig.yaw = Math.atan2(sc.x - seat.x, sc.z - seat.z); g.rig.pitch = 0.05;
        g.ui.message(`"${f.title}" begins. E or a step: leave.`, 4);
    }
    endFilm(seen, drop = false) {
        const F = this.film, g = this.game;
        if (!F) return;
        this.film = null;
        if (F.lampWas === undefined) F.R.o.lamp.delete(0); else F.R.o.lamp.set(0, F.lampWas);
        drawIdleScreen(this.scr.film.ctx, F.R.site.name, FILMS.map((f) => f.title)); this.scr.film.changed();
        if (drop) return;                 // (another game is being loaded: nothing of this one goes into it)
        this.map.record(F.R.site);
        if (seen) this.life.did('film');
        if (g.autosaveSoon) g.autosaveSoon('cinema');
        g.ui.message(seen ? `"${F.f.title}": the end. Two hours have gone by.` : `You left "${F.f.title}" before the end.`, 4);
    }
    filmStep(dt) {
        const F = this.film, g = this.game;
        if (!g.player.sitting) { this.endFilm(false); return; }
        F.t += dt;
        // two game hours over the length of the film (the clock's own going is part of them)
        g.hour = (g.hour + dt * Math.max(0, 2 / F.f.secs - 24 / (g.settings.dayMinutes * 60))) % 24;
        // (the film's music: one soft note every half second from a short tune of its own, on the existing voices)
        F.noteT = (F.noteT || 0) - dt;
        if (F.noteT <= 0 && F.t > 3 && F.t < F.f.secs - 3 && g.audio && g.audio.ok) {
            F.noteT = 0.5;
            const tune = F.f.tune, k = (F.note = (F.note || 0) + 1);
            const n = tune[k % tune.length];
            if (n) g.audio.tone(220 * Math.pow(2, n / 12), 0.035, 0.6, k % 8 === 0 ? 'sine' : 'triangle');
        }
        F.drawT -= dt;
        if (F.drawT <= 0) { F.drawT = 1 / 12; F.f.draw(this.scr.film.ctx, F.t, 384, 192); this.scr.film.changed(); }
        AMB.value *= 0.1;                        // dark in the hall, whatever the hour outside
        if (F.t >= F.f.secs) this.endFilm(true);
    }

    // ------------------------------------------------------------------ strength (the gym)
    strength(who = this.game.who) { return Math.min(10, this.data.str[who] || 0); }
    today() { const g = this.game; return Math.floor(g.playTime / (g.settings.dayMinutes * 60)); }
    gainLeft(who = this.game.who) { const d = this.data.day[who]; return this.strength(who) >= 10 ? 0 : d && d[0] === this.today() ? Math.max(0, 2 - d[1]) : 2; }
    gain(who = this.game.who) {
        if (this.gainLeft(who) <= 0) return false;
        const d = this.data.day[who], day = this.today();
        this.data.day[who] = d && d[0] === day ? [day, d[1] + 1] : [day, 1];
        this.data.str[who] = this.strength(who) + 1;
        return true;
    }
    // the cabinets' high scores (five a game)
    hi(n) { return this.data.hi[ARCADE[n].id] || []; }
    addHi(n, score) {
        const l = this.data.hi[ARCADE[n].id] || (this.data.hi[ARCADE[n].id] = []);
        l.push(Math.round(score)); l.sort((a, b) => b - a); l.length = Math.min(5, l.length);
        return l[0] === Math.round(score);
    }
    serialize() { return { str: this.data.str, day: this.data.day, hi: this.data.hi, drunk: Math.round(this.drunk), life: this.life.serialize() }; }
    load(d) {
        this.data = { str: {}, day: {}, hi: {} };
        this.drunk = 0; this.drunkK = 0; this.ticket = null;
        if (this.cur) this.quit('');
        if (this.film) this.endFilm(false, true);
        for (const s of this.sites) s.paid = 0;
        this.life.load(d && typeof d === 'object' ? d.life : null);
        if (!d || typeof d !== 'object') return;
        const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
        for (const [k, v] of Object.entries(obj(d.str))) if (Number.isFinite(Number(v))) this.data.str[k] = Math.max(0, Math.min(10, Math.round(Number(v))));
        for (const [k, v] of Object.entries(obj(d.day))) if (Array.isArray(v) && v.length === 2 && v.every(Number.isFinite)) this.data.day[k] = [v[0], v[1]];
        for (const [k, v] of Object.entries(obj(d.hi))) if (Array.isArray(v) && ARCADE.some((q) => q.id === k)) this.data.hi[k] = v.filter(Number.isFinite).sort((x, y) => y - x).slice(0, 5);
        if (Number.isFinite(d.drunk) && d.drunk > 0) { this.drunk = Math.min(150, d.drunk); this.drunkK = 1; }
    }

    // ------------------------------------------------------------------ a game is played
    play(G) {
        const g = this.game;
        if (g.state !== 'playing' || this.cur) return false;
        this.cur = G; this.gone = false;
        g.state = 'modal'; g.modal = this.shell;
        g.input.clearButtons(); g.input.edges.clear();
        if (g.weapons) g.weapons.hide();
        g.player.vel.set(0, 0, 0);
        g.player.setGhost(false);
        g.ui.showHud(false);
        this.back = { x: g.player.pos.x, y: g.player.pos.y, z: g.player.pos.z, yaw: g.player.yaw, rigYaw: g.rig.yaw, rigPitch: g.rig.pitch, fov: g.camera.fov };
        this.clickWas = true; this.clicked = false; this.hudKey = ''; this.hudT = 0;
        // the room of the building's floor the game is in: its camera stays inside it
        const it = G.it, plan = G.R.F.plan;
        this.box = plan.rooms.find((r) => it.x >= r.x0 && it.x <= r.x1 && it.z >= r.z0 && it.z <= r.z1) || null;
        this.boxTop = plan.ceil;
        if (this.el.hud) { this.el.hud.classList.remove('hidden'); this.el.hud.dataset.game = G.name; this.el.lanes.innerHTML = ''; this.el.lanes.classList.add('hidden'); this.meter(null); this.el.flash.textContent = ''; }
        G.enter();
        return true;
    }
    // The game's frame (the world goes on behind it).
    step(dt) {
        const G = this.cur, g = this.game;
        if (!G) return;
        if (this.gone) { this.gone = false; G.keepPlace = true; this.quit(''); return; }      // (its room is no longer there)
        const t0 = performance.now();
        const s = g.input.state, I = g.input;
        const click = s.click > 0.5, hold = click || I.down('Space');
        const inp = this.inp || (this.inp = {});
        inp.e = I.consume('start'); inp.space = I.consume('space'); inp.x = I.consume('cancel');
        inp.click = (click && !this.clickWas) || this.clicked === true; inp.hold = hold; this.clicked = false; inp.release = !hold && this.holdWas;
        inp.mx = s.pickX || 0; inp.my = s.pickY || 0; inp.moveX = s.moveX || 0; inp.moveY = s.moveY || 0;
        this.clickWas = click; this.holdWas = hold;
        // a gamepad: the left stick is WASD already; the right stick aims, the right trigger or A is the mouse button, B stops
        if (I.gp && I.lastDevice === 'gamepad') {
            if (s.stick) { inp.mx = s.pickX * 520 * dt; inp.my = s.pickY * 520 * dt; }
            const trig = s.fire > 0.5 || s.jump > 0.5;
            if (trig && !this.trigWas) inp.click = true;
            if (trig) inp.hold = true;
            this.trigWas = trig;
            if (I.consume('camera')) inp.x = true;
        }
        if (inp.x) { this.quit('You stopped'); return; }
        G.update(dt, inp);
        if (this.cur !== G) return;
        g.player.vel.set(0, 0, 0);
        cameraRoom(this.box, this.boxTop);
        G.camera(g.camera, dt);
        if (this.drunk > 0) this.afterCamera(g.camera, dt);
        this.hudT -= dt;
        if (this.hudT <= 0) { this.hudT = 0.2; G.hud(); }
        const ms = performance.now() - t0, C = this.cost;
        C.gameSum += ms; C.gameN++; if (ms > C.gameMax) C.gameMax = ms; if (ms > C.max) C.max = ms;
    }
    // Over: msg is shown; what was won is paid by the game itself before it calls this.
    quit(msg) {
        const G = this.cur, g = this.game;
        if (!G) return;
        this.cur = null;
        const C = this.cost;
        C.last = { name: G.name, ms: C.gameN ? C.gameSum / C.gameN : 0, max: C.gameMax, frames: C.gameN };      // (what the game's own frame took: the test prints it)
        C.gameSum = 0; C.gameN = 0; C.gameMax = 0;
        G.exit();
        const b = this.back;
        g.player.sitting = null; g.player.lying = false; g.player.speed = 0;
        if (!G.keepPlace) g.player.place(b.x, b.y, b.z, b.yaw);
        g.rig.yaw = b.rigYaw; g.rig.pitch = b.rigPitch;
        if (g.camera.fov !== b.fov) { g.camera.fov = b.fov; g.camera.updateProjectionMatrix(); }
        for (const k in this.kit) this.kit[k].show(0);
        if (this.el.hud) this.el.hud.classList.add('hidden');
        if (g.state === 'modal' && g.modal === this.shell) {
            g.state = 'playing'; g.modal = null;
            g.ui.showHud(true);
            g.input.clearButtons();
            if (g.weapons) g.weapons.refresh();
        }
        if (msg) g.ui.message(msg, 4.5);
        if (msg && msg !== 'You stopped') this.life.did(G.name);      // (played to its end: a friend who is along counts it)
        if (g.autosaveSoon) g.autosaveSoon('venue');
    }
    // (for the games) money won, the place's record
    win(site, pay, why) { return this.map.pay(pay, why); }

    // ------------------------------------------------------------------ the beat
    // Quarter notes of the tune that is playing, as a number that grows (the radio's own
    // clock when it is sounding; else the game's time at the station's tempo).
    bps() { return STATIONS[CLUB_STATION].bpm / 60; }
    beat() { const b = this.beatLive(); return b >= 0 ? b : this.t * this.bps(); }
    // the radio's own count of beats while the club's tune is sounding, else -1
    beatLive() {
        const A = this.game.audio;
        if (!this.ownClock && A && A.ok && A.ctx && A.ctx.state === 'running' && A.radio && A.radio.cur === STATIONS[CLUB_STATION] && A.nextBeat > 0) {       // (ownClock: the test, which slows the game's time)
            const spb = 60 / STATIONS[CLUB_STATION].bpm / 4;
            return (A.beat - (A.nextBeat - A.now()) / spb) / 4;
        }
        return -1;
    }

    // ------------------------------------------------------------------ every frame
    update(dt, game) {
        const g = game, t0 = performance.now();
        this.t += dt;
        const P = g.player.pos, foot = g.mode === 'foot';
        this.timer -= dt;
        if (this.timer <= 0) { this.timer = 1; this.life.update(); this.assign(g.playerPos()); const ta = performance.now() - t0; if (ta > this.cost.assign) this.cost.assign = ta; }
        this.fastT -= dt;
        if (this.fastT <= 0) {
            this.fastT = 0.25;
            this.doors();
            // which room the planes belong to: the one the player is in, else the nearest
            let best = null, bd = 1e9;
            const ins = this.I.inside;
            for (const R of this.rooms.values()) {
                const d = ins && ins.o === R.o ? -1 : this.I.reg.dist(R.o.id, P.x, P.z);
                if (d < bd) { bd = d; best = R; }
            }
            if (best !== this.room) this.attach(best);
            this.inRoom = !!(best && bd < 0);
            // the club's tune: loud inside, muffled through the walls outside
            let lvl = 0, muf = 1;
            if (best && best.kind === 'club' && foot && this.open('club')) {
                if (bd < 0) { lvl = 1; muf = 0; } else if (bd < 45) { lvl = 0.5 * (1 - bd / 45); muf = 1; }
            }
            if (this.cur && this.cur.dance) { lvl = 1; muf = 0; }       // (a dance that is on is danced to its end)
            this.music.level = lvl; this.music.muffle = muf; this.music.station = CLUB_STATION;
            const tt = performance.now() - t0; if (tt > this.cost.tick) this.cost.tick = tt;
        }
        // a drink wears off; driving while it lasts is noticed
        if (this.drunk > 0) {
            this.drunk -= dt;
            if (this.drunk <= 0) { this.drunk = 0; this.drunkK = 0; g.ui.message('Your head is clear again', 2.5); }
            else if (g.mode === 'drive' && g.vehicle && g.vehicle.speed > 4 && g.state === 'playing') {
                this.duiT += dt;
                if (this.duiT > 6) { this.duiT = -14; if (g.police) { g.ui.message('Driving after a drink: the police have noticed', 3); g.police.crime('speeding', g.playerPos()); } }
            } else if (this.duiT > 0) this.duiT = Math.max(0, this.duiT - dt);
        }
        // (lying on the bench: the interiors stand a player up while a window is open, so it is said again every frame)
        if (this.cur && this.cur.lying) g.player.lying = true;
        if (this.todo.length) this.todo.shift()();
        const R = this.room;
        if (R && R.kind === 'club' && R.floor) this.lights(R, dt);
        if (this.film && g.state === 'playing') this.filmStep(dt);
        const ms = performance.now() - t0;
        if (!this.cur) { this.cost.ms += (ms - this.cost.ms) * 0.1; if (ms > this.cost.max) this.cost.max = ms; }
    }

    // The club's lights: the tiles of the floor flash on the beat, six beams sweep from the
    // ceiling to spots that wander over the floor. All of it is one instanced mesh.
    lights(R, dt) {
        const G = this.kit.glow, fl = R.floor, y = fl.y, top = R.F.plan.ceil - 0.05;
        if (this.cur && this.cur.usesGlow) return;
        const b = this.beat(), bi = Math.floor(b), fr = b - bi;
        let n = 0;
        const pulse = 0.55 + 0.45 * Math.max(0, 1 - fr * 2.2);
        for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) {
            const k = (i * 7 + j * 13 + bi * 5) % 6, on = ((i + j + bi) % 3) !== 0;
            _c.setHex(TILE_COLS[k]).multiplyScalar(on ? pulse : 0.18);
            G.put(n++, fl.x + (i - 2.5) * 0.66, y + 0.035, fl.z + (j - 2.5) * 0.66, null, 0.62, 0.02, 0.62, _c.getHex());
        }
        for (let k = 0; k < 6; k++) {
            const a = this.t * (0.5 + k * 0.13) + k * 1.9, rad = 1.2 + Math.sin(this.t * 0.31 + k) * 0.9;
            const sx = fl.x + Math.cos(a) * rad, sz = fl.z + Math.sin(a) * rad;
            const hx = fl.x + Math.cos(k * 1.047) * 0.6, hz = fl.z + Math.sin(k * 1.047) * 0.6;
            _d.set(sx - hx, y - top, sz - hz);
            const len = _d.length();
            _q.setFromUnitVectors(_up, _d.multiplyScalar(1 / len));
            G.put(n++, (sx + hx) / 2, (y + top) / 2, (sz + hz) / 2, _q, 0.035, len, 0.035, TILE_COLS[k]);
            G.put(n++, sx, y + 0.06, sz, null, 0.5, 0.012, 0.5, TILE_COLS[k]);
        }
        G.show(n);
        void dt;
    }

    // ------------------------------------------------------------------ the tests
    // What web/test/venues.mjs reads: where things are, so that it can walk there.
    info() {
        const R = this.room;
        return {
            sites: this.sites.length, placed: this.sites.filter((s) => s.venue).length, rooms: this.rooms.size, room: R ? R.kind : null, inRoom: !!this.inRoom,
            game: this.cur ? this.cur.name : null, film: this.film ? this.film.f.title : null, drunk: this.drunk, strength: this.strength(), ms: this.cost.ms, max: this.cost.max,
        };
    }
    // One kind played through by script, for web/test/activitymap.mjs --play 1 (as the
    // other kinds are in activities_map.js selfTest): to the nearest place of the kind
    // that gets a building, into its room, a game started at its thing and played to
    // the end by setting what the keys and the mouse would. null: no place of the kind
    // near the start has a building that suits (the caller then plays the marker's game).
    async selfTest(kind, frames) {
        const g = this.game, I = this.I, H = I.handlers, keys = g.input.keys;
        const O = this.map.testFrom || (this.map.testFrom = { x: g.playerPos().x, z: g.playerPos().z });
        const list = this.sites.filter((s) => s.kind === kind).sort((a, b) => ((a.x - O.x) ** 2 + (a.z - O.z) ** 2) - ((b.x - O.x) ** 2 + (b.z - O.z) ** 2));
        const wait = async (fn, n) => { for (let k = 0; k < n; k++) { if (fn()) return true; await frames(4); } return fn(); };
        for (const s of list.slice(0, 5)) {
            g.hour = kind === 'club' ? 17 : 15; if (g.police) g.police.wanted = 0;
            g.money = Math.max(g.money, 200);
            if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); await frames(30); if (g.people && g.people.seq && g.people.seq.player) g.people.seq.player.finish(true); await frames(3); }
            g.player.place(s.x, g.world.groundAt(s.x, s.z, 1e9), s.z, 0); this.timer = 0;
            if (!(await wait(() => !!s.venue, 60))) continue;
            g.player.place(s.x, g.world.groundAt(s.x, s.z, 1e9), s.z, 0); this.timer = 0;
            const id = s.venue.id;
            if (!(await wait(() => { const o = I.open.get(id); return !!(o && o.floors.has(0) && !o.job && this.rooms.has(id)); }, 200))) continue;
            const R = this.rooms.get(id), o = R.o, d = s.venue.door, y = o.B.storeys[0].floor;
            g.player.place(d.x - d.nx * 2.2, y + 0.02, d.z - d.nz * 2.2, 0);
            await frames(12);
            const item = (use) => R.F.items.find((it) => it.use === use);
            const m0 = g.money;
            const done = () => wait(() => !this.cur && g.state === 'playing', 3000);
            const rhythm = async () => { for (let k = 0; k < 20000 && this.cur && this.cur.nt; k++) { const c = this.cur, now = c.now(); for (let i = c.done; i < c.next; i++) if (c.ns[i] === 1 && Math.abs(c.nt[i] - now) < 0.11) c.press(c.nk[i], now); await frames(1); } };
            if (kind === 'bar') {
                const it = item('darts'); if (!it) continue;
                if (this.pay(5)) this.play(new Darts(this, R, R.board));       // (on its own: the window that asks is for a person)
                // trebles of twenty, then the number that is left
                for (let k = 0; k < 400 && this.cur; k++) {
                    const c = this.cur;
                    if (c.state === 'aim') { const n = c.rem >= 60 ? 20 : c.rem <= 20 ? c.rem : 20, r = c.rem >= 60 ? 0.1835 : 0.21, a = BOARD.order.indexOf(n) * Math.PI / 10; c.ax = Math.sin(a) * r - c.swayX; c.ay = Math.cos(a) * r - c.swayY; g.input.edges.add('start'); }
                    await frames(2);
                }
                await done();
                const r = this.map.prog.acts[s.id];
                return { ok: !this.cur && !!r && r.n > 0 && r.d > 0 && g.money > m0 - 5, note: `${s.name}: darts, ${r && r.d !== undefined ? `301 in ${r.d} darts` : 'not finished'}` };
            }
            if (kind === 'club' || kind === 'gym') {
                const use = kind === 'club' ? 'dance' : 'weights', it = item(use); if (!it) continue;
                H[use].use(it, o);
                await rhythm(); await done();
                const r = this.map.prog.acts[s.id];
                return { ok: !this.cur && !!r && r.n > 0 && r.b > 0, note: `${s.name}: ${kind === 'club' ? `danced for $${r && r.b} in tips` : `${r && r.b} reps, strength ${this.strength()}`}` };
            }
            if (kind === 'bowling') {
                const it = item('bowl'); if (!it) continue;
                if (this.pay(8)) this.play(new Bowling(this, R, it));
                for (let k = 0; k < 4000 && this.cur; k++) { const c = this.cur; if (c.state === 'aim') { keys.add('Space'); await frames(6); keys.delete('Space'); } await frames(2); }
                keys.delete('Space');
                await done();
                const r = this.map.prog.acts[s.id];
                return { ok: !this.cur && !!r && r.n > 0 && r.b !== undefined, note: `${s.name}: ten frames, ${r && r.b} points` };
            }
            if (kind === 'arcade') {
                const it = item('arcade'); if (!it) continue;
                H.arcade.use(it, o);
                await done();
                const r = this.map.prog.acts[s.id];
                return { ok: !this.cur && !!r && r.n > 0 && this.hi(it.n).length > 0, note: `${s.name}: ${ARCADE[it.n].title}, ${r && r.b} points` };
            }
            if (kind === 'cinema') {
                const seat = item('cinemaseat'); if (!seat || !R.screen) continue;
                const h0 = g.hour;
                this.ticket = { site: s, film: 0 }; g.money -= 12;
                H.cinemaseat.use(seat, o);
                const was = g.timeScale; g.timeScale = 4;
                await wait(() => !this.film, 4000);
                g.timeScale = was;
                if (I.interact && g.player.sitting) I.interact.stand();
                const dh = (g.hour - h0 + 24) % 24;
                return { ok: !this.film && dh > 1.9 && dh < 3, note: `${s.name}: "${FILMS[0].title}", ${h0.toFixed(1)} h -> ${g.hour.toFixed(1)} h` };
            }
        }
        if (this.cur) this.quit('');
        return null;
    }
    nearest(kind, x, z) { let b = null, bd = 1e12; for (const s of this.sites) if (s.kind === kind) { const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bd) { bd = d; b = s; } } return b; }
}

const TILE_HEX = ['#ffb3e6', '#e07bff', '#9bd1ff', '#ffd1f0', '#7dfcff', '#ffe9a8'];

// The face of the dartboard: twenty sectors, the doubles and trebles rings, the bull.
function drawBoard(x) {
    const S = 256, c = S / 2, k = S / BOARD.size;        // pixels a metre
    x.fillStyle = '#3a2416'; x.fillRect(0, 0, S, S);
    x.fillStyle = '#101114'; x.beginPath(); x.arc(c, c, 0.385 * k, 0, 7); x.fill();
    const seg = (r0, r1, i, col) => { const a = -Math.PI / 2 + (i - 0.5) * Math.PI / 10; x.fillStyle = col; x.beginPath(); x.arc(c, c, r1 * k, a, a + Math.PI / 10); x.arc(c, c, r0 * k, a + Math.PI / 10, a, true); x.closePath(); x.fill(); };
    for (let i = 0; i < 20; i++) {
        const dark = i % 2 === 0;
        seg(BOARD.outer, BOARD.t0, i, dark ? '#16171a' : '#e9dfc4'); seg(BOARD.t1, BOARD.d0, i, dark ? '#16171a' : '#e9dfc4');
        seg(BOARD.t0, BOARD.t1, i, dark ? '#c8102e' : '#1f8a4c'); seg(BOARD.d0, BOARD.d1, i, dark ? '#c8102e' : '#1f8a4c');
        const a = -Math.PI / 2 + i * Math.PI / 10;
        x.fillStyle = '#f2efe8'; x.font = '700 17px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(String(BOARD.order[i]), c + Math.cos(a) * 0.343 * k, c + Math.sin(a) * 0.343 * k);
    }
    x.fillStyle = '#1f8a4c'; x.beginPath(); x.arc(c, c, BOARD.outer * k, 0, 7); x.fill();
    x.fillStyle = '#c8102e'; x.beginPath(); x.arc(c, c, BOARD.bull * k, 0, 7); x.fill();
}

export function installVenues(game) {
    if (!game.interiors || !game.places || !game.activities || !game.activities.map) return null;
    const V = game.venues = new Venues(game);
    game.systems.push(V);
    return V;
}
