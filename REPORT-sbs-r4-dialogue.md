# Report: dialogue, branch `sbs-r4-dialogue`

Plain-language report for the project manager. Nothing was listened to (see 6.0).

## 1.0 What was asked and what was done

| Item | Done |
| --- | --- |
| Audit of every line, with counts | Yes, 2.0 (printed by `web/test/dialogue.mjs`) |
| Repetition measured before and after | Yes, 3.0 |
| New or rewritten lines (target 400) | About 1,340 lines now in the dialogue table and mission scenes (2.0); of these roughly 1,000 are new or rewritten (the old game had 51 townsfolk/police lines, 12 DJ-free job/phone/shop lines and 114 mission lines) |
| Four characters: 15+ situations, 4+ variants, own voice | 19 situations each, 5 to 10 variants each (4.0) |
| Townsfolk and drivers by persona, district, weather, hour, what the player does; no repeats | Yes (`audio/deck.js`, 5.1) |
| Mission dialogue improved, facts unchanged | Yes: 114 lines rewritten in place, 2 added; ids, steps, objectives, saves untouched; `missions.mjs` passes |
| Jobs, encounters, phone texts, shopkeepers, going-out places | Yes (4.0) |
| Delivery: voices, mood, pauses, spelling out numbers, subtitles in step, priority rules, stalled queue | Yes (5.0) |
| Test `web/test/dialogue.mjs` | Yes: 75 checks, node part and browser part |

## 2.0 Audit: every line the game can say

| Source | Lists | Lines |
| --- | --- | --- |
| The four characters (own situations) | 76 | 504 |
| Townsfolk: greetings and reactions | 12 | 222 |
| Drivers | 3 | 30 |
| Police and radio | 6 | 53 |
| Shopkeepers (clothes, barber, tattoo, mask, rich, thanks, gun, hardware, dealer) | 9 | 63 |
| Going-out places (bar, club, gym, bowling, arcade, cinema) | 6 | 38 |
| Jobs and encounters (taxi, paramedic, bus, tow, robbery, chase, dog, fights, drunk, bounty) | 21 | 146 |
| Phone: job texts per giver, tips | 14 | 80 |
| Phone: calls, meetings, receipts | 8 | 55 |
| Mission scenes and outros | 27 missions | 116 |
| Lift conversations (4 lines each) | 8 | 32 |
| Total | | 1,339 |

Before: townsfolk and police 51 lines in 8 lists; the four characters had no remarks at all; taxi 12 lines; call greetings 3 per character (12); meeting exchanges 5; tips 4 templates; shop greetings about 20; lift talk 4 conversations; mission scenes 114 lines. Radio DJ lines are unchanged and out of scope.

## 3.0 Repetition in a scripted 30-minute session

Same events and speakers for both; a repeat is the same line again within five minutes. Old method: random pick, never the same twice in a row. New: deck with window and speaker memory.

| Situation | Lines before | Lines after | Plays | Repeats within 5 min before | after |
| --- | --- | --- | --- | --- | --- |
| Townsfolk greeting | 5 | 69 | 40 | 29 (73 %) | 3 (8 %) |
| Bumped | 6 | 21 | 14 | 2 | 0 |
| Knocked over | 5 | 17 | 7 | 1 | 0 |
| Gunfire | 6 | 17 | 30 | 15 (50 %) | 1 (3 %) |
| Hurt | 4 | 10 | 10 | 2 | 0 |
| Car taken | 5 | 12 | 5 | 0 | 0 |
| Police shout | 9 | 16 | 16 | 2 | 0 |
| Police "lost him" | 3 | 6 | 4 | 0 | 0 |
| Taxi names place / rough / thanks | 5 / 3 / 4 | 10 / 9 / 10 | 8 / 4 / 7 | 0 | 0 |
| Shop greeting / thanks | 3 / 2 | 12 / 8 | 5 / 5 | 0 | 0 |
| Call greeting (Mara) | 3 | 6 | 8 | 2 | 0 |
| Tips | 4 | 16 | 7 | 1 | 0 |
| Meeting exchange | 5 | 16 | 6 | 0 | 0 |
| **All of the above** | | | 176 | **54 (30.7 %)** | **4 (2.3 %)** |
| Played character (Mara), 19 situations | 0 | 5 to 10 each | 106 | n/a | 0 (0.0 %) |

