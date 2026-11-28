// A deck of lines that does not repeat itself. Instead of picking a line at random (which
// says the same thing twice in a minute more often than anyone believes), each list of
// lines is a rotating deck: the cards that were played last go to the back, a window of
// the most recent plays is never drawn again, and a speaker does not say what they
// said a moment ago whatever the list.
//
// A line is a string or { t: text, ...tags }. Tags narrow when a line may be said:
//   p  persona      d  district      w  weather      h  time of day      f  what the player is doing
// (a tag may be one value or a list of values). A line with tags is drawn in preference to a
// plain one when the moment fits it, so a rainy-day line is said in the rain and a plain
// line fills in when nothing special fits. Plain lines are always enough to fill the
// window: Deck needs at least window + 1 of them (the tests check every list).
//
// Nothing here is called per frame; a draw is a short loop over the list.

export const TAGS = ['p', 'd', 'w', 'h', 'f'];

export const textOf = (l) => (typeof l === 'string' ? l : l.t);
const tagged = (l) => typeof l !== 'string' && TAGS.some((k) => l[k] !== undefined);

// Does a line fit the moment? ctx: { p, d, w, h, f: [flags] or a single flag }.
export function fits(line, ctx) {
    if (typeof line === 'string') return true;
    for (const k of TAGS) {
        const want = line[k];
        if (want === undefined) continue;
        const have = ctx ? ctx[k] : undefined;
        if (have === undefined || have === null) return false;
        const ws = Array.isArray(want) ? want : [want];
        if (Array.isArray(have)) { if (!ws.some((x) => have.includes(x))) return false; }
        else if (!ws.includes(have)) return false;
    }
    return true;
}

// The window for a list: how many of the latest plays are never drawn again. The plain
// lines decide it (the tagged ones are extras).
export function windowFor(lines) {
    let n = 0;
    for (const l of lines) if (!tagged(l)) n++;
    return Math.max(1, Math.min(10, Math.floor(n * 0.7)));
}

export class Deck {
    // lines: the list; rng: () => 0..1 (Math.random by default; the tests give a seeded one)
    constructor(lines, rng = Math.random, window = 0) {
        this.lines = lines;
        this.rng = rng;
        this.window = window || windowFor(lines);
        this.order = lines.map((_, i) => i);
        for (let i = this.order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = this.order[i]; this.order[i] = this.order[j]; this.order[j] = t; }
        this.hist = [];                 // the latest plays (indices), newest last
        this.stats = { draws: 0, relaxed: 0, tagged: 0 };
        this.last = -1;
    }

    // Draw a line: the text, or '' when the list is empty. recent: a Set of texts this
    // speaker said lately (they are skipped while anything else will do).
    draw(ctx, recent) {
        const L = this.lines, n = L.length;
        if (!n) return '';
        this.stats.draws++;
        const hist = this.hist, W = Math.min(this.window, n - 1);
        const inHist = (i) => { for (let k = Math.max(0, hist.length - W); k < hist.length; k++) if (hist[k] === i) return true; return false; };
        let pickT = -1, pickP = -1;
        const wantTagged = this.rng() < 0.7;
        const ord = this.order;
        // a pass over the deck from the front: the first line that fits, was not played in the window, and
        // is not one this speaker said lately
        for (let pass = 0; pass < 2 && pickT < 0 && pickP < 0; pass++) {
            for (let k = 0; k < ord.length; k++) {
                const i = ord[k], l = L[i];
                if (inHist(i)) continue;
                if (pass === 0 && recent && recent.has(textOf(l))) continue;
                if (!fits(l, ctx)) continue;
                if (tagged(l)) { if (pickT < 0) pickT = k; } else if (pickP < 0) pickP = k;
                if (pickT >= 0 && pickP >= 0) break;
            }
        }
        let k = wantTagged && pickT >= 0 ? pickT : pickP >= 0 ? pickP : pickT;
        if (k < 0) {
            // nothing fits outside the window: the line played longest ago that fits (never happens with enough plain lines)
            this.stats.relaxed++;
            for (let q = 0; q < ord.length; q++) if (fits(L[ord[q]], ctx)) { k = q; break; }
            if (k < 0) k = 0;
        }
        const i = ord[k];
        if (tagged(L[i])) this.stats.tagged++;
        // the card goes back into the second half of the deck, at a random place
        ord.splice(k, 1);
        const lo = Math.floor(ord.length / 2);
        ord.splice(lo + Math.floor(this.rng() * (ord.length - lo + 1)), 0, i);
        hist.push(i);
        if (hist.length > 16) hist.splice(0, hist.length - 16);
        this.last = i;
        return textOf(L[i]);
    }
}

// Many decks by name, with the memory of what each speaker said lately.
export class DeckBook {
    constructor(table, rng = Math.random) {
        this.table = table;                 // name -> list of lines
        this.rng = rng;
        this.decks = new Map();
        this.said = new Map();              // speaker -> [texts] (their last few)
        this.memory = 10;
    }
    deck(name) {
        let d = this.decks.get(name);
        if (!d) { const list = this.table[name]; if (!list) return null; d = new Deck(list, this.rng); this.decks.set(name, d); }
        return d;
    }
    // A line of the situation for this speaker in this moment; '' when there is none.
    pick(name, ctx, speaker) {
        const d = this.deck(name);
        if (!d) return '';
        let recent = null, mem = null;
        if (speaker !== undefined && speaker !== null) {
            mem = this.said.get(speaker);
            if (!mem) { mem = []; if (this.said.size > 400) this.said.clear(); this.said.set(speaker, mem); }
            recent = new Set(mem);
        }
        const text = d.draw(ctx, recent);
        if (mem && text) { mem.push(text); if (mem.length > this.memory) mem.shift(); }
        return text;
    }
}
