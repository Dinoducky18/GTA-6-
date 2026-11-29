// The phone's "Heat" app (game/heat.js adds it a moment after the phone is there).
//   home      heat in the county the player is in and what it does, the four counties as
//             bars, the warrant (if any), the open cases with their progress, the police news,
//             and how it works in a few lines
//   a case    progress and pace, each piece of evidence, and what can be done about it (each
//             a row: Enter pays)
// Built from the phone's own kit (rows), so the arrows, Enter and the mouse work as in every
// app. The HTML is written when a screen opens and again after a choice.

import { row, line, head, el, money } from './kit.js';

const TIER_COLORS = ['#4caf50', '#00abeb', '#ffc837', '#ff3b30'];
export const HEAT_TIP = 'After a big job the police build a case from witnesses, cameras, the getaway car and what was left behind. At 100 % they wait for you at one of your properties, or raid it. Lower it: scare off or bribe witnesses, wear a mask, repaint or dump the car, walk back for dropped items, lie low (no crimes, no stars for six game hours), pay a lawyer.';
const ICON = '<svg viewBox="0 0 24 24" width="100%" height="100%"><rect x="2" y="2" width="20" height="20" rx="5" fill="#051a53"/><path d="M12 4c1 3 5 5 5 9.5A5 5 0 0 1 7 13.5C7 11 8.5 9.5 9.5 8.5 9.6 10 10.4 11 11.5 11.3 11 8.6 11.4 6 12 4z" fill="#ffc837"/><path d="M12 12c.6 1.6 2.4 2.4 2.4 4.2a2.4 2.4 0 0 1-4.8 0c0-1.2.8-2 1.4-2.4.1.7.4 1.1.9 1.2C11.6 14 11.7 13 12 12z" fill="#00abeb"/></svg>';

// A bar of 0..100 as an inline element (no canvas).
function bar(parent, v, color) {
    const b = el('div', 'heat-bar', null, parent);
    b.style.cssText = 'height:7px;border-radius:4px;background:rgba(127,127,127,0.25);margin:3px 0 2px;overflow:hidden';
    const f = el('div', null, null, b);
    f.style.cssText = `height:100%;width:${Math.max(0, Math.min(100, v))}%;background:${color};border-radius:4px`;
    b.dataset.v = String(Math.round(v));
    return b;
}