Also: 1,550,000 simulated draws (155 lists, 10,000 each, random speakers and moments) gave zero repeats inside the window and never chose a line that did not fit the moment.

## 4.0 Writing samples

### 4.1 Twelve lines per character
**Mara** (ex-taxi driver; quick, dry, routes and fares)
1. hurt: "Still upright. Barely counts as a bad night."
2. kill: "Meter's stopped."
3. near miss: "Oh, you absolute angel of chaos."
4. crash: "Cab drivers don't crash. We have incidents."
5. chased: "Meter's running. Somebody's paying for this."
6. lost the police: "Park it, walk away, order tea."
7. arrested: "Cuffs. Cabs have nicer seats."
8. rain: "Rain's the only honest weather. Everyone wants a lift."
9. night: "This hour, every light is somebody's last fare."
10. good shot: "Straight through. Don't tell the instructor."
11. landmark: "Look at that. The clock tower. Still not on any good route."
12. idle: "I'd kill for a bacon roll."

**Dez** (crane operator; slow, large, tonnes and lunch)
1. hurt: "That's about a tonne of regret."
2. kill: "I'll sleep on that. Later."
3. near miss: "Hook's on the wrong side, mate."
4. crash: "That's why we do it slow."
5. chased: "Turn left. No, my left."
6. lost the police: "Gone? Good. My knees hated that."
7. arrested: "Go on, then. Mind the wrists, they're old."
8. rain: "Rain stops the crane. Still gets you paid, if you're in the cab."
9. night: "Lamp-lit quay. Like the old days."
10. good shot: "Placed it. Not bad for a crane man."
11. landmark: "The clock tower. Pretty. Wouldn't last a gale."
12. idle: "I miss the view from the cab."

**Lena** (biathlete; clipped, counts)
1. hurt: "Pulse spiked. Control it."
2. kill: "No second shot needed. Good."
3. near miss: "Seven centimetres. I counted."
4. crash: "Lap time gone."
5. chased: "They're two hundred metres back. Make it three."
6. lost the police: "Out of range. Good."
7. arrested: "Name, number, nothing else."
8. rain: "Wet gloves. Worst thing for a trigger."
9. night: "I counted forty-one windows lit. Forty-one people awake."
10. good shot: "Centre. Always centre."
11. landmark: "The clock tower. Eight hundred metres, give or take. Easy, if I was that kind."
12. idle: "I miss the snow. Don't tell anyone."

**Tomas** (locksmith; courteous, wry, doors)
1. hurt: "Another small injury for the collection."
2. kill: "A door that will not open again."
3. near miss: "Mind the pins, driver!"
4. crash: "Never rush a door. Or a corner."
5. chased: "Left at the church, right at the bakery. Trust me."
6. lost the police: "Now we're a rumour."
7. arrested: "Nice cuffs. Sloppy tolerances."
8. rain: "The streets smell like cold iron."
9. night: "Quiet. The best time to be careful."
10. good shot: "Surprised myself. Don't tell anyone."
11. landmark: "Three bolts on the clock tower, I'd say. Rusted."
12. idle: "Remind me to oil that hinge."

### 4.2 Ten lines per kind of NPC
**Townsfolk, greeting** (by hour, place, weather, persona): "Mind the cobbles. They bite." (Old Quarter) · "Nobody told the clouds it was Tuesday." (rain) · "Lunch hour. Everyone's in a mood." · "Smells like diesel and salt. That's home." (docks) · "Hello, dear. Isn't it a day?" (elder) · "Sorry. Meeting. Can't stop." (suit) · "Fourth lap. Don't talk to me." (jogger) · "Is that a costume? Or a statement?" (mask) · "Can't see my own feet in this fog." · "Streets get strange after midnight. Keep walking." (night)

