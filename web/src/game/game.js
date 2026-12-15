// The game: states (title, playing, paused, garage), the frame loop with a fixed 120 Hz
// physics step and interpolation, the player in and out of vehicles, and the systems
// that make Port Meridian live.

import { Blobs } from './blobs.js';     // (round 16)
import { potatoTick } from '../render/potato.js';
import { POTATO } from '../core/edition.js';
import * as THREE from 'three';
import { installMiami } from '../data/miami_apply.js';     // the city is Miami: the names in every text (data/miami.js); first, before the texts are read
import { qualityOf, saveSettings, saveGame, loadGame, hasSave, storageErrorText, QUALITY, listSaves, importSave } from '../core/settings.js';
import { SavesScreen } from '../ui/saves.js';
import { GuideScreen } from '../ui/guide.js';
import { clamp, wrapAngle } from '../core/rng.js';
import { ROAD_BY_ID } from '../world/plan.js';
import { Car, flushDents } from '../vehicles/car.js';
import { SPECS } from '../vehicles/carmodels.js';      // (round 30: load() reads it for a saved car; it was used without being imported)
import { pumpCrumples } from '../vehicles/crumple.js';
import { START_CASH, ECON_YEAR, migrateMoney } from './prices.js';     // (round 31: 2026 prices; starting cash by character)
const NEAR_WANT = { whole: false, urgent: true };
import { CameraRig } from './camera.js';
import { Player } from './player.js';
import { Debris } from './debris.js';
import { collideVehicles, warmCrashCode, readyParked, takeStandby } from './collide.js';
import { RoadNet } from '../ai/roadnet.js';
import { Traffic } from '../ai/traffic.js';
import { AiDirector } from '../ai/director.js';      // ROUND 20 (AI): the AI's worker, grids, sight lines and the police's plan
import { Peds } from '../ai/peds.js';
import { Police } from '../ai/police.js';
import { Officers } from '../ai/officers.js';
import { Parked } from '../ai/parked.js';
import { Activities } from './activities.js';
import { Garage } from './garage.js';
import { Fleet } from './fleet.js';
import { GameAudio } from '../audio/audio.js';
import { Perf } from '../core/perf.js';
import { Pacing } from '../render/pacing.js';
import { knobsAt, floorSettings, STEPS as FLOOR_STEPS, QUICK_FAIL } from '../core/floor.js';
import { DynRes, dynResFrame } from '../core/dynres.js';      // (round 20) dynamic resolution
import { aiFrame } from '../assets/aiupscale/index.js';      // (round 22) the AI texture step asks every frame whether it may work
import { FrameGraph } from '../ui/framegraph.js';             // (round 20) the frame-time graph (F3)
import { setLodQuality } from '../world/lod.js';      // round 9 (sbs-r9-lod)
import { hitchCause, floorLine } from '../core/hitchcause.js';
import { softbodyFrame, softbodyWarm } from '../physics/softbody_game.js';   // SOFT-BODY HOOK (optional)
import { installCrashFx } from './crashfx.js';        // what a crash shows and how it feels
import { installPeople } from './people.js';
import { Weapons } from './weapons.js';
import { Loadout } from './loadout.js';
import { GunShop } from './gunshop.js';
import { BodyShop } from './bodyshop.js';
import { Workshop } from './workshop.js';
import { prewarmCars } from '../vehicles/carinst.js';
import { prebuild, prewake } from '../vehicles/carprebuild.js';
import { Range } from './range.js';
import { installBuildings } from './buildings.js';      // walk-in buildings, shops and destruction
import { installVenues } from './venues.js';            // bars, clubs, gyms, bowling alleys, arcades and cinemas as rooms
import { installWeather } from './weather/wxgame.js';
import { installCrimes } from '../crime/crimes.js';
import { installRoster, CAST } from './roster.js';
import { installGlass } from './glass.js';
import { installDeaths } from './deaths.js';
import { installRagdolls } from './ragdollhooks.js';
import { installReloads } from './reloads.js';
import { Nav } from './nav.js';
import { installAnimals } from '../world/animals/animals.js';      // ANIMALS HOOK
import { installHunting } from './hunting.js';
import { installMissions } from './missions/missions.js';
import { installVoiceLines } from './voicelines.js';
import { installPhone } from './phone.js';
import { installPhotoMode } from './photomode.js';     // PHOTO MODE (round 12, game/photomode.js)
import { installHeists } from './heists/index.js';
import { installFour } from './crew4/index.js';
import { installBanks } from '../world/interiors/banks.js';
import { installProperty } from './property.js';
import { installJobs } from './jobs.js';
import { installEverglades } from './everglades/index.js';
import { installAirSea } from './airsea/index.js';      // sbs-hd-vehicles: helicopters, planes and boats in play (not in Mini)     // the swamp in play: airboats, wading, its animals and things to do
import { installSkills } from './skills.js';         // skills that grow with use (skills.js)
import { installBody } from './body.js';             // (round 30) the body: beard, hair, dirt, muscle, fat, fitness ... (body.js)
import { installStreetLife } from './streetlife.js';   // (round 22) scenes of ordinary life on the pavements (streetlife.js)
import { installSideLife } from './sidelife.js';     // beach, street life, odd jobs, off-road park, raceway (sidelife.js)
import { installHeat } from './heat.js';   // SBS r12 POLICE HEAT: heat per county, investigations, warrants (heat.js)
import { installStreetEvents } from './events/index.js';   // SBS r11 street events: random events round the player, reputation (events/)
import { installStyle } from './style.js';
import { installClothLogos } from './clothlogos.js';
import { installPadUi } from '../ui/padui.js';      // ROUND 12 CONTROLLER      // ROUND 12 LOGOS: brand logos on worn clothes       // clothes shops, barbers, tattoo parlours; what the four own and wear
import { installMapPlaces } from './mapplaces.js';
import { installHDSites } from './hdsites.js';   // (HD map) markers and hooks for the new land's things to do (hdsites.js; HD only)   // round 14: hospitals and police stations on the maps (mapplaces.js)
import { installStores } from './stores.js';
import { installShopping } from './shop/shopping.js';      // (round 30) buying with your hands: doors, shelves, the till, eating (shop/)     // the real stores: Walmart, Target, Publix, Best Buy ... (stores.js, data/chains.js)
import { installSocial } from './social/social.js';     // viral clips, the feed, fame, the news
import { CATS } from '../ui/maps.js';
import { flushSoftCages } from '../vehicles/cage.js';
import { installSlowMo } from './slowmo.js';     // SLOW-MOTION MOMENTS (round 9)
import { installCrewCall } from './crewcall.js'; // CREW HEIST CALLS and labels (round 9)
import { installHeistGo } from './heistgo/index.js'; // (round 23f) heists without planning: go there, the crew comes
import { installGrand } from './grand/index.js'; // (round 23f) the five grand heists with all twenty-four
import { installAchieve } from './achieve.js';
import { installHdActivities } from './hdact/index.js';   // sbs-hd-activities: side jobs, customs, property income (hdact/)    // SBS r14 ACHIEVEMENTS: statistics and achievements (achieve.js)
import { Background } from '../core/background.js';
// (round 20: see updatePlay) the ambient simulations a long frame may put off by one frame, and after how many ms of the frame
const SPREADABLE = new Set(['Peds', 'Animals', 'Parked', 'Places', 'WeatherGame', 'SwampFlora']);
const SPREAD_MS = 7;      // round 20: the game in the background (hidden, unfocused)
const READY_MS = 6;      // round 31: the parked cars' parts are readied only on a frame that has used less than this so far
import { threads } from '../core/threads.js';     // PERF r12: the background threads' report (core/threads.js)
import { installStory } from './story/index.js'; // WAVE C STORY: chapters after Last Light and the final heist (sbs-c1-story)
import { miniOff, MINI } from '../core/edition.js';
import { installKids } from './kids.js';
import { MINI26_DAYNIGHT, MINI_LOOK, setMiniLook } from '../core/mini26.js';
import { installMiniGuard } from '../core/miniguard.js';
import { installWatchdog } from './watchdog.js';
import { installHwMonitor } from '../core/hwmon.js';
import { FB } from '../core/spread.js';
import { installMiniBench } from './minibench.js';
import { RecvShadowSweep } from '../render/recvshadow.js';
import { installMiniEdge } from './miniedge.js';
import { installCities } from './cities.js';
import { installContent } from './content/index.js';
import { installPlay22 } from './r22play.js';      // (round 22) city stories, travel, city collectables and activities
import { installReport } from './report.js';
import { installSavePort } from './saveport.js';
import { installMultiplayer } from './multiplayer.js';     // (round 30) playing together: the Multiplayer screen, friends, riding along (multiplayer.js, net/)
import { CITYMAP, CITY_DEF } from '../data/cities/index.js';
import { propMaterial } from '../audio/materials.js';      // (round 30, sound: what a knocked-over prop is made of)
import { animLod } from '../core/animlod.js';        // ROUND 16: animation level of detail by distance    // sbs-mini: the systems the Mini edition leaves out (core/edition.js)

const WAKE_WANT = { whole: false, urgent: true };
const FIXED = 1 / 120;
// (round 15: the Mini edition steps the cars at 60 Hz - half the work; 30 Hz is too coarse for the suspension)
const STEP = typeof window !== 'undefined' && window.__NH_EDITION === 'mini' ? 1 / 60 : FIXED;
const _look = new THREE.Vector3(), _hp = new THREE.Vector3(), _ht = new THREE.Vector3();
const CRASH_STEPS = 3;      // (round 12: the same just after the player's crash, see the frame)
const MAX_STEPS = 10;       // physics steps a frame can catch up: below 12 fps the game slows down rather than doing ever more work per frame

export class Game {
    constructor(o) {
        Object.assign(this, o);
        this.state = 'loading';
        this.hour = 15.5;
        this.money = CAST[0] ? CAST[0].money : START_CASH.mp;
        this.resScale = this.settings.resScale;
        // what the 30 fps floor has taken away (core/floor.js): `eff` is the settings with its changes over them
        // (everything it does not change is read live from the player's settings behind it)
        this.eff = Object.create(this.settings);
        this.floorK = knobsAt(0);
        this.floorLevel = 0;
        this.fpsShown = false;
        this.clock = new THREE.Clock();
        this.acc = 0;
        this.realTime = 0;
        this.titleAngle = 0;
        this.stats = { frames: 0, avgMs: 16, worst: 0, cpu: 1 };
        this.perf = new Perf();          // where the time of a frame goes (core/perf.js); the pause menu shows its report
        this.threads = threads;          // PERF r12: which background threads are working (core/threads.js)
        if (this.world) this.world.perf = this.perf;
        this.autoResTimer = 0;
        this.boost = 1;                  // the picture drawn larger than the settings say while the device has room to spare (measure(): boost, main.js: resize)
        this.dynRes = new DynRes();      // (round 20) dynamic resolution: a factor on the drawn size, moved to hold the cap (core/dynres.js)
        this.graph = new FrameGraph(this);      // (round 20) the frame-time graph, F3 (ui/framegraph.js): nothing is made until it is first shown
        this.vehicles = [];          // every vehicle that has its own physics
        this.mode = 'foot';
        this.vehicle = null;
        this.heading = 0;
        this.headLights = null;
        this.mapZoom = 1;
        this.playTime = 0;
        this.progress = { postcards: [], races: {}, stunts: [], jumps: 0 };
        // What each playable character carries (guns, ammunition, health, armour): one
        // Loadout per character, `who` is the one being played.
        this.loadouts = [new Loadout('Player')];
        this.who = 0;
    }

    // Play as another character: their guns, their health, and (roster.js) their place,
    // car, money and wanted level. This is the switch without the camera's flight; the
    // character wheel (Z) asks through roster.request(i). Returns false, with the reason
    // on screen, when the game will not switch now.
    switchCharacter(i) {
        if (!this.loadouts[i] || i === this.who) return false;
        if (this.roster) {
            const why = this.roster.refusal(i);
            if (why) { this.ui.message(why, 3); return false; }
            this.roster.apply(i);
            return true;
        }
        this.who = i;
        this.weapons.use(this.loadouts[i]);
        this.autosaveSoon('character');
        return true;
    }

