// What the player is told about the weather: the forecast under the map in the pause
// menu (the next 24 game hours where the player stands, from the simulation run ahead),
// rain and storm cells drawn over the map as they are now, the weather radio's bulletin
// as a line of text on the HUD, and the warning banner of a disaster.
//
// The elements are made here (nothing in index.html to keep in step); the styles are at
// the end of style.css.

import { KIND_LABEL, compassOf } from '../../world/weather/sim.js';

const $ = (id) => document.getElementById(id);
const el = (tag, id, parent, cls) => { const e = document.createElement(tag); if (id) e.id = id; if (cls) e.className = cls; parent.appendChild(e); return e; };
const hh = (h) => `${String(Math.floor(((h % 24) + 24) % 24)).padStart(2, '0')}:00`;

// A small picture for a kind of weather, drawn with lines and circles (no fonts needed).
export function drawIcon(ctx, kind, x, y, s, night) {
    const cloud = (cx, cy, k, col) => {
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(cx - 0.3 * k, cy + 0.08 * k, 0.24 * k, 0, 7); ctx.arc(cx, cy - 0.08 * k, 0.32 * k, 0, 7); ctx.arc(cx + 0.32 * k, cy + 0.08 * k, 0.22 * k, 0, 7); ctx.fill();
        ctx.fillRect(cx - 0.3 * k, cy + 0.06 * k, 0.62 * k, 0.26 * k);
    };
    const sun = (cx, cy, r) => {
        ctx.fillStyle = night ? '#dfe6ff' : '#ffc23a';
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
        if (night) { ctx.fillStyle = '#12306e'; ctx.beginPath(); ctx.arc(cx + r * 0.45, cy - r * 0.25, r * 0.85, 0, 7); ctx.fill(); }
    };
    const drops = (n, col, len, slant) => {
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, s * 0.06); ctx.lineCap = 'round';
        for (let i = 0; i < n; i++) { const px = x - 0.3 * s + (i / Math.max(1, n - 1)) * 0.6 * s; ctx.beginPath(); ctx.moveTo(px, y + 0.22 * s); ctx.lineTo(px - slant * s, y + (0.22 + len) * s); ctx.stroke(); }
    };
    const dots = (n, col) => { ctx.fillStyle = col; for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.arc(x - 0.3 * s + (i / (n - 1)) * 0.6 * s, y + (0.3 + (i % 2) * 0.14) * s, s * 0.055, 0, 7); ctx.fill(); } };
    const lines = (n, col, y0) => { ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, s * 0.07); ctx.lineCap = 'round'; for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.moveTo(x - (0.36 - 0.06 * (i % 2)) * s, y + (y0 + i * 0.17) * s); ctx.lineTo(x + (0.36 - 0.06 * ((i + 1) % 2)) * s, y + (y0 + i * 0.17) * s); ctx.stroke(); } };
    const grey = '#c9d3e6', dark = '#8f9bb5';
    switch (kind) {
        case 'clear': sun(x, y, s * 0.26); break;
        case 'hazy': sun(x, y - 0.08 * s, s * 0.22); lines(2, '#ffe9b0', 0.22); break;
        case 'partly': sun(x + 0.16 * s, y - 0.12 * s, s * 0.2); cloud(x - 0.05 * s, y + 0.06 * s, s * 0.8, grey); break;
        case 'overcast': cloud(x + 0.1 * s, y - 0.1 * s, s * 0.75, dark); cloud(x - 0.06 * s, y + 0.06 * s, s * 0.9, grey); break;
        case 'drizzle': cloud(x, y - 0.1 * s, s * 0.9, grey); drops(3, '#7fc8ff', 0.12, 0.03); break;
        case 'rain': cloud(x, y - 0.1 * s, s * 0.9, dark); drops(4, '#4fb0ff', 0.2, 0.06); break;
        case 'sleet': cloud(x, y - 0.1 * s, s * 0.9, dark); drops(2, '#4fb0ff', 0.18, 0.05); dots(3, '#fff'); break;
        case 'snow': case 'blizzard': cloud(x, y - 0.1 * s, s * 0.9, grey); dots(kind === 'snow' ? 4 : 6, '#fff'); break;
        case 'hail': cloud(x, y - 0.1 * s, s * 0.9, dark); dots(4, '#5ee9e2'); break;
        case 'storm': case 'tornado': case 'hurricane':
            cloud(x, y - 0.1 * s, s * 0.9, '#6f7a94');
            ctx.fillStyle = '#ffc23a'; ctx.beginPath(); ctx.moveTo(x + 0.06 * s, y + 0.1 * s); ctx.lineTo(x - 0.12 * s, y + 0.34 * s); ctx.lineTo(x, y + 0.34 * s); ctx.lineTo(x - 0.08 * s, y + 0.55 * s); ctx.lineTo(x + 0.16 * s, y + 0.26 * s); ctx.lineTo(x + 0.04 * s, y + 0.26 * s); ctx.closePath(); ctx.fill();
            break;
        case 'fog': lines(4, grey, -0.25); break;
        case 'mist': lines(3, 'rgba(201,211,230,0.7)', -0.15); break;
        case 'windy': ctx.strokeStyle = grey; ctx.lineWidth = Math.max(1.5, s * 0.07); ctx.lineCap = 'round';
            for (let i = 0; i < 3; i++) { const yy = y + (-0.2 + i * 0.2) * s, r = 0.09 * s; ctx.beginPath(); ctx.moveTo(x - 0.36 * s, yy); ctx.lineTo(x + (0.2 - 0.1 * i) * s, yy); ctx.arc(x + (0.2 - 0.1 * i) * s, yy - r, r, Math.PI / 2, -Math.PI * 0.8, true); ctx.stroke(); }
            break;
        case 'dust': lines(3, '#d9b27a', -0.15); dots(4, '#b8905a'); break;
        default: cloud(x, y, s * 0.9, grey);
    }
}

