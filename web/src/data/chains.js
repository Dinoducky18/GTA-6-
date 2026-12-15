// The real stores of the map: Walmart, Target, Publix, Best Buy, The Home Depot, Apple,
// CVS, Walgreens, 7-Eleven, Wawa, McDonald's, Chick-fil-A, Taco Bell, Starbucks, AutoZone
// and the petrol stations (Shell, Chevron, Exxon). Names as plain lettering only, never a
// logo; a store's colours are plain paint on its sign box, its colour band and its walls.
// Plain data (no meshes, nothing of the page): node.js reads it (web/test/stores.mjs).
//
//   CHAINS[id] = {
//     id, name        the name as the player reads it ("The Home Depot")
//     sign            the name in the sign atlas (data/brands.js SHOPS / ROADSIDE)
//     bg, fg          the sign's colours (CSS); band: the colour band / wall paint (hex)
//     kind            what it is: bigbox, grocery, electronics, tools, phones, pharmacy,
//                     convenience, food, coffee, autoparts, fuel, clothes
//     cat             its kind of place on the maps: bigstore, convenience, fastfood, fuel
//     use             what the building is inside (world/interiors/floorplan.js usageOf):
//                     'shop' (shelves, counter, till), 'restaurant', 'petrol'
//     what            the line on the map's tooltip
//     blurb           the line under the store's name in its menu
//     items           the catalogue: [{ id, name, price, aisle, ... what it does }]
//                       heal: n        health back (food, drink, first aid)
//                       armour: n      body armour
//                       tool: id       a tool of the crime system (crowbar, petrol can ...)
//                       wear: id       a clothes item of game/styledata.js: to the wardrobe
//                       phone: id      a phone of PHONES below: the phone's look changes
//                       car: 'repair' | 'wash'   for the car you came in (or your own)
//                       clothes: band  the clothing aisle: opens the clothes screen
//   }
//
// Each chain looks the same everywhere: the same sign colours, the same band.

import { usd } from '../game/prices.js';

// (round 31: 2026 dollars, prices.js) the catalogue's figures are old (about 2020) shop prices:
// x the consumer price index ('retail'); the body repair kit is a car repair ('tuning'). The
// phones keep their figure: it is already the maker's launch price of a 2024 model.
const I = (id, name, price, aisle, o = {}) => ({ id, name, price: o.phone ? price : usd(o.car === 'repair' ? 'tuning' : 'retail', price), aisle, ...o });

// The phones a store can sell: the look of the phone (game/stores.js paints its case).
export const PHONES = {
    basic: { name: 'Prepaid flip phone', shell: '#2b2f36', edge: '#555b66' },
    galaxy: { name: 'Samsung Galaxy S24', shell: '#20232a', edge: '#8a93a6' },
    pixel: { name: 'Google Pixel 9', shell: '#e9e4da', edge: '#b9b1a2' },
    iphone: { name: 'iPhone 16 Pro', shell: '#3a3836', edge: '#c8c2b8' },
    iphonepink: { name: 'iPhone 16 (pink)', shell: '#f2c7d3', edge: '#e39bb0' },
    iphoneblue: { name: 'iPhone 16 (ultramarine)', shell: '#5b6ee8', edge: '#9aa6ff' },
};

const SNACKS = [I('water', 'Bottled water', 2, 'Drinks', { heal: 6 }), I('soda', 'Coca-Cola, 20 oz', 3, 'Drinks', { heal: 6 }), I('chips', "Lay's chips", 3, 'Snacks', { heal: 5 }), I('candy', "Snickers bar", 2, 'Snacks', { heal: 5 })];
const FIRSTAID = I('firstaid', 'First aid kit', 60, 'Health', { heal: 100 });

