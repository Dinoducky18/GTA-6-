// Real clothing brands on the clothes of the clothes shops (game/style.js), as plain
// lettering in the item's name only: never a logo mark (no swoosh, no jumpman, no
// stripes, no monogram). A table over the catalogue of game/styledata.js: each item id
// gets a brand, a model name and, where the brand sets it, a price. A few new items, and
// the brand stores the clothes shops become (Target's clothing aisle, Foot Locker, Nike,
// Supreme, Ralph Lauren, Gucci, Louis Vuitton, Carhartt).
//
// Nothing of styledata.js is rewritten: applyBrands(ITEMS, ITEM) (style.js calls it
// once) adds the new items to the catalogue and writes brand, model, name and price on
// the items this table names. Internal ids stay as they were: old saves load.
// Plain data: node.js reads it.

import { usd } from '../game/prices.js';      // (round 31 economy rule: prices.js imported at the top)

// [id, brand, model, price (or 0 to keep the catalogue's)]
const B = [
    // ---------------------------------------------------------------- basics and streetwear
    ['tee_black', 'Champion', 'Script Tee (black)', 25], ['tee_grey', 'Champion', 'Heritage Tee (grey marl)', 25],
    ['tee_red', 'Supreme', 'Box Logo Tee (red)', 54], ['tee_orange', 'Puma', 'Essentials Tee (orange)', 25],
    ['long_navy', 'Under Armour', 'Tech Long Sleeve (navy)', 35], ['long_olive', 'Carhartt', 'Pocket Long Sleeve (olive)', 30],
    ['hood_grey', 'Nike', 'Tech Fleece Full-Zip (grey)', 130], ['jeans_blue', "Levi's", '501 Original (blue)', 70],
    ['jeans_black', "Levi's", '511 Slim (black)', 70], ['joggers_grey', 'Nike', 'Tech Fleece Joggers (grey)', 110],
    ['shorts_denim', "Levi's", '501 Cut-Off Shorts', 50], ['canvas_white', 'Converse', 'Chuck Taylor All Star (white)', 65],
    ['canvas_black', 'Vans', 'Old Skool (black)', 70], ['canvas_red', 'Converse', 'Chuck 70 (red)', 85],
    ['cap_black', 'Nike', 'Heritage86 Cap (black)', 25], ['cap_red', 'Supreme', 'Camp Cap (red)', 48],
    ['beanie_grey', 'Carhartt', 'Watch Hat (grey)', 20], ['pack_grey', 'The North Face', 'Borealis Backpack (grey)', 99],
    // ---------------------------------------------------------------- the high street
    ['tee_sky', 'Nike', 'Dri-FIT Tee (sky blue)', 35], ['tee_teal', 'Adidas', 'Adicolor Classics Tee (teal)', 35],
    ['tee_mustard', 'Stussy', 'Basic Stock Tee (mustard)', 50], ['shirt_white', 'Ralph Lauren', 'Oxford Shirt (white)', 110],
    ['shirt_blue', 'Tommy Hilfiger', 'Oxford Shirt (pale blue)', 80], ['shirt_coral', 'Tommy Hilfiger', 'Linen Shirt (coral)', 70],
    ['stripe_burgundy', 'Ralph Lauren', 'Striped Poplin Shirt (burgundy)', 125], ['stripe_navy', 'Tommy Hilfiger', 'Striped Shirt (navy)', 85],
    ['jumper_mustard', 'Essentials', 'Crewneck (mustard)', 100], ['jumper_charcoal', 'Essentials', 'Crewneck (charcoal)', 100],
    ['jumper_red', 'Adidas', 'Firebird Track Top (red)', 80], ['jacket_dark', 'The North Face', 'Denali Jacket (black)', 180],
    ['jacket_denim', "Levi's", 'Trucker Jacket (denim)', 98], ['jacket_tan', 'Carhartt', 'Detroit Jacket (tan)', 199],
    ['gilet_navy', 'The North Face', 'Nuptse Vest (navy)', 220], ['suit_grey', 'Ralph Lauren', 'Soft Tailored Jacket (grey)', 498],
    ['suit_navy', 'Ralph Lauren', 'Soft Tailored Jacket (navy)', 498], ['chinos_navy', 'Tommy Hilfiger', 'Chinos (navy)', 70],
    ['chinos_olive', 'Carhartt', 'Sid Pant (olive)', 90], ['jeans_indigo', "Levi's", '512 Slim Taper (dark indigo)', 80],
    ['shorts_white', 'Nike', 'Court Shorts (white)', 45], ['leggings_black', 'Lululemon', 'Align Leggings (black)', 98],
    ['hotpants_denim', "Levi's", 'Ribcage Shorts (denim)', 60], ['trainers_white', 'Nike', "Air Force 1 '07 (white)", 115],
    ['trainers_black', 'Adidas', 'Samba OG (black)', 100], ['runners_grey', 'New Balance', '990v6 (grey)', 200],
    ['beanie_navy', 'The North Face', 'Salty Dog Beanie (navy)', 30], ['beanie_mustard', 'Carhartt', 'Watch Hat (mustard)', 22],
    ['cap_white', 'Nike', 'Club Cap (white)', 28], ['cap_navy', 'Ralph Lauren', 'Polo Cap (navy)', 45],
    ['pack_navy', 'The North Face', 'Jester Backpack (navy)', 75],
    // ---------------------------------------------------------------- luxury (expensive)
    ['silk_ivory', 'Gucci', 'Silk Shirt (ivory)', 1500], ['silk_black', 'Louis Vuitton', 'Silk Shirt (black)', 1800],
    ['cashmere_camel', 'Moncler', 'Cashmere Roll-Neck (camel)', 950], ['cashmere_black', 'Balenciaga', 'Roll-Neck (black)', 1150],
    ['tailor_midnight', 'Gucci', 'Tailored Jacket (midnight)', 3200], ['tailor_black', 'Louis Vuitton', 'Dinner Jacket (black)', 4200],
    ['tailor_champagne', 'Gucci', 'Tailored Jacket (champagne)', 3500], ['tailor_white', 'Louis Vuitton', 'Tuxedo Jacket (white)', 4800],
    ['velvet_burgundy', 'Gucci', 'Velvet Jacket (burgundy)', 4500], ['coat_charcoal', 'Canada Goose', 'Langford Parka (charcoal)', 1450],
    ['tailored_black', 'Gucci', 'Tailored Trousers (black)', 1100], ['tailored_midnight', 'Gucci', 'Tailored Trousers (midnight)', 1100],
    ['tailored_cream', 'Louis Vuitton', 'Tailored Trousers (cream)', 1250], ['tailored_white', 'Louis Vuitton', 'Tuxedo Trousers (white)', 1400],
    ['skirt_ivory', 'Gucci', 'Pleated Skirt (ivory)', 1600], ['skirt_black', 'Louis Vuitton', 'Evening Skirt (black)', 2100],
    ['patent_black', 'Gucci', 'Leather Loafers (black)', 980], ['suede_tan', 'Louis Vuitton', 'Suede Loafers (tan)', 1150],
    ['trainers_gold', 'Off-White', 'Out Of Office (gold trim)', 795], ['fedora_black', 'Gucci', 'Felt Fedora (black)', 890],
    ['fedora_camel', 'Louis Vuitton', 'Felt Fedora (camel)', 950], ['shades_solenne', 'Gucci', 'Square Sunglasses', 520],
    ['specs_gold', 'Chrome Hearts', 'Gold Frames', 1200], ['bag_black', 'Louis Vuitton', 'Leather Shoulder Bag (black)', 2900],
    ['gloves_driving', 'Gucci', 'Driving Gloves (brown)', 690],
    // ---------------------------------------------------------------- work and outdoor
    ['field_olive', 'Carhartt', 'Field Jacket (olive)', 160], ['field_parka', 'Canada Goose', 'Expedition Parka (green)', 1300],
    ['gilet_quilted', 'The North Face', 'Quilted Vest', 150], ['check_red', 'Carhartt', 'Work Shirt (red)', 45],
    ['check_green', 'Carhartt', 'Work Shirt (green)', 45], ['thermal_grey', 'Carhartt', 'Thermal Henley (grey)', 40],
    ['overalls_navy', 'Carhartt', 'Bib Overalls (navy)', 70], ['overalls_tan', 'Carhartt', 'Duck Bib Overalls (tan)', 70],
    ['work_tan', 'Carhartt', 'Double-Knee Work Pant (tan)', 65], ['cargo_olive', 'The North Face', 'Cargo Pants (olive)', 85],
    ['rain_black', 'The North Face', 'Rain Pants (black)', 90], ['boots_tan', 'Carhartt', 'Work Boots (tan)', 160],
    ['hikers_brown', 'The North Face', 'Hiking Shoes (brown)', 140], ['cap_olive', 'Carhartt', 'Canvas Cap (olive)', 25],
    ['beanie_orange', 'Carhartt', 'Watch Hat (orange)', 20], ['pack_olive', 'The North Face', 'Recon Pack (olive)', 99],
];

