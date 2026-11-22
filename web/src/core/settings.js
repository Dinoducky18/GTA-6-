// Settings and saved progress, kept in localStorage. Every access is wrapped: a private
// window or blocked storage simply means nothing is remembered, never an error.

// dprCap: how many drawn pixels per screen pixel at most. A laptop set to 150 % or 200 %
// display scaling reports 1.5 or 2; drawing at that density costs 2.25 to 4 times the
// pixels for a difference few can see at this distance from the screen, and was the main
// reason the top settings ran at 15 fps on laptops. Resolution scale applies on top.
export const QUALITY = {
    low: { resScale: 0.6, shadows: false, shadowSize: 1024, shadowRange: 70, drawDistance: 700, textureSize: 256, treeNear: 70, treeNearCap: 500, treeFarCap: 5000, propRadius: 110, propCap: 1500, plainCap: 16000, waterDetail: 64, antialias: false, dprCap: 1 },
    medium: { resScale: 0.8, shadows: true, shadowSize: 1024, shadowRange: 90, drawDistance: 1000, textureSize: 512, treeNear: 110, treeNearCap: 1000, treeFarCap: 9000, propRadius: 150, propCap: 2500, plainCap: 30000, waterDetail: 96, antialias: true, dprCap: 1 },
    high: { resScale: 1.0, shadows: true, shadowSize: 2048, shadowRange: 130, drawDistance: 1400, textureSize: 512, treeNear: 150, treeNearCap: 1800, treeFarCap: 14000, propRadius: 200, propCap: 4000, plainCap: 50000, waterDetail: 128, antialias: true, dprCap: 1 },
    ultra: { resScale: 1.0, shadows: true, shadowSize: 2048, shadowRange: 170, drawDistance: 2000, textureSize: 512, treeNear: 220, treeNearCap: 3500, treeFarCap: 22000, propRadius: 280, propCap: 6000, plainCap: 70000, waterDetail: 160, antialias: true, dprCap: 1.25 },
};

export const DEFAULTS = {
    quality: 'high',
    resScale: 1.0,
    shadows: true,
    drawDistance: 1400,
    effects: 'full',
    traffic: 1.0,
    people: 1.0,
    volume: 0.8,
    music: 0.5,
    sensitivity: 1.0,
    weather: 'auto',       // or one kind held everywhere (world/weather/sim.js KIND_IDS)
    season: 'auto',        // auto (the calendar), spring, summer, autumn, winter
    disasters: 'rare',     // off, rare, often
    dayMinutes: 12,
    invertY: false,
    autoRes: true,
    mph: false,
    softBody: true,        // SOFT-BODY HOOK (optional): node-and-beam physics for the player's car and those near it
    softBodySoftness: 1.5, // how easily the bodywork bends (1 the solver's own default, 2 very soft)
    blood: true,
    autoAim: true,         // pulling the trigger also aims down the sights (or the scope)
    autosave: 1,           // minutes between automatic saves (0: off; 1, 2, 5, 10)
    uiAnim: true,          // menu and HUD animation (the system's "reduce motion" switches it off too)
    navChevrons: true,     // a line of chevrons on the road ahead while a route is set
    crossStyle: 'auto',    // crosshair: auto (by weapon class), cross, dot, circle
    crossColor: 'white',   // white, aqua, gold, pink, green
    crossSize: 1,          // 0.7 to 1.6
    hitSound: true,        // a short tick when a shot lands on something that counts
};

// Storage keys. The game was called Neon Harbor before it was SBS - Sandbox Simulator:
// what an earlier version saved under the old keys is copied to the new ones once, at
// the first read (which is after storageReady(), see below), and left where it was.
const SKEY = 'sbs.settings.v1';
const GKEY = 'sbs.save.v1';            // the autosave slot; manual slots are GKEY + '.slot1' ...
const MKEY = 'sbs.migrated';
const OLD = [['neonharbor.settings.v1', SKEY], ['neonharbor.save.v1', GKEY]];
export const SAVE_SLOTS = ['auto', 'slot1', 'slot2', 'slot3'];
export const SLOT_NAMES = { auto: 'Autosave', slot1: 'Slot 1', slot2: 'Slot 2', slot3: 'Slot 3' };
const slotKey = (slot) => (slot === 'auto' || !slot ? GKEY : `${GKEY}.${slot}`);

// Why the last write failed: '' (it did not), 'full' or 'blocked'. Nothing fails
// silently: the game shows storageError() wherever a save was asked for.
let lastError = '';
export function storageError() { return lastError; }
export function storageErrorText() {
    return lastError === 'full' ? 'The browser\'s storage for this page is full: delete a save slot or export your save to a file'
        : lastError === 'blocked' ? 'This browser does not let the page store anything (a private window, or site data is blocked): export your save to a file instead' : '';
}

let migrated = false;
function migrate() {
    if (migrated) return;
    migrated = true;
    try {
        const ls = window.localStorage;
        if (ls.getItem(MKEY)) return;
        let any = false;
        for (const [from, to] of OLD) {
            const v = ls.getItem(from);
            if (v !== null && ls.getItem(to) === null) { ls.setItem(to, v); any = true; }
        }
        if (any || ls.getItem(SKEY) !== null) ls.setItem(MKEY, '1');
    } catch (e) { /* nothing to migrate where nothing can be stored */ }
}

