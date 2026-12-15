// Clothes shops, barbers and tattoo parlours for the four who can be played, and what
// each of them owns and has on.
//
//   game.style.openWardrobe()         what the played character owns, to change into (a
//                                     home, a safehouse); saved outfits by name
//   game.style.open(site)             a shop of game.style.sites
//   game.style.dress(i, look, old)    writes character i's clothes, hair and ink into a
//                                     look (roster.js lookOf calls it): the old fields the
//                                     figures of blocks and other code read (shirt, pants,
//                                     sleeves, shorts, shoes, hair, hairStyle, hat) and
//                                     look.style, which both kinds of figure draw
//   game.style.describe(i)            a few words on what they have on (the save's line)
//   game.style.sites                  the shops: { id, kind, band, name, x, z, county, place }
//
// The shops are placed by rule (stylesites.js). Each is a marker at a door: E opens it.
// When the buildings round it are known, the nearest that suits becomes the shop
// (world/interiors: a counter and its keeper, rails, mirrors, barber's chairs), and the
// marker moves to its door; its counter, rails and chairs open the same screen.
//
// The screen stands at the right; the character stands in the rest of the picture and
// the camera goes round them (drag with the mouse, or the right stick). Choosing a thing
// tries it on; nothing is paid until Buy. What is bought is owned for good and can be
// put on again at home.
//
// Saved as `style` in the save: per character what is owned, what is on, hair, ink and
// the named outfits. A save without it starts each of them in their own clothes.

import * as THREE from 'three';
import { ITEMS, ITEM, BANDS, CATS, SLOTS, SLOT_NAMES, STARTING, TOP_MESH, SET_CUTS, SET_COLORS, LEGS_MESH, LEG_CUT, TOP_BLOCK, UNLOCKS, HAIR_NAMES, HAIR_PRICE, HAIR_COLORS, BEARDS, BROWS, BARBER_DEFAULT, colorName } from './styledata.js';
import { DESIGNS, DESIGN, PLACES, PLACE, REMOVAL, fits, designCanvas, bakeInk } from './tattoos.js';
import { planStyleSites } from './stylesites.js';
import { rosterEntry, legacyMesh, HAIR_STYLES } from './humanroster.js';
import { OUTFITS } from '../crime/record.js';
import { applyBrands, brandSites, BRANDS } from '../data/clothing_brands.js';
import { logoDataURL, logoCanvas } from '../data/logos.js';
import { usd } from './prices.js';
import { itemLogos } from './clothlogos.js';      // ROUND 12 LOGOS: brand marks on worn clothes

