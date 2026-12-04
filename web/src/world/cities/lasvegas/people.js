// Las Vegas (round 21): the people of the street. The passers-by, drivers, shop staff and police of this
// city should look and sound like this city's: tourists, dealers and showgirls off shift, wedding parties,
// convention crowds. All of it goes through what the game already offers, changed only when Las Vegas is
// the city being played:
//   looks   who walks where: the game's table of "kinds of place" (game/humanroster.js PLACE) gets this
//           city's own kinds (the Strip, the old north end, the convention halls, the low houses, the
//           workshops, the airport), and the game's "what kind of place is this spot" (people.where) is
//           answered from this city's districts
//   lines   original short lines added to the game's own decks of what townsfolk, drivers, police and
//           shop staff say (game/dialogue_npc.js): greetings, the heat, the traffic, the place itself
//   radio   two or three original lines for every radio host, about this city; the Miami ones are dropped
//   the four  the city's four playable people get their own bodies, faces, hair and clothes (the `person` of each cast
//           entry in data/cities/lasvegas.js, written onto the game's four figures) and their own spoken lines
//           (charlines.js); their voices keep the four pitches the game has, which suit them in the same order
//   taxis   several bright colours (data/cities/lasvegas.js colors.taxis); police cars are black and
//           white already (the game's own livery)
// No real person's name or likeness anywhere.
import { CITY } from '../../../core/city.js';
import { PLACE, rosterEntry } from '../../../game/humanroster.js';
import { CHAR_LINES } from '../../../game/dialogue_chars.js';
import { ACCENT } from '../../../audio/speechtext.js';
import { LV_CHAR_LINES } from './charlines.js';
import { STARTING } from '../../../game/styledata.js';
import { PED, DRIVER, COP, SHOP, VENUE } from '../../../game/dialogue_npc.js';
import { STATIONS } from '../../../audio/radio.js';
import { SONG_STATIONS } from '../../../audio/songs.js';
import { PROFILES } from '../../../vehicles/carprofiles.js';
import { DISTRICTS } from '../../plan.js';
import def from '../../../data/cities/lasvegas.js';

const HERE = CITY === 'lasvegas';

// ---- who walks where (shares, not counts: the game picks a kind of person by these weights)
export const LV_PLACE = {
    // the Strip: tourists first, people dressed for the night, staff going on and off shift, retirees
    // at the machines, a convention crowd in suits, a few in swimwear on the way to a pool
    lv_strip: { tourist: 7, nightlife: 3, street: 2.2, pensioner: 1.6, office: 1.4, shop: 1.4, student: 1, chef: 0.5, beach: 0.5, jogger: 0.3, biker: 0.3 },
    // the old north end: chapels, pawn shops, motels
    lv_gateway: { street: 3.5, tourist: 2, nightlife: 1.6, pensioner: 1.4, shop: 1.2, biker: 1, student: 0.6, office: 0.4 },
    // the convention halls and the office park: badges and suits
    lv_convention: { office: 7, tourist: 1.6, shop: 1, street: 1, student: 0.6, pensioner: 0.4 },
    // the apartment courts and the low houses behind the Strip: the people who work the Strip, at home
    lv_homes: { street: 3.5, shop: 1.6, pensioner: 1.6, jogger: 1.2, student: 1.2, chef: 0.8, mechanic: 0.5, builder: 0.5, office: 0.6, nightlife: 0.5 },
    lv_works: { builder: 3, mechanic: 3, street: 1.6, biker: 1, shop: 0.5 },
    lv_airport: { tourist: 4, pilot: 2.5, office: 1.4, street: 1, mechanic: 1, pensioner: 0.6 },
    lv_desert: { biker: 2, farmer: 1.5, tourist: 1.5, street: 1, jogger: 0.5 },
};
const KIND_PLACE = { towers: 'lv_strip', deco: 'lv_strip', old: 'lv_gateway', civic: 'lv_convention', midtown: 'lv_strip', blocks: 'lv_homes', villas: 'lv_homes', industry: 'lv_works', foundry: 'lv_works', port: 'lv_airport' };
const NAME_PLACE = { 'Hughes Center': 'lv_convention', 'Convention Center': 'lv_convention', 'Rio District': 'lv_strip', 'Stadium District': 'lv_strip', 'Sphere District': 'lv_strip', 'Welcome Sign': 'lv_strip', Chinatown: 'lv_gateway', 'Sahara Corner': 'lv_gateway' };

