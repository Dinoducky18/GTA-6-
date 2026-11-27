// Everything the city's social media says: usernames, captions, comments, the townsfolk's
// own posts, what people say out loud while they film, the streamers' patter, the news
// headlines and the sponsors' messages. All written for this game. Pure data and small
// pickers (no game, no browser): web/test/social.mjs reads it in node too.
//
// Lines may hold {place} (the district), {n} (a number), {who} (the played character's
// short name), {brand} (a sponsor), {time} (morning, afternoon ...), {sky} (the weather).

// ------------------------------------------------------------------ usernames
const HEAD = ['sunny', 'salty', 'neon', 'palm', 'bay', 'coral', 'mango', 'flamingo', 'humid', 'cafecito', 'beach', 'ocean', 'storm', 'lowkey', 'just', 'big', 'lil', 'real', 'its', 'not', 'the', 'daily', 'midnight', 'brickell', 'gator', 'iguana', 'pelican', 'manatee', 'croqueta', 'pastelito', 'turbo', 'retro', 'vice', 'sandy', 'tropic', 'citrus', 'heat', 'drip', 'quiet', 'chaos'];
const TAIL = ['vibes', 'queen', 'king', 'kid', 'girl', 'boy', 'dad', 'mom', 'tia', 'abuela', 'wanderer', 'eats', 'runner', 'rider', 'films', 'snaps', 'cam', 'life', 'diaries', 'daily', 'watch', 'report', 'hunter', 'enjoyer', 'stan', 'goblin', 'gremlin', 'bandit', 'scout', 'drifter', 'barista', 'surfer', 'skater', 'nurse', 'chef', 'driver', 'witness', 'fan', 'local', 'native'];
const SEP = ['', '_', '.', '', '', 'x'];
export const STREAMER_NAMES = ['TropicTwitchy', 'LiveFromTheBay', 'NeonNightStream', 'CafecitoCam', 'IRL_Iggy', 'StreetSideSofi', 'BayAreaBruno', 'MangoLive', 'PalmTreePundit', 'HumidHype', 'ChaosCamCarla', 'DriveByDiego'];

// A username from a number (the same number gives the same name).
export function username(seed) {
    const r = rng(seed * 7919 + 13);
    const h = HEAD[Math.floor(r() * HEAD.length)], t = TAIL[Math.floor(r() * TAIL.length)], s = SEP[Math.floor(r() * SEP.length)];
    const num = r() < 0.55 ? String(Math.floor(r() * (r() < 0.5 ? 99 : 2026))) : '';
    return `${h}${s}${t}${num}`;
}

// ------------------------------------------------------------------ incidents
// what a filmed moment is called, how much it counts (the likes and the followers it can
// bring) and whether the news may come for it
export const KINDS = {
    crash: { name: 'a crash', weight: 1, base: 200, news: 2.4 },
    stunt: { name: 'a stunt jump', weight: 1.1, base: 230, news: 99 },
    explosion: { name: 'an explosion', weight: 2.2, base: 380, news: 1 },
    shootout: { name: 'a shoot-out', weight: 1.6, base: 300, news: 1.8 },
    chase: { name: 'a police chase', weight: 1.4, base: 260, news: 1.6 },
    fight: { name: 'a fight', weight: 0.9, base: 160, news: 99 },
    carfire: { name: 'a car on fire', weight: 1.3, base: 240, news: 2.2 },
    helidown: { name: 'a helicopter coming down', weight: 3, base: 600, news: 1 },
    fan: { name: 'a celebrity sighting', weight: 0.6, base: 90, news: 99 },
};

