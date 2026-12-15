// Cash App (lettering only; internal id 'bank'): the money now and the last twenty sums in and out (phone.js notes every change
// of game.money and what it seems to have been for), and, when the properties piece is
// in the game (game.property), what each property owned has earned, to collect; and money
// sent to the other three characters (it leaves this character's account and is theirs when
// they are played).

import { row, line, head, el, money, clock, ICON } from './kit.js';

const AMOUNTS = [100, 500, 1000, 5000, 20000];      // (round 31: 2026 dollars: sums to match the 2026 cash a character has)

export function bankApp(game, phone) {
    // send money to one of the other three
    const send = (c) => phone.push(`Send to ${c.def.short || c.name}`, (s) => {
        line(s, `${c.name} has ${money(c.money)}. You have ${money(game.money)}.`);
        for (const a of AMOUNTS) {
            const r = row(s, { title: `Send ${money(a)}`, sub: game.money >= a ? 'At once, no fee' : 'Not enough money', off: game.money < a, pick: () => {
                if (game.money < a) { game.ui.message('Not enough money', 2.5); return; }
                phone.pay(a, `Sent to ${c.def.short || c.name}`);
                c.money = Math.round((c.money || 0) + a);
                phone.sent = (phone.sent || 0) + a;
                game.ui.toast(`Cash App: ${money(a)} sent to *${c.name}*`, { kind: 'good', key: 'cash', secs: 3 });
                if (game.audio && game.audio.ok) game.audio.cash();
                phone.back();
            } });
            r.dataset.amount = a;
        }
        return null;
    });
    const open = (s) => {
        const who = game.roster ? game.roster.cur.name : 'Account';
        const top = el('div', 'ph-balance', null, s);
        el('span', null, who, top);
        const sum = el('b', null, money(game.money), top);
        // property income (the properties piece, if it is there)
        const P = game.property;
        if (P && typeof P.list === 'function') {
            let list = [];
            try { list = (P.list() || []).filter((p) => p && p.owned); } catch (e) { list = []; }
            if (list.length) {
                head(s, 'Property income');
                for (const p of list) {
                    const cash = Math.round(p.cash || 0);
                    row(s, { title: p.name || 'Property', sub: `${money(p.income || 0)} a day${cash > 0 ? `, ${money(cash)} waiting` : ''}`, right: cash > 0 && p.mine ? 'Collect' : '', off: !(cash > 0 && p.mine) || typeof P.collect !== 'function', pick: () => { try { const r = P.collect(p.id); if (r !== true && typeof r === 'string') game.ui.message(r, 3); } catch (e) { console.warn(e); } phone.render(); } });
                }
            }
        }
        const R = game.roster;
        if (R) {
            head(s, 'Send money');
            for (const c of R.chars) {
                if (c.i === game.who) continue;
                row(s, { title: c.name, sub: `Has ${money(c.money || 0)}`, icon: (c.def.short || c.name).charAt(0), right: 'Send', pick: () => send(c) }).dataset.send = c.def.id;
            }
        }
        head(s, 'Last in and out');
        if (!phone.ledger.length) line(s, 'Nothing yet. Every sum paid or received shows here.');
        for (const l of phone.ledger) {
            const r = el('div', `ph-led ${l.d > 0 ? 'in' : 'out'}`, null, s);
            el('span', null, `${clock(l.hour)}  ${l.why}${l.who ? ` (${l.who})` : ''}`, r);
            el('b', null, `${l.d > 0 ? '+' : '-'}${money(Math.abs(l.d))}`, r);
        }
        let n = phone.ledger.length, m = Math.round(game.money);
        // the balance and a new line, as they change (twice a second at most)
        return { tick: () => { if (phone.ledger.length !== n) { n = phone.ledger.length; phone.render(); } else if (Math.round(game.money) !== m) { m = Math.round(game.money); sum.textContent = money(m); } } };
    };
    return { id: 'bank', name: 'Cash App', icon: ICON.bank, open };
}
