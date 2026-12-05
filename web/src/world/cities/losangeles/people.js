// The people of the street in Los Angeles (round 21), and what the radio hosts say about the place.
// Everything here takes effect only when the city being played is Los Angeles; in every other city and in
// Miami nothing is touched. No real person's name or likeness: the lines are written for this game.
//
//   who walks where   the shares of each kind of person by kind of district (game/humanroster.js PLACE): fewer
//                     suits and more joggers, tourists and students than Miami's table; hikers in the hills; the
//                     workshops by the river have their mechanics; the night streets their night people
//   what they wear    the clothes of a dry, sunny place: washed-out tees, whites and creams, team blue and
//                     purple and gold, pale denim and khaki; black after dark in the night districts; the
//                     police in the near-black navy of the city's force
//   what they say     greetings, the traffic (they name the freeways), the weather (the heat, the hot wind, the
//                     smoke, the one rain of the year), remarks about the place; drivers' own complaints
//   the radio         two or three lines for each host, in that host's voice, about this city
import { CITY } from '../../../core/city.js';
import { CITY_DEF } from '../../../data/cities/index.js';
import { PLACE, CITY_PEOPLE, rosterEntry } from '../../../game/humanroster.js';
import { STARTING } from '../../../game/styledata.js';
import { PED, DRIVER, COP } from '../../../game/dialogue_npc.js';
import { STATIONS } from '../../../audio/radio.js';

// the shares of each kind of person, by the place's class (people.js: towers and midtown are 'downtown', villas and
// suburbs 'hills', old streets 'old', the works 'industry', the woods 'forest', everything else '')
const MIX = {
    downtown: { office: 5, street: 3.2, tourist: 1.6, student: 1.2, nightlife: 1.1, shop: 1, builder: 0.9, chef: 0.5, pensioner: 0.5, jogger: 0.4, biker: 0.3 },
    industry: { mechanic: 3, builder: 2.4, street: 2.2, student: 0.9, biker: 1, chef: 0.4 },
    hills: { jogger: 4, street: 2.4, tourist: 1.5, pensioner: 1.2, office: 1, student: 1, biker: 0.4 },
    old: { street: 3.6, student: 2, tourist: 2, shop: 2, nightlife: 1.6, pensioner: 1.5, chef: 1.2, jogger: 0.8, office: 0.6 },
    forest: { jogger: 4.5, tourist: 3, street: 1.2, biker: 1, student: 0.8 },
    '': { street: 3.6, tourist: 2.4, student: 1.6, nightlife: 1.5, jogger: 1.2, office: 1, shop: 1, pensioner: 0.8, builder: 0.5, biker: 0.5, chef: 0.5, mechanic: 0.4 },
};
// clothes: sun-bleached tops, pale bottoms; and the night's own
const SUN_TOP = [0xf4f2ea, 0xf4f2ea, 0xe8dcc0, 0xd8d8d4, 0x9ab8d0, 0xe8b8a0, 0xa8c8a8, 0xe8d070, 0x1e5fa8, 0x1e5fa8, 0x552f84, 0xf0b428, 0x2a2a2e, 0xc86a4a, 0x7aa0a8, 0xd89ab0];
const SUN_BOTTOM = [0x8aa4c0, 0x8aa4c0, 0xb8a888, 0xd8ceb8, 0x2e3034, 0x15161a, 0xe8e4d8, 0x6a7a58, 0x4a5a78];
const NIGHT_TOP = [0x15161a, 0x15161a, 0x2a2a2e, 0xf4f2ea, 0x7a1e3a, 0x1a2644, 0xc8a040, 0x5a2a6a];
const CASUAL = { street: 0.6, tourist: 0.7, student: 0.6, jogger: 0.5, pensioner: 0.45, shop: 0.35, nightlife: 0.5, biker: 0.2 };
const LAPD = { shirt: 0x15171d, pants: 0x15171d };
function vary(look, e, role, where, rnd) {
    if (!e) return look;
    if (e.job === 'police') { look.dye = { ...(look.dye || {}), ...LAPD }; return look; }
    const k = CASUAL[e.job];
    if (!k || e.playable || rnd() > k) return look;
    const night = e.job === 'nightlife';
    const tops = night ? NIGHT_TOP : SUN_TOP;
    const dye = { ...(look.dye || {}) };
    dye.shirt = tops[Math.floor(rnd() * tops.length) % tops.length];
    if (!night && rnd() < 0.7) dye.pants = SUN_BOTTOM[Math.floor(rnd() * SUN_BOTTOM.length) % SUN_BOTTOM.length];
    look.dye = dye;
    // (the old-style figure, where there is no people pack: short sleeves, and shorts on one in three)
    if (!night) { look.sleeves = 0; if (e.job !== 'pensioner' && rnd() < 0.34) look.shorts = true; }
    return look;
}

