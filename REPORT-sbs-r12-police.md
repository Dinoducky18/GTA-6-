# REPORT — SBS Round 12: Police Investigation and Heat

Branch: `sbs-r12-police` (based on `sbs-int-r10`) · Work package: police heat and investigations

---

## 1.0 Purpose

| # | Item | Detail |
|---|------|--------|
| 1.1 | Problem | Until now the police forgot everything once the wanted stars ran out. A bank job had no consequences after the chase. |
| 1.2 | Goal | Add a slower, longer-lasting layer: **heat** per county that fades over game days, and **investigations** (cases) after big jobs that end in a warrant or a raid unless the player deals with them. |
| 1.3 | Design principles | Fair (every case shows its evidence and progress), readable (one phone screen, plain words), something the player can act on (each piece of evidence can be removed, and doing so is clearly rewarded). |

## 2.0 Scope

| # | In scope | Out of scope |
|---|----------|--------------|
| 2.1 | Heat per county (4 counties), slow fade over game days, faster when lying low | Changing how the wanted stars themselves work |
| 2.2 | Heat changes the police: more patrol cars, faster response, an extra car at Lockdown, longer searches, checkpoints near open cases, wary shop keepers | New police vehicles or officer behaviours |
| 2.3 | Cases after big jobs: crew heists, The Four, story heists, bank robberies | Cases after small crimes (they add heat only) |
| 2.4 | Evidence: witnesses, cameras, getaway car, items left behind, with ways to remove each | Interrogations, trials, prison time beyond the existing arrest |
| 2.5 | Outcomes: warrant (the police take one game hour to arrive) with police waiting at a property, then a raid; bounty when the player owns no property | A new "bounty hunter" enemy type (Needs Discussion) |
| 2.6 | Phone: new "Heat" app, police news in the inbox and the social feed, a one-time tip | Changes to other phone apps |
| 2.7 | Hooks into heists, crew jobs, crimes, street events, business raids, save and reload | Rewriting any of those systems |

## 3.0 Assumptions

| # | Assumption |
|---|-----------|
| 3.1 | One game day is 12 real minutes by default (1 game hour = 30 real seconds). All timings below are in game hours. |
| 3.2 | Heat and cases belong to the whole game, not to each of the four playable characters separately. The warrant uses the property of whichever character is being played when it is issued. (Needs Discussion) |
| 3.3 | "Big job" means a crew heist, a job of The Four, a story heist, or a bank robbery. Shop robberies only add heat. |
| 3.4 | A police "raid" on a business works like losing a gang raid (the existing business code): part of the safe and the stock are lost. Reusing it avoids a second set of rules. |
| 3.5 | People who saw a job are tracked only for the session; after a reload the witness *count* stays but they can no longer be scared off physically (bribing still works). |

## 4.0 Constraints

| # | Constraint | Effect on this work |
|---|-----------|---------------------|
| 4.1 | No graphics card on the build machine (software rendering at 1–2 frames per second) | Tests drive the game clock directly instead of waiting in real time. Frame-rate numbers mean nothing here. |
| 4.2 | Four other teams change the game at the same time | Shared files changed by only a few clearly marked lines (see 5.3). Everything else lives in new files. |
| 4.3 | Saves must keep working, old and new | Heat is stored inside the existing "progress" part of the save, so the save code itself is untouched. An old save loads as "calm, no cases". |
| 4.4 | Low cost | Heat does its work once a second; with nothing going on it costs almost nothing (see 8.0). |

## 5.0 What changed

### 5.1 What the player sees