export class Forecast {
    constructor(game) {
        this.game = game;
        const hud = $('hud'), wrap = document.querySelector('#pause .mapwrap');
        this.radio = el('div', 'wxradio', hud);
        this.alert = el('div', 'wxalert', hud);
        this.radio.style.opacity = 0; this.alert.style.opacity = 0;
        // on the HUD under the clock: the weather now as a small picture, and what comes next
        // (from the simulation run ahead six game hours, every few seconds)
        const tl = $('topleft') || hud;
        this.chip = el('div', 'wxnext', tl, 'small');
        this.chipIcon = el('canvas', null, this.chip);
        this.chipIcon.width = this.chipIcon.height = 20;
        this.chipText = el('span', null, this.chip);
        this.chipT = 0; this.chipKey = '';
        // beside the map, under the menu's buttons (under the map it did not fit a small screen)
        const menu = $('pausemenu') || wrap;
        this.canvas = el('canvas', 'wxforecast', menu);
        this.canvas.width = 300; this.canvas.height = 196;
        this.note = el('div', 'wxnote', menu, 'small');
        this.radioT = 0; this.alertT = 0;
        this.lastBulletin = -99;
        this.alerts = [];           // lines for the forecast, from the disasters: { text, level }
        this.data = null;
        this.said = [];
    }

    // The bulletin: now, the next change, the day's high or the night's low, any warning.
    bulletin() {
        const g = this.game, w = g.world.weather, p = g.playerPos();
        const fc = w.sim.forecast(p.x, p.z, 12);
        const now = KIND_LABEL[w.mode] || w.mode;
        let text = `${now}, ${Math.round(w.temp)}°C`;
        const kmh = Math.round(w.windSpeed * 3.6 / 5) * 5;
        if (kmh >= 15) text += `, ${compassOf(w.windX, w.windZ)} wind ${kmh} km/h`;
        const wetNow = w.here.precip > 0.06;
        let change = null;
        for (let i = 0; i < fc.length; i++) {
            const f = fc[i], wet = f.precip > 0.06;
            if (wet !== wetNow || (f.kind !== w.kind && ['storm', 'hail', 'fog', 'snow', 'dust', 'windy'].includes(f.kind))) { change = { i, f, wet }; break; }
        }
        if (change) {
            const when = change.i === 0 ? 'within the hour' : `around ${hh(change.f.hour)}`;
            text += wetNow && !change.wet ? `. Drying up ${when}` : `. ${KIND_LABEL[change.f.kind]} ${when}`;
        } else text += wetNow ? '. No let-up for the next twelve hours' : '. Settled for the next twelve hours';
        let lo = 99, hi = -99;
        for (const f of fc) { lo = Math.min(lo, f.temp); hi = Math.max(hi, f.temp); }
        text += g.hour > 15 || g.hour < 4 ? `. Low ${Math.round(lo)}°C` : `. High ${Math.round(hi)}°C`;
        if (w.ice > 0.3) text += '. Ice on the roads';
        else if (w.snowDepth > 3) text += `. ${Math.round(w.snowDepth)} cm of snow on the ground`;
        for (const a of this.alerts) text += `. ${a.text}`;
        return text;
    }
    say(text, secs = 9) {
        this.radio.textContent = `Weather radio: ${text}`;
        this.radio.style.opacity = 1;
        this.radioT = secs;
        this.said.push(text);
        if (this.said.length > 20) this.said.shift();
    }
    // A warning across the top of the screen (a disaster is coming or under way).
    warn(text, secs = 8, level = 2) {
        this.alert.textContent = text;
        this.alert.className = level >= 2 ? 'red' : 'amber';
        this.alert.style.opacity = 1;
        this.alertT = secs;
        // and in the notifications, once for each new warning (the banner says it while it lasts)
        const ui = this.game.ui;
        if (ui && ui.toast && text !== this.lastToast) { this.lastToast = text; ui.toast(text, { kind: level >= 2 ? 'bad' : 'info', icon: 'warn', key: 'wxwarn', secs: Math.min(secs, 6) }); }
    }

