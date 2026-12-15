// What the clothes shops, the barbers and the tattoo parlours sell (style.js runs them).
// Plain data: no meshes, nothing of the page, so node.js can read it (the tests count it).
//
// Clothes are built from what the people's meshes have: the twelve fitted outfits of
// the pack (each a top and a bottom in one mesh: a T-shirt and jeans, a shirt and
// jeans, a jacket, a suit, overalls, a blouse and a skirt, a sports top and leggings),
// their colours, sleeves and legs worn shorter than they were cut, the six pairs of
// shoes, the hats, glasses, bags and masks of props.js. An item says which of those it
// is, so the same item shows on the skinned people (humans.js) and on the figures of
// blocks (figure.js).
//
//   ITEMS     [{ id, name, slot, cat, band, price, ... }]
//   slot      'top' (T-shirts, shirts, jumpers, jackets, overalls), 'legs', 'shoes',
//             'hat', 'glasses', 'bag', 'mask', 'gloves'
//   cat       the shop's shelf: tops, jackets, trousers, shorts (and skirts), shoes, hats,
//             glasses, bags, masks, gloves
//   band      0 discount (Penny Rack), 1 high street (Marlow Lane), 2 designer (Atelier
//             Solenne, Meridian only), 3 outdoor and work wear (Stump & Saddle, Cedar Fork)
//   cut       tops: tee, long (a long-sleeved top), shirt, stripe (a striped shirt),
//             jacket, suit, overalls; legs: trousers, shorts, skirt, leggings, hotpants
//   color     the cloth's colour; null keeps the cloth as it was woven (blue denim)
//   sleeve    tops: worn to here along the arm (0.3 short sleeves, 0.05 none)
//   for       'f': cut for Mara and Lena only
//   unlock    a key of UNLOCKS: on the shelf, but not sold until that is done

import { usd, tidy, money, PRICE } from './prices.js';

export const BANDS = [
    { id: 'discount', name: 'Penny Rack', kind: 'clothes shop: cheap basics', blurb: 'Basics by the bundle. Nothing costs much and nothing pretends to.' },
    { id: 'chain', name: 'Marlow Lane', kind: 'clothes shop: the high street', blurb: 'The high street: shirts, chinos, trainers, a decent jacket.' },
    { id: 'designer', name: 'Atelier Solenne', kind: 'clothes shop: designer boutique', blurb: 'Tailoring and cashmere. If you have to ask, try Penny Rack.' },
    { id: 'outdoor', name: 'Stump & Saddle Outfitters', kind: 'clothes shop: outdoor and work wear', blurb: 'Boots, overalls, hi-vis and whatever keeps the rain out.' },
];
export const CATS = [
    ['tops', 'Tops'], ['jackets', 'Jackets'], ['trousers', 'Trousers'], ['shorts', 'Shorts and skirts'], ['shoes', 'Shoes'],
    ['hats', 'Hats'], ['glasses', 'Glasses'], ['bags', 'Bags'], ['masks', 'Masks'], ['gloves', 'Gloves'],
];
export const SLOTS = ['top', 'legs', 'shoes', 'hat', 'glasses', 'bag', 'mask', 'gloves'];
export const SLOT_NAMES = { top: 'Top', legs: 'Legs', shoes: 'Shoes', hat: 'Hat', glasses: 'Glasses', bag: 'Bag', mask: 'Mask', gloves: 'Gloves' };

// Things that are earned before they are sold. test(game) -> true once done.
export const UNLOCKS = {
    races3: { text: 'win a medal in three races', test: (g) => Object.keys((g.progress && g.progress.races) || {}).length + ((g.progress && g.progress.series && Object.values(g.progress.series).reduce((a, l) => a + (Array.isArray(l) ? l.length : 0), 0)) || 0) >= 3 },
    stunts5: { text: 'land five stunt jumps', test: (g) => ((g.progress && g.progress.stunts) || []).length >= 5 },
    missions3: { text: 'finish three missions', test: (g) => { const m = g.missions && g.missions.state && g.missions.state.done; return !!m && Object.keys(m).length >= 3; } },
    heist: { text: 'pull off a heist', test: (g) => { const m = g.missions; if (!m || !m.state || !m.state.done || !m.defs) return false; for (const id of Object.keys(m.state.done)) { const d = m.defs.get(id); if (d && (d.kind === 'heist' || d.heist)) return true; } return false; } },
    robbery: { text: 'rob a till or a safe', test: (g) => { const s = g.crimes && g.crimes.stats; return !!s && ((s.robberies || 0) + (s.burglaries || 0)) >= 1; } },
    packages10: { text: 'find ten hidden packages', test: (g) => ((g.progress && g.progress.packages) || []).length >= 10 },
    rich: { text: `have ${money(usd('reward', 50000))} in hand`, test: (g) => g.money >= usd('reward', 50000) },      // (round 31: 2026 dollars, prices.js)
};

