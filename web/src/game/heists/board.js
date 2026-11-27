// The planning board of a crew heist: a wall in Cyrus's boat office drawn as a screen. On
// the cork: the photos the scouting brought back (the picture itself when it was taken in
// this session, else a drawing of what it shows, with the hour), a map of the job (the
// target, what was photographed round it, the switch car, the drop and the chosen route)
// and notes. Beside it the choices: the approach, who of the four goes in and who drives,
// the hired driver, hacker and gunman (skill and cut: the better ones cost more and make
// fewer mistakes), the getaway car and the route; the set-ups and what is still to do; the
// take and each one's share. It is the missions' own board screen (missions/screens.js),
// drawn differently for a crew heist; the keyboard, mouse and gamepad move through it the
// same way (every choice is a button with data-do).

import { SPECIALISTS, specialist, PLAYERS, CAST } from '../missions/cast.js';
import { GETAWAY_CARS, GEAR } from './data.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const bar = (k) => `<span class="skillbar"><i style="width:${Math.round(k * 100)}%"></i></span>`;
const TITLE = { guard: 'Guard', camera: 'Camera', vault: 'Vault door', door: 'Kitchen door', case: 'Pearl case', truck: 'The truck', safe: 'The safe', container: 'Container' };

// a drawing for a photo that has no picture (taken before a reload)
const ICON = {
    guard: '<circle cx="20" cy="11" r="6"/><path d="M8 38c0-9 5-15 12-15s12 6 12 15z"/><rect x="14" y="4" width="12" height="3"/>',
    camera: '<rect x="6" y="14" width="22" height="11" rx="2"/><rect x="28" y="16" width="6" height="7"/><path d="M12 25l-3 10h4l3-10z"/>',
    vault: '<circle cx="20" cy="20" r="15" fill="none" stroke-width="3"/><circle cx="20" cy="20" r="4"/><path d="M20 8v6M20 26v6M8 20h6M26 20h6"/>',
    door: '<rect x="11" y="5" width="18" height="31" fill="none" stroke-width="3"/><circle cx="25" cy="21" r="2"/>',
    case: '<rect x="5" y="16" width="30" height="14" fill="none" stroke-width="3"/><circle cx="13" cy="23" r="2"/><circle cx="20" cy="23" r="2"/><circle cx="27" cy="23" r="2"/>',
    truck: '<rect x="3" y="12" width="24" height="16"/><path d="M27 17h6l4 6v5H27z"/><circle cx="10" cy="31" r="3"/><circle cx="30" cy="31" r="3"/>',
    safe: '<rect x="7" y="7" width="26" height="26" fill="none" stroke-width="3"/><circle cx="20" cy="20" r="5" fill="none" stroke-width="2"/>',
    container: '<rect x="3" y="11" width="34" height="18"/><path d="M9 11v18M15 11v18M21 11v18M27 11v18" stroke="#c9b48a" stroke-width="1.5"/>',
};

