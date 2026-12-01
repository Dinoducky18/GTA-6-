// What kind of device is this, and which settings suit it? This file is the part that
// needs no browser: it reads a WebGL renderer string and a few numbers and answers with
// a tier and a full set of settings. core/autotune.js collects the numbers, measures real
// frames and applies the answer; web/test/device.test.mjs runs the table of real renderer
// strings against classifyRenderer() in node.
//
// Tiers (TIERS below says what each one chooses):
//   0  software renderer (no graphics driver): SwiftShader, llvmpipe, Basic Render Driver
//   1  weak integrated graphics: Intel HD / UHD, old phones
//   2  integrated graphics: Intel Iris Xe, AMD Radeon Graphics / Vega, good phones
//   3  strong integrated or an entry card: Apple M1..M4, Radeon 680M / 780M, Arc
//      integrated, GeForce MX, GTX 1050
//   4  a graphics card: GTX 1060..1660, RTX xx50, RX 570..590, Apple M Pro
//   5  a fast graphics card: RTX xx60 and up, RX 5600 and up, Arc A5xx and up, Apple M Max

export const DEVICE_VERSION = 1;
export const TARGET_FPS = 45;

export const TIERS = [
    { tier: 0, label: 'software renderer or very weak graphics', quality: 'verylow', resScale: 0.5, megapixels: 0.35, shadows: false, drawDistance: 450, traffic: 0.5, people: 0.5, effects: 'reduced' },
    { tier: 1, label: 'weak integrated graphics', quality: 'low', resScale: 0.7, megapixels: 0.8, shadows: false, drawDistance: 700, traffic: 0.8, people: 0.8, effects: 'reduced' },
    { tier: 2, label: 'integrated graphics', quality: 'medium', resScale: 0.75, megapixels: 1.3, shadows: true, drawDistance: 1000, traffic: 1.0, people: 1.0, effects: 'full' },
    { tier: 3, label: 'strong integrated graphics or an entry graphics card', quality: 'high', resScale: 0.9, megapixels: 2.1, shadows: true, drawDistance: 1200, traffic: 1.0, people: 1.0, effects: 'full' },
    { tier: 4, label: 'graphics card', quality: 'high', resScale: 1.0, megapixels: 3.7, shadows: true, drawDistance: 1400, traffic: 1.0, people: 1.0, effects: 'full' },
    { tier: 5, label: 'fast graphics card', quality: 'ultra', resScale: 1.0, megapixels: 8.3, shadows: true, drawDistance: 2000, traffic: 1.2, people: 1.2, effects: 'full' },
];
// the caps on devicePixelRatio that each quality preset uses (core/settings.js QUALITY)
const DPR_CAP = { verylow: 1, low: 1, medium: 1.25, high: 1.5, ultra: 2, hd: 2 };
export const QUALITY_ORDER = ['verylow', 'low', 'medium', 'high', 'ultra'];
// (the HD edition, desktop app: one level above Ultra, core/settings.js QUALITY.hd)
if (typeof window !== 'undefined' && window.__NH_EDITION === 'hd') QUALITY_ORDER.push('hd');
// the settings detection may write, and the ones a hand change protects
export const TUNED_KEYS = ['quality', 'resScale', 'shadows', 'drawDistance', 'traffic', 'people', 'effects', 'autoRes'];

const KIND_WORDS = {
    software: 'software renderer, no graphics card',
    integrated: 'integrated',
    discrete: 'graphics card',
    mobile: 'phone or tablet graphics',
    virtual: 'virtual machine graphics',
    unknown: 'the browser hides the graphics chip',
};