**Townsfolk, reacting**: "Mind the suit! It's rented!" · "My phone! You broke my phone!" · "Don't shoot, I'm just a tourist!" · "This isn't in the guidebook!" · "I'm just a schoolteacher!" (gun on them) · "Take your time. Nobody's chasing you." (car too fast) · "Mind the zebra, mate!" · "Not again. Not again." · "I've got a shift in an hour!" · "My shopping's in the boot!"

**Drivers**: "I just had it valeted!" · "You hit me! You actually hit me!" · "Are you blind?" · "That's a new bumper, you know." · "It's a hire car. They'll kill me." · "Indicators, mate! They're free!" · "There's a lane for that!" · "Madness. Pure madness." · "Patience, pal!" · "It's green, not magic."

**Police**: "Armed suspect! Show me your hands!" · "Drop it! Drop the gun, now!" · "Slow down or we will box you in!" · "That's far enough. Out of the car!" · "He's heading for the alley!" · "Cut him off at the bridge!" · "Code three. All units respond." (radio) · "He's slipped the net. Back to base." (radio) · "Easy. Don't make this worse." · "We've got him. Suspect in custody."

**Shopkeepers**: "The cut is everything. Everything." (designer) · "Three for the price of two, this week only." · "Sit. Don't move. I've got scissors." · "Ink lasts longer than relationships." · "Don't tell me what you want it for." (mask shop) · "Don't point it at the ceiling. Or me." (guns) · "Don't kick the tyres. They're new." · "Locks are two aisles down. Keys are optional." · "You'll have people asking where you got it." · "Walk tall in that."

**Taxi fares**: "Third taxi today. First one that knows the way." · "My dad drove cabs. Said the secret is silence." · "and if you take the long way, I'll know." · "I'm filing a complaint. Several." · "That's my lunch back in my throat." · "Better than the app. Don't tell the app." · "Five stars. Maybe six." · "Take it. And don't expect a rating." · "Rain's not helping. Take it easy on the bends." · "Is it always this busy, or are you a lucky charm?"

**Going-out places**: "Kitchen shuts at ten. Drinks don't." · "Tab's open. Don't make me regret it." · "Hands stamped. In you go." · "Bass will find you." · "Towels are free. Dignity isn't." · "Gutters are free. Dignity's extra." · "Don't kick the machine. It remembers." · "Turn the phone off. I'm serious." · "Popcorn's fresh. Mostly." · "Sit anywhere. Not on the piano."

**Job people**: "Stay with me. Talk to me." (patient) · "You saved my life." · "I've been standing here twenty minutes." (bus) · "The timetable is a work of fiction." · "I'm fine, officer. Only had the two." (drunk) · "He took the till! Somebody stop him!" · "Bless you! Here, take this for your trouble." · "I thought I'd lost Biscuit. I didn't sleep." (dog owner) · "I quit. I quit!" · "Cheers, mate. Drinks on me." (stranded driver)