// what people say. Tags as in game/dialogue_npc.js: p persona, d kind of district, w weather, h hour
const GREET = [
    "Hey, how's it going.", "What's up.", "Hey there.", "Hey. Love the look.", "How you doing, man.", "Buenos dias.", "Que onda.", "Hey, you good?",
    { t: "Morning. Gonna be a hot one.", h: "morning" },
    { t: "Morning. June gloom, give it till noon.", h: "morning", w: ["fog", "overcast", "mist"] },
    { t: "You hiking? Go early, the lot fills up.", h: "morning", d: ["villas", "civic", "woods"] },
    { t: "Golden hour. Everybody looks like a movie right now.", h: "evening", w: ["clear", "hazy"] },
    { t: "Two in the morning in Koreatown. The only honest hour in this town.", h: "night", d: "midtown" },
    { t: "I am not a waiter. I am an actor who waits.", d: ["deco", "old"] },
    { t: "Is that guy somebody? He looks like somebody.", d: "deco" },
    { t: "I have a script. Everybody has a script.", d: ["deco", "old", "villas"] },
    { t: "My agent says pilot season is coming back. She has said it for three years.", d: "deco" },
    { t: "Do not step on the stars. Kidding. Everybody does.", d: "deco" },
    { t: "They are shooting something on Spring Street. Half of Downtown is coned off.", d: ["towers", "midtown"] },
    { t: "Lunch is a taco truck and a kerb. Best table in the city.", h: "day" },
    { t: "Best tacos in town are off a truck on Sunset. Do not let anyone tell you different.", d: ["old", "blocks"] },
    { t: "Rent went up again. Everybody is moving to Glassell Park.", d: ["old", "blocks", "villas"] },
    { t: "I saw a coyote on Beachwood this morning. Just walking, like it paid rent.", d: ["villas", "civic"] },
    { t: "Dodgers are home tonight. Stay off Sunset after five.", h: ["day", "evening"] },
    { t: "The river? It is concrete. But they are putting the frogs back.", d: ["industry", "foundry"] },
    { t: "You can see the Sign from here on a clear day. Today is not that day.", w: "hazy" },
    { t: "Clear day. You can see the Sign from all the way down here.", w: "clear", d: ["towers", "midtown", "blocks"] },
    { t: "Nobody walks here, they say. Yet here we both are.", p: ["local", "elder"] },
    { t: "First time in Los Angeles? It is seventy-two small towns and a freeway.", p: "tourist" },
    { t: "We came for the Sign. It is smaller than I thought. And further.", p: "tourist" },
    { t: "Ran the Observatory trail before work. Do not ask about my knees.", p: "jogger" },
    { t: "Quarterly numbers and a parking ticket. Great morning.", p: "suit" },
    { t: "Shop opens at ten. The landlord opens his hand on the first.", p: "worker" },
    { t: "I have lived on this street forty years. It used to be orange groves, they told me. They lie.", p: "elder" },
];
const WEATHER = [
    { t: "Seventy-five and sunny. Again.", w: "clear" },
    { t: "Another perfect day. I am so tired of perfect.", w: "clear" },
    { t: "This haze. You can not even see the mountains.", w: "hazy" },
    { t: "It is a dry heat, they said. It is an oven, I said.", w: "hazy" },
    { t: "Santa Anas are blowing. My skin feels like paper.", w: ["windy", "hazy", "dust"] },
    { t: "Hot wind off the desert. Everybody drives angry in this.", w: ["windy", "dust"] },
    { t: "You smell smoke? Something is burning up in the hills.", w: ["smoke", "hazy", "dust"] },
    { t: "Rain! Actual rain! Nobody remembers how to drive in it.", w: ["rain", "drizzle"] },
    { t: "It rains one week a year and it is this week.", w: ["rain", "storm", "drizzle"] },
    { t: "The river has water in it. Somebody take a picture.", w: ["rain", "storm"] },
    { t: "June gloom. Give it till noon.", w: ["overcast", "fog", "mist"] },
    { t: "Marine layer came all the way in. Feels like another city.", w: ["fog", "mist"] },
];
const DRIVE = {
    honk: ["It is green! It has been green!", "Come on, I have a call time!", "This is not a parking lot. That is the 101.", "Move it, I am already forty minutes late!"],
    cutoff: ["Learn to merge!", "Nobody uses a blinker in this town!", "You can not turn left on Sunset. Nobody ever has!", "Where did you learn to drive, the 405?", "That was my lane since Echo Park!"],
    crash: ["You hit me! I just got out of the shop!", "Great. Now we are both a Sig alert.", "I should have taken Fountain.", { t: "It is a lease! It is a lease!", p: "suit" }],
};
const TRAFFIC = [
    "The 101 is a parking lot again.", "Forty minutes to go four miles. Forty.", "I took Fountain. Always take Fountain.",
    "Somebody jackknifed on the 110. The whole of Downtown is backed up.", "It is two in the afternoon. Why is there traffic?",
    "I left at six to beat it. Everybody left at six.", "The 5 to the 2 to the 134, and I still missed the call time.",
    { t: "Surface streets, they said. Now I live on Western Avenue.", d: ["midtown", "blocks"] },
];
const COPS = { foot: ["LAPD! Stop right there!", "LAPD! Hands where I can see them!"], dispatch: ["All units, suspect last seen heading for the freeway.", "Air unit is overhead. He is not losing us on the 101."] };

