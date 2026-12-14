// The Guide's pictures (ui/guide.js): small drawings made here as inline SVG, one per page. Nothing is
// loaded from a file and nothing is drawn until the page that shows it is opened. Every picture is
// given a sentence that says what it shows (aria-label), for a screen reader.
//
//   cityArt({ cities: [{ id, name, ok, here }], flights })     a map with the cities and the flights between them
//   islandArt({ name })                                        the Mini edition's one small island
//   castArt({ chars: [{ name, look, me }], key, single })      the character wheel (or the one character)
//   phoneArt({ apps: [{ name, color }], key })                 a handset with its apps, and the keys that work it
//   savesArt()                                                 the saved games' list, and a save going to a file and back
//   settingsArt({ mini })                                      the four one-press buttons of Settings, Picture
//   keysArt({ lit: { code: group }, layout })                  a keyboard and a controller, the keys in use coloured
//
// The colours are the menus' own (style.css).

const NS = 'http://www.w3.org/2000/svg';
const C = { pink: '#ff3d9a', orange: '#ff8a3c', gold: '#ffc23a', violet: '#8a4cff', dusk: '#3a1d6e', teal: '#12b5b0', aqua: '#5ee9e2',
    night: '#0b0a2a', night2: '#1b1552', ink: '#fff6ee', dim: 'rgba(255,246,238,0.74)', faint: 'rgba(255,246,238,0.4)', line: 'rgba(255,246,238,0.34)', glass: 'rgba(255,246,238,0.08)' };
const FONT = '"Segoe UI","Helvetica Neue",Helvetica,Arial,system-ui,sans-serif';

function s(tag, attrs, ...kids) {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, String(attrs[k]));
    for (const k of kids) if (k) e.appendChild(k);
    return e;
}
function frame(label, w, h) {
    const e = s('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': label, class: 'gsvg', focusable: 'false' });
    e.appendChild(s('title', null, document.createTextNode(label)));
    return e;
}
function txt(x, y, str, o = {}) {
    const e = s('text', { x, y, 'font-family': FONT, 'font-size': o.size || 11, 'font-weight': o.weight || 600, fill: o.fill || C.ink, 'text-anchor': o.anchor || 'start', 'font-style': o.italic ? 'italic' : undefined, 'letter-spacing': o.spacing });
    e.textContent = str;
    return e;
}
const rect = (x, y, w, h, r, fill, stroke, sw) => s('rect', { x, y, width: w, height: h, rx: r, fill: fill || 'none', stroke, 'stroke-width': stroke ? sw || 1 : undefined });
const circle = (cx, cy, r, fill, stroke, sw) => s('circle', { cx, cy, r, fill: fill || 'none', stroke, 'stroke-width': stroke ? sw || 1 : undefined });
const path = (d, fill, stroke, sw, more) => s('path', { d, fill: fill || 'none', stroke, 'stroke-width': stroke ? sw || 1 : undefined, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...(more || {}) });
// A key cap with its letter (light, as the game's prompts draw them; `fill` colours it).
function cap(x, y, w, h, label, fill, size) {
    const g = s('g');
    g.appendChild(rect(x, y + 1.5, w, h, 3.5, 'rgba(0,0,0,0.45)'));
    g.appendChild(rect(x, y, w, h, 3.5, fill || 'rgba(255,246,238,0.92)'));
    if (label) g.appendChild(txt(x + w / 2, y + h / 2 + (size || 10) * 0.36, label, { size: size || 10, weight: 800, fill: C.night, anchor: 'middle' }));
    return g;
}
// An arrow head at (x, y) pointing along the angle a (radians).
function head(x, y, a, fill) {
    const p = (dx, dy) => `${(x + dx * Math.cos(a) - dy * Math.sin(a)).toFixed(1)} ${(y + dx * Math.sin(a) + dy * Math.cos(a)).toFixed(1)}`;
    return path(`M${p(0, 0)} L${p(-8, -4.5)} L${p(-8, 4.5)} Z`, fill);
}
const hex = (n) => (typeof n === 'number' ? `#${n.toString(16).padStart(6, '0')}` : n || '#888888');