// "ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x000046A6) Direct3D11 vs_5_0 ps_5_0, D3D11)"
// becomes "Intel Iris Xe Graphics".
export function cleanRendererName(raw) {
    let s = String(raw || '').trim();
    const angle = s.match(/^ANGLE \((.*)\)(, or similar)?$/i);
    if (angle) {
        // vendor, renderer, driver: the renderer is the middle part (it may hold commas
        // inside brackets, so split on the first and the last top-level comma)
        const inner = angle[1];
        const parts = [];
        let depth = 0, from = 0;
        for (let i = 0; i < inner.length; i++) {
            const c = inner[i];
            if (c === '(') depth++;
            else if (c === ')') depth--;
            else if (c === ',' && depth === 0) { parts.push(inner.slice(from, i)); from = i + 1; }
        }
        parts.push(inner.slice(from));
        s = (parts.length >= 2 ? parts[1] : parts[0]).trim();
        s = s.replace(/^ANGLE Metal Renderer:\s*/i, '');
    }
    s = s.replace(/,? or similar$/i, '');
    s = s.replace(/\((R|TM|C)\)/gi, '').replace(/[®™]/g, '');
    s = s.replace(/\(0x[0-9a-f]+\)/gi, '');
    s = s.replace(/\s+Direct3D\s?\d+(\.\d+)?(\s+vs_\S+)?(\s+ps_\S+)?/i, '');
    s = s.replace(/\s+OpenGL Engine$/i, '').replace(/\/PCIe\/SSE2$/i, '');
    s = s.replace(/^Mesa\s+(DRI\s+)?/i, '');
    s = s.replace(/\s+\((radeonsi|LLVM|KBL|TGL|ADL|RPL|CFL|SKL|ICL|CML|WHL|GLK|APL|JSL|MTL|DG2|ARL)[^)]*\)\s*$/i, '');
    s = s.replace(/^NVIDIA\s+NVIDIA\s+/i, 'NVIDIA ').replace(/^AMD\s+AMD\s+/i, 'AMD ');
    s = s.replace(/\s+/g, ' ').trim();
    return s;
}

const num = (m, i = 1) => (m ? parseInt(m[i], 10) : NaN);

