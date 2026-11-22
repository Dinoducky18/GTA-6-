// Automatic settings. On the first start (and from "Detect my device" in the settings)
// the game works out what it is running on, chooses settings by the device's name, then
// measures real frames of the city and corrects the choice: the measurement decides, the
// name is only the first guess. During play it keeps watching: if the frame rate stays
// under about 38 a second although automatic resolution is already at its lowest, the
// picture quality goes one level down (at most once every ten seconds, never up again
// by itself, so it cannot swing to and fro).
//
// A setting the player changes by hand is marked in settings.manual and is left alone
// from then on; "Detect my device" clears the marks. core/device.js holds the rules and
// needs no browser; this file is the browser half.

import { baseTier, refineTier, settingsForTier, describeDevice, touchOnly, DEVICE_VERSION, TUNED_KEYS, QUALITY_ORDER } from './device.js';
import { QUALITY, saveSettings } from './settings.js';

const TUNING_TEXT = 'Tuning the game for your device...';
const RAIN_COUNT = { verylow: 1500, low: 2500, medium: 5000, high: 8000, ultra: 12000 };
// The step down in play is decided by the 1 % low (the 99th percentile of the frame
// intervals in a window of WINDOW seconds), not the average: a game that averages 55 a
// second but stutters every second is not smooth. A window misses when its 1 % low is
// over MISS times the frame time the limit asks for (at 60 a second: 26.7 ms); MISSES
// windows in a row and the level goes one down. One good window resets the count.
const WINDOW = 5, MISS = 1.6, MISSES = 3, STEP_PAUSE = 10;

const media = (q) => { try { return !!(window.matchMedia && window.matchMedia(q).matches); } catch (e) { return false; } };

// What the browser will say about the device. Nothing here can throw.
export function probe() {
    const nav = typeof navigator !== 'undefined' ? navigator : {};
    const info = {
        renderer: (typeof window !== 'undefined' && window.__NH_glRenderer) || '',
        cores: nav.hardwareConcurrency || 0,
        memory: nav.deviceMemory || 0,
        screenW: 0, screenH: 0, dpr: 1, maxTexture: 0,
        touchOnly: false, mobile: false, reducedMotion: false, batterySaver: false,
    };
    try {
        const c = document.createElement('canvas');
        const gl = c.getContext('webgl2') || c.getContext('webgl');
        if (gl) {
            info.maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0;
            if (!info.renderer) {
                // Firefox names the chip in RENDERER; Chrome, Edge and Safari say
                // "WebKit WebGL" there and keep the name behind the extension
                let name = String(gl.getParameter(gl.RENDERER) || '');
                if (!name || /^webkit webgl$/i.test(name)) {
                    const ext = gl.getExtension('WEBGL_debug_renderer_info');
                    if (ext) name = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || name);
                }
                info.renderer = name;
            }
            const lose = gl.getExtension('WEBGL_lose_context');
            if (lose) lose.loseContext();
        }
    } catch (e) { /* no second context: the name from the start-up check is enough */ }
    try {
        info.screenW = Math.max(window.screen.width || 0, window.innerWidth || 0);
        info.screenH = Math.max(window.screen.height || 0, window.innerHeight || 0);
        info.dpr = window.devicePixelRatio || 1;
    } catch (e) { /* keep the zeros: the resolution rule is skipped */ }
    const ua = String(nav.userAgent || '');
    info.mobile = !!(nav.userAgentData && nav.userAgentData.mobile) || /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
    info.touchOnly = touchOnly({ coarse: media('(pointer: coarse)'), anyFine: media('(any-pointer: fine)'), maxTouchPoints: nav.maxTouchPoints || 0, userAgent: ua });
    info.reducedMotion = media('(prefers-reduced-motion: reduce)');
    return info;
}

export class AutoTune {
    constructor(settings) {
        this.settings = settings;
        if (!settings.manual || typeof settings.manual !== 'object') settings.manual = {};
        this.info = probe();
        const d = settings.device;
        // first start of a version that detects, or another graphics chip than last time
        this.firstRun = !d || d.v !== DEVICE_VERSION;
        this.changedDevice = !this.firstRun && d.raw !== this.info.renderer;
        // detected by name last time but never measured (the tab was hidden): measure now
        this.unmeasured = !this.firstRun && !this.changedDevice && !(d.ms > 0);
        this.pending = false;
        this.bench = null;
        this.benchTier = d ? d.tier : null;
        this.px = new Uint8Array(4);
        this.samples = new Float32Array(240);
        this.lowT = 0; this.sinceStep = STEP_PAUSE; this.playT = 0;
        this.win = new Float32Array(600); this.winN = 0; this.winT = 0; this.misses = 0; this.lastP99 = 0;
        this.game = null; this.ui = null;
        this.said = [];             // what the title screen was told (the test reads it)
        // the battery answers late; a low battery counts at the next detection
        try {
            if (navigator.getBattery) navigator.getBattery().then((b) => { this.info.batterySaver = !b.charging && b.level <= 0.2; }).catch(() => {});
        } catch (e) { /* not offered */ }
    }