// ---------------------------------------------------------------- 1: the cities
// Where each city is (degrees east and north): the picture is a plain map of the country.
const WHERE = { miami: [-80.19, 25.77], newyork: [-74.0, 40.71], atlanta: [-84.39, 33.75], losangeles: [-118.25, 34.05], lasvegas: [-115.17, 36.11], houston: [-95.37, 29.76], chicago: [-87.63, 41.88], sanfrancisco: [-122.42, 37.77], neworleans: [-90.07, 29.95], seattle: [-122.33, 47.61] };
const LAND = [[-124.7, 48.4], [-124, 43], [-124.3, 40.3], [-122.4, 37.2], [-120.6, 34.5], [-117.1, 32.5], [-114.7, 32.7], [-111, 31.3], [-108.2, 31.3], [-106.5, 31.8], [-104.5, 29.6], [-103, 29], [-101.4, 29.8],
    [-99.5, 27.5], [-97.4, 25.9], [-97.2, 27.8], [-95, 29.3], [-93.8, 29.7], [-91.5, 29.3], [-89.4, 29.1], [-89.6, 30.2], [-87.5, 30.3], [-85.5, 29.8], [-84, 30.1], [-82.8, 29], [-82.7, 27.5], [-81.8, 26.1],
    [-81.1, 25.1], [-80.4, 25.2], [-80.1, 26.8], [-80.6, 28.5], [-81.4, 30.7], [-81, 32], [-79, 33.2], [-77.9, 34], [-75.6, 35.2], [-76, 36.9], [-75.2, 38.3], [-74, 39.7], [-74, 40.6], [-72, 41], [-70, 41.6],
    [-70.7, 42.7], [-69, 44], [-67, 44.9], [-67.8, 47.1], [-69.2, 47.4], [-70.8, 45.3], [-74.8, 45], [-76.5, 44], [-79, 43.3], [-79, 42.6], [-82.5, 41.6], [-83.2, 42.2], [-82.5, 43.5], [-82.5, 45.3],
    [-84.5, 46.4], [-88.2, 48], [-89.6, 48], [-95.2, 49], [-123, 49]];
const proj = (lon, lat) => [20 + (lon + 125) / 58 * 360, 26 + (50 - lat) / 26 * 200];
// where each name is written, from its dot: [dx, dy, anchor]
const NAME_AT = { miami: [-14, 5, 'end'], newyork: [-9, -5, 'end'], atlanta: [-9, -6, 'end'], losangeles: [-16, 22, 'start'], lasvegas: [9, -6, 'start'], houston: [-9, 12, 'end'], chicago: [9, -6, 'start'], sanfrancisco: [-9, -4, 'end'], neworleans: [9, 12, 'start'], seattle: [9, 4, 'start'] };

