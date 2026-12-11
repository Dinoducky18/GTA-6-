// Automatic settings. On the first start (and from "Detect my device" in the settings)
// the game works out what it is running on, chooses settings by the device's name, then
// measures real frames of the city and corrects the choice: the measurement decides, the
// name is only the first guess. During play it keeps watching and holds the frame rate
// the player chose by its 1 % low (govern() below): what it lowers, in which order, and
// when it goes back up.
//
// A setting the player changes by hand is marked in settings.manual and is left alone
// from then on; "Detect my device" clears the marks. core/device.js holds the rules and
// needs no browser; this file is the browser half.

import { baseTier, refineTier, settingsForTier, describeDevice, touchOnly, tierCeiling, DEVICE_VERSION, TUNED_KEYS, QUALITY_ORDER } from './device.js';
import { QUALITY, PASSES, UPSCALE_SHARE, saveSettings, qualityOf, MINI_FORCED, MINI_FORCED_MODERN, MINI_MODERN_ON } from './settings.js';
import { CANDIDATES, PICK_VERSION, settingsOf as pickSettings, describe as pickDescribe, laptopPreset, drawnSize, runPick as pickRun } from './bestpick.js';
import { MINI } from './edition.js';
import { FloorGovernor, FLOOR_FPS, STEPS, floorMode, floorTarget } from './floor.js';

const TUNING_TEXT = 'Tuning the game for your device...';
const RAIN_COUNT = { verylow: 1500, low: 2500, medium: 5000, high: 8000, ultra: 12000 };
// Holding the frame rate in play. Every WINDOW seconds two numbers are taken of the frames
// of that window: the 1 % low (the 99th percentile of the frame intervals) and how busy
// the main thread was (the 95th and 99th percentile of the time a frame's own work took).
// - A window MISSES when the 1 % low is under the target: the 99th percentile is over the
//   longest an on-time frame stays on screen at this pace plus 0.6 of a refresh (60 on a
//   60 Hz screen: 26.7 ms, a frame that took two refreshes; with no measured screen, MISS
//   times the target's frame time), or when the main thread alone fills 85 % of the
//   frame (TIGHT: the 1 % low is about to fall). MISSES windows in a row and something
//   gives, at most once in STEP_PAUSE seconds:
//     automatic resolution first (game.measure: it has to be at its floor);
//     then, with the frame rate on Automatic, the next lower even rate (60 to 30);
//     then the picture quality, one level; at the lowest, traffic and people thinned once.
// - A window has room when no frame was late and the main thread's slowest 1 % of frames
//   used under ROOM of the frame (a quality level up makes every frame dearer) or, for
//   the frame rate, under ROOM_RATE of the shorter frame the higher rate has (the same
//   work has to fit in it). After `hold` seconds of that (HOLD at first)
//   the last thing given is taken back: a quality level, then the frame rate. The main
//   thread's time cannot see the graphics chip's, so a step up that does not hold (a
//   step down within FAIL seconds of it) doubles the wait before the next try, to HOLD_MAX.
// One good window resets the count of missed ones and the other way round.
const WINDOW = 5, MISS = 1.6, MISSES = 3, STEP_PAUSE = 10, TIGHT = 0.85, ROOM = 0.5, ROOM_RATE = 0.7, HOLD = 45, HOLD_MAX = 900, FAIL = 40;

const media = (q) => { try { return !!(window.matchMedia && window.matchMedia(q).matches); } catch (e) { return false; } };