// (round 31: 2026 dollars, prices.js) the catalogue's prices are about 2020 shop prices: each converts once here ('retail')
const $ = (p) => usd('retail', p);
const T = (id, name, band, price, cut, color, o = {}) => ({ id, name, slot: 'top', cat: cut === 'jacket' || cut === 'suit' ? 'jackets' : 'tops', band, price: $(price), cut, color, ...o });
const L = (id, name, band, price, cut, color, o = {}) => ({ id, name, slot: 'legs', cat: cut === 'trousers' ? 'trousers' : 'shorts', band, price: $(price), cut, color, ...o });
const S = (id, name, band, price, mesh, color, o = {}) => ({ id, name, slot: 'shoes', cat: 'shoes', band, price: $(price), mesh, color, ...o });
const H = (id, name, band, price, kind, c, o = {}) => ({ id, name, slot: 'hat', cat: 'hats', band, price: $(price), kind, c, ...o });
const G = (id, name, band, price, kind, c, o = {}) => ({ id, name, slot: 'glasses', cat: 'glasses', band, price: $(price), kind, c, ...o });
const B = (id, name, band, price, kind, c, o = {}) => ({ id, name, slot: 'bag', cat: 'bags', band, price: $(price), kind, c, ...o });
const M = (id, name, band, price, kind, c, o = {}) => ({ id, name, slot: 'mask', cat: 'masks', band, price: $(price), kind, c, ...o });
const V = (id, name, band, price, color, o = {}) => ({ id, name, slot: 'gloves', cat: 'gloves', band, price: $(price), color, ...o });

