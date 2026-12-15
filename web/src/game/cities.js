// The cities (round 21): choosing one on the title screen and flying between them in play.
//
// One city is loaded at a time (core/city.js). Changing city saves the game, stores the choice and
// loads the page again in that city: nothing is torn down, so nothing leaks, and it works from
// file://, in the desktop app and over http. Each city has its own saved games (core/settings.js:
// the key's suffix), so arriving somewhere continues that city's game, or starts one.
//
//   title screen   a "City" button under Play: the list of cities with what each is; the ones whose
//                  data is not in this file (or not made yet) are shown as coming
//   in play        the phone's "Flights" app, and every airport, heliport or flight point of the map
//                  (game.cities.points: a marker; walk or drive into it): the other cities, one press
//   game.cities.fly(id)      for anything else (the tests use it)
//
// Nothing here runs per frame except the marker check, four times a second, with no allocation.

import { CITY, CITY_IDS, CITIES_ON, REGION_IDS, cityCarried, chooseCity } from '../core/city.js';
const later = (c) => (REGION_IDS.includes(c.id) ? 'with the Content pack' : 'coming');
import { CITIES, CITY_DEF } from '../data/cities/index.js';
import { hasSave } from '../core/settings.js';
import { CITYMAP } from '../core/city.js';
import { MINI } from '../core/edition.js';
import { AIRPORT, AIRPORTS, RUNWAY, DISTRICTS } from '../world/plan.js';
import { VEHICLE_SPAWNS, addVehicleSpawns } from './airsea/spawns.js';
import { toGame } from '../world/miami/consts.js';
import { CITY_RUNTIME } from '../world/cities/runtime.js';

const PLANE = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.500-1 3.500 1v-1.500L13 19v-5.500z"/></svg>';
const canPlay = (c) => !!c && (c.native || (c.ready && cityCarried(c.id)));

export class Cities {
    constructor(game) {
        this.game = game;
        this.here = CITIES[CITY];
        this.list = CITY_IDS.map((id) => CITIES[id]).filter(Boolean);
        this.points = [];           // { x, z, y, name }: where flights leave from on this map
        this.t = 0; this.near = null; this.asked = 0;
        this.on = CITIES_ON && this.list.some((c) => c.id !== CITY && canPlay(c));
        this.titleUi();
    }
    others() { return this.list.filter((c) => c.id !== CITY); }
    // (round 31) the Content pack's regions are known once its index is read (game/content/): the chooser and the
    // Flights app offer them from then on
    refresh() {
        const was = this.on;
        this.on = this.list.some((c) => c.id !== CITY && canPlay(c));
        if (typeof document !== 'undefined') { for (const id of ['btn-city', 'citybox']) { const e = document.getElementById(id); if (e) e.remove(); } this.titleUi(); }
        if (this.on && !was) this.hookPhone();
    }

    // ---------------------------------------------------------------- going
    // Save (when a game is running), remember the city, load the page again in it.
    fly(id, opts = {}) {
        const c = CITIES[id];
        if (!canPlay(c) || id === CITY) return false;
        const g = this.game;
        try { if (g.state === 'playing' || g.state === 'paused') g.save('auto', true); } catch (e) { /* the flight goes anyway */ }
        // (the arrival carries on with that city's game, or starts one: main.js reads this after the reload)
        try { sessionStorage.setItem('sbs.arrive', opts.title ? 'title' : 'play'); } catch (e) { /* it opens on the title screen */ }
        if (!opts.quiet) { try { g.ui.message(`Flying to ${c.name}...`, 4); } catch (e) { /* only a message */ } }
        this.leaving = true;
        setTimeout(() => chooseCity(id), opts.quiet ? 0 : 350);
        return true;
    }

