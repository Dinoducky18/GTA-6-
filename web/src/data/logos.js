// Simple flat brand marks drawn in code (no image files), approved by the owner for this
// private build: the store chains, the petrol brands and the clothing brands. Each is a
// few canvas shapes in the brand's colours, drawn into a square.
//
//   logoFor(nameOrChain)        -> { id, name, draw(ctx, x, y, size) } or null (any spelling:
//                                  'walmart', 'Wal-Mart', '7-eleven', "McDonald's", 'nike', 'The North Face')
//   drawLogo(ctx, name, x, y, size)  draws it with (x, y) the top-left corner; false if there is none
//   logoCanvas(name, size)      a canvas with the mark (made once per name and size), or null
//   logoDataURL(name, size)     the same as a data URL (menus, the phone), or null
//   logosOn()                   the "Brand logos" setting (on unless switched off); off: lettering only
//
// Everything here runs at load or while a menu is open; nothing per frame.

const TAU = Math.PI * 2;
const norm = (n) => String(n || '').toLowerCase().replace(/^the /, '').replace(/[^a-z0-9]/g, '');

// Every mark draws into a box of 1 x 1 (the caller scales): ctx is already translated and scaled.
const circle = (c, x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
const text = (c, t, x, y, size, col, font = 'Arial Black, Arial, Helvetica, sans-serif', style = '900', italic = false) => {
    c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `${italic ? 'italic ' : ''}${style} ${size}px ${font}`;
    let w = c.measureText(t).width;
    if (w > 0.94) { c.font = `${italic ? 'italic ' : ''}${style} ${size * 0.94 / w}px ${font}`; }
    c.fillText(t, x, y);
};
const star = (c, x, y, r, col, n = 5, inner = 0.42) => { c.fillStyle = col; c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r * inner : r; c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); c.fill(); };
const rrect = (c, x, y, w, h, r, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); c.fill(); };