export const CAPTIONS = {
    crash: [
        'Bro really said "brakes are optional" 💀', 'Just another Tuesday on {place} roads', 'Insurance is gonna LOVE this one',
        'I heard it before I saw it. My ears are still ringing', 'That car folded like a lawn chair', 'Who taught this person to drive?? Asking for the whole city',
        'Wait for the sound at the end 😳', 'POV: you picked the wrong lane today', 'Traffic in {place} has a new final boss',
        'Me trying to parallel park on a Monday', 'Somebody check on the other driver omg', 'The physics in this city are undefeated',
    ],
    stunt: [
        'HE FLEW. HE ACTUALLY FLEW', 'Gravity took the day off in {place}', 'Rate this landing out of 10',
        'Did NOT expect that to land', 'The send was immaculate 🚀', 'Somebody call the Olympics, new event just dropped',
        'This is why I always carry my phone', 'Wheels up, no fear', 'Physics teacher in shambles',
    ],
    explosion: [
        'THE WHOLE STREET SHOOK 💥', 'I felt that in my chest from a block away', 'Is everyone ok?? What just happened in {place}',
        'Not the fireworks I was hoping for tonight', 'My windows rattled. This is insane', 'Somebody is having a VERY bad day',
        'The fireball was taller than the palm trees', 'Leaving {place} immediately, bye', 'Hold on, my hands are still shaking',
    ],
    shootout: [
        'Everybody get DOWN 😨', 'Hiding behind a planter in {place} rn', 'This is not a movie set, I repeat, not a movie set',
        'Heard pops, looked up, regret looking up', 'Stay safe out there, {place} is wild today', 'I filmed this from under a table, no shame',
        'Who brings that kind of energy to a weekday?', 'Pray for my nerves',
    ],
    chase: [
        'Police chase going right past my coffee 🚔', 'They are NOT catching that car', 'Siren count: too many',
        'Somebody is in a hurry in {place}', 'Live look at {place} right now', 'The getaway driver has done this before',
        'Every cop in the county just went by', 'I have never seen a car turn like that',
    ],
    fight: [
        'Fists out on {place} 👊', 'Somebody hold my iced coffee', 'Nobody won this fight. Nobody.',
        'Over a parking spot?? Maybe', 'Whoever started this, why', 'The commentary from the guy next to me 😂',
        'This went from 0 to 100 real quick',
    ],
    carfire: [
        'Car is straight up on FIRE 🔥', 'That is not supposed to happen to a car', 'Smoke visible from three blocks away',
        'Somebody call the fire department pls', 'Barbecue season came early in {place}', 'Get back, get back, it could blow',
        'The heat from this is unreal even from here',
    ],
    helidown: [
        'A HELICOPTER JUST CAME DOWN 😱😱', 'I cannot believe what I just filmed', 'This is going to be on every channel tonight',
        'The sound it made... I will never forget it', '{place} is never going to be the same', 'Pls tell me everyone got out',
    ],
    fan: [
        'Just saw THE {who} in {place} 😍', 'Is this who I think it is?? It is!!!', 'Main character spotted in {place}',
        'Locals know. You know who this is', 'Got my selfie, I can rest now', 'They are even cooler in person ngl',
    ],
};

const COMMENTS = {
    any: [
        'first', 'no way this is real', 'the city never sleeps', 'who else is watching this at 3am', 'saving this for later',
        'my mom just sent me this', 'what part of town is this?', 'ok but the camera work 🎬', 'Miami things', 'I was literally there',
        'this needs to go viral', 'the commentary is sending me', 'lmaooo', 'someone get this person a movie deal', 'stay safe everyone 🙏',
        'why is this always {place}', 'I need the full video', 'the way I gasped', 'every day something new', 'not again',
        'where are the police when you need them', 'Florida, man', 'love this city, hate this city', 'turning on notifications', 'bro what',
    ],
    crash: ['their insurance premium just went to space', 'did they at least signal?', 'that sound 😬', 'rip the bumper', 'license revoked, effective immediately', 'that intersection is cursed'],
    stunt: ['10/10 landing', 'the hang time!!', 'send it!!!', 'ok that was actually sick', 'not sure if legal but definitely cool', 'the suspension is crying'],
    explosion: ['MY EARS', 'is everyone ok??', 'that shockwave though', 'I heard this from across the bay', 'the smoke is still up', 'hope nobody got hurt'],
    shootout: ['get out of there!!', 'drop the phone and RUN', 'this city is getting crazy', 'that is way too close', 'stay low 🙏'],
    chase: ['they are NOT getting away', 'how many cop cars was that', 'the driving is actually insane', 'this is better than TV', 'just watched it go past my window'],
    fight: ['someone call security', 'the uppercut 😳', 'this is so unnecessary', 'who won tho', 'shake hands and go home'],
    carfire: ['call the fire department!!', 'stay back it can explode', 'that black smoke', 'the tires popping 😬', 'poor car'],
    helidown: ['THIS IS INSANE', 'news is already there', 'I am shaking', 'the rotor sound...', 'this is going to be everywhere'],
    fan: ['so jealous!!', 'I need a selfie too', 'they are so famous now', 'iconic', 'living legend', 'lucky you'],
};