let styled = false;
function style() {
    if (styled || typeof document === 'undefined') return;
    styled = true;
    const s = document.createElement('style');
    s.id = 'heistboard-style';
    s.textContent = `
.cboard{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:.9rem;align-items:start}
@media (max-width:760px){.cboard{grid-template-columns:1fr}}
.cwall{background:radial-gradient(circle at 30% 30%,rgba(255,255,255,.07) 0 1.5px,transparent 2.5px) 0 0/9px 9px,radial-gradient(circle at 70% 60%,rgba(0,0,0,.08) 0 1.5px,transparent 2.5px) 0 0/13px 13px,linear-gradient(135deg,#a8845a,#7c5c38) #8a6a44;border:6px solid #4a3220;border-radius:6px;padding:.6rem;box-shadow:inset 0 0 18px rgba(0,0,0,.45);position:relative;min-height:16rem}
.cwall h4{margin:.1rem 0 .4rem;color:#fff7e0;font-size:.85rem;letter-spacing:.06em;text-transform:uppercase;text-shadow:0 1px 2px #000}
.cphotos{display:flex;flex-wrap:wrap;gap:.45rem;margin-bottom:.5rem}
.cphoto{background:#f4f1ea;color:#222;padding:.25rem .25rem .3rem;width:6.4rem;box-shadow:0 3px 6px rgba(0,0,0,.45);font-size:.68rem;line-height:1.15;text-align:center;position:relative}
.cphoto:nth-child(odd){transform:rotate(-2.5deg)}.cphoto:nth-child(even){transform:rotate(2deg)}
.cphoto::before{content:'';position:absolute;top:-5px;left:50%;width:10px;height:10px;margin-left:-5px;border-radius:50%;background:#d33;box-shadow:0 1px 2px #000}
.cphoto img,.cphoto svg{display:block;width:100%;height:3.9rem;object-fit:cover;background:#2a2d33}
.cphoto svg{fill:#e8e4d8;stroke:#e8e4d8;padding:.35rem;box-sizing:border-box}
.cphoto.missing{opacity:.55;border:2px dashed #555;background:#e4dfd2}
.cmap{background:#e9e2cf;border-radius:3px;box-shadow:0 3px 6px rgba(0,0,0,.4);transform:rotate(-.6deg);margin:.2rem 0 .5rem}
.cmap svg{display:block;width:100%;height:auto}
.cnotes{display:flex;flex-wrap:wrap;gap:.4rem}
.cnote{background:#ffc837;color:#1b1b1b;padding:.35rem .45rem;font-size:.72rem;width:9.2rem;box-shadow:0 3px 5px rgba(0,0,0,.35);transform:rotate(1.4deg);font-family:inherit}
.cnote:nth-child(2n){background:#9fe3ff;transform:rotate(-1.8deg)}.cnote:nth-child(3n){background:#ffd1e0}
.cnote b{display:block;font-size:.75rem;margin-bottom:.15rem}
.cside{min-width:0}.cside .list{min-width:0;gap:.35rem}.cside .list .item{padding:.4rem .55rem;gap:.5rem}.cside .list .item .what b{font-size:.88rem}.cside .list .item .what span{font-size:.74rem}
.cside .hlabel{min-width:8.5rem}
.cside .btn.small{margin:.1rem}
.ccar .what span{font-size:.75rem}
.cstamp{position:absolute;right:.6rem;top:.4rem;color:#ffefef;background:#b3261e;padding:.1rem .45rem;font-weight:800;transform:rotate(6deg);font-size:.8rem;letter-spacing:.08em}
`;
    document.head.appendChild(s);
}

export function installBoard(game, M, H) {
    style();
    const S = M.screens;
    if (!S) return;
    const render = S.renderBoard.bind(S);
    S.renderBoard = () => (S.heist && S.heist.track === 'crew' ? renderCrew(game, M, H, S) : render());
    const act = S.act.bind(S);
    S.act = (d) => {
        const h = S.heist;
        if (h && h.track === 'crew' && ['hcar', 'hpath', 'role'].includes(d.do)) {
            const p = H.plan(h.id);
            if (game.audio) game.audio.click();
            if (d.do === 'hcar' && h.getaway.includes(d.v)) p.getaway = d.v;
            else if (d.do === 'hpath' && h.paths.some((x) => x.id === d.v)) p.path = d.v;
            else if (d.do === 'role') {
                // two different people: choosing someone already in the other part swaps them
                const v = +d.v, other = Object.keys(p.roles).find((k) => k !== d.r && p.roles[k] === v);
                if (other !== undefined) p.roles[other] = p.roles[d.r];
                p.roles[d.r] = v;
            }
            S.renderBoard();
            return;
        }
        if (h && h.track === 'crew' && d.do === 'hclose') game.autosaveSoon('board');
        act(d);
    };
}

