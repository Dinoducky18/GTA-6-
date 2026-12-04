// The dialogue: every line the game can say, in one table of situations, and the way a line
// is chosen. A situation is a name ('char.Mara.hurt', 'ped.greet', 'cop.rise' ...); a line is
// drawn from its deck (audio/deck.js: no line again within a window, a speaker does not
// repeat what they said lately, lines with a tag are said when the moment fits them).
//
// Pure data and logic: nothing here touches the browser or the game, so the tests run it
// in node (web/test/dialogue.mjs). What the game looks at to say "it is raining" or "this is
// a worker" is in dialogue_ctx.js.

import { DeckBook, textOf } from '../audio/deck.js';
import { CHAR_LINES, SITUATIONS } from './dialogue_chars.js';
import { PED, DRIVER, COP, SHOP, VENUE, JOB } from './dialogue_npc.js';
import { LEAD, TIP, HELLO, GREET, RECEIPT, TAXI_CHAT, LIFT_SETS } from './dialogue_phone.js';
import { CITYMAP, CITY_DEF } from '../data/cities/index.js';

export { SITUATIONS };
export const PLAYERS = ['Mara', 'Dez', 'Lena', 'Tomas'];

// every situation's list of lines, by name
export function buildTable() {
    const T = {};
    for (const [who, sits] of Object.entries(CHAR_LINES)) for (const [s, list] of Object.entries(sits)) T[`char.${who}.${s}`] = list;
    const add = (prefix, o) => { for (const [k, list] of Object.entries(o)) T[`${prefix}.${k}`] = list; };
    add('ped', PED); add('driver', DRIVER); add('cop', COP); add('shop', SHOP); add('venue', VENUE); add('job', JOB);
    add('msg.lead', LEAD); add('phone.hello', HELLO); add('receipt', RECEIPT);
    T['msg.tip'] = TIP; T['phone.greet'] = GREET; T['taxi.chat'] = TAXI_CHAT;
    // (round 21) a city's own lines (data/cities/<id>.js `lines`: { 'ped.greet': [...], 'driver.honk': [...] ... }), said among the others
    if (CITYMAP && CITY_DEF.lines) for (const [k, list] of Object.entries(CITY_DEF.lines)) if (Array.isArray(list)) T[k] = (T[k] || []).concat(list);
    return T;
}
export const TABLE = buildTable();
export { LIFT_SETS };

// the personas of townsfolk, from the roster id a face comes from ('office_04', 'jogger_02' ...)
const PERSONA = { office: 'suit', builder: 'worker', mechanic: 'worker', farmer: 'worker', chef: 'worker', medic: 'worker', shop: 'worker', pilot: 'worker', jogger: 'jogger', tourist: 'tourist', student: 'student', pensioner: 'elder', biker: 'tough', street: 'tough', police: 'worker' };
export const PERSONAS = ['suit', 'worker', 'student', 'elder', 'tourist', 'jogger', 'tough', 'local'];
export function personaOf(look, slot = 0) {
    const id = look && look.id;
    if (typeof id === 'string') { const k = id.split('_')[0]; if (PERSONA[k]) return PERSONA[k]; }
    return PERSONAS[Math.abs(slot | 0) % PERSONAS.length];
}
// how old a persona sounds
export const AGE_OF = { elder: 'elder', student: 'young', jogger: 'young', suit: 'adult', worker: 'adult', tourist: 'adult', tough: 'adult', local: 'adult' };

// the hour as a part of the day
export function partOfDay(h) { return h >= 4 && h < 11.5 ? 'morning' : h >= 11.5 && h < 18 ? 'day' : h >= 18 && h < 22.5 ? 'evening' : 'night'; }

// {x} in a line, filled; and the first letter a capital
export function fill(text, vars) {
    // (a name that starts a sentence is capitalised: "Look at that. the tower" -> "The tower")
    let s = vars ? text.replace(/\{(\w+)\}/g, (m, k, off, all) => {
        if (vars[k] === undefined) return m;
        const v = String(vars[k]);
        return off === 0 || /[.!?]\s$/.test(all.slice(0, off)) ? v.charAt(0).toUpperCase() + v.slice(1) : v;
    }) : text;
    if (s && !(vars && vars.nocap) && /^[a-z]/.test(s)) s = s[0].toUpperCase() + s.slice(1);
    return s;
}

export class Dialogue {
    constructor(rng = Math.random, table = TABLE) {
        this.table = table;
        this.book = new DeckBook(table, rng);
        this.rng = rng;
    }
    // A line of a situation, said by speaker, for this moment: ctx { p, d, w, h, f }, vars for {x}.
    line(name, ctx, speaker, vars) {
        const t = this.book.pick(name, ctx, speaker);
        return t ? fill(t, vars) : '';
    }
    // one of the four, in a situation
    char(who, sit, ctx, vars) { return this.line(`char.${who}.${sit}`, ctx, who, vars); }
    count(name) { const l = this.table[name]; return l ? l.length : 0; }
}

// A line from a "A|B" pair: [what the first says, what the other answers]
export const pairOf = (t) => { const i = t.indexOf('|'); return i < 0 ? [t, ''] : [t.slice(0, i), t.slice(i + 1)]; };
export { textOf };