export function heatApp(game, phone, H) {
    const say = (r) => { if (r !== true && game.ui && game.ui.message) game.ui.message(String(r), 3); return r === true; };
    const STATE = { open: 'building', warrant: 'warrant out', cold: 'gone cold', raided: 'raided', charged: 'charged', caught: 'over' };

    const detail = (id) => phone.push('Case', (s) => {
        const i = H.info(), c = i.cases.find((x) => x.id === id);
        if (!c) { line(s, 'No such case.'); return null; }
        const card = el('div', 'ph-card', null, s);
        el('div', 'ph-big', `${c.progress} %`, card);
        bar(card, c.progress, c.progress >= 80 ? '#ff3b30' : c.progress >= 50 ? '#ffc837' : '#00abeb');
        el('div', 'ph-note', `${c.title}. ${STATE[c.state] || c.state}. ${c.state === 'open' ? `About ${c.pace} % a game hour${i.low ? ' (you are lying low: half pace)' : ''}.` : ''}`, card);
        if (c.state !== 'open') return null;
        const ev = c.ev;
        const k = H.K || {};
        const price = (w) => (k.price ? k.price[w] : 0);
        head(s, 'Evidence and what to do');
        row(s, { title: `Witnesses: ${ev.witnesses}`, sub: ev.witnesses ? 'Pay one to forget. (Scaring them off with a gun works too, right after the job.)' : 'Nobody will talk.', right: ev.witnesses ? money(price('witness')) : '', off: !ev.witnesses || game.money < price('witness'), pick: () => { say(H.act(id, 'witness')); phone.render(); } }).dataset.act = 'witness';
        row(s, { title: `Cameras: ${ev.cameras}${ev.masked ? ' (masked)' : ''}`, sub: ev.cameras ? `A hacker wipes the footage.${ev.masked ? ' The mask makes it weak evidence already.' : ' A mask next time makes it weak evidence.'}` : 'No footage.', right: ev.cameras ? money(price('footage')) : '', off: !ev.cameras || game.money < price('footage'), pick: () => { say(H.act(id, 'footage')); phone.render(); } }).dataset.act = 'footage';
        const car = ev.car;
        row(s, { title: car ? `The car: ${car.name}${/[A-Z]/.test(car.plate) ? ` ${car.plate}` : ''}` : 'The car: not seen', sub: car ? (car.gone ? `No use to them now (${car.why}).` : 'Repaint it at a body shop, change the plates at a chop shop, wreck it, or leave it for good.') : 'Nobody saw what you drove.', off: true }).dataset.act = 'car';
        row(s, { title: `Left behind: ${ev.items}`, sub: ev.items ? 'Walk back past the spot within two game hours, or pay a cleaner.' : 'Nothing left behind.', right: ev.items ? money(price('cleaner')) : '', off: !ev.items || game.money < price('cleaner'), pick: () => { say(H.act(id, 'cleaner')); phone.render(); } }).dataset.act = 'cleaner';
        head(s, 'Slow it down');
        row(s, { title: 'A lawyer', sub: c.used.lawyer ? 'Done what they can.' : `Gets evidence thrown out: the case goes back ${k.lawyerCut} points. Once a case.`, right: c.used.lawyer ? 'Used' : money(price('lawyer')), off: !!c.used.lawyer || game.money < price('lawyer'), pick: () => { say(H.act(id, 'lawyer')); phone.render(); } }).dataset.act = 'lawyer';
        row(s, { title: 'Bribe a detective', sub: c.used.detective ? 'Will not take money twice.' : `Back ${k.detectiveCut} points and ${k.detectiveHeat} less heat in the county. Once a case.`, right: c.used.detective ? 'Used' : money(price('detective')), off: !!c.used.detective || game.money < price('detective'), pick: () => { say(H.act(id, 'detective')); phone.render(); } }).dataset.act = 'detective';
        line(s, 'Lying low (no crimes and no stars for six game hours) halves the pace. When every piece of evidence is gone, the case goes cold.');
        return null;
    });

    return {
        id: 'heat', name: 'Heat', icon: ICON,
        badge: () => { const w = H.warrant; return (w ? 1 : 0) + H.cases().filter((c) => c.progress >= 80).length; },
        open: (s) => {
            const i = H.info(), here = i.counties[i.here], tiers = H.TIERS || [];
            const card = el('div', 'ph-card heat-here', null, s);
            el('div', 'ph-big', `${here.tierName}`, card);
            bar(card, here.heat, TIER_COLORS[here.tier]);
            el('div', 'ph-note', `Heat in ${here.name}: ${here.heat} of 100. ${tiers[here.tier] ? tiers[here.tier].what : ''}${i.low ? ' You are lying low: it falls twice as fast.' : ''}`, card);
            const w = i.warrant;
            if (w) {
                head(s, 'Warrant');
                const left = Math.max(0, Math.ceil(w.until - i.clock));
                if (w.kind === 'stake') row(s, { title: `Police waiting at ${w.site.name}`, sub: `Stay ${H.K ? H.K.stakeRange : 90} m away. In ${left} game hours they give up and raid it. Choose for the way there.`, cls: 'heat-warrant', pick: () => { if (game.nav && game.nav.setWaypoint) { try { game.nav.setWaypoint(w.site.x, w.site.z, `Police at ${w.site.name}`); } catch (e) { /* no route */ } } phone.hide(); } }).dataset.act = 'warrant';
                else row(s, { title: 'Every patrol has your face', sub: `For ${left} more game hours: keep away from patrol cars.`, cls: 'heat-warrant', off: true }).dataset.act = 'warrant';
            }
            head(s, 'Cases');
            const open = i.cases.filter((c) => c.state === 'open' || c.state === 'warrant');
            if (!open.length) line(s, 'No open cases. Big jobs (heists, bank jobs) start one.');
            for (const c of open) {
                const r = row(s, { title: c.title, sub: `${c.progress} % · ${c.evidence}`, right: c.state === 'warrant' ? 'WARRANT' : `${c.progress} %`, pick: () => detail(c.id) });
                r.dataset.case = String(c.id);
                bar(r.sEl, c.progress, c.progress >= 80 ? '#ff3b30' : c.progress >= 50 ? '#ffc837' : '#00abeb');
            }
            const closed = i.cases.filter((c) => c.state !== 'open' && c.state !== 'warrant').slice(-3);
            for (const c of closed) row(s, { title: c.title, sub: STATE[c.state] || c.state, off: true });
            head(s, 'Counties');
            for (const c of i.counties) {
                const r = row(s, { title: c.name, sub: c.tierName, right: String(c.heat), off: true });
                r.dataset.county = String(c.i);
                bar(r.sEl, c.heat, TIER_COLORS[c.tier]);
            }
            head(s, 'Police news');
            if (!i.news.length) line(s, 'Nothing in the news.');
            for (const n of i.news.slice(0, 5)) line(s, `Day ${n.day + 1}, ${String(n.hour % 24).padStart(2, '0')}:00 · ${n.text}`);
            head(s, 'How it works');
            line(s, HEAT_TIP);
            return null;
        },
    };
}