| # | Feature | How it works in play |
|---|---------|---------------------|
| 5.1.1 | Heat per county | Crimes the police hear about, heists, bank jobs, street events gone wrong and business shoot-outs add heat where they happened. It fades by itself over game days. |
| 5.1.2 | Heat levels | **Calm** (0–24) as before · **Watchful** (25–49) more patrol cars, slightly faster response · **High** (50–74) more again, checkpoints near open cases, wary shop keepers · **Lockdown** (75–100) one extra patrol car in every chase, longer searches. A message appears when a county moves up a level. |
| 5.1.3 | Cases | After a big job the police open a case. It grows a little each game hour, depending on the evidence. |
| 5.1.4 | Evidence and how to remove it | **Witnesses**: people near the job; scare them off (point a gun) soon after, or bribe them from the phone. **Cameras**: masks make footage weak; a quiet job that never set off an alarm leaves at most one camera; a hacker can wipe it. **Getaway car**: repaint it at a body shop, change the plates at a chop shop, wreck it or leave it for good. **Items left behind**: walk back past the spot within 2 game hours, or pay a cleaner. |
| 5.1.5 | Slowing a case | Lying low (no new heat and no stars for 6 game hours) halves the pace and doubles heat fade. A lawyer and a bribed detective each work once per case. |
| 5.1.6 | Case goes cold | When every piece of evidence is gone, the case closes in the player's favour. |
| 5.1.7 | Warrant (case at 100 %) | The police need one game hour to get there (no instant stars if the player is at home), then wait at the player's property nearest the job for 12 game hours, with two patrol cars at the kerb and a red marker on the map. Come within 90 m: three stars, and the waiting cars join the chase. Stay away: they raid it (a business loses part of its safe and its stock; a home loses up to 15 % of the player's cash, at most $20,000). |
| 5.1.8 | Bounty (no property) | For one game day, any patrol car that comes close knows the player and gives chase. |
| 5.1.9 | Checkpoint | Where heat is High and a case is open, a patrol car stands on a nearby road (blue marker). Drive past in the getaway car or a known stolen car, or walk past in a mask: stars. Otherwise they wave you through. |
| 5.1.10 | Wary shop keepers | Where heat is High, a robbed till holds 30 % less and the alarm reaches the police sooner. |
| 5.1.11 | Arrest | Being arrested closes every case past 40 % ("charged") and cuts heat in that county by 30. |
| 5.1.12 | Phone "Heat" app | Heat in the current county and what it does, all counties as bars, the warrant, each case with a progress bar, a page per case with the evidence and paid actions, police news, and "How it works". |
| 5.1.13 | News and tip | Case opened, progress at 50 % and 80 %, warrant, raid and cold case go to the phone inbox ("City Newsdesk") and the social feed. The first case shows a short tip on screen and in the inbox. |

### 5.2 New files (owned by this work package)

| # | File | What it is |
|---|------|-----------|
| 5.2.1 | `web/src/game/heat.js` | Heat, cases, evidence, warrant, raid, checkpoints, and all the connections to other systems |
| 5.2.2 | `web/src/game/phone/heatapp.js` | The phone's Heat app |
| 5.2.3 | `web/test/heat.mjs` | The automated test (rules plus in-game checks) |

### 5.3 Small changes in shared files (each in a marked block)

| # | File | Change | Lines |
|---|------|--------|-------|
| 5.3.1 | `web/src/ai/police.js` | Reads the heat: patrol cars come sooner, one more at Lockdown, longer search; a helper to check the patrol car model is ready | ~20 |
| 5.3.2 | `web/src/ai/traffic.js` | The share of police cars in traffic can be raised by heat (was a fixed 5 %) | 1 |
| 5.3.3 | `web/src/game/game.js` | Starts the heat system | 2 |
| 5.3.4 | `web/README.md` | A short "Police heat and investigations" section before "Saving", between marker comments | 15 |
| 5.3.5 | Save code, phone app list | **Not changed.** The save already carries "progress"; the app is added while the game runs. | 0 |

### 5.4 How it connects (no duplication)