// ------------------------------------------------------------------ the townsfolk's own posts
export const TOWN = {
    weather: {
        clear: ['Sky is perfect over {place} this {time} ☀️', 'Sunscreen check. 31 degrees and climbing', 'Not a cloud in sight. The beach is calling', 'This light right now 😍 {place} at its best'],
        cloud: ['Grey skies over {place}, still prettier than anywhere else', 'Overcast {time}, perfect for a long walk', 'Clouds rolling in. Umbrella or no umbrella?'],
        rain: ['It is POURING in {place}', 'Rain so heavy I can not see the car in front', 'Florida rain: 5 minutes of the end of the world, then sun', 'Soaked through. My shoes are ponds now'],
        storm: ['Thunder just rattled my whole apartment ⛈️', 'Stay inside, {place}, this storm is serious', 'Lightning show over the bay right now'],
        fog: ['Fog so thick in {place} the skyline disappeared', 'Driving in this fog feels like a horror movie'],
    },
    food: [
        'Best cafecito in {place}, I will not be taking questions ☕', 'Found a taco truck near {place} and my life is changed', 'Croquetas at 3 for a dollar?? Say less',
        'This mango smoothie is a religious experience', 'Late-night empanadas hit different', 'Line out the door at the bakery in {place}. Worth it',
        'If you have not tried the fish sandwich at the pier you have not lived', 'Cuban toast and a colada, breakfast of champions', 'Hot take: the best ceviche is in {place}',
    ],
    traffic: [
        'Traffic on the causeway is not moving at all 😩', 'Who closed two lanes in {place} at rush hour??', 'Took me 40 minutes to go 2 miles. Love this city',
        'Avoid {place} right now, total gridlock', 'The car in front of me has been signalling left for 3 miles', 'Every red light in {place} hates me personally',
    ],
    events: [
        'Street market in {place} this weekend, bring cash', 'Free concert in the park tonight 🎶', 'Art walk in {place} later, who is coming?',
        'Food truck festival is BACK', 'Salsa night at the plaza, no partner needed', 'Farmers market has the best avocados, come early',
        'Car meet tonight, bring your cleanest ride 🚗', 'Beach clean-up Saturday morning, volunteers welcome',
    ],
    night: [
        'The DJ at the club in {place} is unreal tonight 🪩', 'Rooftop bar views hit different at night', 'Who is still out? {place} is ALIVE',
        'Neon lights and warm air. I love this city at night', 'Line to get in is around the block, worth it?', 'Dancing until sunrise, see you at breakfast',
    ],
};
export const TOWN_TOPICS = ['weather', 'food', 'traffic', 'events', 'night'];

// ------------------------------------------------------------------ out loud
// what someone says while they film (audio/speech.js reads it with their own voice)
export const FILM_LINES = {
    crash: ['Oh my God, did you see that?', 'Whoa, whoa! I got it, I got the whole thing.', 'That is going online right now.', 'Is everybody okay? I am filming!', 'Dude, that car is wrecked.'],
    stunt: ['No way! Did that just happen?', 'He flew! I got it on video!', 'That was sick! Do it again!', 'Somebody tell me I got that.'],
    explosion: ['Holy hell! Get back, get back!', 'Oh my God, the whole thing went up!', 'I am recording, I am recording!', 'Did you feel that?'],
    shootout: ['Get down! Keep filming, keep filming!', 'Oh hell no. I am getting this on video.', 'Is that real? Those are real shots!'],
    chase: ['Here they come! Look at them go!', 'They are never catching him.', 'Police chase, right here! I got it!'],
    fight: ['Fight! Fight! Somebody is getting knocked out!', 'Oh, he hit him! I got it!', 'Break it up! Okay, keep going, I am filming.'],
    carfire: ['That car is on fire! Look at the smoke!', 'Get away from it, it is going to blow!', 'Somebody call the fire department!'],
    helidown: ['A helicopter! It is coming down! Oh my God!', 'No, no, no! It crashed!', 'Nobody is going to believe this.'],
    fan: ['Wait, is that who I think it is?', 'No way, it is really you!', 'Can I get a picture? Please?'],
};
export const FAN_LINES = ['Oh my God, it is you! Can I get a selfie?', 'Wait, you are famous! Picture, please?', 'My followers are going to lose it. Selfie?', 'I watch all your clips! One photo?'];
export const SELFIE_THANKS = ['You are the best! Posting it now!', 'Thank you so much! This is going everywhere.', 'Legend! Thank you!'];
export const STREAM_LINES = {
    idle: ['What is up chat, we are live from {place}!', 'Drop a like if you are watching from Miami.', 'Chat, it is so humid I am melting on stream.', 'Someone in chat asked for a street tour, so here we go.', 'Thanks for the follow! Welcome in, welcome in.', 'Okay chat, we are just vibing today.'],
    near: ['Chat, chat, look who is walking up!', 'Hold on, that might be somebody famous, chat.', 'Say hi to the stream!'],
    react: ['CHAT! Did you see that?!', 'Oh my God, chat, we got that live!', 'Clip it! Somebody clip that!', 'Chat is going crazy right now.', 'This stream is going to blow up.'],
};
export const LIVE_TITLES = ['IRL stream: walking around {place}', 'Just chatting from {place}', 'Late night city walk', 'Exploring {place} with chat', 'Street interviews in {place}', 'Sunset walk, come hang'];