// ---- what they say (original lines; tags as game/dialogue_npc.js: h the part of the day, w the weather, d the kind
// of district, p the kind of person)
const LINES = {
    ped: {
        greet: [
            "Welcome to Vegas. Hold on to your wallet.", "First time on the Strip? It shows.", "You winning? Nobody's winning.",
            "Hundred and nine in the shade. There is no shade.", "It's a dry heat. So is an oven.", "Drink some water. I mean it.",
            "Don't touch a car door handle before sundown.", "My shoes are melting. Actually melting.", "Sunscreen, friend. The sun here holds a grudge.",
            "The pyramid? Keep walking, you can't miss it.", "The fountains go off again in a few minutes.", "Everything's further than it looks here.",
            "It looks like a ten-minute walk. It's forty.", "I came for the weekend. That was eleven years ago.", "The house always wins. I just rent here.",
            "Don't ask me where the exit is. They hide them.", "No clocks, no windows. That's on purpose.", "I've been awake since Thursday.",
            { t: "We just got married! Twenty minutes ago!", p: ["tourist", "student", "local"] }, { t: "Have you seen a man in a white tuxedo? I married him an hour ago.", p: ["tourist", "local"] },
            { t: "Table opens at eight. I deal till four.", p: ["worker", "suit"] }, { t: "Twelve hours in heels and feathers. Don't talk to me.", p: ["local", "worker"], h: ["night", "morning"] },
            { t: "Off shift. If you say 'hit me' I will.", p: ["worker", "suit"], h: ["night", "morning"] }, { t: "I count cards for a living. Other people's.", p: "suit" },
            { t: "Booth 4112, hall C. Come see our router.", p: "suit", d: "civic" }, { t: "Forty thousand of us in lanyards. Good luck getting lunch.", p: "suit", d: ["civic", "midtown"] },
            { t: "I lost the badge, the phone and the boss. In that order.", p: "suit" }, { t: "Which way is the big ball? The one with the face?", p: "tourist" },
            { t: "Is the volcano real? My husband says it's real.", p: "tourist" }, { t: "We walked from the sign. Do not walk from the sign.", p: "tourist" },
            { t: "Do they really pour drinks for free if you sit at a machine?", p: "tourist" }, { t: "Take our picture? Get the tower in.", p: "tourist" },
            { t: "I was here when this was all parking lot.", p: "elder" }, { t: "Penny slots, air conditioning, a bottomless coffee. Retirement.", p: "elder" },
            { t: "They blew up my favourite casino. Twice.", p: "elder" }, { t: "Nine laps of the mall before it opens. Then the heat wins.", p: "jogger", h: "morning" },
            { t: "Run before six or don't run.", p: "jogger" }, { t: "Morning. The street sweepers already got the confetti.", h: "morning" },
            { t: "Morning. The Strip looks honest at this hour.", h: "morning" }, { t: "Sun's up. Everybody who lost is going to bed.", h: "morning" },
            { t: "Noon. Even the pigeons are indoors.", h: "day", w: ["clear", "hazy"] }, { t: "Stay on the shady side. There's about a foot of it.", h: "day", w: ["clear", "hazy"] },
            { t: "Sundown. Now it's only ninety-eight.", h: "evening" }, { t: "Here come the lights. Best free show in town.", h: "evening" },
            { t: "Night's young. My money isn't.", h: "night" }, { t: "Three a.m. and brighter than noon. Home sweet home.", h: "night" },
            { t: "Chapel's that way. Pawn shop's the other. Order matters.", d: "old" }, { t: "Wedding in ten minutes, ring's still in the window. Long story.", d: "old" },
            { t: "North end. The glamour ran out two blocks back.", d: "old" }, { t: "Nobody on the Strip lives on the Strip. We live back here.", d: ["blocks", "villas"] },
            { t: "Gravel lawn. No mowing. Smartest thing this town ever did.", d: "villas" }, { t: "Quiet street. You can still hear the slots if the wind's right.", d: ["blocks", "villas"] },
            { t: "Sign shop's hiring. Neon doesn't bend itself.", d: ["industry", "foundry"] }, { t: "Every light on the Strip got fixed in a shed back here.", d: ["industry", "foundry"] },
            { t: "Flight's delayed. The slot machines at the gate are not.", d: "port" }, { t: "Landed an hour ago. Already down forty bucks.", d: "port" },
        ],
        weather: [
            "Dry heat, they said. Like that helps.", "A hundred and twelve. The pavement's cooking.", "No clouds. There are never any clouds.",
            { t: "Dust coming in off the desert. Cover your drink.", w: ["dust", "windy"] }, { t: "Sand in my teeth. That's a dust storm, not a breeze.", w: "dust" },
            { t: "Can't see the tower. Dust took it.", w: "dust" }, { t: "Rain? Here? Get to high ground, the washes fill in minutes.", w: ["rain", "storm"] },
            { t: "One cloudburst and Flamingo Road is a river. Watch.", w: ["rain", "storm"] }, { t: "It rains twice a year and floods both times.", w: ["rain", "storm", "drizzle"] },
            { t: "Wind's up. Somebody's umbrella is in Arizona by now.", w: "windy" }, { t: "Heat haze off the road. Looks like water. It's never water.", w: ["clear", "hazy"], h: "day" },
        ],
        bumped: ["Easy! It's too hot to shove.", "Hey, I'm walking here. Slowly. It's the heat.", "Watch it, high roller.", "You spill my free drink, you buy the next free drink."],
        speeding: ["This is the Strip, not the dry lake!", "Save it for the desert!", "Thirty-five on the Boulevard, hotshot!"],
        taxi: ["Cab line's an hour. Welcome to Vegas.", "Any colour cab you like. They're all slow on the Strip."],
    },
    driver: {
        crash: ["It's a rental! It's a rental!", "Great. Right in front of the fountains.", "You just hit a limo full of bachelors!"],
        cutoff: ["The Strip is one long red light and you still cut me off!", "Use the freeway if you're in a hurry!", "Tourist! Blinker!"],
        honk: ["It's bumper to bumper to the tower, pal!", "Honk all you want. Nobody on the Boulevard is moving."],
    },
    cop: {
        rise: ["Metro Police! Stop right there!", "Las Vegas Metro! Hands where I can see them!", "Eye in the sky's on you. Give it up."],
        foot: ["Metro! Stop running, it's too hot for this!", "Suspect on foot, heading for the casino floor!"],
        chase: ["Suspect vehicle northbound on the Boulevard!", "He's headed for the freeway ramp, cut him off at Flamingo!"],
        lost: ["Lost him in the crowd at the fountains.", "Suspect's gone to ground. Check the parking garages."],
        dispatch: ["All units, Strip corridor, be advised.", "Units near Tropicana and the Boulevard, respond."],
    },
    shop: {
        thanks: ["Thanks. Good luck out there.", "Have a lucky one.", "Stay out of the sun."],
        rich: ["Somebody hit a jackpot.", "Big win? We take chips, cash and good news."],
        clothes: ["Sequins are half off. They always are.", "Tuxedo rental's by the hour here."],
        gun: ["Desert range is twenty minutes out. Ammo's here."],
        hardware: ["Neon transformer? Aisle three. Everybody in this town needs one."],
    },
    venue: {
        bar: ["Drinks are free at the tables. Here you pay.", "What'll it be? The night's long and so is the menu."],
        club: ["List or line. The line's two hours."],
    },
};
// ---- the radio: lines for every host about this city (three each; by the station's id, or its name where it has none)
const RADIO = {
    'Pier Lounge': ["Blue hour over the Strip. The fountains are tuning up and so are we.", "A slow one for the dealers coming off the graveyard shift. You earned it.", "The mountains go purple, the signs go on. Las Vegas, this is your lounge."],
    'Rust Radio': ["Hot enough to weld on the hood of your truck. Here's something heavier.", "This one goes out to the sign shops on Industrial Road. Keep the neon buzzing.", "Dust storm on the west side. Roll the windows up and turn this up."],
    'Low Tide': ["No tide within three hundred miles. We brought our own. Las Vegas, breathe out.", "Four in the morning, the Strip still glowing in the mirror. Drive easy.", "Open desert, one road, no hurry. Here's the next one."],
    pop: ["Good evening Las Vegas! The big wheel is turning and so is this record.", "Shout out to everybody stuck on the Boulevard between Flamingo and Tropicana. You're not moving anyway, so dance.", "A hundred and ten out there. This song is cooler than your car."],
    boom: ["From the Gateway to the welcome sign, this is for the ones who work the Strip, not the ones who visit.", "Naked City to Paradise Road, dig in the crates with me.", "Sun's down, valley's lit like a circuit board. Here's one with dust on it."],
    trap: ["Night shift checking in. Valets, dealers, line cooks: this town runs on you.", "The pyramid's beam is on. You can see it from space, you can hear this from the freeway.", "Three a.m. on Spring Mountain Road. Windows down, it's finally under ninety."],
    cloud: ["Heat coming off the asphalt like a dream. Stay in it a while.", "For everybody watching the fountains from a parked car. This one's yours.", "The Sphere's showing a moon tonight. Here's a song to go with it."],
    indie: ["Recorded in a bedroom two blocks behind the Strip. You can hear the air conditioner if you listen.", "For the couple who just got married at the drive-through chapel. Congratulations, probably.", "Gravel lawns, pink sunsets, a pool nobody uses. Las Vegas, the quiet part."],
    synth: ["Neon was invented for this city, and this song was invented for neon.", "Cruising past the volcano with the top down. Laser Lagoon, Las Vegas edition.", "Every sign on the Boulevard is flashing in time. Almost."],
    rage: ["Pit's open! Las Vegas, the floor is hotter than the parking lot!", "This one hits like the sun at noon on the Strip. No shade!", "From the dry lake beds to the front row. Turn it up till the dust jumps."],
    melo: ["Lost it all at the tables, drove out to the desert to think. We've all been there.", "City lights in the rear-view, mountains up ahead. Las Vegas after hours.", "For anyone counting what's left in their pocket outside a casino. It gets better."],
    plugg: ["Sugar rush, Vegas edition. Brighter than the Boulevard.", "Jackpot sounds all day in this town. Here's a better one.", "Pink sky over Paradise. This beat matches."],
};
const NOT_HERE = /Miami|I-95|MacArthur|Calle Ocho|Brickell|Ocean Drive|South Beach|Turnpike|Biscayne|Florida/;