    // The HUD's line: now, and the next change within six hours ("Rain from 14:00").
    next(game) {
        const w = game.world.weather, p = game.playerPos();
        const fc = w.sim.forecast(p.x, p.z, 6);
        const cls = (k) => (k === 'storm' || k === 'hail' ? 3 : k === 'rain' || k === 'drizzle' || k === 'sleet' || k === 'snow' ? 2 : k === 'fog' || k === 'mist' ? 1 : 0);
        const now = cls(w.mode);
        let text = '';
        for (const f of fc) {
            const c = cls(f.kind);
            if (c === now) continue;
            const at = hh(f.hour - 1);
            text = c === 3 ? `Thunder from ${at}` : c === 2 ? `${KIND_LABEL[f.kind]} from ${at}` : c === 1 ? `${KIND_LABEL[f.kind]} from ${at}` : now >= 2 ? `Clearing by ${at}` : `Fog lifting by ${at}`;
            break;
        }
        if (!text) text = now >= 2 ? 'No let-up for six hours' : now === 1 ? 'Fog for some hours' : 'Dry for six hours';
        return text;
    }

    update(dt, game) {
        // the HUD's weather line, every few seconds (and its picture when the weather turns)
        this.chipT -= dt;
        if (this.chipT <= 0 && this.chip) {
            this.chipT = 4;
            const w = game.world.weather, night = game.world.sky.night > 0.5;
            const text = this.next(game), key = `${w.mode}|${night}|${text}`;
            if (key !== this.chipKey) {
                this.chipKey = key;
                const ctx = this.chipIcon.getContext('2d');
                ctx.clearRect(0, 0, 20, 20);
                drawIcon(ctx, w.mode, 10, 9, 18, night);
                this.chipText.textContent = text;
                this.chip.title = `Now: ${w.describe()}`;
            }
        }
        if (this.radioT > 0) { this.radioT -= dt; if (this.radioT <= 0) this.radio.style.opacity = 0; }
        if (this.alertT > 0) { this.alertT -= dt; if (this.alertT <= 0) this.alert.style.opacity = 0; }
        // a bulletin on the hour every three hours, and a little after the game starts
        const slot = Math.floor(game.hour / 3);
        if (this.lastBulletin === -99) { if (game.playTime > 12 || this.forceFirst) { this.lastBulletin = slot; this.say(this.bulletin()); } } else if (slot !== this.lastBulletin) { this.lastBulletin = slot; this.say(this.bulletin()); }
    }