export function cityArt({ cities, flights }) {
    const here = cities.find((c) => c.here), others = cities.filter((c) => !c.here && c.ok);
    const label = flights
        ? `A map of the United States with ${cities.map((c) => c.name).join(', ')} marked. Dotted flight lines run from ${here ? here.name : 'your city'} to ${others.map((c) => c.name).join(', ')}.`
        : `A map of the United States with ${here ? here.name : 'Miami'} marked: the one city of this edition.`;
    const g = frame(label, 400, 262);
    g.appendChild(path('M' + LAND.map(([a, b]) => proj(a, b).map((v) => v.toFixed(1)).join(' ')).join(' L') + ' Z', 'rgba(138,76,255,0.22)', 'rgba(94,233,226,0.55)', 1.4));
    if (flights && here && WHERE[here.id]) {
        const [x0, y0] = proj(...WHERE[here.id]);
        others.forEach((c, i) => {
            if (!WHERE[c.id]) return;
            const [x1, y1] = proj(...WHERE[c.id]), d = Math.hypot(x1 - x0, y1 - y0);
            const mx = (x0 + x1) / 2, my = (y0 + y1) / 2 - d * 0.22;
            g.appendChild(path(`M${x0.toFixed(1)} ${y0.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`, null, C.aqua, 1.8, { 'stroke-dasharray': '2 5' }));
            if (i === others.length - 1 || d > 200) {
                // a small aeroplane half way along
                const px = 0.25 * x0 + 0.5 * mx + 0.25 * x1, py = 0.25 * y0 + 0.5 * my + 0.25 * y1, a = Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI;
                g.appendChild(path('M-8 0 L-4 -1.6 L-1.5 -7 L1 -7 L0.4 -1.6 L5.5 -1.3 Q8 0 5.5 1.3 L0.4 1.6 L1 7 L-1.5 7 L-4 1.6 Z', C.ink, C.night, 0.8, { transform: `translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${a.toFixed(0)})` }));
            }
        });
    }
    for (const c of cities) {
        if (!WHERE[c.id]) continue;
        const [x, y] = proj(...WHERE[c.id]), n = NAME_AT[c.id] || [9, 4, 'start'];
        if (c.here) g.appendChild(circle(x, y, 10, 'rgba(255,194,58,0.22)', C.gold, 1.5));
        g.appendChild(circle(x, y, c.here ? 5.5 : 4.5, c.here ? C.gold : c.ok ? C.pink : C.faint, C.night, 1.2));
        g.appendChild(txt(x + n[0], y + n[1], c.name, { size: 12.5, weight: 800, anchor: n[2], fill: c.ok ? C.ink : C.faint }));
    }
    // what the marks mean
    g.appendChild(circle(26, 250, 5, C.gold, C.night, 1));
    g.appendChild(txt(36, 254, 'you are here', { size: 11, fill: C.dim }));
    if (flights) {
        g.appendChild(circle(124, 250, 4.5, C.pink, C.night, 1));
        g.appendChild(txt(134, 254, 'another city', { size: 11, fill: C.dim }));
        g.appendChild(path('M222 250 L250 250', null, C.aqua, 1.8, { 'stroke-dasharray': '2 5' }));
        g.appendChild(txt(258, 254, 'a flight', { size: 11, fill: C.dim }));
    }
    return g;
}

// The Mini edition's one small island: towers on a strip of land, the sea all round.
export function islandArt({ name }) {
    const g = frame(`A small island of towers with the sea all round it, about one kilometre across: ${name}, the whole map of the Mini edition.`, 400, 262);
    g.appendChild(circle(306, 74, 36, 'rgba(255,138,60,0.75)'));
    g.appendChild(circle(306, 74, 36, null, C.gold, 1.5));
    for (let i = 0; i < 5; i++) g.appendChild(path(`M${10 + (i % 2) * 14} ${170 + i * 15} q12 -7 24 0 t24 0 t24 0 t24 0 t24 0 t24 0 t24 0 t24 0 t24 0 t24 0 t24 0 t24 0 t24 0 t24 0 t24 0`, null, 'rgba(94,233,226,0.32)', 1.6));
    g.appendChild(path('M62 168 Q70 146 118 144 L286 144 Q332 146 340 168 Q300 186 200 186 Q100 186 62 168 Z', '#3a2a7a', 'rgba(94,233,226,0.7)', 1.6));
    const towers = [[98, 30, 22], [124, 58, 20], [148, 84, 24], [176, 46, 22], [202, 104, 26], [232, 66, 22], [258, 40, 24], [286, 24, 20]];
    towers.forEach(([x, h, w], i) => {
        g.appendChild(rect(x, 146 - h, w, h, 2, i % 2 ? '#5a3aa8' : '#46308e', 'rgba(255,246,238,0.3)', 1));
        for (let y = 146 - h + 6; y < 140; y += 9) for (let k = 0; k < 2; k++) g.appendChild(rect(x + 4 + k * (w - 12), y, 4, 4, 0.8, (i + k + y) % 3 ? 'rgba(255,194,58,0.85)' : 'rgba(255,246,238,0.25)'));
    });
    g.appendChild(circle(200, 166, 9, 'rgba(255,194,58,0.22)', C.gold, 1.5));
    g.appendChild(circle(200, 166, 5, C.gold, C.night, 1.2));
    g.appendChild(txt(214, 171, name, { size: 13, weight: 800 }));
    g.appendChild(path('M62 206 L340 206 M62 201 L62 211 M340 201 L340 211', null, C.dim, 1.4));
    g.appendChild(txt(201, 222, 'about 1 km', { size: 11, anchor: 'middle', fill: C.dim }));
    g.appendChild(circle(26, 250, 5, C.gold, C.night, 1));
    g.appendChild(txt(36, 254, 'you are here', { size: 11, fill: C.dim }));
    return g;
}

