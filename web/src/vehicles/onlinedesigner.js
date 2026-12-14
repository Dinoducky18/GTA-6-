// Round 30 (garage): the optional online engine designer. When the owner has set it up (an endpoint of their own
// proxy server, server/engine-designer/, which holds the API key), and the computer is online, a typed prompt is
// also sent there: a language model reads the free wording and answers with a design in the shape below and an
// explanation. The game's own engineering model (enginedesign.js) then works out every number from that design:
// nothing the model says about power, speed or reliability is used.
//
// Off by default: no endpoint is set and the game makes no network call. If it is off, offline, slow (over
// `timeoutMs`, 5 s) or answers with anything that is not a clean design, the offline designer's answer stands and
// the player sees no error.
//
// Settings (game.settings): engineDesignerOnline (false), engineDesignerEndpoint ('' : an https URL),
// engineDesignerTimeoutMs (5000). The desktop app's Content-Security-Policy (desktop/main.js, connect-src) must allow
// that one host, added by the owner when configuring it (the report's open questions); a page opened from a file has none.
//
// Request  POST <endpoint>  { schema: 1, prompt: string (<= 400 chars), car: { kind, hp, kg, drive } }
// Response 200              { schema: 1, design: { layout, cyl, disp, fuel, turbos, turboSize, blowers, blowerType, intercooler,
//                             boost, redline, cam, timing, lambda, nitrous, motors, motorKW, battery, hybrid, cooling, valves, block, name },
//                             explanation: string, notes: [string] }
//                           (server/engine-designer/schema.json has the same as a JSON schema)

import { cleanDesign } from './enginedesign.js';

export const ONLINE_SCHEMA = 1;

export function onlineConfig(settings) {
    const s = settings || {};
    const url = typeof s.engineDesignerEndpoint === 'string' ? s.engineDesignerEndpoint.trim() : '';
    return { enabled: s.engineDesignerOnline === true && /^https:\/\/[^\s/]+/.test(url), endpoint: url, timeoutMs: Math.max(1000, Math.min(15000, Number(s.engineDesignerTimeoutMs) || 5000)) };
}

// -> { design, explanation, notes } or null (off, offline, too slow, refused, not a clean design)
export async function askOnline(prompt, car, settings) {
    const cfg = onlineConfig(settings);
    if (!cfg.enabled || typeof fetch !== 'function') return null;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => { if (ctl) ctl.abort(); }, cfg.timeoutMs);
    try {
        const body = JSON.stringify({ schema: ONLINE_SCHEMA, prompt: String(prompt || '').slice(0, 400), car: car || {} });
        const res = await fetch(cfg.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal: ctl ? ctl.signal : undefined, credentials: 'omit', cache: 'no-store' });
        if (!res.ok) return null;
        const text = await res.text();
        if (text.length > 20000) return null;
        const j = JSON.parse(text);
        if (!j || j.schema !== ONLINE_SCHEMA || !j.design) return null;
        const design = cleanDesign(j.design);
        if (!design) return null;
        const clip = (x, n) => String(x == null ? '' : x).replace(/[<>]/g, '').slice(0, n);
        return { design, explanation: clip(j.explanation, 800), notes: Array.isArray(j.notes) ? j.notes.slice(0, 8).map((x) => clip(x, 240)) : [] };
    } catch (e) {
        return null;
    } finally { clearTimeout(timer); }
}