// New items, built from what the people's meshes already have (the same fields as
// styledata.js: shelf, band, cut or mesh, colour).
// (round 31: 2026 dollars, prices.js) the brands' prices (about 2020 list prices) convert once, here ('retail')
const T = (id, brand, model, band, price, cut, color, o = {}) => ({ id, brand, model, slot: 'top', cat: cut === 'jacket' || cut === 'suit' ? 'jackets' : 'tops', band, price: usd('retail', price), cut, color, ...o });
const S = (id, brand, model, band, price, mesh, color, o = {}) => ({ id, brand, model, slot: 'shoes', cat: 'shoes', band, price: usd('retail', price), mesh, color, ...o });
const P = (id, brand, model, band, price, kind, c) => ({ id, brand, model, slot: 'bag', cat: 'bags', band, price: usd('retail', price), kind, c });
import { MINI } from '../core/edition.js';

export const NEW_ITEMS = [
    S('af1_black', 'Nike', "Air Force 1 '07 (black)", 1, 115, 'shoes05', 0x1a1a1c),
    S('jordan4_red', 'Jordan', '4 Retro (fire red)', 1, 210, 'shoes05', 0xb02a2a),
    S('jordan1_high', 'Jordan', '1 Retro High OG (red and white)', 1, 180, 'shoes05', 0xc8202a),
    S('samba_white', 'Adidas', 'Samba OG (white)', 1, 100, 'shoes05', 0xf0f0ee),
    S('nb550_white', 'New Balance', '550 (white and green)', 1, 110, 'shoes05', 0xe4ece2),
    S('slide_bone', 'Adidas', 'Yeezy Slide (bone)', 1, 70, 'shoes06', 0xd8ceb8),
    S('sk8hi_black', 'Vans', 'Sk8-Hi (black)', 0, 75, 'shoes06', 0x1a1a1c),
    S('suede_blue', 'Puma', 'Suede Classic (blue)', 0, 75, 'shoes05', 0x2a4a8a),
    T('ua_tee', 'Under Armour', 'Tech Tee (red)', 0, 30, 'tee', 0xb02a2a),
    T('sup_hoodie', 'Supreme', 'Box Logo Hoodie (red)', 1, 168, 'long', 0xb0181c),
    T('ess_hoodie', 'Essentials', 'Hoodie (cream)', 1, 100, 'long', 0xd8ceb8),
    T('gd_tee', 'Gallery Dept', 'Painted Tee (black)', 1, 240, 'tee', 0x1a1a1c),
    T('lulu_tee', 'Lululemon', 'Metal Vent Tech Tee (grey)', 1, 78, 'tee', 0x8a8d92),
    T('tnf_nuptse', 'The North Face', '1996 Nuptse Jacket (black)', 1, 320, 'jacket', 0x1a1a1c),
    T('ch_tee', 'Chrome Hearts', 'Pocket Tee (white)', 2, 450, 'tee', 0xf0f0ee),
    T('ow_tee', 'Off-White', 'Oversized Tee (white)', 2, 395, 'tee', 0xf2f2f0),
    T('bal_hoodie', 'Balenciaga', 'Oversized Hoodie (black)', 2, 1250, 'long', 0x121214),
    T('mon_puffer', 'Moncler', 'Maya Puffer Jacket (black)', 2, 1650, 'jacket', 0x141416),
    T('cg_bomber', 'Canada Goose', 'Chilliwack Bomber (navy)', 3, 1295, 'jacket', 0x1d2a44),
    P('lv_pack', 'Louis Vuitton', 'Leather Backpack (brown)', 2, 3400, 'backpack', [0x5a3a22, 0x3a2414]),
];