export const ITEMS = [
    // ---------------------------------------------------------------- Penny Rack (discount)
    T('tee_white', 'White T-shirt', 0, 12, 'tee', 0xf0f0ee),
    T('tee_black', 'Black T-shirt', 0, 12, 'tee', 0x1a1a1c),
    T('tee_grey', 'Grey marl T-shirt', 0, 14, 'tee', 0x8a8d92),
    T('tee_red', 'Red T-shirt', 0, 14, 'tee', 0xb02a2a),
    T('tee_orange', 'Orange T-shirt', 0, 14, 'tee', 0xf08a3a),
    T('vest_white', 'White vest top', 0, 9, 'tee', 0xf0f0ee, { sleeve: 0.05 }),
    T('vest_black', 'Black vest top', 0, 9, 'tee', 0x1a1a1c, { sleeve: 0.05 }),
    T('long_navy', 'Navy long-sleeved top', 0, 18, 'long', 0x1d2a44),
    T('long_olive', 'Olive long-sleeved top', 0, 18, 'long', 0x4a5236),
    T('hood_grey', 'Grey zip-up jacket', 0, 34, 'jacket', 0x6e737b),
    L('jeans_blue', 'Blue jeans', 0, 25, 'trousers', null),
    L('jeans_black', 'Black jeans', 0, 25, 'trousers', 0x1a1a1c),
    L('joggers_grey', 'Grey joggers', 0, 20, 'trousers', 0x6a6d72),
    L('shorts_khaki', 'Khaki shorts', 0, 15, 'shorts', 0xa89868),
    L('shorts_denim', 'Denim cut-offs', 0, 18, 'shorts', null),
    S('canvas_white', 'White canvas shoes', 0, 20, 'shoes06', 0xe8e8e8),
    S('canvas_black', 'Black canvas shoes', 0, 20, 'shoes06', 0x18181a),
    S('canvas_red', 'Red canvas shoes', 0, 22, 'shoes06', 0xa82424),
    H('cap_black', 'Black baseball cap', 0, 8, 'cap', [0x1c1d21, 0x1c1d21, 0x141416]),
    H('cap_red', 'Red baseball cap', 0, 8, 'cap', [0x9a2424, 0x9a2424, 0x15161a]),
    H('beanie_grey', 'Grey beanie', 0, 9, 'beanie', [0x4a4a52, 0x3a3a40, 0]),
    G('specs_plain', 'Reading glasses', 0, 15, 'glasses', [0x101010, 0x3a2412, 0x0a0a0c]),
    G('shades_cheap', 'Petrol-station sunglasses', 0, 12, 'shades', [0x101010, 0x141414, 0x0a0a0c]),
    B('pack_grey', 'Grey backpack', 0, 25, 'backpack', [0x4a4e56, 0x2a2c32]),
    M('mask_blue', 'Paper face mask', 0, 3, 'facemask', [0x8ac4dc, 0xf0f0f0, 0]),
    M('bandana_red', 'Red bandana', 0, 8, 'bandana', [0x9a1c1c, 0x7a1414, 0]),
    V('gloves_latex', 'Blue disposable gloves', 0, 4, 0x3a6ab0),

    // ---------------------------------------------------------------- Marlow Lane (high street)
    T('tee_sky', 'Sky-blue fitted T-shirt', 1, 28, 'tee', 0x00abeb),
    T('tee_teal', 'Teal T-shirt', 1, 28, 'tee', 0x1e6a70),
    T('tee_mustard', 'Mustard T-shirt', 1, 28, 'tee', 0xd8a020),
    T('shirt_white', 'White cotton shirt', 1, 45, 'shirt', 0xf2f2f2),
    T('shirt_blue', 'Pale blue shirt', 1, 45, 'shirt', 0x9ab8d8),
    T('shirt_sand', 'Sand short-sleeved shirt', 1, 38, 'shirt', 0xc8b088, { sleeve: 0.3 }),
    T('shirt_coral', 'Coral short-sleeved shirt', 1, 38, 'shirt', 0xe07860, { sleeve: 0.3 }),
    T('stripe_burgundy', 'Burgundy striped shirt', 1, 48, 'stripe', 0x7a2434),
    T('stripe_navy', 'Navy striped shirt', 1, 48, 'stripe', 0x2a3c66),
    T('jumper_mustard', 'Mustard jumper', 1, 40, 'long', 0xc89a28),
    T('jumper_charcoal', 'Charcoal jumper', 1, 40, 'long', 0x34363a),
    T('jumper_red', 'Red track top', 1, 44, 'long', 0xb02a2a),
    T('jacket_dark', 'Dark casual jacket', 1, 95, 'jacket', 0x3a3a40),
    T('jacket_denim', 'Denim-blue jacket', 1, 85, 'jacket', 0x3c5a80),
    T('jacket_tan', 'Tan casual jacket', 1, 95, 'jacket', 0xa08460),
    T('gilet_navy', 'Navy gilet', 1, 60, 'jacket', 0x1d2a44, { sleeve: 0.05 }),
    T('suit_grey', 'Grey suit jacket', 1, 160, 'suit', 0x5a5e66),
    T('suit_navy', 'Navy suit jacket', 1, 160, 'suit', 0x1d2a44),
    L('chinos_navy', 'Navy chinos', 1, 48, 'trousers', 0x1d2a44),
    L('chinos_stone', 'Stone chinos', 1, 48, 'trousers', 0xa09070),
    L('chinos_olive', 'Olive chinos', 1, 48, 'trousers', 0x4a5236),
    L('trousers_grey', 'Grey trousers', 1, 52, 'trousers', 0x3a3a3a),
    L('trousers_black', 'Black trousers', 1, 52, 'trousers', 0x1a1a1a),
    L('trousers_charcoal', 'Charcoal trousers', 1, 52, 'trousers', 0x2a2a2a),
    L('jeans_indigo', 'Dark indigo jeans', 1, 55, 'trousers', 0x1c2848),
    L('jeans_white', 'White jeans', 1, 55, 'trousers', 0xe4e4e0),
    L('shorts_navy', 'Navy tailored shorts', 1, 35, 'shorts', 0x1d2a44),
    L('shorts_white', 'White tennis shorts', 1, 32, 'shorts', 0xeeeeea, { leg: 0.32 }),
    L('skirt_grey', 'Grey pencil skirt', 1, 50, 'skirt', 0x4a5048, { for: 'f', note: 'worn with a blouse in the colour of your top' }),
    L('skirt_red', 'Red pencil skirt', 1, 50, 'skirt', 0x9a2430, { for: 'f', note: 'worn with a blouse in the colour of your top' }),
    L('leggings_black', 'Black running leggings', 1, 40, 'leggings', 0x1c1c1e, { for: 'f', note: 'worn with a sports top in the colour of your top' }),
    L('hotpants_denim', 'Denim shorts', 1, 30, 'hotpants', null, { for: 'f', note: 'worn with a T-shirt in the colour of your top' }),
    S('trainers_white', 'White trainers', 1, 60, 'shoes05', 0xe8e8e8),
    S('trainers_black', 'Black trainers', 1, 60, 'shoes05', 0x1a1a1c),
    S('runners_grey', 'Grey running shoes', 1, 70, 'shoes02', null),
    S('loafers_brown', 'Brown loafers', 1, 80, 'shoes01', null),
    S('oxfords_black', 'Black leather shoes', 1, 90, 'shoes04', 0x141414),
    S('loafers_black', 'Black loafers', 1, 80, 'shoes01', 0x141414),
    H('beanie_navy', 'Navy beanie', 1, 18, 'beanie', [0x1d2a44, 0x16203a, 0]),
    H('beanie_mustard', 'Mustard beanie', 1, 18, 'beanie', [0xc89a28, 0xa87c18, 0]),
    H('cap_white', 'White cap', 1, 20, 'cap', [0xe8e8e4, 0xe8e8e4, 0x1c1d21]),
    H('cap_navy', 'Navy cap', 1, 20, 'cap', [0x1d2a44, 0x1d2a44, 0x10141e]),
    G('specs_tortoise', 'Tortoiseshell glasses', 1, 60, 'glasses', [0x101010, 0x6a4420, 0x0a0a0c]),
    G('shades_aviator', 'Gold-rimmed sunglasses', 1, 75, 'shades', [0x101010, 0xb89040, 0x1a1408]),
    B('pack_navy', 'Navy backpack', 1, 55, 'backpack', [0x1d2a44, 0x10182a]),
    B('bag_tan', 'Tan shoulder bag', 1, 65, 'shoulder', [0x9a7848, 0x5a4428]),
    M('bandana_navy', 'Navy bandana', 1, 14, 'bandana', [0x1d2a44, 0x10182a, 0]),
    V('gloves_black', 'Black leather gloves', 1, 45, 0x141416),

    // ---------------------------------------------------------------- Atelier Solenne (designer)
    T('silk_ivory', 'Ivory silk shirt', 2, 420, 'shirt', 0xf4eede),
    T('silk_black', 'Black silk shirt', 2, 420, 'shirt', 0x121214),
    T('cashmere_camel', 'Camel cashmere roll-neck', 2, 680, 'long', 0xb89060),
    T('cashmere_black', 'Black cashmere roll-neck', 2, 680, 'long', 0x151517),
    T('tailor_midnight', 'Midnight tailored jacket', 2, 1400, 'suit', 0x14182c),
    T('tailor_black', 'Black dinner jacket', 2, 1900, 'suit', 0x0e0e10),
    T('tailor_champagne', 'Champagne tailored jacket', 2, 1650, 'suit', 0xd8c8a0),
    T('tailor_white', 'White tuxedo jacket', 2, 2400, 'suit', 0xf2f0ea, { unlock: 'heist' }),
    T('velvet_burgundy', 'Burgundy velvet jacket', 2, 2200, 'suit', 0x5a1424, { unlock: 'missions3' }),
    T('coat_charcoal', 'Charcoal car coat', 2, 1100, 'jacket', 0x2a2c30),
    L('tailored_black', 'Black tailored trousers', 2, 480, 'trousers', 0x121214),
    L('tailored_midnight', 'Midnight tailored trousers', 2, 480, 'trousers', 0x14182c),
    L('tailored_cream', 'Cream tailored trousers', 2, 520, 'trousers', 0xd8ceb8),
    L('tailored_white', 'White tuxedo trousers', 2, 620, 'trousers', 0xf2f0ea, { unlock: 'heist' }),
    L('skirt_ivory', 'Ivory pleated skirt', 2, 560, 'skirt', 0xe8dfc8, { for: 'f', note: 'worn with a blouse in the colour of your top' }),
    L('skirt_black', 'Black evening skirt', 2, 590, 'skirt', 0x121214, { for: 'f', note: 'worn with a blouse in the colour of your top' }),
    S('patent_black', 'Black patent shoes', 2, 650, 'shoes04', 0x09090b),
    S('suede_tan', 'Tan suede loafers', 2, 580, 'shoes01', 0xb08a58),
    S('trainers_gold', 'Gold-trimmed trainers', 2, 720, 'shoes05', 0xd8c060, { unlock: 'races3' }),
    H('fedora_black', 'Black felt fedora', 2, 320, 'fedora', [0x18181a]),
    H('fedora_camel', 'Camel felt fedora', 2, 340, 'fedora', [0xa8845a]),
    G('shades_solenne', 'Solenne sunglasses', 2, 380, 'shades', [0x101010, 0x1a1a1c, 0x2a1a10]),
    G('specs_gold', 'Gold wire glasses', 2, 310, 'glasses', [0x101010, 0xc8a040, 0x0a0a0c]),
    B('bag_black', 'Black leather shoulder bag', 2, 900, 'shoulder', [0x141416, 0x2a2a2e]),
    V('gloves_driving', 'Brown driving gloves', 2, 240, 0x6a4424),

    // ---------------------------------------------------------------- Stump & Saddle Outfitters (outdoor and work wear)
    T('field_olive', 'Olive field jacket', 3, 140, 'jacket', 0x4a5236),
    T('field_parka', 'Green parka', 3, 140, 'jacket', 0x2a7a4a),
    T('waxed_brown', 'Brown waxed jacket', 3, 180, 'jacket', 0x4a3626),
    T('hivis_jacket', 'Hi-vis jacket', 3, 45, 'jacket', 0xd8e020),
    T('gilet_quilted', 'Quilted body warmer', 3, 90, 'jacket', 0x3c4038, { sleeve: 0.05 }),
    T('check_red', 'Red work shirt', 3, 40, 'stripe', 0x9a2a20),
    T('check_green', 'Green work shirt', 3, 40, 'stripe', 0x2a6a44),
    T('thermal_grey', 'Grey thermal top', 3, 30, 'long', 0x7a7e84),
    T('overalls_navy', 'Navy overalls', 3, 70, 'overalls', 0x16335f),
    T('overalls_tan', 'Tan bib overalls', 3, 85, 'overalls', 0xa08460),
    T('overalls_mustard', 'Mustard bib overalls', 3, 85, 'overalls', 0xd8a020),
    T('overalls_orange', 'Hi-vis orange overalls', 3, 95, 'overalls', 0xe86818),
    L('work_tan', 'Tan canvas work trousers', 3, 60, 'trousers', 0x8a7a58),
    L('work_black', 'Black work trousers', 3, 60, 'trousers', 0x1a1a1a),
    L('cargo_olive', 'Olive cargo trousers', 3, 65, 'trousers', 0x4a5236),
    L('rain_black', 'Black waterproof trousers', 3, 55, 'trousers', 0x202226),
    L('cargo_shorts', 'Khaki cargo shorts', 3, 40, 'shorts', 0x8a7a58, { leg: 0.46 }),
    S('boots_tan', 'Tan work boots', 3, 95, 'shoes03', 0x8a6a3a),
    S('boots_brown', 'Brown work boots', 3, 95, 'shoes03', 0x3a2a1c),
    S('boots_black', 'Black steel-toe boots', 3, 110, 'shoes03', 0x141414),
    S('hikers_brown', 'Brown hiking shoes', 3, 85, 'shoes02', 0x5a4a3a),
    H('hardhat_yellow', 'Yellow hard hat', 3, 35, 'hardhat', [0xe8c818, 0xe8c818, 0xe8c818]),
    H('hardhat_white', 'White hard hat', 3, 35, 'hardhat', [0xe8e8e4, 0xe8e8e4, 0xe8e8e4]),
    H('cap_olive', 'Olive field cap', 3, 15, 'cap', [0x4a5236, 0x4a5236, 0x2a3020]),
    H('beanie_orange', 'Orange watch cap', 3, 14, 'beanie', [0xe86818, 0xc85408, 0]),
    H('helmet_black', 'Black crash helmet', 3, 120, 'helmet', [0x101012, 0x08080a, 0x141416], { unlock: 'stunts5' }),
    G('specs_safety', 'Safety glasses', 3, 20, 'glasses', [0x101010, 0xd8c020, 0x0a0a0c]),
    B('pack_olive', 'Olive rucksack', 3, 80, 'backpack', [0x4a5236, 0x2a3020]),
    M('mask_dust', 'Dust mask', 3, 6, 'facemask', [0xe8e8e4, 0xd8d020, 0]),
    M('bandana_camo', 'Olive neck scarf', 3, 12, 'bandana', [0x4a5236, 0x2a3020, 0]),
    M('balaclava_black', 'Black balaclava', 3, 25, 'balaclava', [0x121214, 0x121214, 0], { unlock: 'robbery' }),
    V('gloves_work', 'Tan work gloves', 3, 18, 0xa08050),

    // ---------------------------------------------------------------- round 10: whole sets made in Blender (outfits_r10.glb)
    // A set is a top and its bottoms cut as one mesh with its own print (color null: worn as made); the
    // legs item underneath is kept in the wardrobe but not shown while a set is worn (as with overalls).
    T('set_board', 'Tank top and board shorts', 0, 32, 'r10_beach_m', null, { set: true, sleeve: 0.05 }),
    T('set_trunks', 'Navy swim trunks', 0, 18, 'r10_swim_m', null, { set: true, sleeve: 0.05 }),
    T('set_bikini', 'Rose polka-dot swimsuit', 1, 38, 'r10_bikini_f', null, { set: true, for: 'f', sleeve: 0.05 }),
    T('set_tropical', 'Tropical shirt and cargo shorts', 1, 58, 'r10_tourist', null, { set: true, sleeve: 0.33 }),
    T('set_hivis', 'Hi-vis tee and work trousers', 3, 55, 'r10_hivis', null, { set: true, sleeve: 0.32 }),
    T('set_baggy', 'Oversized tee and baggy jeans', 0, 45, 'r10_street', null, { set: true, sleeve: 0.45 }),
    T('set_track', 'Black tracksuit', 1, 70, 'r10_track', null, { set: true }),
    T('set_club_m', 'Patterned club shirt and slim trousers', 2, 140, 'r10_club_m', null, { set: true, sleeve: 0.3 }),
    T('set_sequin', 'Sequin top and leather shorts', 2, 160, 'r10_club_f', null, { set: true, for: 'f', sleeve: 0.05 }),
    // (uniforms: on the shelf of the work-wear shop once the job has been done)
    T('set_police', 'Patrol uniform (costume)', 3, 120, 'r10_police', null, { set: true, sleeve: 0.34, unlock: 'missions3' }),
    T('set_medic', 'Paramedic uniform (costume)', 3, 110, 'r10_paramedic', null, { set: true, sleeve: 0.3, unlock: 'missions3' }),
];
export const ITEM = new Map(ITEMS.map((it) => [it.id, it]));

