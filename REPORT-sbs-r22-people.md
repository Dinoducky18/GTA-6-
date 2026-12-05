# REPORT: sbs-r22-people — faces, close-up detail, voices and street life (round 22d)

Branch `sbs-r22-people`, made from `main` (aab46d4). No pull request was opened.

## 1.0 Summary

| # | Goal | Result |
| --- | --- | --- |
| 1.1 | A face of their own for every playable character | **Done.** A cast entry's `person.face` (33 readable features: jaw, cheekbones, brow, nose, eyes, lips, ears, chin, lines, freckles, scar, eyebrows ...) shapes the head and what is drawn on the skin. Sixteen faces written. Measured point by point on the head mesh: on `main` Booker Halloran and Otis Greer were 0.26 mm apart (the same face as Dez); now the nearest two of the twenty are **1.5 mm** apart and the average pair **11 mm** |
| 1.2 | Miami's four unchanged | **Done.** Their heads are, point for point, those of `main` (largest difference 0.0000 mm against a fixture made from `main`) |
| 1.3 | Los Angeles and Las Vegas onto the shared `person` field | **Done.** Los Angeles's table moved into its city file; both cities' own code still runs and finds the work done (and still works if `person` is taken out) |
| 1.4 | The street's faces | **Done.** Every ordinary person gets a number of their own; within the nearest level of detail it moves the face in six directions (up to 5-10 mm), so the same roster person met twice has two faces. No new shape, no new draw call, nothing sent per person |
| 1.5 | Closer-up detail | **Done, within about 6 m only:** seams and stitching, folds at elbows and knees, shoe soles, welts, toe creases and stitch lines, the skin of hands, lines of age and scars on faces, a catch-light in the eye, blinking that is not on a clock, mouths that follow the words, softer hair at the middle distance. Fingers already existed; they now rest more naturally. Drawing cost: **+8 % in an extreme close-up, 0 % at 15 m and beyond** (6.0) |
| 1.6 | Voices | **Built in:** a small neural voice (KittenTTS 2 Nano, Apache-2.0, 17 MB) with a text front end written here from permissive dictionaries. **No GPL anywhere.** 42 MB added to the desktop app (limit 60). A line already made starts in 25-130 ms; a **brand-new line takes 0.6-0.8 s on this machine, so the 300 ms target is not met for those** and the present voice says them the first time `(Needs Discussion)` (7.0, 11.1) |
| 1.7 | Street life | **Done.** Twelve kinds of scene by rule in every city with each city's own mix; the people are ordinary townsfolk, so they react as townsfolk do; nothing on the carriageway; cost far away 0.03 microseconds a frame (8.0) |
| 1.8 | Tests | See 9.0 |
| 1.9 | Not done / limits | Nobody has listened to the voices or seen the pictures on a real graphics card; Light and Mini files in `play/` were not rebuilt (11.6); the desktop `.exe` was not built here |

## 2.0 Purpose, scope, assumptions, constraints

| # | Item | Notes |
| --- | --- | --- |
| 2.1 | Purpose | People who look and sound like individuals close up, and streets with ordinary life in them |
| 2.2 | In scope | `game/facedesc.js`, `lipsync.js`, `streetlife.js` (new); `humans.js`, `figure.js`, `hair.js`, `people.js`, `citycast.js`, `humanroster.js`; the city data files' casts; `audio/neuralvoice/` (new) and its hooks |
| 2.3 | Out of scope | The per-frame bookkeeping of `people.js` and the animals (session `sbs-r22-app`), freeways, city clean-up, graphics, gameplay |
| 2.4 | Assumption | "Unchanged to the eye" for Miami's four is judged on the head mesh (identical) and on their skin marks, hair and clothes (not touched). Their blinking now has the new irregular timing and their mouths follow their lines, as everyone's do |
| 2.5 | Assumption | This machine has 4 processor cores and no graphics chip; drawing times are for comparing builds, not absolute |
| 2.6 | Constraint | No shader may read more than 16 textures: no texture was added to any people shader (one small uniform only) |
| 2.7 | Constraint | No new per-frame allocations: the new per-frame code uses numbers and buffers made once (lip tracks are filled again per line, scene records are made when a scene starts) |
| 2.8 | Constraint | Original content only: every face is a set of numbers written for this game; the voices are the model's own synthetic voices |