export const BRAND_OF = new Map(B.map(([id, brand, model, price]) => [id, { brand, model, price: price ? usd('retail', price) : 0 }]));      // (round 31: 2026 dollars)
export const BRANDS = [...new Set([...B.map((b) => b[1]), ...NEW_ITEMS.map((i) => i.brand)])].sort();
export const LUXURY = new Set(['Gucci', 'Louis Vuitton', 'Balenciaga', 'Chrome Hearts', 'Off-White', 'Moncler', 'Canada Goose']);

// The brand stores. sells(item): its brands, and (for the stores that have them) the
// unbranded things of their price bands.
export const STORES = {
    target: { name: 'Target', sign: 'TARGET', bg: '#cc0000', color: '#ffffff', brands: ['Champion', 'Puma', "Levi's", 'Under Armour'], bands: [0, 1], blurb: "Target's clothing aisle: basics by the bundle, Champion, Levi's and a decent jacket." },
    footlocker: { name: 'Foot Locker', sign: 'FOOT LOCKER', bg: '#111111', color: '#ffffff', brands: ['Nike', 'Jordan', 'Adidas', 'New Balance', 'Converse', 'Vans', 'Puma', 'Champion', 'Under Armour'], bands: [], blurb: 'Trainers by the wall: Nike, Jordan, Adidas, New Balance, Converse, Vans, Puma.' },
    nike: { name: 'Nike', sign: 'NIKE', bg: '#111111', color: '#ffffff', brands: ['Nike', 'Jordan'], bands: [], blurb: 'Nike and Jordan: Air Force 1, Jordan 4, Tech Fleece, Dri-FIT.' },
    supreme: { name: 'Supreme', sign: 'SUPREME', bg: '#e3001b', color: '#ffffff', brands: ['Supreme', 'Stussy', 'Essentials', 'Gallery Dept'], bands: [], blurb: 'Streetwear: Supreme, Stussy, Essentials, Gallery Dept. The queue is part of it.' },
    ralphlauren: { name: 'Ralph Lauren', sign: 'RALPH LAUREN', bg: '#0b1f3a', color: '#ffffff', brands: ['Ralph Lauren', 'Tommy Hilfiger', 'Lululemon', "Levi's", 'Adidas'], bands: [1], blurb: 'Oxford shirts, chinos and a soft tailored jacket.' },
    gucci: { name: 'Gucci', sign: 'GUCCI', bg: '#0b2a1c', color: '#d4b46a', brands: [...LUXURY], bands: [2], blurb: 'Gucci, Balenciaga, Moncler, Chrome Hearts. If you have to ask, try Target.' },
    louisvuitton: { name: 'Louis Vuitton', sign: 'LOUIS VUITTON', bg: '#3b2a1e', color: '#e6d3a3', brands: [...LUXURY], bands: [2], blurb: 'Louis Vuitton, Off-White, Canada Goose. Tailoring and leather by appointment, or now.' },
    carhartt: { name: 'Carhartt', sign: 'CARHARTT', bg: '#c4881c', color: '#1a1a1a', brands: ['Carhartt', 'The North Face', 'Canada Goose', "Levi's"], bands: [3], blurb: 'Work wear and outdoor: Carhartt, The North Face, Canada Goose.' },
};
for (const [id, s] of Object.entries(STORES)) s.id = id;
// Which store a clothes shop of each band becomes, in turn (style.js placeShops).
export const ROTATION = [['target', 'footlocker'], ['nike', 'supreme', 'footlocker', 'ralphlauren'], ['gucci', 'louisvuitton'], ['carhartt']];
// (the Mini edition has no countryside, where the work-wear shops of band 3 stand: the everyday shops take Carhartt in turn)
if (MINI) ROTATION[0].push('carhartt');

