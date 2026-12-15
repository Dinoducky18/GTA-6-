// What a Content pack mission or activity file may hold (round 31). The pack is DATA ONLY: this checks every file
// before the game uses it, in the game (game/content/) and in the pack's collector (web/tools/packs/content.mjs), so a
// file the game would refuse never goes into a pack. Plain JS, no imports: node.js reads it too.
//
//   checkMissions(data, { steps })   -> { ok, errors: [...], data }   steps: the step kinds the game knows
//   checkActivities(data)            -> { ok, errors: [...], data }
//
// The rules:
//   - plain JSON only (objects, arrays, strings, numbers, true/false, null); no key that starts with '__', no
//     'constructor' or 'prototype'; at most 12 levels deep; strings at most 2,000 characters
//   - ids: pack missions and pack people start with 'cp_' (never the id of one of the game's own)
//   - a step is one of the kinds the game knows; its actions (onStart, onDone) only the harmless ones (the police,
//     the hour, the weather events); no action that hands out money: pay is a tier (game/content/pay.js)
//   - the people who give the jobs are adults of the game's roster (never a teenager or a child: CHILD SAFETY)
//   - every place is a rule (missions/where.js), never a coordinate

export const STEP_ACTIONS = ['wanted', 'clear', 'alarm', 'outage', 'disaster', 'roadblocks', 'heli', 'hour'];
export const KINDS = ['story', 'side', 'race', 'job', 'setup'];
export const TIERS = ['small', 'medium', 'big', 'finale'];
// rosters the pack may cast: the adult groups of game/humanroster.js (the first hundred, in every edition)
const ADULT_ROSTER = /^(office|police|medic|builder|mechanic|farmer|chef|pilot|shop|jogger|tourist|biker|pensioner|beach|nightlife|street)_\d\d$/;
// (CHILD SAFETY: whatever is written, nothing that reads as a child, at any depth of a mission's data)
const CHILD = /\b(teen|teenager|kid|kids|child|children|toddler|baby|pupil|schoolboy|schoolgirl|minor)\b/i;
const ID = /^cp_[a-z0-9_]{2,48}$/;
const PLACE_KEYS = new Set(['district', 'county', 'zone', 'landUse', 'place', 'crime', 'spot', 'landmark', 'from', 'dist', 'water', 'road', 'pick', 'same', 'or', 'reach']);

function plain(v, path, errs, depth = 0) {
    if (depth > 12) { errs.push(`${path}: too deep`); return; }
    if (v === null || typeof v === 'boolean') return;
    if (typeof v === 'number') { if (!Number.isFinite(v)) errs.push(`${path}: not a finite number`); return; }
    if (typeof v === 'string') { if (v.length > 2000) errs.push(`${path}: text too long`); return; }
    if (Array.isArray(v)) { if (v.length > 400) errs.push(`${path}: list too long`); v.forEach((x, i) => plain(x, `${path}[${i}]`, errs, depth + 1)); return; }
    if (typeof v === 'object') {
        if (Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null) { errs.push(`${path}: not a plain object`); return; }
        for (const k of Object.keys(v)) {
            if (k.startsWith('__') || k === 'constructor' || k === 'prototype') { errs.push(`${path}.${k}: key not allowed`); continue; }
            plain(v[k], `${path}.${k}`, errs, depth + 1);
        }
        return;
    }
    errs.push(`${path}: ${typeof v} is not data`);
}

function place(rule, path, errs) {
    if (rule === undefined) return;
    if (!rule || typeof rule !== 'object' || Array.isArray(rule)) { errs.push(`${path}: a place must be a rule`); return; }
    for (const k of Object.keys(rule)) if (!PLACE_KEYS.has(k)) errs.push(`${path}.${k}: not a place rule (no coordinates)`);
    if (rule.or) place(rule.or, `${path}.or`, errs);
}

function actions(list, path, errs) {
    if (list === undefined) return;
    if (!Array.isArray(list)) { errs.push(`${path}: actions must be a list`); return; }
    list.forEach((a, i) => { if (!Array.isArray(a) || !STEP_ACTIONS.includes(a[0])) errs.push(`${path}[${i}]: action ${Array.isArray(a) ? a[0] : a} not allowed`); });
}

function lines(L, path, errs, cast) {
    if (!Array.isArray(L)) { errs.push(`${path}: lines must be a list`); return; }
    L.forEach((l, i) => {
        if (!Array.isArray(l) || l.length !== 2 || typeof l[1] !== 'string') { errs.push(`${path}[${i}]: a line is [who, text]`); return; }
        const w = l[0];
        if (!(w === 'me' || (Number.isInteger(w) && w >= 0 && w < 4) || (typeof w === 'string' && cast[w]))) errs.push(`${path}[${i}]: speaker ${w} is not in the cast`);
    });
}