export const CHAINS = {
    // ------------------------------------------------------------------ big boxes
    walmart: {
        name: 'Walmart', sign: 'WALMART', bg: '#0071ce', fg: '#ffc220', band: 0x0071ce, kind: 'bigbox', cat: 'bigstore', use: 'shop',
        what: 'supercentre: groceries, clothes, electronics, sports', blurb: 'Groceries, clothes, electronics and sports under one roof. Everyday low prices.',
        items: [
            I('chicken', 'Rotisserie chicken', 8, 'Grocery', { heal: 35 }), I('sandwich', 'Turkey sandwich', 5, 'Grocery', { heal: 15 }), ...SNACKS,
            I('clothes', 'The clothing aisle', 0, 'Clothing', { clothes: 'target' }),
            I('tee', 'Plain white T-shirt', 6, 'Clothing', { wear: 'tee_white' }), I('jeans', 'Blue jeans', 18, 'Clothing', { wear: 'jeans_blue' }),
            I('flip', PHONES.basic.name, 30, 'Electronics', { phone: 'basic' }), I('galaxy', PHONES.galaxy.name, 799, 'Electronics', { phone: 'galaxy' }),
            I('bat', 'Louisville Slugger baseball bat', 45, 'Sports', { tool: 'bat' }), I('cooler', 'Fishing cooler and bait', 25, 'Sports', { note: 'Packed for a day on the water.' }),
            FIRSTAID,
        ],
    },
    target: {
        name: 'Target', sign: 'TARGET', bg: '#cc0000', fg: '#ffffff', band: 0xcc0000, kind: 'bigbox', cat: 'bigstore', use: 'shop',
        what: 'department store: groceries, clothes, electronics, home', blurb: 'Groceries, the clothing aisle, electronics and a coffee on the way out.',
        items: [
            I('salad', 'Good & Gather salad bowl', 7, 'Grocery', { heal: 18 }), I('pizza', 'Frozen pizza, heated at the cafe', 6, 'Grocery', { heal: 25 }), ...SNACKS,
            I('latte', 'Starbucks latte (the cafe by the doors)', 5, 'Grocery', { heal: 10 }),
            I('clothes', 'The clothing aisle', 0, 'Clothing', { clothes: 'target' }),
            I('cap', 'Black baseball cap', 12, 'Clothing', { wear: 'cap_black' }),
            I('pixel', PHONES.pixel.name, 799, 'Electronics', { phone: 'pixel' }), I('iphonepink', PHONES.iphonepink.name, 829, 'Electronics', { phone: 'iphonepink' }),
            I('bat', 'Aluminium baseball bat', 40, 'Sports', { tool: 'bat' }), FIRSTAID,
        ],
    },
    publix: {
        name: 'Publix', sign: 'PUBLIX', bg: '#3f8f29', fg: '#ffffff', band: 0x3f8f29, kind: 'grocery', cat: 'bigstore', use: 'shop',
        what: 'Florida supermarket', blurb: 'Where shopping is a pleasure. The deli makes the subs.',
        items: [
            I('pubsub', 'Chicken tender sub from the deli', 10, 'Deli', { heal: 40 }), I('cubano', 'Cuban sandwich from the deli', 9, 'Deli', { heal: 35 }),
            I('friedchicken', 'Fried chicken, 8 pieces', 12, 'Deli', { heal: 45 }), I('keylime', 'Key lime pie slice', 4, 'Bakery', { heal: 12 }),
            I('oj', 'Florida orange juice', 4, 'Drinks', { heal: 10 }), ...SNACKS, FIRSTAID,
        ],
    },
    // ------------------------------------------------------------------ electronics, tools, phones
    bestbuy: {
        name: 'Best Buy', sign: 'BEST BUY', bg: '#0046be', fg: '#fff200', band: 0x0046be, kind: 'electronics', cat: 'bigstore', use: 'shop',
        what: 'electronics', blurb: 'Phones, computers, games and the Geek Squad.',
        items: [
            I('galaxy', PHONES.galaxy.name, 799, 'Phones', { phone: 'galaxy' }), I('pixel', PHONES.pixel.name, 799, 'Phones', { phone: 'pixel' }), I('iphone', PHONES.iphone.name, 999, 'Phones', { phone: 'iphone' }),
            I('flip', PHONES.basic.name, 35, 'Phones', { phone: 'basic' }),
            I('energy', 'Red Bull at the till', 4, 'Checkout', { heal: 8 }), I('candy', 'Candy at the till', 2, 'Checkout', { heal: 5 }),
        ],
    },
    apple: {
        name: 'Apple', sign: 'APPLE', bg: '#f5f5f7', fg: '#1d1d1f', band: 0xe8e8ed, kind: 'phones', cat: 'bigstore', use: 'shop',
        what: 'phones', blurb: 'The phones on the tables are yours to try. Buy one and it is the phone in your pocket.',
        items: [
            I('iphone', PHONES.iphone.name, 999, 'iPhone', { phone: 'iphone' }), I('iphonepink', PHONES.iphonepink.name, 829, 'iPhone', { phone: 'iphonepink' }),
            I('iphoneblue', PHONES.iphoneblue.name, 829, 'iPhone', { phone: 'iphoneblue' }),
        ],
    },
    homedepot: {
        name: 'The Home Depot', sign: 'HOME DEPOT', bg: '#f96302', fg: '#ffffff', band: 0xf96302, kind: 'tools', cat: 'bigstore', use: 'shop',
        what: 'tools and hardware', blurb: 'Tools, hardware and everything for the yard. More saving, more doing.',
        items: [
            I('crowbar', 'Steel crowbar', 35, 'Tools', { tool: 'crowbar' }), I('knife', 'Utility knife', 25, 'Tools', { tool: 'knife' }),
            I('jerrycan', 'Petrol can, filled at the pump', 40, 'Outdoor', { tool: 'jerrycan' }), I('lighter', 'Grill lighter', 5, 'Outdoor', { tool: 'lighter' }),
            I('spraycan', 'Spray paint', 15, 'Paint', { tool: 'spraycan' }),
            I('hardhat', 'Hard hat', 22, 'Safety', { wear: 'hardhat_yellow' }), I('gloves', 'Work gloves', 15, 'Safety', { wear: 'gloves_work' }),
            I('hotdog', 'Hot dog at the door', 3, 'Snacks', { heal: 10 }),
        ],
    },
    autozone: {
        name: 'AutoZone', sign: 'AUTOZONE', bg: '#d52b1e', fg: '#ffffff', band: 0xf26522, kind: 'autoparts', cat: 'bigstore', use: 'shop',
        what: 'car parts (the body shops fit the rest)', blurb: 'Parts for the car you came in. Paint, wraps and kits are fitted at the body shops.',
        items: [
            I('repair', 'Body repair kit (your car comes out like new)', 450, 'Repairs', { car: 'repair' }), I('wash', 'Wash and wax kit', 25, 'Care', { car: 'wash' }),
            I('jerrycan', 'Petrol can', 40, 'Fuel', { tool: 'jerrycan' }), I('soda', 'Soda from the cooler', 3, 'Checkout', { heal: 6 }),
        ],
    },
    // ------------------------------------------------------------------ pharmacies and corner shops
    cvs: {
        name: 'CVS Pharmacy', sign: 'CVS', bg: '#cc0000', fg: '#ffffff', band: 0xcc0000, kind: 'pharmacy', cat: 'convenience', use: 'shop',
        what: 'pharmacy: health and first aid', blurb: 'Health and first aid, and a receipt as long as your arm.',
        items: [I('bandage', 'Bandages and antiseptic', 15, 'Health', { heal: 25 }), I('painkillers', 'Painkillers', 9, 'Health', { heal: 15 }), FIRSTAID, I('vitamin', 'Vitamin water', 3, 'Drinks', { heal: 8 }), ...SNACKS],
    },
    walgreens: {
        name: 'Walgreens', sign: 'WALGREENS', bg: '#e31837', fg: '#ffffff', band: 0xe31837, kind: 'pharmacy', cat: 'convenience', use: 'shop',
        what: 'pharmacy: health and first aid', blurb: 'At the corner of happy and healthy.',
        items: [I('bandage', 'Bandages and antiseptic', 15, 'Health', { heal: 25 }), I('painkillers', 'Painkillers', 9, 'Health', { heal: 15 }), FIRSTAID, I('sunscreen', 'Sunscreen SPF 50', 11, 'Beach', { heal: 5 }), ...SNACKS],
    },
    seveneleven: {
        name: '7-Eleven', sign: '7-ELEVEN', bg: '#ffffff', fg: '#008061', band: 0xee2526, kind: 'convenience', cat: 'convenience', use: 'shop',
        what: 'convenience store, open late', blurb: 'Open late. A Slurpee and a hot dog for the road.',
        items: [I('slurpee', 'Slurpee', 2, 'Drinks', { heal: 8 }), I('hotdog', 'Big Bite hot dog', 3, 'Food', { heal: 14 }), I('taquito', 'Taquitos', 3, 'Food', { heal: 12 }), I('energy', 'Energy drink', 4, 'Drinks', { heal: 10 }), ...SNACKS, FIRSTAID],
    },
    wawa: {
        name: 'Wawa', sign: 'WAWA', bg: '#c41230', fg: '#ffd400', band: 0xffd400, kind: 'convenience', cat: 'convenience', use: 'shop',
        what: 'convenience store: hoagies and coffee', blurb: 'Hoagies made to order and coffee all night.',
        items: [I('hoagie', 'Shorti hoagie', 6, 'Food', { heal: 25 }), I('coffee', 'Wawa coffee', 2, 'Drinks', { heal: 6 }), I('mac', 'Mac and cheese bowl', 5, 'Food', { heal: 20 }), ...SNACKS, FIRSTAID],
    },
    // ------------------------------------------------------------------ food and drink (health)
    mcdonalds: {
        name: "McDonald's", sign: "MCDONALD'S", bg: '#da291c', fg: '#ffc72c', band: 0xda291c, kind: 'food', cat: 'fastfood', use: 'restaurant',
        what: 'fast food', blurb: 'Burgers, fries and a shake. Food restores health.',
        items: [I('bigmac', 'Big Mac meal', 11, 'Meals', { heal: 45 }), I('nuggets', 'Chicken McNuggets, 10', 7, 'Meals', { heal: 30 }), I('fries', 'Large fries', 4, 'Sides', { heal: 12 }), I('mcflurry', 'McFlurry', 4, 'Desserts', { heal: 10 }), I('coffee', 'McCafe coffee', 2, 'Drinks', { heal: 5 })],
    },
    chickfila: {
        name: 'Chick-fil-A', sign: 'CHICK-FIL-A', bg: '#e51636', fg: '#ffffff', band: 0xe51636, kind: 'food', cat: 'fastfood', use: 'restaurant',
        what: 'fast food: chicken', blurb: 'Chicken sandwiches and waffle fries. "My pleasure."',
        items: [I('sandwich', 'Chicken sandwich meal', 10, 'Meals', { heal: 45 }), I('nuggets', 'Nuggets, 12', 8, 'Meals', { heal: 32 }), I('waffle', 'Waffle fries', 3, 'Sides', { heal: 12 }), I('lemonade', 'Lemonade', 3, 'Drinks', { heal: 8 })],
    },
    tacobell: {
        name: 'Taco Bell', sign: 'TACO BELL', bg: '#702082', fg: '#ffffff', band: 0x702082, kind: 'food', cat: 'fastfood', use: 'restaurant',
        what: 'fast food: tacos', blurb: 'Tacos, burritos and a Baja Blast, open late.',
        items: [I('crunchwrap', 'Crunchwrap Supreme', 6, 'Mains', { heal: 30 }), I('tacos', 'Three crunchy tacos', 5, 'Mains', { heal: 25 }), I('burrito', 'Bean burrito', 2, 'Mains', { heal: 14 }), I('baja', 'Baja Blast', 3, 'Drinks', { heal: 8 })],
    },
    starbucks: {
        name: 'Starbucks', sign: 'STARBUCKS', bg: '#00704a', fg: '#ffffff', band: 0x00704a, kind: 'coffee', cat: 'fastfood', use: 'restaurant',
        what: 'coffee', blurb: 'Coffee, tea and something sweet. Your name, spelt wrong.',
        items: [I('latte', 'Caffe latte', 5, 'Coffee', { heal: 10 }), I('coldbrew', 'Cold brew', 5, 'Coffee', { heal: 10 }), I('frapp', 'Caramel Frappuccino', 6, 'Coffee', { heal: 12 }), I('croissant', 'Butter croissant', 4, 'Bakery', { heal: 12 }), I('sandwich', 'Egg and cheese sandwich', 6, 'Bakery', { heal: 20 })],
    },
    // ------------------------------------------------------------------ the petrol stations' shops
    shell: {
        name: 'Shell', sign: 'SHELL', bg: '#ffd500', fg: '#dd1d21', band: 0xffd500, kind: 'fuel', cat: 'fuel', use: 'petrol',
        what: 'petrol station and shop', blurb: 'Fill up outside; coffee, snacks and first aid inside.',
        items: [I('coffee', 'Coffee', 3, 'Drinks', { heal: 6 }), I('hotdog', 'Roller hot dog', 4, 'Food', { heal: 12 }), I('jerrycan', 'Petrol can, filled', 40, 'Fuel', { tool: 'jerrycan' }), ...SNACKS, FIRSTAID],
    },
    chevron: {
        name: 'Chevron', sign: 'CHEVRON', bg: '#0054a4', fg: '#ffffff', band: 0x0054a4, kind: 'fuel', cat: 'fuel', use: 'petrol',
        what: 'petrol station and shop', blurb: 'Fill up outside; coffee, snacks and first aid inside.',
        items: [I('coffee', 'Coffee', 3, 'Drinks', { heal: 6 }), I('hotdog', 'Roller hot dog', 4, 'Food', { heal: 12 }), I('jerrycan', 'Petrol can, filled', 40, 'Fuel', { tool: 'jerrycan' }), ...SNACKS, FIRSTAID],
    },
    exxon: {
        name: 'Exxon', sign: 'EXXON', bg: '#ffffff', fg: '#ed1b2d', band: 0xed1b2d, kind: 'fuel', cat: 'fuel', use: 'petrol',
        what: 'petrol station and shop', blurb: 'Fill up outside; coffee, snacks and first aid inside.',
        items: [I('coffee', 'Coffee', 3, 'Drinks', { heal: 6 }), I('hotdog', 'Roller hot dog', 4, 'Food', { heal: 12 }), I('jerrycan', 'Petrol can, filled', 40, 'Fuel', { tool: 'jerrycan' }), ...SNACKS, FIRSTAID],
    },
};
for (const [id, c] of Object.entries(CHAINS)) c.id = id;