// The renderer string classified. Returns { raw, name, kind, tier, approx }:
// kind is software / integrated / discrete / mobile / virtual / unknown, approx is true
// when the browser only gives a bucket ("..., or similar") or nothing at all.
export function classifyRenderer(raw) {
    const text = String(raw || '');
    const name = cleanRendererName(text);
    const out = { raw: text, name: name || 'unknown graphics', kind: 'unknown', tier: 2, approx: /or similar/i.test(text) };
    const s = name;
    const set = (kind, tier) => { out.kind = kind; out.tier = tier; return out; };
    if (!s || /^(webkit webgl|mozilla|generic renderer|unknown)$/i.test(s)) { out.approx = true; out.name = 'unknown graphics'; return out; }

    // ---- software renderers
    if (/swiftshader|llvmpipe|softpipe|lavapipe|software|basic render|microsoft basic|warp\b/i.test(text)) {
        out.name = /swiftshader/i.test(text) ? 'SwiftShader' : /llvmpipe/i.test(text) ? 'llvmpipe' : /basic render/i.test(text) ? 'Microsoft Basic Render Driver' : out.name;
        return set('software', 0);
    }
    // ---- virtual machines: sometimes accelerated, never fast
    if (/svga3d|vmware|virgl|virtualbox|parallels|qxl/i.test(s)) return set('virtual', 1);

    // ---- Apple
    let m = s.match(/\bApple M(\d)\s*(Pro|Max|Ultra)?/i);
    if (m) return set('integrated', m[2] ? (/max|ultra/i.test(m[2]) ? 5 : 4) : 3);
    if (/\bApple A\d+/i.test(s)) return set('mobile', 2);
    if (/^Apple GPU$/i.test(s)) { out.approx = true; return set('integrated', 3); }   // Safari says no more than this

    // ---- phones and tablets
    m = s.match(/Adreno.*?\bX\d-\d+/i);
    if (m) return set('integrated', 3);                      // Snapdragon X laptops
    m = s.match(/Adreno\D*(\d{3})/i);
    if (m) { const n = num(m); return set('mobile', n >= 700 ? 3 : n >= 600 ? 2 : n >= 500 ? 1 : 0); }
    if (/Immortalis/i.test(s)) return set('mobile', 3);
    m = s.match(/Mali-G(\d+)/i);
    if (m) { const n = num(m); return set('mobile', n >= 100 ? (n >= 600 ? 2 : 1) : (n >= 68 ? 2 : 1)); }
    if (/Mali-(T|\d)/i.test(s)) return set('mobile', 0);
    if (/PowerVR/i.test(s)) return set('mobile', /Rogue G[XM]|B-Series|BXM|BXT/i.test(s) ? 1 : 0);
    if (/Xclipse/i.test(s)) return set('mobile', 2);
    if (/Tegra|Vivante|Videocore|VideoCore/i.test(s)) return set('mobile', 0);

    // ---- NVIDIA
    m = s.match(/RTX\s*A?(\d{3,4})/i);
    if (m && /RTX\s*A\d/i.test(s)) return set('discrete', 4);                     // workstation RTX A-series
    if (m) { const n = num(m); return set('discrete', n % 100 >= 60 ? 5 : 4); }
    m = s.match(/GTX\s*(\d{3,4})/i);
    if (m) {
        const n = num(m), cls = n % 100;
        if (/Titan/i.test(s)) return set('discrete', 5);
        if (n >= 1000) return set('discrete', cls >= 70 ? 5 : cls >= 60 ? 4 : n >= 1600 ? 4 : 3);
        if (n >= 900) return set('discrete', cls >= 70 ? 4 : 3);
        if (n >= 600) return set('discrete', cls >= 70 ? 3 : 2);
        return set('discrete', 2);
    }
    if (/Titan/i.test(s)) return set('discrete', 5);
    m = s.match(/\bMX\s?(\d{3})/i);
    if (m) return set('discrete', num(m) >= 400 ? 3 : 2);
    m = s.match(/\bGT\s?(\d{3,4})/i);
    if (m) return set('discrete', num(m) >= 1000 ? 2 : 1);
    m = s.match(/GeForce\s+(\d{3})M/i);
    if (m) return set('discrete', Math.floor(num(m) / 10) % 10 >= 4 ? 2 : 1);
    if (/Quadro|NVS\b/i.test(s)) return set('discrete', /Quadro (P|T|RTX)\d/i.test(s) ? 4 : /NVS/i.test(s) ? 1 : 3);
    if (/GeForce|NVIDIA/i.test(s)) return set('discrete', 3);

    // ---- AMD
    if (/RX\s*Vega/i.test(s)) return set('discrete', 5);
    m = s.match(/\bRX\s*(\d{3,4})/i);
    if (m) {
        const n = num(m);
        if (n < 1000) return set('discrete', n % 100 >= 70 ? 4 : 3);
        return set('discrete', n % 1000 >= 600 ? 5 : 4);
    }
    m = s.match(/Radeon\s+Pro\s+(?:WX\s*|W)?(\d{3,4})/i);
    if (m) { const n = num(m); return set('discrete', n >= 1000 ? 4 : n >= 570 ? 4 : 3); }
    if (/FirePro|Radeon Pro/i.test(s)) return set('discrete', 3);
    m = s.match(/Radeon\s+(?:Graphics\s+)?(\d{3})M\b/i);
    if (m) { const n = num(m); return set('integrated', n >= 660 ? 3 : n >= 620 ? 2 : 1); }   // 610M, 660M, 680M, 760M, 780M, 880M, 890M
    m = s.match(/Vega\s*(\d+)/i);
    if (m) return set('integrated', num(m) >= 6 ? 2 : 1);
    m = s.match(/\bR(\d)\s+M?(\d{3})/i);
    if (m) { const r = num(m); return set('discrete', r >= 9 ? (/M\d/i.test(s) ? 2 : 3) : r >= 7 ? 2 : 1); }
    m = s.match(/\bR(\d)\s+Graphics/i);
    if (m) return set('integrated', 1);                      // A-series APUs
    m = s.match(/Radeon\s+HD\s*(\d{4})/i);
    if (m) return set('discrete', Math.floor(num(m) / 100) % 10 >= 8 ? 2 : 1);
    if (/Radeon.*Graphics|AMD Radeon$/i.test(s)) return set('integrated', 2);     // "AMD Radeon(TM) Graphics": Ryzen laptops
    if (/Radeon|AMD|ATI\b/i.test(s)) return set('discrete', 2);

    // ---- Intel
    if (/\bArc\b/i.test(s)) {
        m = s.match(/Arc\s+(?:Pro\s+)?([AB])(\d{3})/i);
        if (m) { const n = num(m, 2); return set('discrete', n >= 500 ? 5 : n >= 350 ? 4 : 3); }
        return set('integrated', 3);                         // "Intel Arc Graphics", Arc 130V / 140V / 140T
    }
    if (/Iris\s*Xe|\bXe\s+(Graphics|MAX)/i.test(s)) return set('integrated', 2);
    if (/Iris\s*Plus/i.test(s)) return set('integrated', 2);
    if (/Iris/i.test(s)) return set('integrated', 1);
    if (/Intel/i.test(s) && /U?HD\s+Graphics|\bGMA\b|Graphics Media|HD Graphics/i.test(s)) return set('integrated', 1);
    if (/Intel/i.test(s)) return set('integrated', 1);

    out.approx = true;
    return out;
}