export function checkMissions(data, opts = {}) {
    const errs = [];
    plain(data, 'file', errs);
    if (errs.length) return { ok: false, errors: errs, data: null };
    if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, errors: ['file: not an object'], data: null };
    if (data.format !== 1) errs.push('format: must be 1');
    if (typeof data.city !== 'string') errs.push('city: missing');
    const cast = data.cast && typeof data.cast === 'object' ? data.cast : {};
    for (const [k, c] of Object.entries(cast)) {
        if (!ID.test(k)) errs.push(`cast.${k}: ids start with cp_`);
        if (!c || typeof c.name !== 'string' || typeof c.roster !== 'string') { errs.push(`cast.${k}: needs a name and a roster`); continue; }
        if (!ADULT_ROSTER.test(c.roster)) errs.push(`cast.${k}: roster ${c.roster} is not an adult of the roster`);
        if (CHILD.test(`${c.name} ${c.role || ''}`)) errs.push(`cast.${k}: reads as a child (child safety)`);
    }
    const steps = opts.steps ? new Set(opts.steps) : null;
    const ids = new Set();
    const missions = Array.isArray(data.missions) ? data.missions : [];
    if (!missions.length) errs.push('missions: none');
    for (const [n, m] of missions.entries()) {
        const p = `missions[${n}]${m && m.id ? ` ${m.id}` : ''}`;
        if (!m || typeof m !== 'object') { errs.push(`${p}: not an object`); continue; }
        if (!ID.test(m.id || '')) errs.push(`${p}: ids start with cp_`);
        if (ids.has(m.id)) errs.push(`${p}: id twice`);
        ids.add(m.id);
        if (typeof m.name !== 'string' || !m.name) errs.push(`${p}: no name`);
        if (!KINDS.includes(m.kind)) errs.push(`${p}: kind must be one of ${KINDS.join(', ')}`);
        if (!cast[m.giver]) errs.push(`${p}: giver ${m.giver} is not in the cast`);
        if (m.who !== null && m.who !== undefined && !(Array.isArray(m.who) && m.who.every((w) => Number.isInteger(w) && w >= 0 && w < 4))) errs.push(`${p}: who is null or a list of 0..3`);
        place(m.at, `${p}.at`, errs);
        if (!m.at) errs.push(`${p}: no start place`);
        if (!m.reward || !TIERS.includes(m.reward.tier)) errs.push(`${p}: reward.tier must be one of ${TIERS.join(', ')}`);
        if (m.reward && ('money' in m.reward)) errs.push(`${p}: no money in the data: the pay is a tier`);
        if (!Array.isArray(m.steps) || !m.steps.length) { errs.push(`${p}: no steps`); continue; }
        if (m.steps.length > 40) errs.push(`${p}: too many steps`);
        m.steps.forEach((s, i) => {
            const q = `${p}.steps[${i}]`;
            if (!s || typeof s.type !== 'string') { errs.push(`${q}: no type`); return; }
            if (steps && !steps.has(s.type)) errs.push(`${q}: the game has no step ${s.type}`);
            place(s.at, `${q}.at`, errs);
            actions(s.onStart, `${q}.onStart`, errs);
            actions(s.onDone, `${q}.onDone`, errs);
            if (s.type === 'scene') lines(s.lines, `${q}.lines`, errs, cast);
            if (s.type === 'choice' && (!Array.isArray(s.options) || s.options.length < 2)) errs.push(`${q}: a choice needs two options`);
        });
        for (const [i, o] of (m.outro || []).entries()) lines(o && o.lines, `${p}.outro[${i}].lines`, errs, cast);
        if (CHILD.test(JSON.stringify(m))) errs.push(`${p}: reads as having a child in it (child safety)`);
    }
    for (const m of missions) for (const x of m.needs || []) if (!ids.has(x)) errs.push(`${m.id}: needs ${x}, which is not in the file`);
    for (const [n, c] of (Array.isArray(data.chains) ? data.chains : []).entries()) {
        if (!c || typeof c.title !== 'string' || !Array.isArray(c.missions)) { errs.push(`chains[${n}]: needs a title and missions`); continue; }
        for (const x of c.missions) if (!ids.has(x)) errs.push(`chains[${n}]: ${x} is not a mission of the file`);
    }
    return { ok: !errs.length, errors: errs, data: errs.length ? null : data };
}

// Activities: sets of collectables and sights to see (game/content/activities.js; races and odd jobs are missions)
export const ACT_KINDS = ['collect', 'sight'];
export function checkActivities(data) {
    const errs = [];
    plain(data, 'file', errs);
    if (errs.length) return { ok: false, errors: errs, data: null };
    if (!data || data.format !== 1 || !Array.isArray(data.activities)) return { ok: false, errors: ['file: needs format 1 and a list of activities'], data: null };
    const ids = new Set();
    for (const [n, a] of data.activities.entries()) {
        const p = `activities[${n}]${a && a.id ? ` ${a.id}` : ''}`;
        if (!a || !ID.test(a.id || '')) { errs.push(`${p}: ids start with cp_`); continue; }
        if (ids.has(a.id)) errs.push(`${p}: id twice`);
        ids.add(a.id);
        if (!ACT_KINDS.includes(a.kind)) errs.push(`${p}: kind must be one of ${ACT_KINDS.join(', ')}`);
        if (typeof a.name !== 'string') errs.push(`${p}: no name`);
        place(a.at, `${p}.at`, errs);
        for (const [i, r] of (a.points || []).entries()) place(r, `${p}.points[${i}]`, errs);
        if (a.spread && !(Number.isInteger(a.spread.count) && a.spread.count > 0 && a.spread.count <= 60)) errs.push(`${p}: spread.count must be 1 to 60`);
        if (!(a.points || []).length && !a.spread) errs.push(`${p}: needs points or a spread`);
        if (a.reward && ('money' in a.reward)) errs.push(`${p}: no money in the data: the pay is a tier`);
        if (a.reward && !TIERS.includes(a.reward.tier)) errs.push(`${p}: reward.tier must be one of ${TIERS.join(', ')}`);
        if (CHILD.test(JSON.stringify(a))) errs.push(`${p}: reads as having a child in it (child safety)`);
    }
    return { ok: !errs.length, errors: errs, data: errs.length ? null : data };
}
