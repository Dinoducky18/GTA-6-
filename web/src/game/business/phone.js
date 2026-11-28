// The phone's "Businesses" app (business/index.js adds it the first second after the
// phone is there). What is shown:
//   home      the played character's businesses: a day's takings, what waits in each
//             safe (Collect), a raid or low stock flagged; "Collect everything"; the
//             businesses for sale; what happened lately
//   a business  the safe, takings a day and right now, a chart of the last seven game
//             days, the manager, the five upgrades (each a row: Enter buys the next level),
//             its jobs (missions), the way there
// Built from the phone's own kit (rows and cards), so the arrows, Enter and the mouse work
// as in every app. The HTML is written when a screen opens, and again after a choice.

import { row, line, head, el, money, dist, ICON } from '../phone/kit.js';

const BAR = '#00abeb', TODAY = '#ffc837', NAVY = '#051a53';

// Seven bars, oldest first, today last (an inline SVG: no canvas, nothing per frame).
export function chartSvg(values, w = 240, h = 92) {
    const max = Math.max(1, ...values), n = values.length, gap = 6, bw = (w - gap * (n + 1)) / n, base = h - 16;
    let bars = '';
    values.forEach((v, i) => {
        const bh = Math.max(v > 0 ? 2 : 0, Math.round((v / max) * (base - 14)));
        const x = gap + i * (bw + gap), y = base - bh;
        bars += `<rect x="${x.toFixed(1)}" y="${y}" width="${bw.toFixed(1)}" height="${bh}" rx="2" fill="${i === n - 1 ? TODAY : BAR}"/>`;
        bars += `<text x="${(x + bw / 2).toFixed(1)}" y="${h - 4}" font-size="9" text-anchor="middle" fill="currentColor" opacity="0.7">${i === n - 1 ? 'today' : `-${n - 1 - i}`}</text>`;
    });
    const top = `<text x="${w - 2}" y="10" font-size="9" text-anchor="end" fill="currentColor" opacity="0.7">best ${money(max)}</text>`;
    return `<svg class="biz-chart" viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Earnings of the last seven game days"><line x1="0" y1="${base + 0.5}" x2="${w}" y2="${base + 0.5}" stroke="${NAVY}" stroke-opacity="0.35"/>${bars}${top}</svg>`;
}

const dots = (n) => '●'.repeat(n) + '○'.repeat(3 - n);