// (as the modules load, before the game makes its decks of lines) this city's lines go into the game's own lists
if (HERE) {
    const add = (o, more) => { for (const [k, list] of Object.entries(more)) { if (Array.isArray(o[k])) o[k].push(...list); else o[k] = list.slice(); } };
    add(PED, LINES.ped); add(DRIVER, LINES.driver); add(COP, LINES.cop); add(SHOP, LINES.shop); add(VENUE, LINES.venue);
    Object.assign(PLACE, LV_PLACE);
    // the four: each takes the figure of the game's character in the same position (the game knows them by those ids)
    // (what each has on at the start, from the game's own wardrobe: game/styledata.js)
    const WEAR = [
        { top: 'tee_orange', legs: 'jeans_blue', shoes: 'boots_tan', hat: 'cap_white' },
        { top: 'velvet_burgundy', legs: 'trousers_black', shoes: 'oxfords_black' },
        { top: 'long_olive', legs: 'work_tan', shoes: 'boots_brown' },
        { top: 'shirt_white', legs: 'trousers_black', shoes: 'patent_black', glasses: 'specs_plain' },
    ];
    WEAR.forEach((w, i) => { if (STARTING[i]) Object.assign(STARTING[i], { hat: null, glasses: null, bag: null, mask: null, gloves: null }, w); });
    const SLOTS = ['mara', 'dez', 'lena', 'tomas'], KEYS = ['Mara', 'Dez', 'Lena', 'Tomas'];
    (def.cast || []).forEach((c, i) => {
        const e = rosterEntry(SLOTS[i]), p = c.person; if (!e || !p) return;
        const { body, face, ...rest } = p;
        Object.assign(e, rest, { name: c.name });
        if (body) e.body = { ...e.body, ...body };
        if (face) e.face = { ...face };
        if (!p.props) e.props = []; if (!p.hat) e.hat = null; if (!p.glasses) e.glasses = false; if (!p.beard) { e.beard = 'none'; e.stubble = p.stubble || 0; }
        e.own = { outfit: e.outfit, shoes: e.shoes, top: e.top, bottom: e.bottom, shoeColor: e.shoeColor, hat: e.hat, props: e.props.slice(), hairStyle: e.hairStyle, hairColor: e.hairColor, browColor: e.browColor, brow: e.brow, beard: e.beard, stubble: e.stubble };
        ACCENT[SLOTS[i]] = 'en-US';
        // (their own lines, put into the game's lists in place: the game's table of lines holds these very lists)
        const mine = LV_CHAR_LINES[KEYS[i]], theirs = CHAR_LINES[KEYS[i]];
        if (mine && theirs) for (const sit of Object.keys(theirs)) if (Array.isArray(mine[sit]) && mine[sit].length) { theirs[sit].length = 0; theirs[sit].push(...mine[sit]); }
    });
}