// ---------------------------------------------------------------- 2: the characters
// A small figure in a character's colours (the wheel in the game draws them the same way).
function figure(x, y, look, k = 1) {
    const g = s('g', { transform: `translate(${x} ${y}) scale(${k})` });
    const L = look || {}, wide = L.build > 1.15 ? 1.18 : L.build < 0.9 ? 0.88 : 1;
    g.appendChild(rect(-7 * wide, 12, 6 * wide, 20, 2, hex(L.pants)));
    g.appendChild(rect(1 * wide, 12, 6 * wide, 20, 2, hex(L.pants)));
    g.appendChild(rect(-12 * wide, -8, 4.5, 18, 2, L.sleeves ? hex(L.shirt) : hex(L.skin)));
    g.appendChild(rect(12 * wide - 4.5, -8, 4.5, 18, 2, L.sleeves ? hex(L.shirt) : hex(L.skin)));
    g.appendChild(rect(-8 * wide, -9, 16 * wide, 23, 3.5, hex(L.shirt)));
    g.appendChild(circle(0, -17, 7, hex(L.skin)));
    if (L.hairStyle !== 2) {
        g.appendChild(path('M-7.4 -18 A7.4 7.4 0 0 1 7.4 -18 L7.4 -20 A7.4 6 0 0 0 -7.4 -20 Z', hex(L.hairStyle >= 3 && L.hat !== undefined ? L.hat : L.hair)));
        if (L.hairStyle === 1) { g.appendChild(rect(-8.4, -19, 2.6, 13, 1.3, hex(L.hair))); g.appendChild(rect(5.8, -19, 2.6, 13, 1.3, hex(L.hair))); }
        if (L.hairStyle >= 3) g.appendChild(rect(-8, -19.5, 19, 2, 1, '#0a0a0c'));
    }
    return g;
}
export function castArt({ chars, key, single }) {
    const cx = 200, cy = 132;
    if (single) {
        const c = chars[0] || { name: 'You', look: {} };
        const g = frame(`A drawing of ${c.name}, the one character of this edition.`, 400, 262);
        g.appendChild(circle(cx, cy, 104, 'rgba(27,21,82,0.9)', C.gold, 3));
        g.appendChild(figure(cx, cy - 12, c.look, 2.6));
        g.appendChild(rect(cx - 62, cy + 74, 124, 26, 13, 'rgba(11,10,42,0.9)', C.gold, 1.5));
        g.appendChild(txt(cx, cy + 92, c.name, { size: 14, weight: 800, anchor: 'middle' }));
        g.appendChild(txt(cx, 252, 'you', { size: 11, anchor: 'middle', fill: C.dim }));
        return g;
    }
    const me = chars.find((c) => c.me);
    const g = frame(`The character wheel: a ring in four parts, one for each of ${chars.map((c) => c.name).join(', ')}, with the key ${key} in the middle. ${me ? `${me.name}, who you are now, has a gold edge.` : ''}`, 400, 262);
    const R1 = 122, R0 = 42, pt = (r, a) => `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`;
    chars.slice(0, 4).forEach((c, i) => {
        const a = i * Math.PI / 2 - Math.PI / 2, a0 = a - Math.PI / 4 + 0.03, a1 = a + Math.PI / 4 - 0.03;
        g.appendChild(path(`M${pt(R1, a0)} A${R1} ${R1} 0 0 1 ${pt(R1, a1)} L${pt(R0, a1)} A${R0} ${R0} 0 0 0 ${pt(R0, a0)} Z`, 'rgba(27,21,82,0.92)', c.me ? C.gold : 'rgba(94,233,226,0.6)', c.me ? 3 : 1.5));
        const mx = cx + Math.cos(a) * 82, my = cy + Math.sin(a) * 82;
        g.appendChild(figure(mx, my - 8, c.look, 0.95));
        g.appendChild(txt(mx, my + 36, c.name, { size: 11.5, weight: 800, anchor: 'middle' }));
        g.appendChild(txt(mx + (i === 3 ? -26 : 26), my - (i % 2 ? 22 : 14), String(i + 1), { size: 10, weight: 800, anchor: 'middle', fill: C.aqua }));
    });
    g.appendChild(circle(cx, cy, R0 - 6, 'rgba(11,10,42,0.95)', 'rgba(94,233,226,0.7)', 1.5));
    const w = Math.max(24, 12 + String(key).length * 7.5);
    g.appendChild(cap(cx - w / 2, cy - 17, w, 22, key, null, 12));
    g.appendChild(txt(cx, cy + 20, 'hold', { size: 10.5, anchor: 'middle', fill: C.dim }));
    return g;
}