## 3.0 Faces of the twenty

Pictures: `web/test/shots/r22/people/faces_all.jpg` (all twenty) and `faces_<city>.jpg`.

### 3.1 How a face is described

| # | Part | What it is |
| --- | --- | --- |
| 3.1.1 | `person.face` in a cast entry | Readable numbers from -1 to 1, 0 the average: `shape` (oval, round, square, long, heart, diamond, pear), `jaw`, `chin`, `chinWidth`, `cleft`, `cheekbones`, `cheeks`, `brow`, `browTilt`, `forehead`, `temples`, `noseLength`, `noseWidth`, `noseBridge`, `noseTip`, `noseSize`, `noseBent`, `eyeSpacing`, `eyeSize`, `eyeShape`, `eyeLids`, `eyeDepth`, `eyeBags`, `lips`, `mouthWidth`, `mouthCorners`, `cupid`, `ears`, `earsOut`, `lobes`, `neck`, `headWidth`, `fat`, `doubleChin`, `asym`; on the skin `ageLines`, `freckles`, `scar` (brow, cheek, chin, lip, jaw), `eyebrows` (fine, soft, full, heavy), `eyes` (brown, blue, green, grey) |
| 3.1.2 | Defaults | Anything left out is the average, nudged a little by a number made from the character's id, so no two faces are the same even with the same description; `ageLines` left out follows the body's age |
| 3.1.3 | Las Vegas's older way | A face written in the people pack's own control names is passed through as written; marks on the skin can be added beside them |
| 3.1.4 | On the skin | Forehead furrows, lines between the brows, crow's feet, creases under the eyes, the folds from nose to mouth; a scar where the description puts it. Drawn by the skin shader within about 6 m, from a small "where on the head" measure carried by the mesh |
| 3.1.5 | Their own skin | A city character also gets their own moles and blotches (before, they had those of the Miami character whose place they take) |

### 3.2 The sixteen (Miami's four are as they were)

| City | Driver | Strong one | Shot | Quiet hand |
| --- | --- | --- | --- | --- |
| New York | Rosa Delgado: round face, full cheeks, large eyes, a half-smile | Booker Halloran: square, heavy brow, broad nose, a scar through one eyebrow | Yuna Sato: narrow oval, low nose bridge, hooded upturned eyes | Sal Ferrante: long nose with a bump, large ears, heavy bags, deep lines |
| Atlanta | Delphine Whitlow: high cheekbones, wide full mouth, wide-set eyes | Otis Greer: long heavy face, very broad nose, thick neck, lined | June Ashby: square jaw, short turned-up nose, thin lips, freckles, blue eyes | Xavier Tolliver: slim oval, large eyes, ears that stick out |
| Los Angeles | Marisol Quintero: sharp cheekbones, hollow cheeks, squint, chin scar, crow's feet | Hector Villalobos: round, fleshy, small eyes, double chin | Eunji Bak: heart-shaped, low bridge, hooded eyes, lined | Caleb Ashworth: long, strong cleft chin, long narrow nose, wide smile |
| Las Vegas | Jacinta Verdugo: as written before, plus squint lines and a chin scar | Otis Brannigan: as before, plus deep lines and a scar through the brow | Wren Hadley: as before, plus lines and fine brows | Theo Nakagawa: as before, fine brows |

## 4.0 The street's faces