export function businessApp(game, phone) {
    const B = () => game.business;
    const say = (r) => { if (r !== true && game.ui && game.ui.message) game.ui.message(String(r), 3); return r === true; };
    const near = (x, z) => { const p = game.playerPos(); return Math.hypot(x - p.x, z - p.z); };

    const detail = (id) => phone.push('Business', (s) => {
        const b = B(), i = b && b.info(id);
        if (!i || !i.owned) { line(s, 'Not yours.'); return null; }
        const c = el('div', 'ph-card', null, s);
        el('div', 'ph-big', money(i.cash), c);
        el('div', 'ph-note', `in the safe of ${money(i.cap)}. ${i.label}, ${i.district}. ${dist(near(i.x, i.z))} away.`, c);
        const stats = el('div', 'ph-note biz-stats', null, c);
        stats.textContent = `About ${money(i.day)} a day, ${money(i.now)} an hour right now (${i.busy}). District ${pct(i.factors.trade)}, weather ${pct(i.factors.weather)}, reputation ${pct(i.factors.rep)}, upgrades ${pct(i.factors.upgrades)}${i.stockLow ? `, stock low for ${i.stockHours} h` : ''}${i.manager ? ', manager keeps 10 %' : ''}.`;
        const ch = el('div', 'biz-chartbox', null, s);
        ch.innerHTML = chartSvg(i.history);
        ch.dataset.history = i.history.join(',');
        if (i.mine && i.cash > 0) row(s, { title: `Collect ${money(i.cash)}`, sub: 'Into your account', icon: '$', pick: () => { say(game.property.collect(id)); phone.render(); } }).dataset.act = 'collect';
        if (!i.mine) { line(s, `${i.owner} runs it: only they collect, upgrade and do its jobs.`); return null; }
        head(s, 'Manager');
        if (i.manager) row(s, { title: 'Your manager', sub: 'Empties the safe into your account every game hour. Choose to let go.', right: 'Hired', pick: () => { say(b.fire(id)); phone.render(); } }).dataset.act = 'fire';
        else row(s, { title: 'Hire a manager', sub: 'Collects for you every game hour, keeps a tenth, rings sooner in a raid', right: money(i.managerCost), off: game.money < i.managerCost, pick: () => { say(b.hire(id)); phone.render(); } }).dataset.act = 'hire';
        head(s, `Upgrades (raid risk ${i.risk} % a day, guards stop ${i.guards} %)`);
        for (const u of i.upgrades) {
            const r = row(s, { title: `${u.name} ${dots(u.level)}`, sub: u.level < 3 ? `Next: ${u.next}. ${u.what}.` : `${u.what}. Done.`, right: u.level < 3 ? money(u.cost) : '', off: u.level >= 3 || game.money < u.cost, pick: () => { say(b.upgrade(id, u.key)); phone.render(); } });
            r.dataset.up = u.key;
        }
        head(s, 'Jobs');
        for (const J of i.jobs) {
            const r = row(s, { title: J.title, sub: `${J.what}.${J.reward ? ` Pays ${money(J.reward)}.` : ''} Takings +50 % for a day.`, icon: ICON.jobs, pick: () => { phone.hide(); say(b.startMission(id, J.i)); } });
            r.dataset.job = String(J.i);
        }
        row(s, { title: 'Show the way', sub: 'Sets the waypoint', icon: ICON.map, pick: () => { if (game.nav) game.nav.setWaypoint(i.x, i.z, i.name); } }).dataset.act = 'way';
        line(s, `Collected so far ${money(i.collected)}; spent on it ${money(i.spent)}. Raids stopped ${i.raids.won}, lost ${i.raids.lost}.`);
        return null;
    });

    const forSale = () => phone.push('For sale', (s) => {
        const P = game.property, b = B();
        const list = P.sites.filter((q) => q.type === 'biz' && !P.own[q.id]).map((q) => b.info(q.id)).map((i) => ({ ...i, d: near(i.x, i.z) })).sort((a, z) => a.price - z.price);
        if (!list.length) { line(s, 'Every business is owned.'); return null; }
        for (const i of list) {
            const r = row(s, { title: i.name, sub: `${i.label}, about ${money(i.day)} a day, ${dist(i.d)}`, right: money(i.price), icon: '$', pick: () => {
                if (game.money < i.price) { if (game.nav) game.nav.setWaypoint(i.x, i.z, i.name); say(`Not enough money (it costs ${money(i.price)}): the way is set`); return; }
                if (say(P.buy(i.id))) phone.back();
            } });
            r.dataset.sale = i.id;
        }
        return null;
    });

    const open = (s) => {
        const b = B();
        if (!b) { line(s, 'No businesses here.'); return null; }
        const t = b.totals();
        const c = el('div', 'ph-card', null, s);
        el('div', 'ph-big', `${money(t.day)} a day`, c);
        el('div', 'ph-note', `${t.n} business${t.n === 1 ? '' : 'es'} · ${money(t.cash)} waiting in the safes${t.managers ? ` · ${t.managers} with a manager` : ''}`, c);
        c.dataset.total = String(t.day);
        if (t.cash > 0) row(s, { title: `Collect everything`, sub: `${money(t.cash)} into your account`, icon: '$', pick: () => { const r = b.collectAll(); if (r && r.sum) game.ui.message(`${money(r.sum)} collected from ${r.n} safe${r.n === 1 ? '' : 's'}`, 3); else say(r); phone.render(); } }).dataset.act = 'collectall';
        const mine = b.mine();
        if (mine.length) head(s, 'Yours');
        else line(s, 'You own no business yet. Buy one below, or walk up to a "For sale" sign.');
        for (const site of mine) {
            const i = b.info(site.id);
            const raid = b.raids.cur && b.raids.cur.site === site;
            const flags = raid ? ' · RAID!' : i.stockLow ? ' · stock low' : i.manager ? ' · managed' : '';
            const r = row(s, { title: i.name, sub: `${money(i.day)} a day · ${money(i.cash)} in the safe${flags}`, right: i.cash > 0 && !i.manager ? 'Collect' : '', icon: '$', cls: raid ? 'biz-raid' : '', pick: () => detail(site.id) });
            r.dataset.biz = site.id;
            r.dataset.day = String(i.day);
            r.dataset.cash = String(i.cash);
        }
        row(s, { title: 'Buy a business', sub: 'Every business for sale, cheapest first', icon: ICON.house, pick: forSale }).dataset.act = 'forsale';
        if (b.log.length) {
            head(s, 'Lately');
            for (const e of b.log.slice(0, 5)) line(s, `${e.text}${e.d ? ` (${e.d > 0 ? '+' : '-'}${money(Math.abs(e.d))})` : ''}`);
        }
        // (twice a second while it shows: the safes fill)
        return { tick: () => { const card = s.querySelector('.ph-card .ph-note'); if (card) { const t2 = b.totals(); card.textContent = `${t2.n} business${t2.n === 1 ? '' : 'es'} · ${money(t2.cash)} waiting in the safes${t2.managers ? ` · ${t2.managers} with a manager` : ''}`; } } };
    };
    return { id: 'business', name: 'Businesses', icon: ICON.stats, open, badge: () => { const b = B(); return b && b.raids.cur ? 1 : 0; } };
}

const pct = (f) => { const p = Math.round((f - 1) * 100); return p === 0 ? 'even' : `${p > 0 ? '+' : ''}${p} %`; };
