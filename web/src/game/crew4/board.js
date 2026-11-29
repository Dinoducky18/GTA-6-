// The planning board of "The Four": the missions' own board screen (missions/screens.js),
// drawn for four roles. On it: the approach (quiet or loud, with the take of each), who of
// the four takes each part (inside lead, vault/hacker, crowd control/gunman, driver; every
// character in exactly one part: choosing someone already in another part swaps the two),
// which of them the player plays (any time on the job: switch with Z), the overwatch
// option on the armoured-car job (the gunman up high with the rifle), the getaway car and
// the route out, the set-ups, and the four shares. Every choice is a button with data-do,
// so the keyboard, the mouse and the gamepad move through it as on the other boards.

import { PLAYERS } from '../missions/cast.js';
import { GETAWAY_CARS } from '../heists/data.js';
import { skillBars, skillStyle, ROLE_SKILL } from './skills.js';          // CREW AI (round 12)

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const SKILL = ROLE_SKILL;          // (CREW AI round 12: the part's skill; the hacker's is hacking now)

export function installFourBoard(game, M, F) {
    const S = M.screens;
    if (!S) return;
    const render = S.renderBoard.bind(S);
    S.renderBoard = () => (S.heist && S.heist.track === 'four' ? renderFour(game, M, F, S) : render());
    const act = S.act.bind(S);
    S.act = (d) => {
        const h = S.heist;
        if (h && h.track === 'four' && ['role', 'play', 'hcar', 'hpath', 'overwatch', 'cut'].includes(d.do)) {
            const p = F.planOf({ def: h });
            if (game.audio) game.audio.click();
            if (d.do === 'role') {
                const v = +d.v, other = Object.keys(p.roles).find((k) => k !== d.r && p.roles[k] === v);
                if (other !== undefined) p.roles[other] = p.roles[d.r];
                p.roles[d.r] = v;
            } else if (d.do === 'play') p.play = +d.v;
            else if (d.do === 'hcar' && h.getaway.includes(d.v)) p.getaway = d.v;
            else if (d.do === 'hpath' && h.paths.some((x) => x.id === d.v)) p.path = d.v;
            else if (d.do === 'overwatch') p.overwatch = d.v === 'on';
            else if (d.do === 'cut') p.cut = d.v === 'lead' ? 'lead' : 'even';          // (CREW AI round 12)
            S.renderBoard();
            return;
        }
        if (h && h.track === 'four' && d.do === 'hclose') game.autosaveSoon('board');
        act(d);
    };
}