function read(key) {
    migrate();
    try {
        const s = window.localStorage.getItem(key);
        return s ? JSON.parse(s) : null;
    } catch (e) {
        return null;
    }
}
function write(key, value) {
    migrate();
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
        lastError = '';
        return true;
    } catch (e) {
        lastError = e && (e.name === 'QuotaExceededError' || e.code === 22 || e.code === 1014) ? 'full' : 'blocked';
        return false;
    }
}
function remove(key) {
    try { window.localStorage.removeItem(key); lastError = ''; return true; } catch (e) { lastError = 'blocked'; return false; }
}

// Resolves when the page may first touch localStorage. Chromium now and then shows a page
// opened from a file an empty store if it touches storage in the first moments after a
// reload (the data is there again on the next reload): the game would start as if nothing
// had ever been saved. Measured on a bare file:// page: an empty store on 14 of 100
// reloads when read while the page loads or in its load event, on 0 of 100 two frames
// after the load event. Everything that reads settings or a save waits for this first.
export function storageReady() {
    return new Promise((resolve) => {
        const settle = () => {
            let done = false;
            const go = () => { if (!done) { done = true; resolve(); } };
            requestAnimationFrame(() => requestAnimationFrame(go));
            setTimeout(go, 300);        // a tab in the background draws no frames
        };
        if (document.readyState === 'complete') settle();
        else window.addEventListener('load', settle, { once: true });
    });
}

// True when the browser draws with a software renderer (no graphics driver): SwiftShader,
// llvmpipe, Microsoft Basic Render Driver and the like.
export function softwareRenderer(name = (typeof window !== 'undefined' && window.__NH_glRenderer) || '') {
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

export function loadSettings() {
    const s = read(SKEY);
    const saved = s && typeof s === 'object' ? s : null;
    const out = { ...DEFAULTS, ...(saved || {}) };
    if (!saved && softwareRenderer()) {
        // first start without a graphics driver: the lightest settings
        const p = QUALITY.low;
        Object.assign(out, { quality: 'low', resScale: p.resScale, shadows: p.shadows, drawDistance: p.drawDistance, autoRes: true });
        out.firstRunSoftware = true;
    }
    if (!QUALITY[out.quality]) out.quality = 'high';
    return out;
}
export function saveSettings(s) { return write(SKEY, s); }

// The full quality description used by the renderer: preset plus the player's choices.
export function qualityOf(settings) {
    const q = { ...QUALITY[settings.quality] };
    q.name = settings.quality;
    q.resScale = settings.resScale;
    q.shadows = settings.shadows;
    q.drawDistance = settings.drawDistance;
    return q;
}

// ---------------------------------------------------------------- saved games
// Four slots: the autosave and three the player saves into by hand. A save is one JSON
// object: { version: 1, savedAt, money, hour, pos, progress, car, playTime, characters,
// character, summary: { who, place, money, playTime } }.
function valid(g) { return !!g && typeof g === 'object' && g.version === 1; }

// A slot's save, or with no slot named the newest save there is (what Continue loads).
export function loadGame(slot) {
    if (slot) { const g = read(slotKey(slot)); return valid(g) ? g : null; }
    let best = null;
    for (const s of SAVE_SLOTS) {
        const g = read(slotKey(s));
        if (valid(g) && (!best || (g.savedAt || 0) > (best.savedAt || 0))) { best = g; best.slot = s; }
    }
    return best;
}
export function saveGame(g, slot = 'auto') { return write(slotKey(slot), { ...g, version: 1, savedAt: Date.now() }); }
export function deleteSave(slot) { return remove(slotKey(slot)); }
export function hasSave() { return !!loadGame(); }

// What the slots hold, for the save screen: [{ slot, name, empty, savedAt, summary }].
export function listSaves() {
    return SAVE_SLOTS.map((slot) => {
        const g = read(slotKey(slot));
        if (!valid(g)) return { slot, name: SLOT_NAMES[slot], empty: true };
        const sm = g.summary || {};
        return { slot, name: SLOT_NAMES[slot], empty: false, savedAt: g.savedAt || 0,
            summary: { who: sm.who || 'Player', place: sm.place || 'Port Meridian', money: sm.money ?? g.money ?? 0, playTime: sm.playTime ?? g.playTime ?? 0 } };
    });
}

// A save as the text of a file, and back. The file says what it is, so that a wrong
// file is refused with a reason.
export function exportSave(slot) {
    const g = loadGame(slot);
    if (!g) return null;
    const { slot: _s, ...save } = g;
    return JSON.stringify({ format: 'sbs-save', game: 'SBS - Sandbox Simulator', version: 1, exportedAt: Date.now(), save }, null, 1);
}
export function importSave(text, slot) {
    let o;
    try { o = JSON.parse(text); } catch (e) { return { ok: false, error: 'That file is not a save of this game (it is not JSON)' }; }
    const save = o && o.format === 'sbs-save' ? o.save : o;      // (a bare save object is accepted too)
    if (!valid(save) || typeof save.money !== 'number') return { ok: false, error: 'That file is not a save of this game' };
    if (!write(slotKey(slot), save)) return { ok: false, error: storageErrorText() || 'The save could not be stored' };
    return { ok: true, save };
}