    async init() {
        const ui = this.ui, world = this.world;
        ui.buildMap(world.plan, world.content);
        // (New game keeps the game in the autosave: startGame, keepAutosave)
        ui.on('play', () => this.startGame(false));
        ui.on('continue', () => this.startGame(true));
        ui.on('settings', () => ui.push('settings'));
        ui.on('controls', () => ui.push('controls'));
        ui.on('resume', () => this.resume());
        ui.on('mapmenu', () => this.mapToMenu());
        // "Save game" in the pause menu writes the autosave slot; the save slots screen
        // has three more, and loads, exports, imports and deletes (ui/saves.js)
        ui.on('save', () => { this.save('auto', true); ui.pauseNote(this.saveOk ? 'Game saved' : `Not saved. ${storageErrorText() || 'The browser refused to store it.'}`, !this.saveOk); });
        ui.on('restart', () => this.restartForQuality());
        ui.on('perf', () => {
            const box = document.getElementById('perfreport');
            if (!box) return;
            box.value = this.perfReport();
            box.classList.remove('hidden');
            box.focus(); box.select();
            let copied = false;
            try { copied = document.execCommand('copy'); } catch (e) { copied = false; }
            ui.pauseNote(copied ? 'Performance report copied: paste it into a message' : 'Performance report shown below: select it and copy');
        });
        ui.on('title', () => {
            this.save('auto', true);
            // Continue only if there is something to continue (this save, or an older one
            // if this one failed), and a failed save is said so
            this.toTitle(hasSave());
            const note = document.getElementById('titlenote'), failed = 'Progress could not be saved in this browser (storage is blocked or full)';
            if (note) { if (!this.saveOk) note.textContent = failed; else if (note.textContent === failed) note.textContent = ''; }
        });
        ui.onPauseShown = () => this.drawPauseMap();
        new GuideScreen(ui, this);      // the Guide: help on the title screen and in the pause menu (ui/guide.js)
        ui.audio = () => this.audio;
        this.saves = new SavesScreen(ui, {
            inGame: () => this.state === 'paused',
            save: (slot) => { this.save(slot, true); return this.saveOk; },
            load: (slot) => this.startGame(true, slot),
            changed: () => { if (this.state === 'title') this.toTitle(hasSave()); },
        });
        // the big map: a click sets the waypoint (on a place: there, with its name),
        // a click on the waypoint clears it
        ui.maps.onPick = (x, z, blip) => {
            if (blip && blip.cat === 'waypoint') this.nav.clear('player');
            else this.nav.setWaypoint(x, z, blip && blip.label ? blip.label : 'Waypoint', { quiet: true });
            if (this.audio) this.audio.click();
            this._blipT = -1;
            this.drawPauseMap(true);
        };
        world.weather.setting = this.settings.weather;
        world.weather.set(this.settings.weather === 'auto' ? 'clear' : this.settings.weather, true);
        this.rig = new CameraRig(this.camera, world);
        this.player = new Player(this.scene, world);
        this.player.setVisible(false);
        this.debris = new Debris(this.scene, world);
        world.city.colliders && (this.colliders = world.city.colliders);
        // player's headlights
        this.headLights = [0, 1].map(() => {
            const l = new THREE.SpotLight(0xfff1d8, 0, 70, 0.55, 0.45, 1.4);
            this.scene.add(l); this.scene.add(l.target);
            return l;
        });
        // hooks for the other systems (filled in by their modules)
        this.systems = [];
        this.animLod = animLod;        // (round 16: the animation schedule by distance, core/animlod.js; for the tests and the perf report)
        this.audio = new GameAudio(this.settings);
        world.onThunder = (d) => this.audio.thunder(d);
        window.addEventListener('keydown', () => { if (this.state === 'playing' || this.state === 'title') this.audio.resume(); });
        // (the title screen's first click lets the menu theme play: browsers start sound only after one)
        window.addEventListener('pointerdown', () => { if (this.state === 'title' && this.audio.ctx && this.audio.ctx.state !== 'running') this.audio.resume(); });
        // (a shop or panel over the game counts: what was bought there is saved too)
        window.addEventListener('beforeunload', () => { if (['playing', 'paused', 'modal', 'gunshop', 'garage', 'bodyshop', 'workshop', 'photo'].includes(this.state) && this.settings.autosave !== 0) this.save('auto', true); });
        this.autosave = 0;
        this.canvas.addEventListener('mousedown', () => { if (this.state === 'playing') this.audio.resume(); });
        // A click on a button that closed a screen (Leave the shop, Leave the garage, Continue
        // after a mission): the pointer is the game's again, asked for inside the click itself,
        // which every browser allows (the frame that comes back into play asks too, for a
        // screen closed with a key; some browsers only allow that after a click)
        document.addEventListener('click', (e) => { if (this.state === 'playing' && e.target && e.target.closest && e.target.closest('button')) this.input.capture(); });
        // Esc while the mouse is captured: browsers use that Esc to release the mouse and
        // do not pass it on, so losing the capture during play pauses the game.
        this.input.onLockLost = () => {
            if (this.state === 'playing') { this.pause(); this.pausedByLock = performance.now(); }
        };
        this.builtQuality = { ...this.quality };
        await this.initSystems();
        // the land where the game will begin (the newest save's place, or where a new game
        // starts) built now and kept while the title screen shows: the warm-up frame below
        // draws it once, so its buffers and textures are on the card before Play is pressed
        // (pressing Play was a freeze of seconds on the owner's laptop: the new land's first
        // draws, and a second warm-up frame of everything)
        try {
            const sv = hasSave() ? loadGame() : null;
            const p = sv && sv.pos && world.onLand(sv.pos.x, sv.pos.z) ? sv.pos : this.startSpot();
            if (p) {
                world.focus(p.x, p.z);
                // (the car dealers of a map built as the player goes, chosen round there now and
                // not in the first frame of play: 40-110 ms)
                const pl = this.places;
                if (pl && !pl.lotDealers && !(world.content.spots && world.content.spots.dealers) && world.lotsNear) pl.lotDealers = pl.dealerLots(this, p);
            }
            // the body of the player's car grown in the worker while the title screen shows
            // (built in the click on Play it was a quarter of a second)
            this.prebuild = prebuild;
            prebuild.want((sv && sv.car && sv.car.kind) || (CITYMAP && CITY_DEF.cast && CITY_DEF.cast[0] && CITY_DEF.cast[0].car && CITY_DEF.cast[0].car.kind) || 'muscle', 0, { whole: true, urgent: true });
            // (and the other characters' cars, built when the player is near one of them)
            if (this.roster) for (const c of this.roster.chars) if (c.def && c.def.car && c.def.car.kind) prebuild.want(c.def.car.kind, 0, { whole: true, urgent: true });
        } catch (e) { /* streamed round the camera */ }
        // the sound's graph and its synthesised samples (reverbs, gravel, rain: a third of a
        // second here) made now; the context waits, suspended, for the click on Play
        try { if (this.audio && !this.audio.ctx) { this.audio.init(); if (this.audio.ctx && this.audio.ctx.state === 'running') this.audio.ctx.suspend(); this.audio.setMuted(true); } } catch (e) { /* made at the first click instead */ }
        // warm up: compile shaders and fill the reflection probe once
        world.update(0.016, this.camera.position, this.hour, this.quality);
        world.sky.updateEnvironment(this.renderer, this.scene, 0, true);
        // every shader the cars use, now and not when the first car of a kind drives up
        // (compiled for the target the frame pipeline draws the scene into: a program for
        // the screen has another colour space and tone mapping and would not be the one used)
        this.renderer.setRenderTarget(this.post && this.post.warmTarget ? this.post.warmTarget() : null);
        prewarmCars(this.renderer, this.scene, this.camera, { physical: this.quality.name !== 'low', wear: this.quality.name !== 'low' });
        this.renderer.setRenderTarget(null);
        // (in parallel first where the browser can, then the warm-up frame: render/ and post.js)
        if (this.post && this.post.warmAsync) { try { await this.post.warmAsync(this.scene, this.camera); } catch (e) { /* warmShaders does it */ } }
        this.warmShaders();
        // the far bodies of every model are grown by now, or nearly (a moment's wait, never a long one)
        prebuild.tick(4000);
        await Promise.race([prebuild.idleFar(), new Promise((r) => setTimeout(r, 6000))]);
        // (round 26) the crash code run once, optimised before the first crash of play (game/collide.js)
        try { const sv = hasSave() ? loadGame() : null; this.crashWarmMs = warmCrashCode(world, [(sv && sv.car && sv.car.kind) || 'muscle', 'muscle', 'sedan']); } catch (e) { /* warmed by the first crash instead */ }
    }

    async initSystems() {
        this.net = new RoadNet(this.world.plan);
        this.nav = new Nav(this);          // waypoints and directions (nav.js): game.nav.setWaypoint(x, z, label) ...
        this.ai = new AiDirector(this);    // ROUND 20 (AI): before the traffic, the people and the police, which use it
        this.traffic = new Traffic(this);
        this.peds = new Peds(this);
        this.police = new Police(this);
        this.parked = new Parked(this);
        this.activities = new Activities(this);
        this.garage = new Garage(this);
        this.fleet = new Fleet(this);
        this.weapons = new Weapons(this);
        this.officers = new Officers(this);
        this.gunshop = new GunShop(this);
        this.range = new Range(this);
        // markers, postcards and the cars standing about the land (rental stations) are not
        // drawn beyond the old reach of the camera (world/farcull.js)
        if (this.world.farCull) { this.world.farCull.watch(this.activities.group); this.world.farCull.watchList(() => this.vehicles); }
        this.bodyshop = new BodyShop(this);         // body shops: paint, kits, wraps, gun finishes (it adds itself to the systems)
        this.workshop = new Workshop(this);         // (round 30) the drive-in garages: every customising is done inside (it adds itself to the systems)
        const city = this.world.city, net = this.net;
        this.systems.push(
            { perfName: 'signals', update: (dt) => { net.update(dt); city.updateTrafficLights((t) => net.light(net.nodes[t.node], t.arm), this.camera.position); } },
            this.ai, this.traffic, this.peds, this.police, this.officers, this.parked, this.activities, this.fleet, this.range, this.nav,
            { perfName: 'cleanup', update: () => this.cleanupVehicles() },
        );
        // (round 16) soft patches under cars and people where no shadow map is drawn (Low, Very low, the Mini edition)
        this.blobs = new Blobs(this);
        this.systems.push(this.blobs);
        installKids(this);        // (round 29) children beside their adults, kept out of every harm (kids.js; moved before people.js draws them)
        installPeople(this);      // figures and animations for everyone (people.js)
        installCrashFx(this);     // flying pieces, glass and lamps of soft bodies, the engine, the crunch (crashfx.js)
        installBuildings(this);   // every building can be entered and destroyed (buildings.js)
        // (round 15, the Mini edition: no crash physics - buildings and walls are not damaged, nothing falls, no debris)
        if (MINI && this.destruction) {
            // (the blast itself stays: it still throws and hurts people and cars; only what it does to buildings goes)
            const D = this.destruction, no = () => false;
            for (const k of ['crash', 'bulletHit', 'smash', 'vehicleBreak', 'vehicleBroke', 'ignite', 'breakGlass', 'breakDoor', 'crashStep', 'stepFire']) if (typeof D[k] === 'function') D[k] = no;
            D.damageAt = () => ({ buildings: 0, sections: 0, panes: 0, collapsed: 0 });
        }
        if (!miniOff('venues')) installVenues(this);      // the going-out places are rooms with their games (venues.js)
        installWeather(this);     // what the weather does in play, and the disasters (game/weather/, game/disasters/)
        this.vehicleCollisions = () => { collideVehicles(this); this.traffic.wakeTouched(this); };
        this.onPedHit = (p, v) => {
            if (v === this.vehicle) { this.police.crime('ped', this.playerPos()); if (this.audio) this.audio.thud(); }
        };
        // a, b: the two vehicles; vaN, vbN: their velocities along the contact normal
        // (which points from b to a) before the impulse.
        this.onCarHit = (a, b, impact, vaN, vbN) => {
            const mine = this.vehicle;
            if (mine && ((a === mine && b.policeCar) || (b === mine && a.policeCar))) {
                // who rammed whom: each car's speed towards the other
                const mineApproach = a === mine ? -vaN : vbN;
                const copApproach = a === mine ? vbN : -vaN;
                if (mineApproach > 3 && mineApproach > copApproach + 0.5) this.police.crime('cop', this.playerPos());
            }
            if (impact > 8 && this.peds) this.peds.scare(a.pos, 20);
        };
        installCrimes(this);      // crimes, witnesses, fire, the record (crime/crimes.js)
        installRoster(this);      // the four playable characters (roster.js)
        if (!MINI) installStyle(this);       // their clothes, hair and tattoos, and the shops that sell them (style.js; not in Mini)
        if (!MINI) installClothLogos(this);  // ROUND 12 LOGOS: brand logos on what people wear (clothlogos.js; not in Mini)
        installStores(this);      // the real stores and their catalogues (stores.js)
        installMapPlaces(this);   // round 14: hospitals and police stations on the maps (mapplaces.js)
        installHDSites(this);     // (HD map) the new land's markers (hdsites.js; does nothing outside HD)
        if (!MINI) installGlass(this);       // windows that crack and shatter (glass.js; not in the Mini edition)
        installDeaths(this);      // dying by cause, taking cover from gunfire (deaths.js)
        if (!MINI) installRagdolls(this);    // bullets and blasts push the bodies that fall (ragdollhooks.js; Mini: a plain fall)
        if (!MINI) installReloads(this);     // reloads, drawing and holstering, recoil, limping, falls (reloads.js; Mini: a plain timer)
        if (!miniOff('animals')) installAnimals(this);     // animals, placed by rule round the player (world/animals/)
        if (!miniOff('hunting')) installHunting(this);     // hunting cabins in the forests (hunting.js)
        installMissions(this);    // missions, heists and the story (missions/missions.js)
        if (!MINI) installVoiceLines(this);  // what people and the police say (voicelines.js, audio/speech.js; Mini: subtitles only)
        installPhone(this);       // the phone: T (phone.js, phone/)
        installShopping(this);    // (round 30) doors, shelves, fridges, the till, vending machines, the bag and eating (shop/shopping.js)
        if (!miniOff('photomode')) installPhotoMode(this);   // PHOTO MODE (round 12): F2 or the phone's Photo Mode app (photomode.js)
        if (!MINI) installProperty(this);    // homes and businesses to buy (property.js; not in Mini)
        if (!miniOff('jobs')) installJobs(this);        // the service jobs and the street encounters (jobs.js, encounters.js)
        installMiami(this);       // the Miami names on the places other systems named (data/miami_apply.js)
        if (!miniOff('social')) installSocial(this);      // people film what the player does: clips, the feed, fame, the news (social/)
        if (!miniOff('everglades')) installEverglades(this);  // the Everglades: sawgrass, airboats, the swamp buggy, gators, tours and races (everglades/)
        if (!miniOff('crewheists')) installHeists(this);      // the crew heists on top of the missions (heists/)
        if (!miniOff('four')) installFour(this);        // "The Four": bank jobs with all four characters and the AI crew (crew4/)
        if (!miniOff('banks')) installBanks(this);       // walk-in bank interiors near the banks, used by the crew jobs (world/interiors/banks.js)
        if (!miniOff('skills')) installSkills(this);      // skills that grow with use (skills.js)
        installBody(this);        // (round 30) the body changes with how you live: beard, hair, dirt, muscle, fat (body.js; Mini too)
        installStreetLife(this);       // (round 30: in Mini too, one cheap scene at a time) STREET LIFE (round 22): performers, a film shoot, queues, weddings ... by rule (streetlife.js)
        if (!miniOff('sidelife')) installSideLife(this);    // more things to do: the beach, street life, odd jobs, off-road park, raceway (sidelife.js)
        if (!miniOff('slowmo')) installSlowMo(this);      // SLOW-MOTION MOMENTS: big moments slow the world (slowmo.js)
        if (!miniOff('crewcall')) installCrewCall(this);    // CREW HEIST CALLS: call people in for a crew heist, its labels (crewcall.js)
        installHeistGo(this);     // (round 23f) every heist starts by going to its place; the crew turns up (heistgo/)
        if (!MINI || CITYMAP) installGrand(this);       // (round 23f) the five grand heists with all twenty-four characters (grand/; not in Mini's own map; round 24: in a city the Content pack brings to Mini, yes)
        // ---- WAVE C STORY (sbs-c1-story): Acts 5 and 6, the final heist and its board, the phone's Story app (story/, finale/)
        if (!miniOff('story') && !CITYMAP) installStory(this);      // (round 21: Miami's story stays in Miami)
        // ---- end WAVE C STORY
        // ---- sbs-hd-vehicles: flyable helicopters, the planes' and boats' extras, the helicopter getaway (airsea/; not in Mini)
        if (!MINI) installAirSea(this);
        // ---- end sbs-hd-vehicles
        if (!miniOff('streetevents')) installStreetEvents(this); // SBS r11: street events and reputation (events/; after the jobs, phone, social and stores it hooks into)
        installHeat(this);        // SBS r12 POLICE HEAT: heat per county and investigations (heat.js; after the crimes, missions, phone, business and street events it hooks into)
        if (!MINI) installHdActivities(this);   // sbs-hd-activities: courier, street-racing ladder, job summaries, Performance tab and nitrous, rent and inspections (hdact/; not in Mini)
        if (!MINI) installAchieve(this);     // SBS r14 ACHIEVEMENTS: statistics, achievements, their screens (achieve.js; after everything it reads; not in Mini)
        installCities(this);                 // (round 21) the cities: the title screen's chooser, the Flights app, the flight points (cities.js)
        if (!MINI || CITYMAP) installPlay22(this);      // (round 24: and in a city the Content pack brings to Mini)
        // (round 22, before round 24:)      // (round 22) a story in each new city, the wallet and the flight scenes, city collectables and activities (r22play.js)
        installContent(this);                // (round 31) the Content pack: its regions, missions and things to find (content/; nothing without the pack)
        installReport(this);                 // (round 22) Settings, Support: a report to copy or save for support (report.js)
        installSavePort(this);               // (round 22) saves to and from a file in the settings; in the desktop app, a save brought over from an older edition (saveport.js)
        if (MINI && !CITYMAP) installMiniEdge(this);    // sbs-mini: the edge of the island's sea (miniedge.js; round 24: not in a Content pack city, whose own map is the land)
        if (MINI && MINI26_DAYNIGHT) installMiniGuard(this);
        installWatchdog(this, { loadGame, mini: MINI });
        installHwMonitor(this);      // (round 31) temperatures and clocks where the PC gives them, slowing down inferred, easing off when hot (core/hwmon.js)      // (round 31) the glitch watchdogs: a stuck player freed, in every edition (game/watchdog.js, dogs.js, core/watch.js)
        if (MINI) this.installBench();      // (round 29: the built-in benchmark, F9 or the pause menu: game/minibench.js)      // (round 26: the Modern look's frame guard, 27 a second or better: core/miniguard.js)
        // (round 15, the Mini edition: no police helicopter, one fixed midday, the page marked for its CSS (no big map))
        if (MINI) { if (this.crimes && this.crimes.response) this.crimes.response.setHelicopter('off'); this.hour = 13; document.body.classList.add('mini');
            // (round 15: two settings of the Mini edition's own: no sound at all, and a HUD without the minimap and the extras)
            if (this.ui && this.ui.addSettings) this.ui.addSettings(({ row, toggle }) => {
                row('Sound off', toggle('soundOff'), 'No sound at all (the Mini edition).');
                row('Minimal HUD', toggle('minimalHud'), 'Hides the minimap, the compass and the extras: money, health and the weapon stay.');
            });
            this.halfRate = true; this.halfSys = [this.peds].filter(Boolean); for (const h of this.halfSys) h._lagDt = 0; }      // (r15 polish: the traffic every frame - cars moved 15 times a second at 30 fps and juddered; people walk slowly enough)
        installMultiplayer(this);  // (round 30) multiplayer in every edition: nothing runs until Host or Join (multiplayer.js, net/)
        installPadUi(this);       // ROUND 12 CONTROLLER: button prompts, the Controller settings, vibration, aim assist (ui/padui.js)
        this.applyLevel();
    }