    // Before the island is built: settings by the device's name. Frames are measured
    // once the island stands (start()).
    prepare() {
        if (this.unmeasured) this.pending = true;
        if (!this.firstRun && !this.changedDevice) return;
        if (this.firstRun) this.settings.manual = {};
        this.choose(0);
        this.pending = true;
    }

    // Decide and write the settings. ms: the measured frame time, 0 before measuring.
    choose(ms) {
        const s = this.settings;
        const b = baseTier(this.info);
        const from = ms > 0 && this.benchTier !== null ? this.benchTier : b.tier;
        const tier = ms > 0 ? refineTier(from, ms, s.fpsCap ?? 60) : b.tier;
        const want = settingsForTier(tier, this.info);
        for (const k of TUNED_KEYS) if (!s.manual[k]) s[k] = want[k];
        const chosen = {};
        for (const k of TUNED_KEYS) chosen[k] = s[k];
        s.device = {
            v: DEVICE_VERSION, raw: this.info.renderer, name: b.cls.name, kind: b.cls.kind, approx: b.cls.approx,
            cores: this.info.cores, memory: this.info.memory, base: b.tier, tier, ms: ms > 0 ? Math.round(ms * 10) / 10 : 0,
            why: b.why, chosen, stepped: null,
        };
        this.benchTier = tier;
        saveSettings(s);
        return s.device;
    }

    // Once the game exists.
    attach(game, ui) {
        this.game = game; this.ui = ui;
        game.tuner = this;
        ui.extras = this;
        this.applyEffects(game);
        ui.buildSettings();
        if (this.info.touchOnly) this.touchNote();
    }

    // First start: measure behind the title screen and say what was found.
    async start() {
        if (!this.pending) return;
        this.pending = false;
        const note = document.getElementById('titlenote');
        if (note) note.textContent = TUNING_TEXT;
        this.said.push(TUNING_TEXT);
        const ms = await this.measure();
        this.choose(ms);
        this.apply();
        this.said.push(describeDevice(this.settings.device));
        if (note) {
            note.textContent = describeDevice(this.settings.device) + ' Settings can change it.' +
                (this.game.needsRestart() ? ' Texture detail and edge smoothing follow after a restart (the button is in the settings).' : '');
        }
    }

    // The "Detect my device" button: forget the hand-made changes and start again.
    async detect() {
        if (this.bench || !this.game) return;
        this.settings.manual = {};
        const battery = this.info.batterySaver;
        this.info = probe();
        this.info.batterySaver = battery;
        this.choose(0);
        this.apply();
        this.status(TUNING_TEXT);
        const ms = await this.measure();
        this.choose(ms);
        this.apply();
    }

    apply() {
        this.lowT = 0;
        if (this.game) this.game.applySettings('all');
        if (this.ui) this.ui.buildSettings();
    }

    status(text) {
        const el = document.getElementById('devicetext');
        if (el) el.textContent = text;
    }

    // Time real frames: resolves with the median milliseconds a frame takes (0 if no
    // frames could be measured, for example in a hidden tab).
    measure() {
        return new Promise((resolve) => {
            const b = { n: 0, count: 0, start: performance.now(), first: 0, resolve, timer: 0, giveUp: () => this.finish() };
            // no frame at all for nine seconds (a hidden tab): give up, nothing measured
            b.timer = setTimeout(b.giveUp, 9000);
            this.bench = b;
        });
    }

    finish() {
        const b = this.bench;
        if (!b) return;
        this.bench = null;
        clearTimeout(b.timer);
        let ms = 0;
        if (b.count > 0) {
            const a = Array.from(this.samples.subarray(0, b.count)).sort((x, y) => x - y);
            ms = a[a.length >> 1];
        }
        b.resolve(ms);
    }

