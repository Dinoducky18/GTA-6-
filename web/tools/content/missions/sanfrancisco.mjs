// San Francisco's missions for the Content pack (round 31): the source of missions/sanfrancisco.json. Plain data,
// checked by web/src/game/content/validate.js. Every place is a rule (a kind of district, a landmark by id, the map's
// own spots), never a coordinate; the pay is a tier. The four are the city's own (data/cities/sanfrancisco.js cast:
// 0 Espie, 1 Sefa, 2 Ondine, 3 Anselm). Original story and names; it sits beside the city's own story ("Fault Line")
// and does not repeat it.
//
// "Year of the Dragon": a week before the New Year parade, the hundred-year-old silk dragon of the Chinatown benevolent
// association is stolen from its hall in pieces: the tail on a moving van, the pearl from the top of the hill, the head
// into a warehouse in Dogpatch. A collector of antique parade art, Percival Lusk, has a buyer waiting overseas and a
// container booked. The end, on parade night in the fog: the dragon dances down the street, or the four sell its head.
const sc = (lines, at) => (at ? { type: 'scene', lines, at } : { type: 'scene', lines });

export default {
    format: 1,
    city: 'sanfrancisco',
    cast: {
        cp_sf_auntie: { name: 'Auntie Philippa Szeto', roster: 'pensioner_06', role: 'chairs the parade committee of the benevolent association and has stitched the dragon\'s scales for forty years', color: '#ffc837', bye: 'Eat something. You look thin.' },
        cp_sf_lusk: { name: 'Percival Lusk', roster: 'office_06', role: 'a collector of antique parade art with a gallery on the hill and a container booked at the port', color: '#b27aff' },
        cp_sf_moreau: { name: 'Gideon Moreau-Tan', roster: 'nightlife_02', role: 'the dragon\'s head dancer for twenty years and Auntie\'s right hand', color: '#ff4a3a', bye: 'Dragon dances at seven. Do not be late.' },
        cp_sf_corliss: { name: 'Corliss Featherstone', roster: 'jogger_04', role: 'runs the fog races over the hills for a crowd of bike messengers', color: '#7fd07a', bye: 'Brakes are a suggestion. Mostly.' },
        cp_sf_ysolde: { name: 'Ysolde Pak', roster: 'office_13', role: 'dispatches the late cable car crews and knows every tourist who ever got lost', color: '#c8a0e0', bye: 'Ding ding. That means goodbye.' },
        cp_sf_tourist: { name: 'Hamish Lindgren-Oyelaran', roster: 'tourist_05', role: 'a tourist who missed the last cable car and the last ferry on the same night', color: '#f4e8a0', bye: 'Your city is beautiful and completely vertical.' },
        cp_sf_vireo: { name: 'Vireo Castellanos', roster: 'street_11', role: 'plans tidy jobs from a corner booth in a North Beach cafe', color: '#9aa3ad', bye: 'Espresso is on me. We never met.' },
        cp_sf_manager: { name: 'Dunstan Pryce', roster: 'office_14', role: 'the night manager of a private bank on Nob Hill who takes his cigarette break at nine sharp', color: '#8a8e94' },
        cp_sf_halvorsen: { name: 'Marisa Halvorsen-Diaz', roster: 'shop_03', role: 'owns the last record shop on Haight Street', color: '#e0a030', bye: 'Flip it to side B. Always side B.' },
    },
    chains: [
        { id: 'cp_sf_story', title: 'Year of the Dragon', blurb: 'A week before the New Year parade, Chinatown\'s hundred-year-old silk dragon has been stolen from its hall in pieces. A collector on the hill has a buyer waiting across the ocean.', missions: ['cp_sf_dragontail', 'cp_sf_pearl', 'cp_sf_sealions', 'cp_sf_dogpatch', 'cp_sf_paradenight'] },
    ],
    missions: [
        {
            id: 'cp_sf_dragontail', name: 'The Dragon\'s Tail', kind: 'story', who: [0], giver: 'cp_sf_auntie',
            at: { district: 'old', pick: 1 },
            blurb: 'The dragon\'s tail went out of the association hall in a moving van an hour ago, down the steepest streets in the city. Espie learned to drive on worse.',
            ring: 'Esperanza? This is Auntie Philippa from the association. They took our dragon. The tail is in a van going down the hill. You drive, yes? Your grandmother says you drive very fast.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_sf_auntie', 'Men in overalls, a paper that said "cleaning service." We have never cleaned the dragon. You do not wash a dragon.'], [0, 'Which way did the van go?'], ['cp_sf_auntie', 'Down. In this city, everything goes down.'], [0, 'Then I go down faster.']]),
                { type: 'chase', at: { from: 'start', dist: [150, 400] }, car: 'stepvan', paint: 0xf2f2ee, speed: 16, hp: 0.85, text: 'Catch the moving van before it reaches the freeway', label: 'The van', checkpoint: true },
                { type: 'pickup', at: { same: 'prev' }, item: 'case', text: 'Take the folded dragon\'s tail out of the van', label: 'The tail' },
                { type: 'deliver', at: { landmark: 'city_sf_dragongate', or: { same: 'start' } }, what: 'any', r: 14, text: 'Bring the tail back to Chinatown', label: 'The Dragon Gate', checkpoint: true },
            ],
            outro: [{ lines: [[0, 'Forty metres of red silk and a delivery note: "Lusk Gallery. Handle as fine art."'], ['cp_sf_auntie', 'Lusk. He came to the hall last spring and offered to buy the head. We laughed at him.'], [0, 'I think he stopped asking.']] }],
        },
        {
            id: 'cp_sf_pearl', name: 'The Pearl on the Hill', kind: 'story', who: [1], giver: 'cp_sf_moreau',
            at: { district: 'old', pick: 2 },
            blurb: 'The dragon chases a glass pearl on a pole, and the thieves have hung it from the top of the tower on the hill as a joke for the press. Sefa spent fifteen years hanging off things taller than that.',
            ring: 'Sefa, Gideon, the head dancer. They hung our pearl off the top of the hilltop tower. For a photograph. Can you get it down without breaking it or yourself?',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_sf_moreau', 'A glass pearl the size of a melon. Older than this tower. Older than the cable cars.'], [1, 'Fifteen years on the red bridge, cousin. A tower is a small thing.'], ['cp_sf_moreau', 'Lusk\'s men are still up there, watching the press take pictures.'], [1, 'Then the press gets better pictures.']]),
                { type: 'goto', at: { landmark: 'city_sf_hilltower' }, text: 'Get up to the tower on the hill', r: 18, label: 'Hilltop Tower', checkpoint: true },
                { type: 'kill', at: { same: 'prev' }, n: 2, accuracy: 0.12, hp: 55, text: 'Lusk\'s men do not want the pearl moved', label: 'Lusk\'s men' },
                { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Bring the pearl down, gently', label: 'The pearl', checkpoint: true },
                { type: 'lose', stars: 1, why: 'A fight on the hill in front of the tourists', text: 'Lose the police' },
            ],
            outro: [{ lines: [[1, 'Not a scratch on it. There was a ticket in the bag with it: a sightseeing boat at the wharf, tomorrow at noon.'], ['cp_sf_moreau', 'Lusk does not take sightseeing boats.'], [1, 'Then he is meeting somebody on the pier.']] }],
        },
        {
            id: 'cp_sf_sealions', name: 'The Sea Lions', kind: 'setup', who: [2], giver: 'cp_sf_moreau',
            at: { district: 'old', pick: 3 },
            blurb: 'Lusk is meeting his overseas buyer\'s agent on the wharf by the sea lions. Ondine grew up on that wharf and can find a quiet corner of it with her eyes shut.',
            ring: 'Ondine? Gideon. Lusk is on the wharf at noon. We need to know who he sells to, and we need a picture for the police. Your father\'s pier is right there, they say.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_sf_moreau', 'He will be by the railings where the sea lions sleep. Long camel coat. He hates the smell.'], [2, 'My father unloaded crab on that pier for thirty years. I know every post on it.'], ['cp_sf_moreau', 'Just the camera, please.'], [2, 'Just the camera. This time.']]),
                { type: 'photo', at: { landmark: 'city_sf_wharf' }, person: 'cp_sf_lusk', range: 70, near: 10, text: 'Photograph Lusk by the sea lions (do not get close)', label: 'The Wharf', checkpoint: true },
                { type: 'goto', at: { landmark: 'city_sf_ferry' }, text: 'Get the camera to the Ferry Hall before his men find you', r: 16, label: 'The Ferry Hall', checkpoint: true },
            ],
            outro: [{ lines: [[2, 'He handed over a shipping form. Container from the Dogpatch warehouses, sailing on parade night.'], ['cp_sf_moreau', 'On parade night. When every policeman in the city is on Grant Avenue.'], [2, 'And the head is in that warehouse now.']] }],
        },
        {
            id: 'cp_sf_dogpatch', name: 'Dogpatch Warehouse', kind: 'story', who: [3], giver: 'cp_sf_auntie',
            at: { district: 'old', pick: 1 },
            blurb: 'The dragon\'s head sits in a Dogpatch warehouse behind a badge door, waiting to be crated. Anselm still has a badge that opens every door he ever installed, and he installed these.',
            ring: 'Anselm, this is Auntie. Gideon says the head is in a warehouse with one of your doors on it. Your grandmother says you are very clever. Be clever tonight.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_sf_auntie', 'They crate it tomorrow. If it goes in a crate, it goes on a ship, and we never see it again.'], [3, 'That warehouse was a start-up before it was a warehouse. I put the doors in. They never changed the codes.'], ['cp_sf_auntie', 'Nobody changes anything in this city until it falls down.'], [3, 'Lucky for us.']]),
                { type: 'enter', at: { district: 'industry' }, text: 'Get into the Dogpatch warehouse', label: 'The warehouse', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 6, secs: 18, text: 'Turn off the crate room\'s cameras and copy Lusk\'s shipping list', label: 'The crate room' },
                { type: 'escape', dist: 180, text: 'Get clear before the night shift checks the cameras' },
                { type: 'goto', at: { landmark: 'city_sf_dragongate' }, text: 'Bring the shipping list to Auntie at the Dragon Gate', r: 14, label: 'The Dragon Gate', checkpoint: true },
            ],
            fails: ['dead', 'arrested', 'stars:2'],
            outro: [{ lines: [[3, 'The head is too big to carry without a truck. And they move it on parade night, in a truck painted like a float.'], ['cp_sf_auntie', 'A float? In my parade?'], [3, 'Straight down the route and out across the bay bridge, with the whole city clapping.']] }],
        },
        {
            id: 'cp_sf_paradenight', name: 'Parade Night', kind: 'story', who: null, giver: 'cp_sf_auntie',
            at: { district: 'old', pick: 1 },
            blurb: 'Parade night, fog coming in, firecrackers on every corner. Lusk\'s fake float is carrying the dragon\'s head towards the bay span. All four are needed.',
            ring: 'The parade starts at seven and our dragon has no head. Gideon is dancing the tail anyway. Bring it back, all of you, please. I am too old to cry in public.',
            reward: { tier: 'finale' },
            steps: [
                sc([['cp_sf_auntie', 'A truck painted gold, with paper flowers on it, at the back of the parade. It will turn off for the bridge when nobody is looking.'], [0, 'Then I will be looking.'], [1, 'The head weighs more than a man. I will carry it.'], [2, 'Lusk will have men on the route.'], [3, 'And Lusk will be on the bridge approach in his own car. I want his shipping papers.']]),
                { type: 'switch', to: 0, at: { same: 'start' }, text: 'Switch to Espie (hold Z): she drives', onStart: [['hour', 20]] },
                { type: 'chase', at: { from: 'start', dist: [200, 450] }, car: 'boxtruck', paint: 0xd8b040, speed: 15, hp: 0.9, text: 'Stop the gold float truck before it reaches the bridge', label: 'The float truck', checkpoint: true },
                { type: 'switch', to: 2, at: { from: 'prev', dist: [40, 70] }, text: 'Switch to Ondine (hold Z): Lusk\'s men are coming' },
                { type: 'kill', at: { same: 'prev' }, n: 3, accuracy: 0.15, spread: 6, text: 'Stop Lusk\'s men', label: 'Lusk\'s men', checkpoint: true },
                { type: 'switch', to: 1, at: { same: 'prev' }, text: 'Switch to Sefa (hold Z): the dragon\'s head' },
                { type: 'pickup', at: { same: 'prev' }, item: 'case', text: 'Lift the dragon\'s head out of the truck' },
                { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Anselm (hold Z): the papers' },
                { type: 'goto', at: { landmark: 'city_sf_bayspan', or: { district: 'midtown', from: 'prev', dist: [300, 900] } }, text: 'Catch Lusk at the bridge approach', r: 18, label: 'The Bay Span', checkpoint: true },
                sc([['cp_sf_lusk', 'A hundred years of silk, and they let it dance in the rain once a year. My buyer will keep it under glass. Name your price.'], [2, 'It is not a painting. It dances.'], ['cp_sf_lusk', 'Everything is a painting, if you pay enough.']]),
                { type: 'choice', key: 'cp_sf_end', text: 'Choose', prompt: 'The dragon\'s head. Auntie and the parade are waiting on the route; Lusk\'s buyer is waiting across the ocean.', options: [{ v: 'dance', label: 'Bring the head to the parade' }, { v: 'sell', label: 'Sell it to Lusk\'s buyer' }] },
                { type: 'lose', stars: 2, why: 'A gunfight at the bridge on parade night', text: 'Lose the police in the fog' },
            ],
            outro: [
                { if: { cp_sf_end: 'dance' }, lines: [['cp_sf_moreau', 'Head on, tail on, and the drums started again. I have never danced so badly or been so happy.'], ['cp_sf_auntie', 'Lusk is in the back of a police car with his papers. Come. There is food. There is always food.'], ['me', 'Happy New Year, Auntie.']] },
                { if: { cp_sf_end: 'sell' }, lines: [['cp_sf_moreau', 'We danced the tail alone, up and down the street, and people clapped anyway.'], ['me', 'Next year we buy you a new head. A better one.'], ['cp_sf_moreau', 'There is no better one.']] },
            ],
        },
        // ---- races, set-ups and odd jobs
        {
            id: 'cp_sf_fogrun', name: 'Fog Run', kind: 'race', who: null, giver: 'cp_sf_corliss',
            at: { district: 'blocks', pick: 2 },
            blurb: 'Corliss\'s race over the hills when the fog rolls in: blind crests, steep drops and a crowd of bike messengers cheering.',
            ring: 'The fog is in. Three legs over the hills. You will not see the bottom of any of them until you are at it.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_sf_corliss', 'Three legs. Every crest is blind. Every bottom has a cable car track across it.'], ['me', 'Do the cars ever jump the crests?'], ['cp_sf_corliss', 'Only the good ones.']]),
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 3, pace: 14, late: 'The fog ate your time', text: 'Through the gates before the clock runs out', key: 'sf_fog' },
            ],
            outro: [{ lines: [['cp_sf_corliss', 'The messengers are chanting your name. Well, they are chanting. It might be your name.']] }],
        },
        {
            id: 'cp_sf_bayspanrun', name: 'Bridge Approach', kind: 'job', who: null, giver: 'cp_sf_corliss', needs: ['cp_sf_fogrun'],
            at: { district: 'midtown', pick: 2 },
            blurb: 'At four in the morning the bay bridge approach is empty for a minute at a time. Corliss wants a top speed for the messengers\' wall.',
            ring: 'Four in the morning, the bridge approach is empty. A hundred and thirty and your name goes on the wall in the bike shop.',
            reward: { tier: 'small' },
            steps: [
                { type: 'stunt', at: { landmark: 'city_sf_bayspan' }, speed: 130, r: 120, secs: 150, late: 'No name on the wall today', text: 'Hit 130 km/h on the bay bridge approach', label: 'The Bay Span' },
            ],
            outro: [{ lines: [['cp_sf_corliss', 'Your name is on the wall. Under a drawing of a goat. Nobody knows why there is a goat.']] }],
        },
        {
            id: 'cp_sf_nobhill', name: 'Nob Hill Private', kind: 'setup', who: null, giver: 'cp_sf_vireo',
            at: { district: 'old', pick: 4 },
            blurb: 'A private bank on Nob Hill keeps cash for people who do not like banks. Vireo wants the night manager\'s face and a small car that can park on a hill.',
            ring: 'A little bank on the hill. Very private, very old money. I need a picture of the night manager and a car that does not roll away. Cafe in North Beach.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_sf_vireo', 'The manager smokes on the corner at nine. Tweed coat, umbrella, even when it is dry.'], ['me', 'And the car?'], ['cp_sf_vireo', 'A small hatch. Big cars on these hills are a confession.']]),
                { type: 'photo', at: { district: 'blocks', from: 'start', dist: [200, 600] }, person: 'cp_sf_manager', range: 60, near: 8, text: 'Photograph the night manager on his smoking corner', label: 'The bank corner', checkpoint: true },
                { type: 'steal', at: { from: 'prev', dist: [100, 250] }, car: 'hatch', paint: 0x3a5a7a, text: 'Take a small blue hatch from the garage on the hill', label: 'The hatch', checkpoint: true },
                { type: 'deliver', at: { same: 'start' }, what: 'car', leave: true, maxDamage: 1.5, text: 'Park it behind the cafe, wheels turned to the kerb', label: 'The cafe' },
            ],
            outro: [{ lines: [['cp_sf_vireo', 'Wheels turned to the kerb. You are a real San Franciscan now. We wait for the fog.']] }],
        },
        {
            id: 'cp_sf_lastcar', name: 'Missed the Last Car', kind: 'job', who: null, giver: 'cp_sf_ysolde',
            at: { district: 'midtown', pick: 1 },
            blurb: 'A tourist missed the last cable car and the last ferry and is standing at the turntable with a suitcase. His hotel is on the far side of the city.',
            ring: 'I have a lost tourist at the turntable, the last car gone, and a hotel out by the park. You have a car and a kind face. Probably.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_sf_ysolde', 'Scottish, I think. Very polite. He tried to walk up Nob Hill with the suitcase and came back down.'], ['me', 'Is he all right?'], ['cp_sf_ysolde', 'He says our city is beautiful and completely vertical.']]),
                { type: 'pickup', at: { landmark: 'city_sf_cablecar', or: { from: 'start', dist: [50, 200] } }, person: 'cp_sf_tourist', text: 'Pick up the tourist at the cable car turntable', label: 'The tourist' },
                { type: 'dash', at: { district: 'blocks', from: 'prev', dist: [800, 1800] }, pace: 12, late: 'His hotel locked the doors', text: 'Get him to his hotel before they lock the doors', car: true, r: 16, label: 'The hotel', checkpoint: true },
            ],
            outro: [{ lines: [['cp_sf_ysolde', 'He sent a postcard to the barn already. It says "the driver was very fast and the hills were very real."']] }],
        },
        {
            id: 'cp_sf_fortunes', name: 'Fortune Cookies', kind: 'job', who: null, giver: 'cp_sf_auntie',
            at: { district: 'old', pick: 1 },
            blurb: 'The fortune cookie bakery\'s delivery bike hit a cable car track and the boxes went everywhere. Auntie knows the baker.',
            ring: 'The cookie bakery\'s rider hit the cable car tracks. He is fine, but the boxes are all over the street. Six boxes. The restaurants are waiting.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_sf_auntie', 'Six boxes of fortune cookies, down the hill. Downhill, of course.'], ['me', 'What do the fortunes say?'], ['cp_sf_auntie', 'This week? "You will help an old woman." I wrote them.']]),
                { type: 'hunt', at: { district: 'old', from: 'start', dist: [150, 450] }, n: 6, r: 80, item: 'parcel', text: 'Find the six boxes of fortune cookies down the hill', label: 'The boxes', checkpoint: true },
                { type: 'goto', at: { same: 'start' }, text: 'Bring them back to the bakery', r: 10, label: 'The bakery' },
            ],
            outro: [{ lines: [['cp_sf_auntie', 'All six. Open one. Go on.'], ['me', '"You will help an old woman." It came true.'], ['cp_sf_auntie', 'They always come true. I make sure.']] }],
        },
        {
            id: 'cp_sf_vinyl', name: 'Side B', kind: 'side', who: null, giver: 'cp_sf_halvorsen',
            at: { district: 'blocks', pick: 3 },
            blurb: 'The record shop\'s van was taken with a whole collection inside, bought that morning from an old sound engineer\'s widow. Marisa has a good idea where it went.',
            ring: 'Somebody took the shop van with three thousand records in it. A man from the Marina has been trying to buy that collection all month. Guess who.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_sf_halvorsen', 'A green van with a peace sign on the back. It is not subtle. Neither am I.'], ['me', 'What is in the collection?'], ['cp_sf_halvorsen', 'Every band that ever played in a ballroom on this street. Some of them signed.']]),
                { type: 'chase', at: { district: 'villas', from: 'start', dist: [400, 900] }, car: 'van', paint: 0x3a7a4a, speed: 15, hp: 0.8, text: 'Stop the green van before it reaches the Marina', label: 'The green van', checkpoint: true },
                { type: 'pickup', at: { same: 'prev' }, item: 'case', text: 'Take the record crates out of the back', label: 'The records' },
                { type: 'deliver', at: { same: 'start' }, what: 'any', r: 12, maxDamage: 3, text: 'Bring them back to the shop without cracking any', label: 'The record shop' },
            ],
            outro: [{ lines: [['cp_sf_halvorsen', 'Not one cracked. Here: a test pressing nobody else has. Play side B first.']] }],
        },
    ],
};