// What each of the four has on when a game begins (and owns from the start). The ids
// follow roster.js CAST (mara, dez, lena, tomas).
export const STARTING = [
    { top: 'tee_sky', legs: 'chinos_navy', shoes: 'trainers_white', hat: null, glasses: null, bag: null, mask: null, gloves: null },
    { top: 'overalls_mustard', legs: 'trousers_grey', shoes: 'boots_brown', hat: null, glasses: null, bag: null, mask: null, gloves: null },
    { top: 'shirt_white', legs: 'trousers_black', shoes: 'oxfords_black', hat: null, glasses: null, bag: null, mask: null, gloves: null },
    { top: 'jacket_dark', legs: 'trousers_charcoal', shoes: 'loafers_black', hat: 'cap_black', glasses: 'specs_plain', bag: null, mask: null, gloves: null },
];

// The cut of a top as a mesh of the pack (the skinned people), for a man and for a woman.
export const TOP_MESH = {
    tee: ['male_casualsuit06', 'female_casualsuit01'], long: ['male_casualsuit02', 'male_casualsuit02'], shirt: ['male_casualsuit01', 'male_casualsuit01'],
    stripe: ['male_casualsuit03', 'male_casualsuit03'], jacket: ['male_casualsuit05', 'male_casualsuit05'], suit: ['male_elegantsuit01', 'male_elegantsuit01'],
    overalls: ['male_worksuit01', 'male_worksuit01'],
    // (round 10 sets: the same mesh for a man and a woman)
    r10_beach_m: ['r10_beach_m', 'r10_beach_m'], r10_swim_m: ['r10_swim_m', 'r10_beach_m'], r10_bikini_f: ['r10_beach_m', 'r10_bikini_f'], r10_tourist: ['r10_tourist', 'r10_tourist'], r10_hivis: ['r10_hivis', 'r10_hivis'],
    r10_street: ['r10_street', 'r10_street'], r10_track: ['r10_track', 'r10_track'], r10_club_m: ['r10_club_m', 'r10_club_m'], r10_club_f: ['r10_club_m', 'r10_club_f'], r10_police: ['r10_police', 'r10_police'], r10_paramedic: ['r10_paramedic', 'r10_paramedic'],
};
// (the colours the figures of blocks and the far level wear for a set: top, bottoms)
export const SET_COLORS = { r10_beach_m: [0xe8e4dc, 0x1f6aa0], r10_swim_m: [0xd8b8a0, 0x16324e], r10_bikini_f: [0xc83a5a, 0xc83a5a], r10_tourist: [0x2aa6b8, 0xb8a27a], r10_hivis: [0xd8e020, 0x3a3e46], r10_street: [0xeeeeea, 0x3a5a8a],
    r10_track: [0x1a1a20, 0x1a1a20], r10_club_m: [0x5a1a2a, 0x16161a], r10_club_f: [0xc8c8d8, 0x141416], r10_police: [0x2a3c64, 0x1a2238], r10_paramedic: [0x1f4a7a, 0x22283a] };