// The tier before anything is measured: the renderer's tier, held down by what else the
// device says about itself. info: { renderer, cores, memory, maxTexture, screenW, screenH,
// dpr, touchOnly, mobile, reducedMotion, batterySaver }. Missing numbers are ignored.
export function baseTier(info) {
    const cls = classifyRenderer(info.renderer);
    let tier = cls.tier;
    const why = [];
    const cap = (t, text) => { if (tier > t) { tier = t; why.push(text); } };
    if (cls.kind === 'unknown') {
        // the name is hidden: guess from the rest, the measurement decides
        if (info.cores >= 12 && (info.memory || 8) >= 8 && (info.maxTexture || 0) >= 16384 && !info.mobile) tier = 3;
        why.push('the browser hides the graphics chip');
    }
    if (info.cores > 0 && info.cores <= 2) cap(1, 'two processor threads or fewer');
    else if (info.cores > 0 && info.cores <= 4) cap(4, 'four processor threads or fewer');
    if (info.memory > 0 && info.memory <= 2) cap(1, '2 GB of memory or less');
    else if (info.memory > 0 && info.memory <= 4) cap(3, '4 GB of memory or less');
    if (info.maxTexture > 0 && info.maxTexture < 4096) cap(0, 'textures limited to under 4096');
    else if (info.maxTexture > 0 && info.maxTexture < 8192) cap(1, 'textures limited to under 8192');
    if (info.mobile || info.touchOnly) cap(2, 'a phone or tablet');
    if (info.batterySaver && tier > 1 && cls.kind !== 'software') { tier -= 1; why.push('the battery is low'); }
    return { tier, cls, why };
}

// PERF r12: the highest tier this device may be given whatever a measurement says. A short
// measurement of the city behind the title screen can be flattering (a cool chip, an empty
// street), and Ultra needs memory as much as speed (the full build at Ultra holds several
// GB), so Ultra is only for a machine that is proven strong on every count: a graphics chip
// named as tier 4 or 5, 8 or more processor threads, 8 GB of memory or more (or not said,
// with a chip named as tier 5), not a phone or tablet. The other limits are baseTier's.
export function tierCeiling(info, cls = classifyRenderer(info.renderer)) {
    if (cls.kind === 'software') return 0;
    let t = 5;
    if (info.cores > 0 && info.cores <= 2) t = Math.min(t, 1);
    else if (info.cores > 0 && info.cores <= 4) t = Math.min(t, 4);
    if (info.memory > 0 && info.memory <= 2) t = Math.min(t, 1);
    else if (info.memory > 0 && info.memory <= 4) t = Math.min(t, 3);
    if (info.maxTexture > 0 && info.maxTexture < 4096) t = Math.min(t, 0);
    else if (info.maxTexture > 0 && info.maxTexture < 8192) t = Math.min(t, 1);
    if (info.mobile || info.touchOnly) t = Math.min(t, 2);
    const strongChip = cls.tier >= 4 && cls.kind !== 'unknown';
    const enoughMemory = info.memory >= 8 || (!(info.memory > 0) && cls.tier >= 5);
    const enoughCores = info.cores >= 8 || (!(info.cores > 0) && cls.tier >= 5);
    if (!(strongChip && enoughMemory && enoughCores)) t = Math.min(t, 4);
    return t;
}

// The measured frame time decides. ms is what a frame of the city took at the settings
// of `tier` (drawing only: no traffic, people or physics), so a frame has to fit in 60 %
// of the 22.2 ms that 45 frames a second allow. A tier up costs roughly twice as much.
// fps: the frame-rate limit chosen in the settings (0: none, measured against 60): the
// measurement is held against that cap, so a 30 a second limit lets a slower device keep
// a higher level.
export const BENCH_BUDGET_MS = (1000 / TARGET_FPS) * 0.6;
export const benchBudget = (fps) => (fps > 0 ? (1000 / Math.min(60, Math.max(30, fps))) * 0.6 : BENCH_BUDGET_MS);
export function refineTier(tier, ms, fps = 0) {
    if (!(ms > 0) || !isFinite(ms)) return tier;
    const ratio = ms / benchBudget(fps);
    let t = tier;
    if (ratio <= 0.2) t += 2;
    else if (ratio <= 0.45) t += 1;
    else if (ratio > 1) t -= Math.min(5, Math.ceil(Math.log(ratio) / Math.log(1.8)));
    return Math.max(0, Math.min(5, t));
}