const $ = (id) => document.getElementById(id);
const cash = (v) => `$${Math.round(v).toLocaleString('en-US')}`;
// (round 31: 2026 dollars, prices.js) a big buy and a rich-looking outfit, by the old clothes prices x 'retail'
const BIG_BUY = usd('retail', 400), RICH_WORN = usd('retail', 2000);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hex = (c) => `#${(c >>> 0).toString(16).padStart(6, '0').slice(-6)}`;
const IDS = ['mara', 'dez', 'lena', 'tomas'];
const mix = (a, b, t) => { const k = (s) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t); return (k(16) << 16) | (k(8) << 8) | k(0); };
const lumOf = (c) => (((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.55 + (c & 255) * 0.15) / 255;
const DENIM = 0x3c5a80, SHOE_OWN = { shoes01: 0x6a4428, shoes02: 0x7a7c80, shoes03: 0x1c1c1e, shoes04: 0x141414, shoes05: 0xe8e8e8, shoes06: 0x2a4a8a };
const LONG_HAIR = new Set(['long', 'bob', 'ponytail', 'braids', 'bun', 'dreads', 'curls', 'afro']);
const LEGACY_BLOCK = { hoodie: { jacket: 1 }, track: { jacket: 1 }, parka: { jacket: 1 }, hivis: { jacket: 1 }, suit: { jacket: 2 }, overalls: { bib: 1 }, chinos: { collar: 1 }, beach: {} };
const KIND = { clothes: 'clothes shop', barber: 'barber: hair, beards, eyebrows', tattoo: 'tattoo parlour: ink, and its removal' };
const COLOR = { clothes: '#ff9ecb', barber: '#8fe0ff', tattoo: '#c9a0ff' };
const SIGN = { clothes: { bg: '#2a0b3d', color: '#ff9ecb' }, barber: { bg: '#f4f8ff', color: '#b0121a' }, tattoo: { bg: '#101014', color: '#c9a0ff' } };
const RING_R = 240, BEAM_R = 520, MAXR = 8, MAXB = 12;
// where the camera looks for what is being chosen: [height of the point (of a figure 1 m... of unit height), distance, turn (radians, 0 in front) or null]
const VIEW = {
    all: [0.98, 3.3, null], tops: [1.22, 2.3, null], jackets: [1.22, 2.3, null], trousers: [0.7, 2.6, null], shorts: [0.7, 2.6, null], shoes: [0.28, 1.9, 0.5], hats: [1.6, 1.25, 0.35], glasses: [1.6, 1.1, 0.25],
    bags: [1.2, 2.3, 2.5], masks: [1.58, 1.15, 0.3], gloves: [0.92, 1.5, 0.7], head: [1.6, 1.2, 0.3],
    armLU: [1.3, 1.35, 1.25], armRU: [1.3, 1.35, -1.25], armLF: [1.05, 1.3, 1.2], armRF: [1.05, 1.3, -1.2], chest: [1.32, 1.5, 0], back: [1.32, 1.6, Math.PI], neck: [1.52, 1.0, 1.35], legL: [0.36, 1.5, 1.1], legR: [0.36, 1.5, -1.1],
};
const GREET = {
    clothes: [['Welcome to %s. Have a look round.', 'Morning. Shout if you need a size.', 'Everything on the rails is as priced.'], ['Welcome. Do take your time.', 'Good day. May I show you anything?']],
    barber: ['Take a seat. What will it be?', 'Short back and sides, or something braver?', 'Chair is free. Sit down.'],
    tattoo: ['Thinking of some ink? Take your time.', 'Have a look through the designs.', 'It only hurts a little. Mostly.'],
    rich: ['That outfit cost more than my car.', 'Somebody has been shopping. It suits you.', 'Now that is how to dress.'],
    richDesigner: ['You wear it well. One of ours, I think?', 'Impeccable. We have more in that line.'],
    mask: ['You can take that off your face in here, friend.', 'I would rather see who I am serving.'],
};
const _box = [0, 0, 0], _m = new THREE.Matrix4(), _c = new THREE.Color(), _r = new THREE.Vector3(), _t = new THREE.Vector3(), _w = new THREE.Vector3();

export class Style {
    constructor(game) {
        this.game = game;
        this.perfName = 'style';
        this.ver = 1;
        this.cache = [null, null, null, null];
        this.inkKey = ['', '', '', ''];
        this.mode = null;            // the screen that is open: 'clothes', 'barber', 'tattoo', 'wardrobe'
        this.draft = null;
        this.tab = 'tops'; this.place = 'armLU';
        this.yaw = 0.5; this.yawGoal = null; this.zoom = 1; this.drag = null; this.idle = 0;
        this.near = []; this.nearT = 0; this.tickT = 0; this.bindT = 0;
        this.greeted = new Map();
        this.maskNote = false;
        this.lookAt = new THREE.Vector3();      // where the character looks while the screen is open: straight ahead, as into a mirror
        this.handsFree = true;                  // (people.js: nothing held while it is open)
        this.reset();
        this.sites = [];
        applyBrands(ITEMS, ITEM);           // real brand names on the clothes, a few new ones (data/clothing_brands.js)
        try { this.placeShops(); } catch (e) { console.warn('style: the shops could not be placed', e); }
        this.buildScreen();
        this.hookInteriors();
    }

    // ------------------------------------------------------------------ what each of the four owns and wears
    fresh(i) {
        const e = rosterEntry(IDS[i]), o = (e && e.own) || {};
        const beard = o.beard && o.beard !== 'none' ? o.beard : 'none';
        return { owned: new Set(Object.values(STARTING[i]).filter(Boolean)), worn: { ...STARTING[i] }, hair: { style: o.hairStyle || 'short', color: o.hairColor ?? 0x1f1610, beard, brow: o.brow || 0 }, tats: {}, sets: [] };
    }
    reset() { this.chars = [0, 1, 2, 3].map((i) => this.fresh(i)); this.changed(); }
    // What a save holds, taken with care: anything it does not know is left out.
    load(data) {
        this.reset();
        const list = data && typeof data === 'object' && Array.isArray(data.chars) ? data.chars : null;
        if (list) this.chars.forEach((c, i) => {
            const d = list[i];
            if (!d || typeof d !== 'object') return;
            if (Array.isArray(d.owned)) for (const id of d.owned) if (ITEM.has(id)) c.owned.add(id);
            const worn = (w, into) => { if (!w || typeof w !== 'object') return; for (const s of SLOTS) { const id = w[s]; if (id === null && s !== 'legs' && s !== 'shoes' && (s !== 'top' || !this.isFemale(i))) into[s] = null; else if (typeof id === 'string' && ITEM.has(id) && ITEM.get(id).slot === s && this.suits(ITEM.get(id), i)) into[s] = id; } };
            worn(d.worn, c.worn);
            for (const s of SLOTS) if (c.worn[s]) c.owned.add(c.worn[s]);
            if (d.hair && typeof d.hair === 'object') {
                if (HAIR_STYLES.includes(d.hair.style)) c.hair.style = d.hair.style;
                if (Number.isFinite(d.hair.color)) c.hair.color = d.hair.color & 0xffffff;
                if (BEARDS.some((b) => b[0] === d.hair.beard)) c.hair.beard = d.hair.beard;
                if (Number.isFinite(d.hair.brow)) c.hair.brow = Math.max(0, Math.min(3, d.hair.brow | 0));
            }
            if (d.tats && typeof d.tats === 'object') for (const p of PLACES) if (typeof d.tats[p.id] === 'string' && fits(d.tats[p.id], p)) c.tats[p.id] = d.tats[p.id];
            if (Array.isArray(d.sets)) for (const s of d.sets.slice(0, 12)) { if (!s || typeof s.name !== 'string') continue; const w = { ...c.worn }; worn(s.worn, w); c.sets.push({ name: s.name.slice(0, 24), worn: w }); }
        });
        this.changed();
    }
    serialize() {
        return { v: 1, chars: this.chars.map((c) => ({ owned: [...c.owned], worn: { ...c.worn }, hair: { ...c.hair }, tats: { ...c.tats }, sets: c.sets.map((s) => ({ name: s.name, worn: { ...s.worn } })) })) };
    }
    // A new game or a loaded one (before the roster dresses anybody).
    started(data) {
        if (this.mode) this.close(true);
        if (data) this.load(data); else this.reset();
        for (let i = 0; i < 4; i++) this.ink(i);
        this.greeted.clear();
    }
    get who() { return this.game.who || 0; }
    get cur() { return this.chars[this.who]; }
    isFemale(i) { const e = rosterEntry(IDS[i]); return !!(e && e.female); }
    // Is this item cut for this character?
    suits(it, i) { return it.for !== 'f' || this.isFemale(i); }
    locked(it) { if (!it.unlock) return null; const u = UNLOCKS[it.unlock]; if (!u) return null; let ok = false; try { ok = !!u.test(this.game); } catch (e) { ok = false; } return ok ? null : u.text; }
    // what is shown: the screen's choices while it is open on that character
    view(i) { return this.draft && i === this.draftWho ? this.draft : this.chars[i]; }
    changed() { this.ver++; }

    // ------------------------------------------------------------------ the look
    // Everything a figure needs of character i, worked out once per change.
    styleOf(i, old, skin = 0xc68c64) {
        // (in the tattooist's chair the arms and the calves are bare, a man's chest and back too; in the
        // barber's chair the hat and the mask are off)
        const inking = this.mode === 'tattoo' && i === this.draftWho, shorn = this.mode === 'barber' && i === this.draftWho;
        if (inking || shorn) old = null;
        const key = `${this.ver}|${old ? old.id : ''}|${inking ? 1 : shorn ? 2 : 0}`;
        let c = this.cache[i];
        if (c && c.key === key) return c;
        const S = this.view(i), W = S.worn, female = this.isFemale(i), e = rosterEntry(IDS[i]) || {};
        const top = ITEM.get(W.top) || null, legs = ITEM.get(W.legs) || ITEM.get(STARTING[i].legs), shoes = ITEM.get(W.shoes) || ITEM.get(STARTING[i].shoes);
        const mask = inking || shorn ? null : ITEM.get(W.mask), glasses = ITEM.get(W.glasses), bag = inking ? null : ITEM.get(W.bag), gloves = ITEM.get(W.gloves);
        // (a balaclava covers the head: no hat shows with it)
        const hat = inking || shorn || (mask && mask.kind === 'balaclava') ? null : ITEM.get(W.hat);
        // --- the cut (the skinned people): one mesh of the pack, sleeves and legs worn short
        const cut = top ? top.cut : 'tee', tb = TOP_BLOCK[cut] || TOP_BLOCK.tee;
        // (no top: men only)
        let mesh = TOP_MESH[cut][female ? 1 : 0], sleeve = top ? top.sleeve || 0 : 0, leg = 0, bare = !female && (!top || inking);
        if (bare) mesh = TOP_MESH.tee[0];
        let topC = top ? top.color : 0xf0f0ee, botC = legs.color, shortLegs = false, skirt = false;
        let sl = top && top.sleeve ? (top.sleeve < 0.1 ? -1 : 0) : tb.sleeves;
        if (inking) {
            // a vest and shorts (a woman), or just shorts
            sl = -1; sleeve = 0.05; shortLegs = true;
            if (female) mesh = LEGS_MESH.hotpants; else leg = LEG_CUT.shorts;
        } else if ((cut !== 'overalls' && !SET_CUTS.has(cut)) || bare) {      // (round 10: a set, like overalls, brings its own bottoms)
            if (LEGS_MESH[legs.cut] && female) {
                mesh = LEGS_MESH[legs.cut]; shortLegs = legs.cut !== 'leggings'; skirt = legs.cut === 'skirt';
                // (a blouse, a sports top or a T-shirt in the colour of the top; its sleeves as short as the top's)
                sleeve = top && top.sleeve ? top.sleeve : sl < 1 && legs.cut === 'skirt' ? 0.3 : 0;
            } else if (legs.cut !== 'trousers') { leg = legs.leg || LEG_CUT.shorts; shortLegs = true; }
        }
        const isSet = SET_CUTS.has(cut) && !bare && !inking;
        if (isSet) { topC = null; botC = null; }      // (a set is worn as made: no dye; the blocks get its own colours, SET_COLORS)
        const F = { shirt: isSet ? SET_COLORS[mesh][0] : topC, pants: isSet ? SET_COLORS[mesh][1] : cut === 'overalls' && !bare && !inking ? topC : botC ?? DENIM, sleeves: sl > 0 ? 1 : 0, shorts: shortLegs, shoes: shoes.color ?? SHOE_OWN[shoes.mesh] ?? 0x202020 };
        const blk = { sleeves: sl, jacket: inking ? 0 : tb.jacket || 0, bib: inking ? 0 : tb.bib || 0, collar: inking ? 0 : tb.collar || 0, stripes: inking ? 0 : tb.stripes || 0, bare, legs: skirt ? 'skirt' : shortLegs ? (legs.cut === 'hotpants' || (legs.leg || 0.4) < 0.36 ? 'hot' : 'short') : 'long', boots: shoes.mesh === 'shoes03' };
        if (old) {
            // an outfit of the old clothes shops over it all: its cut and its two colours
            mesh = legacyMesh(e, old.id) || mesh; topC = old.shirt; botC = old.pants; sleeve = 0; leg = old.shorts && mesh !== 'female_casualsuit02' ? LEG_CUT.shorts : 0; bare = false;
            Object.assign(F, { shirt: old.shirt, pants: old.pants, sleeves: old.sleeves, shorts: old.shorts });
            Object.assign(blk, { sleeves: old.sleeves ? 1 : 0, jacket: 0, bib: 0, collar: 0, stripes: 0, bare: false, legs: old.shorts ? 'short' : 'long' }, LEGACY_BLOCK[old.id] || {});
        }
        // --- hair
        const H = S.hair, bd = BEARDS.find((b) => b[0] === H.beard) || BEARDS[0], beard = female ? 'none' : bd[0] === 'stubble1' ? 'stubble' : bd[0];
        const hatKind = hat ? hat.kind : null, covered = mask ? (mask.kind === 'balaclava' ? 2 : 1) : 0;
        F.hair = H.color;
        F.hairStyle = hatKind === 'peaked' ? 4 : hatKind ? 3 : H.style === 'bald' ? 2 : LONG_HAIR.has(H.style) ? 1 : 0;
        if (hat) F.hat = hat.c[0];
        // --- hats, glasses, bags, masks (props.js); the fedora is a mesh of the pack
        const props = [];
        for (const it of [hat, glasses, bag, mask]) if (it && it.kind !== 'fedora') props.push({ kind: it.kind, c: it.c });
        const stub = female ? 0 : bd[3], light = lumOf(F.shirt) > 0.45;
        Object.assign(blk, {
            hat: hat ? { kind: hat.kind, a: hat.kind === 'hardhat' || hat.kind === 'helmet' ? hat.c[2] : hat.c[0], b: hat.c[1] ?? hat.c[0] } : null,
            glasses: glasses ? { kind: glasses.kind, a: glasses.kind === 'shades' ? 0x101012 : glasses.c[1] } : null,
            bag: bag ? { kind: bag.kind, a: bag.c[0], b: bag.c[1] ?? bag.c[0] } : null, mask: mask ? { kind: mask.kind, a: mask.c[0], b: mask.c[1] ?? mask.c[0] } : null, gloves: gloves ? gloves.color : null,
            hair: covered === 2 ? 'bald' : H.style, hairC: H.color, beard: covered ? 'none' : beard, stubble: stub, stubbleC: mix(skin, H.color, 0.16 + 0.3 * stub), brow: H.brow, tats: this.blockInk(S.tats, skin),
            under: blk.jacket === 2 ? 0xf0f0ee : blk.bib ? (light ? 0x6a6d72 : 0xe8e4da) : light ? 0x2a2a2e : 0xd8d8d4, tie: lumOf(F.shirt) < 0.12 ? 0x7a2434 : 0x1a2440, dark: mix(F.shirt, 0x000000, 0.45),
        });
        const style = {
            mesh, top: topC, bottom: botC, sleeve, leg, bare, shoes: shoes.mesh, shoeColor: shoes.color, props, hat: hatKind, hatColor: hatKind === 'fedora' ? hat.c[0] : undefined, covered,
            hairStyle: H.style, hairColor: H.color, browColor: H.color, brow: H.brow, beard, stubble: female ? 0 : bd[3], ink: i, blk,
        };
        // ROUND 12 LOGOS: the brand marks the worn items put on the body (clothlogos.js draws them)
        style.logos = [];
        if (!inking) for (const it of [old ? null : top, old ? null : legs, shoes, hat]) itemLogos(it, style.logos, { bag: !!bag });
        c = this.cache[i] = { key, F, style };
        return c;
    }
    // tattoos as patches on the figures of blocks: [block, along it, kind, colour]
    blockInk(tats, skin) {
        const out = [];
        for (const p of PLACES) { const d = tats[p.id] && DESIGN.get(tats[p.id]); if (d) out.push([p.block[0], p.block[1], d.kind, mix(skin, 0x141c26, d.kind === 'sleeve' ? 0.6 : 0.85)]); }
        return out;
    }
    // Writes character i's look into `l` (roster.js lookOf). old: an outfit of crime/record.js OUTFITS they have on, or null.
    dress(i, l, old = null) {
        const c = this.styleOf(i, old, typeof l.skin === 'number' ? l.skin : undefined);
        Object.assign(l, c.F);
        l.style = c.style;
        return l;
    }
    // The ink layer of the skinned people (tattoos, gloves): painted again when it has changed.
    ink(i) {
        const pe = this.game.people, H = pe && pe.pool && pe.pool.humans;
        if (!H) return;
        const S = this.view(i), g = ITEM.get(S.worn.gloves), key = `${JSON.stringify(S.tats)}|${g ? g.color : ''}`;
        if (this.inkKey[i] === key) return;
        this.inkKey[i] = key;
        bakeInk(H, i, S.tats, g ? g.color : null);
    }
    // Something about character i changed: the figures that show them are made again.
    apply(i = this.who) {
        this.changed();
        this.ink(i);
        const g = this.game, R = g.roster;
        if (!R) return;
        if (i === g.who) R.applyLook();
        else { const c = R.chars[i]; if (c && c.actor && g.people) { g.people.release(c.actor); c.actor = null; R.nearT = 0; } }
    }
    // How much there is of everything (the test counts it).
    counts() {
        const cats = {};
        for (const it of ITEMS) cats[it.cat] = (cats[it.cat] || 0) + 1;
        return { items: ITEMS.length, bands: BANDS.map((b, k) => ITEMS.filter((it) => it.band === k).length), cats, locked: ITEMS.filter((it) => it.unlock).length, hair: HAIR_STYLES.length, hairColors: HAIR_COLORS.length, beards: BEARDS.length, brows: BROWS.length, designs: DESIGNS.length, places: PLACES.length, shops: this.sites.length };
    }
    worth(i = this.who) { let n = 0; const W = this.chars[i].worn; for (const s of SLOTS) { const it = ITEM.get(W[s]); if (it) n += it.price; } return n; }
    // A few words for the save slot: "navy suit jacket, grey trousers".
    describe(i = this.who) {
        const W = this.chars[i].worn, R = this.game.roster, c = R && R.chars[i];
        if (c && c.outfit && c.outfit !== 'own') { const o = OUTFITS.find((x) => x.id === c.outfit); if (o) return o.name.toLowerCase(); }
        const top = ITEM.get(W.top), legs = ITEM.get(W.legs), hat = ITEM.get(W.hat), mask = ITEM.get(W.mask);
        const parts = [top ? top.name : 'no shirt', top && top.cut === 'overalls' ? null : legs ? legs.name : null, hat ? hat.name : null, mask ? mask.name : null].filter(Boolean);
        // (lower case, but a brand keeps its capitals: "Gucci tailored jacket (midnight)")
        let line = parts.join(', ').toLowerCase();
        for (const b of BRANDS) line = line.split(b.toLowerCase()).join(b);
        return line;
    }

    // ------------------------------------------------------------------ the shops in the world
    placeShops() {
        const g = this.game, act = g.activities, W = g.world;
        const existing = [];
        if (act) { for (const m of act.markers) existing.push(m); if (act.map) for (const s of act.map.sites) existing.push(s); }
        if (g.bodyshop) for (const s of g.bodyshop.shops) existing.push(s);
        this.sites = brandSites(planStyleSites(W.plan, { existing }));      // (the clothes shops as brand stores)
        for (const s of this.sites) {
            s.r = 1.9; s.y = W.groundAt(s.x, s.z) + 0.1;
            s.hex = parseInt(COLOR[s.kind].slice(1), 16);
            s.what = s.kind === 'clothes' ? (s.store ? `clothes shop: ${s.brand}` : BANDS[s.band].kind) : KIND[s.kind];
            s.blip = { x: s.x, z: s.z, color: COLOR[s.kind], size: 4.5, cat: s.kind === 'clothes' ? 'styleshop' : s.kind, label: s.name, kind: s.what };
            // (the prompts, made once: nothing is put together per frame while standing at a door)
            s.hint = `E: ${s.name} (${s.kind === 'clothes' ? 'clothes: try them on, buy them, wear them' : s.kind === 'barber' ? 'hair, beards, eyebrows' : 'tattoos'})`;
            s.hintDrive = `${s.name}: get out and walk in`;
            if (g.parked) g.parked.clearAround(s.x, s.z, 3);
        }
        if (g.ui && g.ui.mapCategory) {
            g.ui.mapCategory('styleshop', { name: 'Clothes shops', kind: 'clothes shop', color: COLOR.clothes, icon: 'hanger', draw: (c) => { c.lineWidth = 0.22; c.strokeStyle = c.fillStyle; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.arc(0, -0.62, 0.22, Math.PI * 0.9, Math.PI * 2.35); c.lineTo(0, -0.2); c.lineTo(0.9, 0.5); c.lineTo(-0.9, 0.5); c.lineTo(0, -0.2); c.stroke(); } });
            g.ui.mapCategory('barber', { name: 'Barbers', kind: KIND.barber, color: COLOR.barber, icon: 'scissors', draw: (c) => { c.lineWidth = 0.2; c.strokeStyle = c.fillStyle; c.lineCap = 'round'; c.beginPath(); c.moveTo(-0.35, 0.35); c.lineTo(0.75, -0.8); c.moveTo(0.35, 0.35); c.lineTo(-0.75, -0.8); c.stroke(); c.beginPath(); c.arc(-0.5, 0.6, 0.27, 0, 7); c.moveTo(0.77, 0.6); c.arc(0.5, 0.6, 0.27, 0, 7); c.stroke(); } });
            g.ui.mapCategory('tattoo', { name: 'Tattoo parlours', kind: KIND.tattoo, color: COLOR.tattoo, icon: 'inkdrop', draw: (c) => { c.beginPath(); c.moveTo(0, -0.95); c.quadraticCurveTo(0.85, 0.1, 0.6, 0.5); c.quadraticCurveTo(0.35, 0.95, 0, 0.95); c.quadraticCurveTo(-0.35, 0.95, -0.6, 0.5); c.quadraticCurveTo(-0.85, 0.1, 0, -0.95); c.fill(); } });
        }
        // rings and columns of light for the shops near by: instances, two draw calls at most
        if (!act || !act.ringGeo) return;
        const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, opacity: 0.9 });
        const beamMat = act.map && act.map.beamMat ? act.map.beamMat : new THREE.ShaderMaterial({
            uniforms: { uK: { value: 0.16 } },
            vertexShader: 'varying float vH; varying float vD; varying vec3 vC; void main(){ vH = position.y / 60.0; vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0); vD = distance(wp.xz, cameraPosition.xz); vC = vec3(1.0);\n#ifdef USE_INSTANCING_COLOR\nvC = instanceColor;\n#endif\ngl_Position = projectionMatrix * viewMatrix * wp; }',
            fragmentShader: 'uniform float uK; varying float vH; varying float vD; varying vec3 vC; void main(){ float a = (1.0 - vH) * (1.0 - vH) * smoothstep(8.0, 30.0, vD) * uK; gl_FragColor = vec4(vC * a, 1.0); }',
            transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        });
        this.rings = new THREE.InstancedMesh(act.ringGeo, ringMat, MAXR);
        this.beams = new THREE.InstancedMesh(act.beamGeo, beamMat, MAXB);
        for (const m of [this.rings, this.beams]) { m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.name = 'style: shop markers'; g.scene.add(m); }
        for (let i = 0; i < MAXR; i++) this.rings.setColorAt(i, _c.set(0xffffff));
        for (let i = 0; i < MAXB; i++) this.beams.setColorAt(i, _c.set(0xffffff));
    }
    blips(out) { for (const s of this.sites) out.push(s.blip); }
    siteById(id) { return this.sites.find((s) => s.id === id) || null; }

    // The shops near the player: the list, and the instances of their rings and beams (twice a second).
    refresh(P) {
        const g = this.game, on = g.state === 'playing' && !(g.activities && g.activities.current);
        let nr = 0, nb = 0;
        this.near.length = 0;
        for (const s of this.sites) {
            const dx = s.x - P.x, dz = s.z - P.z, d2 = dx * dx + dz * dz;
            // (a shop that found no building while its land was still arriving looks again the next time the player comes)
            if (d2 > BEAM_R * BEAM_R) { if (s.noPlace) { s.noPlace = false; s.tries = 0; } continue; }
            if (d2 < 90 * 90) this.near.push(s);
            if (!on || !this.rings) continue;
            if (nb < MAXB) { _m.makeScale(s.r * 0.55, 1, s.r * 0.55); _m.setPosition(s.x, s.y, s.z); this.beams.setMatrixAt(nb, _m); this.beams.setColorAt(nb, _c.setHex(s.hex)); nb++; }
            if (d2 < RING_R * RING_R && nr < MAXR) { _m.makeScale(s.r, s.r, s.r); _m.setPosition(s.x, s.y + 0.15, s.z); this.rings.setMatrixAt(nr, _m); this.rings.setColorAt(nr, _c.setHex(s.hex)); nr++; }
        }
        if (!this.rings) return;
        this.rings.count = nr; this.beams.count = nb;
        this.rings.visible = nr > 0; this.beams.visible = nb > 0;
        if (nr) { this.rings.instanceMatrix.needsUpdate = true; this.rings.instanceColor.needsUpdate = true; }
        if (nb) { this.beams.instanceMatrix.needsUpdate = true; this.beams.instanceColor.needsUpdate = true; }
    }

    // A shop whose buildings have arrived takes the nearest that suits (a shop front first,
    // not somebody's home, not a place another system has), and its marker goes to the door.
    bind(s) {
        const g = this.game, I = g.interiors, P = g.places;
        if (s.place || s.noPlace || !I || !P || !I.reg || !I.reg.ready) return;
        const reg = I.reg, C = g.crimes && g.crimes.places;
        let best = -1, bs = 1e9;
        for (const id of reg.near(s.x, s.z, 70, [])) {
            if (reg.special.has(id) || P.taken.has(id) || id === g.progress.home) continue;
            const b = reg.rec(id), area = b.w * b.d;
            if (Math.min(b.w, b.d) < 7 || area < 55 || area > 1500 || b.h - (b.bury || 0) > 60) continue;
            const d = reg.dist(id, s.x, s.z);
            if (d > 55) continue;
            // (not a building the crimes have a use for: a shop to rob, a bank, a fence, a home)
            if (C && this.crimeHas(C, b)) continue;
            const score = d + Math.abs(area - 220) * 0.05 + ((b.flags & 1) ? 0 : 30);
            if (score < bs) { bs = score; best = id; }
        }
        if (best < 0) { s.tries = (s.tries || 0) + 1; if (s.tries > 12) s.noPlace = true; return; }
        const p = P.set(best, s.kind, s.name, { site: s.id, band: s.band, sign: s.sign ? { ...s.sign, scale: 1.9, logo: g.settings.logos !== false ? logoCanvas(s.store || s.brand, 128) : null } : { text: s.brand || s.name, ...SIGN[s.kind] } });
        if (!p) { s.noPlace = true; return; }
        s.place = p;
        s.x = p.x; s.z = p.z; s.y = g.world.groundAt(s.x, s.z) + 0.1;
        s.blip.x = s.x; s.blip.z = s.z;
        this.nearT = 0;
        if (g.parked) g.parked.clearAround(s.x, s.z, 3);
    }
    crimeHas(C, b) {
        for (const list of [C.stores, C.banks, C.hardware, C.clothes, C.fences, C.chops, C.homes]) for (const p of list || []) if (p && p.box && Math.abs(p.box.x - b.x) < 1 && Math.abs(p.box.z - b.z) < 1) return true;
        return false;
    }

    // ------------------------------------------------------------------ every frame
    // (in play the game calls its systems' update(dt, game); while this screen is open it
    // is the game's modal, and the game calls update(dt): the camera round the character)
    update(dt, game) {
        if (game === undefined) { this.preview(dt); return; }
        const g = game, P = g.playerPos();
        this.nearT -= dt;
        if (this.nearT <= 0) { this.nearT = 0.5; this.refresh(P); }
        this.bindT -= dt;
        if (this.bindT <= 0) { this.bindT = 1; for (const s of this.near) if (!s.place && !s.noPlace) { try { this.bind(s); } catch (e) { s.noPlace = true; console.warn('style: no building for', s.name, e); } break; } }
        // a covered face: the police keep looking for longer
        this.tickT -= dt;
        if (this.tickT <= 0) {
            this.tickT = 0.5;
            const pol = g.police, masked = !!this.cur.worn.mask;
            if (pol && pol.wanted > 0 && masked) {
                if (!pol.seen && pol.seenTimer > 0) pol.seenTimer = Math.max(0, pol.seenTimer - 0.5 * 0.4);
                if (!this.maskNote) { this.maskNote = true; g.ui.toast('A covered face draws eyes: the police keep looking for longer', { kind: 'wanted', key: 'mask', secs: 4 }); }
            } else if (!pol || pol.wanted === 0) this.maskNote = false;
            // walking into one of the shops: its keeper says a word
            const ins = g.interiors && g.interiors.inside, sp = ins && ins.o && ins.o.B ? ins.o.B.special : null, sid = sp && sp.site ? sp.site : null;
            if (sid !== this.insideId) { this.insideId = sid; const s = sid ? this.siteById(sid) : null; if (s && g.state === 'playing') this.greet(s); }
        }
        if (g.state !== 'playing' || (g.activities && g.activities.current)) return;
        for (let k = 0; k < this.near.length; k++) {
            const s = this.near[k];
            if (Math.abs(P.x - s.x) > s.r + 1 || Math.abs(P.z - s.z) > s.r + 1 || Math.abs(P.y - s.y) > 5) continue;
            if (Math.hypot(P.x - s.x, P.z - s.z) > s.r + 0.8) continue;
            if (g.mode !== 'foot') { g.ui.hint(s.hintDrive); break; }
            if (g.crimes && (g.crimes.action || g.crimes.freeze)) break;
            // (round 30, shopping: nothing is sold at the door; the rails, the counter and the chairs are inside)
            g.ui.hint(s.place ? `${s.name}: walk in (the rails, the counter and the mirror are inside)` : s.noPlace ? `${s.name}: closed for a refit` : `${s.name}: opening up, a moment`);
            if (g.input.consume('start')) g.ui.message('Walk in: everything is inside', 2.5);
            break;
        }
    }

    // ------------------------------------------------------------------ rooms (world/interiors)
    hookInteriors() {
        const g = this.game, I = g.interiors;
        if (!I || !I.handlers) return;
        const siteOf = (o) => (o && o.B && o.B.special ? this.siteById(o.B.special.site) : null);
        const nameOf = (o) => (o && o.B && o.B.special ? o.B.special.name : 'the shop');
        const go = (o, tab) => { const s = siteOf(o); if (s) this.open(s, tab); };
        I.handlers.stylecounter = { label: (it, o) => { const sp = o.B.special || {}; return `E: the counter of ${nameOf(o)} (${sp.kind === 'barber' ? 'hair, beards, eyebrows' : sp.kind === 'tattoo' ? 'tattoos, and their removal' : 'everything in the shop'})`; }, use: (it, o) => go(o) };
        I.handlers.stylerail = { label: (it) => `E: look through the ${it.cat === 'shoes' ? 'shoes' : it.cat === 'trousers' ? 'trousers and shorts' : it.cat === 'hats' ? 'hats, glasses and bags' : 'tops and jackets'}`, use: (it, o) => go(o, it.cat || 'tops') };
        I.handlers.stylemirror = { label: () => 'E: the mirror (what you have with you, to change into)', use: () => this.openWardrobe('What you have on') };
        I.handlers.stylechair = { label: (it, o) => (o.B.special && o.B.special.kind === 'tattoo' ? 'E: the tattooist\'s couch' : 'E: the barber\'s chair'), use: (it, o) => go(o) };
    }

    // ------------------------------------------------------------------ the screen
    buildScreen() {
        // (the screen itself is in index.html: #styleshop)
        const ui = this.game.ui, el = $('styleshop');
        if (!ui.screens.includes('styleshop')) ui.screens.push('styleshop');
        this.el = el; this.body = $('stbody'); this.tabsEl = $('sttabs');
        el.addEventListener('click', (e) => {
            const f = e.target.closest('[data-st]');
            if (f) { this.foot(f.dataset.st); return; }
            const b = e.target.closest('[data-do]');
            if (b && el.contains(b)) this.act(b.dataset);
        });
        // typing an outfit's name is not walking: the keys stay in the box
        el.addEventListener('keydown', (e) => { if (e.target.id !== 'stsetname') return; if (e.code === 'Enter') { this.act({ do: 'saveset' }); e.preventDefault(); } else if (e.code === 'Escape') { e.target.blur(); e.preventDefault(); } e.stopPropagation(); });
        // drag on the picture turns the camera round the character; the wheel comes closer
        el.addEventListener('pointerdown', (e) => { if (e.target.closest('.panelbox')) return; this.drag = { x: e.clientX, yaw: this.yaw }; });
        window.addEventListener('pointermove', (e) => { if (this.drag && this.mode) { this.yaw = this.drag.yaw - (e.clientX - this.drag.x) * 0.01; this.yawGoal = null; this.idle = 0; } });
        window.addEventListener('pointerup', () => { this.drag = null; });
        el.addEventListener('wheel', (e) => { if (e.target.closest('.panelbox')) return; this.zoom = Math.max(0.55, Math.min(1.5, this.zoom * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: true });
    }

    // E at a shop's door (or its counter). tab: a shelf to open at.
    open(site, tab) {
        const g = this.game;
        if (g.state !== 'playing' || g.mode !== 'foot') return false;
        if (g.police && g.police.seen && g.police.wanted > 0) { g.ui.message('Not with the police on your heels', 2.5); return false; }
        this.site = site;
        this.begin(site.kind);
        if (site.kind === 'clothes') { const cats = this.catsOf(site); this.tab = tab && cats.includes(tab) ? tab : cats.includes(this.tab) ? this.tab : cats[0]; }
        else if (site.kind === 'barber') this.tab = 'hair';
        else this.tab = 'ink';
        $('sttitle').textContent = site.name;
        // (the brand's mark beside the name: data/logos.js, the "Brand logos" setting)
        { const url = site.brand && g.settings.logos !== false ? logoDataURL(site.store || site.brand, 64) : null; if (url) { const im = document.createElement('img'); im.src = url; im.alt = ''; im.style.cssText = 'height:1.3em;width:1.3em;vertical-align:-0.2em;margin-right:0.4em;background:#fff;border-radius:0.25em;padding:0.08em'; $('sttitle').prepend(im); } }
        $('stblurb').textContent = site.kind === 'clothes' ? site.blurb || BANDS[site.band].blurb : site.kind === 'barber' ? 'Cuts, colour, beards and eyebrows. Choose, look in the mirror, then pay.' : 'Choose where, then what. Nothing is inked until you pay. Removal is by laser, and costs.';
        this.show();
        this.greet(site);
        return true;
    }
    // What the played character owns, to change into: at home, in a safehouse, at a shop's mirror.
    openWardrobe(title) {
        const g = this.game;
        if (g.state !== 'playing' || g.mode !== 'foot') return false;
        this.site = null;
        this.begin('wardrobe');
        this.tab = 'wearing';
        const R = g.roster;
        $('sttitle').textContent = title || `${R ? R.cur.def.short : 'Your'}: the wardrobe`;
        $('stblurb').textContent = 'Everything you have bought hangs here. Choosing a thing puts it on.';
        this.show();
        return true;
    }
    begin(mode) {
        const g = this.game, c = this.cur;
        this.mode = mode; this.draftWho = this.who;
        this.base = { worn: { ...c.worn }, hair: { ...c.hair }, tats: { ...c.tats } };
        this.draft = { worn: { ...c.worn }, hair: { ...c.hair }, tats: { ...c.tats }, owned: c.owned, sets: c.sets };
        this.spent = false;
        g.state = 'modal'; g.modal = this;
        if (g.weapons) g.weapons.hide();
        g.input.releaseLock(); g.input.clearButtons();
        g.player.vel.set(0, 0, 0);
        g.ui.showHud(false);
        this.yaw = 0.4; this.yawGoal = null; this.zoom = 1; this.idle = 0; this.camT = null;
        this.preview(0);
        this.programs0 = g.renderer && g.renderer.info && g.renderer.info.programs ? g.renderer.info.programs.length : 0;
        if (this.rings) { this.rings.visible = false; this.beams.visible = false; }
    }
    show() {
        this.game.ui.show('styleshop');
        this.apply();
        this.render();
        this.preview(0);
    }
    // Esc, Leave: anything tried on and not bought goes back on the rail.
    close(quiet) {
        const g = this.game;
        if (!this.mode) return;
        const tried = this.cart().length > 0 || this.differs();
        this.mode = null; this.draft = null;
        this.apply();
        if (g.state === 'modal' && g.modal === this) {
            g.state = 'playing'; g.modal = null;
            g.ui.hideAll(); g.ui.showHud(true);
            g.canvas.focus(); g.input.clearButtons();
            if (g.weapons) g.weapons.refresh();
        }
        if (g.headLights && g.headLights[1]) g.headLights[1].intensity = 0;
        if (this.fov0 !== undefined) { g.camera.fov = this.fov0; g.camera.updateProjectionMatrix(); this.fov0 = undefined; }
        this.nearT = 0;
        if (!quiet && tried && !this.spent) g.ui.message('Nothing bought: you leave as you came in', 2.5);
        if (this.spent && g.autosaveSoon) g.autosaveSoon('shop');
    }
    differs() { const d = this.draft, b = this.base; return !!d && (JSON.stringify(d.worn) !== JSON.stringify(b.worn) || JSON.stringify(d.hair) !== JSON.stringify(b.hair) || JSON.stringify(d.tats) !== JSON.stringify(b.tats)); }

    // (what a shop sells: a brand store its brands (data/clothing_brands.js), otherwise its band)
    priceOf(id) { const it = ITEM.get(id); return it ? it.price : 0; }
    sells(site, it) { return site.sells ? site.sells(it) : it.band === site.band; }
    catsOf(site) { const f = this.isFemale(this.who); return CATS.map((c) => c[0]).filter((cat) => ITEMS.some((it) => this.sells(site, it) && it.cat === cat && (it.for !== 'f' || f))); }
    // What would be paid now: [label, price]
    cart() {
        const d = this.draft, b = this.base, out = [];
        if (!d) return out;
        if (this.mode === 'clothes') { for (const s of SLOTS) { const it = ITEM.get(d.worn[s]); if (it && !d.owned.has(it.id)) out.push([it.name, it.price]); } }
        else if (this.mode === 'barber') {
            if (d.hair.style !== b.hair.style) out.push([`${HAIR_NAMES[d.hair.style]} cut`, HAIR_PRICE[d.hair.style] || BARBER_DEFAULT.cut]);
            if (d.hair.color !== b.hair.color) { const c = HAIR_COLORS.find((x) => x[1] === d.hair.color); out.push([`${c ? c[0] : 'New'} colour`, c ? c[2] : BARBER_DEFAULT.colour]); }
            if (d.hair.beard !== b.hair.beard) { const x = BEARDS.find((y) => y[0] === d.hair.beard); out.push([x ? x[1] : 'Shave', x ? x[2] : BARBER_DEFAULT.beard]); }
            if (d.hair.brow !== b.hair.brow) { const x = BROWS[d.hair.brow] || BROWS[0]; out.push([`${x[1]} eyebrows`, x[2] || BARBER_DEFAULT.brow]); }
        } else if (this.mode === 'tattoo') {
            for (const p of PLACES) {
                const now = d.tats[p.id], was = b.tats[p.id];
                if (now === was) continue;
                if (now) out.push([`${DESIGN.get(now).name}, ${p.name.toLowerCase()}`, DESIGN.get(now).price + (was ? REMOVAL : 0)]);
                else out.push([`Removal, ${p.name.toLowerCase()}`, REMOVAL]);
            }
        }
        return out;
    }
    total() { return this.cart().reduce((a, c) => a + c[1], 0); }

    render() {
        const g = this.game, d = this.draft;
        if (!d) return;
        const tabs = this.mode === 'clothes' ? this.catsOf(this.site).map((c) => [c, CATS.find((x) => x[0] === c)[1]])
            : this.mode === 'barber' ? [['hair', 'Hair'], ['colour', 'Colour'], ...(this.isFemale(this.who) ? [] : [['beard', 'Beard']]), ['brows', 'Eyebrows']]
                : this.mode === 'tattoo' ? [['ink', 'Tattoos']] : [['wearing', 'Wearing'], ...CATS.filter((c) => [...d.owned].some((id) => ITEM.get(id) && ITEM.get(id).cat === c[0])), ['sets', 'Outfits']];
        if (!tabs.some((t) => t[0] === this.tab)) this.tab = tabs[0][0];
        this.tabsEl.innerHTML = tabs.map(([id, n]) => `<button data-do="tab" data-v="${id}" class="${this.tab === id ? 'on' : ''}">${n}</button>`).join('');
        this.tabsEl.classList.toggle('hidden', tabs.length < 2);
        let h = '';
        if (this.mode === 'clothes') h = this.pageItems(ITEMS.filter((it) => this.sells(this.site, it) && it.cat === this.tab), true);
        else if (this.mode === 'barber') h = this.pageBarber();
        else if (this.mode === 'tattoo') h = this.pageTattoo();
        else if (this.tab === 'wearing') h = this.pageWearing();
        else if (this.tab === 'sets') h = this.pageSets();
        else h = this.pageItems([...d.owned].map((id) => ITEM.get(id)).filter((it) => it && it.cat === this.tab), false);
        const top = this.body.scrollTop;
        this.body.innerHTML = h;
        this.body.scrollTop = top;
        if (this.mode === 'tattoo') this.thumbs();
        this.renderCart();
    }
    renderCart() {
        const g = this.game, items = this.cart(), total = this.total(), c = $('stcart');
        $('stmoney').innerHTML = `Money: <b>${cash(g.money)}</b>`;
        const shop = this.mode !== 'wardrobe';
        c.innerHTML = !shop ? `<span class="note">Worth of what you have on: <b>${cash(this.worth())}</b></span>`
            : items.length ? `<span class="chip">${items.length} to pay for <b>${cash(total)}</b></span> <span class="note">${items.map((x) => esc(x[0])).slice(0, 3).join(', ')}${items.length > 3 ? ' ...' : ''}</span>${total > g.money ? ' <span class="note bad">more than you have</span>' : ''}`
                : this.differs() ? '<span class="note good">Yours already: Wear puts it on.</span>' : `<span class="note">${this.mode === 'clothes' ? 'Choose a thing to try it on; nothing is paid until you buy.' : this.mode === 'barber' ? 'Choose to see it in the mirror; nothing is cut until you pay.' : 'Choose a place, then a design.'}</span>`;
        const buy = this.el.querySelector('[data-st="buy"]'), reset = this.el.querySelector('[data-st="reset"]');
        buy.classList.toggle('hidden', !shop); reset.classList.toggle('hidden', !shop);
        buy.textContent = items.length ? `Buy ${cash(total)}` : this.mode === 'clothes' ? 'Wear' : 'Buy';
        buy.classList.toggle('cant', items.length ? total > g.money : !this.differs());
    }

    btn(what, v, label, on, small = '', cant = false, extra = '') { return `<button data-do="${what}" data-v="${esc(v)}" class="${on ? 'on' : ''} ${cant ? 'cant' : ''}" ${extra}>${label}${small ? ` <small>${small}</small>` : ''}</button>`; }
    group(title, inner, note = '') { return `<div class="group"><h3>${title}${note ? ` <small>${note}</small>` : ''}</h3>${inner}</div>`; }
    dot(c) { return `<i class="sdot" style="--c:${hex(c ?? DENIM)}"></i>`; }

    // A shelf: every item a button (its colour, its name, its price or that it is yours).
    pageItems(list, shop) {
        const d = this.draft, g = this.game, f = this.isFemale(this.who);
        let h = '<div class="opts stitems">';
        let n = 0, notes = '';
        for (const it of list) {
            if (it.for === 'f' && !f) continue;
            const on = d.worn[it.slot] === it.id, have = d.owned.has(it.id), why = shop && !have ? this.locked(it) : null;
            const small = why ? `after you ${why}` : have ? (on ? 'wearing' : 'yours') : cash(it.price);
            const mark = it.brand && g.settings.logos !== false ? logoDataURL(it.brand, 48) : null;
            h += this.btn('item', it.id, `${mark ? `<img alt="" src="${mark}" style="height:1.1em;width:1.1em;vertical-align:-0.18em;margin-right:0.3em;background:#fff;border-radius:0.2em">` : ''}${this.dot(it.slot === 'hat' || it.slot === 'glasses' || it.slot === 'bag' || it.slot === 'mask' ? (it.slot === 'glasses' ? it.c[1] : it.c[0]) : it.color)}${esc(it.name)}`, on, small, !!why || (shop && !have && it.price > g.money && !on));
            if (on && it.note) notes = it.note;
            n++;
        }
        h += '</div>';
        if (!n) h = '<p class="note">Nothing here for you yet.</p>';
        const slot = list[0] ? list[0].slot : null, it = slot ? ITEM.get(d.worn[slot]) : null;
        if (slot && it && slot !== 'legs' && slot !== 'shoes' && (slot !== 'top' || (!f && !shop))) h += `<div class="opts">${this.btn('off', slot, slot === 'top' ? 'Take the top off' : `Take the ${SLOT_NAMES[slot].toLowerCase()} off`, false)}</div>`;
        if (notes) h += `<p class="note">${esc(it.name)}: ${esc(notes)}.</p>`;
        if (slot === 'top' && d.worn.top && ITEM.get(d.worn.top).cut === 'overalls') h += '<p class="note">Overalls cover your trousers.</p>';
        return h;
    }
    pageWearing() {
        const d = this.draft, R = this.game.roster, c = R ? R.cur : null;
        let h = '<div class="rows">';
        for (const s of SLOTS) { const it = ITEM.get(d.worn[s]); h += `<div class="row"><span>${SLOT_NAMES[s]}</span><span class="have">${it ? esc(it.name) : s === 'top' ? 'nothing' : 'none'}</span></div>`; }
        h += '</div>';
        const hair = d.hair, bd = BEARDS.find((b) => b[0] === hair.beard), col = HAIR_COLORS.find((x) => x[1] === hair.color);
        h += `<p class="note">Hair: ${HAIR_NAMES[hair.style].toLowerCase()}${col ? `, ${col[0].toLowerCase()}` : ''}${bd && bd[0] !== 'none' && !this.isFemale(this.who) ? `; ${bd[1].toLowerCase()}` : ''}. Tattoos: ${Object.keys(d.tats).length || 'none'}.</p>`;
        if (c && c.outfit && c.outfit !== 'own') { const o = OUTFITS.find((x) => x.id === c.outfit); h += `<p class="note">Over it all: ${esc(o ? o.name : c.outfit)} (an outfit from a second-hand shop). ${this.btn('legacy', 'own', 'Take it off', false)}</p>`; }
        return h;
    }
    pageSets() {
        const d = this.draft, R = this.game.roster, c = R ? R.cur : null;
        let h = this.group('Save what you have on', `<div class="form stset"><input id="stsetname" type="text" maxlength="24" placeholder="A name for this outfit" aria-label="A name for this outfit"><button data-do="saveset" data-v="">Save</button></div>`);
        if (d.sets.length) h += this.group('Your outfits', `<div class="rows">${d.sets.map((s, k) => `<div class="row"><span><b>${esc(s.name)}</b> <small class="note">${esc(SLOTS.map((x) => ITEM.get(s.worn[x])).filter(Boolean).slice(0, 3).map((x) => x.name).join(', '))}</small></span><span class="acts">${this.btn('wearset', k, 'Wear', false)}${this.btn('delset', k, 'Forget', false)}</span></div>`).join('')}</div>`);
        else h += '<p class="note">No outfits saved yet. Put something on, give it a name, and it is one press away next time.</p>';
        if (c && c.wardrobe && c.wardrobe.length) h += this.group('Whole outfits from the second-hand shops', `<div class="opts">${this.btn('legacy', 'own', 'None', c.outfit === 'own')}${c.wardrobe.map((id) => { const o = OUTFITS.find((x) => x.id === id); return o ? this.btn('legacy', id, `${this.dot(o.shirt)}${esc(o.name)}`, c.outfit === id) : ''; }).join('')}</div>`, 'worn over everything else');
        return h;
    }
    pageBarber() {
        const d = this.draft.hair, b = this.base.hair;
        if (this.tab === 'hair') return this.group('Cut', `<div class="opts">${HAIR_STYLES.map((s) => this.btn('hair', s, HAIR_NAMES[s], d.style === s, s === b.style ? 'now' : cash(HAIR_PRICE[s] || BARBER_DEFAULT.cut))).join('')}</div>`, 'sixteen cuts; a hat hides most of them');
        if (this.tab === 'colour') return this.group('Colour', `<div class="opts stcolors">${HAIR_COLORS.map((c) => this.btn('haircol', c[1], `${this.dot(c[1])}${c[0]}`, d.color === c[1], c[1] === b.color ? 'now' : cash(c[2]))).join('')}</div>`, 'eyebrows follow');
        if (this.tab === 'beard') return this.group('Beard', `<div class="opts">${BEARDS.map((x) => this.btn('beard', x[0], x[1], d.beard === x[0], x[0] === b.beard ? 'now' : cash(x[2]))).join('')}</div>`);
        return this.group('Eyebrows', `<div class="opts">${BROWS.map((x, k) => this.btn('brow', k, x[1], d.brow === k, k === b.brow ? 'now' : cash(x[2] || BARBER_DEFAULT.brow))).join('')}</div>`);
    }
    pageTattoo() {
        const d = this.draft, pl = PLACE.get(this.place) || PLACES[0], cur = d.tats[pl.id];
        let h = this.group('Where', `<div class="opts">${PLACES.map((p) => this.btn('place', p.id, p.name, p.id === pl.id, d.tats[p.id] ? esc(DESIGN.get(d.tats[p.id]).name) : '')).join('')}</div>`);
        const list = DESIGNS.filter((x) => fits(x, pl));
        const kinds = [['band', 'Bands'], ['sleeve', 'Sleeves'], ['art', 'Pictures']];
        for (const [k, name] of kinds) {
            const sub = list.filter((x) => x.kind === k);
            if (!sub.length) continue;
            h += this.group(name, `<div class="cards stcards">${sub.map((x) => `<button data-do="design" data-v="${x.id}" class="card ${cur === x.id ? 'on' : ''} ${this.base.tats[pl.id] === x.id ? 'own' : ''}"><canvas width="64" height="64" data-ink="${x.id}"></canvas><span class="nm">${esc(x.name)}</span><span class="pr">${this.base.tats[pl.id] === x.id ? 'yours' : cash(x.price)}</span></button>`).join('')}</div>`);
        }
        if (cur) h += `<div class="opts">${this.btn('untat', pl.id, `Remove the ${esc(DESIGN.get(cur).name.toLowerCase())}`, false, this.base.tats[pl.id] ? cash(REMOVAL) : '')}</div>`;
        if ((pl.on === 'chest' || pl.on === 'back')) h += `<p class="note">${this.isFemale(this.who) ? 'It will sit under your top most days.' : 'Your top is off while you choose; it shows whenever you go without one (the wardrobe at home: Tops, Take the top off).'}</p>`;
        return h;
    }
    // the little pictures of the designs (drawn once each, copied into the buttons)
    thumbs() {
        for (const cv of this.body.querySelectorAll('canvas[data-ink]')) {
            const cx = cv.getContext('2d');
            cx.fillStyle = '#e8c9a8'; cx.fillRect(0, 0, 64, 64);
            cx.drawImage(designCanvas(cv.dataset.ink, 128), 2, 2, 60, 60);
        }
    }

    act(d) {
        const g = this.game, D = this.draft, what = d.do, v = d.v, R = g.roster;
        if (!D) return;
        if (what === 'tab') { this.tab = v; this.yawGoal = null; this.camT = null; }
        else if (what === 'item') {
            const it = ITEM.get(v);
            if (!it || !this.suits(it, this.who)) return;
            const have = D.owned.has(it.id), why = have ? null : this.locked(it);
            if (why) { g.ui.message(`Not sold yet: first ${why}`, 3); if (g.audio) g.audio.beep(3); return; }
            const optional = it.slot !== 'top' && it.slot !== 'legs' && it.slot !== 'shoes';
            D.worn[it.slot] = D.worn[it.slot] === it.id && optional ? null : it.id;
            if (R && R.cur.outfit !== 'own') R.cur.outfit = 'own';
            this.tried();
        } else if (what === 'off') { if (v === 'legs' || v === 'shoes' || (v === 'top' && this.isFemale(this.who))) return; D.worn[v] = null; this.tried(); }
        else if (what === 'hair') { if (HAIR_STYLES.includes(v)) { D.hair.style = v; this.tried(); } }
        else if (what === 'haircol') { D.hair.color = Number(v) & 0xffffff; this.tried(); }
        else if (what === 'beard') { if (BEARDS.some((b) => b[0] === v)) { D.hair.beard = v; this.tried(); } }
        else if (what === 'brow') { D.hair.brow = Math.max(0, Math.min(3, Number(v) | 0)); this.tried(); }
        else if (what === 'place') { if (PLACE.has(v)) { this.place = v; this.camT = null; this.yawGoal = VIEW[v] ? VIEW[v][2] : null; this.idle = 0; this.tried(); } }
        else if (what === 'design') { const x = DESIGN.get(v); if (x && fits(x, this.place)) { if (D.tats[this.place] === v) delete D.tats[this.place]; else D.tats[this.place] = v; this.tried(); } }
        else if (what === 'untat') { delete D.tats[v]; this.tried(); }
        else if (what === 'saveset') {
            const box = $('stsetname'), name = ((box && box.value) || '').trim().slice(0, 24) || `Outfit ${D.sets.length + 1}`;
            const at = D.sets.findIndex((s) => s.name === name);
            if (at >= 0) D.sets[at].worn = { ...D.worn }; else if (D.sets.length < 12) D.sets.push({ name, worn: { ...D.worn } }); else { g.ui.message('Twelve outfits are saved: forget one first', 2.5); return; }
            this.spent = true;
            g.ui.toast(`Outfit saved: ${name}`, { kind: 'good', key: 'style', secs: 2.5 });
        } else if (what === 'wearset') { const s = D.sets[Number(v)]; if (s) { for (const k of SLOTS) { const id = s.worn[k]; D.worn[k] = id && D.owned.has(id) ? id : id === null && k !== 'legs' && k !== 'shoes' && (k !== 'top' || !this.isFemale(this.who)) ? null : D.worn[k]; } if (R && R.cur.outfit !== 'own') R.cur.outfit = 'own'; this.tried(); } }
        else if (what === 'delset') { D.sets.splice(Number(v), 1); this.spent = true; }
        else if (what === 'legacy') { if (R) { R.wear(v); this.spent = true; this.apply(); } }
        this.render();
    }
    // A choice was made: the character shows it; in the wardrobe it is put on there and then.
    tried() {
        if (this.mode === 'wardrobe') this.commit();
        this.idle = 0;
        this.apply();
    }
    commit() {
        const c = this.cur, D = this.draft;
        c.worn = { ...D.worn }; c.hair = { ...D.hair }; c.tats = { ...D.tats };
        this.base = { worn: { ...c.worn }, hair: { ...c.hair }, tats: { ...c.tats } };
        this.spent = true;
    }
    foot(what) {
        const g = this.game, D = this.draft;
        if (!D) return;
        if (what === 'leave') { this.close(); return; }
        if (what === 'reset') { D.worn = { ...this.base.worn }; D.hair = { ...this.base.hair }; D.tats = { ...this.base.tats }; this.apply(); this.render(); return; }
        if (what === 'buy') {
            const items = this.cart(), total = this.total();
            if (!items.length && !this.differs()) return;
            if (total > g.money) { g.ui.message(`Not enough money: that comes to ${cash(total)}`, 2.5); if (g.audio) g.audio.beep(3); return; }
            if (total > 0) { g.money -= total; if (g.audio) g.audio.cash(); }
            if (this.mode === 'clothes') for (const s of SLOTS) { const it = ITEM.get(D.worn[s]); if (it) D.owned.add(it.id); }
            this.commit();
            this.apply();
            g.ui.toast(total > 0 ? `${this.mode === 'clothes' ? 'Bought and on' : this.mode === 'barber' ? 'Done' : 'Inked'}: ${cash(total)}` : 'Changed', { kind: 'good', key: 'style', secs: 2.5 });
            if (this.site && total >= BIG_BUY) this.remark(this.site, total);
            else if (g.charVoice && total > 0) g.charVoice.say('shop');
            this.render();
            if (g.autosaveSoon) g.autosaveSoon('shop');
        }
    }

    // ------------------------------------------------------------------ the keeper
    say(site, text) {
        const g = this.game, A = g.audio, sp = A && A.ok ? A.speech : null;
        const P = g.playerPos();
        let line = null;
        if (sp) line = sp.say(text, { kind: 'greet', who: `keeper:${site.id}`, female: site.id.length % 2 === 0, name: site.kind === 'barber' ? 'Barber' : site.kind === 'tattoo' ? 'Tattooist' : 'Shop keeper', at: { x: P.x, y: P.y, z: P.z } });
        if (!line) g.ui.message(`"${text}"`, 3.5);
        this.lastLine = text;
    }
    greet(site) {
        const g = this.game, last = this.greeted.get(site.id);
        if (last !== undefined && g.realTime - last < 90) return;
        this.greeted.set(site.id, g.realTime);
        const pick = (a) => a[Math.floor(Math.random() * a.length) % a.length];
        const worth = this.worth(), W = this.cur.worn, D = g.dialogue;
        let text;
        if (D) {
            // the dialogue (dialogue_npc.js): no line again soon, by the shop and by who is shopping
            const deck = W.mask ? 'shop.mask' : worth >= RICH_WORN ? 'shop.rich' : `shop.${site.kind}`;
            text = D.line(deck, { p: site.band === 2 ? 'designer' : 'budget', h: undefined }, `keeper:${site.id}`, { shop: site.brand || site.name });
        }
        if (!text) {
            if (W.mask) text = pick(GREET.mask);
            else if (worth >= RICH_WORN) text = pick(site.kind === 'clothes' && site.band === 2 ? GREET.richDesigner : GREET.rich);
            else text = site.kind === 'clothes' ? pick(GREET.clothes[site.band === 2 ? 1 : 0]).replace('%s', site.brand || site.name) : pick(GREET[site.kind]);
        }
        this.say(site, text);
    }
    remark(site, total) {
        const D = this.game.dialogue;
        const pick = (a) => a[Math.floor(Math.random() * a.length) % a.length];
        const text = D ? D.line('shop.thanks', { f: total >= RICH_WORN ? ['big'] : [] }, `keeper:${site.id}`) : '';
        this.say(site, text || (total >= RICH_WORN ? pick(['A pleasure. Do come again.', 'Excellent taste, if I may say.']) : pick(['Suits you.', 'Good choice. Wear it well.'])));
    }

    // ------------------------------------------------------------------ the camera, while the screen is open
    preview(dt) {
        const g = this.game, cam = g.camera, pl = g.player;
        if (!this.mode) return;
        const key = this.mode === 'tattoo' ? this.place : this.mode === 'barber' ? 'head' : this.mode === 'wardrobe' && (this.tab === 'wearing' || this.tab === 'sets') ? 'all' : this.tab;
        const V = VIEW[key] || VIEW.all;
        if (this.camT !== key) { this.camT = key; if (V[2] !== null && !this.drag) { this.yawGoal = V[2]; this.idle = 0; } }
        // the right stick turns and comes closer
        const gp = g.input.gp;
        if (gp) { const ax = (i) => { const v = gp.axes[i] || 0; return Math.abs(v) < 0.2 ? 0 : v; }; const rx = ax(2), ry = ax(3); if (rx) { this.yaw -= rx * dt * 2.6; this.yawGoal = null; this.idle = 0; } if (ry) this.zoom = Math.max(0.55, Math.min(1.5, this.zoom * (1 + ry * dt * 1.2))); }
        this.idle += dt;
        if (this.yawGoal !== null) {
            let dv = this.yawGoal - this.yaw; dv = Math.atan2(Math.sin(dv), Math.cos(dv));
            this.yaw += dv * Math.min(1, dt * 4);
            if (Math.abs(dv) < 0.01) this.yawGoal = null;
        } else if (!this.drag && this.idle > 5 && this.mode !== 'tattoo') this.yaw += dt * 0.22;
        const fig = g.people && g.people.playerFig, hgt = fig && fig.look ? fig.look.height || 1 : 1;
        if (cam.fov !== 38) { if (this.fov0 === undefined) this.fov0 = cam.fov; cam.fov = 38; cam.updateProjectionMatrix(); }
        const box = this.el.querySelector('.panelbox');
        const winW = window.innerWidth || 1280, pw = box ? box.getBoundingClientRect().width : winW * 0.45;
        const free = Math.max(0.3, Math.min(1, 1 - pw / winW - 0.02));
        const tanV = Math.tan(cam.fov * Math.PI / 360), aspect = cam.aspect || 16 / 9;
        const a = pl.yaw + this.yaw;
        this.lookAt.set(pl.pos.x + Math.sin(pl.yaw) * 6, pl.pos.y + 1.58 * hgt, pl.pos.z + Math.cos(pl.yaw) * 6);
        _t.set(pl.pos.x, pl.pos.y + V[0] * hgt, pl.pos.z);
        let dist = V[1] * this.zoom * Math.max(1, 0.62 / free);
        _w.set(_t.x + Math.sin(a) * dist, _t.y + 0.12 * dist, _t.z + Math.cos(a) * dist);
        // (not through a wall: indoors the camera comes in as far as it must)
        const W = g.world;
        if (W.colliders && W.colliders.raycast) { const hit = W.colliders.raycast(_t.x, _t.y, _t.z, _w.x, _w.y, _w.z, 1.0); if (hit < 1) { dist *= Math.max(0.3, hit - 0.06); _w.set(_t.x + Math.sin(a) * dist, _t.y + 0.12 * dist, _t.z + Math.cos(a) * dist); } }
        cam.up.set(0, 1, 0);
        cam.position.copy(_w);
        cam.lookAt(_t);
        // the character stands in the part of the picture the panel leaves free
        cam.updateMatrixWorld();
        _r.set(1, 0, 0).applyQuaternion(cam.quaternion);
        cam.position.addScaledVector(_r, (1 - free) * tanV * aspect * dist);
        cam.updateMatrixWorld();
        const L1 = g.headLights && g.headLights[1];
        if (L1) { L1.position.copy(cam.position); L1.position.y += 0.6; L1.target.position.copy(_t); L1.target.updateMatrixWorld(); L1.intensity = 6 + 30 * (W.sky ? W.sky.dusk || 0 : 0); L1.angle = 0.6; L1.distance = 14; }
        void _box;
    }
}
export function installStyle(game) {
    // (the skinned people send the rows of their textures that change in play to the card on their own)
    const pe = game.people, H = pe && pe.pool && pe.pool.humans;
    if (H) H.renderer = game.renderer;
    // (round 25) whether the frame pipeline rebuilds the picture from several frames this frame (temporal anti-aliasing):
    // then the cut-out edges of hair, brows and lashes move every frame and average into soft coverage
    if (H) H.temporal = () => { const p = game.post && game.post.pipeline; return !!(p && p.on && p.on.taa && p.taa && p.taa.ready && p.fx && p.fx.taa > 0); };
    const s = new Style(game);
    game.style = s;
    game.systems.push(s);
    return s;
}