export const SET_CUTS = new Set(['r10_beach_m', 'r10_swim_m', 'r10_bikini_f', 'r10_tourist', 'r10_hivis', 'r10_street', 'r10_track', 'r10_club_m', 'r10_club_f', 'r10_police', 'r10_paramedic']);
// What the legs make of it: a skirt, leggings and denim shorts come with their own top
// (women only); shorts are trousers worn to above the knee.
export const LEGS_MESH = { skirt: 'female_elegantsuit01', leggings: 'female_sportsuit01', hotpants: 'female_casualsuit02' };
export const LEG_CUT = { shorts: 0.4 };
// how a top shows on the figures of blocks: sleeves (1 long, 0 short, -1 none), an open jacket
export const TOP_BLOCK = { tee: { sleeves: 0 }, long: { sleeves: 1 }, shirt: { sleeves: 1, collar: 1 }, stripe: { sleeves: 1, collar: 1, stripes: 1 }, jacket: { sleeves: 1, jacket: 1 }, suit: { sleeves: 1, jacket: 2 }, overalls: { sleeves: 0, bib: 1 },
    r10_beach_m: { sleeves: -1 }, r10_swim_m: { sleeves: -1 }, r10_bikini_f: { sleeves: -1 }, r10_tourist: { sleeves: 0, collar: 1 }, r10_hivis: { sleeves: 0 }, r10_street: { sleeves: 0 }, r10_track: { sleeves: 1, jacket: 1 },
    r10_club_m: { sleeves: 0, collar: 1 }, r10_club_f: { sleeves: -1 }, r10_police: { sleeves: 0, collar: 1 }, r10_paramedic: { sleeves: 0, collar: 1 } };

