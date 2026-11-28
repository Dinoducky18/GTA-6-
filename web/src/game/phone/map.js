// Map: the nearest of each kind of place, with how far it is. Choosing one sets the
// waypoint there (game.nav). The places are the ones the maps show (game.blips(): every
// system's places with their kind), and the hospitals.

import { CATS } from '../../ui/maps.js';
import { row, line, head, el, dist, ICON } from './kit.js';
import { miniMap } from './minimap.js';

const SKIP = { waypoint: 1, objective: 1, police: 1, card: 1, package: 1, encounter: 1, cast: 1 };
const NAMES = { 'free to take': 'Free vehicles', dealer: 'Motorbike dealers', outdoors: 'Fishing spots', sport: 'Sports and games', job: 'Jobs', nightlife: 'Bars and clubs', 'your home': 'Your home', 'your car': 'Your car' };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// The nearest place of each kind: [{ key, name, place, x, z, d }], nearest kind first.
export function nearestPlaces(game) {
    const p = game.playerPos(), by = new Map();
    const take = (key, name, label, x, z) => {
        const d = Math.hypot(x - p.x, z - p.z);
        const cur = by.get(key);
        if (!cur) by.set(key, { key, name, place: label, x, z, d });
        else if (d < cur.d) { cur.place = label; cur.x = x; cur.z = z; cur.d = d; }
    };
    for (const b of game.blips()) {
        if (SKIP[b.cat] || !Number.isFinite(b.x)) continue;
        const kind = String(b.kind || '').split(':')[0].trim().toLowerCase();
        if (kind === "a character's home") continue;
        const c = CATS[b.cat];
        const name = NAMES[kind] || (kind === 'activity' || !kind ? (c && c.name) || 'Places' : cap(kind));
        take(`${b.cat}|${kind}`, name, b.label || name, b.x, b.z);
    }
    const sp = game.world.content && game.world.content.spots;
    for (const h of (sp && sp.hospitals) || []) take('hospital', 'Hospital', h.name || 'Hospital', h.x, h.z);
    return [...by.values()].sort((a, b) => a.d - b.d);
}

// (the next turn of the route, in words: game.nav's turn and how far it is)
function turnText(nav) {
    if (!nav || !nav.target) return 'No route set. Choose a place below.';
    const t = nav.turn, d = nav.distance;
    return `${t && t.text ? `${t.text}. ` : ''}${Number.isFinite(d) && d > 0 ? `${dist(d)} to ${nav.target.label || 'the waypoint'}` : nav.target.label || ''}`;
}

export function mapApp(game, phone) {
    // Directions: the route on a bigger piece of the map, the next turn, the distance
    const directions = () => phone.push('Directions', (s) => {
        const nav = game.nav, t = nav && nav.target;
        const mm = miniMap(s, game, { span: 900, fit: t ? [t] : null });
        const c = el('div', 'ph-card', null, s);
        const big = el('div', 'ph-big', t ? t.label || 'Waypoint' : 'No route', c);
        const sub = el('div', 'ph-note', turnText(nav), c);
        if (t) row(s, { title: 'End the route', sub: 'Clears the waypoint', icon: ICON.map, pick: () => { nav.clear('player'); phone.back(); } }).dataset.act = 'clear';
        let n = 0;
        return { tick: () => { if (++n % 2) return; mm.draw(); sub.textContent = turnText(nav); big.textContent = nav.target ? nav.target.label || 'Waypoint' : 'No route'; } };
    });
    const open = (s) => {
        const list = nearestPlaces(game);
        const mm = miniMap(s, game, { span: 650 });
        if (!list.length) { line(s, 'No places known yet.'); return null; }
        head(s, 'Nearby');
        const rows = new Map();
        let set = null;
        for (const e of list) {
            const r = row(s, { title: e.name, sub: e.place, right: dist(e.d), pick: () => {
                const cur = rows.get(e.key).e;
                game.nav.setWaypoint(cur.x, cur.z, cur.place);
                if (set) set.classList.remove('done');
                set = r; r.classList.add('done');
                phone.picked = { app: 'map', key: cur.key, x: cur.x, z: cur.z, label: cur.place };
            } });
            r.dataset.key = e.key;
            rows.set(e.key, { r, e });
        }
        row(s, { title: 'Directions', sub: game.nav && game.nav.target ? turnText(game.nav) : 'The route to the waypoint', icon: ICON.map, pick: directions }).dataset.act = 'directions';
        let n = 0;
        // the distances, once a second while the list shows (the rows stay where they are)
        const tick = () => {
            if (++n % 2) return;
            mm.draw();
            for (const e of nearestPlaces(game)) {
                const o = rows.get(e.key);
                if (!o) continue;
                o.e = e;
                const d = dist(e.d);
                if (o.r.rEl.textContent !== d) o.r.rEl.textContent = d;
                if (o.r.sEl.textContent !== e.place) o.r.sEl.textContent = e.place;
            }
        };
        return { tick };
    };
    return { id: 'map', name: 'Maps', icon: ICON.map, open };
}