const MARKS = {
    // ---------------------------------------------------------------- stores
    walmart: (c) => { c.strokeStyle = '#ffc220'; c.lineCap = 'round'; c.lineWidth = 0.13; for (let i = 0; i < 6; i++) { const a = i * TAU / 6 - Math.PI / 2; c.beginPath(); c.moveTo(0.5 + Math.cos(a) * 0.14, 0.5 + Math.sin(a) * 0.14); c.lineTo(0.5 + Math.cos(a) * 0.4, 0.5 + Math.sin(a) * 0.4); c.stroke(); } },
    target: (c) => { circle(c, 0.5, 0.5, 0.46, '#cc0000'); circle(c, 0.5, 0.5, 0.31, '#ffffff'); circle(c, 0.5, 0.5, 0.16, '#cc0000'); },
    bestbuy: (c) => { c.fillStyle = '#fff200'; c.beginPath(); c.moveTo(0.08, 0.25); c.lineTo(0.72, 0.25); c.lineTo(0.94, 0.5); c.lineTo(0.72, 0.75); c.lineTo(0.08, 0.75); c.closePath(); c.fill(); circle(c, 0.24, 0.5, 0.06, '#1d252c'); text(c, 'BB', 0.52, 0.5, 0.3, '#1d252c'); },
    homedepot: (c) => { c.fillStyle = '#f96302'; c.fillRect(0.06, 0.06, 0.88, 0.88); c.save(); c.translate(0.5, 0.5); c.rotate(-0.25); c.strokeStyle = '#ffffff'; c.lineWidth = 0.05; c.strokeRect(-0.3, -0.3, 0.6, 0.6); c.restore(); text(c, 'THD', 0.5, 0.52, 0.26, '#ffffff'); },
    cvs: (c) => { c.strokeStyle = '#cc0000'; c.lineWidth = 0.1; c.lineJoin = 'round'; c.beginPath(); c.moveTo(0.5, 0.86); c.bezierCurveTo(0.02, 0.52, 0.14, 0.12, 0.5, 0.32); c.bezierCurveTo(0.86, 0.12, 0.98, 0.52, 0.5, 0.86); c.stroke(); },
    walgreens: (c) => { text(c, 'W', 0.5, 0.52, 0.86, '#e31837', 'Georgia, "Times New Roman", serif', 'bold', true); },
    seveneleven: (c) => { rrect(c, 0.06, 0.06, 0.88, 0.88, 0.08, '#ffffff'); c.fillStyle = '#f47321'; c.fillRect(0.06, 0.26, 0.88, 0.14); c.fillStyle = '#008061'; c.fillRect(0.06, 0.6, 0.88, 0.14); text(c, '7', 0.5, 0.52, 0.8, '#ee2526'); },
    wawa: (c) => { circle(c, 0.5, 0.5, 0.46, '#c41230'); c.fillStyle = '#ffd400'; c.beginPath(); c.moveTo(0.18, 0.62); c.quadraticCurveTo(0.4, 0.2, 0.84, 0.3); c.quadraticCurveTo(0.56, 0.42, 0.6, 0.7); c.quadraticCurveTo(0.4, 0.58, 0.18, 0.62); c.fill(); },
    publix: (c) => { circle(c, 0.5, 0.5, 0.46, '#3f8f29'); text(c, 'P', 0.52, 0.53, 0.66, '#ffffff', 'Georgia, "Times New Roman", serif', 'bold'); },
    autozone: (c) => { c.fillStyle = '#f26522'; for (let i = 0; i < 3; i++) { c.beginPath(); const y = 0.22 + i * 0.2; c.moveTo(0.2, y); c.lineTo(0.88, y); c.lineTo(0.8, y + 0.13); c.lineTo(0.12, y + 0.13); c.closePath(); c.fill(); c.fillStyle = i === 0 ? '#d52b1e' : '#f26522'; } },
    apple: (c) => { c.fillStyle = '#a2aaad'; c.beginPath(); c.arc(0.38, 0.6, 0.27, 0, TAU); c.arc(0.62, 0.6, 0.27, 0, TAU); c.fill(); c.globalCompositeOperation = 'destination-out'; circle(c, 0.92, 0.52, 0.13, '#000'); c.globalCompositeOperation = 'source-over'; c.beginPath(); c.ellipse(0.58, 0.18, 0.06, 0.13, 0.7, 0, TAU); c.fill(); },
    starbucks: (c) => { circle(c, 0.5, 0.5, 0.46, '#00704a'); c.strokeStyle = '#ffffff'; c.lineWidth = 0.05; c.beginPath(); c.arc(0.5, 0.5, 0.33, 0, TAU); c.stroke(); star(c, 0.5, 0.36, 0.08, '#ffffff'); circle(c, 0.5, 0.58, 0.13, '#ffffff'); },
    mcdonalds: (c) => { rrect(c, 0.04, 0.08, 0.92, 0.84, 0.12, '#da291c'); c.strokeStyle = '#ffc72c'; c.lineWidth = 0.11; c.beginPath(); c.moveTo(0.16, 0.84); c.bezierCurveTo(0.18, 0.1, 0.46, 0.1, 0.5, 0.62); c.bezierCurveTo(0.54, 0.1, 0.82, 0.1, 0.84, 0.84); c.stroke(); },
    chickfila: (c) => { c.strokeStyle = '#e51636'; c.lineWidth = 0.13; c.lineCap = 'round'; c.beginPath(); c.arc(0.52, 0.55, 0.32, 0.45 * Math.PI, 1.85 * Math.PI); c.stroke(); circle(c, 0.6, 0.16, 0.06, '#e51636'); circle(c, 0.72, 0.18, 0.05, '#e51636'); },
    tacobell: (c) => { c.fillStyle = '#702082'; c.beginPath(); c.moveTo(0.5, 0.08); c.quadraticCurveTo(0.72, 0.1, 0.74, 0.4); c.quadraticCurveTo(0.76, 0.66, 0.9, 0.74); c.lineTo(0.1, 0.74); c.quadraticCurveTo(0.24, 0.66, 0.26, 0.4); c.quadraticCurveTo(0.28, 0.1, 0.5, 0.08); c.fill(); circle(c, 0.5, 0.82, 0.08, '#702082'); },
    burgerking: (c) => { c.fillStyle = '#f5a623'; c.beginPath(); c.ellipse(0.5, 0.34, 0.4, 0.22, 0, Math.PI, TAU); c.fill(); c.beginPath(); c.ellipse(0.5, 0.66, 0.4, 0.2, 0, 0, Math.PI); c.fill(); c.fillStyle = '#d62300'; c.fillRect(0.12, 0.38, 0.76, 0.24); text(c, 'BK', 0.5, 0.5, 0.2, '#ffffff'); },
    kfc: (c) => { c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(0.16, 0.18); c.lineTo(0.84, 0.18); c.lineTo(0.74, 0.92); c.lineTo(0.26, 0.92); c.closePath(); c.fill(); c.fillStyle = '#a3080c'; for (let i = 0; i < 3; i++) { c.beginPath(); const x = 0.24 + i * 0.2; c.moveTo(x, 0.18); c.lineTo(x + 0.1, 0.18); c.lineTo(x + 0.08, 0.92); c.lineTo(x + 0.03, 0.92); c.closePath(); c.fill(); } },
    subway: (c) => { c.fillStyle = '#ffc600'; c.beginPath(); c.moveTo(0.06, 0.4); c.lineTo(0.36, 0.4); c.lineTo(0.36, 0.28); c.lineTo(0.5, 0.48); c.lineTo(0.36, 0.68); c.lineTo(0.36, 0.56); c.lineTo(0.06, 0.56); c.fill(); c.fillStyle = '#008938'; c.beginPath(); c.moveTo(0.94, 0.44); c.lineTo(0.64, 0.44); c.lineTo(0.64, 0.32); c.lineTo(0.5, 0.52); c.lineTo(0.64, 0.72); c.lineTo(0.64, 0.6); c.lineTo(0.94, 0.6); c.fill(); },
    dunkin: (c) => { circle(c, 0.5, 0.5, 0.44, '#ff671f'); circle(c, 0.5, 0.5, 0.18, '#da1884'); text(c, 'DD', 0.5, 0.52, 0.34, '#ffffff'); },
    // ---------------------------------------------------------------- petrol
    shell: (c) => { c.fillStyle = '#ffd500'; c.strokeStyle = '#dd1d21'; c.lineWidth = 0.05; c.beginPath(); c.moveTo(0.5, 0.88); c.lineTo(0.18, 0.8); c.lineTo(0.08, 0.48); c.quadraticCurveTo(0.12, 0.1, 0.5, 0.08); c.quadraticCurveTo(0.88, 0.1, 0.92, 0.48); c.lineTo(0.82, 0.8); c.closePath(); c.fill(); c.stroke(); c.lineWidth = 0.035; for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) { c.beginPath(); c.moveTo(0.5, 0.86); c.lineTo(0.5 + Math.sin(a) * 0.4, 0.86 - Math.cos(a) * 0.68); c.stroke(); } },
    chevron: (c) => { const ch = (y, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(0.08, y); c.lineTo(0.5, y - 0.16); c.lineTo(0.92, y); c.lineTo(0.92, y + 0.2); c.lineTo(0.5, y + 0.04); c.lineTo(0.08, y + 0.2); c.closePath(); c.fill(); }; ch(0.3, '#0054a4'); ch(0.6, '#e31937'); },
    exxon: (c) => { text(c, 'XX', 0.5, 0.52, 0.66, '#ed1b2d'); c.fillStyle = '#ed1b2d'; c.fillRect(0.1, 0.48, 0.8, 0.05); },
    bp: (c) => { const cols = ['#007f00', '#99cc00', '#ffe600', '#ffffff']; for (let k = 0; k < 4; k++) circle(c, 0.5, 0.5, 0.46 - k * 0.11, cols[k]); for (let i = 0; i < 12; i++) { const a = i * TAU / 12; c.strokeStyle = '#007f00'; c.lineWidth = 0.02; c.beginPath(); c.moveTo(0.5 + Math.cos(a) * 0.15, 0.5 + Math.sin(a) * 0.15); c.lineTo(0.5 + Math.cos(a) * 0.45, 0.5 + Math.sin(a) * 0.45); c.stroke(); } },
    texaco: (c) => { circle(c, 0.5, 0.5, 0.46, '#e31b23'); circle(c, 0.5, 0.5, 0.36, '#ffffff'); star(c, 0.5, 0.52, 0.3, '#e31b23'); text(c, 'T', 0.5, 0.54, 0.24, '#00843d'); },
    // ---------------------------------------------------------------- clothes
    nike: (c) => { c.fillStyle = '#111111'; c.beginPath(); c.moveTo(0.04, 0.62); c.quadraticCurveTo(0.02, 0.86, 0.24, 0.82); c.quadraticCurveTo(0.6, 0.72, 0.97, 0.3); c.quadraticCurveTo(0.6, 0.6, 0.26, 0.68); c.quadraticCurveTo(0.1, 0.72, 0.18, 0.5); c.closePath(); c.fill(); },
    jordan: (c) => { c.fillStyle = '#111111'; circle(c, 0.56, 0.12, 0.07, '#111111'); c.lineCap = 'round'; c.strokeStyle = '#111111'; c.lineWidth = 0.08; c.beginPath(); c.moveTo(0.54, 0.22); c.lineTo(0.5, 0.52); c.moveTo(0.52, 0.28); c.lineTo(0.82, 0.08); c.moveTo(0.52, 0.3); c.lineTo(0.28, 0.4); c.moveTo(0.5, 0.52); c.lineTo(0.3, 0.7); c.lineTo(0.2, 0.92); c.moveTo(0.5, 0.52); c.lineTo(0.7, 0.66); c.lineTo(0.76, 0.9); c.stroke(); circle(c, 0.86, 0.06, 0.05, '#c8102e'); },
    adidas: (c) => { c.fillStyle = '#000000'; for (let i = 0; i < 3; i++) { const x = 0.16 + i * 0.25, h = 0.28 + i * 0.22; c.beginPath(); c.moveTo(x, 0.9); c.lineTo(x + 0.17, 0.9); c.lineTo(x + 0.17 + h * 0.36, 0.9 - h); c.lineTo(x + h * 0.36, 0.9 - h); c.closePath(); c.fill(); } },
    puma: (c) => { c.fillStyle = '#111111'; c.beginPath(); c.moveTo(0.08, 0.7); c.quadraticCurveTo(0.3, 0.42, 0.56, 0.4); c.lineTo(0.72, 0.22); c.lineTo(0.78, 0.32); c.lineTo(0.94, 0.36); c.lineTo(0.84, 0.46); c.quadraticCurveTo(0.7, 0.5, 0.62, 0.62); c.lineTo(0.7, 0.86); c.lineTo(0.6, 0.86); c.lineTo(0.5, 0.64); c.quadraticCurveTo(0.32, 0.6, 0.14, 0.76); c.closePath(); c.fill(); },
    newbalance: (c) => { text(c, 'NB', 0.5, 0.52, 0.62, '#cf0a2c', 'Arial Black, Arial, sans-serif', '900', true); c.fillStyle = '#ffffff'; for (let i = 0; i < 4; i++) c.fillRect(0.06, 0.32 + i * 0.1, 0.24, 0.03); },
    converse: (c) => { circle(c, 0.5, 0.5, 0.46, '#111111'); circle(c, 0.5, 0.5, 0.38, '#ffffff'); star(c, 0.5, 0.52, 0.3, '#111111'); },
    vans: (c) => { c.fillStyle = '#c8102e'; c.beginPath(); c.moveTo(0.02, 0.24); c.lineTo(0.22, 0.24); c.lineTo(0.42, 0.72); c.lineTo(0.62, 0.24); c.lineTo(0.8, 0.24); c.lineTo(0.5, 0.86); c.lineTo(0.36, 0.86); c.closePath(); c.fill(); text(c, 'ANS', 0.78, 0.6, 0.2, '#c8102e'); },
    northface: (c) => { rrect(c, 0.06, 0.06, 0.88, 0.88, 0.1, '#111111'); c.strokeStyle = '#ffffff'; c.lineWidth = 0.07; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(0.94, 0.94, 0.26 + i * 0.16, Math.PI, Math.PI * 1.5); c.stroke(); } },
    supreme: (c) => { c.fillStyle = '#e3001b'; c.fillRect(0.02, 0.32, 0.96, 0.36); text(c, 'Supreme', 0.5, 0.5, 0.26, '#ffffff', 'Futura, "Century Gothic", Arial, sans-serif', 'bold', true); },
    champion: (c) => { c.strokeStyle = '#1d3f9a'; c.lineWidth = 0.14; c.beginPath(); c.arc(0.5, 0.5, 0.34, 0.3 * Math.PI, 1.7 * Math.PI); c.stroke(); c.strokeStyle = '#d6001c'; c.beginPath(); c.arc(0.5, 0.5, 0.34, 1.75 * Math.PI, 1.95 * Math.PI); c.stroke(); },
    ralphlauren: (c) => { c.fillStyle = '#0b1f3a'; c.beginPath(); c.ellipse(0.48, 0.6, 0.28, 0.14, 0, 0, TAU); c.fill(); c.fillRect(0.24, 0.62, 0.05, 0.28); c.fillRect(0.66, 0.62, 0.05, 0.28); c.beginPath(); c.moveTo(0.72, 0.56); c.lineTo(0.9, 0.36); c.lineTo(0.94, 0.42); c.lineTo(0.78, 0.62); c.fill(); circle(c, 0.5, 0.3, 0.07, '#0b1f3a'); c.fillRect(0.47, 0.34, 0.06, 0.2); c.strokeStyle = '#0b1f3a'; c.lineWidth = 0.035; c.beginPath(); c.moveTo(0.52, 0.38); c.lineTo(0.2, 0.08); c.stroke(); },
    gucci: (c) => { c.strokeStyle = '#b8964d'; c.lineWidth = 0.08; c.beginPath(); c.arc(0.38, 0.5, 0.26, 0.25 * Math.PI, 1.85 * Math.PI); c.lineTo(0.38 + 0.26 * Math.cos(1.85 * Math.PI) , 0.5); c.stroke(); c.beginPath(); c.arc(0.62, 0.5, 0.26, 1.25 * Math.PI, 0.85 * Math.PI, false); c.lineTo(0.62 + 0.26 * Math.cos(0.85 * Math.PI), 0.5); c.stroke(); },
    louisvuitton: (c) => { text(c, 'L', 0.38, 0.46, 0.62, '#8c6239', 'Georgia, "Times New Roman", serif', 'bold'); text(c, 'V', 0.6, 0.56, 0.62, '#8c6239', 'Georgia, "Times New Roman", serif', 'bold'); },
    jordanbrand: null,
};
const NAMES = {
    walmart: 'Walmart', target: 'Target', bestbuy: 'Best Buy', homedepot: 'The Home Depot', cvs: 'CVS', walgreens: 'Walgreens', seveneleven: '7-Eleven', wawa: 'Wawa',
    publix: 'Publix', autozone: 'AutoZone', apple: 'Apple', starbucks: 'Starbucks', mcdonalds: "McDonald's", chickfila: 'Chick-fil-A', tacobell: 'Taco Bell',
    burgerking: 'Burger King', kfc: 'KFC', subway: 'Subway', dunkin: "Dunkin'", shell: 'Shell', chevron: 'Chevron', exxon: 'Exxon', bp: 'BP', texaco: 'Texaco',
    nike: 'Nike', jordan: 'Jordan', adidas: 'Adidas', puma: 'Puma', newbalance: 'New Balance', converse: 'Converse', vans: 'Vans', northface: 'The North Face',
    supreme: 'Supreme', champion: 'Champion', ralphlauren: 'Ralph Lauren', gucci: 'Gucci', louisvuitton: 'Louis Vuitton',
};
const ALIAS = { '711': 'seveneleven', cvspharmacy: 'cvs', walmartsupercenter: 'walmart', exxonmobil: 'exxon', mobil: 'exxon', thenorthface: 'northface', nb: 'newbalance', lv: 'louisvuitton', footlocker: null, polo: 'ralphlauren', dunkindonuts: 'dunkin', applestore: 'apple', starbuckscoffee: 'starbucks' };