// ---------------------------------------------------------------- 3: the phone
function arrowCap(x, y, dir) {
    const g = cap(x, y, 22, 22, '');
    const cx = x + 11, cy = y + 11, r = 5;
    const d = dir === 'up' ? `M${cx} ${cy - r} L${cx + r} ${cy + r - 1} L${cx - r} ${cy + r - 1} Z` : dir === 'down' ? `M${cx} ${cy + r} L${cx + r} ${cy - r + 1} L${cx - r} ${cy - r + 1} Z`
        : dir === 'left' ? `M${cx - r} ${cy} L${cx + r - 1} ${cy - r} L${cx + r - 1} ${cy + r} Z` : `M${cx + r} ${cy} L${cx - r + 1} ${cy - r} L${cx - r + 1} ${cy + r} Z`;
    g.appendChild(path(d, C.night));
    return g;
}
export function phoneArt({ apps, key }) {
    const shown = apps.slice(0, 12);
    const g = frame(`A phone showing its apps: ${shown.map((a) => a.name).join(', ')}. Beside it the keys that work it: ${key} takes it out and puts it away, the arrow keys move, Enter chooses, Backspace goes back.`, 400, 262);
    g.appendChild(rect(22, 4, 176, 254, 24, C.night, C.line, 2));
    g.appendChild(rect(30, 14, 160, 234, 16, C.night2));
    g.appendChild(rect(30, 14, 160, 234, 16, 'rgba(138,76,255,0.18)'));
    g.appendChild(txt(42, 31, '12:00', { size: 9.5, weight: 700, fill: C.dim }));
    for (let i = 0; i < 4; i++) g.appendChild(rect(160 + i * 5, 30 - 3 - i * 2, 3, 3 + i * 2, 0.8, i < 3 ? C.dim : C.faint));
    shown.forEach((a, i) => {
        const x = 30 + (i % 3) * 53.3 + 26.6, y = 42 + Math.floor(i / 3) * 51;
        g.appendChild(rect(x - 15, y, 30, 30, 8, a.color || '#4a5060', 'rgba(255,246,238,0.25)', 1));
        g.appendChild(txt(x, y + 20.5, (a.name || '?').charAt(0).toUpperCase(), { size: 15, weight: 800, anchor: 'middle', fill: '#ffffff' }));
        g.appendChild(txt(x, y + 41, a.name.length > 11 ? a.name.slice(0, 10) + '.' : a.name, { size: 8.6, weight: 600, anchor: 'middle' }));
    });
    // the keys
    const X = 222, w = Math.max(24, 12 + String(key).length * 7.5);
    g.appendChild(cap(X, 20, w, 22, key, C.gold, 12));
    g.appendChild(txt(X, 58, 'take it out, put it away', { size: 11, fill: C.dim }));
    g.appendChild(arrowCap(X + 25, 74, 'up')); g.appendChild(arrowCap(X, 99, 'left')); g.appendChild(arrowCap(X + 25, 99, 'down')); g.appendChild(arrowCap(X + 50, 99, 'right'));
    g.appendChild(txt(X + 82, 103, 'move', { size: 11, fill: C.dim }));
    g.appendChild(cap(X, 140, 50, 22, 'Enter', null, 11));
    g.appendChild(txt(X + 60, 155, 'choose', { size: 11, fill: C.dim }));
    g.appendChild(cap(X, 180, 82, 22, 'Backspace', null, 11));
    g.appendChild(txt(X + 92, 195, 'go back', { size: 11, fill: C.dim }));
    g.appendChild(cap(X, 220, 36, 22, 'Esc', null, 11));
    g.appendChild(txt(X + 46, 235, 'put it away', { size: 11, fill: C.dim }));
    return g;
}