// The build whose frame-floor steps are kept between sessions (see attach).
export const FLOOR_EPOCH = 21;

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
        this.cpuSamples = new Float32Array(240);         // (round 25) the frame's own script time, beside each sample
        this.lastStats = null;                           // (round 25) the last measurement: { ms, p95, cpu, n }
        this.lowT = 0; this.sinceStep = STEP_PAUSE; this.playT = 0;
        this.win = new Float32Array(600); this.winN = 0; this.winT = 0; this.misses = 0; this.lastP99 = 0;
        this.busy = new Float32Array(600); this.busyN = 0; this.lastBusy = 0;
        this.goodT = 0; this.hold = HOLD; this.sinceUp = 1e9;
        // the fast half: the 30 fps floor (core/floor.js), watching the last 2.5 s of frames
        this.floor = new FloorGovernor({ apply: (level, knobs, why) => this.onFloor(level, knobs, why),
            // (round 20) dynamic resolution (core/dynres.js): room left to lower the picture's size, and back at the top
            resRoom: () => { const g = this.game; return !!(g && g.dynRes && g.dynRes.hasRoom()); },
            resTop: () => { const g = this.game; return !g || !g.dynRes || g.dynRes.atTop(); }, cause: (ms) => { const g = this.game; return g && g.hitchCause ? g.hitchCause(ms) : ''; }, dropBoost: () => { const g = this.game; if (g && g.setBoost) { g.setBoost(1, 'floor'); const B = g.boostState; if (B) { if (g.realTime - B.raisedAt < 90) { B.ceiling = Math.max(1, B.max - 0.05); B.hold = Math.min(900, B.hold * 2); B.drops++; } B.goodFor = 0; } } } });
        this.floor.configure(floorMode(settings), floorTarget(settings), settings.quality === 'high' || settings.quality === 'ultra' || settings.quality === 'hd');
        this.floorOn = true;           // (a test that wants the tuner on and the floor off sets this false)
        this.gpuSeen = -1;             // the chip timer's sample count last passed to the floor
        this.floorRun = false; this.floorT = 0; this.floorFrames = 0;
        this.toldLowered = false;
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
        // (PERF r12: a measurement may lift the tier, never past what the device is allowed: no Ultra on a weak machine)
        const ceiling = tierCeiling(this.info, b.cls);
        const tier = Math.min(ceiling, ms > 0 ? refineTier(from, ms, s.fpsCap > 0 ? s.fpsCap : 60) : b.tier);
        const want = settingsForTier(tier, this.info);
        // (the HD edition, desktop app: its own HD level, only on a strong machine: a graphics card of the top two tiers
        // (dedicated, or an Intel Arc), and 16 GB of memory or more as the app reports it (the browser's own figure stops at 8))
        if (hdEligible(this.info, b.cls, tier) && (want.quality === 'ultra' || want.quality === 'high')) want.quality = 'hd';
        // (the Mini edition: its own very low settings whatever the device: core/settings.js MINI_FORCED)
        if (MINI) { const F = MINI_MODERN_ON ? MINI_FORCED_MODERN : MINI_FORCED; for (const k of TUNED_KEYS) if (k in F) want[k] = F[k]; }
        for (const k of TUNED_KEYS) if (!s.manual[k]) s[k] = want[k];
        const chosen = {};
        for (const k of TUNED_KEYS) chosen[k] = s[k];
        s.device = {
            v: DEVICE_VERSION, raw: this.info.renderer, name: b.cls.name, kind: b.cls.kind, approx: b.cls.approx,
            cores: this.info.cores, memory: this.info.memory, base: b.tier, tier, ms: ms > 0 ? Math.round(ms * 10) / 10 : 0,
            why: b.why, chosen, stepped: null, ceiling,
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
        // the floor's state from the last session, on the same device only (a new device starts from nothing)
        const d = this.settings.device;
        // (round 21: the steps kept from before were taken while the ground, the roads and the walls were not drawn at
        // all on Windows, render/gllimits.js, and the chip reported an error for each of them every frame: they say
        // nothing about this build, and are not carried over, once)
        if (d && d.floorEpoch !== FLOOR_EPOCH) { if (d.floor) d.floor = null; d.floorEpoch = FLOOR_EPOCH; saveSettings(this.settings); }
        if (d && d.floor && !this.firstRun && !this.changedDevice && this.floor.load(d.floor)) game.applyFloor(this.floor.knobs, this.floor.level);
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
        const at = this.settings, refCand = { quality: at.quality, upscaling: at.upscaling === 'auto' || at.upscaling === 'sharp' ? 'auto' : at.upscaling, res: at.resScale };
        this.choose(ms);
        this.apply();
        // (round 25) a first start goes on to pick the best settings for this computer (core/bestpick.js), from the
        // measurement just made: the level, the upscaling and the frame cap that hold a steady rate; one or two more
        // short measurements check the choice. Not in the Mini edition (its settings are fixed).
        let picked = '';
        if (this.firstRun && !MINI && ms > 0) { const r = await this.pickBest({ ref: this.lastStats, refCand, quiet: true }); if (r) picked = ' ' + r.text; }
        this.said.push(describeDevice(this.settings.device) + picked);
        if (note) {
            note.textContent = describeDevice(this.settings.device) + picked + ' Settings can change it.' +
                (this.game.needsRestart() ? ' Texture detail and edge smoothing follow after a restart (the button is in the settings).' : '') + this.lightNote();
        }
    }

    // The "Detect my device" button: forget the hand-made changes and start again.
    async detect() {
        if (this.bench || !this.game) return;
        this.settings.manual = {};
        this.floor.load({ level: 0 });
        if (this.game) this.game.applyFloor(this.floor.knobs, 0);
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

    // PERF r12: the "Recommended" button. Every tuned setting back to what this device is
    // recommended, at once, from the measurement already made (no new measurement: that is
    // "Detect my device"). The marks of hand-made changes are cleared for those settings
    // only, since the player asked for this; the frame floor goes back to Gentle and its
    // steps are given back. Returns what was chosen.
    recommend() {
        const s = this.settings, d = s.device;
        for (const k of TUNED_KEYS) delete s.manual[k];
        s.frameFloor = 'gentle';
        this.floor.load({ level: 0 });
        if (this.game) this.game.applyFloor(this.floor.knobs, 0);
        if (d) { d.stepped = null; d.rung = 0; }
        const r = this.choose(d && d.ms > 0 ? d.ms : 0);
        this.apply();
        if (this.game && this.game.ui) this.game.ui.message('Recommended settings for this device applied.', 4);
        return r;
    }

    // (round 21, the owner's request) "Max quality, locked 30": the highest quality level this edition has, everything
    // on, held as it is: the frame floor off (nothing is taken away), the frame rate capped at an even 30, and dynamic
    // resolution on, so that a heavy scene costs a little sharpness for a moment and not frames. The settings are marked
    // as chosen by hand, so the automatic tuning leaves them alone.
    maxLocked() {
        const s = this.settings, top = QUALITY.hd ? 'hd' : 'ultra', p = QUALITY[top];
        Object.assign(s, { quality: top, resScale: p.resScale, shadows: true, drawDistance: p.drawDistance, traffic: 1, people: 1, effects: 'full', frameFloor: 'off', fpsCap: 30, dynRes: 'on' });
        if (!s.manual || typeof s.manual !== 'object') s.manual = {};
        for (const k of TUNED_KEYS) s.manual[k] = true;
        this.floor.configure(floorMode(s), floorTarget(s), true);        // (off: it takes nothing from now on)
        this.floor.load({ level: 0 });
        if (this.game) this.game.applyFloor(this.floor.knobs, 0);
        if (s.device) { s.device.stepped = null; s.device.floor = null; }
        saveSettings(s);
        if (this.game && this.game.ui) {
            this.game.ui.changed('all');
            this.game.ui.buildSettings();
            this.game.ui.message('Max quality, locked at 30 frames a second. Some of it applies after a restart of the game.', 6);
        }
    }

    // (round 25) "Pick the best settings for this computer" (and the first start): a short, quiet benchmark. The chip's name
    // gives the first guess and the highest level allowed; real frames are measured; core/bestpick.js chooses the level,
    // the upscaling and the frame cap that hold the highest steady rate (60, else the screen's even rate near 45, else near
    // 30); the choice is applied and measured again, and a choice that misses its frame time is dropped for the next one
    // down (up to MAX_VERIFY measurements). The hand-made marks of the settings it writes are cleared (the player asked);
    // what was chosen and why is said in plain words, in Settings and in game.settings.picked. Resolves with
    // { text, settings, steps } (null when nothing could be measured, e.g. in a hidden tab).
    async pickBest(o = {}) {
        if (this.bench || this.picking || !this.game || MINI) return null;
        this.picking = true;
        const s = this.settings, game = this.game;
        try {
            const battery = this.info.batterySaver;
            this.info = probe(); this.info.batterySaver = battery;
            const b = baseTier(this.info), ceiling = tierCeiling(this.info, b.cls), tier = Math.min(ceiling, b.tier);
            const tables = { QUALITY, PASSES, UPSCALE_SHARE };
            const screen = { w: window.innerWidth || 1280, h: window.innerHeight || 720, dpr: window.devicePixelRatio || 1 };
            const P = game.pacing, ladder = P && P.measured ? P.ladder() : null;
            const hd = hdEligible(this.info, b.cls, tier);
            const allowed = CANDIDATES.filter((c) => QUALITY[c.quality] && (c.quality !== 'hd' || hd));
            const cur = { quality: s.quality, upscaling: s.upscaling === 'auto' || s.upscaling === 'sharp' ? 'auto' : s.upscaling, res: s.resScale };
            if (!o.quiet) this.status('Measuring this computer: a few seconds...');
            // the first measurement: the one just made (the first start), or one at the name's guess
            let ref = o.ref && o.ref.ms > 0 ? { cand: o.refCand || cur, ...o.ref } : null;
            if (!ref) {
                s.manual = {};
                this.choose(0); this.apply();
                const st = await this.measureSettled();
                if (!st) { this.status(this.summary()); return null; }
                ref = { cand: { quality: s.quality, upscaling: s.upscaling === 'auto' || s.upscaling === 'sharp' ? 'auto' : s.upscaling, res: s.resScale }, ...st };
            }
            // the choice, applied and measured; a miss is dropped for the next one down (core/bestpick.js runPick)
            const pick = await pickRun({ ref, screen, tables, tier, ceiling, hd, ladder, allowed }, async (p, noMeasure) => {
                this.applyPick(p, tables);
                return noMeasure ? null : this.measureSettled();
            });
            if (!pick) { this.status(this.summary()); return null; }
            const measured = pick.measured, steps = pick.steps;
            let text = pickDescribe(pick, screen, tables, b.cls.name);
            if (pick.unchecked) text += ' The last step down was not measured again.';
            const d = drawnSize(pick.cand, screen, tables);
            s.picked = { v: PICK_VERSION, at: Date.now(), quality: pick.cand.quality, upscaling: pick.cand.upscaling, fps: pick.target, rate: Math.round(pick.rate), drawn: `${d.w}x${d.h}`, text,
                measuredMs: measured ? +measured.p95.toFixed(1) : -1, steps: steps.map((x) => `${x.cand.quality}/${x.cand.upscaling} at ${Math.round(1000 / x.budget)}: ${x.p95.toFixed(1)} ms`) };
            // (the device stays measured: the first measurement is kept with it, so a reload does not measure again)
            if (s.device) { const chosen = {}; for (const k of TUNED_KEYS) chosen[k] = s[k]; s.device.chosen = chosen; if (!(s.device.ms > 0)) s.device.ms = Math.round(ref.ms * 10) / 10; }
            saveSettings(s);
            this.apply();
            this.status(text);
            if (!o.quiet && game.ui) game.ui.message('Best settings for this computer chosen: see Settings, This device.', 5);
            return { text, settings: pickSettings(pick, tables), steps, pick };
        } finally { this.picking = false; }
    }
    // a choice of the picker written into the settings and applied (marked as chosen, not by hand)
    applyPick(pick, tables) {
        const s = this.settings, w = pickSettings(pick, tables);
        Object.assign(s, w);
        s.preset = ''; s.outputRes = 'auto'; s.supersample = 1;
        if (!s.manual || typeof s.manual !== 'object') s.manual = {};
        for (const k of TUNED_KEYS) delete s.manual[k];
        if (s.device) { s.device.rung = 0; s.device.stepped = null; }
        this.floor.configure(floorMode(s), floorTarget(s), s.quality === 'high' || s.quality === 'ultra' || s.quality === 'hd');
        this.floor.load({ level: 0 });
        if (this.game) { this.game.applyFloor(this.floor.knobs, 0); if (this.game.dynRes) this.game.dynRes.reset(); }
        this.apply();
    }
    // a measurement after a change: a few frames to settle (programs, the resize), then measure(); null when nothing was measured
    async measureSettled() {
        await new Promise((r) => { let n = 0; const f = () => (++n >= 6 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); setTimeout(r, 1500); });
        const ms = await this.measure();
        return ms > 0 && this.lastStats ? { ...this.lastStats } : null;
    }

    // (round 25) Settings, "Laptop: 1440p at 45" (core/bestpick.js laptopPreset): for modern integrated graphics on a
    // high-density laptop screen. Marked as chosen by hand, so the automatic tuning leaves it; a change of quality by
    // hand ends it (its trims, core/settings.js LAPTOP_TRIM, then stop).
    laptop() {
        const s = this.settings, w = laptopPreset(!!QUALITY.hd);
        Object.assign(s, w);
        if (!s.manual || typeof s.manual !== 'object') s.manual = {};
        for (const k of ['quality', 'resScale', 'shadows', 'drawDistance', 'autoRes']) s.manual[k] = true;
        s.resScale = QUALITY[s.quality].resScale; s.shadows = true; s.drawDistance = QUALITY[s.quality].drawDistance;
        if (s.device) { s.device.rung = 0; s.device.stepped = null; }
        this.floor.configure(floorMode(s), floorTarget(s), true);
        this.floor.load({ level: 0 });
        if (this.game) { this.game.applyFloor(this.floor.knobs, 0); if (this.game.dynRes) this.game.dynRes.reset(); }
        saveSettings(s);
        this.apply();
        if (this.game) {
            this.game.resize && this.game.resize();
            if (this.game.ui) this.game.ui.message(`Laptop: 1440p at 45 - ${s.quality === 'hd' ? 'HD' : 'Ultra'} look, Temporal HQ upscaling, 45 frames a second.${this.game.needsRestart() ? ' Some of it applies after a restart of the game.' : ''}`, 6);
        }
        return s;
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
            // (round 25) the slowest 5 % and the script's median as well, for the picker (core/bestpick.js)
            const c = Array.from(this.cpuSamples.subarray(0, b.count)).sort((x, y) => x - y);
            this.lastStats = { ms, p95: a[Math.min(a.length - 1, Math.floor(a.length * 0.95))], cpu: c[c.length >> 1], n: b.count };
        } else this.lastStats = null;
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
                if (b.count < this.samples.length) { this.cpuSamples[b.count] = cpuMs; this.samples[b.count++] = ms; }
                const enough = (b.count >= 3 && now - b.first >= 2500) || b.count >= this.samples.length
                    || (b.count >= 2 && ms > 200) || now - b.start > 20000;
                if (enough) this.finish();
            }
            return;
        }
        if (this.floorOn) this.floorTick(game, dt, cpuMs);
        this.govern(game, dt, cpuMs);
    }

    // The floor sees every frame of play (and none of a pause, a shop or the title screen: the first
    // 2 s after each are not looked at, they settle). Nothing here allocates.
    floorTick(game, dt, cpuMs) {
        const F = this.floor;
        if (game.state !== 'playing') { this.floorRun = false; return; }
        if (!this.floorRun) { this.floorRun = true; this.floorT = 0; F.reset(); }
        this.floorT += dt;
        if (this.floorT < 1.5) return;
        const P = game.pacing, s = this.settings;
        // (the mode and target from Settings, "Frame floor"; switching to Off gives everything back)
        F.configure(floorMode(s), floorTarget(s), s.quality === 'high' || s.quality === 'ultra' || s.quality === 'hd');
        if (P && P.measured && (this.floorFrames & 63) === 0) F.setPeriod(P.period);
        if ((this.floorFrames++ & 63) === 0) F.capped = this.goalFps(game) <= F.target + 1;
        // the graphics chip's time (render/gputime.js): a new result only, -1 when there is none; game.fakeGpuMs
        // (a number) stands in for it in a browser test (software drawing has no timer)
        let gpu = -1;
        if (typeof game.fakeGpuMs === 'number' && game.fakeGpuMs >= 0) gpu = game.fakeGpuMs;
        else {
            const gt = game.post && game.post.pipeline && game.post.pipeline.gpuT;
            if (gt && gt.ok && gt.n > 0 && gt.samples !== this.gpuSeen) { this.gpuSeen = gt.samples; gpu = gt.ring[(gt.at + gt.ring.length - 1) % gt.ring.length]; }
        }
        F.push(Math.min(2, game.rawDt || dt) * 1000, cpuMs, gpu);
    }

    // The graphics chip's slowest 5 % of frames, ms (-1: not measured): render/gputime.js, or game.fakeGpuMs in a test.
    gpuP95(game) {
        if (typeof game.fakeGpuMs === 'number' && game.fakeGpuMs >= 0) return game.fakeGpuMs;
        const gt = game.post && game.post.pipeline && game.post.pipeline.gpuT, gs = gt && gt.ok && gt.n >= 40 ? gt.stats() : null;
        return gs ? gs.p95 : -1;
    }

    // The floor moved: tell the game, keep it with the settings, say so once.
    onFloor(level, knobs, why) {
        const game = this.game, s = this.settings;
        if (!game) return;
        game.applyFloor(knobs, level);
        if (s.device) s.device.floor = this.floor.save();
        saveSettings(s);
        // (on Automatic the frame rate goes to an even 30 with the first step: a slow frame then
        // takes its two refreshes and the picture is not drawn at two paces)
        if (level > 0 && s.fpsCap === 'auto' && s.device && !(s.device.rung > 0)) { const pc = this.pace(game); if (pc.ladder.length > 1) { s.device.rung = 1; saveSettings(s); } }
        if (this.ui) this.ui.buildSettings();
        if (game.ui && why !== 'room') {
            if (!this.toldLowered) { this.toldLowered = true; game.ui.message('Keeping the frame rate steady: picture quality lowered', 6); }
        } else if (game.ui && level === 0) game.ui.message('Room to spare: picture quality back to what the settings say.', 5);
    }

    // The frame rate aimed at now: { cap: what the pacing is asked for (0: every refresh),
    // fps: the rate that comes to on this screen, auto, rung, ladder }.
    pace(game) {
        const s = this.settings, P = game && game.pacing, c = s.fpsCap;
        if (c === 'auto') {
            const ladder = P ? P.ladder() : [{ target: 60, rate: 60, n: 1 }];
            const rung = Math.max(0, Math.min(ladder.length - 1, (s.device && s.device.rung) | 0));
            return { cap: ladder[rung].target, fps: ladder[rung].rate, auto: true, rung, ladder };
        }
        if (c > 0) { const p = P ? P.plan(c) : null; return { cap: c, fps: p && p.even ? p.rate : c, auto: false, rung: 0, ladder: null }; }
        return { cap: 0, fps: 60, auto: false, rung: 0, ladder: null };
    }
    cap(game) { return this.pace(game).cap; }
    goalFps(game) { return this.pace(game).fps; }

    // What the settings say under "Frame rate": the screen, and what the choice comes to on it.
    paceText(game) {
        const P = game && game.pacing;
        const F = this.floor, floor = F && F.mode === 'off' ? ' The frame floor is off: picture quality is never lowered to hold the slowest frames.' : ` The slowest 1 % of the frames is kept at ${F ? F.target : FLOOR_FPS} a second or better whatever is chosen here: if it falls under, picture quality is lowered step by step until it holds (and given back when there is room; Frame floor below says how).`;
        return this.paceBase(game) + floor;
    }
    paceBase(game) {
        const P = game && game.pacing;
        if (!P || !P.measured) return 'Automatic takes the highest even rate this device holds (60, 45 or 30 a second, as the screen allows) and goes back up when there is room.';
        const hz = Math.round(P.refreshHz), s = this.settings, pc = this.pace(game);
        let t = `This screen shows ${hz} pictures a second. `;
        if (s.fpsCap === 'auto') {
            t += `Automatic: ${pc.ladder.map((r) => Math.round(r.rate)).join(', then ')} a second, the highest this device holds; now ${Math.round(pc.fps)}.`;
        } else if (s.fpsCap > 0) {
            const p = P.plan(s.fpsCap);
            t += p.even ? (Math.abs(p.rate - s.fpsCap) > 1 ? `${s.fpsCap} comes to ${Math.round(p.rate)} a second on it (${p.n === 1 ? 'every picture' : `every ${p.n === 2 ? '2nd' : p.n === 3 ? '3rd' : p.n + 'th'} picture`}), evenly.` : `${s.fpsCap} a second is even on it.`)
                : `${s.fpsCap} a second cannot be even on it (frames take turns of one and two pictures): ${P.ladder().map((r) => Math.round(r.rate)).join(' or ')} look smoother.`;
        } else t += 'Unlimited draws every one of them.';
        return t;
    }

    // During play: hold the frame rate by its 1 % low (see WINDOW and the rules above it).
    govern(game, dt, cpuMs = -1) {
        if (game.state !== 'playing') { this.playT = 0; this.winN = 0; this.winT = 0; this.busyN = 0; return; }
        const s = game.settings;
        this.playT += dt;
        this.sinceStep += dt; this.sinceUp += dt;
        if (this.playT < 4) return;                          // the first seconds of play settle
        const raw = Math.min(2, game.rawDt || dt);
        if (this.winN < this.win.length) this.win[this.winN++] = raw * 1000;
        if (cpuMs >= 0 && this.busyN < this.busy.length) this.busy[this.busyN++] = cpuMs;
        this.winT += raw;
        if (this.winT < WINDOW || this.winN < 20) return;
        const a = Array.from(this.win.subarray(0, this.winN)).sort((x, y) => x - y);
        const p99 = a[Math.min(a.length - 1, Math.floor(a.length * 0.99))];
        const b = Array.from(this.busy.subarray(0, this.busyN)).sort((x, y) => x - y);
        const hasBusy = b.length >= 20;
        const b95 = hasBusy ? b[Math.floor(b.length * 0.95)] : 0, b99 = hasBusy ? b[Math.min(b.length - 1, Math.floor(b.length * 0.99))] : 0;
        this.lastP99 = p99; this.lastBusy = b95;
        const secs = this.winT;
        this.winN = 0; this.winT = 0; this.busyN = 0;
        const pc = this.pace(game), P = game.pacing;
        const goal = 1000 / pc.fps;
        // late: on screen for over half a refresh longer than an on-time frame at this pace
        const late = pc.cap > 0 && P && P.measured ? P.plan(pc.cap).worst + 0.6 * P.period : goal * MISS;
        const minScale = Math.min(s.resScale, Math.max(0.45, s.resScale * 0.5));
        // (automatic resolution goes first: it is cheaper to lose pixels than a level)
        const atMin = !s.autoRes || game.resScale <= minScale + 0.011;
        const missed = p99 > late, tight = hasBusy && b95 > goal * TIGHT;
        // (just after a step up one missed window is enough: a try that fails is over in five seconds)
        const trial = this.sinceUp < FAIL;
        if ((missed || tight) && atMin) this.misses += trial ? MISSES : 1; else this.misses = 0;
        this.lowT = this.misses * WINDOW;
        // room for the step up that would come next: its frame is the one to fit in
        const up = this.nextUp(game, pc);
        const roomy = !missed && hasBusy && up && b99 < (up.rung ? 1000 / pc.ladder[pc.rung - 1].rate * ROOM_RATE : goal * ROOM);
        this.goodT = roomy ? this.goodT + secs : 0;
        if (this.misses >= MISSES && this.sinceStep >= (trial ? WINDOW - 1 : STEP_PAUSE)) {
            this.misses = 0; this.lowT = 0; this.goodT = 0;
            // (a step up that did not hold: wait twice as long before the next try)
            if (this.sinceUp < FAIL) this.hold = Math.min(HOLD_MAX, this.hold * 2);
            this.stepDown(game, pc);
        } else if (up && this.goodT >= this.hold && this.sinceStep >= STEP_PAUSE) {
            this.goodT = 0;
            this.stepUp(game, pc, up);
        }
    }

    stepDown(game, pc = this.pace(game)) {
        const s = game.settings;
        // the frame rate on Automatic: the next lower even rate first (the picture stays as it is)
        if (pc.auto && pc.rung < pc.ladder.length - 1) {
            if (!s.device) s.device = {};
            s.device.rung = pc.rung + 1;
            this.sinceStep = 0;
            saveSettings(s);
            if (this.ui) this.ui.buildSettings();
            if (game.ui) game.ui.message(`Frame rate set to an even ${Math.round(pc.ladder[pc.rung + 1].rate)} a second to keep the game smooth. Settings can change it.`, 7);
            return;
        }
        if (s.manual.quality) return;
        // (the frame floor Off: the picture is never lowered; and a quality level down cannot help frames that are
        // late on the main thread while the graphics chip's measured time is well inside the frame)
        // (Gentle: only once the floor has nothing left that could help; Strict: as before)
        const F = this.floor;
        if (F && (F.mode === 'off' || (F.mode === 'gentle' && !F.exhausted))) return;
        { const g95 = this.gpuP95(game); if (g95 >= 0 && g95 < (1000 / pc.fps) * 0.6) return; }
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

    // What a step up would take back: { quality } (one level, or the thinning), { rung }
    // (the frame rate, on Automatic), or null when nothing was given.
    nextUp(game, pc = this.pace(game)) {
        const s = game.settings, st = s.device && s.device.stepped;
        if (st && !s.manual.quality) {
            const i = QUALITY_ORDER.indexOf(s.quality), j = QUALITY_ORDER.indexOf(st.quality);
            if (i >= 0 && i < j) {
                // (a level whose shader programs this game was not started with waits for a restart)
                const q = QUALITY_ORDER[i + 1];
                let needs = false;
                try { needs = !!(game.post && game.post.needsPrograms && game.post.needsPrograms(qualityOf({ ...s, quality: q, shadows: s.manual.shadows ? s.shadows : q === st.quality ? st.shadows : st.shadows && QUALITY[q].shadows }))); } catch (e) { needs = true; }
                if (!needs) return { quality: q };
            } else if (i === j && (s.traffic < st.traffic || s.people < st.people)) return { quality: s.quality, thin: true };
        }
        if (pc.auto && pc.rung > 0) return { rung: true };
        return null;
    }

    stepUp(game, pc, up) {
        const s = game.settings, st = s.device && s.device.stepped;
        this.sinceStep = 0; this.sinceUp = 0;
        if (up.rung) {
            s.device.rung = pc.rung - 1;
            saveSettings(s);
            if (this.ui) this.ui.buildSettings();
            if (game.ui) game.ui.message(`Room to spare: frame rate back to ${Math.round(pc.ladder[pc.rung - 1].rate)} a second.`, 5);
            return;
        }
        const last = up.thin || up.quality === st.quality;
        if (up.thin) { s.traffic = st.traffic; s.people = st.people; } else {
            const p = QUALITY[up.quality];
            s.quality = up.quality;
            // back to how it was before the first step, or to this level's own figures on the way there
            if (!s.manual.resScale) s.resScale = last ? st.resScale : Math.min(st.resScale, p.resScale);
            if (!s.manual.shadows) s.shadows = last ? st.shadows : st.shadows && p.shadows;
            if (!s.manual.drawDistance) s.drawDistance = last ? st.drawDistance : Math.min(st.drawDistance, p.drawDistance);
            if (last) { s.traffic = st.traffic; s.people = st.people; }
        }
        if (last && s.traffic >= st.traffic && s.people >= st.people) s.device.stepped = null; else st.to = s.quality;
        saveSettings(s);
        this.apply();
        if (game.ui) game.ui.message(up.thin ? 'Room to spare: traffic and people back to full.' : `Room to spare: picture quality back to ${s.quality === 'verylow' ? 'very low' : s.quality}.`, 5);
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
            if (key === 'quality') { m.resScale = true; m.shadows = true; m.drawDistance = true; this.settings.preset = ''; }
        } else return;
        saveSettings(this.settings);
    }

    // "Effects": full, or reduced (half the rain streaks, hardly any camera shake).
    applyEffects(game) {
        const reduced = (game.eff || game.settings).effects === 'reduced';
        const base = (RAIN_COUNT[game.quality.name] || 6000) * (game.floorK ? game.floorK.weather : 1);
        if (game.world && game.world.rain) game.world.rain.count = reduced ? Math.round(base * 0.5) : Math.round(base);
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
        text.textContent = this.bench || this.picking ? TUNING_TEXT : this.summary();
        const buttons = document.createElement('div');
        buttons.className = 'devicebuttons';
        const b = document.createElement('button');
        b.type = 'button'; b.id = 'btn-detect';
        b.textContent = 'Detect my device';
        b.addEventListener('click', () => { this.detect(); });
        buttons.appendChild(b);
        // (PERF r12) the recommended settings at once, from the measurement already made
        const rb = document.createElement('button');
        rb.type = 'button'; rb.id = 'btn-recommended';
        rb.textContent = 'Recommended';
        rb.title = 'Picture quality, resolution, shadows, draw distance, traffic and people back to what suits this device';
        rb.addEventListener('click', () => { if (!this.bench) this.recommend(); });
        buttons.appendChild(rb);
        // (round 21) everything at its highest, held at an even 30 frames a second
        const mb = document.createElement('button');
        mb.type = 'button'; mb.id = 'btn-maxlocked';
        mb.textContent = 'Max quality, locked 30';
        mb.title = 'The highest picture quality with everything on, 30 frames a second, nothing lowered automatically; only the picture size gives a little in heavy scenes';
        mb.addEventListener('click', () => { if (!this.bench) this.maxLocked(); });
        buttons.appendChild(mb);
        // (round 25) a short benchmark that picks the level, upscaling and frame cap (core/bestpick.js), and the laptop preset
        const pb = document.createElement('button');
        pb.type = 'button'; pb.id = 'btn-pickbest';
        pb.textContent = 'Pick the best settings for this computer';
        pb.title = 'A few seconds of measuring: the best picture that holds a steady 60 frames a second, or 45 or 30 where 60 cannot be held';
        pb.addEventListener('click', () => { if (!this.bench && !this.picking) this.pickBest(); });
        buttons.appendChild(pb);
        const lb = document.createElement('button');
        lb.type = 'button'; lb.id = 'btn-laptop1440';
        lb.textContent = 'Laptop: 1440p at 45';
        lb.title = 'For modern integrated graphics (Intel Arc 140V, Radeon 890M) on a sharp laptop screen: 1440p output, the Ultra look, Temporal HQ upscaling, dynamic resolution and a 45 frame cap';
        lb.addEventListener('click', () => { if (!this.bench && !this.picking) this.laptop(); });
        buttons.appendChild(lb);
        if (s.device && s.device.stepped) {
            const u = document.createElement('button');
            u.type = 'button'; u.id = 'btn-undostep';
            u.textContent = `Undo: back to ${s.device.stepped.quality}`;
            u.addEventListener('click', () => this.undoStep());
            buttons.appendChild(u);
        }
        wrap.appendChild(buttons); wrap.appendChild(text);
        // (round 22: what the two buttons do, in words)
        row('This device', wrap, 'Recommended: the settings that suit this computer. Max quality, locked 30: the highest picture quality with everything on, an even 30 frames a second, and the frame floor off, so nothing is taken out of the picture automatically. Only the picture\'s size gives when a scene is too heavy: it moves between 50 % and 100 % (down at once, back up slowly) to keep the slowest 1 % of frames at 27 a second or better. F3 shows the size it is at.');
        row('Effects', select('effects', ['full', 'reduced'], ['Full', 'Reduced: half the rain, hardly any camera shake']));
        // the frame floor (core/floor.js): what may be taken away to hold the slowest frames
        row('Frame floor', select('frameFloor', ['gentle', 'strict', 'off'], ['Gentle: only what is proven to help, never under 70 % of the picture', 'Strict: anything, in a fixed order (picture down to 40 %)', 'Off: never lower the picture']));
        row('Floor target', select('floorTarget', [30, 60], ['30 frames a second', '60 frames a second']));
    }

    // PERF r12: the Light edition. On a weak machine playing the full file, one sentence suggests the
    // Light one (SBS-SandboxSimulator-Light.html: smaller textures and models, a faster start, less memory at High and Ultra).
    // Weak: the tier chosen is 1 or less (or the ceiling is), or the browser says 4 GB of memory or less.
    lightNote() {
        const ed = typeof window !== 'undefined' ? window.__NH_EDITION : '';
        if (ed !== 'full' && ed !== 'light') return '';
        const d = this.settings.device, mem = this.info.memory || 0;
        // (sbs-mini) 4 GB of memory or less, or a Chromebook: the Mini edition (SBS-SandboxSimulator-Mini.html: a tenth of the map,
        // very low settings, a few hundred MB), from the full file and the Light one alike
        const cros = typeof navigator !== 'undefined' && /\bCrOS\b/.test(navigator.userAgent || '');
        if (cros || (mem > 0 && mem <= 4)) return ` This ${cros ? 'Chromebook' : 'computer'} may run the Mini edition better: SBS-SandboxSimulator-Mini.html (a smaller island, very low settings and far less memory), from the same place as this file.`;
        if (ed !== 'full') return '';
        const weak = (d && (d.tier <= 1 || (d.ceiling !== undefined && d.ceiling <= 1)));
        if (!weak) return '';
        return ' This computer may run the Light edition better: SBS-SandboxSimulator-Light.html (smaller textures and models: a faster start and less memory), from the same place as this file.';
    }

    summary() {
        const s = this.settings, d = s.device;
        if (!d) return 'Not detected yet.';
        let t = describeDevice(d) + this.lightNote();
        if (s.picked && s.picked.text && s.quality === s.picked.quality && !s.preset) t += ' Best settings picked: ' + s.picked.text.replace(/^Chosen: /, '');
        if (s.preset === 'laptop1440') t += ` Laptop: 1440p at 45 is on (${s.quality === 'hd' ? 'HD' : 'Ultra'} look, Temporal HQ, the picture at 1440p class, 45 a second, dynamic resolution).`;
        const by = TUNED_KEYS.filter((k) => s.manual[k]);
        if (by.length) t += ` Changed by hand since and left alone: ${by.map((k) => HAND[k] || k).join(', ')}.`;
        if (d.stepped) t += ` Lowered during play from ${d.stepped.quality} to ${d.stepped.to} because the slowest 1 % of the frames stayed under the frame rate chosen; it goes back up by itself when there is room.`;
        if (this.floor && this.floor.level > 0) {
            const F = this.floor, last = STEPS[F.taken[F.taken.length - 1]], sm = F.summary();
            t += ` To keep the slowest 1 % of frames at ${F.target} a second the game has given up ${F.level} quality step${F.level === 1 ? '' : 's'} (${sm.gpu.length} for the graphics chip, ${sm.cpu.length} for the processor; the last: ${last ? last.text : '-'}); they come back one at a time when there is room.`;
        }
        if (s.fpsCap === 'auto' && d.rung > 0 && this.game) { const pc = this.pace(this.game); t += ` Frame rate held at an even ${Math.round(pc.fps)} a second because ${Math.round(pc.ladder[0].rate)} could not be kept.`; }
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

// The HD level's conditions (exported for the tests).
export function hdEligible(info, cls, tier) {
    if (typeof window === 'undefined' || window.__NH_EDITION !== 'hd') return false;
    const memGB = (window.sbsDesktop && window.sbsDesktop.totalMemGB) || info.memoryGB || 0;
    const gpu = cls && (cls.kind === 'discrete' || /\barc\b/i.test(cls.name || ''));
    return memGB >= 15.5 && !!gpu && tier >= 4;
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