export const LOGO_IDS = Object.keys(NAMES);
export function logoFor(name) {
    let k = norm(name);
    if (!k) return null;
    if (k in ALIAS) k = ALIAS[k];
    if (!k || !MARKS[k]) return null;
    return { id: k, name: NAMES[k], draw: (ctx, x, y, size) => { ctx.save(); ctx.translate(x, y); ctx.scale(size, size); MARKS[k](ctx); ctx.restore(); } };
}
export function drawLogo(ctx, name, x, y, size) { const L = logoFor(name); if (!L) return false; L.draw(ctx, x, y, size); return true; }

export function logosOn() {
    if (typeof globalThis.__SBS_LOGOS === 'boolean') return globalThis.__SBS_LOGOS;
    try { for (const k of ['sbs.settings.v1', 'neonharbor.settings.v1']) { const v = globalThis.localStorage && localStorage.getItem(k); if (v) return JSON.parse(v).logos !== false; } } catch (e) { /* the default */ }
    return true;
}

const cache = new Map();
export function logoCanvas(name, size = 64) {
    const L = logoFor(name);
    if (!L || typeof document === 'undefined') return null;
    const key = `${L.id}:${size}`;
    let c = cache.get(key);
    if (c) return c;
    c = document.createElement('canvas'); c.width = c.height = size;
    L.draw(c.getContext('2d'), 0, 0, size);
    cache.set(key, c);
    return c;
}
const urls = new Map();
export function logoDataURL(name, size = 64) {
    const c = logoCanvas(name, size);
    if (!c) return null;
    const key = `${norm(name)}:${size}`;
    if (!urls.has(key)) urls.set(key, c.toDataURL('image/png'));
    return urls.get(key);
}