    // Called at the end of every frame (Game.measure). cpuMs: the frame's script time.
    tick(game, dt, cpuMs) {
        const b = this.bench;
        if (b) {
            // reading one pixel back waits for the graphics chip to finish the frame, so
            // the time is the frame's real cost and not the screen's refresh interval
            const t = performance.now();
            const gl = game.renderer.getContext();
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.px);
            const now = performance.now();
            const ms = cpuMs + (now - t);
            b.n++;
            clearTimeout(b.timer);
            b.timer = setTimeout(b.giveUp, 9000);
            // the first frames compile shaders and fill caches: not counted
            if (b.n > 2 && (now - b.start > 400 || b.n > 20)) {
                if (!b.count) b.first = now;
                if (b.count < this.samples.length) this.samples[b.count++] = ms;
                const enough = (b.count >= 3 && now - b.first >= 2500) || b.count >= this.samples.length
                    || (b.count >= 2 && ms > 200) || now - b.start > 20000;
                if (enough) this.finish();
            }
            return;
        }
        this.govern(game, dt);
    }

    // During play: one quality level down when the 1 % low frame time misses the limit
    // for a while (see WINDOW, MISS, MISSES), at most once in STEP_PAUSE seconds.
    govern(game, dt) {
        if (game.state !== 'playing') { this.playT = 0; this.winN = 0; this.winT = 0; return; }
        const s = game.settings;
        this.playT += dt;
        this.sinceStep += dt;
        if (this.playT < 4) return;                          // the first seconds of play settle
        const raw = Math.min(2, game.rawDt || dt);
        if (this.winN < this.win.length) this.win[this.winN++] = raw * 1000;
        this.winT += raw;
        if (this.winT < WINDOW || this.winN < 20) return;
        const a = Array.from(this.win.subarray(0, this.winN)).sort((x, y) => x - y);
        const p99 = a[Math.min(a.length - 1, Math.floor(a.length * 0.99))];
        this.lastP99 = p99;
        this.winN = 0; this.winT = 0;
        const goal = 1000 / (s.fpsCap > 0 ? Math.min(60, s.fpsCap) : 60);
        const minScale = Math.min(s.resScale, Math.max(0.45, s.resScale * 0.5));
        // (automatic resolution goes first: it is cheaper to lose pixels than a level)
        const atMin = !s.autoRes || game.resScale <= minScale + 0.011;
        if (p99 > goal * MISS && atMin) this.misses++; else this.misses = 0;
        this.lowT = this.misses * WINDOW;
        if (this.misses < MISSES || this.sinceStep < STEP_PAUSE || s.manual.quality) return;
        this.misses = 0; this.lowT = 0;
        this.stepDown(game);
    }

    stepDown(game) {
        const s = game.settings;
        const i = QUALITY_ORDER.indexOf(s.quality);
        const before = { quality: s.quality, resScale: s.resScale, shadows: s.shadows, drawDistance: s.drawDistance, traffic: s.traffic, people: s.people };
        let text = '';
        if (i > 0) {
            const q = QUALITY_ORDER[i - 1], p = QUALITY[q];
            s.quality = q;
            if (!s.manual.resScale) s.resScale = Math.min(s.resScale, p.resScale);
            if (!s.manual.shadows) s.shadows = s.shadows && p.shadows;
            if (!s.manual.drawDistance) s.drawDistance = Math.min(s.drawDistance, p.drawDistance);
            text = `Picture quality lowered to ${q === 'verylow' ? 'very low' : q} to keep the game smooth. Settings can undo it.`;
        } else if ((!s.manual.traffic && s.traffic > 0.5) || (!s.manual.people && s.people > 0.5)) {
            // already at Low: thin out the traffic and the people once
            if (!s.manual.traffic) s.traffic = Math.min(s.traffic, 0.5);
            if (!s.manual.people) s.people = Math.min(s.people, 0.5);
            text = 'Traffic and people thinned out to keep the game smooth. Settings can undo it.';
        } else return;
        this.sinceStep = 0;
        if (s.device) {
            if (!s.device.stepped) s.device.stepped = before;      // how it was before the first step
            s.device.stepped.to = s.quality;
        }
        saveSettings(s);
        this.apply();
        if (game.ui) game.ui.message(text, 7);
    }

    // The undo for stepDown: back to how it was before, and the quality stays (by hand).
    undoStep() {
        const s = this.settings, st = s.device && s.device.stepped;
        if (!st) return;
        for (const k of ['quality', 'resScale', 'shadows', 'drawDistance', 'traffic', 'people']) s[k] = st[k];
        s.device.stepped = null;
        s.manual.quality = true;
        saveSettings(s);
        this.apply();
    }

    // A setting was changed in the settings form.
    manual(key) {
        const m = this.settings.manual;
        if (key === 'all') for (const k of TUNED_KEYS) m[k] = true;
        else if (TUNED_KEYS.indexOf(key) >= 0) {
            m[key] = true;
            // choosing a quality sets these three with it
            if (key === 'quality') { m.resScale = true; m.shadows = true; m.drawDistance = true; }
        } else return;
        saveSettings(this.settings);
    }

    // "Effects": full, or reduced (half the rain streaks, hardly any camera shake).
    applyEffects(game) {
        const reduced = game.settings.effects === 'reduced';
        const base = RAIN_COUNT[game.quality.name] || 6000;
        if (game.world && game.world.rain) game.world.rain.count = reduced ? Math.round(base * 0.5) : base;
        if (game.rig) game.rig.shakeScale = reduced ? 0.3 : 1;
    }

    // ------------------------------------------------------------ the settings form
    // Called by UI.buildSettings after the quality row.
    deviceRows(form, row, select) {
        styleOnce();
        const s = this.settings;
        const wrap = document.createElement('div');
        wrap.className = 'devicerow';
        const text = document.createElement('div');
        text.id = 'devicetext';
        text.className = 'note';
        text.setAttribute('role', 'status');
        text.textContent = this.bench ? TUNING_TEXT : this.summary();
        const buttons = document.createElement('div');
        buttons.className = 'devicebuttons';
        const b = document.createElement('button');
        b.type = 'button'; b.id = 'btn-detect';
        b.textContent = 'Detect my device';
        b.addEventListener('click', () => { this.detect(); });
        buttons.appendChild(b);
        if (s.device && s.device.stepped) {
            const u = document.createElement('button');
            u.type = 'button'; u.id = 'btn-undostep';
            u.textContent = `Undo: back to ${s.device.stepped.quality}`;
            u.addEventListener('click', () => this.undoStep());
            buttons.appendChild(u);
        }
        wrap.appendChild(buttons); wrap.appendChild(text);
        row('This device', wrap);
        row('Effects', select('effects', ['full', 'reduced'], ['Full', 'Reduced: half the rain, hardly any camera shake']));
    }

    summary() {
        const s = this.settings, d = s.device;
        if (!d) return 'Not detected yet.';
        let t = describeDevice(d);
        const by = TUNED_KEYS.filter((k) => s.manual[k]);
        if (by.length) t += ` Changed by hand since and left alone: ${by.map((k) => HAND[k] || k).join(', ')}.`;
        if (d.stepped) t += ` Lowered during play from ${d.stepped.quality} to ${d.stepped.to} because the slowest 1 % of the frames stayed over ${MISS} times the frame-rate limit's frame time.`;
        return t;
    }

    // A device with only a touch screen: say what is needed, until a key or a pad shows up.
    touchNote() {
        styleOnce();
        const after = document.getElementById('titlenote');
        if (!after || document.getElementById('touchnote')) return;
        const el = document.createElement('div');
        el.id = 'touchnote';
        el.className = 'small';
        el.textContent = 'This device has only a touch screen. SBS - Sandbox Simulator is played with a keyboard and mouse or a gamepad and has no touch controls yet: connect a keyboard or a controller to play.';
        after.parentNode.insertBefore(el, after.nextSibling);
        const gone = () => { el.remove(); window.removeEventListener('keydown', gone); window.removeEventListener('gamepadconnected', gone); };
        window.addEventListener('keydown', gone);
        window.addEventListener('gamepadconnected', gone);
    }
}

const HAND = { quality: 'picture quality', resScale: 'resolution scale', shadows: 'shadows', drawDistance: 'draw distance', traffic: 'traffic', people: 'people', effects: 'effects', autoRes: 'automatic resolution' };

let styled = false;
function styleOnce() {
    if (styled) return;
    styled = true;
    const st = document.createElement('style');
    // (the device row and its buttons take the shared look of style.css)
    st.textContent = '#touchnote{margin-top:0.7rem;color:#fff;background:rgba(13,11,44,0.88);border:1px solid var(--yellow);border-radius:0.45rem;padding:0.5rem 0.8rem;max-width:36rem;opacity:1}';
    document.head.appendChild(st);
}