// ---------------------------------------------------------------------- the barber
export const HAIR_NAMES = {
    short: 'Short', cropped: 'Cropped', buzz: 'Buzz cut', bald: 'Shaved head', receding: 'Swept back', afro: 'Afro', curls: 'Curls', long: 'Long', bob: 'Bob', fringe: 'Fringe',
    ponytail: 'Ponytail', bun: 'Bun', braids: 'Braids', dreads: 'Dreadlocks', mohawk: 'Mohawk', undercut: 'Undercut',
};
// (round 31: 2026 dollars, prices.js) the barber's old figures scaled to the real 2026 prices of PRICE.barber:
// a plain short cut (old $25) is PRICE.barber.cut, a plain colour (old $30) PRICE.barber.colour, a shave (old $10)
// PRICE.barber.shave; the dearer cuts, colours and beards keep their share of those.
const cut$ = (p) => tidy(p * PRICE.barber.cut / 25), col$ = (p) => tidy(p * PRICE.barber.colour / 30), shave$ = (p) => tidy(p * PRICE.barber.shave / 10);
export const HAIR_PRICE = Object.fromEntries(Object.entries({ short: 25, cropped: 20, buzz: 15, bald: 15, receding: 25, afro: 45, curls: 45, long: 40, bob: 40, fringe: 35, ponytail: 30, bun: 30, braids: 60, dreads: 80, mohawk: 50, undercut: 40 }).map(([k, p]) => [k, cut$(p)]));
export const HAIR_COLORS = [
    ['Black', 0x0c0a09, 30], ['Dark brown', 0x1f1610, 30], ['Brown', 0x3b2716, 30], ['Chestnut', 0x5a3418, 30], ['Auburn', 0x6e2c14, 30], ['Copper', 0x8a3212, 35],
    ['Sand', 0x8c6f44, 35], ['Blond', 0xb89455, 35], ['Ash blonde', 0xb4a684, 35], ['Platinum', 0xd8d2b8, 55], ['Grey', 0x8a8a88, 30], ['White', 0xd8d6d0, 40],
    ['Pink', 0xd85a8a, 70], ['Electric blue', 0x2a5ad8, 70], ['Green', 0x2a8a4a, 70], ['Purple', 0x6a3a9a, 70],
].map(([n, c, p]) => [n, c, col$(p)]);
export const BEARDS = [
    ['none', 'Clean shaven', 10, 0], ['stubble1', 'Light stubble', 8, 0.4], ['stubble', 'Heavy stubble', 8, 0.8], ['moustache', 'Moustache', 15, 0.4],
    ['goatee', 'Goatee', 15, 0.4], ['shortbeard', 'Short beard', 20, 0.85], ['fullbeard', 'Full beard', 25, 0.85],
].map(([id, n, p, d]) => [id, n, shave$(p), d]);
export const BROWS = [['0', 'Natural', 0], ['1', 'Arched', 12], ['2', 'Thin', 12], ['3', 'Heavy', 12]].map(([id, n, p]) => [id, n, usd('retail', p)]);
// what style.js charges when a cut, colour, beard or brow has no price of its own
export const BARBER_DEFAULT = { cut: cut$(30), colour: col$(35), beard: shave$(10), brow: usd('retail', 12) };

