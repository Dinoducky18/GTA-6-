// The kinds of objective the wave C chapters add to the missions' (missions/steps.js STEPS):
//
//   call     a phone call: a caller card in the corner and the lines as subtitles (with the
//            voices), while the player keeps moving; E skips a line
//   slowmo   the finale's slow-motion moment (game.slowmo, slowmo.js), when the setting allows
//   heli     the helicopter getaway: a hook for wave C (game.heliGetaway); until it exists the
//            job falls back to the car, and says so
//   ending   works out the final heist's ending from the crew's loyalty (finale/index.js)
//
// Each is { start, update, end, auto } as in missions/steps.js.

import { CAST } from '../missions/cast.js';

const CARD_ID = 'c1call';

function card(M, who, text) {
    if (typeof document === 'undefined') return;
    let el = document.getElementById(CARD_ID);
    if (!el) {
        el = document.createElement('div'); el.id = CARD_ID;
        el.innerHTML = '<span class="c1c-ico">&#9742;</span><span class="c1c-what"><b></b><span></span></span>';
        (document.getElementById('app') || document.body).appendChild(el);
    }
    if (!who) { el.classList.remove('on'); return; }
    el.querySelector('b').textContent = who;
    el.querySelector('.c1c-what span').textContent = text || 'on the phone';
    el.classList.add('on');
}
export function nameOf(M, who) {
    const g = M.game;
    if (who === 'me') return 'You';
    if (typeof who === 'number') return g.roster && g.roster.chars[who] ? g.roster.chars[who].name : ['Mara', 'Dez', 'Lena', 'Tomas'][who];
    const C = CAST[who];
    return C ? C.name : String(who);
}

export const C1_STEPS = {
    call: {
        start(M, m, o) {
            o.li = -1; o.lt = 0.4;
            // while the call plays, the route already leads to the next objective (the same point
            // that objective will use: places are kept by step), so the player can set off
            o.p = null;
            const steps = M.stepsOf(m);
            for (let j = o.i + 1; j < steps.length; j++) {
                const n = steps[j];
                if (!M.usable(m, n)) continue;
                if (n.at && !['scene', 'choice', 'call', 'switch'].includes(n.type)) { o.p = M.place(n.at, m, { i: j }); if (o.p) o.label = n.label || n.text; }
                break;
            }
            if (!o.p) o.p = m.points.start || null;
            card(M, nameOf(M, o.def.from), o.def.text || 'on the phone');
            const g = M.game;
            if (g.audio && g.audio.beep) g.audio.beep(2);
            if (g.phone && g.phone.isOpen && g.phone.hide) g.phone.hide();
            if (o.p) M.route(o.p, o.label || 'Next', 12); else g.nav.clear('objective');
        },
        update(M, m, o, dt) {
            const lines = o.def.lines || [];
            o.lt -= dt;
            if (o.fast) o.lt = -9;
            else if (M.game.input.consume('start')) { o.lt = Math.min(o.lt, 0); if (M.hush) M.hush(); }
            if (o.lt <= 0 && o.lt > -3 && !o.fast && M.talking && M.talking()) return;
            if (o.lt <= 0) {
                o.li++;
                if (o.li >= lines.length) return 'done';
                const [who, text] = lines[o.li];
                o.lt = Math.max(2.4, Math.min(6, text.length * 0.06));
                M.say(who, text, o.lt);
            }
            M.note('On the phone (E: next line)');
        },
        end(M) { card(M, null); M.game.ui.subtitle(''); if (M.hush) M.hush(); },
        auto(M, m, o) { o.fast = true; },
    },

    slowmo: {
        start(M, m, o) {
            const g = M.game, S = g.slowmo, P = g.playerPos();
            o.on = false;
            if (!S) return;
            const lv = S.level ? S.level() : 'normal';
            if (lv === 'off') return;
            // in front of the camera, so that it is on screen
            const f = g.camera.getWorldDirection(M.v3());
            const pos = { x: P.x + f.x * 4, y: P.y + 1, z: P.z + f.z * 4 };
            let r = null;
            try { r = S.event(o.def.kind || 'vault', pos, { byPlayer: true, finale: true }); } catch (e) { r = null; }
            // (the cool-down and "rare" are for moments that happen by chance: this one is written into the story)
            if (r !== true && !S.on) { try { S.start(o.def.kind || 'vault', pos, { byPlayer: true }); } catch (e) { /* no moment */ } }
            o.on = !!S.on;
            m.slowmos = (m.slowmos || 0) + (o.on ? 1 : 0);
        },
        update(M, m, o) {
            const S = M.game.slowmo;
            if (!o.on || !S || !S.on || o.t > 4) return 'done';
        },
        auto(M, m, o) { o.t = 99; },
    },

    heli: {
        start(M, m, o) {
            const g = M.game, H = g.heliGetaway;
            o.ok = false; o.done = false;
            // WAVE C HELICOPTER HOOK: another piece may give game.heliGetaway = { start({ from, to, done(ok) }) }
            if (H && typeof H.start === 'function') {
                const P = g.playerPos();
                try { o.ok = H.start({ from: { x: P.x, z: P.z }, to: m.points.drop || null, mission: m.def.id, done: (ok) => { o.done = true; o.passed = ok !== false; } }) !== false; } catch (e) { o.ok = false; }
            }
            if (!o.ok) {
                M.state.flags.fesc = 'car';
                g.ui.message('The helicopter is not ready yet: the getaway goes by car', 4);
            }
        },
        update(M, m, o) {
            if (!o.ok) return 'done';
            if (o.done) return o.passed ? 'done' : 'fail:The helicopter did not get away';
        },
        auto(M, m, o) { if (o.ok) { o.done = true; o.passed = true; } },
    },

    ending: {
        start(M, m, o) { o.r = M.game.finale ? M.game.finale.decideEnding() : null; },
        update() { return 'done'; },
        auto() {},
    },
};

// The call card's look (in the brand's navy, sky blue and yellow).
export const C1_CSS = `#${CARD_ID} { position: absolute; top: 4.2rem; right: 1rem; display: flex; gap: 0.6rem; align-items: center; padding: 0.5rem 0.8rem; border-radius: 10px;
  background: rgba(5, 26, 83, 0.92); color: #fff; border-left: 4px solid #00abeb; font-size: 0.9rem; z-index: 30; opacity: 0; transform: translateY(-6px); transition: opacity 0.2s, transform 0.2s; pointer-events: none; }
#${CARD_ID}.on { opacity: 1; transform: none; }
#${CARD_ID} .c1c-ico { font-size: 1.3rem; color: #ffc837; animation: c1ring 1s infinite; }
#${CARD_ID} .c1c-what { display: flex; flex-direction: column; }
#${CARD_ID} .c1c-what span { font-size: 0.75rem; opacity: 0.8; }
@keyframes c1ring { 0%, 100% { transform: rotate(0); } 25% { transform: rotate(-14deg); } 75% { transform: rotate(14deg); } }
@media (max-width: 600px) { #${CARD_ID} { top: 3.2rem; right: 0.5rem; font-size: 0.8rem; } }`;