| # | Item | Detail |
| --- | --- | --- |
| 4.1 | What changes | Six directions: jaw and cheeks; nose length and bridge; nose and mouth width; eyes (apart, size, tilt) and brow height; lips and chin; cheekbones and the set of the brows |
| 4.2 | Where | Only at the nearest level of detail (the nearest 1 to 6 people by quality, within 5 to 11 m). The top and back of the head and the ears are left alone, so hair, hats and glasses still fit |
| 4.3 | Budget | The six directions ride in the texture that already holds the eight expressions: +2 MB of graphics memory, no draw call, no per-person data (the amounts come from the person's number inside the vertex shader) |
| 4.4 | Also | Roster people now show lines of age on the skin by their age, near the camera |
| 4.5 | Limit | A person's face changes slightly as they come within the nearest level (about 9-11 m, where a face is about 20 pixels high). Not seen in the pictures; not checked on a real screen `(Needs Discussion)` |

Picture: `faces_street.jpg` (one roster person with two different numbers, the first again, and as built).

## 5.0 Closer-up detail (within about 6 m)

| # | What | How | Seen in |
| --- | --- | --- | --- |
| 5.1 | Seams, hems and stitching | The edges of the garment's pattern pieces are marked on the mesh once at load; the shader raises a narrow ridge with stitches beside them | shirts, trousers, collars |
| 5.2 | Folds where cloth bends | Broad folds round elbow, knee, ankle and armpit, from the "how far along the limb" measure the mesh already carried | sleeves, trouser legs |
| 5.3 | Shoes | A darker ribbed sole, a stitched welt, creases across the toes, toe-cap and heel stitching, leather grain | all six shoe meshes |
| 5.4 | Hands | Fine creases on the skin; fingers bend least at the knuckle and most at the middle joint, and each moves a little by itself | nearest people |
| 5.5 | Eyes | A catch-light that is there whatever way the sun stands, as bright as the light about | nearest and middle level |
| 5.6 | Lids | Blinks at moments of their own (2 to 4 s apart, varying by more than a second), down in 0.05 s and up in 0.10 s, a double blink now and then | everyone |
| 5.7 | Mouths | A spoken line becomes a track of mouth shapes from its letters: closed on m, b, p; open on a; forward on o, w; wide on e; shut at commas and full stops. With the neural voice the jaw also follows the real loudness | townsfolk and the played character |
| 5.8 | Hair at the middle distance | The cards' streaks have soft edges, finer strands cut in, and strand-to-strand colour, so a head does not read as a helmet. The nearest heads were already drawn strand by strand | middle level |
| 5.9 | Limit | Seam and fold measures exist only at the mesh's points, so on coarse cloth they follow the triangles a little; kept narrow and faint for that reason |

## 6.0 Cost

| # | Measure | `main` | This branch | Change |
| --- | --- | --- | --- | --- |
| 6.1 | Draw calls, 1 person close / 20 people / 60 people (High) | 9 / 10 / 16 | 9 / 10 / 16 | none |
| 6.2 | Triangles, same | 128,888 / 174,527 / 301,853 | 128,888 / 174,527 / 301,889 | none |
| 6.3 | Script time per frame, same | 0.20 / 0.25 / 0.92 ms | 0.20 / 0.23 / 1.05 ms | within the run-to-run spread |
| 6.4 | Drawing time, one person filling the picture from 0.9 m | 144.0 ms | 155.8 ms | **+8.2 %** |
| 6.5 | Drawing time, five people 3-5 m away | 239.4 ms | 247.6 ms | +3.4 % |
| 6.6 | Drawing time, twenty people 15-40 m away | 87.6 ms | 87.4 ms | **-0.2 %** |
| 6.7 | Drawing time, sixty people 15-90 m away | 92.6 ms | 93.9 ms | +1.4 % (inside the noise) |
| 6.8 | Graphics memory | - | about +2 MB (face directions) + 0.1 MB (where-on-the-head measure) | |
| 6.9 | Full single-file page | 125.32 MB | 125.47 MB | **+0.15 MB** (limit about 6 MB) |

Drawing times are on software drawing (no graphics chip here): compare the columns, not the size of the numbers. Test: `web/test/people_close.mjs <html> <base html>`.

## 7.0 Voices

### 7.1 What was evaluated

| # | Candidate | Licence | Size | Short line made in | Words a machine got wrong | Voices | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 7.1.1 | **KittenTTS 2 Nano (8-bit)** | Apache-2.0 | 17.4 MB + 2.6 MB voices | 0.50-0.56 s | 1.7 % over 304 clips | 10, mixable | **Chosen** |
| 7.1.2 | KittenTTS 2 Nano (4-bit) | Apache-2.0 | 8.8 MB | 0.47-0.55 s | 4.3 % (8 lines) | 10 | Smaller, no faster; kept as an option of the fetch tool |
| 7.1.3 | KittenTTS 2 Pico | Apache-2.0 | 8.0 MB | 0.22-0.23 s | 4.4 % | 4, all older | Fast, but too few voices and none young |
| 7.1.4 | Kokoro-82M | Apache-2.0 | 86 MB | 1.8 s | - | - | Over 60 MB and slower than speech |
| 7.1.5 | Piper `en_US-libritts_r-medium` | data CC-BY-4.0, but its card says it was fine-tuned from the "lessac" voice | 78.6 MB | 0.16-0.19 s | 5.6 % | 904 | Rejected on the licence of its ancestor `(Needs Discussion)` |
| 7.1.6 | Piper `en_GB-vctk-medium` | CC-BY-4.0 | 77 MB | 0.25-0.37 s | 21.8 % | 109 | British model; not intelligible without eSpeak |
| 7.1.7 | Piper `en_US-libritts-high` | CC-BY-4.0 | 137 MB | 1.8-2.0 s | - | 904 | Too big, too slow |
| 7.1.8 | Supertonic, Pocket TTS, MeloTTS, Matcha-TTS, Piper arctic / l2arctic | OpenRAIL; 1.3 GB; 208 MB; one voice and too big; unlicensed or non-commercial voices | - | - | - | - | Ruled out without a timing run |

"Words wrong" is from a small speech recogniser used as a measuring tool only (not shipped). **Nobody listened**: it says the speech is clear, not that it is pleasant.

### 7.2 What was built

| # | Part | What it does |
| --- | --- | --- |
| 7.2.1 | Engine and worker (`web/src/audio/neuralvoice/`) | Runs the model in a worker on ONNX Runtime Web (MIT), never on the game's thread; keeps made lines (32 MB in memory, 48 MB between starts); falls back silently to the present voices on any failure, or after three lines in a row that took longer to make than they last |
| 7.2.2 | Text front end | A pronunciation dictionary (250,104 words) and rules written in the game; no eSpeak, no GPL |
| 7.2.3 | Voices by person | Chosen from the speaker's key (always the same voice), sex, age and city: 54 to 74 street voices per city from ten base voices, their mixes, three speeds and four small pitch shifts; fixed, clearly different voices for the played four |
| 7.2.4 | City accents by rule | New York: no "r" after a vowel for about half the speakers; Atlanta: "pen" as "pin", "-ing" as "-in'", slower; Los Angeles and Las Vegas: "caught" as "cot"; Miami: none. Light touches, not recorded regional voices |
| 7.2.5 | Where it runs | Where the `voices/` folder is beside the page: the desktop app (Full and HD) and a page served over http. A Full page opened as a file, Light and Mini keep the present voices |
| 7.2.6 | Settings | Sound: "Natural voices" On / Off |
| 7.2.7 | Lips | `speech.mouthAt(who)` gives the real loudness of a neural line 50 times a second; the figures' jaws follow it |

### 7.3 Speed (this machine, one WebAssembly thread)

| # | Case | First sound after the line is asked for |
| --- | --- | --- |
| 7.3.1 | A line made before (memory / after a restart) | 25-33 ms / 34-41 ms; 49-127 ms in the real game |
| 7.3.2 | A short line never said before | **576-778 ms** (target 300 ms: not met) |
| 7.3.3 | What the game does about it | The played character's fixed remarks are made ahead in the background; a new street line waits at most 0.3 s past its turn, then the present voice says it and the neural version is kept for next time |
| 7.3.4 | Start of the neural voices | 3.3-4.8 s after play begins; the game does not wait |

### 7.4 Size and licences

| # | What | Version / source | Licence | Size |
| --- | --- | --- | --- | --- |
| 7.4.1 | KittenTTS 2 Nano model, voices, symbol table | huggingface.co/KittenML/kitten-tts-2-nano, revision 0843ae6 | Apache-2.0 | 17.4 + 2.6 MB |
| 7.4.2 | CMUdict in the model's alphabet | same repository | Apache-2.0 (CMUdict: BSD-2-Clause) | in 7.4.4 |
| 7.4.3 | misaki US dictionaries and rules (ported to JavaScript) | misaki 0.9.4, github.com/hexgrad/misaki | Apache-2.0 | in 7.4.4 |
| 7.4.4 | The dictionary as shipped | made by `web/tools/voices/fetch_voices.mjs` | as above | 6.9 MB |
| 7.4.5 | ONNX Runtime Web | 1.31.1, npm | MIT | 14.9 MB |
| 7.4.6 | **Total beside the page / in the app** | | | **41.9 MB (23.1 MB zipped); limit 60 MB** |
| 7.4.7 | In git | code, tools, tests, licence texts, a reduced dictionary (0.26 MB); the model files are downloaded by the tool with SHA-256 checks | | nothing over 1 MB |

Licence notes: the MIT text kept for ONNX Runtime was typed from the standard wording because the upstream file could not be downloaded here; replace it with the upstream file `(Needs Discussion)`. The model card states Apache-2.0 but does not state its training data `(Needs Discussion)`.

## 8.0 Street life

Pictures: `web/test/shots/r22/people/street_<kind>.jpg`.

### 8.1 The scenes

| # | Kind | What is seen | When and where |
| --- | --- | --- | --- |
| 8.1.1 | Performers | A guitarist, bucket drummer, dancers, juggler or living statue (which: by city), a tip hat, a crowd that claps and films; passers-by stop, watchers move on | 11:00-23:30, dry; centre, beach, old town |
| 8.1.2 | Film shoot | Camera on a tripod and operator, boom, two actors, director in a chair, lights (lit at night), crew holding people back, cones, onlookers; takes and pauses | 07:00-23:00 |
| 8.1.3 | Tourists | Some pose, one takes the picture; a few pictures, then they walk on | 08:00-21:30, dry |
| 8.1.4 | Protest | Six to eleven people with placards, one with a megaphone | 10:00-19:00; centre |
| 8.1.5 | Food cart queue | A cart in the city's colours, its seller, a queue: the first is served and leaves, the rest step up, passers-by join | breakfast, lunch, evening |
| 8.1.6 | Wedding party | A couple under an arch of flowers, a photographer, guests who clap, cheer and throw confetti | 11:00-18:30, dry |
| 8.1.7 | Bus stop | A stop with a bench; people wait, look up the road, give up, others come | 05:30-24:00, any weather |
| 8.1.8 | Hailing a cab | Someone at the kerb with an arm out (twice as likely in rain) | most of the day |
| 8.1.9 | Scaffolding | Scaffolding against a real wall, workers on the ground and on the deck, cones, barriers, a ladder | 07:00-17:30 |
| 8.1.10 | Street argument | Two people having it out, a few who watch; it ends when the player steps in | any time, rare |
| 8.1.11 | Joggers | One to three, at a run | early morning, evening |
| 8.1.12 | Dog walkers | The game's own dogs on leads | 06:00-22:00 |

### 8.2 Each city's flavour

| City | More of | Performers | Cart |
| --- | --- | --- | --- |
| Miami | performers, tourists, joggers | dancers, drums, guitar | green and yellow |
| New York | cab hailing (x3), scaffolding (x2.2), protests, queues | bucket drums, guitar, statue | blue and yellow |
| Atlanta | film shoots (x2.2), weddings, joggers | guitar, dancers | peach |
| Los Angeles | film shoots (x3, bigger crews), tourists, joggers, dogs | living statue, guitar, juggler | red and teal |
| Las Vegas | wedding parties (x3.5, sometimes a groom in white), tourists, performers | living statue, juggler, dancers | pink |

### 8.3 Business rules

| # | Rule |
| --- | --- |
| 8.3.1 | About one long pavement in five is a "site", chosen by a hash of the street piece's number: the same corners every time, no coordinate anywhere |
| 8.3.2 | What a site shows is chosen when the player comes within 135 m, by kind of district, city, hour and rain; a scene is dropped beyond 195 m |
| 8.3.3 | At most 1 scene at once on Low, 2 on Medium, 3 on High and Ultra; never two of a kind; none started during a mission or a heist; none in the Mini edition |
| 8.3.4 | Everyone stands on the pavement at least 0.3 m in from the kerb or on level open ground beyond it; a place inside a wall or on a slope is left empty |
| 8.3.5 | Scene people are ordinary townsfolk: counted in the townsfolk's own number, they look at the player, speak when bumped, duck or run from shots and crashes, dodge cars, fall when hit. Whoever runs does not come back; a scene whose main person has gone breaks up |
| 8.3.6 | When the player walks up, someone says a line of the scene (36 new lines) |

### 8.4 Error handling

| # | Situation | What happens |
| --- | --- | --- |
| 8.4.1 | No wall within reach for scaffolding, or too few free places | The scene is not made; the site rests for a minute |
| 8.4.2 | The townsfolk's slots are full | The scene is made with fewer people, or not at all |
| 8.4.3 | A worker on the deck runs | They drop to the ground over a fraction of a second, not in one frame |
| 8.4.4 | No furniture material (an edition without interiors) | Scenes run without props |
| 8.4.5 | Neural voice files missing, a failure, or too slow | The present voices speak; no error is shown |

## 9.0 Test results

Run as `NH_HTML=<built file> node web/test/<test>.mjs`, one browser at a time, on software drawing.

| # | Test | Build | Result | Numbers |
| --- | --- | --- | --- | --- |
| 9.1 | `faces.mjs` (new): words, twenty, street, blink, lips | Full | **passed** | 33 features; 16 descriptions, each its own; 363 points on the front of each head; nearest two of twenty 1.46 mm apart, mean 10.95 mm; New York loaded twice: identical; Miami's four identical to the fixture of `main`; six face directions move 410-1,530 points by up to 4.7-9.8 mm; 3-4 blinks in 10 s, spread 1.3-1.7 s, down 0.05 s, up 0.10 s; lips closed on m (0.02), open on a (0.78) |
| 9.2 | The same test's `twenty` part on the build of `main` | Full of `main` | **fails there, as it should** | Booker Halloran / Otis Greer 0.26 mm apart; four city characters within 0.9 mm of the Miami face they took over |
| 9.3 | `streetlife.mjs` (new): kinds, react, rules, far, auto | lite, Miami | **passed** | 7,531 sites of 37,468 pavements; every kind made; nobody on the carriageway or in a wall; at a shot everyone runs or ducks and the scene breaks up; deck workers reach the ground; far away 0.03 microseconds a frame; 14 scenes started by themselves on a walk |
| 9.4 | `streetlife.mjs` kinds, react, rules | lite, New York and Las Vegas | **passed** | 4,142 and 870 sites; at 15:00 New York has 869 cab-hailing and 503 scaffolding sites, Las Vegas 57 wedding sites of 870 |
| 9.5 | `streetlife.mjs shots` | Full, Miami | **passed** | pictures `street_<kind>.jpg` |
| 9.6 | `people_close.mjs` (new) against `main` | Full | **passed** | 6.4-6.7 |
| 9.7 | `people_perf.mjs` | Full | **passed** | 6.1-6.3 |
| 9.8 | `neuralvoice.mjs` (new) | lite + voice files | **passed** | a new street line: first sound after 544 ms (present voice); made ahead 26 ms; after a reload 25 ms; 9 pieces made in 44 % of their length |
| 9.9 | `voices.test.mjs` | node | **passed** | |
| 9.10 | `dialogue.mjs` | lite | **passed** | 76 checks, 0 problems |
| 9.11 | `anim.mjs` | Full | **passed** | exit, get in, steal, traffic, walk |
| 9.12 | `boot.mjs` | lite, Full, Light, Mini | **passed** | title screen in 23.5 / 35.1 / 28.2 / 11.8 s |
| 9.13 | `city_boot.mjs` | lite; New York, Atlanta, Los Angeles, Las Vegas | **passed** | all four start and play |
| 9.14 | `cities.test.mjs` | node | **passed** | 4 cities |
| 9.15 | `gl_limits.mjs` | Full; Miami, New York, Las Vegas | GL_LIMITS_RESULT | no people shader gained a texture; the most textures read by one shader: 11 of 16 |
| 9.16 | `peopledev.mjs` | Full | used throughout for the close-up pictures | |

Two things found by the tests and fixed: (a) a page served over http without the voice files asked for them and the browser logged a "not found" error, which failed `gl_limits.mjs`: a page built without the files no longer asks, and that test's little server now serves the files beside the page; (b) on one New York pavement a building stands on the pavement, so no scene could be placed there: the test's "make a scene here" now tries the next pavements, and joggers and dog walkers are not started on a blocked pavement.

## 10.0 Functions of `game/people.js` touched (for the session removing per-frame allocations)

| # | Function | Change |
| --- | --- | --- |
| 10.1 | `speak` | A fourth argument, the text; fills the figure's lip track (one 288-number array per figure, made the first time that figure speaks, filled again after) |
| 10.2 | `speakPlayer`, `loudNow` | New, small |
| 10.3 | `updatePlayer`, `updatePeds` | One line each after `an.update`: the mouth from the lip track while a line lasts. In `updatePeds` one more branch for where a scene's people look |
| 10.4 | `idleHabit`, `idleBody` | One line each: someone in a scene plays the scene's clip |
| 10.5 | `ai/peds.js` | One field, `scene`, added to the single shape of a person (in the literal, as that file asks) |
| 10.6 | `figure.js` `draw`, `bones`, `setLook` | Blink timing, finger joints, the person's own number: arithmetic only |

## 11.0 Open questions

| # | Question | Flag |
| --- | --- | --- |
| 11.1 | First words within 300 ms for a brand-new line: not met on one thread. Options: four threads (measured 272-313 ms, but needs "cross-origin isolation" on the page, which may stop the YouTube / Spotify / SoundCloud players); the Pico model (215-234 ms, four older voices only); or accept the present voice for a first hearing | (Needs Discussion) |
| 11.2 | Nobody has listened to the voices, their level against engines and music, or the accents | (Needs Discussion) |
| 11.3 | Piper's 904-voice model was the fastest and was rejected only for its ancestor's licence, which was not confirmed on the ancestor's own card | (Needs Discussion) |
| 11.4 | A street person's first new line may be said by the present voice and their next by the neural one: two voices for one person on two occasions | (Needs Discussion) |
| 11.5 | The desktop `.exe` was not built here: the voices' packaging in `desktop/build-app.mjs` and `main.js` was checked only in a stand-in Electron run. WebGPU / NPU are not used for voices (their runtime is about twice the size; nothing to measure on here) | (Needs Discussion) |
| 11.6 | `play/` Light and Mini files were not rebuilt on this branch (several sessions would collide on them); they boot when built from this branch (9.0) | (Needs Discussion) |
| 11.7 | The face of an ordinary person changes slightly at about 10 m as the nearest level takes over (4.5) | (Needs Discussion) |
| 11.8 | Street scenes do not offer things to do (tipping, joining a queue); the existing buskers and food trucks of the side activities are separate places | (Needs Discussion) |
| 11.9 | Pictures were made on software drawing at reduced resolution; the close-up detail should be looked at on a real graphics card | (Needs Discussion) |

## 12.0 Files

| # | File | Change |
| --- | --- | --- |
| 12.1 | `web/src/game/facedesc.js`, `lipsync.js`, `streetlife.js` | new |
| 12.2 | `web/src/game/humans.js`, `figure.js`, `hair.js`, `people.js`, `citycast.js`, `humanroster.js`, `studio.js`, `game.js`, `voicelines.js`, `dialogue_npc.js`, `web/src/ai/peds.js` | changed |
| 12.3 | `web/src/data/cities/newyork.js`, `atlanta.js`, `losangeles.js`, `lasvegas.js`; `web/src/world/cities/losangeles/people.js`, `lasvegas/people.js` | faces; Los Angeles's four on `person` |
| 12.4 | `web/src/audio/neuralvoice/*`, `audio/speech.js`, `game/charvoice.js`, `ui/ui.js`, `core/settings.js`, `web/build.mjs`, `desktop/main.js`, `desktop/build-app.mjs`, `web/tools/voices/*`, `web/vendor/voices/*` | voices |
| 12.5 | `web/test/faces.mjs`, `streetlife.mjs`, `people_close.mjs`, `neuralvoice.mjs`, `desktop/test/neuralvoice-smoke.cjs`, `web/test/fixtures/faces_miami_r21.json` | new tests |
| 12.6 | `web/test/shots/r22/people/` | portraits and street pictures |
