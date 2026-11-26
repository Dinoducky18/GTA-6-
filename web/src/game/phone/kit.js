// What the phone's apps build their screens from. Everything an app puts on the screen
// that can be chosen is a `.ph-item` (made by row() or tile()); the phone moves the
// highlight over them with the arrows, WASD, the d-pad or the mouse, and Enter, A or a
// click calls the item's pick().

export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const el = (tag, cls, text, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; if (parent) parent.appendChild(e); return e; };

// A row that can be chosen: a title, a line under it and something on the right.
// o: { title, sub, right, icon (text or inline SVG), pick(), cls, off (true: shown but not to be chosen) }
export function row(parent, o) {
    const r = el('div', `ph-item ph-row${o.cls ? ` ${o.cls}` : ''}${o.off ? ' off' : ''}`, null, parent);
    if (o.icon) { const i = el('span', 'ph-ico', null, r); setIcon(i, o.icon); }
    const what = el('span', 'ph-what', null, r);
    r.tEl = el('b', null, o.title, what);
    r.sEl = el('span', null, o.sub || '', what);
    r.rEl = el('span', 'ph-right', o.right || '', r);
    if (o.pick && !o.off) r._pick = o.pick;
    return r;
}
// A line of text that cannot be chosen (a heading with cls 'ph-head', a note with 'ph-note').
export const line = (parent, text, cls = 'ph-note') => el('div', cls, text, parent);
export const head = (parent, text) => el('div', 'ph-head', text, parent);

// An icon: a short text (one or two characters) or an inline SVG string.
export function setIcon(e, icon) {
    const s = String(icon ?? '');
    if (ICON[s]) e.innerHTML = ICON[s];       // (another piece names an icon: 'house')
    else if (s.trim().startsWith('<svg')) e.innerHTML = s; else e.textContent = s.slice(0, 3);
}

export const dist = (m) => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(m < 9950 ? 1 : 0)} km`);
export const money = (v) => `$${Math.round(v).toLocaleString('en-US')}`;
export const clock = (h) => { const m = Math.floor((((h % 24) + 24) % 24) * 60); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export const span = (secs) => { const m = Math.floor(secs / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };

// Small line drawings for the apps (stroke: the text colour).
const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const ICON = {
    map: svg('<path d="M12 21s-6-5.6-6-10a6 6 0 0 1 12 0c0 4.4-6 10-6 10z"/><circle cx="12" cy="11" r="2"/>'),
    contacts: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>'),
    messages: svg('<path d="M4 5h16v11H9l-5 4z"/>'),
    jobs: svg('<path d="M5 21V4"/><path d="M5 5h13l-3 4 3 4H5"/>'),
    weather: svg('<circle cx="8" cy="9" r="3"/><path d="M8 3v1M3 9h1M4.5 5.5l.7.7"/><path d="M9 19h8a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9.5 1.5A2.800 2.800 0 0 0 9 19z"/>'),
    bank: svg('<path d="M3 10l9-6 9 6"/><path d="M5 10v8M10 10v8M14 10v8M19 10v8M3 21h18"/>'),
    camera: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
    radio: svg('<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1"/><rect x="17" y="14" width="4" height="6" rx="1"/>'),
    stats: svg('<path d="M5 20V10M12 20V4M19 20v-7"/>'),
    taxi: svg('<path d="M5 17h14v-4l-2-5H7l-2 5z"/><circle cx="8" cy="17" r="1.5"/><circle cx="16" cy="17" r="1.5"/><path d="M10 5h4v3"/>'),
    wrench: svg('<path d="M14 6a4 4 0 0 0 5 5l-9 9-3-3 9-9"/><path d="M14 6l3-3"/>'),
    cross: svg('<path d="M9 4h6v5h5v6h-5v5H9v-5H4V9h5z"/>'),
    house: svg('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'),
    app: svg('<rect x="5" y="5" width="14" height="14" rx="3"/>'),
};