    cleanupVehicles() {
        // (during a round on the shooting range the player's real place is where he comes back to)
        const b = this.range && this.range.active ? this.range.back : null;
        const P = b ? _look.set(b.x, b.y, b.z) : this.playerPos();
        // (no copy of the list, no closure: this runs every frame)
        const units = this.police ? this.police.units : null;
        for (let i = this.vehicles.length - 1; i >= 0; i--) {
            const v = this.vehicles[i];
            if (!v || v === this.vehicle || v === this.ownCar || v.owned || v.rental || v.mission) continue;     // (a mission's cars are its own to remove)
            let unit = false;
            if (units) for (let k = 0; k < units.length; k++) if (units[k].car === v) { unit = true; break; }
            if (unit) continue;
            const d = v.group.position.distanceTo(P);
            if (d > 330 || (d > 140 && this.realTime - (v.wokeAt || 0) > 90)) this.removeVehicle(v);
            else if (v.npcBrake) {
                // a car that nobody drives brakes to a stop and stays there: at a standstill
                // the brake puts a car in reverse (vehicles/car.js), and in reverse the
                // brake pedal drives it, so these cars drove off backwards. Now they brake
                // only while rolling forwards and otherwise hold the handbrake.
                const fwd = v.forwardSpeed ? v.forwardSpeed() : v.speed;
                v.controls.throttle = 0;
                if (fwd > 0.8) v.controls.brake = 1; else { v.controls.brake = 0; v.controls.handbrake = 1; }
            }
        }
    }

    // Settings changed in the menu. Everything that can change in a running game changes
    // at once: quality name, shadows and their map size, draw distance, resolution and
    // its cap, the number of cars, people and rain drops, how far trees and street
    // furniture are drawn (up to what was built). Texture detail, edge smoothing and the
    // number of trees and props built need a restart (the menu offers one).
    applySettings() {
        const s = this.eff;          // (the player's settings, with the floor's changes over them)
        const q = qualityOf(s);
        const Q = this.quality, B = this.builtQuality || Q;
        Q.name = q.name;
        Q.level = q.level;
        Q.dprCap = q.dprCap;
        Q.drawDistance = q.drawDistance;
        Q.shadows = q.shadows;
        Q.shadowRange = q.shadowRange;
        Q.treeNear = Math.min(q.treeNear, B.treeNear) * Math.max(0.25, this.floorK.veg);
        Q.propRadius = Math.min(q.propRadius, B.propRadius) * Math.max(0.25, this.floorK.veg);
        this.resScale = s.resScale;
        this.camera.far = Math.max(q.drawDistance * 1.6, 16000);      // (the far ring is always in sight)
        this.camera.updateProjectionMatrix();
        const sky = this.world.sky;
        sky.shadowRange = q.shadowRange;
        Q.shadowSize = q.shadowSize;
        Q.fx = q.fx;
        // wall and roof detail of the buildings (world/pbr/facade.js): Very low 1, Low 2, Medium and High 3; the frame floor takes it away
        // with the trees and street furniture (its 'veg' step), the cheapest thing on the ladder that the picture shows least
        Q.detail = (this.floorK.walls ?? 1) < 1 ? 0 : q.detail;
        if (this.post && this.post.csm) {
            // the frame pipeline switches its passes and cascades; nothing is compiled in play
            // (on the title screen what needs new programs is applied too and compiled at once,
            // behind the menu; in play it waits for "Restart now to apply")
            const full = this.state === 'title' && this.post.needsPrograms && this.post.needsPrograms(Q);
            this.post.applyQuality(Q, full);
            if (full) this.warmShaders();
        } else {
            this.renderer.shadowMap.enabled = q.shadows;
            sky.sun.castShadow = q.shadows;
            if (sky.sun.shadow.mapSize.x !== q.shadowSize) {
                sky.sun.shadow.mapSize.set(q.shadowSize, q.shadowSize);
                if (sky.sun.shadow.map) { sky.sun.shadow.map.dispose(); sky.sun.shadow.map = null; }
            }
        }
        if (this.parked) this.parked.setRadius(Q.propRadius);
        this.applyLevel(q);
        if (this.destruction) this.destruction.fx.setQuality(q.name);     // how much debris, smoke and flame
        this.world.rain.count = { low: 2500, medium: 5000, high: 8000, ultra: 12000 }[q.name] || 6000;
        // --- round 9 (sbs-r9-lod): the level-of-detail policy follows the quality and the frame floor (world/lod.js)
        setLodQuality(Q, this.floorK);
        // --- end round 9 (sbs-r9-lod)
        this.world.city.setQuality(Q, B);
        if (this.tuner) this.tuner.applyEffects(this);
        if (this.weapons) this.weapons.fx.density = s.effects === 'reduced' ? 0.5 : 1;      // half the particles of an impact
        this.input.sensitivity = s.sensitivity;
        this.input.invertY = s.invertY;
        // (no weather indoors: on the shooting range the choice waits for the way out)
        // (round 25: only when the setting itself changed: re-applying every setting (a quality step, the automatic settings'
        // own measurements) put back the setting's weather over one the game or a test had set since)
        if (s.weather !== this._wxApplied) { this._wxApplied = s.weather; if (this.range && this.range.active) this.range.back.weather = s.weather; else this.world.weather.setting = s.weather; }
        if (this.wx) this.wx.applySettings();
        if (this.audio) { this.audio.setVolume(s.volume, s.music); this.audio.setQuality(s.quality); }
        this.ui.setRestartNeeded(this.needsRestart());
        this.pauseDraw = 3;
        this.resize();
    }

    // The 30 fps floor took something away or gave it back (core/floor.js, driven by core/autotune.js):
    // the settings the game draws with are worked out again and applied the way a change in the menu is.
    applyFloor(knobs, level) {
        this.floorK = knobs;
        this.floorLevel = level;
        floorSettings(this.settings, knobs, this.eff, QUALITY[this.settings.quality].drawDistance);
        // (round 16: the Mini edition no longer moves its people every second frame: they move every frame and their animation
        // goes by distance, core/animlod.js, as in every edition; the floor's last step still halves the big simulations)
        this.halfRate = knobs.rate < 1;
        // (applySettings also puts the weather back to the player's choice: a floor step must not undo a storm
        // a mission, a disaster or a test has set)
        const wx = this.world.weather, held = wx.setting;
        this.applySettings();
        wx.setting = held;
        // (the simulations that wait for every second frame: traffic, people on the street, animals)
        this.halfSys = this.halfRate ? [this.traffic, this.peds, this.animals].filter(Boolean) : null;
        if (this.halfSys) for (const h of this.halfSys) h._lagDt = 0;
        const hairOff = knobs.hair < 1;
        if (this.people && this.people.pool && this.people.pool.setQuality) this.people.pool.setQuality(hairOff ? 'low' : this.quality.level || this.quality.name);
        if (this.interiors) this.interiors.setQuality(knobs.interiors < 1 || this.quality.level === 'verylow' ? 'verylow' : this.quality.name);
        this.floorGlass = knobs.glass;
        // the world chunks built per frame (world/stream.js: 2.5 ms; the floor's 'stream' step halves it)
        const st = this.world && this.world.city && this.world.city.stream;
        if (st) { if (st.baseBudget === undefined) st.baseBudget = st.budget; st.budget = st.baseBudget * (knobs.stream ?? 1); }
    }

    // What made the frame just measured long (the frame floor logs it as a hitch, core/floor.js): the largest part
    // of the game's own work in it (core/perf.js), a shader compiled, a note (an autosave), or nothing of the game's.
    hitchCause(ms) { return hitchCause(this.perf, ms); }

    // What each system draws at this level (also at the start: Very low is Low to their
    // tables, then fewer cars, people and open buildings, and the simplest figures).
    applyLevel(q = this.quality) {
        const vl = q.level === 'verylow';
        if (this.traffic) { this.traffic.setQuality(q.name); if (vl) this.traffic.max = Math.round(this.traffic.max * 0.6); }
        if (this.peds) { this.peds.setQuality(q.name); if (vl) this.peds.max = Math.round(this.peds.max * 0.5); }
        if (this.people && this.people.pool && this.people.pool.setQuality) this.people.pool.setQuality(q.level || q.name);
        if (this.interiors) this.interiors.setQuality(vl ? 'verylow' : q.name);          // how many buildings are open, how much furniture, how many people
    }

    // The parts of a quality preset that are built into the island when it starts.
    needsRestart() {
        const B = this.builtQuality, q = QUALITY[this.settings.quality];
        if (!B || !q) return false;
        // what would need shader programs the game was not started with (compiling them in
        // play froze an Intel HD 620 for seconds): waits for the restart, the rest applies now
        if (this.post && this.post.needsPrograms && this.post.needsPrograms(qualityOf(this.settings))) return true;
        // (round 30: Settings, Texture quality is built in at the start too)
        const qq = qualityOf(this.settings);
        if (B.texTier !== undefined && qq.texTier !== B.texTier) return true;
        return qq.textureSize !== B.textureSize || q.antialias !== B.antialias || q.treeNearCap !== B.treeNearCap
            || q.propCap !== B.propCap || q.waterDetail !== B.waterDetail || q.treeFarCap !== B.treeFarCap;
    }

    restartForQuality() {
        const inGame = this.state === 'playing' || this.state === 'paused';
        if (inGame) this.save('auto', true);
        this.stopped = true;
        try { sessionStorage.setItem('sbs.resume', inGame && this.saveOk ? '1' : '0'); } catch (e) { /* not needed */ }
        window.location.reload();
    }

    toTitle(canContinue) {
        this.state = 'title';
        // (back from a game: the land stays where the player was, what Continue goes back to)
        if (this.world.city && !this.world.city.focus && this.player && this.player.pos) { const p = this.playerPos ? this.playerPos() : this.player.pos; this.world.city.focus = { x: p.x, z: p.z }; }
        document.getElementById('app').classList.remove('paused');
        this.ui.show('title');
        this.ui.showHud(false);
        this.ui.fade(false);
        document.getElementById('btn-continue').classList.toggle('hidden', !canContinue);
        document.getElementById('btn-load').classList.toggle('hidden', !canContinue);
        document.getElementById('btn-play').textContent = canContinue ? 'New game' : 'Play';
        this.ui.focusFirst();
        this.input.releaseLock();
        this.input.wantLock = false;
        if (this.weapons) this.weapons.hide();
        if (this.roster) this.roster.wheel.reset();
        if (this.audio) this.audio.setMuted(true);
    }

    // ------------------------------------------------------------------ start
    // cont: continue from a save (the newest, or the slot named); otherwise a new game.
    startGame(cont, slot) {
        if (this.audio) { this.audio.resume(); this.audio.setMuted(false); }
        const save = cont ? loadGame(slot) : null;
        // a new game writes the autosave slot from its first save: the game there is kept in a free slot first
        if (!cont) this.keepAutosave();
        this.autosave = 0; this.wantSave = null;
        // (a car sequence from the game before must not finish in this one)
        if (this.people && this.people.seq.player) this.people.seq.player.finish(true);
        for (const v of this.vehicles.slice()) if (!v.slot) this.removeVehicle(v);
        if (this.police) { this.police.wanted = 0; this.police.units.length = 0; this.police.gunCrime = false; }
        if (this.officers) this.officers.clear();
        if (this.activities && this.activities.current) this.activities.endActivity();
        if (this.range && this.range.active) this.range.stop(false);
        if (this.nav) this.nav.clear();
        this.mode = 'foot';
        this.vehicle = null;
        // (the game before may have been left while down, or while a sunk car faded out)
        this.ui.fade(false); this.player.knock = 0; this.sinkFade = 0; this.sunk = 0;
        if (this.people && this.people.resetPlayerBody) this.people.resetPlayerBody();
        if (save) {
            // (a save from before round 31's prices: the played character's money raised to their starting cash if below it)
            const who0 = CAST[Math.max(0, Math.min(CAST.length - 1, save.character | 0))];
            this.money = migrateMoney(save.money, who0 ? who0.money : START_CASH.mp, save.econ);
            this.hour = save.hour ?? 15.5;
            this.progress = { postcards: [], races: {}, stunts: [], jumps: 0, ...(save.progress || {}) };
            // (round 28) a save whose car was a model since taken out of the game (DeLorean, Microbus, the Citroens, the
            // Austin Mini) comes back in the Camaro, with its paint and wheels
            this.carConfig = save.car ? (SPECS[save.car.kind] ? save.car : { ...save.car, kind: 'muscle', tune: {} }) : null;
            this.playTime = save.playTime || 0;
        } else {
            this.money = CAST[0] ? CAST[0].money : START_CASH.mp;      // (the first character's own starting cash: prices.js START_CASH)
            this.hour = 17.25;          // (round 20: a new game starts in the late afternoon's golden hour)
            this.progress = { postcards: [], races: {}, stunts: [], jumps: 0 };
            this.carConfig = null;
            this.playTime = 0;
        }
        // guns, attachments, ammunition, health (a save from before there were guns
        // starts with the pistol)
        for (const l of this.loadouts) l.reset();
        if (this.roster) this.roster.kits();       // (each character's own starting kit)
        if (this.crimes) { this.crimes.reset(); if (save) this.crimes.load(save.crimes); }
        if (this.ordnance) this.ordnance.reset();      // (nothing thrown or placed carries over: game/ordnance.js)
        if (this.property) this.property.load(save ? save.property : null);      // (a save without it: nothing owned)
        if (this.venues) this.venues.load(save ? save.venues : null);
        if (this.skills) this.skills.load(save ? save.skills : null);          // (a save without it: nothing earned yet)
        if (this.body) this.body.load(save ? save.body : null);              // (a save without it: everyone as they began)
        if (this.sidelife) this.sidelife.load(save ? save.sidelife : null);
        if (save && Array.isArray(save.characters)) {
            save.characters.forEach((c, i) => { if (!this.loadouts[i]) this.loadouts[i] = new Loadout(); this.loadouts[i].load(c); });
            this.who = Math.max(0, Math.min(this.loadouts.length - 1, save.character | 0));
        } else this.who = 0;
        // every gun from the start, for new games and old saves alike (owned guns keep their parts)
        for (const l of this.loadouts) l.giveAll();
        this.weapons.use(this.loadouts[this.who]);
        if (this.destruction) this.destruction.restore(save ? save.wrecked : null);      // the buildings the player wrecked stay wrecked
        // (round 21: in another city a new game's first car is its first character's, data/cities/<id>.js cast[0].car)
        const cc = CITYMAP && CITY_DEF.cast && CITY_DEF.cast[0] && CITY_DEF.cast[0].car;
        const cfg = this.carConfig || { kind: 'muscle', paint: 0xc8102e, finish: 'metallic', rim: 'five', rimColor: 0x2a2a2a, tint: 0.35, tune: {}, ...(cc || {}) };
        this.carConfig = cfg;
        // (a save from an older map may have its car where there is no land any more)
        const spot = save && save.pos && this.world.onLand(save.pos.x, save.pos.z) ? save.pos : this.startSpot();
        this.county = this.world.countyAt(spot.x, spot.z);
        // the player's home: the flats or the house nearest where the game begins (places.js)
        if (this.places && (this.progress.home === undefined || !this.interiors.info(this.progress.home))) this.progress.home = this.places.pickHome(spot.x, spot.z);
        if (this.parked) this.parked.clearAround(spot.x, spot.z, 7);
        const car = this.spawnCar(cfg.kind, spot.x, spot.z, spot.yaw, { ...cfg, owned: true, physical: this.quality.name !== 'low', wear: this.quality.name !== 'low' });
        this.ownCar = car;
        this.enterVehicle(car, true);
        this.world.focus(null);
        // (every program was compiled behind the loading screen, the player's car and the
        // people included; a missing one is compiled here, without the warm-up frame of
        // everything, which on a weak card was seconds of drawing on pressing Play. With
        // shadows on, the shadow maps' depth programs of the player's car are only made by
        // drawing them: there the warm-up frame stays)
        if (this.quality.shadows) this.warmShaders(); else this.compileMissing();
        this.perf.reset();
        if (this.gpuMem && this.gpuMem.resetUploads) this.gpuMem.resetUploads();
        this.state = 'playing';
        document.getElementById('app').classList.remove('paused');
        this.ui.stack = [];
        this.ui.hideAll();
        this.ui.showHud(true);
        this.ui.setMoney(this.money, true);        // (no count-up and no "+$" for what a save holds)
        this._blipT = -1;
        this.canvas.focus();
        this.input.wantLock = true;
        this.input.capture();          // (the click on Play or Continue: the mouse turns the view at once)
        this.ui.big(CITYMAP ? CITY_DEF.name.toUpperCase() : 'PORT MERIDIAN', 2.5);
        this.ui.message('W A S D to drive, F to get out, Esc for the map. On foot: right mouse aims, left mouse fires, Tab picks a weapon', 7);
        this.input.clearButtons();
        if (this.style) this.style.started(save ? save.style : null);      // (before the roster dresses anybody)
        if (this.roster) this.roster.started(save);
        // the chase that was on when the game was saved (the description of the police,
        // loaded with the crimes, needs the stars to stay) and the player's own waypoint
        if (save && save.police && this.police && Number.isFinite(save.police.wanted) && save.police.wanted > 0) {
            const pol = this.police;
            pol.wanted = Math.max(0, Math.min(5, save.police.wanted | 0));
            pol.gunCrime = !!save.police.gunCrime;
            pol.lastSeen.set(spot.x, 0, spot.z); pol.seenTimer = 3;
        }
        if (save && save.nav && this.nav && Number.isFinite(save.nav.x) && Number.isFinite(save.nav.z)) this.nav.setWaypoint(save.nav.x, save.nav.z, typeof save.nav.label === 'string' ? save.nav.label : 'Waypoint', { quiet: true });
        if (this.phone) this.phone.load(save ? save.phone : null);      // (a save from before the phone: an empty one)
        if (this.social) this.social.load(save ? save.social : null);   // (a save from before the feed: no posts, no followers)
        if (this.onStart) this.onStart(cont);
    }

