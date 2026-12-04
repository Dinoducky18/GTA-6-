// Weather: now and the next six hours in each of the three counties. It reads the same
// simulation run ahead that the HUD's forecast line under the clock reads
// (world/weather/sim.js: a copy of the weather stepped forward), one run for all three
// counties when the screen opens and again every thirty seconds while it shows (an hour
// of the game's day): far less often than the HUD's own line (one run every four seconds).

import { KIND_LABEL, compassOf } from '../../world/weather/sim.js';
import { drawIcon } from '../weather/forecast.js';
import { el, ICON } from './kit.js';

const RANK = ['clear', 'partly', 'hazy', 'overcast', 'mist', 'windy', 'drizzle', 'fog', 'rain', 'sleet', 'snow', 'dust', 'storm', 'hail'];
const HOURS = 6;
const hh = (h) => `${String(Math.floor(((h % 24) + 24) % 24)).padStart(2, '0')}:00`;
const night = (h) => { const x = ((h % 24) + 24) % 24; return x < 6 || x > 20.5; };

// A place in the middle of each county's roads (worked out once).
function countyPlaces(game) {
    if (game.phone && game.phone.countyPts) return game.phone.countyPts;
    const w = game.world, plan = w.plan, acc = [];
    for (const n of plan.nodes) {
        if (!n) continue;
        const c = w.countyAt(n.x, n.z);
        if (c < 0) continue;
        const a = acc[c] || (acc[c] = { x: 0, z: 0, n: 0, name: w.countyName(n.x, n.z) });
        a.x += n.x; a.z += n.z; a.n++;
    }
    const pts = [];
    acc.forEach((a, c) => { if (a && a.n) pts.push({ county: c, name: a.name, x: a.x / a.n, z: a.z / a.n }); });
    if (game.phone) game.phone.countyPts = pts;
    return pts;
}

// One run of the simulation ahead: for each place, now and the next hours.
export function countyForecast(game) {
    const wx = game.world.weather, sim = wx.sim, pts = countyPlaces(game);
    const f = sim.fork(), out = [];
    const alt = pts.map((p) => sim.height(p.x, p.z));
    pts.forEach((p, i) => { const o = f.sample(p.x, p.z, f._out, alt[i]); out.push({ county: p.county, name: p.name, now: { kind: o.kind, temp: o.temp, wind: o.wind, wx: o.wx, wz: o.wz }, hours: [] }); });
    for (let h = 1; h <= HOURS; h++) {
        const worst = pts.map(() => -1), kind = pts.map(() => 'clear'), temp = pts.map(() => 0);
        // (four looks an hour, as the game's own forecast takes: a shower that crosses in twenty minutes still shows)
        for (let q = 0; q < 4; q++) {
            f.step(0.25, (sim.hour + h - 1 + (q + 1) * 0.25) % 24);
            for (let i = 0; i < pts.length; i++) {
                const o = f.sample(pts[i].x, pts[i].z, f._out, alt[i]), r = RANK.indexOf(o.kind);
                if (r > worst[i]) { worst[i] = r; kind[i] = o.kind; }
                temp[i] += o.temp / 4;
            }
        }
        for (let i = 0; i < pts.length; i++) out[i].hours.push({ hour: (sim.hour + h) % 24, kind: kind[i], temp: temp[i] });
    }
    return out;
}