    // ---------------------------------------------------------------- the title screen
    titleUi() {
        if (typeof document === 'undefined') return;
        const sub = document.querySelector('#title .sub');
        if (sub) sub.innerHTML = `An open-world sandbox &middot; ${this.here.name}`;
        const credit = document.getElementById('osmcredit');
        if (credit && CITY !== 'miami') credit.innerHTML = `${this.here.name} is built from OpenStreetMap: map data &copy; OpenStreetMap contributors, ODbL (openstreetmap.org/copyright).`;
        // (the map screen's credit line names the city too)
        if (CITY !== 'miami') for (const el of document.querySelectorAll('.maphelp')) if (/Miami map data/.test(el.textContent)) el.innerHTML = el.innerHTML.replace('Miami map data', `${this.here.name} map data`);
        const menu = document.getElementById('titlemenu');
        if (!menu || !this.on || document.getElementById('btn-city')) return;
        const b = document.createElement('button');
        b.id = 'btn-city'; b.textContent = `City: ${this.here.name}`;
        const after = document.getElementById('btn-load');
        menu.insertBefore(b, after ? after.nextSibling : null);
        const box = document.createElement('div');
        box.id = 'citybox'; box.className = 'hidden';
        box.dataset.modal = '1';      // (the keys and the controller stay inside it while it is open: ui/ui.js)
        box.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(6,8,24,0.72);z-index:30;';
        const card = document.createElement('div');
        card.style.cssText = 'background:rgba(16,18,48,0.96);border:1px solid rgba(255,255,255,0.18);border-radius:0.8rem;padding:1.4rem 1.6rem;max-width:34rem;width:90%;color:#fff;';
        card.innerHTML = '<div style="font-size:1.3rem;font-weight:700;margin-bottom:0.2rem">Choose a city</div><div class="small" style="margin-bottom:0.9rem;opacity:0.8">Each city is its own map with its own saved games. The game loads again in the city you pick.</div>';
        for (const c of this.list) {
            const row = document.createElement('button');
            const ok = canPlay(c), cur = c.id === CITY;
            row.dataset.city = c.id;
            row.disabled = !ok || cur;
            row.style.cssText = `display:block;width:100%;text-align:left;margin:0.35rem 0;padding:0.6rem 0.8rem;border-radius:0.5rem;border:1px solid rgba(255,255,255,${cur ? 0.6 : 0.16});background:${cur ? 'rgba(0,171,235,0.25)' : 'rgba(255,255,255,0.06)'};color:#fff;cursor:${ok && !cur ? 'pointer' : 'default'};opacity:${ok ? 1 : 0.45};font:inherit;`;
            row.innerHTML = `<b>${c.name}</b>${c.state ? `, ${c.state}` : ''}${cur ? ' &middot; you are here' : ok ? '' : ` &middot; ${later(c)}`}<div class="small" style="opacity:0.8">${c.blurb || ''}</div>`;
            if (ok && !cur) row.addEventListener('click', (e) => { e.stopPropagation(); this.fly(c.id, { title: true, quiet: true }); });
            card.appendChild(row);
        }
        const close = document.createElement('button');
        close.textContent = 'Back'; close.style.cssText = 'margin-top:0.7rem;padding:0.5rem 1.2rem;border-radius:0.5rem;border:1px solid rgba(255,255,255,0.25);background:transparent;color:#fff;cursor:pointer;font:inherit;';
        close.dataset.close = '1';
        close.addEventListener('click', (e) => { e.stopPropagation(); box.classList.add('hidden'); b.focus(); });
        window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && !box.classList.contains('hidden')) close.click(); });
        card.appendChild(close);
        box.appendChild(card);
        (document.getElementById('title') || document.body).appendChild(box);
        b.addEventListener('click', (e) => { e.stopPropagation(); box.classList.remove('hidden'); const first = card.querySelector('button:not(:disabled)'); if (first) first.focus(); });
    }

    // ---------------------------------------------------------------- the phone
    hookPhone() {
        const ph = this.game.phone;
        if (!ph || !ph.addApp || !this.on) return;
        ph.addApp({ id: 'flights', name: 'Flights', icon: PLANE, open: (el) => this.flightScreen(el) });
    }
    flightScreen(el) {
        const h = document.createElement('div');
        h.className = 'ph-head'; h.textContent = `Flights from ${this.here.name}`;
        el.appendChild(h);
        for (const c of this.others()) {
            const ok = canPlay(c);
            const b = document.createElement('button');
            b.className = 'ph-item'; b.dataset.city = c.id; b.disabled = !ok;
            b.innerHTML = `<b>${c.name}</b><span style="float:right;opacity:0.7">${ok ? 'Fly' : later(c)}</span>`;
            if (ok) b.addEventListener('click', () => this.fly(c.id));
            el.appendChild(b);
        }
        const n = document.createElement('div');
        n.className = 'ph-note'; n.style.cssText = 'opacity:0.7;font-size:0.8em;padding:0.5rem';
        n.textContent = 'Your game here is saved before the flight. Each city keeps its own saved games.';
        el.appendChild(n);
        return null;
    }

    // ---------------------------------------------------------------- the airports
    // Where flights leave from on this map (set by whoever knows: the Miami land's airports, a city's
    // heliports and flight points), each a spot at a kerb.
    setPoints(list) { this.points = list || []; }
    // The flight points of this map, by rule: in Miami the plan's airports and the old airfield; in a city the
    // flight points of its module and the heliports and airports its map data names. Each at the nearest street.
    findPoints() {
        const w = this.game.world, plan = w.plan, out = [];
        const add = (x, z, name) => {
            const nr = plan.nearestRoad(x, z, 900); if (!nr) return;
            if (out.some((p) => (p.x - nr.x) ** 2 + (p.z - nr.z) ** 2 < 300 * 300)) return;
            out.push({ x: nr.x, z: nr.z, y: w.groundAt(nr.x, nr.z), name });
        };
        if (CITYMAP) {
            for (const f of CITY_DEF.flights || []) { const p = toGame(f.lat, f.lon); add(p[0], p[1], f.name); }
            const M = plan.miami;
            if (M) for (const p of M.data.pois) if (p.kind === 'heliport' || p.kind === 'aerodrome' || p.kind === 'terminal') add(M.x0 + p.x, M.z0 + p.z, p.name);
        } else {
            for (const A of AIRPORTS) add(A.x, A.z - A.b + 40, A === AIRPORT ? 'Miami International Airport' : 'the airport');
            if (!MINI) add((RUNWAY.x0 + RUNWAY.x1) / 2, RUNWAY.z + 90, 'the airfield');
        }
        // (round 21) another city: the helicopters and boats to use, by rule (the Miami land's own rows are nowhere here):
        // a helicopter at each flight point, a news helicopter on a roof of the first district of towers, a speedboat
        // and a jet ski at the boat spots the world found along the water
        if (CITYMAP) {
            VEHICLE_SPAWNS.length = 0;
            const rows = [];
            out.forEach((p, i) => rows.push({ id: `city-heli-${i}`, kind: 'heli', type: i % 2, x: p.x, z: p.z, yaw: 0, find: 'open', r: 140, label: `Helicopter (${p.name})` }));
            const tw = DISTRICTS.find((d) => d.miami && d.kind === 'towers') || DISTRICTS.find((d) => d.miami);
            if (tw) rows.push({ id: 'city-roof', kind: 'heli', type: 2, x: tw.seed[0] + 40, z: tw.seed[1] - 60, yaw: 0, find: 'roof', r: 300, minH: 14, maxH: 160, minSize: 9, label: `News helicopter (${tw.name})` });
            const boats = (w.content.spots && w.content.spots.boats) || [];
            boats.filter((b) => { const p = this.game.fleet && this.game.fleet.findWater(b.x, b.z); return !this.game.fleet || (p && this.game.fleet.openWater(p.x, p.z)); }).slice(0, 8).forEach((b, i) => rows.push({ id: `city-boat-${i}`, kind: 'boat', type: i % 2 ? 0 : 1, x: b.x, z: b.z, yaw: Math.PI, find: 'water', r: 160, label: i % 2 ? 'Jet ski' : 'Speedboat' }));
            addVehicleSpawns(rows);
        }
        this.points = out;
        // (their marks on the map and the minimap: made once, handed out as they are)
        this.marks = out.map((p) => ({ x: p.x, z: p.z, color: '#ffc837', size: 5, edge: true, cat: 'other', label: p.name, kind: 'flights to other cities' }));
        return out;
    }
    blips(out) { if (this.on && this.marks) for (let k = 0; k < this.marks.length; k++) out.push(this.marks[k]); }
    // (four times a second) standing or driving slowly at a flight point: the offer, once per visit
    update(dt) {
        if (!this.on || !this.points.length || this.leaving) return;
        this.t -= dt; if (this.t > 0) return; this.t = 0.25;
        const g = this.game; if (g.state !== 'playing') return;
        const P = g.playerPos();
        let near = null;
        for (let k = 0; k < this.points.length; k++) { const p = this.points[k], dx = p.x - P.x, dz = p.z - P.z; if (dx * dx + dz * dz < 64) { near = p; break; } }
        if (near && near !== this.near) {
            try { g.ui.message(`${near.name}: open Flights on the phone to fly to another city`, 6); } catch (e) { /* only a message */ }
            
        }
        this.near = near;
    }
}

export function installCities(game) {
    const c = game.cities = new Cities(game);
    c.perfName = 'cities';
    c.hookPhone();
    try { c.findPoints(); } catch (e) { console.warn('flight points:', e && e.message); }
    game.systems.push(c);
    // (a city's own running pieces: world/cities/runtime.js; what install returns is updated each frame)
    if (CITYMAP && CITY_RUNTIME && CITY_RUNTIME.install) { try { const s = CITY_RUNTIME.install(game); if (s) game.systems.push(s); } catch (e) { console.warn('city install:', e && e.message); } }
    return c;
}
export { CITY, CITY_DEF, hasSave };