// ---------------------------------------------------------------------- names of the shops
export const BARBER_NAMES = ['Clip Joint Barbers', 'The Fade Room', 'Razor & Tide', 'Harbor Cuts', 'Old Town Barbers', 'Short Back & Sides', 'The Chair', 'Comb & Collar', 'Brightwater Barbers', 'Cedar Fork Clippers', 'Sawdust Barbers'];
export const TATTOO_NAMES = ['Inkwell Tattoo', 'Black Gull Tattoo', 'Needle & Tide', 'Low Tide Ink', 'Iron Lotus Tattoo', 'Saltline Tattoo', 'Pine & Needle Tattoo'];

// a plain colour's name, for the save slot's line and the keepers' remarks
const NAMED = [[0x0c0c0e, 'black'], [0xf0f0ee, 'white'], [0x8a8d92, 'grey'], [0x34363a, 'charcoal'], [0xb02a2a, 'red'], [0x7a2434, 'burgundy'], [0xf08a3a, 'orange'], [0xd8a020, 'mustard'], [0xd8e020, 'hi-vis'],
    [0x2a7a4a, 'green'], [0x4a5236, 'olive'], [0x1e6a70, 'teal'], [0x00abeb, 'sky-blue'], [0x3c5a80, 'denim-blue'], [0x1d2a44, 'navy'], [0x9ab8d8, 'pale blue'], [0x6a3a9a, 'purple'], [0xe07860, 'coral'],
    [0xa08460, 'tan'], [0xd8ceb8, 'cream'], [0x4a3626, 'brown'], [0xa89868, 'khaki'], [0xb89060, 'camel']];
export function colorName(hex) {
    if (hex === null || hex === undefined) return 'denim-blue';
    let best = 'grey', bd = 1e9;
    const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255;
    for (const [c, n] of NAMED) { const d = (((c >> 16) & 255) - r) ** 2 + (((c >> 8) & 255) - g) ** 2 + ((c & 255) - b) ** 2; if (d < bd) { bd = d; best = n; } }
    return best;
}