    // Where a new game starts: a lane in Downtown, clear of activity markers.
    startSpot() {
        const plan = this.world.plan;
        const markers = this.activities ? this.activities.markers : [];
        // (round 21: another city starts at its own start point, data/cities/<id>.js `start`)
        const cs = this.world.content.cityStart;
        const tries = cs ? [[cs.x, cs.z], [cs.x + 60, cs.z], [cs.x, cs.z + 60], [cs.x - 60, cs.z], [cs.x, cs.z - 60]] : [[60, 470], [60, 430], [110, 560], [10, 560], [60, 560]];
        let spot = null;
        for (const [x, z] of tries) {
            const nr = plan.nearestRoad(x, z, 600);
            if (!nr) continue;
            const s = this.laneSpot(nr.edge, nr.t);
            if (!spot) spot = s;
            if (markers.every((m) => m.hidden || Math.hypot(m.x - s.x, m.z - s.z) > m.r + 18)) { spot = s; break; }
        }
        return spot;
    }

    // A point in the right-hand lane of an edge, facing along it.
    laneSpot(e, t) {
        const plan = this.world.plan;
        const A = plan.nodes[e.a], B = plan.nodes[e.b];
        const cls = ROAD_BY_ID[e.cls];
        const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len;
        const off = cls.lanes === 2 ? cls.laneW * 1.5 : cls.laneW * 0.5;
        const tt = clamp(t, 0.25, 0.75);
        const x = A.x + (B.x - A.x) * tt - dz * off, z = A.z + (B.z - A.z) * tt + dx * off;
        return { x, z, y: plan.edgeHeight(e, tt), yaw: Math.atan2(dx, dz) };
    }

    // Round 20 (drive): see vehicles/carprebuild.js prewake(). For whoever knows a car is about to be woken into
    // physics (the traffic, a second or two before a likely contact): game.prewake(agent) or game.prewake('saloon').
    prewake(what) { return prewake(what); }
    // ... and the game's own standing share of it: every third of a second, the kinds of the traffic and parked cars
    // within reach of the player's car (further the faster it goes) are asked for, nearest kinds first by the order
    // of the list. Nothing is made here: the worker grows what is missing.
    prewakeNear() {
        const v = this.mode === 'drive' ? this.vehicle : null;
        if (!v || !v.pos) return;
        const reach = 70 + (v.speed || 0) * 3, r2 = reach * reach, x = v.pos.x, z = v.pos.z;
        const ag = this.traffic && this.traffic.agents;
        if (ag) for (let i = 0; i < ag.length; i++) { const a = ag[i], dx = a.x - x, dz = a.z - z; if (dx * dx + dz * dz < r2) prewake(a.kind); }
    }
    spawnCar(kind, x, z, yaw, opts = {}, pre = null) {
        // (the car materials the game was started with: a physical car on a game started on
        // Low would compile its programs on the road; game.applySettings never changes this)
        const B = this.builtQuality;
        if (B && B.name === 'low' && (opts.physical || opts.wear)) opts = { ...opts, physical: false, wear: false };
        const car = (pre && pre.kind === kind) ? pre : new Car(this.world, kind, opts);        // (pre: a parked car's Car made ahead, collide.js readyStandby)
        // (round 22, a city) on the street it was asked for, not on a freeway's deck that passes over it: the ground at the height of the nearest street
        let gy = this.world.groundAt(x, z);
        if (CITYMAP) { const nr = opts.y === undefined ? this.world.plan.nearestRoad(x, z, 14) : null; if (opts.y !== undefined) gy = this.world.groundAt(x, z, opts.y + 1); else if (nr) gy = this.world.groundAt(x, z, this.world.plan.edgeHeight(nr.edge, nr.t) + 1.2); }
        car.place(x, gy, z, yaw);
        car.onCrash = (c, impact, px, py, pz) => this.onCrash(c, impact, px, py, pz);
        car.onProp = (col, speed, c) => this.onProp(col, speed, c);
        car.onParked = (pc, c) => this.onParkedHit(pc, c);
        if (opts.look && this.bodyshop) this.bodyshop.dress(car, opts.look);      // an owned car's paint, kit, plate ... (bodyshop.js)
        this.scene.add(car.group);
        this.vehicles.push(car);
        return car;
    }

    removeVehicle(v) {
        const i = this.vehicles.indexOf(v);
        if (i >= 0) this.vehicles.splice(i, 1);
        this.scene.remove(v.group);
        if (v.dispose) v.dispose();
    }

    // ------------------------------------------------------------------ in and out
    enterVehicle(v, silent = false) {
        this.vehicle = v;
        v.awake = true;
        this.mode = 'drive';
        v.driver = 'player';
        this.player.setVisible(false);
        this.player.setGhost(false);       // (got in from the eyes view: the figure at the wheel is drawn)
        this.rig.mode = this.driveCamMode || 0;
        if (!silent) this.ui.message(v.name, 2);
        if (this.onEnterVehicle) this.onEnterVehicle(v);
    }

    exitVehicle(thrown = false) {
        const v = this.vehicle;
        if (!v) return;
        if (!thrown && v.speed > 6 && v.type !== 'boat') { this.ui.message(v.type === 'plane' || v.type === 'heli' ? 'Land first' : 'Slow down to get out', 1.5); return; }
        // (sbs-hd-vehicles: a helicopter is left only with its skids on something)
        if (!thrown && v.type === 'heli' && !v.onGround) { this.ui.message('Land first', 1.5); return; }
        const g = v.group;
        const left = new THREE.Vector3(1, 0, 0).applyQuaternion(g.quaternion);
        const side = (v.hw || 1) + 0.8;
        let x = g.position.x + left.x * side, z = g.position.z + left.z * side, shoreY = null;
        if (v.type === 'boat') {
            // step ashore if land is near, otherwise swim
            // (sbs-hd-vehicles: onto the pier, the quay or the beach within 40 m first: game/airsea/)
            const sh = this.airsea && this.airsea.shoreSpot(g.position.x, g.position.z, 40);
            if (sh) { x = sh.x; z = sh.z; shoreY = sh.y; }
            else {
            const nr = this.world.plan.nearestRoad(x, z, 60);
            if (nr && nr.dist < 40) { x = nr.x; z = nr.z; }
            }
        }
        v.controls.throttle = 0; v.controls.brake = 0; v.controls.steer = 0; v.controls.handbrake = 1;
        v.driver = null;
        this.mode = 'foot';
        this.vehicle = null;
        this.player.place(x, shoreY !== null ? shoreY : this.world.groundAt(x, z, g.position.y + 2), z, v.yaw);
        this.player.setVisible(true);
        if (thrown) { this.player.vel.set(v.vel.x * 0.5, 3, v.vel.z * 0.5); this.player.knock = 2.2; v.controls.throttle = 0; }
        this.rig.yaw = v.yaw;
        this.rig.pitch = -0.15;
        this.driveCamMode = this.rig.mode;
        this.rig.mode = 0;
        if (this.onExitVehicle) this.onExitVehicle(v);
    }

    nearestEnterable() {
        const p = this.player.pos;
        let best = null, bd = 4.5;
        for (const v of this.vehicles) {
            // (sbs-hd-vehicles: a boat is reached from the shore or the pier a little further off)
            const d = v.group.position.distanceTo(p) - (v.hw || 1) - (v.type === 'boat' ? 2.5 : 0);
            if (d < bd) { bd = d; best = v; }
        }
        if (this.traffic) {
            const t = this.traffic.nearestCar(p, bd + 0.5);
            if (t && (!best || t.dist < bd)) return { traffic: t.car };
        }
        if (this.parked) {
            const pc = this.parked.nearest(p, Math.min(bd, 4));
            if (pc && (!best)) return { parked: pc };
        }
        return best ? { vehicle: best } : null;
    }

    tryEnter() {
        const n = this.nearestEnterable();
        if (!n) return;
        if (n.vehicle) {
            // (whoever was at the wheel is not left counted in the seat: carseq.js pulls them out first)
            n.vehicle.hasDriver = false;
            this.enterVehicle(n.vehicle);
            if (!n.vehicle.owned && !n.vehicle.rental && this.police) this.police.crime('theft', this.player.pos);
        } else if (n.traffic) {
            const car = this.traffic.takeOver(n.traffic, this);
            if (car) { this.enterVehicle(car); if (this.police) this.police.crime('carjack', this.player.pos); if (this.peds) this.peds.scare(this.player.pos, 20); }
        } else if (n.parked) {
            const car = this.parked.takeOver(n.parked, this);
            if (car) { this.enterVehicle(car); if (this.police) this.police.crime('theft', this.player.pos); }
        }
    }

    resetVehicle(quiet = false, fromWater = false) {
        const v = this.vehicle;
        if (!v || !v.place) return;
        if (v.type !== 'car' && v.reset) { v.reset(); return; }
        const g = v.group.position;
        const nr = this.world.plan.nearestRoad(g.x, g.z, 800);
        if (!nr) return;
        const s = this.laneSpot(nr.edge, nr.t);
        // face the way the car was facing, along the road (out of the water: away from it)
        let yaw = s.yaw;
        let flip = Math.abs(wrapAngle(v.yaw - yaw)) > Math.PI / 2;
        if (fromWater) {
            const ahead = (a) => this.world.groundAt(s.x + Math.sin(a) * 40, s.z + Math.cos(a) * 40);
            flip = ahead(yaw + Math.PI) > ahead(yaw);
        }
        if (flip) {
            yaw = wrapAngle(yaw + Math.PI);
            const A = this.world.plan.nodes[nr.edge.a], B = this.world.plan.nodes[nr.edge.b];
            const dx = (B.x - A.x) / nr.edge.len, dz = (B.z - A.z) / nr.edge.len;
            const cls = ROAD_BY_ID[nr.edge.cls];
            const off = cls.lanes === 2 ? cls.laneW * 1.5 : cls.laneW * 0.5;
            s.x += dz * off * 2; s.z -= dx * off * 2;
        }
        // (round 28: nothing left where the car is set down: a traffic car in that lane, or a parked car standing out
        // into it, overlapped the reset car and the push apart threw it in the air)
        if (this.traffic && this.traffic.agents) for (const t of this.traffic.agents.slice()) if ((t.x - s.x) ** 2 + (t.z - s.z) ** 2 < 49 && this.traffic.remove) this.traffic.remove(t);
        if (this.parked && this.parked.near && this.parked.hide) this.parked.near(s.x, s.z, 4, (c) => { if (Math.hypot(c.x - s.x, c.z - s.z) < 3) this.parked.hide(c); });
        v.place(s.x, CITYMAP ? this.world.groundAt(s.x, s.z, s.y + 1.2) : this.world.groundAt(s.x, s.z), s.z, yaw);      // (round 22, a city: the street's own height, not a deck over it)
        if (this.activities) this.activities.airborne = false;
        if (v === this.ownCar || v.owned) v.repair();
        if (!quiet) this.ui.message('Back on the road', 1.5);
    }

    // ------------------------------------------------------------------ events
    onCrash(car, impact, px, py, pz) {
        if (this.crashFx) this.crashFx.onCrash(car, impact, px, py, pz);
        if (car === this.vehicle && car.type === 'bike' && impact > 8) {
            this.ui.message('Off the bike!', 2);
            this.exitVehicle(true);
        }
        if (car === this.vehicle && car.type === 'heli') {
            // (sbs-hd-vehicles: it falls burning; game/airsea/ throws the player clear when it hits the ground)
            this.ui.big('GOING DOWN', 2.5);
            if (this.audio) this.audio.impact(24, true);
            this.rig.addShake(1.2);
            return;
        }
        if (car === this.vehicle && car.type === 'plane') {
            this.ui.big('CRASHED', 2.5);
            this.ui.message('A new aircraft is waiting on the apron', 3);
            if (this.audio) this.audio.impact(30, true);
            this.rig.addShake(1.5);
            return;
        }
        if (car === this.vehicle) {
            if (impact > 8) this.crashStepsUntil = this.realTime + 1;      // (round 12: fewer physics catch-up steps for a second, see the frame)
            this.rig.addShake(Math.min(1, impact / 20));
            if (this.audio) this.audio.impact(impact, true);
        } else if (this.audio) {
            // from where it happens (the spatial pool does the distance and the buildings)
            this.audio.at(car.group.position).impact(impact, false);
        }
        if (this.peds && impact > 6) this.peds.scare(car.group.position, 25);
        // a wall that was hit hard enough gives way (game/destruction.js)
        if (this.destruction) this.destruction.crash(car, impact, px, py, pz);
    }

    takeStandby(pc) { return takeStandby(this, pc); }

    onParkedHit(pc, car) {
        if (!this.parked || pc.taken) return false;
        // (hit by a car that is not the player's, often a patrol car a hundred metres off, where no
        // full body was grown ahead: the parked car stays the solid thing it is until the worker
        // has grown one, a tenth of a second or so, instead of this frame growing it, 40 to 140 ms)
        if (car !== this.vehicle && !prebuild.want(pc.kind, 0, WAKE_WANT)) return false;
        const woke = this.parked.takeOver(pc, this);
        woke.npcBrake = true;
        woke.controls.brake = 1; woke.controls.handbrake = 1;
        return true;
    }