function renderFour(game, M, F, S) {
    const h = S.heist, p = F.planOf({ def: h }), R = game.roster;
    document.getElementById('hbtitle').textContent = `${h.name}: the planning board`;
    let s = `<div class="cboard"><div class="cwall">${M.isDone(h.id) ? '<span class="cstamp">DONE</span>' : ''}<h4>The job</h4><div class="cnotes">`;
    s += `<div class="cnote"><b>${esc(h.bank)}</b>${esc(h.blurb)}</div>`;
    s += `<div class="cnote"><b>${p.approach === 'quiet' ? 'Quiet' : 'Loud'}</b>${p.approach === 'quiet' ? `After hours: the night staff held, the guard tied up, the vault cracked in silence. ${h.stars.quiet} stars on the way out.` : `Open hours: the room held, the guards shot, a drill on the vault, police in waves${h.tier >= 3 ? ', the tactical team and the roof' : ''}. ${h.stars.loud} stars.`}</div>`;
    s += `<div class="cnote"><b>Bags</b>${h.bags.n} bags of ${h.bags.kg} kg: whoever carries one is slower.</div>`;
    s += '<div class="cnote"><b>Nobody left behind</b>Down means a friend comes to help you up. Thirty seconds for you, forty-five for them.</div>';
    if (p.split) s += `<div class="cnote"><b>Last time</b>${money(p.split.take)}, ${Object.entries(p.split.shares || {}).map(([i, v]) => `${PLAYERS[i]} ${money(v)}`).join(', ')}</div>`;
    s += '</div><h4>The four</h4><div class="cphotos">';
    for (let i = 0; i < 4; i++) {
        const role = Object.keys(p.roles).find((k) => p.roles[k] === i);
        s += `<div class="cphoto"><svg viewBox="0 0 40 40"><circle cx="20" cy="13" r="7"/><path d="M6 38c0-10 6-16 14-16s14 6 14 16z"/></svg><b>${PLAYERS[i]}</b><br>${esc(role ? role : '')}${p.play === i ? ' (you)' : ''}</div>`;
    }
    s += '</div></div><div class="cside">';
    s += `<div class="hsec"><h3>Approach</h3><div class="menu row">${['quiet', 'loud'].map((a) => `<button data-do="approach" data-v="${a}" class="btn small${p.approach === a ? ' on' : ''}">${a === 'quiet' ? 'Quiet' : 'Loud'}: ${money(h.base[a])}</button>`).join('')}</div></div>`;
    s += '<div class="hsec"><h3>Who does what</h3>';
    for (const [role, what] of Object.entries(h.roles)) {
        s += `<div class="hrow"><span class="hlabel">${esc(what.split(':')[0])}</span>${PLAYERS.map((n, i) => {
            const C = game.crewSkills, sk = C ? C.of(`c${i}`) : R ? R.chars[i].def.skills : null;
            const tip = sk ? `${SKILL[role]} ${Math.round((sk[SKILL[role]] || 0) * 100)}` : '';
            return `<button data-do="role" data-r="${role}" data-v="${i}" class="btn small${p.roles[role] === i ? ' on' : ''}" title="${tip}">${n}</button>`;
        }).join('')}</div>`;
    }
    // CREW AI (round 12): each one's skills (grown with jobs) and loyalty, and the cut
    if (game.crewSkills) {
        skillStyle();
        s += '</div><div class="hsec"><h3>The crew: skills and loyalty</h3><div class="list">';
        for (let i = 0; i < 4; i++) { const o = game.crewSkills.of(`c${i}`); s += `<div class="item" data-skills="c${i}"><div class="what"><b>${PLAYERS[i]}</b><span>${o.jobs} job${o.jobs === 1 ? '' : 's'}${o.loyalty < 25 ? ' · will not answer a call' : ''}</span>${skillBars(o)}</div></div>`; }
        s += '</div><p class="note">Skills grow with jobs done in that part (the driver\'s speed and grip, the hacker\'s vault time, the aim). Loyalty rises with a job done and a fair cut, and falls with a failure, being hurt or a low cut.</p>';
        s += `<h3>Cut</h3><div class="menu row"><button data-do="cut" data-v="even" class="btn small${p.cut !== 'lead' ? ' on' : ''}">Even shares</button><button data-do="cut" data-v="lead" class="btn small${p.cut === 'lead' ? ' on' : ''}">You take two shares</button></div>`;
    }
    s += '</div><div class="hsec"><h3>You play</h3><div class="menu row">';
    for (let i = 0; i < 4; i++) s += `<button data-do="play" data-v="${i}" class="btn small${p.play === i ? ' on' : ''}">${PLAYERS[i]}</button>`;
    s += '</div><p class="note">The other three are played by the AI. On the job, Z switches to any of the four at any time; the AI takes over the one you leave.</p></div>';
    if (h.sniper) s += `<div class="hsec"><h3>Overwatch</h3><div class="menu row"><button data-do="overwatch" data-v="on" class="btn small${p.overwatch ? ' on' : ''}">The gunman up high with the rifle</button><button data-do="overwatch" data-v="off" class="btn small${p.overwatch ? '' : ' on'}">The gunman on the street</button></div></div>`;
    const car = GETAWAY_CARS[p.getaway] || {}, path = h.paths.find((x) => x.id === p.path) || h.paths[0];
    s += '<div class="hsec"><h3>Getaway car</h3><div class="menu row">';
    for (const k of h.getaway) { const c = GETAWAY_CARS[k] || { name: k, note: '' }; s += `<button data-do="hcar" data-v="${k}" class="btn small${p.getaway === k ? ' on' : ''}" title="${esc(c.note)}">${esc(c.name)}</button>`; }
    s += `</div><p class="note">${esc(car.note || '')}${car.heat > 0 ? ' (one more star)' : car.heat < 0 ? ' (one star fewer)' : ''}</p></div>`;
    s += '<div class="hsec"><h3>Route out</h3><div class="menu row">';
    for (const r of h.paths) s += `<button data-do="hpath" data-v="${r.id}" class="btn small${p.path === r.id ? ' on' : ''}">${esc(r.name)}</button>`;
    s += `</div><p class="note">${esc(path.note)}${path.heat ? ' (one more star)' : ''}</p></div>`;
    s += '<div class="hsec"><h3>Set-ups</h3><div class="list">';
    for (const su of h.setups) {
        const done = M.isDone(su.id), need = su.for === 'both' || su.for === p.approach;
        s += `<div class="item${done ? ' mdone' : ''}"><div class="what"><b>${esc(su.name)}${done ? ' ✓' : ''}</b><span>${esc(su.blurb)}${!need && !done ? ' (not needed now)' : ''}</span></div><div class="acts">${done ? '' : `<button data-do="route" data-v="${su.id}" class="btn small">Route</button>`}</div></div>`;
    }
    s += '</div></div>';
    const ready = M.ready(h);
    s += `<div class="chips hsum"><span class="chip">Take <b>${money(h.base[p.approach])}</b></span><span class="chip money">${p.cut === 'lead' ? `You <b>${money(h.base[p.approach] * 2 / 5)}</b>, the others <b>${money(h.base[p.approach] / 5)}</b>` : `Each of 4 <b>${money(h.base[p.approach] / 4)}</b>`}</span>${p.stage ? '<span class="chip">Resumes from a checkpoint</span>' : ''}</div>`;
    if (!ready) s += '<p class="note">Do the set-ups first (their markers are on the map).</p>';
    s += '</div></div>';
    document.getElementById('hbbody').innerHTML = s;
    const btn = document.getElementById('hbstart');
    btn.classList.toggle('cant', !ready);
    btn.textContent = M.isDone(h.id) ? 'Do it again' : p.stage ? 'Carry on with the job' : 'Start the job';
}