**Texts** (the giver's own voice): Odile "The back room's quiet tonight. Come and see." · Bram "Don't ask where it's going. Just bring it." · Hester "Eyes only. Don't text back." · Ro "No questions on the boat. Rule number one."

## 5.0 What changed in delivery

### 5.1 Choosing lines
| Before | Now |
| --- | --- |
| Random pick, only never the same line twice in a row | A deck per situation: played cards go to the back, the last plays are barred (window 60 to 70 % of the plain lines, at most 10), each speaker's recent lines are skipped, lines tagged for the persona, district kind, weather, hour or what the player is doing are preferred when they fit |
| Townsfolk had greetings and four reactions | Plus: a car too fast, a gun on them, the police after the player, a taxi, a mask, the weather; drivers hit or cut across; officers on foot, chase calls, the dispatch radio, "busted" |

### 5.2 Saying them
| Item | Now |
| --- | --- |
| Voice choice | Best local voice for the speaker's sex, preferred accent, a natural kind over a robotic one; the named cast take voices in a fixed order, each a different one while the device has enough; the same voice every time. Only voices on the device are used (no network) |
| Mood, age, kind | Calm, angry, scared, hurt, joking, whisper, shout, tired change rate, pitch, volume; elder and young; radio and cop |
| Reading text | "$250" "two hundred fifty dollars", "km/h", "Mr", "10:30", "14th", "1998", "%", "&", "#3", symbols dropped |
| Pauses and long lines | Lines over 80 characters are cut at sentence ends, then commas, each piece its own utterance with a pause (0.14 s comma, 0.34 s full stop); short lines stay whole |
| Subtitles | Appear when each piece starts and go when the voice ends (missions included, through the speech); with no voice or Voices at 0 they last the estimated time; another system's subtitle is not wiped |
| Priority | Story over reactions (police, the character's own remarks, a townsperson's cry) over chatter (greetings, idle remarks, DJ). A higher class cuts a lower one unless that is over 70 % said (then it waits); never the reverse; one queued line per speaker; same words not twice in 20 s |
| Never stalls | A voice that never ends is cancelled and the line goes on; a paused browser is resumed; a piece over 8 s gets pause and resume (the 15 s stop); a stale utterance is cleared first; pausing the game stops all |
| No leaks | Handlers are let go after each utterance; one listener, removed by `dispose()` |
| Ducking, Voices volume | Existing hooks kept (music and radio go down under any line but the DJ's); Voices times Sound times mood times distance sets the volume; Voices at 0 says nothing aloud |
| Performance | Lines are chosen when someone is about to speak; the new scan runs four times a second over a few numbers; no per-frame strings, no shaders |

## 6.0 Not verified, honest limits
| Item | Status |
| --- | --- |
| How anything sounds | **Not heard.** No audio device here. Tests use a stand-in that keeps time like a voice. Which voices a real device offers, whether the mood settings (a whisper is only quiet, low, slow), the pauses and the cut points sound natural were not heard (Needs Discussion: a listening pass on a real laptop) |
| Real speech durations | Estimated from word counts; real voices may be faster or slower, the guard and the subtitle timing follow the real end event |
| Chrome's 15 s stop | Tested with a fake that never ends; not with Chrome |
| Persona of a person | Taken from the roster face (office, builder, student, pensioner...). The lite build's plain figures get a persona by their slot number |
| The 4 characters' situations "hearing another character" | Triggered when they greet each other (E) and when near each other; not on phone calls (the caller speaks, the player does not answer) |
| Landmark remarks | Use nine landmarks from the world's content; names are plain ("the tower") |
| Going-out keepers | Speak on entering a room; no lines yet for individual orders (drinks, tokens) |

## 7.0 Tests on the final commit

| Test | Exit | Note |
| --- | --- | --- |
| `dialogue.mjs` (node and real game, 75 checks) | 0 | |
| `missions.mjs` | 0 | |
| `audio.mjs` | 0 | |
| `music.mjs` | 0 | |
| `reload.mjs` | 0 | |
| `uicheck.mjs` | 0 | |
| `wave3.mjs` | 0 | |
| `glass.mjs` | 0 | |
| `jobs.mjs tow paramedic bus rampage` | 0 | |
| `NH_SMALL=1 NH_NOSHOTS=1 crimes.mjs` | 0 | |
| `straight.test.mjs` | 0 | |
| `phone.mjs` | 1 | Three cab-ride checks fail (the cab drives the player, the ride prompt, the receipt). The same three fail on an unmodified `main` build, so they were failing before this work. The one check that was mine (calling Dez expected the old greeting's words) was fixed in the test and now passes (Needs Discussion: someone should own the cab-ride failures) |

## 8.0 Simplified or left out
- Mission scenes: rewritten in place and kept short; only 2 lines were added, so scenes did not get longer. Heists' own scenes outside `data.js` and `campaign.js` were not touched (there are none in other files).
- A line's mood comes from its situation, not from each line.
- Mission lines over 90 characters (21 of 116) rely on splitting into two subtitle pieces.
- The DJ's lines were not changed.
- Test output files (`web/test/audio/*`, `web/test/shots/`) were committed as the hook asked; they are regenerated by the audio and phone tests and are noise, not changes.