// ---------------------------------------------------------------- 4: saving
export function savesArt() {
    const g = frame('The saved games list: the Autosave slot that the game fills by itself, and Slot 1, Slot 2 and Slot 3 that you fill. An arrow marked Export goes from a slot to a file on your computer, and an arrow marked Import comes back from the file to an empty slot.', 400, 262);
    g.appendChild(rect(10, 8, 250, 246, 10, 'rgba(27,21,82,0.92)', C.line, 1.2));
    g.appendChild(rect(10, 8, 250, 4, 2, C.pink));
    g.appendChild(txt(24, 34, 'SAVED GAMES', { size: 13, weight: 900, italic: true, fill: C.gold, spacing: '0.04em' }));
    const rows = [['Autosave', 'the game saves here by itself', 'auto'], ['Slot 1', 'a copy you saved', 'full'], ['Slot 2', 'a copy you saved', 'plain'], ['Slot 3', 'Empty', 'empty']];
    rows.forEach(([name, sub, kind], i) => {
        const y = 46 + i * 51;
        g.appendChild(rect(20, y, 230, 44, 6, kind === 'empty' ? 'rgba(255,246,238,0.03)' : C.glass, kind === 'auto' ? C.aqua : C.line, 1));
        let x = 32;
        if (kind === 'auto') {
            // a turning arrow: the game does it
            g.appendChild(path(`M${x + 13} ${y + 22} A7 7 0 1 1 ${x + 9.5} ${y + 16.5}`, null, C.aqua, 2));
            g.appendChild(head(x + 11, y + 13.5, 0.5, C.aqua));
            x += 24;
        }
        g.appendChild(txt(x, y + 19, name, { size: 12, weight: 800, fill: kind === 'empty' ? C.dim : C.ink }));
        g.appendChild(txt(x, y + 34, sub, { size: 9.5, fill: kind === 'empty' ? C.faint : C.dim }));
        if (kind === 'full') {
            g.appendChild(rect(150, y + 11, 38, 20, 4, C.glass, C.line, 1)); g.appendChild(txt(169, y + 25, 'Load', { size: 9.5, weight: 700, anchor: 'middle' }));
            g.appendChild(rect(194, y + 11, 48, 20, 4, 'rgba(255,61,154,0.28)', C.pink, 1.2)); g.appendChild(txt(218, y + 25, 'Export', { size: 9.5, weight: 700, anchor: 'middle' }));
        }
    });
    // the file
    const fx = 310, fy = 96;
    g.appendChild(path(`M${fx} ${fy} L${fx + 34} ${fy} L${fx + 50} ${fy + 16} L${fx + 50} ${fy + 66} L${fx} ${fy + 66} Z`, 'rgba(255,246,238,0.92)', C.night, 1));
    g.appendChild(path(`M${fx + 34} ${fy} L${fx + 34} ${fy + 16} L${fx + 50} ${fy + 16}`, 'rgba(11,10,42,0.18)', C.night, 1));
    for (let i = 0; i < 4; i++) g.appendChild(rect(fx + 8, fy + 26 + i * 9, i === 3 ? 20 : 34, 3, 1.5, 'rgba(11,10,42,0.45)'));
    g.appendChild(txt(fx + 25, fy + 84, 'a file on', { size: 10.5, anchor: 'middle', fill: C.dim }));
    g.appendChild(txt(fx + 25, fy + 97, 'your computer', { size: 10.5, anchor: 'middle', fill: C.dim }));
    // out and back
    g.appendChild(path(`M244 118 Q290 60 ${fx + 20} ${fy - 10}`, null, C.pink, 2.2));
    g.appendChild(head(fx + 21, fy - 6, 1.25, C.pink));
    g.appendChild(txt(296, 62, 'Export', { size: 11.5, weight: 800, fill: C.pink, anchor: 'middle' }));
    g.appendChild(path(`M${fx + 25} ${fy + 104} Q${fx + 20} 232 258 222`, null, C.aqua, 2.2));
    g.appendChild(head(254, 221.5, Math.PI + 0.15, C.aqua));
    g.appendChild(txt(322, 240, 'Import', { size: 11.5, weight: 800, fill: C.aqua, anchor: 'middle' }));
    return g;
}