// the radio hosts, each in their own voice
const RADIO = {
    'Neon Daydream FM': ["Neon Daydream FM, live over Hollywood, where the stars are in the pavement and the rest of us are in traffic!", "Windows down on Sunset, volume up, and no, that is not somebody famous in the next lane. Probably.", "It is seventy-five and shiny in Los Angeles. It is always seventy-five and shiny. Dance anyway!"],
    'Pier Lounge': ["Pier Lounge, a long way from any pier tonight. The lights of the basin will have to do.", "From the terrace under the Observatory dome you can see every tail light in Los Angeles. Stay a while.", "The 101 is slow. So is this next one. Let them keep each other company."],
    'Rust Radio': ["Rust Radio! If you are stuck at the Four Level, at least be loud about it.", "This one goes out to every lowrider on Whittier and every tow truck on the 5.", "Los Angeles: four million people, one left-turn arrow. Floor it when you get it."],
    'Low Tide': ["Low Tide, for the drive home on Fountain when the freeway is not worth it.", "The haze is gold, the hills are gold, the brake lights are gold. Breathe out, Los Angeles.", "A warm wind off the desert tonight. Roll the windows down and let it through."],
    'Dusty Crates 91.7': ["Dusty Crates, ninety-one seven, digging through the bins from Leimert to Echo Park.", "Shout out to the swap meet, the taco truck on the corner, and whoever is washing that Impala on a Sunday.", "Head nod from Downtown to the Valley line. The river is concrete, the drums are too."],
    'Night Shift 808': ["Night Shift eight oh eight. Koreatown is still open. Koreatown is always still open.", "Two in the morning, the 110 is finally empty, and the towers are all yours.", "For the valets, the line cooks and the night nurses: Los Angeles runs on you."],
    'Velvet Haze': ["Velvet Haze. The marine layer is rolling in over the basin; let it.", "Slow down past Silver Lake. The reservoir is holding the moon tonight.", "City of four million and you only need the one. This is for them."],
    'Cherry Pillow Radio': ["Cherry Pillow Radio, for everybody singing alone in a parked car in Los Feliz.", "You moved here with a suitcase and a script. Same. Here is a song about it.", "If you can see the Sign from your window, your rent is too high. Sing anyway."],
    'Laser Lagoon FM': ["Laser Lagoon FM. Palm trees, power lines, and a sunset the colour of a tail light.", "Mulholland after dark: the whole grid lit up below like a circuit board. Drive it to this.", "Synths for the Sunset Strip and everybody still pretending it is nineteen eighty-six."],
    'Voltage Riot 157': ["Voltage Riot one five seven! The 101 is stopped! Scream into the steering wheel!", "Santa Ana winds, red flag warning, and this. Los Angeles is on edge and so are we.", "Turn it up until they hear you in the Valley!"],
    'Blue Smoke Radio': ["Blue Smoke Radio. Long drives, sad songs, the 10 at midnight with nobody on it.", "Smoke over the hills tonight and the sun went down red. Here is one for the drive.", "From Boyle Heights to the Hollywood Hills, same sky, different rent."],
    'Sugarpop Plugg': ["Sugarpop Plugg. Soft bells for hard parking in Los Angeles.", "Boba in the cup holder, sun in your eyes, Melrose all the way down.", "It is always summer here. We just made it bounce."],
};