    // Beside the map: eight rows of three hours each.
    draw() {
        const g = this.game, w = g.world.weather, p = g.playerPos();
        const fc = w.sim.forecast(p.x, p.z, 24);
        this.data = fc;
        const ctx = this.canvas.getContext('2d'), W = this.canvas.width, H = this.canvas.height;
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(13,11,44,0.9)'; ctx.fillRect(0, 0, W, H);
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffc23a'; ctx.font = '800 12px sans-serif'; ctx.textAlign = 'left';
        ctx.fillText('FORECAST: THE NEXT 24 HOURS HERE', 10, 11);
        const rows = 8, rh = (H - 22) / rows;
        const RANK = ['clear', 'partly', 'hazy', 'overcast', 'mist', 'windy', 'drizzle', 'fog', 'rain', 'sleet', 'snow', 'dust', 'storm', 'hail'];
        this.rows = [];
        for (let c = 0; c < rows; c++) {
            const part = fc.slice(c * 3, c * 3 + 3);
            let kind = 'clear', temp = 0, wind = 0, precip = 0;
            for (const f of part) { if (RANK.indexOf(f.kind) > RANK.indexOf(kind)) kind = f.kind; temp += f.temp / part.length; wind = Math.max(wind, f.wind); precip = Math.max(precip, f.precip); }
            const mid = part[1], y = 22 + c * rh + rh / 2;
            const night = mid.hour < 6 || mid.hour > 20.5;
            this.rows.push({ hour: part[0].hour, kind, temp, wind, precip });
            if (c) { ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(8, 22 + c * rh, W - 16, 1); }
            ctx.textAlign = 'left';
            ctx.fillStyle = '#5ee9e2'; ctx.font = '700 12px sans-serif';
            ctx.fillText(hh(part[0].hour), 10, y);
            drawIcon(ctx, kind, 68, y - 2, 20, night);
            ctx.fillStyle = '#fff'; ctx.font = '800 14px sans-serif';
            ctx.fillText(`${Math.round(temp)}\u00b0`, 90, y);
            ctx.font = '600 11px sans-serif'; ctx.fillStyle = '#dfe9ff';
            ctx.fillText(KIND_LABEL[kind], 124, y);
            const kmh = Math.round(wind * 3.6 / 5) * 5;
            ctx.textAlign = 'right';
            ctx.fillStyle = kmh >= 50 ? '#ffb0a0' : '#5ee9e2';
            ctx.fillText(kmh < 10 ? 'calm' : `${compassOf(mid.wx, mid.wz)} ${kmh}`, W - 10, y);
            // how much falls
            if (precip > 0.05) { ctx.fillStyle = 'rgba(79,176,255,0.85)'; ctx.fillRect(124, y + 8, 90 * Math.min(1, precip), 2); }
        }
        const lines = [`Now: ${w.describe()}`];
        if (w.snowDepth > 0.5) lines.push(`snow ${Math.round(w.snowDepth)} cm`);
        if (w.ice > 0.25) lines.push('ice on the roads');
        else if (w.wet > 0.3) lines.push('roads wet');
        let html = lines.join(' &middot; ');
        for (const a of this.alerts) html += ` &middot; <span class="${a.level >= 2 ? 'wxred' : 'wxamber'}">${a.text}</span>`;
        this.note.innerHTML = html;
        this.radar();
    }

    // Rain and storm cells over the big map, where they are now, and the way they travel.
    radar() {
        const g = this.game, ui = g.ui, sim = g.world.weather.sim, cv = $('bigmap');
        if (!ui.mapScale) return;
        const ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
        const k = Math.min(W / ui.mapScale.W, H / ui.mapScale.H), ox = (W - ui.mapScale.W * k) / 2, oy = (H - ui.mapScale.H * k) / 2;
        const P = (x, z) => { const [a, b] = ui.toMap(x, z); return [ox + a * k, oy + b * k]; };
        const mpp = ui.mapScale.sx / k;          // metres per canvas pixel
        ctx.save();
        ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
        for (const s of sim.systems) {
            const st = sim.strength(s) * (s.peak || 1);
            if (st < 0.05) continue;
            if (s.kind === 'front') {
                const [x, y] = P(s.x, s.z), L = 4000 / mpp, w = s.w / mpp;
                ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(s.nz, s.nx));
                ctx.fillStyle = `rgba(60,140,255,${0.28 * st + 0.08})`; ctx.fillRect(-w, -L, w * 1.3, L * 2);
                ctx.strokeStyle = 'rgba(120,180,255,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(w * 0.3, -L); ctx.lineTo(w * 0.3, L); ctx.stroke();
                ctx.restore();
                continue;
            }
            const [x, y] = P(s.x, s.z), r = s.r / mpp;
            const col = s.kind === 'storm' ? '160,80,255' : s.kind === 'fog' ? '220,225,235' : s.kind === 'dust' ? '210,170,110' : '60,140,255';
            const gr = ctx.createRadialGradient(x, y, r * 0.15, x, y, r);
            gr.addColorStop(0, `rgba(${col},${0.5 * st + 0.1})`); gr.addColorStop(1, `rgba(${col},0)`);
            ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
        }
        // a hurricane's forecast track: the cone, the eye, where it comes ashore (game/disasters/storms.js)
        if (g.disasters) for (const d of g.disasters.active) if (d.drawMap) { try { d.drawMap(ctx, P, mpp); } catch (e) { /* not drawn */ } }
        // the wind
        const w = g.world.weather;
        ctx.translate(W - 46, 46);
        ctx.fillStyle = 'rgba(5,26,83,0.7)'; ctx.beginPath(); ctx.arc(0, 0, 30, 0, 7); ctx.fill();
        ctx.rotate(Math.atan2(w.windZ, w.windX));
        ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(12, 0); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(19, 0); ctx.lineTo(8, -7); ctx.lineTo(8, 7); ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#fff'; ctx.font = '700 10px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(`${Math.round(w.windSpeed * 3.6)} km/h`, W - 46, 90);
    }
}