// The map of the job: the points in a box of their own, north up.
function mapSvg(game, M, H, h, p) {
    const pts = [];
    const tgt = targetOf(M, h);
    const at = M.startOf(M.defs.get(h.id));
    if (tgt) pts.push({ x: tgt.x, z: tgt.z, k: 'target' });
    for (const ph of p.photos) pts.push({ x: ph.x, z: ph.z, k: ph.what });
    const swap = H.def(h.id).steps.find((s) => s.type === 'swap');
    const plant = p.planted || (swap ? M.where.resolve(swap.at, { points: {} }, `${h.id}:plantmap`) : null);
    if (plant) pts.push({ x: plant.x, z: plant.z, k: 'plant' });
    const dropRule = H.def(h.id).steps.find((s) => s.type === 'drop');
    const drop = dropRule ? M.where.resolve(dropRule.at, { points: {} }, `${h.id}:dropmap`) : null;
    if (drop) pts.push({ x: drop.x, z: drop.z, k: 'drop' });
    if (at) pts.push({ x: at.x, z: at.z, k: 'board' });
    if (!pts.length) return '';
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const q of pts) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }
    const W = 320, Hh = 170, pad = 30, span = Math.max(x1 - x0, (z1 - z0) * W / Hh, 120);
    const k = (W - pad * 2 - 50) / span, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const X = (x) => (W / 2 - 25 + (x - cx) * k).toFixed(1), Y = (z) => (Hh / 2 + (z - cz) * k).toFixed(1);
    let s = `<svg viewBox="0 0 ${W} ${Hh}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Map of the job">`;
    // a grid like a street plan
    for (let i = 1; i < 8; i++) s += `<line x1="${i * W / 8}" y1="0" x2="${i * W / 8}" y2="${Hh}" stroke="#cfc5ab" stroke-width="1"/>`;
    for (let i = 1; i < 5; i++) s += `<line x1="0" y1="${i * Hh / 5}" x2="${W}" y2="${i * Hh / 5}" stroke="#cfc5ab" stroke-width="1"/>`;
    // the route: target -> switch car -> drop (straight for a fast road, a dog-leg for the quiet one)
    const path = h.paths.find((x) => x.id === p.path) || h.paths[0];
    const leg = (a, b) => (path.heat ? `L${X(b.x)} ${Y(b.z)}` : `L${X(a.x)} ${Y(b.z)} L${X(b.x)} ${Y(b.z)}`);
    if (tgt && plant) s += `<path d="M${X(tgt.x)} ${Y(tgt.z)} ${leg(tgt, plant)}${drop ? ` ${leg(plant, drop)}` : ''}" fill="none" stroke="#b3261e" stroke-width="2.5" stroke-dasharray="${path.heat ? '0' : '6 4'}"/>`;
    // (a label is left out where another is already written within a few pixels)
    const labs = [];
    const dot = (q, col, r, lab) => {
        const x = +X(q.x), y = +Y(q.z);
        let t = '';
        if (lab) {
            const ly = labs.some((l) => Math.abs(l.x - x) < 60 && Math.abs(l.y - (y - 5)) < 10) ? y + 12 : y - 5;
            if (!labs.some((l) => Math.abs(l.x - x) < 60 && Math.abs(l.y - ly) < 10)) { labs.push({ x, y: ly }); t = `<text x="${x + r + 2}" y="${ly}" font-size="9" font-weight="700" fill="#1b1b1b">${esc(lab)}</text>`; }
        }
        return `<circle cx="${x}" cy="${y}" r="${r}" fill="${col}" stroke="#1b1b1b" stroke-width="1"/>${t}`;
    };
    for (const q of pts) {
        if (q.k === 'target') s += dot(q, '#051a53', 6, h.name);
        else if (q.k === 'plant') s += dot(q, '#00abeb', 5, 'switch car');
        else if (q.k === 'drop') s += dot(q, '#2e8b57', 5, 'drop');
        else if (q.k === 'board') s += dot(q, '#ffc837', 4, 'board');
        else s += dot(q, q.k === 'guard' ? '#d33' : q.k === 'camera' ? '#f80' : '#555', 3, '');
    }
    s += `<text x="${W - 14}" y="14" font-size="11" font-weight="700" fill="#1b1b1b">N</text><path d="M${W - 10} 18l-3 8h6z" fill="#1b1b1b"/></svg>`;
    return s;
}
function targetOf(M, h) {
    const c = M._crewTargets || (M._crewTargets = {});
    if (c[h.id]) return c[h.id];
    let t = null;
    try { t = M.where.resolve(h.target, { points: {} }, `${h.id}:target`) || (h.target.or ? M.where.resolve(h.target.or, { points: {} }, `${h.id}:target:or`) : null); } catch (e) { t = null; }
    if (t) c[h.id] = { x: t.x, z: t.z };
    return c[h.id] || null;
}