// ---------------------------------------------------------------- 5: the settings
function bars(g, x, y, n) {
    for (let i = 0; i < 5; i++) { const h = 6 + i * 4; g.appendChild(rect(x + i * 10, y - h, 7, h, 1.5, i < n ? C.aqua : 'rgba(255,246,238,0.16)')); }
}
function chip30(g, x, y) {
    g.appendChild(rect(x, y - 19, 34, 20, 10, 'rgba(255,194,58,0.2)', C.gold, 1.3));
    g.appendChild(txt(x + 17, y - 5, '30', { size: 11, weight: 800, anchor: 'middle', fill: C.gold }));
}
export function settingsArt({ mini }) {
    const g = frame(mini
        ? 'A sketch of the Settings screen: in the Mini edition the picture is always at its lightest level, one short bar out of five, at 30 pictures a second.'
        : 'A sketch of the Settings screen, Picture tab, with its four one-press buttons. Recommended: what suits this computer. Max quality, locked 30: five bars out of five, at 30 pictures a second. Potato: one bar out of five. Smoothness first: a steady 30 pictures a second.', 400, 262);
    g.appendChild(rect(8, 6, 384, 250, 10, 'rgba(27,21,82,0.92)', C.line, 1.2));
    g.appendChild(rect(8, 6, 384, 4, 2, C.pink));
    g.appendChild(txt(22, 32, 'SETTINGS', { size: 13, weight: 900, italic: true, fill: C.gold, spacing: '0.04em' }));
    ['PICTURE', 'GAME', 'SOUND'].forEach((t, i) => g.appendChild(txt(22 + i * 66, 54, t, { size: 9.5, weight: 700, fill: i ? C.faint : C.ink, spacing: '0.08em' })));
    g.appendChild(rect(22, 59, 46, 2.5, 1.2, C.orange));
    g.appendChild(rect(22, 62, 356, 1, 0, C.line));
    if (mini) {
        g.appendChild(rect(22, 100, 176, 34, 6, C.glass, C.gold, 1.6));
        g.appendChild(txt(110, 121, 'Mini edition', { size: 11.5, weight: 800, anchor: 'middle' }));
        bars(g, 212, 128, 1); chip30(g, 270, 128);
        g.appendChild(txt(312, 121, 'lightest', { size: 10.5, fill: C.dim }));
        g.appendChild(txt(22, 164, 'set by the game every time it starts', { size: 11, fill: C.dim }));
        return g;
    }
    const rows = [['Recommended', 0, false, 'suits this', 'computer'], ['Max quality, locked 30', 5, true, 'best', 'picture'], ['Potato', 1, false, 'lightest', ''], ['Smoothness first', -1, true, 'steady', '']];
    rows.forEach(([name, n, c30, a, b], i) => {
        const y = 74 + i * 45, hot = i === 1;
        g.appendChild(rect(22, y, 176, 34, 6, hot ? 'rgba(255,194,58,0.14)' : C.glass, hot ? C.gold : C.line, hot ? 1.8 : 1));
        g.appendChild(txt(110, y + 21, name, { size: 11.5, weight: 800, anchor: 'middle' }));
        if (n > 0) bars(g, 212, y + 29, n);
        else if (n === 0) {
            // a tick: the game has measured this computer
            bars(g, 212, y + 29, 3);
            g.appendChild(path(`M${244} ${y + 8} l4 4 l7 -9`, null, '#6dffb0', 2.4));
        } else g.appendChild(path(`M212 ${y + 20} q6 -10 12 0 t12 0 t12 0 l10 0`, null, C.aqua, 2));
        if (c30) chip30(g, 270, y + 28);
        g.appendChild(txt(312, y + (b ? 15 : 21), a, { size: 10.5, fill: C.dim }));
        if (b) g.appendChild(txt(312, y + 28, b, { size: 10.5, fill: C.dim }));
    });
    return g;
}