    onProp(col, speed, car) {
        const p = col.prop;
        if (!p || p.broken || MINI) return;       // (the Mini edition: street furniture stays put, a solid thing to hit)
        p.broken = true;
        col.alive = false;
        if (p.field) p.field.hide(p.index);
        this.debris.spawn(p, p.mat || this.world.city.propMat, car.vel, col.phys.mass);
        if (car === this.vehicle) {
            this.rig.addShake(Math.min(0.4, speed / 30));
            if (this.audio) this.audio.knock(col.phys.mass, propMaterial(p));
        } else if (this.audio) this.audio.at(col.x, (col.y0 || 0) + 0.5, col.z).knock(col.phys.mass, propMaterial(p));
    }

    // ------------------------------------------------------------------ pause and save
    // mapOnly (round 14, the M key or the gamepad's Back): the pause screen shows only the
    // map, filling the window (style.css #pause.fullmap); the game is paused just the same.
    pause(mapOnly = false) {
        if (this.state !== 'playing') return;
        this.state = 'paused';
        this.ui.stack = [];
        this.mapOnly = !!mapOnly;
        document.getElementById('pause').classList.toggle('fullmap', this.mapOnly);
        this.ui.show('pause');
        this.ui.showHud(false);
        this.ui.pauseNote('');
        if (this.weapons) this.weapons.wheel.hide(false);
        this.input.clearButtons();
        this.input.releaseLock();
        document.getElementById('app').classList.add('paused');       // (panels opened from the pause menu blur the world too)
        const pp = this.playerPos();
        this.ui.maps.openOn(pp.x, pp.z);
        this._blipT = -1;
        this.drawPauseMap();
        this.pauseDraw = 3;
        if (this.mapOnly) document.getElementById('bigmap').focus();      // (arrow keys and the left stick move its pointer)
        if (this.audio) this.audio.setMuted(true);
    }
    // From the full-screen map to the whole pause menu (its "Pause menu" button).
    mapToMenu() {
        if (this.state !== 'paused' || !this.mapOnly) return;
        this.mapOnly = false;
        document.getElementById('pause').classList.remove('fullmap');
        this.drawPauseMap();
        this.ui.focusFirst();
    }
    // Round 20: the window has been hidden for a while (core/background.js): what can be made again is let go. The land
    // beyond the nearest ring, the terrain's meshes out of reach, props of opened buildings, spare pooled bodies. All of
    // it comes back through the usual streaming once the game is shown again (the pause menu is up meanwhile).
    releaseMemory(why = '') {
        const w = this.world, out = { why, chunks: 0, terrain: 0 };
        if (!w || !w.city) return out;
        const P = this.playerPos ? this.playerPos() : this.camera.position;
        if (w.city.stream && w.city.stream.release) out.chunks = w.city.stream.release(P.x, P.z);
        if (w.city.terrain && w.city.terrain.release) out.terrain = w.city.terrain.release(this.camera.position);
        try { if (this.interiors && this.interiors.trim && !(this.interiors.list && this.interiors.list.some((o) => o.near))) this.interiors.trim(); } catch (e) { /* kept */ }
        this.lastRelease = out;
        return out;
    }
    resume() {
        this.state = 'playing';
        this.mapOnly = false;
        document.getElementById('pause').classList.remove('fullmap');
        document.getElementById('app').classList.remove('paused');
        this.ui.stack = [];
        this.ui.hideAll();
        this.ui.showHud(true);
        this.canvas.focus();
        this.input.clearButtons();     // the click on Resume is not a shot
        this.input.capture();
        if (this.audio) this.audio.setMuted(false);
    }

    // Every postcard on the map (forty on the old island, three in each newer district, one
    // in each square kilometre that had none: activities.js, activities_county.js, activities_map.js).
    totalCards() { const A = this.activities; return A && A.map ? A.map.totalCards() : 40; }
    playerPos() { return this.mode === 'drive' && this.vehicle ? this.vehicle.group.position : this.player.pos; }

    // What the maps show: every system's places. The list is made ten times a second
    // at most and the same array handed out in between; blipVersion changes when its
    // contents do (the minimap is drawn again only then, or when the player moves).
    blips() {
        const now = this.realTime;
        // (round 20: six times a second, was ten: every system makes its blips as new objects each time, 17 KB a frame;
        // round 23: four times a second)
        if (this._blips && this._blipT >= 0 && now - this._blipT < 0.25 && now >= this._blipT) return this._blips;
        this._blipT = now;
        const out = this._blips || (this._blips = []);
        out.length = 0;
        for (const s of this.systems) {
            if (!s.blips) continue;
            const n0 = out.length;
            s.blips(out);
            // (systems that say nothing about the kind of place)
            const cat = s === this.police || s === this.officers ? 'police' : 'other';
            for (let i = n0; i < out.length; i++) if (!out[i].cat) out[i].cat = cat;
        }
        if (this.ownCar && this.vehicle !== this.ownCar) out.push({ x: this.ownCar.group.position.x, z: this.ownCar.group.position.z, color: '#6dffb0', size: 4, edge: true, cat: 'mycar', label: 'Your car', kind: 'your car' });
        // every place has a name and a kind (the big map's tooltip shows them): what a
        // system left out comes from its category
        for (let i = 0; i < out.length; i++) {
            const b = out[i], c = CATS[b.cat] || CATS.other;
            if (!b.label) { const k = c.kind || c.name; b.label = k.charAt(0).toUpperCase() + k.slice(1); }
            if (!b.kind) b.kind = c.kind || '';
        }
        let sum = out.length;
        for (let i = 0; i < out.length; i++) { const b = out[i]; if (!b.color) b.color = '#ffffff'; sum += b.x * 1.31 + b.z * 0.77 + b.color.charCodeAt(1) + b.color.charCodeAt(3); }
        if (sum !== this._blipSum) { this._blipSum = sum; this.blipVersion = (this.blipVersion || 0) + 1; }
        return out;
    }

