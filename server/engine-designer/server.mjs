// SBS - Sandbox Simulator: the online engine designer's proxy server (round 30). NOT deployed; for the owner to host.
//
// The game never holds an API key (its files are shared HTML and app files: a key inside would leak). This small
// server holds it. The game sends { schema: 1, prompt, car } here; the server asks a language model of the owner's
// choice to turn the prompt into a design in the shape of schema.json, checks the shape, and sends it back. The game
// then works out every number with its own physics (web/src/vehicles/enginedesign.js) and never trusts the model's.
//
// Node 18 or newer, built-in modules only:
//
//   UPSTREAM_URL=https://...  UPSTREAM_KEY=...  UPSTREAM_MODEL=...  ALLOW_ORIGIN=null  PORT=8787  node server.mjs
//
//   UPSTREAM_URL    a chat-completions style endpoint that takes { model, messages: [{ role, content }], response_format }
//                   and answers { choices: [{ message: { content } }] } (most hosted language-model services offer one)
//   UPSTREAM_KEY    the service's API key (sent as "Authorization: Bearer ..."; kept in the environment, never logged)
//   UPSTREAM_MODEL  the model's name at that service
//   ALLOW_ORIGIN    the page's origin for CORS: "null" for the game opened from a file, "app://hd" for the desktop app
//   PORT            8787 by default; put it behind HTTPS (a reverse proxy) before the game may call it
//   RATE_PER_MIN    requests a minute per address (20 by default)
//
//   node server.mjs --selftest   checks the answer checking without calling anything
//
// See README.md for hosting, cost and the open questions.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA = JSON.parse(fs.readFileSync(path.join(HERE, 'schema.json'), 'utf8'));
const D = SCHEMA.properties.design.properties;
const env = process.env;
const PORT = Number(env.PORT) || 8787, RATE = Number(env.RATE_PER_MIN) || 20, ORIGIN = env.ALLOW_ORIGIN || 'null';

const INSTRUCTIONS = `You design car engines for a driving game. Read the player's request and answer with ONE JSON object only, no other text:
{"schema":1,"design":{...},"explanation":"...","notes":["..."]}
"design" fields (all optional except layout): ${Object.entries(D).map(([k, v]) => `${k}: ${v.enum ? v.enum.join('|') : v.type}${v.minimum !== undefined ? ` ${v.minimum}..${v.maximum}` : ''}${v.description ? ` (${v.description})` : ''}`).join('; ')}.
Build exactly what was asked if it is within those limits; otherwise the closest thing, and say why in "notes" (heat, weight, packaging, lag, reliability).
"explanation": two or three plain sentences for a player, no numbers of power or speed (the game computes those).`;

// the answer's shape, checked field by field (unknown fields dropped, numbers clamped, enums enforced)
export function checkAnswer(j) {
    if (!j || typeof j !== 'object' || !j.design || typeof j.design !== 'object') return null;
    const d = {};
    for (const [k, rule] of Object.entries(D)) {
        const v = j.design[k];
        if (v === undefined || v === null) continue;
        if (rule.enum) { if (rule.enum.includes(v)) d[k] = v; continue; }
        if (rule.type === 'boolean') { d[k] = v === true; continue; }
        if (rule.type === 'string') { d[k] = String(v).replace(/[<>&"]/g, '').slice(0, rule.maxLength || 48); continue; }
        const n = Number(v);
        if (!Number.isFinite(n)) continue;
        d[k] = Math.min(rule.maximum, Math.max(rule.minimum, rule.type === 'integer' ? Math.round(n) : n));
    }
    if (!d.layout) return null;
    const clip = (x, n) => String(x == null ? '' : x).replace(/[<>]/g, '').slice(0, n);
    return { schema: 1, design: d, explanation: clip(j.explanation, 800), notes: Array.isArray(j.notes) ? j.notes.slice(0, 8).map((x) => clip(x, 240)) : [] };
}

async function askModel(prompt, car) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 4500);      // (the game gives up at 5 s)
    try {
        const res = await fetch(env.UPSTREAM_URL, {
            method: 'POST', signal: ctl.signal,
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.UPSTREAM_KEY}` },
            body: JSON.stringify({ model: env.UPSTREAM_MODEL, temperature: 0.2, max_tokens: 700, response_format: { type: 'json_object' },
                messages: [{ role: 'system', content: INSTRUCTIONS }, { role: 'user', content: `Car: ${JSON.stringify(car).slice(0, 200)}\nRequest: ${prompt}` }] }),
        });
        if (!res.ok) return null;
        const j = await res.json();
        const text = j && j.choices && j.choices[0] && j.choices[0].message ? j.choices[0].message.content : null;
        if (typeof text !== 'string') return null;
        const s = text.indexOf('{'), e = text.lastIndexOf('}');
        return s >= 0 && e > s ? checkAnswer(JSON.parse(text.slice(s, e + 1))) : null;
    } catch (err) {
        return null;
    } finally { clearTimeout(t); }
}

const hits = new Map();
function limited(ip) {
    const now = Date.now(), l = (hits.get(ip) || []).filter((t) => now - t < 60000);
    l.push(now); hits.set(ip, l);
    if (hits.size > 10000) hits.clear();
    return l.length > RATE;
}

function serve() {
    if (!env.UPSTREAM_URL || !env.UPSTREAM_KEY || !env.UPSTREAM_MODEL) { console.error('set UPSTREAM_URL, UPSTREAM_KEY and UPSTREAM_MODEL'); process.exit(2); }
    http.createServer((req, res) => {
        const head = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Cache-Control': 'no-store', 'Content-Type': 'application/json' };
        if (req.method === 'OPTIONS') { res.writeHead(204, head); res.end(); return; }
        if (req.method !== 'POST') { res.writeHead(405, head); res.end('{}'); return; }
        if (limited(req.socket.remoteAddress || '?')) { res.writeHead(429, head); res.end('{}'); return; }
        let body = '';
        req.on('data', (c) => { body += c; if (body.length > 4000) req.destroy(); });
        req.on('end', async () => {
            let q;
            try { q = JSON.parse(body); } catch (e) { res.writeHead(400, head); res.end('{}'); return; }
            if (!q || q.schema !== 1 || typeof q.prompt !== 'string') { res.writeHead(400, head); res.end('{}'); return; }
            const a = await askModel(q.prompt.slice(0, 400), q.car && typeof q.car === 'object' ? q.car : {});
            if (!a) { res.writeHead(502, head); res.end('{}'); return; }
            res.writeHead(200, head); res.end(JSON.stringify(a));
        });
    }).listen(PORT, () => console.log(`engine designer proxy on port ${PORT} (origin ${ORIGIN})`));
}

if (process.argv.includes('--selftest')) {
    const ok = checkAnswer({ design: { layout: 'rotary', cyl: 40, turbos: 2.6, fuel: 'rocket', boost: '1.2', name: '<b>x</b>' }, explanation: 'ok', notes: ['a'] });
    const bad = checkAnswer({ design: { cyl: 4 } });
    const pass = ok && ok.design.cyl === 24 && ok.design.turbos === 3 && !ok.design.fuel && ok.design.boost === 1.2 && !/[<>]/.test(ok.design.name) && bad === null;
    console.log(pass ? 'selftest passed' : 'selftest FAILED', JSON.stringify(ok));
    process.exit(pass ? 0 : 1);
} else if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) serve();