// The chains by the sign they letter: the sign atlas paints these in the chain's colours
// (world/textures.js), and a building whose sign is one of them opens as that chain.
export const BY_SIGN = new Map(Object.values(CHAINS).map((c) => [c.sign, c]));
// The other real names of the sign atlas that are not places to go in, in their own
// plain colours (lettering only).
export const SIGN_COLORS = {
    'SUBWAY': ['#008938', '#ffc600'], "DUNKIN'": ['#ff671f', '#da1884'], 'BURGER KING': ['#d62300', '#f5ebdc'], 'KFC': ['#a3080c', '#ffffff'],
    'PIZZA HUT': ['#ee3124', '#ffffff'], "DOMINO'S": ['#006491', '#ffffff'], "WENDY'S": ['#e2203d', '#ffffff'], 'COSTCO': ['#e31837', '#ffffff'],
    'IKEA': ['#0058a3', '#ffdb00'], 'H&M': ['#ffffff', '#e50010'], 'ZARA': ['#000000', '#ffffff'], 'GAP': ['#002868', '#ffffff'],
    'FOOT LOCKER': ['#111111', '#ffffff'], 'GAMESTOP': ['#000000', '#e4002b'], 'T-MOBILE': ['#e20074', '#ffffff'], 'VERIZON': ['#000000', '#ffffff'],
    'CHIPOTLE': ['#441500', '#ffffff'], 'SEPHORA': ['#000000', '#ffffff'], 'NIKE': ['#111111', '#ffffff'], 'ADIDAS': ['#000000', '#ffffff'],
    'SAMSUNG': ['#1428a0', '#ffffff'], 'SUPREME': ['#e3001b', '#ffffff'], 'GUCCI': ['#0b2a1c', '#d4b46a'], 'LOUIS VUITTON': ['#3b2a1e', '#e6d3a3'],
    'CARHARTT': ['#c4881c', '#1a1a1a'],
};
export const chainColors = (sign) => { const c = BY_SIGN.get(sign); return c ? [c.bg, c.fg] : SIGN_COLORS[sign] || null; };