function renderCrew(game, M, H, S) {
    const h = S.heist, p = H.plan(h.id), R = game.roster, def = H.def(h.id);
    document.getElementById('hbtitle').textContent = `${h.name}: the planning board`;
    // ---- the wall
    const scout = h.setups.find((s) => s.steps.some((x) => x.type === 'scout'));
    const things = scout ? scout.steps.find((x) => x.type === 'scout').things : [];
    let wall = `<div class="cwall">${M.isDone(h.id) ? '<span class="cstamp">DONE</span>' : ''}<h4>Photos</h4><div class="cphotos">`;
    things.forEach((t, k) => {
        const ph = p.photos.find((x) => x.k === k);
        const img = ph ? H.props.thumbs.get(`${h.id}:${k}`) : null;
        const pic = img ? `<img alt="" src="${img}">` : `<svg viewBox="0 0 40 40">${ICON[t.what] || ICON.door}</svg>`;
        wall += `<div class="cphoto${ph ? '' : ' missing'}">${pic}<b>${esc(TITLE[t.what] || t.what)}</b><br>${ph ? `${String(ph.hour).padStart(2, '0')}:00` : 'not yet'}</div>`;
    });
    if (!things.length) wall += '<div class="cphoto missing">No photos</div>';
    wall += `</div><h4>Map</h4><div class="cmap">${mapSvg(game, M, H, h, p)}</div><h4>Notes</h4><div class="cnotes">`;
    const car = GETAWAY_CARS[p.getaway] || {}, path = h.paths.find((x) => x.id === p.path) || h.paths[0];
    wall += `<div class="cnote"><b>${p.approach === 'quiet' ? 'Quiet' : 'Loud'}</b>${p.approach === 'quiet' ? 'Cameras looped, guards avoided, vault cracked. Two stars on the way out.' : `Guns, ${p.gear.includes('explosives') ? 'charges on the vault' : 'a drill on the vault'}, ${h.stars.loud} stars, road blocks, the helicopter.`}</div>`;
    wall += `<div class="cnote"><b>Getaway</b>${esc(car.name || p.getaway)}: ${esc(car.note || '')}. Then the switch car, then ${esc(path.name.toLowerCase())}.</div>`;
    wall += `<div class="cnote"><b>Bags</b>${def.bags.n} bags of ${def.bags.kg} kg: each one slows whoever carries it.</div>`;
    if (p.gear.length) wall += `<div class="cnote"><b>Gear</b>${p.gear.map((k) => esc(GEAR[k] ? GEAR[k].name : k)).join(', ')}</div>`;
    if (p.lost && p.lost.length) wall += `<div class="cnote"><b>Last time</b>${p.lost.map((id) => esc((specialist(id) || {}).name || id)).join(', ')} did not make it out.</div>`;
    wall += '</div></div>';

    // ---- the choices
    let side = `<div class="cside"><p class="small">${esc(h.blurb)} <span class="note">${esc(CAST[h.giver] ? CAST[h.giver].name : '')} runs the board.</span></p>`;
    side += `<div class="hsec"><h3>Approach</h3><div class="menu row">${['quiet', 'loud'].map((a) => `<button data-do="approach" data-v="${a}" class="btn small${p.approach === a ? ' on' : ''}">${a === 'quiet' ? 'Quiet' : 'Loud'}: ${money(h.base[a])}</button>`).join('')}</div></div>`;
    side += '<div class="hsec"><h3>The two on the job</h3>';
    for (const [role, what] of Object.entries(h.roles)) {
        side += `<div class="hrow"><span class="hlabel">${esc(what)}</span>${PLAYERS.map((n, i) => {
            const sk = R ? R.chars[i].def.skills : null;
            const tip = sk ? `driving ${Math.round(sk.driving * 100)}, shooting ${Math.round(sk.shooting * 100)}, stealth ${Math.round(sk.stealth * 100)}` : '';
            return `<button data-do="role" data-r="${role}" data-v="${i}" class="btn small${p.roles[role] === i ? ' on' : ''}" title="${tip}">${n}</button>`;
        }).join('')}</div>`;
    }
    side += '</div><div class="hsec"><h3>Hired hands</h3>';
    let cut = 0;
    for (const role of h.crew) {
        side += `<div class="hcrew"><span class="hlabel">${role[0].toUpperCase() + role.slice(1)}</span><div class="list">`;
        for (const sp of SPECIALISTS.filter((x) => x.role === role)) {
            const on = p.crew[role] === sp.id, can = M.hireable(sp);
            if (on) cut += sp.cut;
            side += `<div class="item${on ? ' on' : ''}"><div class="what"><b>${esc(sp.name)} ${bar(sp.skill)}</b><span>${esc(sp.note)}${can ? '' : ' (beat the Gulls\' run first)'}</span></div><div class="acts"><button data-do="hire" data-r="${role}" data-v="${sp.id}" class="btn small${on ? ' on' : ''}${can ? '' : ' cant'}">${Math.round(sp.cut * 100)} %</button></div></div>`;
        }
        side += '</div></div>';
    }
    side += '</div><div class="hsec"><h3>Getaway car</h3><div class="menu row">';
    for (const k of h.getaway) { const c = GETAWAY_CARS[k] || { name: k, note: '' }; side += `<button data-do="hcar" data-v="${k}" class="btn small${p.getaway === k ? ' on' : ''}" title="${esc(c.note)}">${esc(c.name)}</button>`; }
    side += `</div><p class="note">${esc(car.note || '')}${car.heat > 0 ? ' (one more star)' : car.heat < 0 ? ' (one star fewer)' : ''}</p></div>`;
    side += '<div class="hsec"><h3>Route out</h3><div class="menu row">';
    for (const r of h.paths) side += `<button data-do="hpath" data-v="${r.id}" class="btn small${p.path === r.id ? ' on' : ''}">${esc(r.name)}</button>`;
    side += `</div><p class="note">${esc(path.note)}${path.heat ? ' (one more star)' : ''}</p></div>`;
    side += '<div class="hsec"><h3>Set-ups</h3><div class="list">';
    for (const su of h.setups) {
        const done = M.isDone(su.id), need = su.for === 'both' || su.for === p.approach;
        side += `<div class="item${done ? ' mdone' : ''}"><div class="what"><b>${esc(su.name)}${done ? ' ✓' : ''}</b><span>${esc(su.blurb)} · ${su.for === 'both' ? 'either approach' : `the ${su.for} way`}${!need && !done ? ' (not needed now)' : ''}</span></div><div class="acts">${done ? '' : `<button data-do="route" data-v="${su.id}" class="btn small">Route</button>`}</div></div>`;
    }
    side += '</div></div>';
    const ready = M.ready(h);
    const net = h.base[p.approach] * (1 - cut);
    side += `<div class="chips hsum"><span class="chip">Take <b>${money(h.base[p.approach])}</b></span><span class="chip">Hired hands <b>${Math.round(cut * 100)} %</b></span><span class="chip money">Each of 2 <b>${money(net / 2)}</b></span>${p.lastTake ? `<span class="chip">Last time <b>${money(p.lastTake)}</b></span>` : ''}${p.stage ? '<span class="chip">Resumes from a checkpoint</span>' : ''}</div>`;
    if (!ready) side += '<p class="note">Do the set-ups needed for this approach first (their markers are on the map).</p>';
    side += '</div>';
    document.getElementById('hbbody').innerHTML = `<div class="cboard">${wall}${side}</div>`;
    const btn = document.getElementById('hbstart');
    btn.classList.toggle('cant', !ready);
    btn.textContent = M.isDone(h.id) ? 'Do it again' : p.stage ? 'Carry on with the job' : 'Start the job';
}