export function installPeople(game) {
    if (!HERE) return;
    // who walks where: by the city's own districts (the belt is desert)
    const plan = game.world.plan, people = game.people;
    if (people && plan && plan.district) {
        const cache = new Map();
        people.where = (x, z) => {
            const d = plan.district(x, z); let w = cache.get(d);
            if (w === undefined) { const ds = DISTRICTS[d]; w = !ds ? 'lv_strip' : ds.belt ? 'lv_desert' : NAME_PLACE[ds.name] || KIND_PLACE[ds.kind] || 'lv_strip'; cache.set(d, w); }
            return w;
        };
    }
    // the radio: this city's lines, and none that speak of Miami
    for (const list of [SONG_STATIONS, STATIONS]) for (const st of list || []) {
        if (!st || !Array.isArray(st.dj) || !st.dj.length) continue;
        const mine = RADIO[st.id] || RADIO[st.name]; if (!mine) continue;
        const keep = st.dj.filter((l) => !NOT_HERE.test(l));
        st.dj.length = 0; st.dj.push(...keep, ...mine);
    }
    // taxis in several bright colours: each taxi that is made takes the next
    const cols = ((def.colors && def.colors.taxis) || []).map((c) => parseInt(String(c).slice(1), 16)).filter((n) => n === n);
    if (cols.length) {
        let k = 0;
        for (const kind of ['taxi', 'taxicv']) { const p = PROFILES[kind]; if (p) Object.defineProperty(p, 'livery', { configurable: true, enumerable: true, get: () => cols[Math.floor(k++ / 2) % cols.length] }); }
    }
    // a new game's first car is the first of the four's own (the game's default is the Miami driver's)
    // (the game clears its car when a new game starts and then takes its own default: here "no car" means hers)
    if (def.cast && def.cast[0] && def.cast[0].car) {
        let cfg = game.carConfig || null; const own = () => ({ ...def.cast[0].car, tune: {} });
        Object.defineProperty(game, 'carConfig', { configurable: true, enumerable: true, get: () => cfg, set: (v) => { cfg = v || own(); } });
        if (!cfg) cfg = own();
    }
    // phone messages that still name Miami's four (the crew's heist calls) name this city's instead
    if (game.phone && game.phone.notify && def.cast && def.cast.length === 4) {
        const pairs = [['Mara Vance', 'Mara'], ['Dez Okafor', 'Dez'], ['Lena Sorokin', 'Lena'], ['Tomas Reyes', 'Tomas']].flatMap(([full, short], i) => [[full, def.cast[i].name], [short, def.cast[i].short]]);
        const ren = (t) => { if (typeof t !== 'string') return t; for (const [a, b] of pairs) t = t.replace(new RegExp(`\\b${a}\\b`, 'g'), b); return t; };
        const notify = game.phone.notify.bind(game.phone);
        game.phone.notify = (o, ...rest) => notify(o && typeof o === 'object' ? { ...o, from: ren(o.from), text: ren(o.text) } : o, ...rest);
    }
    game.lasvegas_people = { places: LV_PLACE, lines: LINES, radio: RADIO };
}
