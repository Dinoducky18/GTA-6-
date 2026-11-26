// Bank: the money now and the last twenty sums in and out (phone.js notes every change
// of game.money and what it seems to have been for), and, when the properties piece is
// in the game (game.property), what each property owned has earned, to collect.

import { row, line, head, el, money, clock, ICON } from './kit.js';

export function bankApp(game, phone) {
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
    return { id: 'bank', name: 'Bank', icon: ICON.bank, open };
}