export function sells(store, it) {
    if (!store || !it) return false;
    if (it.brand) return store.brands.includes(it.brand);
    return store.bands.includes(it.band);
}

// Once, before the shops open: the new items into the catalogue, the brands onto the old.
let applied = false;
export function applyBrands(ITEMS, ITEM) {
    if (applied) return;
    applied = true;
    for (const n of NEW_ITEMS) {
        if (ITEM.has(n.id)) continue;
        const it = { ...n, name: `${n.brand} ${n.model}` };
        ITEMS.push(it); ITEM.set(it.id, it);
    }
    for (const it of ITEMS) {
        const b = BRAND_OF.get(it.id);
        if (!b) continue;
        it.brand = b.brand; it.model = b.model; it.plain = it.name;
        it.name = `${b.brand} ${b.model}`;
        if (b.price) it.price = b.price;
    }
}

// The clothes shops (stylesites.js) as brand stores: name, sign, what each sells.
export function brandSites(sites) {
    const k = [0, 0, 0, 0];
    for (const s of sites) {
        if (s.kind !== 'clothes') continue;
        const rot = ROTATION[s.band] || ROTATION[0], st = STORES[rot[k[s.band]++ % rot.length]];
        const district = s.name.includes(', ') ? s.name.slice(s.name.indexOf(', ') + 2) : s.district;
        s.store = st.id; s.brand = st.name; s.name = district ? `${st.name}, ${district}` : st.name;
        s.sign = { text: st.name, bg: st.bg, color: st.color };
        s.blurb = st.blurb;
        s.sells = (it) => sells(st, it);
    }
    return sites;
}

// A brand store from any spelling of its name ('nike', 'Foot Locker', 'louis vuitton' ...).
const normS = (n) => String(n || '').toLowerCase().replace(/[^a-z0-9]/g, '');
export function storeByName(name) { const k = normS(name); if (!k) return null; for (const st of Object.values(STORES)) if (normS(st.id) === k || normS(st.name) === k) return st; return k === 'nikestore' || k === 'jordan' ? STORES.nike : null; }