export function weatherApp(game, phone) {
    const icon = (parent, kind, dark, px) => {
        const c = el('canvas', 'ph-wxi', null, parent);
        c.width = c.height = px;
        drawIcon(c.getContext('2d'), kind, px / 2, px * 0.45, px * 0.9, dark);
        return c;
    };
    const open = (s) => {
        const p = game.playerPos(), here = game.world.countyAt(p.x, p.z);
        const draw = () => {
            let data = null;
            try { data = countyForecast(game); } catch (e) { console.warn('phone weather', e); }
            phone.wxRuns = (phone.wxRuns || 0) + 1;
            s.textContent = '';
            // (a hurricane on the way or under way: its advisory first, sbs-r11-storm)
            const hu = game.disasters && game.disasters.find('hurricane');
            if (hu && hu.line) {
                const b = el('div', 'ph-item ph-wx ph-hurricane', null, s);
                b.style.borderLeft = '4px solid #e8322a';
                el('div', 'ph-head', `Hurricane ${hu.name}, category ${hu.cat}`, b);
                el('div', null, hu.line(), b);
                if (hu.phase === 'warning' && hu.prep) el('div', 'ph-note', `Landfall near ${hu.place} ${hu.prep.when()}. Winds ${hu.kmh} km/h, surge up to ${hu.rise.toFixed(1)} m. The cone of the track is on the map (pause menu).`, b);
                if (hu.alerts && hu.alerts.length) el('div', 'ph-note', hu.alerts[hu.alerts.length - 1].text, b);
            }
            // (round 22) what else is forecast or under way: the city's weather events and the other disasters
            // (game/disasters: outlook()), each with what to do
            const look = game.disasters && game.disasters.outlook ? game.disasters.outlook() : [];
            for (const o of look) {
                const b = el('div', 'ph-item ph-wx ph-wxevent', null, s);
                b.dataset.event = o.kind;
                b.style.borderLeft = `4px solid ${o.level >= 2 ? '#e8322a' : '#FFC837'}`;
                el('div', 'ph-head', o.level >= 2 ? `${o.label}: now` : `${o.label}: forecast`, b);
                el('div', null, o.text, b);
                if (o.advice) el('div', 'ph-note', o.advice, b);
            }
            // (the season of a city, world/season.js)
            if (game.season && game.season.city) el('div', 'ph-note ph-season', `${game.season.name[0].toUpperCase()}${game.season.name.slice(1)}${game.season.snowCover > 1 ? ', snow lying' : game.season.blossom > 0.4 ? ', trees in blossom' : game.season.bare > 0.6 ? ', trees bare' : game.season.autumn > 0.4 ? ', leaves turning' : ''}`, s);
            if (!data || !data.length) { el('div', 'ph-note', 'No forecast today.', s); return; }
            for (const c of data) {
                const b = el('div', 'ph-item ph-wx', null, s);
                b.dataset.county = c.county;
                el('div', 'ph-head', c.county === here ? `${c.name} (you are here)` : c.name, b);
                const now = el('div', 'ph-wxnow', null, b);
                icon(now, c.now.kind, night(game.hour), 40);
                const kmh = Math.round(c.now.wind * 3.6 / 5) * 5;
                el('span', null, `${KIND_LABEL[c.now.kind] || c.now.kind}, ${Math.round(c.now.temp)}°C, ${kmh < 10 ? 'calm' : `${compassOf(c.now.wx, c.now.wz)} wind ${kmh} km/h`}`, now);
                const strip = el('div', 'ph-wxrow', null, b);
                for (const h of c.hours) {
                    const cell = el('span', null, null, strip);
                    el('i', null, hh(h.hour), cell);
                    icon(cell, h.kind, night(h.hour), 26).title = KIND_LABEL[h.kind] || h.kind;
                    el('b', null, `${Math.round(h.temp)}°`, cell);
                }
            }
            // (written again while it shows: the highlight stays on the county it was on)
            if (phone.isOpen && phone.view && phone.view.app === 'weather') {
                phone.items = Array.from(s.querySelectorAll('.ph-item'));
                phone.focus(Math.min(phone.view.sel || 0, phone.items.length - 1), true);
            }
        };
        draw();
        let n = 0;
        return { tick: () => { if (++n % 60 === 0) draw(); } };      // (every thirty seconds: an hour of the game's day)
    };
    return { id: 'weather', name: 'Weather', icon: ICON.weather, open };
}