// The four of Los Angeles as people: the game keeps each of its four playable characters as a person of its own
// (humanroster.js: body, face, skin, hair) with the clothes they start in (styledata.js STARTING). A city's cast
// takes the Miami four's places in order (roster.js), so here each of those four persons is made over into the
// Los Angeles character in that place: age, build, skin, hair, beard, voice, and what they have on.
//   body.age 0 (twenty) .. 1 (old); body.race [european, asian, african] shares; tone: the skin's tint
const FOUR = [
    // Marisol "Sol" Quintero, 34: wiry, tanned, sun-streaked ponytail, a scar on the chin
    { slot: 'mara', height: 0.965, body: { age: 0.17, muscle: 0.68, weight: 0.38, race: [0.68, 0.07, 0.25] }, tone: [0.84, 0.67, 0.5], hairStyle: 'ponytail', hairColor: 0x5a3a20, browColor: 0x3a2414, brow: 1, beard: 'none', stubble: 0, scar: true, voice: 1.12,
        wear: { top: 'tee_white', legs: 'jeans_blue', shoes: 'canvas_red', hat: null, glasses: null, bag: null, mask: null, gloves: null } },
    // Hector "Oso" Villalobos, 46: very broad, shaved head, a thick moustache going grey, inked forearms
    { slot: 'dez', height: 1.0, body: { age: 0.36, muscle: 0.8, weight: 0.86, race: [0.56, 0.16, 0.28] }, tone: [0.8, 0.63, 0.48], hairStyle: 'bald', hairColor: 0x2a2624, browColor: 0x1a1612, brow: 0, beard: 'moustache', stubble: 0.5, scar: false, tattoo: true, voice: 0.8,
        wear: { top: 'tee_black', legs: 'work_tan', shoes: 'boots_black', hat: null, glasses: null, bag: null, mask: null, gloves: null } },
    // Eunji "June" Bak, 51: small, straight-backed, a sharp black bob, reading glasses
    { slot: 'lena', height: 0.93, body: { age: 0.42, muscle: 0.38, weight: 0.42, race: [0.1, 0.9, 0] }, tone: [0.99, 0.9, 0.79], hairStyle: 'bob', hairColor: 0x121214, browColor: 0x121214, brow: 1, beard: 'none', stubble: 0, scar: false, voice: 1.03,
        wear: { top: 'stripe_burgundy', legs: 'trousers_black', shoes: 'loafers_black', hat: null, glasses: 'specs_plain', bag: null, mask: null, gloves: null } },
    // Caleb "Cal" Ashworth, 27: tall, slim, fair, floppy sandy hair, a valet's white shirt and black trousers
    { slot: 'tomas', height: 1.045, body: { age: 0.05, muscle: 0.42, weight: 0.3, race: [0.95, 0, 0.05] }, tone: [1.0, 0.9, 0.82], hairStyle: 'fringe', hairColor: 0xb89050, browColor: 0x8a6a3a, brow: 1, beard: 'none', stubble: 0.1, scar: false, voice: 1.0,
        wear: { top: 'shirt_white', legs: 'trousers_black', shoes: 'oxfords_black', hat: null, glasses: null, bag: null, mask: null, gloves: null } },
];
function makeOverTheFour() {
    FOUR.forEach((f, i) => {
        const e = rosterEntry(f.slot);
        if (e) {
            e.height = f.height; Object.assign(e.body, f.body); e.tone = f.tone;
            e.hairStyle = f.hairStyle; e.hairColor = f.hairColor; e.browColor = f.browColor; e.brow = f.brow; e.beard = f.beard; e.stubble = f.stubble;
            e.scar = !!f.scar; e.tattoo = !!f.tattoo; e.voice = f.voice; e.hat = null; e.glasses = !!f.wear.glasses; e.props = [];
            if (e.face) e.face['head-age'] = Math.max(0, f.body.age - 0.25);
            if (e.own) Object.assign(e.own, { hairStyle: f.hairStyle, hairColor: f.hairColor, browColor: f.browColor, brow: f.brow, beard: f.beard, stubble: f.stubble, hat: null, props: [] });
        }
        if (STARTING[i]) STARTING[i] = { ...f.wear };
    });
}

if (CITY === 'losangeles') {
    // (round 22: the four are described in the city's data now, `person` on each cast entry, and game/citycast.js makes
    // them over as it does the other cities'; the table above is used only if that description is taken out)
    if (!(CITY_DEF.cast || []).some((c) => c && c.person)) makeOverTheFour();
    for (const k of Object.keys(MIX)) PLACE[k] = MIX[k];
    CITY_PEOPLE.vary = vary;
    PED.greet.push(...GREET, ...TRAFFIC.map((t) => (typeof t === 'string' ? { t, p: ['local', 'worker', 'suit', 'student'] } : t)));
    PED.weather.push(...WEATHER);
    for (const k of Object.keys(DRIVE)) if (DRIVER[k]) DRIVER[k].push(...DRIVE[k]);
    if (DRIVER.honk) DRIVER.honk.push(...TRAFFIC.slice(0, 5));
    for (const k of Object.keys(COPS)) if (COP[k]) COP[k].push(...COPS[k]);
    for (const s of STATIONS) if (s && s.dj && RADIO[s.name]) s.dj.push(...RADIO[s.name]);
}
export const LA_PEOPLE = { MIX, GREET, WEATHER, DRIVE, TRAFFIC, RADIO };