// The kinds of place on the maps (game/stores.js registers them with ui.mapCategory).
export const STORE_CATS = {
    bigstore: { name: 'Stores', kind: 'store', color: '#7fd1ff', icon: 'bag' },
    convenience: { name: 'Pharmacies and convenience stores', kind: 'convenience store', color: '#ff8a8a', icon: 'cross' },
    fastfood: { name: 'Food and coffee', kind: 'food and drink (health)', color: '#ffc85a', icon: 'dot' },
    fuel: { name: 'Petrol stations', kind: 'petrol station', color: '#ffe066', icon: 'dot' },
};

// The robbery shops of the crime system (crime/places.js) take these names in turn.
export const ROBBERY_CHAINS = ['seveneleven', 'wawa', 'cvs', 'walgreens', 'seveneleven', 'wawa', 'cvs', 'walgreens'];

// A building with an ordinary shop or restaurant downstairs and no chain of its own
// (and no chain sign on it) takes one of these, by its id, so the corner shops and
// the cafes of the town have real names too.
export const CORNER = { shop: ['seveneleven', 'wawa', 'cvs', 'walgreens'], restaurant: ['mcdonalds', 'chickfila', 'tacobell', 'starbucks'], petrol: ['shell', 'chevron', 'exxon'] };

// A chain from any spelling of its name ('walmart', 'Wal-Mart', '7-eleven', '7 Eleven',
// "McDonald's", 'chick-fil-a', 'The Home Depot', 'cvs pharmacy' ...): for the shops of
// other pieces of the map (a real point of interest's `chain` or `brand` field). Null
// when it is not a store of this table (game/stores.js then tries the clothes stores).
const norm = (n) => String(n || '').toLowerCase().replace(/^the /, '').replace(/[^a-z0-9]/g, '');
const ALIAS = { walmartsupercenter: 'walmart', walmartneighborhoodmarket: 'walmart', targetstore: 'target', homedepot: 'homedepot', cvspharmacy: 'cvs', cvs: 'cvs',
    walgreenspharmacy: 'walgreens', '711': 'seveneleven', seveneleven: 'seveneleven', mcdonalds: 'mcdonalds', chickfila: 'chickfila', starbuckscoffee: 'starbucks',
    applestore: 'apple', bestbuy: 'bestbuy', autozoneautoparts: 'autozone', publixsupermarket: 'publix', exxonmobil: 'exxon', mobil: 'exxon', shellgas: 'shell' };
const BY_NORM = new Map();
for (const c of Object.values(CHAINS)) { BY_NORM.set(norm(c.id), c); BY_NORM.set(norm(c.name), c); BY_NORM.set(norm(c.sign), c); }
export function chainByName(name) { const k = norm(name); return k ? BY_NORM.get(k) || CHAINS[ALIAS[k]] || null : null; }