// ---------------------------------------------------------------- 6: the keys
const ROWS = [
    [['Escape', 'Esc', 26]],
    [['Tab', 'Tab', 30], ...'QWERTYUIOP'.split('').map((c) => ['Key' + c, c, 20])],
    [[null, '', 36], ...'ASDFGHJKL'.split('').map((c) => ['Key' + c, c, 20])],
    [['ShiftLeft', 'Shift', 46], ...'ZXCVBNM'.split('').map((c) => ['Key' + c, c, 20])],
    [[null, '', 64], ['Space', 'Space', 118]],
];
const GROUP = { move: C.aqua, act: C.pink, menu: C.gold };
export function keysArt({ lit, layout }) {
    const g = frame('A keyboard and a controller. The keys that move you are light blue, the keys that do things are pink, and the keys for the phone, the map and the menus are gold. On the controller the sticks are light blue, the four round buttons and the triggers are pink, and the small middle buttons and the d-pad are gold.', 400, 190);
    ROWS.forEach((row, r) => {
        let x = 8; const y = 8 + r * 25;
        for (const [code, label, w] of row) {
            if (label) g.appendChild(cap(x, y, w, 21, label, code && lit[code] ? GROUP[lit[code]] : 'rgba(255,246,238,0.5)', label.length > 1 ? 8.5 : 10.5));
            x += w + 2.5;
        }
    });
    // the controller
    const px = 268, py = 22;
    g.appendChild(path(`M${px + 22} ${py} L${px + 100} ${py} Q${px + 122} ${py} ${px + 124} ${py + 24} L${px + 126} ${py + 74} Q${px + 124} ${py + 92} ${px + 108} ${py + 86} L${px + 86} ${py + 62} L${px + 36} ${py + 62} L${px + 14} ${py + 86} Q${px - 2} ${py + 92} ${px - 4} ${py + 74} L${px - 2} ${py + 24} Q${px} ${py} ${px + 22} ${py} Z`, 'rgba(27,21,82,0.95)', C.line, 1.6));
    g.appendChild(rect(px + 12, py - 7, 30, 7, 3, C.pink)); g.appendChild(rect(px + 80, py - 7, 30, 7, 3, C.pink));      // the triggers
    g.appendChild(circle(px + 26, py + 22, 10, 'rgba(94,233,226,0.25)', C.aqua, 1.6)); g.appendChild(circle(px + 26, py + 22, 4.5, C.aqua));      // left stick
    g.appendChild(circle(px + 78, py + 44, 10, 'rgba(94,233,226,0.25)', C.aqua, 1.6)); g.appendChild(circle(px + 78, py + 44, 4.5, C.aqua));      // right stick
    g.appendChild(path(`M${px + 40} ${py + 38} h6 v-6 h6 v6 h6 v6 h-6 v6 h-6 v-6 h-6 Z`, C.gold, C.night, 0.8));                               // d-pad
    g.appendChild(rect(px + 49, py + 16, 9, 5, 2.5, C.gold)); g.appendChild(rect(px + 64, py + 16, 9, 5, 2.5, C.gold));                          // the two middle buttons
    const fx = px + 98, fy = py + 22, names = layout === 'ps' ? ['', '', '', ''] : ['A', 'B', 'X', 'Y'];
    [[0, 9], [9, 0], [-9, 0], [0, -9]].forEach(([dx, dy], i) => {
        g.appendChild(circle(fx + dx, fy + dy, 5.2, C.pink, C.night, 0.8));
        if (names[i]) g.appendChild(txt(fx + dx, fy + dy + 2.6, names[i], { size: 7, weight: 800, anchor: 'middle', fill: C.night }));
    });
    // what the colours mean
    const ly = 160;
    [[C.aqua, 'move and look', 8], [C.pink, 'do things', 132], [C.gold, 'phone, map and menus', 226]].forEach(([col, t, x]) => {
        g.appendChild(rect(x, ly, 16, 14, 3.5, col));
        g.appendChild(txt(x + 23, ly + 11, t, { size: 11, fill: C.dim }));
    });
    return g;
}