    drawPauseMap() {
        const p = this.playerPos();
        this.ui.drawBigMap(p.x, p.z, this.heading, this.blips(), this.nav);
        const cards = this.progress.postcards.length;
        const m = Math.floor(this.playTime / 60);
        // (what the whole map holds: activities_map.js adds postcards, packages and ramps)
        const A = this.activities, M = A && A.map, done = M ? Object.keys(this.progress.acts || {}).length : 0;
        const extra = M ? `<span class="chip">Hidden packages <b>${(this.progress.packages || []).length}/${M.packages.length}</b></span><span class="chip">Places tried <b>${done}/${M.sites.length}</b></span>` : '';
        document.getElementById('pausestats').innerHTML = `<span class="chip money">Money <b>$${Math.round(this.money).toLocaleString('en-US')}</b></span><span class="chip">Postcards <b>${cards}/${this.totalCards()}</b></span><span class="chip">Stunt jumps <b>${this.progress.stunts.length}/${A ? A.ramps.length : 10}</b></span>${extra}${this.property ? this.property.chip() : ''}<span class="chip">Played <b>${m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`}</b></span>`;
        if (this.skills) this.skills.pauseShow();
        this.pauseDraw = 3;
    }

    // Before a new game: the game in the autosave slot is copied into the first free save
    // slot (as it was, its date too), so that the new game's first autosave does not take
    // the only copy of it. Returns the slot, or null.
    keepAutosave() {
        const prev = loadGame('auto');
        if (!prev) return null;
        const free = listSaves().find((s) => s.slot !== 'auto' && s.empty);
        if (free) {
            const r = importSave(JSON.stringify(prev), free.slot);
            if (r.ok && this.ui.toast) this.ui.toast(`Your last game was kept in ${free.name}`, { icon: 'save', key: 'keep', secs: 4 });
            return r.ok ? free.slot : null;
        }
        // (every slot taken: a copy beside the autosave, which an export or the next version can offer)
        try { localStorage.setItem('sbs.save.v1.previous', JSON.stringify(prev)); } catch (e) { return null; }
        if (this.ui.toast) this.ui.toast('Every save slot is taken: your last game was kept as a backup copy', { icon: 'save', key: 'keep', secs: 4 });
        return 'previous';
    }

    // Write a save. slot: 'auto' (the autosave), 'slot1', 'slot2', 'slot3'. Every
    // failure is shown: in play by the saving mark and a notification, in the menus by
    // the caller (this.saveOk says how it went).
    save(slot = 'auto', quiet = false) {
        const v = this.vehicle;
        let pos = null;
        if (v && v.type === 'car') pos = { x: v.group.position.x, z: v.group.position.z, yaw: v.yaw };
        else if (this.ownCar) pos = { x: this.ownCar.group.position.x, z: this.ownCar.group.position.z, yaw: this.ownCar.yaw };
        // (on the shooting range the clock shows a fixed midday: the real hour is kept there)
        const hour = this.range && this.range.active ? this.range.back.hour : this.hour;
        const P = this.playerPos();
        const L = this.loadouts[this.who];
        const summary = { who: (L && L.name) || 'Player', place: this.world.districtName(P.x, P.z), money: Math.round(this.money), playTime: Math.round(this.playTime) };
        // (the crimes' and the cast's own state: crime/crimes.js, roster.js)
        const more = {};
        if (this.crimes) more.crimes = this.crimes.serialize();
        if (this.roster) more.roster = this.roster.serialize();
        if (this.style) { more.style = this.style.serialize(); summary.wearing = this.style.describe(this.who); }
        if (this.police) more.police = { wanted: this.police.wanted, gunCrime: !!this.police.gunCrime };
        if (this.property) more.property = this.property.serialize();
        if (this.venues) more.venues = this.venues.serialize();
        if (this.skills) more.skills = this.skills.serialize();
        if (this.body) more.body = this.body.serialize();
        if (this.sidelife) more.sidelife = this.sidelife.serialize();
        // (the player's own waypoint; an objective's is set again by whatever set it)
        const wp = this.nav && this.nav.waypoint;
        if (wp) more.nav = { x: Math.round(wp.x), z: Math.round(wp.z), label: wp.label };
        if (this.phone) more.phone = this.phone.serialize();      // (messages, read marks, the call log: phone.js)
        if (this.social) more.social = this.social.serialize();   // (the feed's last 50 posts, followers, fame: social/social.js)
        this.saveOk = saveGame({ money: this.money, econ: ECON_YEAR, hour, pos, progress: this.progress, car: this.carConfig, playTime: this.playTime, characters: this.loadouts.map((l) => l.serialize()), character: this.who, summary, wrecked: this.destruction ? this.destruction.serialize() : [], ...more }, slot);
        this.autosave = 0;
        if (!quiet && this.state === 'playing') this.ui.saving(this.saveOk, this.saveOk ? '' : `The game could not be saved. ${storageErrorText()}`);
        return this.saveOk;
    }

    // An automatic save at the next safe moment (now, if this is one): after a mission
    // or an activity, after buying something, on entering a building, on switching
    // character. Nothing is saved while "Autosave" is Off in the settings.
    autosaveSoon(reason = 'event') {
        if (this.settings.autosave === 0) return false;
        if (this.state === 'garage' || this.state === 'gunshop' || this.state === 'bodyshop' || this.state === 'workshop' || this.state === 'modal') { this.save('auto', true); return this.saveOk; }
        this.wantSave = reason;
        return true;
    }
    // Not in the air, not sinking, not during a scripted car sequence, not dead or
    // being arrested.
    safeToSave() {
        if (this.state !== 'playing') return false;
        const w = this.weapons;
        if (w && (w.down || w.health <= 0)) return false;
        if (this.police && this.police.wanted > 0 && this.police.bustTimer > 0) return false;
        if (this.people && this.people.seq && this.people.seq.active) return false;
        if (this.sunk > 0 || this.sinkFade) return false;
        if (this.activities && this.activities.airborne) return false;
        const v = this.vehicle;
        if (this.mode === 'drive' && v) {
            if (v.groundedCount === 0 || v.airTime > 0.15 || v.inWater > 0) return false;
        } else {
            const p = this.player;
            if (!p.onGround || p.swimming || p.knock > 0) return false;
        }
        return true;
    }

    // ------------------------------------------------------------------ loop
    run() {
        const gl = this.renderer.getContext();
        this.pacing = new Pacing();
        if (MINI) this.pacing.atLeast = true;      // (round 29: 30 a second or more, on an even pace: render/pacing.js)
        this.bg = new Background(this);      // round 20: no frames while hidden, few while unfocused and paused (core/background.js)
        this.errorLog = [];      // what went wrong in a frame (the last twenty), for whoever reports it
        const errTimes = [];
        const loop = (stamp) => {
            // a lost context can be noticed here before its event arrives: drawing with
            // it would only throw
            if (!this.stopped && gl.isContextLost && gl.isContextLost()) this.contextLost();
            if (this.stopped) return;      // context lost, fatal error or restarting
            requestAnimationFrame(loop);
            if (!this.bg.gate(stamp)) return;      // round 20: in the background
            try {
                this.frame(stamp || performance.now());
            } catch (e) {
                // One frame that throws does not end the game: it is written down and the next frame runs. Only errors that
                // keep coming (more than ten in five seconds: the game is not getting anywhere) stop it, with the cause on the screen.
                console.error(e);
                const now = performance.now();
                this.errorLog.push({ at: Math.round(this.realTime), text: String(e && e.stack || e).slice(0, 700) });
                if (this.errorLog.length > 20) this.errorLog.shift();
                errTimes.push(now);
                while (errTimes.length && now - errTimes[0] > 5000) errTimes.shift();
                if (errTimes.length > 10) {
                    this.stopped = true;
                    window.__NH_fatal('SBS - Sandbox Simulator stopped', 'Something keeps going wrong in the game. Reload the page to continue from your last save (the game saves every minute and when you save from the pause menu). If you report this, include the lines below.', this.errorLog.slice(-3).map((x) => x.text).join('\n---\n'));
                } else if (now - (this.errToastAt || -1e9) > 15000) {
                    this.errToastAt = now;
                    try { this.ui.message('Something small went wrong and the game carried on.', 3); } catch (e2) { /* the message is not essential */ }
                }
            }
        };
        this.loop = loop;
        requestAnimationFrame(loop);
    }

    // The graphics context came back after a reset (main.js): the loop starts again where it stopped. three.js builds its own
    // state again; programs and textures go to the card again as they are drawn.
    resumeLoop() {
        if (!this.stopped || !this.lostHandled || !this.loop) return false;
        this.lostHandled = false; this.stopped = false;
        this.clock.getDelta();
        requestAnimationFrame(this.loop);
        return true;
    }

    // Compile every shader the scene needs now, so that none is compiled in the middle of
    // play (a compile is a long frame). Called behind the loading screen and again when a
    // game starts (the player's car and the first people exist only then).
    //  - compiled for the target the frames are drawn into: a program for the float
    //    target of the post-processing is not the one for the screen;
    //  - things hidden until they are needed (rain, muzzle flashes, tracers, smoke,
    //    debris, the gun) are shown for the compile; lights stay as they are, their
    //    number is part of every program.
    warmShaders() {
        // the frame pipeline draws one whole frame with every pass on and everything shown:
        // the scene's programs, the shadow maps' and its own (render/pipeline.js)
        if (POTATO) potatoTick(this.scene, 0);      // (round 15: the simple materials first, so that their programs are the ones compiled here)
        if (this.post && this.post.warmUp && !this.post.failed) { try { this.post.warmUp(this.scene, this.camera); } catch (e) { console.warn(e); } return; }
        const warm = this.post && this.post.warmTarget ? this.post.warmTarget() : null;
        const hidden = [];
        this.scene.traverse((o) => { if (o.visible === false && !o.isLight) { hidden.push(o); o.visible = true; } });
        try { this.renderer.setRenderTarget(warm); this.renderer.compile(this.scene, this.camera); } catch (e) { /* compiled lazily */ } finally { this.renderer.setRenderTarget(null); for (const o of hidden) o.visible = false; }
    }

    // The programs the scene needs that are not compiled yet, compiled now (none, normally:
    // a safety net for game start; nothing is drawn).
    compileMissing() {
        const warm = this.post && this.post.warmTarget ? this.post.warmTarget() : null;
        const hidden = [];
        this.scene.traverse((o) => { if (o.visible === false && !o.isLight && !o.userData.noWarm) { hidden.push(o); o.visible = true; } });
        try { this.renderer.setRenderTarget(warm); this.renderer.compile(this.scene, this.camera); } catch (e) { /* compiled lazily */ } finally { this.renderer.setRenderTarget(null); for (const o of hidden) o.visible = false; }
    }

    // What the pause menu's "Performance report" shows: the device, the settings and where
    // the time of the frames went (core/perf.js), as text to copy.
    perfReport() {
        const s = this.settings, info = this.renderer.info;
        let device = '';
        try { device = this.tuner && this.tuner.summary ? this.tuner.summary() : ''; } catch (e) { device = ''; }
        const head = [
            `Performance report, build ${window.__NH_BUILD || '?'}, ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`,
            device,
            `Settings: quality ${s.quality}, resolution ${Math.round(this.resScale * 100)} % (set ${Math.round(s.resScale * 100)} %, automatic ${s.autoRes ? 'on' : 'off'}), shadows ${s.shadows ? 'on' : 'off'}, draw distance ${s.drawDistance} m, traffic ${Math.round(s.traffic * 100)} %, people ${Math.round(s.people * 100)} %, soft-body cars ${s.softBody ? 'on' : 'off'}.`,
            `Picture ${this.renderer.domElement.width} x ${this.renderer.domElement.height}, ${info.render.calls} draw calls, ${Math.round(info.render.triangles / 1000)}k triangles, ${info.programs ? info.programs.length : 0} shader programs, ${info.memory.textures} textures, ${info.memory.geometries} geometries, ${this.vehicles.length} vehicles${this.soft ? ` (${this.soft.cars.length} soft)` : ''}.`,
        ].filter(Boolean).join('\n');
        // the passes of the frame and the graphics memory, from the renderer's own books (render/)
        let extra = '';
        try {
            const r = this.post && this.post.report ? this.post.report() : null;
            if (r && r.passes.length) extra += `\nFrame passes (script ms, draw calls, triangles): ${r.passes.filter((p) => p.ran).map((p) => `${p.name} ${p.cpuMs.toFixed(1)}/${p.calls}/${Math.round(p.triangles / 1000)}k`).join(', ')}. Drawn at ${r.usedWidth} x ${r.usedHeight}; render targets ${(r.targetBytes / 1048576).toFixed(0)} MB.`;
            if (this.gpuMem) extra += '\n' + this.gpuMem.text();
        } catch (e) { /* the report does without */ }
        return this.perf.report(head) + extra;
    }

    // The graphics context was lost: stop drawing and keep what can be kept.
    contextLost() {
        if (this.lostHandled) return this.lostSaved;
        this.lostHandled = true;
        this.stopped = true;
        this.lostSaved = false;
        if (this.state === 'playing' || this.state === 'paused' || this.state === 'gunshop' || this.state === 'modal') { this.save('auto', true); this.lostSaved = !!this.saveOk; }
        return this.lostSaved;
    }

    // stamp: the refresh's timestamp when the browser's loop calls (a test that steps frames by hand passes none)
    frame(stamp) {
        // the frame-rate limit, at an even pace (render/pacing.js): not this refresh
        const capNow = this.tuner ? this.tuner.cap(this) : this.settings.fpsCap > 0 ? this.settings.fpsCap : 0;
        if (stamp !== undefined && this.pacing && !this.pacing.tick(stamp, capNow)) return;
        const t0 = performance.now();
        const P = this.perf;
        const interval = this.lastFrameAt ? t0 - this.lastFrameAt : 16.7;
        this.lastFrameAt = t0;
        // (round 31: the frame budget, core/spread.js: how much of this frame the world's building work may take)
        FB.begin(t0, capNow, interval);
        let pt = t0;
        if (this.pendingResize) { this.pendingResize = false; if (this.resize() !== false) P.note('picture resized'); }
        let dt = this.clock.getDelta();
        this.rawDt = dt;
        // (round 29, the Mini edition) the world's step is a whole number of the screen's refreshes: a frame on screen for
        // two refreshes moves the world 2/60 s, never 1.9 or 2.1 (the clock's jitter), so motion is even and the cars'
        // fixed 1/60 s physics takes the same two steps every frame instead of one now and three next
        if (MINI && stamp !== undefined && this.pacing && this.pacing.measured && dt < 0.2) { const p = this.pacing.period / 1000; dt = Math.max(1, Math.round(dt / p)) * p; }
        if (dt > 0.2) dt = 0.2;
        if (this.timeScale) dt *= this.timeScale;      // slow motion, for the tests' frame sequences
        // SLOW-MOTION MOMENTS (game/slowmo.js): the world's time slows for a big moment (1 when none)
        if (this.slowmo) dt *= this.slowmo.tick(this.rawDt);
        this.realTime += dt;
        const input = this.input;
        input.poll();
        if (input.consume('fps')) { this.fpsShown = !this.fpsShown; this.ui.toggleFps(this.fpsShown); }
        if (input.consume('graph')) this.graph.toggle();      // (round 20) F3: the frame-time graph
        // (the phone: T takes it out and puts it away; while it is out it has the keys and the world runs slower)
        const phoneSlow = this.phone ? this.phone.frame(dt, input) : 1;
        // PHOTO MODE (round 12, photomode.js): F2 in and out; while it is on the state is 'photo' (the world stands still)
        if (this.photo) this.photo.frame(this.rawDt, input);
        if (this.state === 'playing') {
            if (input.consume('pause')) this.pause();
        } else if (this.state === 'paused') {
            // (an Esc that arrives just after the mouse capture was released is the same press)
            const fresh = this.pausedByLock && performance.now() - this.pausedByLock < 400;
            if (input.consume('pause') && !fresh) { if (this.ui.current === 'pause') this.resume(); else this.ui.pop(); }
            if (input.consume('map') && this.ui.current === 'pause') this.resume();
            // a route set on the big map that was not found at once: go on with it, a
            // few hundred junctions a frame, and show it when found
            if (this.nav && this.nav.searching && this.nav.pump() && this.ui.current === 'pause') { this._blipT = -1; this.drawPauseMap(); }
        } else if (this.state === 'title') {
            if (input.consume('pause') && this.ui.current !== 'title') this.ui.pop();
        } else if (this.state === 'garage') {
            if (input.consume('pause') && this.garage) this.garage.close();
        } else if (this.state === 'gunshop') {
            if (input.consume('pause')) this.gunshop.close();
        } else if (this.state === 'bodyshop') {
            if (input.consume('pause')) this.bodyshop.back();
        } else if (this.state === 'workshop') {
            /* (Esc is read by the garage's frame: workshop.js) */
        } else if (this.state === 'modal') {
            // a window over the running game: a panel of the buildings (game/panel.js) or a screen
            // some other system opened (a shop of crime/record.js): Esc closes it
            if (input.consume('pause') && this.modal) this.modal.close();
        }
        const playing = this.state === 'playing';
        if (!playing && this.interiors) this.interiors.idle();      // (takes in the map's buildings a few at a time)
        this.frameDt = dt;
        // (the gamepad in the menus; in play its held-button guard is let go, so the first look
        // at the pad when the next screen opens only notes what is held)
        if (!playing) this.ui.padMenu(input.gp, this.rawDt); else this.ui.padPrev = null;
        // back in play from a screen (pause, a shop, the garage, a switch): a key that
        // chose a button there (Enter, which is also 'get in') is not acted on in play
        if (playing && this.lastState !== 'playing' && this.lastState !== undefined) {
            input.edges.clear();
            // and the mouse is the game's again: a shop, the garage, a panel indoors and a mission's
            // screens let it go for their buttons and only Resume took it back, so after
            // them the pointer stayed on screen and the view stopped turning at the window's edge
            input.capture();
            // (and the pointer's way to the button that closed the screen is not a turn of the view)
            input.state.lookX = 0; input.state.lookY = 0;
        }
        // a screen over the game closes the character wheel (left open, letting go of Z
        // after Resume would switch character); the flight of a switch keeps it
        if (!playing && this.state !== 'switch' && this.roster && this.roster.wheel.open) this.roster.wheel.reset();
        this.lastState = this.state;
        // (the character wheel slows the world while it is open, and takes the number keys
        // before the weapons do; the flight between two characters runs the world itself)
        let slow = playing && this.roster ? this.roster.wheel.update(dt, input) : 1;
        // (so does the weapon wheel)
        if (playing && this.weapons) slow = Math.min(slow, this.weapons.begin(dt, input));
        if (playing) slow = Math.min(slow, phoneSlow);
        pt = P.lap('input', pt);
        // ROUND 16: the animation schedule by distance (core/animlod.js): this frame's real time, the camera, the draw distance
        animLod.begin(this.rawDt, this.camera.position, this.quality.drawDistance, this.mode === 'drive' ? this.vehicle : null);
        if (playing) this.updatePlay(dt * slow);
        else if (this.state === 'switch') this.roster.wheel.updateFly(dt, input);
        else if (this.state === 'title') { this.updateTitleCam(dt); if (this.stats.frames > 90 && !this.soft && !(this.tuner && this.tuner.bench)) softbodyWarm(this); }
        else if (this.state === 'garage' && this.garage) this.garage.update(dt);
        else if (this.state === 'gunshop') this.gunshop.update(dt);
        else if (this.state === 'modal' && this.modal && this.modal.update) this.updateModal(dt);
        else if (this.state === 'bodyshop') this.bodyshop.tick(dt);
        else if (this.state === 'workshop' && this.workshop) this.workshop.frame(dt);
        // (soft cars' bodies follow their cages a few thousand vertices a frame: vehicles/cage.js)
        // (round 20: timed in three parts, so that a long frame names which of them it was)
        { const ct = P.now(); pumpCrumples(this.vehicle, this.vehicles); const c1 = P.lap('car bodies: crumple', ct); const did = flushDents(1, this.vehicle); const c2 = P.lap('car bodies: dents', c1); if (!did || c2 - ct < 1.5 || (this.stats.frames & 1)) flushSoftCages(this.vehicle); P.lap('car bodies: skin', c2); }
        // (round 20: where the player is, for the roads after a fast travel: world/city.js anchor)
        if (this.world.city) this.world.city.anchor = this.mode === 'drive' && this.vehicle && this.vehicle.pos ? this.vehicle.pos : this.player && this.player.pos ? this.player.pos : null;
        if (CITYMAP) this.world.tubeAt = this.playerPos();      // (round 22: for the tunnels under a river, world.js)
        if (this.world.water) this.world.water.vehicles = this.vehicles;      // (round 30: the boats' rings on the water)
        this.world.update(playing ? dt * slow : this.state === 'title' || this.state === 'garage' || this.state === 'gunshop' || this.state === 'switch' || this.state === 'bodyshop' || this.state === 'workshop' || (this.state === 'modal' && this.modal && this.modal.update) ? dt : 0, this.camera.position, this.hour, this.quality);
        pt = P.now();
        if (playing) this.updateHud(dt);
        pt = P.lap('hud', pt);
        if (this.audio) this.audio.update(dt, this);
        pt = P.lap('audio', pt);
        this.ui.tick(this.rawDt > 0.2 ? 0.2 : this.rawDt);
        this.world.city.fadeNear(this.camera.position);
        pt = P.lap('ui', pt);
        const script = pt - t0;
        this.lastScript = script;
        // paused: the world stands still under the blurred pause menu, so it is drawn
        // only when something could have changed it (the first frames, a resize, a
        // setting, a device measurement in the settings)
        const still = this.state === 'paused' && !(this.pauseDraw > 0) && !(this.tuner && this.tuner.bench);
        if (this.pauseDraw > 0) this.pauseDraw--;
        if (this.clothLogos) this.clothLogos.update(this.camera);      // ROUND 12 LOGOS: placed on the posed figures (clothlogos.js)
        if (POTATO) potatoTick(this.scene, this.stats.frames);
        if (MINI && !POTATO) (this._recv || (this._recv = new RecvShadowSweep(this.scene))).frame();      // (round 29: one shadow flag per material, render/recvshadow.js)      // (round 15: simple lit materials on weak laptops, render/potato.js)
        if (this.noDraw) { /* tests: the game's own code at full speed, nothing drawn */ }
        else if (still) { /* the picture on screen is still right */ }
        else if (this.post) this.post.render(this.scene, this.camera, this.world.sky.night);
        else this.renderer.render(this.scene, this.camera);
        if (this.photo && this.state === 'photo') this.photo.afterDraw();      // PHOTO MODE: depth of field, look, frame (photomode.js)
        if (this.slowmo && this.slowmo.on) this.slowmo.afterDraw();      // SLOW-MOTION MOMENTS: the motion-blur trail (slowmo.js)
        pt = P.lap('draw', pt);
        FB.end(pt);
        // (round 31: the watchdogs, a few a frame within their budget; none but an overdue one on a frame that is full already)
        if (this.watchSet) { this.watchSet.frame(this.rawDt > 0.2 ? 0.2 : this.rawDt, playing, pt - t0 > 750 / (capNow > 0 ? capNow : 60)); pt = P.lap('watchdogs', pt); }
        input.endFrame();
        if (this.settings.perfGraph || this.graph.shown) this.graph.frame(interval, P, playing);      // (round 20, F3: before perf clears the frame's parts)
        if (playing && this.report) this.report.ring.push(interval);      // (round 22: the last minute's frame times for the support report)
        P.frame(interval, script, this.renderer, playing);
        this.fpsMeter(interval, playing);
        this.measure(dt, performance.now() - t0);
        aiFrame(this, interval, performance.now() - t0);
    }

    // The graphics chip's time, kept with the device (settings.device.gpu) so that a report from a machine says what a
    // frame really costs there: the figure, the slowest 5 %, and what was being drawn. Written to the saved settings at most every 30 s.
    recordGpu(gs) {
        const s = this.settings, now = this.realTime || 0;
        if (!s.device || typeof s.device !== 'object') return;
        const r = this.post && this.post.pipeline ? this.post.pipeline.report() : null;
        const rec = { ms: Math.round(gs.mean * 10) / 10, p95: Math.round(gs.p95 * 10) / 10, max: Math.round(gs.max * 10) / 10, n: gs.n, quality: this.quality.level || this.quality.name, drawn: r ? `${r.usedWidth}x${r.usedHeight}` : '', canvas: r ? `${r.width}x${r.height}` : '', step: this.floorLevel | 0 };
        s.device.gpu = rec;
        if (now - (this._gpuSaved || -1e9) < 30) return;
        this._gpuSaved = now;
        saveSettings(s);
    }

    // The frame counter in the corner (Settings: Frame counter): frames a second over the
    // last few seconds and the slowest 1 % of frames, written twice a second.
    fpsMeter(ms, playing) {
        const el = this._fpsEl || (this._fpsEl = document.getElementById('fpsmeter'));
        if (!el) return;
        // (the graphics chip's own time of the frame, where the browser can measure it: render/gputime.js; asked for only while the counter is shown)
        const gt = this.post && this.post.pipeline && this.post.pipeline.gpuT;
        if (gt) gt.enabled = this.settings.showFps !== false;
        if (!playing || this.settings.showFps === false) { if (!el.classList.contains('hidden')) el.classList.add('hidden'); return; }
        const F = this._fps || (this._fps = { buf: new Float32Array(240), i: 0, n: 0, t: 0 });
        if (!(ms > 0) || ms > 2000) return;
        F.buf[F.i] = ms; F.i = (F.i + 1) % F.buf.length; F.n = Math.min(F.buf.length, F.n + 1); F.t += ms;
        if (F.t < 500 && !el.classList.contains('hidden')) return;
        F.t = 0;
        let fps, low;
        if (MINI) {
            // (round 29: no garbage - a typed copy sorted in place, the same two numbers)
            const T = F.tmp || (F.tmp = new Float32Array(240)), a = T.subarray(0, F.n);
            a.set(F.buf.subarray(0, F.n)); a.sort();
            let sum = 0; for (let i = 0; i < F.n; i++) sum += a[i];
            fps = 1000 / (sum / F.n); low = 1000 / a[F.n - 1 - Math.min(F.n - 1, Math.floor(F.n * 0.01))];
        } else {
        const a = Array.from(F.buf.subarray(0, F.n)).sort((x, y) => y - x);
        let sum = 0; for (const v of a) sum += v;
        fps = 1000 / (sum / a.length); low = 1000 / a[Math.min(a.length - 1, Math.floor(a.length * 0.01))];
        }
        // (the second line, while driving a car: "body: 180 nodes, 1,260 beams, 14 bent, 3 broken", crashfx.js)
        // (the second line: the floor's 1 % low of the last ten seconds and how much has been given up for it)
        const fl = this.tuner && this.tuner.floor;
        const gs = gt && gt.ok && gt.n >= 8 ? gt.stats() : null;
        if (gs) this.recordGpu(gs);
        const html = `<b>${Math.round(fps)}</b> FPS &middot; 1% low ${Math.round(low)}` + (fl ? floorLine(fl, gs) : (gs ? `<br><i>gpu ${gs.mean.toFixed(1)} ms</i>` : '')) + (this.crashFx ? this.crashFx.meterLine() : '');
        // (round 29, Mini: the page's layout is touched only when the counter's text changed)
        if (!MINI || html !== this._fpsHtml) { this._fpsHtml = html; el.innerHTML = html; }
        el.className = fps < 25 ? 'bad' : fps < 45 ? 'ok' : '';
    }

    updatePlay(dt) {
        if (this.world.farCull) this.world.farKeep = this.vehicle ? this.vehicle.group : null;
        const input = this.input, s = input.state;
        this.playTime += dt;
        // autosave: every so many minutes (the settings say how many, or never), and
        // when something asked for one; both wait for a safe moment
        this.autosave += this.frameDt;
        const P = this.perf;
        let pt = P.now();
        const every = (this.settings.autosave ?? 1) * 60;
        if (every > 0 && this.autosave > every) this.wantSave = this.wantSave || 'timer';
        // (the timer's save also waits for a frame that is not already long: it serializes the
        // game and writes it to the browser's storage, on this thread; up to ten seconds)
        if (this.wantSave && this.safeToSave() && (this.wantSave !== 'timer' || (this.lastScript || 0) < 6 || (this.saveWait = (this.saveWait || 0) + this.frameDt) > 10)) {
            this.wantSave = null; this.saveWait = 0;
            const t = P.now();
            this.save('auto');
            P.note(`autosave ${(P.now() - t).toFixed(1)} ms`);
        }
        // (X gives up a crime's lock, search or bar first: crime/crimes.js)
        if (this.nav.waypoint && !(this.crimes && this.crimes.busy()) && input.consume('cancel')) { this.nav.clear('player'); this.ui.toast('Waypoint cleared', { kind: 'nav', key: 'nav', secs: 2 }); }
        if (MINI && !MINI26_DAYNIGHT) { this.hour = 13; input.consume('earlier'); input.consume('later'); }      // (round 26: the Modern look keeps the day's clock)      // (round 15: the Mini edition has one fixed midday)
        else {
        // (round 20: the clock runs at half pace through the golden hours, world/sky.js clockRate)
        this.hour = (this.hour + dt * (24 / (this.settings.dayMinutes * 60)) * this.world.sky.clockRate()) % 24;
        if (input.consume('earlier')) this.hour = (this.hour + 23) % 24;
        if (input.consume('later')) this.hour = (this.hour + 1) % 24;
        }
        if (input.consume('map') && !MINI) { this.pause(true); return; }      // (round 15: no full-screen map in the Mini edition)
        // N: the minimap shows 550 m across, 1.2 km, or 3.5 km (for the long roads of the counties)
        // (on foot with a grenade in the pocket N throws it, game/explosives.js: the key does not do both)
        // (the pad's d-pad right, held, is the zoom alone: 'mapZoom', whatever is in the pocket)
        if (input.consume('mapZoom') || (input.down('KeyN') && !this._zoomHeld && !(this.mode === 'foot' && ((this.progress && this.progress.grenades > 0) || (this.ordnance && this.ordnance.canThrow()))))) { this.mapZoom = this.mapZoom === 1 ? 0.45 : this.mapZoom === 0.45 ? 0.16 : 1; }
        this._zoomHeld = input.down('KeyN');
        // (with a gamepad B also gives up a crime's mini-game: crime/minigame.js reads it then)
        if (!(this.crimes && this.crimes.burglary.mini.active) && input.consume('camera')) this.rig.mode = (this.rig.mode + 1) % 2;
        this.rig.lookBack = input.down('KeyB');
        const v = this.vehicle;
        // (not while down or knocked over: the key would put him back in a car)
        if (input.consume('enter') && !(this.mode === 'foot' && (this.weapons.down || this.player.knock > 0))) {
            if (this.people && this.people.seq.onKey()) { /* an animated sequence took the key (carseq.js) */ }
            else if (this.mode === 'drive') this.exitVehicle();
            else this.tryEnter();
        }
        if (this.mode === 'drive' && v) {
            if (input.consume('lights')) { v.lightsOn = !v.lightsOn; v.lightsManual = true; }
            if (!v.lightsManual) v.lightsOn = this.world.sky.dusk > 0.55 || this.world.weather.fog > 0.4 || !!this.world.weather.lightsNeeded;
            if (input.consume('reset')) this.resetVehicle();
            v.horn = s.horn > 0.5;
            if (v.setControls) v.setControls(s);
            else {
                v.controls.throttle = s.throttle; v.controls.brake = s.brake; v.controls.steer = s.steer; v.controls.handbrake = s.handbrake;
            }
            if (v.crashFx && this.crashFx) this.crashFx.controls(v);        // (an engine that has cut out: crashfx.js)
        }
        // SOFT-BODY HOOK (optional, off unless settings.softBody): see web/src/physics/softbody_game.js
        pt = P.lap('controls', pt);
        if ((this.stats.frames % 20) === 7) { this.prewakeNear(); pt = P.lap('prewake', pt); }
        // (round 31: and not on a frame that is heavy already: one of its steps, a wheel or a suspension, can take 15 ms on a slow
        // processor, and on top of a crowd's or a crash's frame that made the worst frames of a drive; it waits, at most 4 turns)
        if ((this.stats.frames % 4) === 3) { if (pt - this.lastFrameAt < READY_MS || (this._readyWait | 0) >= 4 || this.noSpread) { this._readyWait = 0; readyParked(this); pt = P.lap('ready parked', pt); } else this._readyWait = (this._readyWait | 0) + 1; }      // (round 26: the wheels and welds of the parked cars near, before one is hit: collide.js)      // (round 20: bodies of the cars ahead, grown in the worker before they are needed)
        softbodyFrame(this, dt);
        pt = P.lap('soft body', pt);
        // physics at a fixed rate
        this.acc += dt;
        let steps = 0;
        // ---- round 12 (crash hitch): for a second after the player's car is hit, at most CRASH_STEPS fixed steps a frame. A long
        // crash frame made the next one catch up to 10 steps of the crash's costliest physics, and that one was long in turn (34 to
        // 48 ms of "vehicle physics" frames after a crash on a slow processor); the game slows for a moment instead.
        // (a real crash of the player's car only, impact over 8 m/s: set in onCrash; a scrape along a rail does not count)
        const maxSteps = this.realTime < (this.crashStepsUntil || 0) ? CRASH_STEPS : MAX_STEPS;
        // ---- end round 12 block
        while (this.acc >= STEP && steps < maxSteps) {
            for (const veh of this.vehicles) if (veh.awake !== false) veh.step(STEP);
            if (this.vehicleCollisions) this.vehicleCollisions(STEP);
            this.acc -= STEP;
            steps++;
        }
        if (steps >= maxSteps) this.acc = 0;
        const alpha = this.acc / STEP;
        pt = P.lap('vehicle physics', pt);
        for (const veh of this.vehicles) veh.syncVisual(alpha, dt);
        pt = P.lap('vehicle visuals', pt);
        if (this.mode === 'foot') {
            this.player.update(dt, input, this.rig.yaw, this.vehicles, this.traffic && this.traffic.agents);
            // through the eyes: the figure is not drawn on screen (its own legs would
            // fill the view) but still casts its shadow
            this.player.setGhost(this.rig.mode === 1);
            const n = this.nearestEnterable();
            // (r15 polish: a parked or traffic car the player is next to may be taken in a moment: its full body is asked
            // for now, so that taking it does not grow the body in that frame, 50-85 ms; a no-op when it is ready)
            if (n && (n.parked || n.traffic)) prebuild.want((n.parked || n.traffic).kind, 0, NEAR_WANT);
            let hint = '';
            if (n && n.vehicle) hint = n.vehicle.owned ? 'F: get in your car' : n.vehicle.rental ? `F: take the ${n.vehicle.name} (free to use)` : 'F: get in (not yours: the police will want a word)';
            else if (n) hint = 'F: take this car (not yours: the police will want a word)';
            this.ui.hint(hint);
        } else this.ui.hint('');
        pt = P.lap('player', pt);
        const half = this.halfSys, odd = this.stats.frames & 1;
        for (const sys of this.systems) if (sys.update) {
            // (the last step of the floor: the big simulations take every second frame, with the time of both)
            if (half && half.indexOf(sys) >= 0) { if (odd) { sys._lagDt = (sys._lagDt || 0) + dt; continue; } sys.update(dt + (sys._lagDt || 0), this); sys._lagDt = 0; }
            // ---- round 20 (drive): a frame that is long already does not also take the ambient simulations' turn. The
            // worst frames of a drive were often two or three unrelated things in one frame (animals 12 ms and people
            // 11 ms; parked cars 15 ms and an activity 6 ms). Once SPREAD_MS of the frame are spent, a simulation of
            // SPREADABLE (townsfolk, animals, parked cars, places, weather on people, swamp flora: none reads a key)
            // waits for the next frame and takes the time of both there; never two frames running.
            else if (SPREADABLE.has(sys.constructor.name)) {
                if (!(sys._lagDt > 0) && pt - this.lastFrameAt > SPREAD_MS && !this.noSpread) { sys._lagDt = dt; this.spreadCount = (this.spreadCount || 0) + 1; continue; }
                sys.update(dt + (sys._lagDt || 0), this); sys._lagDt = 0;
            }
            // ---- end round 20 block
            else sys.update(dt, this);
            pt = P.lap(sys.perfName || sys.constructor.name, pt);
        }
        this.checkSunk(dt);
        this.debris.update(dt, this.camera.position);
        pt = P.lap('debris', pt);
        // camera
        if (this.mode === 'drive' && v) this.rig.vehicle(v, dt, input);
        else this.rig.foot(this.player, dt, input, this.weapons.aimView());
        if (this.interiors) this.interiors.fixCamera(this.camera, this.rig);      // indoors the camera stays in the room
        if (this.venues) this.venues.afterCamera(this.camera, dt);                // the sway of a drink (venues.js)
        if (this.shopping && this.mode === 'foot') this.shopping.camera(this.camera, dt);      // (round 30) close up on a shelf, the till, a bite (shop/shopping.js)
        if (this.slowmo && this.slowmo.on) this.slowmo.camera(this.camera);       // SLOW-MOTION MOMENTS: the moment's camera (slowmo.js)
        if (this.debugCam) {
            // a fixed viewpoint for screenshots and tests: { x, y, z, yaw, pitch }
            const d = this.debugCam;
            this.camera.up.set(0, 1, 0);
            this.camera.position.set(d.x, d.y, d.z);
            this.camera.lookAt(d.x + Math.sin(d.yaw) * Math.cos(d.pitch), d.y + Math.sin(d.pitch), d.z + Math.cos(d.yaw) * Math.cos(d.pitch));
        }
        if (this.phone) this.phone.lens(this.camera);      // (the phone's camera app: zoom, the selfie)
        const look = this.camera.getWorldDirection(_look);
        this.heading = Math.atan2(look.x, -look.z);
        this.updateHeadlights();
        pt = P.lap('camera', pt);
        this.weapons.update(dt, this.frameDt);
        P.lap('weapons', pt);
    }

    // A window is open over the game: the world goes on, the player stands still.
    updateModal(dt) {
        this.hour = (this.hour + dt * (24 / (this.settings.dayMinutes * 60))) % 24;
        for (const veh of this.vehicles) veh.syncVisual(1, dt);
        for (const sys of this.systems) if (sys.update && sys.modal) sys.update(dt, this);
        if (this.people) this.people.update(dt, this);
        this.debris.update(dt, this.camera.position);
        this.modal.update(dt);
    }

    // A car or motorbike that has gone into the sea or the lake: fade out and put it back
    // on the nearest road.
    checkSunk(dt) {
        const v = this.vehicle;
        if (this.mode !== 'drive' || !v || (v.type !== 'car' && v.type !== 'bike')) { this.sunk = 0; return; }
        const p = v.pos || v.group.position;
        // (the sea and the lake as they are on the map: a flood does not put the car back, it floats)
        const wl = this.world.baseWaterLevelAt ? this.world.baseWaterLevelAt(p.x, p.z) : this.world.waterLevelAt(p.x, p.z);
        // deeper than about 0.6 m: wading through the shallows at the beach is fine
        const under = p.y < wl + 0.1 && this.world.groundAt(p.x, p.z, p.y + 1) < wl - 0.6;
        this.sunk = under ? (this.sunk || 0) + dt : 0;
        if (this.sunk > 1.0 && !this.sinkFade) {
            this.sinkFade = 0.6;
            this.ui.fade(true);
        }
        if (this.sinkFade) {
            this.sinkFade -= dt;
            if (this.sinkFade <= 0) {
                this.sinkFade = 0;
                this.sunk = 0;
                this.resetVehicle(true, true);
                this.ui.message(v.type === 'bike' ? 'The bike went into the water. Back on the road.' : 'The car went into the water. Back on the road.', 3);
                this.ui.fade(false);
            }
        }
    }

    updateHeadlights() {
        const v = this.vehicle;
        const on = v && v.lightsOn && v.type === 'car';
        for (let i = 0; i < 2; i++) {
            const l = this.headLights[i];
            // (off, the second lamp may light a fire or a room for the buildings: destructfx.js lend())
            if (!on && i === 1 && this.lendLamp && this.lendLamp(l)) continue;
            if (l.userData.lent) { l.color.setHex(l.userData.ownColor); l.userData.lent = false; l.angle = 0.55; l.distance = 70; }
            l.intensity = on ? 60 : 0;
            if (!on) continue;
            const side = i === 0 ? 0.6 : -0.6;
            const g = v.group;
            const p = _hp.set(side, (v.model.lights.headY - v.cg), v.hl).applyQuaternion(g.quaternion).add(g.position);
            l.position.copy(p);
            const t = _ht.set(side * 1.5, -1.2, v.hl + 25).applyQuaternion(g.quaternion).add(g.position);
            l.target.position.copy(t);
            l.target.updateMatrixWorld();
        }
    }

    updateTitleCam(dt) {
        this.titleAngle += dt * 0.03;
        this.hour = 17.9;
        const t = this.world.content.landmarks.tower || this.world.content.cityStart || { x: 0, z: 600, y: 4 };
        const r = 420;
        const cam = this.camera;
        cam.up.set(0, 1, 0);
        cam.position.set(t.x + Math.cos(this.titleAngle) * r, t.y + 150, t.z + Math.sin(this.titleAngle) * r);
        cam.lookAt(t.x, t.y + 90, t.z);
        if (cam.fov !== 62) { cam.fov = 62; cam.updateProjectionMatrix(); }
    }

    updateHud(dt) {
        const p = this.playerPos();
        const w = this.world, ui = this.ui, nav = this.nav;
        // where the player is: asked twice a second
        this.placeT = (this.placeT || 0) - Math.min(0.2, this.rawDt || dt || 0.016);
        if (this.placeT <= 0) {
            this.placeT = 0.5;
            const inRange = this.range && this.range.active;
            ui.setDistrict(inRange ? 'Harbor Arms range' : w.districtName(p.x, p.z), inRange ? '' : nav.streetAt(p.x, p.z));
            ui.setClock(this.hour, w.weather.label || w.weather.mode);
            ui.setCards(this.progress.postcards.length, this.totalCards());
            // crossing a county line: say which county this is
            const county = w.countyAt(p.x, p.z);
            if (county >= 0 && county !== this.county) {
                if (this.county !== undefined && this.county >= 0 && this.state === 'playing') { ui.big(w.countyName(p.x, p.z).toUpperCase(), 2.5); ui.message(`Entering ${w.countyName(p.x, p.z)}`, 4); }
                this.county = county;
            }
        }
        ui.setMoney(this.money);
        // the compass: the heading, and the bearings of the waypoint and the objective
        const wp = nav.waypoint, ob = nav.objective;
        ui.setCompass(this.heading, wp ? Math.atan2(wp.x - p.x, -(wp.z - p.z)) : null, ob ? Math.atan2(ob.x - p.x, -(ob.z - p.z)) : null);
        ui.setNav(nav);
        if (MINI) {
            // (round 15: the Mini edition's two settings, looked at when they change)
            const mh = !!this.settings.minimalHud, so = !!this.settings.soundOff;
            if (mh !== this._mh) { this._mh = mh; document.body.classList.toggle('minhud', mh); }
            if (so !== this._so) { this._so = so; if (this.audio && this.audio.setMuted) this.audio.setMuted(so); }
        }
        if (!MINI || (this.stats.frames % 3 === 0 && !this.settings.minimalHud)) ui.drawMinimap(p.x, p.z, this.heading, this.blips(), this.mapZoom * (this.mode === 'drive' && this.vehicle && this.vehicle.speed > 25 ? 0.75 : 1), this.police && this.police.searchCircle(), nav, this.blipVersion);
        const v = this.vehicle;
        if (this.mode === 'drive' && v) {
            ui.drawSpeedo(v.hud ? v.hud() : this.speedoOf(v));
        } else ui.drawSpeedo(null);
        this.weapons.hud();
    }
    // What the speedometer shows of a car (one object, filled again each frame).
    speedoOf(v) {
        const o = this._sp || (this._sp = { name: '', speed: 0, rpm: 0, redline: 1, gear: '', damage: 0, maxDial: 340 });
        o.name = v.name; o.speed = v.speed; o.rpm = v.rpm; o.redline = v.spec.redline; o.gear = v.gearLabel(); o.damage = v.damage / 1.5; o.maxDial = this.settings.mph ? 220 : 340;
        return o;
    }

    // A sharper picture where there is room for it (the other half of automatic resolution): when the picture is
    // already drawn at the size the settings and the quality level ask for, the frame holds its rate with the 1 %
    // low well above the floor, the floor has taken nothing away, and (where the browser measures it) the graphics
    // chip's own time is well inside the frame, the scene is drawn up to 50 % larger in each direction, a step of
    // 5 % at a time, never beyond the picture's own size. The first thing given back when the frame rate is
    // threatened, before the 30 fps floor takes anything (core/floor.js dropBoost); a rise that had to be taken
    // back lowers the ceiling and doubles the wait before the next try. A device that only just holds its
    // frame rate (the weak laptop this game is tuned on) never gets here: the cost there is unchanged.
    boostStep(fps, goal) {
        const B = this.boostState || (this.boostState = { goodFor: 0, hold: 40, ceiling: 1.5, raisedAt: -1e9, drops: 0, rises: 0, max: 1 });
        const fl = this.tuner && this.tuner.floor, budget = 1000 / Math.max(10, goal);
        const gt = this.post && this.post.pipeline && this.post.pipeline.gpuT, gs = gt && gt.ok && gt.n >= 40 ? gt.stats() : null;
        const rs = this.post && this.post.fx ? this.post.fx.renderScale || 1 : 1;
        const atTop = this.resScale >= this.eff.resScale - 0.001;
        const maxB = Math.min(B.ceiling, 1 / Math.max(0.2, this.resScale * rs));
        const steady = this.floorLevel === 0 && atTop && this.settings.autoRes && this.state === 'playing' && fps > goal * 0.95 && (!fl || fl.low <= 0 || fl.low >= Math.min(goal, 60) * 0.92) && (!gs || gs.p95 <= budget * 0.6);
        if (this.boost > 1.001 && (!this.settings.autoRes || this.floorLevel > 0 || !atTop || fps < goal * 0.9 || (gs && gs.p95 > budget * 0.9))) {
            this.setBoost(Math.max(1, this.boost - 0.1), 'lowered');
            if (this.realTime - B.raisedAt < 90) { B.ceiling = Math.max(1, this.boost); B.hold = Math.min(900, B.hold * 2); B.drops++; }
            B.goodFor = 0;
        } else if (steady) {
            B.goodFor += 3;
            // (with the chip's time known, the next step must also fit: its cost grows with the pixels)
            const next = this.boost + 0.05, fits = !gs || gs.p95 * (next / this.boost) ** 2 <= budget * 0.7;
            if (B.goodFor >= (gs ? B.hold * 0.5 : B.hold * 2) && this.boost < maxB - 0.001 && fits) { this.setBoost(next, 'raised'); B.goodFor = 0; B.raisedAt = this.realTime; B.rises++; B.max = Math.max(B.max, next); }
        } else B.goodFor = 0;
    }
    setBoost(v, why) {
        this.boost = Math.round(v * 100) / 100;
        if (this.post && this.post.pipeline && this.post.pipeline.gpuT) this.post.pipeline.gpuT.reset();    // (the figures before the change are not the new picture's)
        this.pendingResize = true;
        if (this.tuner && this.tuner.floor) this.tuner.floor.boost = this.boost;
    }

    // (round 29, Mini) the built-in benchmark: F9 in play, or "Benchmark (75 s)" in the pause menu
    installBench() {
        this.miniLook = MINI_LOOK;
        const B = installMiniBench(this, {
            // (the benchmark's automatic choice: a 1 % low under 27 with another look picks Retro for the next start, unless Retro is already on)
            pickRetro: () => { if (MINI_LOOK === 'retro') return false; setMiniLook('retro'); this.settings.miniLook = 'retro'; this._lookSeen = 'retro'; return true; },
        });
        // Settings, Picture: the look (every Mini look; read at the start, so a change applies after a reload) and Retro's pixel size
        const s = this.settings;
        if (!['modern', 'classic', 'retro'].includes(s.miniLook)) s.miniLook = MINI_LOOK;
        this._lookSeen = s.miniLook;
        this.miniLookSeen = (v) => { this._lookSeen = v; };
        if (this.ui && this.ui.addSettings) this.ui.addSettings(({ row, select }) => {
            row('Mini look', select('miniLook', ['modern', 'classic', 'retro'], ['Modern: painted textures, shadows, bloom, night lights (held at 27 a second)', 'Classic: the light look of earlier versions (fixed midday)', 'Retro (fastest): big square pixels, a limited palette, a shorter view']),
                'Applies from the next start (reload the page). Retro is the fastest: for laptops that cannot hold 30 frames a second with the others.');
            row('Retro pixel size', select('retroPx', ['270', '360'], ['480 x 270 (fastest, chunkier)', '640 x 360 (sharper)']), 'Retro look only. Applies at once.');
        });
        this.systems.push({ perfName: 'mini look', update: () => {
            const want = s.miniLook;
            if (want !== this._lookSeen && (want === 'classic' || want === 'modern' || want === 'retro')) {
                this._lookSeen = want; setMiniLook(want);
                if (want !== MINI_LOOK && this.ui) this.ui.message(`Mini look: ${want === 'classic' ? 'Classic' : want === 'retro' ? 'Retro' : 'Modern'} from the next start (reload the page).`, 5);
            }
            if (s.retroPx !== this._pxSeen) { if (this._pxSeen !== undefined) this.pendingResize = true; this._pxSeen = s.retroPx; }
        } });
        this.ui.on('bench', () => { this.resume(); B.start(); });
        const menu = document.getElementById('pausemenu'), perf = menu && menu.querySelector('button[data-act="perf"]');
        if (menu && !menu.querySelector('button[data-act="bench"]')) {
            const b = document.createElement('button');
            b.setAttribute('data-act', 'bench'); b.textContent = 'Benchmark (75 s, F9)';
            menu.insertBefore(b, perf || null);
        }
        return B;
    }

    // (round 29, Mini) the last 300 frames' times (about ten seconds at 30 a second) for F1's 1 % low: no allocation
    lowMeter(ms) {
        const L = this._low || (this._low = { ring: new Float32Array(300), tmp: new Float32Array(300), at: 0, n: 0, low: 0, late: 0 });
        if (!(ms > 0) || ms > 2000) return;
        L.ring[L.at] = ms; L.at = (L.at + 1) % 300; if (L.n < 300) L.n++;
    }
    lowMeterText() {
        const L = this._low;
        if (!L || L.n < 30) return '';
        const a = L.tmp.subarray(0, L.n); a.set(L.ring.subarray(0, L.n)); a.sort();
        const k = Math.max(1, Math.round(L.n * 0.01)); let sum = 0; for (let i = L.n - k; i < L.n; i++) sum += a[i];
        let late = 0; for (let i = 0; i < L.n; i++) if (a[i] > 37) late++;
        const p = this.post && this.post.pipeline, c = this.renderer.domElement;
        const drawn = p && p.w > 0 ? `${p.w}x${p.h}` : `${c.width}x${c.height}`;
        return `  1% low ${(1000 / (sum / k)).toFixed(0)} fps  late ${late}/${L.n}  drawn ${drawn} of ${c.width}x${c.height}`;
    }

    measure(dt, cpuMs) {
        const s = this.stats;
        s.frames++;
        const raw = Math.min(2, this.rawDt || dt);
        s.avgMs = s.avgMs * 0.9 + raw * 1000 * 0.1;
        s.cpu = s.cpu * 0.95 + cpuMs * 0.05;
        // (round 29, the Mini edition) F1 also shows the 1 % low of the last ten seconds of play and the size the scene is drawn at
        if (MINI && this.state === 'playing') this.lowMeter(raw * 1000);
        if (this.fpsShown && s.frames % 10 === 0) {
            const info = this.renderer.info;
            const lo = MINI ? this.lowMeterText() : '';
            this.ui.setFps(`${(1000 / s.avgMs).toFixed(0)} fps  ${s.avgMs.toFixed(1)} ms  cpu ${s.cpu.toFixed(1)} ms  hud ${(s.hud || 0).toFixed(2)} ms${lo}\n${info.render.calls} draws  ${(info.render.triangles / 1000).toFixed(0)}k tris  res ${(this.resScale * 100).toFixed(0)}%  ${this.quality.name}${this.needsRestart() ? ' (restart for all of it)' : ''}`);
        }
        // automatic resolution: lower it when the frame rate is low, and raise it again
        // only with care. A change of resolution is itself a long frame, so the rule
        // must not swing: the frame rate is taken as the median of the last few seconds
        // (one long frame does not count), the resolution goes down a step when that is
        // under 42 fps, and up a small step only after a long spell at the screen's full
        // rate; a rise that had to be taken back sets a ceiling and doubles the wait.
        // (round 20) dynamic resolution (core/dynres.js): while it is on, the rule below stands aside
        dynResFrame(this, raw * 1000, cpuMs, FLOOR_STEPS, QUICK_FAIL);
        if (this.settings.autoRes && this.state === 'playing' && !this.dynRes.on) {
            const A = this.autoRes || (this.autoRes = { win: new Float32Array(360), n: 0, t: 0, goodFor: 0, hold: 30, raisedAt: -1e9, ceiling: 9, setting: this.eff.resScale });
            if (A.setting !== this.eff.resScale) { A.setting = this.eff.resScale; A.ceiling = 9; A.hold = 30; A.goodFor = 0; }
            if (A.n < A.win.length) A.win[A.n++] = raw * 1000;
            A.t += raw;
            // (r15 polish) a heavy moment is answered sooner: from one second into the window, checked every half second, a
            // median under 55 % of the goal takes the step down now instead of at the end of the 3 s window (the way back up
            // is unchanged: slow, after a long good spell, so the picture does not flicker between sizes)
            let quick = false;
            if (A.t > 1 && A.t <= 3 && A.n >= 10 && (A.qt = (A.qt || 0) + raw) > 0.5) {
                A.qt = 0;
                const m = Array.from(A.win.subarray(0, A.n)).sort((x, y) => x - y)[A.n >> 1];
                const g0 = this.tuner ? Math.min(60, this.tuner.goalFps(this)) : this.settings.fpsCap > 0 ? Math.min(60, this.settings.fpsCap) : 60;
                quick = 1000 / Math.max(1, m) < g0 * 0.55;
            }
            if ((A.t > 3 && A.n >= 20) || quick) {
                A.qt = 0;
                const ms = Array.from(A.win.subarray(0, A.n)).sort((x, y) => x - y)[A.n >> 1];
                const fps = 1000 / Math.max(1, ms);
                A.t = 0; A.n = 0;
                const top = Math.min(this.eff.resScale, A.ceiling);
                let minScale = Math.min(this.eff.resScale, Math.max(0.45, this.eff.resScale * 0.5));
                let ns = this.resScale;
                // (the graphics chip's time, where it is measured: frames late on the main thread are not helped by fewer
                // pixels, and at High and Ultra the picture stays at 70 % or more unless the chip is the one that is slow;
                // the frame floor's Strict keeps the old rule)
                const gt = this.post && this.post.pipeline && this.post.pipeline.gpuT, gs = gt && gt.ok && gt.n >= 20 ? gt.stats() : null;
                const gpu95 = typeof this.fakeGpuMs === 'number' && this.fakeGpuMs >= 0 ? this.fakeGpuMs : gs ? gs.p95 : -1;
                const strict = this.settings.frameFloor === 'strict', hi = this.settings.quality === 'high' || this.settings.quality === 'ultra';
                const chipBusy = gpu95 > (1000 / Math.max(10, this.tuner ? this.tuner.goalFps(this) : 60)) * 0.85, chipIdle = gpu95 >= 0 && !chipBusy && gpu95 < (1000 / Math.max(10, this.tuner ? this.tuner.goalFps(this) : 60)) * 0.6;
                if (!strict && hi && !chipBusy) minScale = Math.max(minScale, Math.min(this.eff.resScale, 0.7));
                if (!strict && chipIdle) minScale = Math.max(minScale, this.resScale);
                // (measured against the frame-rate limit: at 30 a second, 30 is the goal, not a shortfall)
                const goal = this.tuner ? Math.min(60, this.tuner.goalFps(this)) : this.settings.fpsCap > 0 ? Math.min(60, this.settings.fpsCap) : 60;
                if (fps < goal * 0.7) {
                    ns = Math.max(minScale, this.resScale - 0.1);
                    A.goodFor = 0;
                    // a rise that did not hold: not that high again, and wait longer next time
                    if (this.realTime - A.raisedAt < 90 && ns < this.resScale) { A.ceiling = Math.max(minScale, this.resScale - 0.05); A.hold = Math.min(900, A.hold * 2); }
                } else if (fps > goal * 0.95) {
                    A.goodFor += 3;
                    if (A.goodFor >= A.hold && this.resScale < top - 0.001) { ns = Math.min(top, this.resScale + 0.05); A.goodFor = 0; A.raisedAt = this.realTime; }
                } else A.goodFor = 0;
                // applied at the top of the next frame: resizing now would clear the
                // drawing buffer after this frame was drawn and flash an empty canvas
                if (Math.abs(ns - this.resScale) > 0.001) { this.resScale = ns; this.pendingResize = true; }
                this.boostStep(fps, goal);
            }
        }
        // automatic settings: the start-up measurement, and one quality level down if
        // the frame rate stays low although the resolution is already at its lowest
        if (this.tuner) this.tuner.tick(this, dt, cpuMs);
    }
}

export { FIXED };