// Every quality setting for a tier on this device.
export function settingsForTier(tier, info = {}) {
    const T = TIERS[Math.max(0, Math.min(5, tier | 0))];
    const out = { quality: T.quality, resScale: T.resScale, shadows: T.shadows, drawDistance: T.drawDistance, traffic: T.traffic, people: T.people, effects: T.effects, autoRes: true };
    // resolution: no more pixels than the tier can fill at 45 fps
    const w = info.screenW || 0, h = info.screenH || 0;
    if (w > 0 && h > 0) {
        const dpr = Math.min(info.dpr || 1, DPR_CAP[T.quality]);
        const full = w * h * dpr * dpr;
        const fit = Math.sqrt((T.megapixels * 1e6) / full);
        out.resScale = Math.max(0.4, Math.min(T.resScale, Math.floor(fit * 20 + 1e-6) / 20));
    }
    // traffic and people are processor work
    let k = 1;
    if (info.cores > 0 && info.cores <= 2) k = 0.6;
    else if (info.cores > 0 && info.cores <= 4) k = 0.8;
    if (info.mobile) k = Math.min(k, 0.8);
    out.traffic = Math.round(Math.min(T.traffic, Math.max(0.3, T.traffic * k)) * 10) / 10;
    out.people = Math.round(Math.min(T.people, Math.max(0.3, T.people * k)) * 10) / 10;
    if (info.reducedMotion) out.effects = 'reduced';
    return out;
}

const QUALITY_WORD = { verylow: 'Very low', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };
export function describeChoice(c) {
    return `${QUALITY_WORD[c.quality] || c.quality}, ${Math.round(c.resScale * 100)} % resolution, shadows ${c.shadows ? 'on' : 'off'}, ` +
        `draw distance ${c.drawDistance} m, traffic ${Math.round(c.traffic * 100)} %, people ${Math.round(c.people * 100)} %, ` +
        `${c.effects === 'reduced' ? 'reduced effects' : 'full effects'}`;
}

// "Detected: Intel Iris Xe Graphics (integrated), 8 processor threads, measured 9.8 ms a frame. Chosen: Medium, 75 % resolution, ..."
export function describeDevice(d) {
    if (!d) return '';
    let s = `Detected: ${d.name}${d.approx && d.kind !== 'unknown' ? ' or similar' : ''} (${KIND_WORDS[d.kind] || d.kind})`;
    if (d.cores) s += `, ${d.cores} processor threads`;
    if (d.memory) s += `, ${d.memory >= 8 ? '8 GB or more' : d.memory + ' GB'}`;
    if (d.ms > 0) s += `, measured ${d.ms < 10 ? d.ms.toFixed(1) : Math.round(d.ms)} ms a frame`;
    else s += ', not measured yet';
    s += `. Chosen: ${describeChoice(d.chosen)}.`;
    // what the graphics chip really spent on a frame, where the browser can measure it (render/gputime.js; written by the game while the frame counter is shown)
    if (d.gpu && d.gpu.ms > 0) s += ` Graphics chip: ${d.gpu.ms.toFixed(1)} ms a frame (slowest 5 %: ${d.gpu.p95.toFixed(1)} ms) at ${QUALITY_WORD[d.gpu.quality] || d.gpu.quality}${d.gpu.drawn ? `, scene drawn at ${d.gpu.drawn}` : ''}.`;
    return s;
}

// True on a device with only a touch screen. The game has no touch controls.
export function touchOnly(env) {
    const coarse = !!env.coarse, fine = !!env.anyFine, touches = env.maxTouchPoints || 0;
    const ua = String(env.userAgent || '');
    const phone = /Android|iPhone|iPad|iPod|Mobile|Silk|Kindle/i.test(ua) || (/Macintosh/i.test(ua) && touches > 1);   // iPadOS says Macintosh
    return (coarse && !fine && touches > 0) || (phone && !fine);
}
