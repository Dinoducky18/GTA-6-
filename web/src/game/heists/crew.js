// The people of the crew heists: the fixer who brings the jobs, the rival crew that wants
// the last take, more hired hands for the board, and what each hired hand says (their own
// lines, spoken with audio/speech.js through missions.say()). All invented for this game;
// each wears the face and build of one of the hundred people of humanroster.js (by id),
// so they cost nothing new to draw, and that look also gives the voice its pitch.

import { CAST, SPECIALISTS } from '../missions/cast.js';
import { miamifyData, inOtherCity } from '../../data/miami.js';

// Added to the missions' cast (missions/cast.js CAST): the board, the scenes and the phone
// name them from there.
export const HEIST_CAST = {
    cyrus: { name: 'Cyrus Bellwether', roster: 'office_12', role: 'rents out charter boats at the Palm Isles marina and plans the big crew jobs', color: '#ffc837' },
    silas: { name: 'Silas Mott', roster: 'biker_04', role: 'runs the Brackwater crew, who take other people\'s scores', color: '#ff5a3d' },
    newsdesk: { name: 'City Newsdesk', roster: 'office_05', role: 'the evening news', color: '#00abeb' },
};

// More hired hands (the first nine are in missions/cast.js); the old ones get a look so
// that they can speak with a voice of their own.
export const MORE_HANDS = [
    { id: 'tessa', role: 'driver', name: 'Tessa Marlowe', skill: 0.76, cut: 0.1, note: 'ran a delivery van through rush hour for six years; knows every back street' },
    { id: 'arjun', role: 'hacker', name: 'Arjun Datta', skill: 0.8, cut: 0.1, note: 'tests bank security for a living, by day' },
    { id: 'ollie', role: 'gunman', name: 'Ollie Brandvold', skill: 0.72, cut: 0.09, note: 'big, quiet, and never the first to shoot' },
];
const LOOKS = { wren: 'street_02', moss: 'mechanic_03', kit: 'student_05', juno: 'office_03', felix: 'office_09', pip: 'student_02', rook: 'builder_03', sasha: 'jogger_02', lenny: 'street_10', tessa: 'tourist_03', arjun: 'office_13', ollie: 'builder_05' };

// What each hand says: when the job starts, when their part goes right, when it goes wrong,
// and on the way out. Written for each of them.
export const HAND_LINES = {
    wren: { go: 'Engine is warm. I have driven worse cars out of worse places.', ok: 'Nobody behind us. Sit back.', bad: 'A bus! Who puts a bus there? Hold on.', out: 'Smooth. Like always.' },
    moss: { go: 'Straight roads, please. I like straight roads.', ok: 'Through the lights. We are fine. We are fine.', bad: 'Road block, road block, I am turning, I am turning!', out: 'I need a very long nap.' },
    kit: { go: 'This is so cool. Sorry. Professional. Being professional.', ok: 'Did you see that? I did not even hit the kerb!', bad: 'I stalled it. It stalled. It is fine, it is starting, it is starting!', out: 'Can I put this on my CV? No. Right.' },
    juno: { go: 'Their firmware is from last spring. Lovely.', ok: 'Cameras are showing an empty corridor on a loop. Go.', bad: 'They patched it this morning. That should not be possible.', out: 'Logs wiped. We were never here.' },
    felix: { go: 'Give me a minute with their cameras.', ok: 'Cameras are mine. The vault timer is going to take longer.', bad: 'Something tripped. That was not me. That was partly me.', out: 'I am deleting my browser history too, just in case.' },
    pip: { go: 'I watched a video about exactly this system. Twice.', ok: 'It worked? It worked! Go, go!', bad: 'Oh no. Oh no, it is ringing. Is that the alarm? That is the alarm.', out: 'I am never doing that again. When is the next one?' },
    rook: { go: 'Masks on. Nobody gets hurt who does not have to.', ok: 'Lobby is quiet. Keep moving.', bad: 'Guard went for the button. I am on it.', out: 'Everyone walks away. That is the job.' },
    sasha: { go: 'I have got the door. Nobody comes through it.', ok: 'Floor is covered. Take your time, but not much.', bad: 'I may have fired at the ceiling. It was a warning. A loud one.', out: 'Not bad. Next time I want the car.' },
    lenny: { go: 'My cousin says I am a natural.', ok: 'Everybody is on the floor! Like I said! Good!', bad: 'Was I supposed to shoot? I shot. Was I not supposed to shoot?', out: 'So when do I get paid? Today? Today is good.' },
    tessa: { go: 'Left at the bakery, right at the laundry. I know where we are going.', ok: 'Cut through the alley. They will not fit.', bad: 'Delivery lorry blocking the lane. Going round. Hold on.', out: 'Parcel delivered.' },
    arjun: { go: 'I wrote a report about this exact weakness. They did not read it.', ok: 'Door is open. You have ninety seconds before it notices.', bad: 'It wants a second factor. Of course it does. Stalling it.', out: 'I will invoice them for the test later. As a joke. Mostly.' },
    ollie: { go: 'I will be at the door.', ok: 'All quiet.', bad: 'Guard is getting brave. I will stand closer.', out: 'Good work.' },
};

// What the fixer and the rival say when a heist comes up: the phone's messages (and the
// scenes in data.js use their lines too).
export const FIXER_TEXTS = {
    cr_halcyon: 'There is a bank downtown, the Halcyon Trust, with a vault older than its manager. Come and see the board at my boat office.',
    cr_seaglass: 'The bank was a fine start. Seaglass & Pearl on the beachfront takes a delivery from overseas this week. Board is up.',
    cr_sirocco: 'Club Sirocco on the strip counts its weekend in a back office with a safe the size of a wardrobe. Interested?',
    cr_ironside: 'An Ironside armoured truck runs the highway past the airport every afternoon. I have its timings. Come and look.',
    cr_brisa: 'A shipping heir is throwing a party at Villa Brisa on the islands. The guests leave their jewels in the safe upstairs. So do we.',
    cr_kestrel: 'The Kestrel Dawn is moored at the Seaport with one container that is not on any list. Gold. Come to the board.',
    cr_reserve: 'This is the one. The Central Reserve vault under the Bayfront towers. Everything we did was practice. And somebody else has heard about it.',
};

let added = false;
// Put the fixer, the rival and the newsdesk into the cast, and the new hands on the
// board (once, whatever is installed twice).
export function addCrew() {
    if (added) return;
    added = true;
    // (round 23: in another city these texts take the city's names too, as the heists' own texts do: data/miami.js)
    if (inOtherCity()) { miamifyData(FIXER_TEXTS); miamifyData(HEIST_CAST); }
    for (const [k, v] of Object.entries(HEIST_CAST)) if (!CAST[k]) CAST[k] = v;
    for (const h of MORE_HANDS) if (!SPECIALISTS.some((s) => s.id === h.id)) SPECIALISTS.push(h);
    for (const s of SPECIALISTS) if (!s.roster && LOOKS[s.id]) s.roster = LOOKS[s.id];
    // a hand speaks through missions.say(), which finds its speakers in CAST
    for (const s of SPECIALISTS) if (!CAST[s.id]) CAST[s.id] = { name: s.name, roster: s.roster || 'street_01', role: `hired ${s.role}`, color: '#cfd6e0', hand: true };
}