// ------------------------------------------------------------------ the news
export const CHANNEL = 'Channel 9 News';
export const NEWS = {
    explosion: ['EXPLOSION ROCKS {place}', 'BLAST IN {place}: STREETS CLOSED', 'FIREBALL LIGHTS UP {place}'],
    helidown: ['HELICOPTER DOWN IN {place}', 'AIRCRAFT CRASHES IN {place}: EMERGENCY CREWS ON SCENE'],
    chase: ['HIGH-SPEED POLICE CHASE THROUGH {place}', 'POLICE PURSUIT TEARS ACROSS {place}'],
    shootout: ['GUNFIRE ERUPTS IN {place}', 'SHOTS FIRED IN {place}: RESIDENTS TOLD TO STAY INSIDE'],
    crash: ['MAJOR CRASH IN {place}', 'PILE-UP SNARLS TRAFFIC IN {place}'],
    carfire: ['CAR FIRE IN {place}: SMOKE SEEN FOR MILES', 'VEHICLE BLAZE IN {place}'],
    stunt: ['DAREDEVIL JUMP STUNS {place}'],
    fight: ['BRAWL BREAKS OUT IN {place}'],
};
export const NEWS_TICKER = [
    'Police are asking witnesses to come forward', 'Video of the incident is spreading fast online', 'Traffic is being diverted around the area',
    'Officials say more details will follow', 'Residents describe a frightening scene', 'Our helicopter is over the scene now',
    'Weather: warm and humid, a chance of afternoon storms', 'Markets: the port reports a record week', 'Sports: the home team wins in overtime',
];

// ------------------------------------------------------------------ fame and sponsors
export const FAME_LEVELS = [
    { name: 'Nobody', followers: 0 },
    { name: 'Local face', followers: 500 },
    { name: 'Known around town', followers: 2500 },
    { name: 'City celebrity', followers: 10000 },
    { name: 'Viral star', followers: 40000 },
    { name: 'Household name', followers: 150000 },
];
export const SPONSORS = ['NEON NOODLE', 'PIER 9 FISH', 'GULLWING CAFE', 'DRIFTWOOD SURF', 'NIGHT OWL MARKET', 'HILLTOP BAKERY', 'LUCKY ANCHOR', 'BLUE TIDE BAR'];
export const SPONSOR_LINES = [
    'Hi {who}! {brand} loves your clips. Here is ${n} to wear our cap in your next one. No pressure 😉',
    '{brand} here. Our followers keep tagging you. Partnership? We sent ${n} to say hello.',
    'Big fan at {brand}! ${n} in your account, just mention us sometime 🙌',
    '{brand} marketing team: you are exactly our vibe. ${n} sent. Keep doing whatever it is you do (legally please).',
];
export const MILESTONE_LINES = ['{n} followers!! Thank you all', 'We hit {n}. This city is wild', '{n} of you?? I love you all'];

// ------------------------------------------------------------------ pickers
// a small seeded random, so the same post keeps the same comments
export function rng(seed) {
    let s = (Math.floor(Math.abs(seed)) % 2147483646) + 1;
    return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}
export const pick = (list, r = Math.random) => list[Math.floor(r() * list.length) % list.length];
export function fill(text, v = {}) {
    return String(text).replace(/\{(\w+)\}/g, (m, k) => (v[k] !== undefined ? String(v[k]) : m));
}
// comments for a post of this kind: n of them, never the same twice in one post
export function comments(kind, n, seed, v) {
    const r = rng(seed), own = COMMENTS[kind] || [], out = [], used = new Set();
    for (let i = 0; i < n * 3 && out.length < n; i++) {
        const list = r() < 0.45 && own.length ? own : COMMENTS.any;
        const t = pick(list, r);
        if (used.has(t)) continue;
        used.add(t);
        out.push({ user: username(seed * 31 + i * 17 + 5), text: fill(t, v) });
    }
    return out;
}
export function fameLevel(followers) {
    let l = 0;
    for (let i = 0; i < FAME_LEVELS.length; i++) if (followers >= FAME_LEVELS[i].followers) l = i;
    return l;
}
export const timeWord = (h) => (h < 5 ? 'night' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 21 ? 'evening' : 'night');
export const big = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)}M` : n >= 1e4 ? `${Math.round(n / 1000)}K` : n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(Math.round(n)));