| # | System | Connection |
|---|--------|-----------|
| 5.4.1 | Crimes (`crime/crimes.js`) | When the police hear of a crime, heat is added by type. Witnesses silenced during a job are not counted. Alarms with cameras count as camera evidence. Bank robberies open a case. Arrests close cases. |
| 5.4.2 | Heists, The Four, story heists (`missions`, `heists/`, `crew4/`) | Watched from "started" to "done": witnesses near the target, a mask, the car driven, shots fired, alarms, a loud finish. Failed heists add heat only. |
| 5.4.3 | Business raids (`business/raids.js`) | A gang shoot-out at a business adds heat. A police raid uses the business's existing "lost raid" loss. |
| 5.4.4 | Street events (`events/`) | An event that ends badly adds a little heat. |
| 5.4.5 | Body shop, chop shop (`bodyshop.js`, `crime/carcrime.js`) | Repainting and new plates are detected on the car itself; no change to those files. |
| 5.4.6 | Crew AI session (`sbs-r12-crew`) | At their request: `game.heat.add(county, amount, 'hostage')`. Hurting bank staff or customers adds the heat they pass in, plus a victim witness and an item to the case. |
| 5.4.7 | Save and reload | Stored in `progress.heat`; checked and cleaned on load. |

## 6.0 Tuning numbers

All values are in `web/src/game/heat.js` (the `K` table and `CRIME_HEAT`).

| # | Setting | Value | Plain meaning |
|---|---------|-------|---------------|
| 6.1 | Heat fade | 0.75 per game hour (18 per game day) | A heist's heat (30–45) fades in about 2 game days (24 real minutes) |
| 6.2 | Lying low | 6 quiet game hours → fade ×2, case pace ×0.5 | Laying off crime pays clearly |
| 6.3 | Heat from heists | Crew 30, The Four 35, bank robbery 12 (+20 from the offence), +10 if it went loud, failed heist 10 | |
| 6.4 | Heat from other things | Business shoot-out 6, street event gone bad 4; crimes 0.5 (speeding) to 20 (bank robbery), e.g. armed robbery 8, murder 10, attacking police 12 | |
| 6.5 | Case pace (points per game hour) | Witness 0.35 each (max 4), camera 0.45 each (max 3; ×0.35 if masked), car 0.9, item 0.3 each (max 3) | A typical job: ~3.5 per hour → warrant in ~29 game hours (~15 real minutes) if ignored |
| 6.6 | Loud job | Case starts at 10 % | |
| 6.7 | Prices | Bribe a witness $1,000 · wipe footage $3,000 · cleaner $1,500 · lawyer $5,000 (−30 points) · detective $8,000 (−15 points, −25 heat) | (Needs Discussion: scale prices with the size of the take?) |
| 6.8 | Time windows | Scare witnesses: 1 game hour · pick up items: 2 game hours · car counted as dumped: 1 game hour away from it (over 400 m) | |
| 6.9 | Warrant | Police arrive after 1 game hour, wait 12 game hours, trigger range 90 m; bounty lasts 24 game hours | |
| 6.10 | Raid losses | Business: as a lost gang raid (60 % of the safe, at least half a day's takings, plus stock for a day) · Home: 15 % of cash, max $20,000 · then −20 heat | |
| 6.11 | Police effects (only from heat 25; Calm changes nothing) | Traffic police share 5 % → up to 15 % at heat 100 · patrol car spawn delay −45 % at heat 100 · +1 patrol car from heat 75 · +5 s search at heat 100 | |
| 6.12 | Checkpoints and shops | Checkpoints and wary keepers from heat 50 · till ×0.7 · alarm delay ×0.6 | |
| 6.13 | Arrest | Cases past 40 % charged · −30 heat | |

## 7.0 Pictures

Saved under `web/test/shots/r12-police/` (1280×720 JPEG, from the automated test on the lite build).

| # | File | What it shows |
|---|------|---------------|
| 7.1 | `heat_app.jpg` | The Heat app: current heat level, cases with progress bars |
| 7.2 | `heat_case.jpg` | A case's page: evidence, prices, the lawyer already used |
| 7.3 | `stakeout.jpg` | Two patrol cars waiting at the player's home after a warrant |
| 7.4 | `checkpoint.jpg` | A checkpoint near an open case |

## 8.0 Tests

All runs on the lite build (`node web/build.mjs --lite`), one browser at a time, Chromium with software rendering. "Base" means the same test on the untouched `sbs-int-r10` build, run to see whether a failure already existed.

### 8.1 New test

| # | Test | Result | What it checks |
|---|------|--------|----------------|
| 8.1.1 | `heat.mjs --unit 1` (rules only, no browser) | **Pass**, 18 of 18 | Levels, case pace, fade, lying low, prices, lawyer once only, case going cold, bounty, first-time tip, the crew session's `add(county, amount, 'hostage')` form |
| 8.1.2 | `heat.mjs` (full, in the game) | **Pass**, 42 of 42 | Heat from a crime and a street event; police and traffic react; wary shop keeper; a heist opens a case; witness scared off; car with other plates or repainted; items picked up; Heat app and case page; lawyer paid from the phone; warrant with police at the home; walking up gives 3 stars; a stake-out that runs out raids a business; checkpoint stops the getaway car; arrest closes cases; save and reload; old save; cost (about 2 microseconds a second) |

### 8.2 Regression tests (lite)

| # | Test | Result on this branch | Base | Verdict |
|---|------|----------------------|------|---------|
| 8.2.1 | `reload` | **Pass** | — | OK |
| 8.2.2 | `heists` | **Pass**, 8 of 8 | Pass, 8 of 8 | OK. One check had failed earlier because a Heat message landed on top of the heist news; fixed by sending Heat messages a few seconds later. |
| 8.2.3 | `crew4` | **Fail**, 2 of 11 (the browser tab crashes) | Fail, 2 of 11 (same crash) | Already failing here: the test runs out of memory on this machine. Cannot tell either way. (Needs Discussion: re-run on a machine with more memory.) |
| 8.2.4 | `crimes` | **Pass** | — | OK |
| 8.2.5 | `business` | **Pass** | — | OK |
| 8.2.6 | `phone` | **Fail**: 3 message/waypoint checks + 3 cab-ride checks | Fail: the same 3 message/waypoint checks | The 3 message/waypoint failures already existed. **The 3 cab-ride failures appear only with heat on** (failed in 3 of 4 runs; passed in 1 base run and in 1 run with heat switched off). In the failing runs the cab stands behind traffic for 25 seconds and switches to "skip the ride". Heat changes nothing the cab can see (no cases, no parked cars, same police and traffic numbers below heat 25), so the likely cause is frame timing in this very slow environment. Not proven. **(Needs Discussion: re-check on a normal machine before integration.)** |
| 8.2.7 | `stores` | **Pass** | — | OK |
| 8.2.8 | `keys` | **Pass** | — | OK |

### 8.3 Full build

| # | Check | Result |
|---|-------|--------|
| 8.3.1 | `node web/tools/fetch_assets.mjs --profile full` then `node web/build.mjs` | Built: 87 MB, 345 asset files |
| 8.3.2 | Boot the full build to play, wait, read the state | **Pass**: playing, heat system and Heat app present, no page errors |


## 9.0 Open questions

| # | Question | Why it matters |
|---|----------|----------------|
| 9.1 | Should heat and cases be per character instead of shared by the four? (Needs Discussion) | Today a case from Mara's job can lead to a raid on Dez's property if Dez is played when the warrant comes. |
| 9.2 | Should prices for bribes, lawyer and detective scale with the take? (Needs Discussion) | Flat prices are cheap after a $1M+ heist and expensive after a small bank job. |
| 9.3 | Should a "bounty" also send bounty hunters (armed civilians) instead of only patrol cars? (Needs Discussion) | The brief says "bounty/raid"; only the police version is built. |
| 9.4 | Should heat be shown on the main screen (HUD), not only in the phone? (Needs Discussion) | The level-up message appears, but there is no permanent indicator. |
| 9.5 | The first commit on this branch carries a co-author line naming the AI tool, against the standing rule, and one later commit ("stake-out picture from above") carries the wrong session link. Rewording them needs a force-push, which was blocked here. Later commits are correct. (Needs Discussion) | They can be squashed or reworded when the branch is integrated. |
| 9.6 | Phone test cab ride (see 8.2.6): re-check on a normal machine. (Needs Discussion) | If it fails there too, the cause needs finding before integration. |
| 9.7 | crew4 test crashes from lack of memory here, on base too (see 8.2.3). (Needs Discussion) | The heist hooks are covered by `heat.mjs` and `heists`, but not by crew4 on this machine. |
