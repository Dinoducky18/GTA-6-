// Things to do over the whole map: the places actsites.js chooses by rule (several in
// every square kilometre of the city, two in the suburbs, one or more in the country),
// played here with the game's own systems:
//
//   races       street races, circuits, time trials, off-road and dirt-bike trails and
//               drag strips use activities.js's gates, times and medals; boat races its
//               water starts; the street races of each county make a series
//   air         flight schools (four lessons) and air races: rings in the sky
//   jobs        taxi ranks and delivery depots as there were (activities.js and
//               activities_county.js), towing, paramedic and fire callouts: drive to the
//               call, stop, take it where it goes, against the clock
//   street      bounties (a wanted man to bring down), rampages (sixty seconds),
//               encounters that start as you pass: someone who needs a lift, a robbery in
//               progress, a car chase
//   on foot     shooting ranges (the gun shops' range hall), gyms, basketball, pitch and
//               putt, tennis, bowling, arcades, darts in bars, dancing in clubs, cinemas,
//               fishing, hunting stands (hunting.js)
//   car meets   the judges rate the car you drive in
//   finds       hidden packages (one in every square kilometre of land), more postcards
//               (one in every square kilometre that had none), forty more stunt ramps
//
// Each start marker is a ring and a beam of light, drawn for the markers near the player
// only, as instances of one ring and one beam (two draw calls in all, none when nothing is
// near); the ramps, packages and postcards are instances too. The maps get one blip per
// place, kept on the place (nothing is made per frame). What was done is saved in
// game.progress: acts (best score or time per place, and how often), packages, the
// postcards and stunts as before, series (medals per county).

import * as THREE from 'three';
import { DISTRICTS, COUNTIES, ROAD } from '../world/plan.js';
import { Rng } from '../core/rng.js';
import { planSites, FOOT } from './actsites.js';
// (minutes:seconds.hundredths, as activities.js shows times; not imported from there: no import cycles)
function fmt(t) { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`; }
import { ICONS as MAP_ICONS } from '../ui/maps.js';

// kind -> what the maps say: legend category, icon, colour, name, what it is
export const TEST_KINDS = ['card', 'package', 'stunt', 'gym', 'hoops', 'golf', 'tennis', 'bowling', 'arcade', 'bar', 'club', 'fishing', 'cinema', 'hunt', 'bounty', 'robbery', 'rampage', 'sprint', 'circuit', 'trial', 'drag', 'offroad', 'dirtbike', 'boatrace', 'airrace', 'flight', 'tow', 'ambulance', 'fire', 'meet', 'lift', 'chase'];
export const MAPKIND = {
    sprint: ['race', 'flag', '#ff8a3c', 'Street race', 'activity: street race through checkpoints (a car or a motorbike)'],
    circuit: ['race', 'flag', '#ff9a52', 'Circuit race', 'activity: circuit race, back to the start (a car or a motorbike)'],
    trial: ['race', 'clock', '#ffb05a', 'Time trial', 'activity: time trial to a far finish line'],
    drag: ['race', 'flag', '#ff5a3c', 'Drag strip', 'activity: 400 m drag race from a standing start'],
    offroad: ['offroad', 'mountain', '#c98a4a', 'Off-road trail', 'activity: off-road trail across the fields'],
    dirtbike: ['offroad', 'bike', '#d8a060', 'Dirt-bike trail', 'activity: trail through the woods (best on a motorbike)'],
    boatrace: ['boatrace', 'boat', '#2ad8c8', 'Boat race', 'activity: race on the water (a boat or a jet ski)'],
    airrace: ['air', 'plane', '#e0e8ff', 'Air race', 'activity: air race through rings in the sky (an aircraft)'],
    flight: ['air', 'plane', '#a8c8ff', 'Flight school', 'activity: four flying lessons (an aircraft)'],
    taxi: ['taxi', 'taxi', '#ffc23a', 'Taxi rank', 'activity: taxi job'],
    delivery: ['job', 'car', '#c8ff6a', 'Delivery depot', 'job: deliveries across the counties'],
    tow: ['job', 'wrench', '#ffa94d', 'Tow yard', 'job: recover broken-down cars against the clock'],
    ambulance: ['job', 'cross', '#ff6b6b', 'Paramedic callouts', 'job: drive patients to hospital'],
    fire: ['job', 'flame', '#ff7b29', 'Fire callouts', 'job: drive to fires and put them out'],
    bounty: ['hit', 'target', '#ff3d3d', 'Bounty', 'bounty: find the wanted man and bring him down'],
    rampage: ['hit', 'skull', '#d01c1c', 'Rampage', 'rampage: sixty seconds, a gun, a target to beat (on foot)'],
    lift: ['encounter', 'question', '#9ef0ff', 'Someone needs a lift', 'encounter: starts as you drive past'],
    robbery: ['encounter', 'question', '#9ef0ff', 'Robbery in progress', 'encounter: stop the robber (starts as you pass)'],
    chase: ['encounter', 'question', '#9ef0ff', 'Car chase', 'encounter: box in the getaway car (starts as you drive past)'],
    meet: ['meet', 'car', '#ff6ad5', 'Car meet', 'car meet: the judges rate the car you bring'],
    range: ['sport', 'target', '#b98cff', 'Shooting range', 'sport: sixty seconds on the range (on foot)'],
    gym: ['sport', 'dumbbell', '#9bd1ff', 'Gym', 'sport: weights, treadmill, punch bag (walk in)'],
    hoops: ['sport', 'ball', '#ff9f43', 'Basketball court', 'sport: ten free throws'],
    golf: ['sport', 'flag', '#9aff9a', 'Pitch and putt', 'sport: six shots at the pin'],
    tennis: ['sport', 'ball', '#d4ff4a', 'Tennis courts', 'sport: keep the rally going'],
    bowling: ['sport', 'pin', '#ffd1f0', 'Bowling alley', 'sport: ten frames of bowling (walk in)'],
    arcade: ['sport', 'star', '#7dfcff', 'Arcade', 'sport: two cabinets to play, $2 a game (walk in)'],
    bar: ['night', 'glass', '#ffb3e6', 'Bar', 'nightlife: drinks, darts and pool (walk in)'],
    club: ['night', 'note', '#e07bff', 'Night club', 'nightlife: the dance floor (walk in; $15 at the door at night)'],
    cinema: ['night', 'film', '#ffe9a8', 'Cinema', 'nightlife: three short films (walk in; two hours pass)'],
    fishing: ['outdoors', 'fish', '#6fd3ff', 'Fishing spot', 'outdoors: cast and reel (on foot)'],
    hunt: ['hunting', 'antlers', '#d9a35b', 'Hunting stand', 'hunting stand: rifle hunts, sell what you bag here'],
};
const CATS = {
    offroad: { name: 'Off-road trails', kind: 'activity: off-road trail', color: '#c98a4a', icon: 'mountain' },
    boatrace: { name: 'Boat races', kind: 'activity: boat race', color: '#2ad8c8', icon: 'boat' },
    air: { name: 'Flying', kind: 'flight school or air race', color: '#c8dcff', icon: 'plane' },
    stunt: { name: 'Stunt jumps', kind: 'stunt jump', color: '#ffd23a', icon: 'ramp' },
    job: { name: 'Jobs', kind: 'job: deliveries, towing, paramedic, fire', color: '#c8ff6a', icon: 'wrench' },
    hit: { name: 'Bounties and rampages', kind: 'bounty or rampage', color: '#ff3d3d', icon: 'target' },
    encounter: { name: 'Encounters', kind: 'encounter: starts as you pass', color: '#9ef0ff', icon: 'question' },
    meet: { name: 'Car meets', kind: 'car meet', color: '#ff6ad5', icon: 'car' },
    sport: { name: 'Sports and games', kind: 'sport or game', color: '#9bd1ff', icon: 'ball' },
    night: { name: 'Bars, clubs, cinemas', kind: 'nightlife', color: '#e07bff', icon: 'glass' },
    outdoors: { name: 'Fishing', kind: 'fishing spot', color: '#6fd3ff', icon: 'fish' },
    package: { name: 'Hidden packages', kind: 'collectible: somewhere near here, on foot', color: '#e6c27a', icon: 'box' },
};
const ICONS = {
    ramp(c) { c.beginPath(); c.moveTo(-0.9, 0.6); c.lineTo(0.9, 0.6); c.lineTo(0.9, -0.5); c.closePath(); c.fill(); },
    mountain(c) { c.beginPath(); c.moveTo(-0.95, 0.7); c.lineTo(-0.3, -0.5); c.lineTo(0.05, 0.1); c.lineTo(0.4, -0.75); c.lineTo(0.95, 0.7); c.closePath(); c.fill(); },
    clock(c) { c.beginPath(); c.arc(0, 0, 0.85, 0, 7); c.arc(0, 0, 0.6, 0, 7, true); c.fill(); c.fillRect(-0.08, -0.5, 0.16, 0.55); c.fillRect(-0.08, -0.08, 0.45, 0.16); },
    flame(c) { c.beginPath(); c.moveTo(0, -0.95); c.quadraticCurveTo(0.8, -0.1, 0.55, 0.45); c.quadraticCurveTo(0.3, 0.95, 0, 0.9); c.quadraticCurveTo(-0.3, 0.95, -0.55, 0.45); c.quadraticCurveTo(-0.8, -0.1, 0, -0.95); c.fill(); },
    skull(c) { c.beginPath(); c.arc(0, -0.15, 0.72, 0, 7); c.fill(); c.fillRect(-0.4, 0.3, 0.8, 0.55); c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.arc(-0.28, -0.15, 0.18, 0, 7); c.arc(0.28, -0.15, 0.18, 0, 7); c.fill(); },
    question(c) { c.lineWidth = 0.28; c.strokeStyle = c.fillStyle; c.lineCap = 'round'; c.beginPath(); c.arc(0, -0.35, 0.42, Math.PI * 1.05, Math.PI * 2.4); c.lineTo(0, 0.3); c.stroke(); c.beginPath(); c.arc(0, 0.72, 0.16, 0, 7); c.fill(); },
    dumbbell(c) { c.fillRect(-0.6, -0.1, 1.2, 0.2); c.fillRect(-0.9, -0.45, 0.3, 0.9); c.fillRect(0.6, -0.45, 0.3, 0.9); },
    ball(c) { c.beginPath(); c.arc(0, 0, 0.8, 0, 7); c.fill(); },
    pin(c) { c.beginPath(); c.ellipse(0, 0.35, 0.42, 0.55, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(0, -0.45, 0.24, 0.42, 0, 0, 7); c.fill(); },
    glass(c) { c.beginPath(); c.moveTo(-0.75, -0.8); c.lineTo(0.75, -0.8); c.lineTo(0.1, 0.05); c.lineTo(0.1, 0.65); c.lineTo(0.45, 0.85); c.lineTo(-0.45, 0.85); c.lineTo(-0.1, 0.65); c.lineTo(-0.1, 0.05); c.closePath(); c.fill(); },
    note(c) { c.beginPath(); c.ellipse(-0.3, 0.5, 0.32, 0.24, -0.4, 0, 7); c.fill(); c.fillRect(-0.04, -0.85, 0.16, 1.35); c.beginPath(); c.moveTo(0.1, -0.85); c.quadraticCurveTo(0.8, -0.6, 0.6, -0.1); c.lineTo(0.1, -0.45); c.fill(); },
    film(c) { c.fillRect(-0.85, -0.6, 1.7, 1.2); c.fillStyle = 'rgba(255,255,255,0.8)'; for (let k = 0; k < 4; k++) { c.fillRect(-0.7 + k * 0.42, -0.5, 0.2, 0.18); c.fillRect(-0.7 + k * 0.42, 0.32, 0.2, 0.18); } },
    fish(c) { c.beginPath(); c.ellipse(-0.1, 0, 0.6, 0.38, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(0.4, 0); c.lineTo(0.95, -0.45); c.lineTo(0.95, 0.45); c.closePath(); c.fill(); },
    box(c) { c.fillRect(-0.7, -0.5, 1.4, 1.2); c.fillStyle = 'rgba(255,255,255,0.7)'; c.fillRect(-0.12, -0.5, 0.24, 1.2); },
};
const FILMS = ['Tides of Tomorrow', 'The Last Lighthouse', 'Midnight at the Marina', 'Gravel and Gold', 'A Quiet Harbour', 'Neon Rain', 'The Clockmaker\'s Daughter', 'Four Wheels West'];
const RING_R = 230, BEAM_R = 900, NEAR_R = 300, FIND_R = 150, RAMP_R = 450;
const MAXRING = 48, MAXBEAM = 96, MAXFIND = 24;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();

export class MapActivities {
    constructor(act) {
        this.act = act;
        const game = this.game = act.game;
        this.world = act.world; this.plan = act.plan; this.net = act.net;
        this.rng = new Rng(31337);
        this.perfName = 'activities map';
        this.visible = true;
        this.near = [];            // sites within NEAR_R of the player (refreshed four times a second)
        this.nearT = 0;
        // what there is already: no new place lands on a marker that was there
        const existing = act.markers.filter((m) => !m.hidden).map((m) => ({ x: m.x, z: m.z }));
        for (const r of this.world.content.spots.ramps || []) existing.push({ x: r.x, z: r.z });
        const cards = act.cards.concat(act.county ? act.county.cards : []).map((c) => ({ x: c.x, z: c.z }));
        const P = planSites(this.plan, this.world.content, { existing, cards });
        this.sites = P.sites; this.cards = P.cards; this.packages = P.packages;
        for (const s of this.sites) {
            const k = MAPKIND[s.kind] || MAPKIND.bar;
            s.foot = FOOT.has(s.kind);
            s.r = s.foot ? 3 : s.kind === 'boatrace' ? 6 : 4.5;
            s.y = Math.max(this.world.groundAt(s.x, s.z), s.water ? 0.4 : -1e9);
            s.color = k[2]; s.hex = parseInt(k[2].slice(1), 16);
            s.blip = { x: s.x, z: s.z, color: k[2], cat: k[0], icon: k[1], label: s.name, kind: k[4], size: 4.5 };
            s.encounter = k[0] === 'encounter';
        }
        // the ramps (activities.js keeps all of them: the unique-jump bonus, the ground)
        this.rampBlips = [];
        act.addRamps(P.ramps);
        for (const r of act.ramps) this.rampBlips.push({ r, b: { x: r.x, z: r.z, color: '#ffd23a', cat: 'stunt', icon: 'ramp', label: `Stunt jump ${r.id + 1}`, kind: 'stunt jump: hit the ramp fast (a bonus the first time)', size: 4 } });
        for (const p of this.packages) p.blip = { x: p.hx, z: p.hz, color: '#e6c27a', cat: 'package', icon: 'box', label: `Hidden package ${p.id + 1}`, kind: 'collectible: somewhere near here, find it on foot', size: 3.5 };
        this.buildMeshes();
        if (game.ui && game.ui.mapCategory) {
            for (const [k, c] of Object.entries(CATS)) game.ui.mapCategory(k, { ...c, draw: ICONS[c.icon] });
        }
        for (const [n, f] of Object.entries(ICONS)) if (!MAP_ICONS[n]) MAP_ICONS[n] = f;
        // the series: every street race, circuit and time trial of a county with a medal
        this.series = [0, 1, 2].map((c) => this.sites.filter((s) => s.county === c && (s.kind === 'sprint' || s.kind === 'circuit' || s.kind === 'trial')).map((s) => s.id));
        act.onRaceFinished = (race, medal) => this.raceFinished(race, medal);
    }

    // ------------------------------------------------------------------ the saved state
    get prog() {
        const p = this.game.progress;
        if (!p.acts || typeof p.acts !== 'object') p.acts = {};
        if (!Array.isArray(p.packages)) p.packages = [];
        if (!p.series || typeof p.series !== 'object') p.series = {};
        return p;
    }
    record(site, score, higher = true) {
        const A = this.prog.acts, r = A[site.id] || (A[site.id] = { n: 0 });
        r.n++;
        const better = score !== undefined && (r.b === undefined || (higher ? score > r.b : score < r.b));
        if (better) r.b = Math.round(score * 100) / 100;
        return better;
    }
    best(site) { const r = this.prog.acts[site.id]; return r ? r.b : undefined; }
    pay(n, why) {
        const g = this.game;
        n = Math.round(n);
        if (!n) return 0;
        g.money += n;
        if (g.audio) g.audio.cash();
        if (g.autosaveSoon) g.autosaveSoon(why || 'activity');
        return n;
    }

    // ------------------------------------------------------------------ meshes
    buildMeshes() {
        const scene = this.game.scene, act = this.act;
        this.group = new THREE.Group();
        this.group.name = 'activities: map markers';
        scene.add(this.group);
        const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, opacity: 0.9 });
        this.rings = new THREE.InstancedMesh(act.ringGeo, ringMat, MAXRING);
        const beamMat = new THREE.ShaderMaterial({
            uniforms: { uK: { value: 0.16 } },
            vertexShader: 'varying float vH; varying float vD; varying vec3 vC; void main(){ vH = position.y / 60.0; vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0); vD = distance(wp.xz, cameraPosition.xz); vC = vec3(1.0);\n#ifdef USE_INSTANCING_COLOR\nvC = instanceColor;\n#endif\ngl_Position = projectionMatrix * viewMatrix * wp; }',
            fragmentShader: 'uniform float uK; varying float vH; varying float vD; varying vec3 vC; void main(){ float a = (1.0 - vH) * (1.0 - vH) * smoothstep(8.0, 30.0, vD) * uK; gl_FragColor = vec4(vC * a, 1.0); }',
            transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        });
        this.beamMat = beamMat;
        this.beams = new THREE.InstancedMesh(act.beamGeo, beamMat, MAXBEAM);
        // the finds: postcards (the postcards' own material) and hidden packages (a taped box)
        const cardGeo = act.cards.length ? act.cards[0].mesh.geometry : new THREE.PlaneGeometry(1.2, 0.8);
        this.cardMesh = new THREE.InstancedMesh(cardGeo, act.cardMat, MAXFIND);
        const boxGeo = new THREE.BoxGeometry(0.62, 0.42, 0.62);
        const boxMat = new THREE.MeshStandardMaterial({ color: 0xb8925a, emissive: 0x3a2610, emissiveIntensity: 0.6, roughness: 0.8 });
        this.boxMesh = new THREE.InstancedMesh(boxGeo, boxMat, MAXFIND);
        // the ramps beyond the first twenty (those are meshes of their own in activities.js)
        this.rampList = act.ramps.filter((r) => r.instanced);
        this.rampMesh = new THREE.InstancedMesh(act.rampGeo || rampGeometry(), act.rampMats || rampMaterials(), MAXFIND);
        this.rampMesh.castShadow = true; this.rampMesh.receiveShadow = true;
        for (const m of [this.rings, this.beams, this.cardMesh, this.boxMesh, this.rampMesh]) {
            m.count = 0;
            m.frustumCulled = false;        // (they hold only what is near the player)
            m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            this.group.add(m);
        }
        for (let i = 0; i < MAXRING; i++) this.rings.setColorAt(i, _c.set(0xffffff));
        for (let i = 0; i < MAXBEAM; i++) this.beams.setColorAt(i, _c.set(0xffffff));
        this.nearCards = []; this.nearBoxes = [];
    }
    setVisible(v) { this.visible = v; this.nearT = 0; }

    // Which places are near, and the instances for them (four times a second; nothing is
    // made: the lists are kept and refilled).
    refresh(P) {
        const g = this.game, ring = this.rings, beam = this.beams, on = this.visible && g.state !== 'title';
        let nr = 0, nb = 0;
        this.near.length = 0;
        const now = g.realTime;
        for (const s of this.sites) {
            const dx = s.x - P.x, dz = s.z - P.z, d2 = dx * dx + dz * dz;
            if (d2 > BEAM_R * BEAM_R) continue;
            if (s.cool && s.cool > now) continue;
            if (d2 < NEAR_R * NEAR_R) this.near.push(s);
            if (!on) continue;
            if (nb < MAXBEAM) {
                _m.makeScale(s.r * 0.55, 1, s.r * 0.55); _m.setPosition(s.x, s.y, s.z);
                beam.setMatrixAt(nb, _m); beam.setColorAt(nb, _c.setHex(s.hex)); nb++;
            }
            if (d2 < RING_R * RING_R && nr < MAXRING && !s.venue) {       // (a place with a door has no ring: game/venues.js)
                _m.makeScale(s.r, s.r, s.r); _m.setPosition(s.x, s.y + 0.15, s.z);
                ring.setMatrixAt(nr, _m); ring.setColorAt(nr, _c.setHex(s.hex)); nr++;
            }
        }
        ring.count = nr; beam.count = nb;
        ring.visible = nr > 0; beam.visible = nb > 0;
        if (nr) { ring.instanceMatrix.needsUpdate = true; ring.instanceColor.needsUpdate = true; }
        if (nb) { beam.instanceMatrix.needsUpdate = true; beam.instanceColor.needsUpdate = true; }
        // the finds within reach (drawn, and picked up)
        const got = this.prog.postcards, have = this.prog.packages;
        this.nearCards.length = 0; this.nearBoxes.length = 0;
        for (const c of this.cards) if (Math.abs(c.x - P.x) < FIND_R && Math.abs(c.z - P.z) < FIND_R && !got.includes(c.id) && this.nearCards.length < MAXFIND) this.nearCards.push(c);
        for (const k of this.packages) if (Math.abs(k.x - P.x) < FIND_R && Math.abs(k.z - P.z) < FIND_R && !have.includes(k.id) && this.nearBoxes.length < MAXFIND) this.nearBoxes.push(k);
        for (const c of this.nearCards) if (c.y === undefined) c.y = this.world.groundAt(c.x, c.z, 200) + 1.3;
        for (const k of this.nearBoxes) if (k.y === undefined) k.y = this.world.groundAt(k.x, k.z, 200) + 0.45;
        let nramp = 0;
        for (const r of this.rampList) {
            if (Math.abs(r.x - P.x) > RAMP_R || Math.abs(r.z - P.z) > RAMP_R || nramp >= MAXFIND) continue;
            _e.set(0, r.yaw, 0); _q.setFromEuler(_e); _p.set(r.x, r.y + 0.04, r.z); _s.set(1, 1, 1);
            this.rampMesh.setMatrixAt(nramp++, _m.compose(_p, _q, _s));
        }
        this.rampMesh.count = nramp; this.rampMesh.visible = nramp > 0;
        if (nramp) this.rampMesh.instanceMatrix.needsUpdate = true;
        this.cardMesh.count = this.nearCards.length; this.boxMesh.count = this.nearBoxes.length;
        this.cardMesh.visible = this.nearCards.length > 0; this.boxMesh.visible = this.nearBoxes.length > 0;
    }

    // ------------------------------------------------------------------ the frame
    update(dt) {
        const g = this.game, P = g.playerPos();
        this.nearT -= dt;
        if (this.nearT <= 0) { this.nearT = 0.25; this.refresh(P); }
        this.beamMat.uniforms.uK.value = 0.16 - 0.09 * this.world.sky.dusk;
        // the finds turn and bob, and are picked up
        const t = g.realTime;
        for (let i = 0; i < this.nearCards.length; i++) {
            const c = this.nearCards[i];
            _e.set(0, t * 1.8 + c.id, 0); _q.setFromEuler(_e); _p.set(c.x, c.y + Math.sin(t * 2 + c.id) * 0.15, c.z); _s.set(1, 1, 1);
            this.cardMesh.setMatrixAt(i, _m.compose(_p, _q, _s));
            if (Math.abs(P.x - c.x) < 3.2 && Math.abs(P.z - c.z) < 3.2 && Math.abs(P.y - c.y) < 4 && !this.prog.postcards.includes(c.id)) this.gotCard(c);
        }
        if (this.nearCards.length) this.cardMesh.instanceMatrix.needsUpdate = true;
        for (let i = 0; i < this.nearBoxes.length; i++) {
            const k = this.nearBoxes[i];
            _e.set(0.2, t * 1.4 + k.id, 0); _q.setFromEuler(_e); _p.set(k.x, k.y + Math.sin(t * 2.4 + k.id) * 0.12, k.z); _s.set(1, 1, 1);
            this.boxMesh.setMatrixAt(i, _m.compose(_p, _q, _s));
            if (Math.abs(P.x - k.x) < 2.6 && Math.abs(P.z - k.z) < 2.6 && Math.abs(P.y - k.y) < 4 && !this.prog.packages.includes(k.id)) this.gotPackage(k);
        }
        if (this.nearBoxes.length) this.boxMesh.instanceMatrix.needsUpdate = true;
        // encounters start as the player passes: driving by (a lift, a chase) or walking by
        // (a robbery), never while standing still, during another activity or a mission
        // (for three seconds on end, with no stars and no crime going on)
        const M = g.missions, C = g.crimes;
        const moved = this.lastP ? Math.hypot(P.x - this.lastP.x, P.z - this.lastP.z) : 0;
        const going = (g.mode === 'drive' && g.vehicle && g.vehicle.type === 'car' && g.vehicle.speed > 4) || (g.mode === 'foot' && moved > 0.4 * dt && moved < 12 * dt);
        this.goingT = going && this.goingMode === g.mode ? (this.goingT || 0) + dt : 0;
        this.goingMode = g.mode;
        if (!this.act.current && g.state === 'playing' && this.goingT > 3 && !(M && M.current) && !(g.range && g.range.active) && !(g.police && g.police.wanted > 0) && !(C && (C.busy() || C.freeze))) {
            const driving = g.mode === 'drive', walking = g.mode === 'foot';
            for (const s of this.near) {
                if (!s.encounter || (s.cool && s.cool > t)) continue;
                const d = Math.hypot(s.x - P.x, s.z - P.z);
                if (d < 45 && (s.kind === 'robbery' ? walking : driving)) { this.startEncounter(s); break; }
            }
        }
        (this.lastP || (this.lastP = new THREE.Vector3())).copy(P);
    }
    // Called by activities.js when the player is in none of its own markers and nothing runs.
    idle(game, P) {
        let inS = null;
        for (const s of this.near) {
            if (s.encounter || (s.cool && s.cool > game.realTime)) continue;
            if (Math.abs(P.x - s.x) < s.r + 1 && Math.abs(P.z - s.z) < s.r + 1 && Math.hypot(P.x - s.x, P.z - s.z) < s.r + 1 && Math.abs(P.y - s.y) < 6) { inS = s; break; }
        }
        this.inSite = inS;
        if (!inS) return false;
        const foot = game.mode === 'foot';
        // (a bar, club, gym, bowling alley, arcade or cinema that has its building: its door says what it is)
        if (inS.venue && game.venues) {
            if (game.interiors && game.interiors.inside) return false;      // (just inside the door: E belongs to what is in the room)
            game.ui.hint(foot ? game.venues.doorHint(inS) : `${inS.name}: get out and walk in`);
            if (foot && game.venues.feeDue(inS) && game.input.consume('start')) game.venues.doorKey(inS);
            return true;
        }
        const C = game.crimes, crimeWants = !!(C && (C.busy() || C.freeze || (C.burglary && C.burglary.at)));
        if (inS.foot && !foot) { game.ui.hint(inS.kind === 'bounty' ? this.hintFor(inS) : 'Get out to play'); if (inS.kind !== 'bounty') return true; }
        if (!inS.foot && foot && !['hunt'].includes(inS.kind)) { game.ui.hint(this.needText(inS)); return true; }
        if (crimeWants && foot) return true;
        game.ui.hint(this.hintFor(inS));
        if (game.input.consume('start')) this.start(inS);
        return true;
    }
    needText(s) {
        if (s.kind === 'boatrace') return 'Bring a boat or a jet ski here';
        if (s.kind === 'airrace' || s.kind === 'flight') return 'Bring an aircraft here (they stand on the apron)';
        return 'Bring a car here';
    }
    hintFor(s) {
        const b = this.best(s), r = this.prog.acts[s.id];
        const time = (x) => (x !== undefined ? ` (best ${fmt(x)})` : '');
        const score = (x, u = '') => (x !== undefined ? ` (best ${x}${u})` : '');
        switch (s.kind) {
            case 'sprint': case 'circuit': case 'trial': case 'offroad': case 'dirtbike': case 'drag': case 'boatrace': return `E: ${s.name}${time(this.game.progress.races['m' + s.id])}`;
            case 'airrace': return `E: ${s.name}${time(b)}`;
            case 'flight': return `E: ${s.name}: lesson ${Math.min(4, this.lessonsDone(s) + 1)} of 4`;
            case 'taxi': return 'E: start a taxi shift';
            case 'delivery': return `E: ${s.name}: deliveries`;
            case 'tow': return `E: ${s.name}: tow jobs`;
            case 'ambulance': return 'E: paramedic shift';
            case 'fire': return 'E: fire callouts';
            case 'bounty': return `E: take the contract (${s.name.replace('Bounty: ', '')})`;
            case 'rampage': return `E: rampage${score(b, ' down')}`;
            case 'meet': return `E: show your car to the judges${score(b, ' points')}`;
            case 'range': return 'E: shooting range (sixty seconds)';
            case 'gym': return `E: work out ($10)${score(b, ' reps')}`;
            case 'hoops': return `E: ten free throws${score(b, ' baskets')}`;
            case 'golf': return `E: pitch and putt ($10)${score(b, ' points')}`;
            case 'tennis': return `E: tennis${score(b, ' returns')}`;
            case 'bowling': return `E: bowling ($8)${score(b, ' points')}`;
            case 'arcade': return `E: play ($2)${score(b, ' points')}`;
            case 'bar': return `E: a drink and darts ($8)${score(b, ' points')}`;
            case 'club': return `E: dance ($15 at the door)${score(b, ' tips')}`;
            case 'cinema': return 'E: see a film ($12)';
            case 'fishing': return `E: fish${b !== undefined ? ` (best ${b} kg)` : ''}`;
            case 'hunt': { const H = this.game.hunting; return H && H.bag.length ? `E: sell ${H.bagText()}` : H && H.active ? 'E: call off the hunt' : 'E: hunt deer and boar with a rifle'; }
            default: return r ? `E: ${s.name}` : `E: ${s.name}`;
        }
    }

    blips(out) {
        for (const s of this.sites) if (!(s.cool && s.cool > this.game.realTime)) out.push(s.blip);
        const st = this.game.progress.stunts || [];
        for (const rb of this.rampBlips) { rb.b.color = st.includes(rb.r.id) ? '#9a8a50' : '#ffd23a'; out.push(rb.b); }
        const have = this.prog.packages;
        for (const k of this.packages) if (!have.includes(k.id)) out.push(k.blip);
        const P = this.game.playerPos(), got = this.prog.postcards;
        for (const c of this.cards) if (Math.abs(c.x - P.x) < 300 && Math.abs(c.z - P.z) < 300 && !got.includes(c.id)) out.push(c.blip || (c.blip = { x: c.x, z: c.z, color: '#ffe066', size: 2.5, cat: 'card', label: 'Postcard', kind: 'collectible: walk over it to collect' }));
    }

    // ------------------------------------------------------------------ finds
    gotCard(c) {
        const g = this.game, got = this.prog.postcards;
        got.push(c.id);
        this.pay(100, 'postcard');
        const total = this.totalCards();
        g.ui.big('POSTCARD', 1.8);
        g.ui.message(`${DISTRICTS[c.district] ? DISTRICTS[c.district].name : 'Postcard'}: ${got.length}/${total} found  +$100`, 3.5);
        this.nearT = 0;
    }
    totalCards() { return 40 + (this.act.county ? this.act.county.cards.length : 0) + this.cards.length; }
    gotPackage(k) {
        const g = this.game, have = this.prog.packages;
        have.push(k.id);
        let pay = 250;
        const all = have.length === this.packages.length;
        if (all) pay += 25000;
        this.pay(pay, 'package');
        g.ui.big('HIDDEN PACKAGE', 2);
        g.ui.message(`${have.length}/${this.packages.length} hidden packages  +$${pay}${all ? '  (all of them!)' : ''}`, 4);
        this.nearT = 0;
    }

    // ------------------------------------------------------------------ starting
    start(s) {
        const g = this.game, v = g.vehicle;
        const need = (types, msg) => { if (!v || !types.includes(v.type)) { g.ui.message(msg, 2.5); return false; } return true; };
        switch (s.kind) {
            case 'sprint': case 'circuit': case 'trial': case 'offroad': case 'dirtbike': {
                if (!need(['car', 'bike'], 'Races need a car or a motorbike')) return;
                const race = this.raceFor(s);
                if (!race) { g.ui.message('This race is closed today', 2); return; }
                this.act.startRace(race);
                return;
            }
            case 'drag': {
                if (!need(['car', 'bike'], 'Drag races need a car or a motorbike')) return;
                const race = this.raceFor(s), a = this.act;
                v.place(race.start.x, this.world.groundAt(race.start.x, race.start.z), race.start.z, Math.atan2(s.dir[0], s.dir[1]));
                a.current = { kind: 'race', race, idx: 0, time: -3, started: false, best: g.progress.races[race.id] };
                g.ui.big('3', 0.9); a.setMarkersVisible(false); if (g.audio) g.audio.beep(0);
                return;
            }
            case 'boatrace': {
                const race = this.raceFor(s);
                if (this.act.county) this.act.county.startOnWater(race, ['boat']);
                return;
            }
            case 'airrace': case 'flight': if (need(['plane'], 'This needs an aircraft (they stand on the apron)')) this.startAir(s); return;
            case 'taxi': this.act.startTaxi(); return;
            case 'delivery': if (this.act.county) this.act.county.startDelivery(s.name); return;
            case 'tow': case 'ambulance': case 'fire': if (need(['car'], 'This job needs a car, a van or a truck')) this.startCallouts(s); return;
            case 'bounty': this.startBounty(s); return;
            case 'rampage': this.startRampage(s); return;
            case 'meet': if (need(['car', 'bike'], 'Bring a car or a motorbike to the meet')) this.carMeet(s); return;
            case 'range': if (g.range && g.mode === 'foot') g.range.start({ x: s.x, z: s.z, name: s.name }); return;
            case 'cinema': this.cinema(s); return;
            case 'hunt': this.huntStand(s); return;
            default: this.minigame(s);
        }
    }

    // ------------------------------------------------------------------ races
    kerb(s) {
        const e = this.plan.edges[s.edge];
        if (!e) return null;
        return { x: s.x, z: s.z, y: this.world.groundAt(s.x, s.z), yaw: s.yaw, edge: e, t: Math.max(0.3, Math.min(0.7, s.t)) };
    }
    raceFor(s) {
        if (s.race) return s.race;
        const county = this.act.county, C = ROAD;
        const W = (p) => ({ x: p.x, z: p.z, y: p.y !== undefined ? p.y : this.world.groundAt(p.x, p.z) });
        let start, cps = null, speed = 20;
        if (s.kind === 'boatrace') {
            start = { x: s.x, z: s.z, y: 0.5 };
            cps = s.gates.map((p) => ({ x: p.x, z: p.z, y: 0.6 }));
            speed = 15;
        } else if (s.kind === 'drag') {
            const [ux, uz] = s.dir, [x0, z0] = s.from;
            start = { x: x0 + ux * 12, z: z0 + uz * 12 };
            start.y = this.world.groundAt(start.x, start.z);
            cps = [0.33, 0.66, 1].map((t) => W({ x: start.x + ux * 400 * t, z: start.z + uz * 400 * t }));
            speed = 15;
        } else {
            start = this.kerb(s);
            if (!start || !county) return null;
            const keep = county.rng;
            county.rng = new Rng(9000 + s.id);
            try {
                const street = (e) => (e.cls === C.AVENUE.id ? 3 : e.cls === C.STREET.id ? 2 : e.cls === C.HIGHWAY.id ? 0.3 : 0.6);
                const suburban = (e) => (e.cls === C.STREET.id ? 3 : e.cls === C.RESID.id ? 1.5 : e.cls === C.HIGHWAY.id ? 0.1 : 1);
                const rally = (e) => (e.cls === C.DIRT.id ? 5 : e.cls === C.RURAL.id ? 1.2 : 0.05);
                if (s.kind === 'sprint') { cps = county.walk(start, 1500, street); speed = 21; }
                else if (s.kind === 'circuit') { cps = county.walk(start, 1300, suburban, true); speed = 19; }
                else if (s.kind === 'dirtbike') { cps = county.walk(start, 1800, rally); speed = 15; }
                else if (s.kind === 'trial') {
                    // to a junction 1.6 to 2.6 km off, by the roads, gates every 260 m
                    const net = this.net, rng = county.rng, from = start.edge.b;
                    for (let k = 0; k < 10 && !cps; k++) {
                        const a = rng.float(0, Math.PI * 2), r = rng.float(1600, 2600);
                        const to = net.nearestNode(s.x + Math.cos(a) * r, s.z + Math.sin(a) * r);
                        if (to < 0 || to === from) continue;
                        const path = net.route(from, to, 5000);
                        if (!path || path.length < 6) continue;
                        cps = county.thin(path.map((id) => ({ x: net.nodes[id].x, z: net.nodes[id].z, id })), start, 260);
                    }
                    speed = 23;
                } else if (s.kind === 'offroad') {
                    // gate to gate over open ground, as the Amber Fields run does
                    const lots = this.world.lotsNear(s.x, s.z, 1100, (l) => l.landUse === 'field' || l.landUse === 'pasture' || l.landUse === 'forest' || l.landUse === 'scrub', 400);
                    const b = this.net.nodes[start.edge.b], pts = [W(b)]; let cur = start;
                    for (let k = 0; k < 9 && lots.length; k++) {
                        let bi = -1, bd = 1e9;
                        lots.forEach((l, i) => { const d = Math.hypot(l.x - cur.x, l.z - cur.z); if (d > 160 && d < 320 && d < bd && !pts.some((p) => Math.hypot(p.x - l.x, p.z - l.z) < 190)) { bd = d; bi = i; } });
                        if (bi < 0) break;
                        const l = lots.splice(bi, 1)[0]; pts.push(W(l)); cur = l;
                    }
                    cps = pts.length >= 4 ? pts : county.walk(start, 1800, rally);
                    speed = 14;
                }
            } finally { county.rng = keep; }
        }
        if (!cps || cps.length < 3) return null;
        let len = Math.hypot(cps[0].x - start.x, cps[0].z - start.z);
        for (let k = 1; k < cps.length; k++) len += Math.hypot(cps[k].x - cps[k - 1].x, cps[k].z - cps[k - 1].z);
        s.race = { id: 'm' + s.id, name: s.name, start, checkpoints: cps, length: len, par: Math.round(len / speed), site: s };
        return s.race;
    }
    // activities.js tells: a race is over (medal: 'GOLD', 'SILVER', 'BRONZE' or null)
    raceFinished(race, medal) {
        const s = race.site;
        if (!s) return;
        this.record(s);
        const c = s.county;
        if (!medal || !this.series[c] || !this.series[c].includes(s.id)) return;
        const S = this.prog.series, list = S[c] || (S[c] = []);
        if (!list.includes(s.id)) list.push(s.id);
        const all = this.series[c].length, n = list.filter((id) => this.series[c].includes(id)).length;
        const name = `${COUNTIES[c].name.replace(' County', '')} Race Series`;
        if (n === all) { this.pay(10000, 'series'); this.game.ui.toast(`${name} complete: a medal in all ${all} races! *+$10,000*`, { kind: 'mission', icon: 'check', secs: 6 }); }
        else this.game.ui.toast(`${name}: a medal in ${n} of ${all} races`, { kind: 'mission', icon: 'check', secs: 4 });
    }

    // ------------------------------------------------------------------ flying
    lessonsDone(s) { const r = this.prog.acts[s.id]; return r && r.l ? r.l.length : 0; }
    startAir(s) {
        const g = this.game, rw = s.runway, cx = (rw.x0 + rw.x1) / 2, L = rw.x1 - rw.x0;
        const ground = (x, z) => this.world.groundAt(x, z);
        let rings, title, par, lesson = -1, land = false;
        if (s.kind === 'airrace') {
            rings = [];
            for (let k = 0; k < 10; k++) {
                const a = k / 10 * Math.PI * 2, R = 1300 + (k % 3) * 250;
                const x = cx + Math.cos(a) * R, z = rw.z + Math.sin(a) * R * 0.75;
                rings.push({ x, z, y: Math.max(ground(x, z), 0) + 90 + (k % 4) * 30 });
            }
            rings.push({ x: cx, z: rw.z, y: ground(cx, rw.z) + 60 });
            title = s.name;
        } else {
            lesson = Math.min(3, this.lessonsDone(s));
            const y0 = ground(rw.x0, rw.z);
            if (lesson === 0) { title = 'Lesson 1: take off and climb'; rings = [0.75, 1.1, 1.5].map((f, i) => ({ x: rw.x0 + L * f, z: rw.z, y: y0 + 30 + i * 35 })); }
            else if (lesson === 1) { title = 'Lesson 2: a low pass over the runway'; rings = [{ x: rw.x1 + 900, z: rw.z, y: y0 + 120 }, { x: rw.x1 + 300, z: rw.z, y: y0 + 40 }, ...[0.85, 0.6, 0.35, 0.1].map((f) => ({ x: rw.x0 + L * f, z: rw.z, y: y0 + 14 }))]; }
            else if (lesson === 2) { title = 'Lesson 3: once round the field'; rings = []; for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; rings.push({ x: cx + Math.cos(a) * 1000, z: rw.z + Math.sin(a) * 700, y: y0 + 120 }); } }
            else { title = 'Lesson 4: land on the runway and stop'; rings = [{ x: rw.x1 + 1400, z: rw.z, y: y0 + 140 }, { x: rw.x1 + 500, z: rw.z, y: y0 + 50 }]; land = true; }
        }
        let len = 0, prev = g.playerPos();
        for (const r of rings) { len += Math.hypot(r.x - prev.x, r.y - prev.y, r.z - prev.z); prev = r; }
        par = Math.round(len / (s.kind === 'airrace' ? 55 : 40)) + (land ? 40 : 0) + (lesson === 0 ? 20 : 0);
        const self = this, a = this.act;
        const c = {
            kind: 'air', site: s, idx: 0, time: 0, rings, title, par, lesson, land, landT: 0, car: g.vehicle,
            update(dt) { self.updateAir(this, dt); },
            blips(out) { const r = this.rings[this.idx]; out.push(this.blip || (this.blip = { size: 6, edge: true, cat: 'objective', color: '#a8c8ff', label: 'Ring', kind: 'fly through the ring' })); this.blip.x = r ? r.x : rw.x0 + L * 0.5; this.blip.z = r ? r.z : rw.z; },
        };
        a.current = c;
        a.setMarkersVisible(false);
        g.ui.big(s.kind === 'airrace' ? 'AIR RACE' : 'FLIGHT SCHOOL', 2);
        g.ui.message(`${title}. Gold under ${fmt(par)}. E gives up.`, 4);
    }
    updateAir(c, dt) {
        const g = this.game, a = this.act, v = g.vehicle;
        if (!v || v !== c.car) { a.checkpointMesh.scale.setScalar(1); a.nextGate.scale.setScalar(1); a.endActivity('Flight abandoned'); return; }
        c.time += dt;
        const p = v.group.position, r = c.rings[c.idx];
        const cm = a.checkpointMesh, nx = c.rings[c.idx + 1];
        if (r) {
            cm.visible = true; cm.scale.setScalar(3); cm.position.set(r.x, r.y - 12, r.z);
            const pr = c.idx > 0 ? c.rings[c.idx - 1] : p;
            cm.rotation.y = Math.atan2(r.x - pr.x, r.z - pr.z);
            a.nextGate.visible = !!nx; a.nextGate.scale.setScalar(3);
            if (nx) { a.nextGate.position.set(nx.x, nx.y - 12, nx.z); a.nextGate.rotation.y = Math.atan2(nx.x - r.x, nx.z - r.z); }
            a.gpsTarget = r; a.gpsLabel = `${c.title}: ring ${c.idx + 1}`;
            if (Math.hypot(p.x - r.x, p.y - r.y, p.z - r.z) < 24) { c.idx++; if (g.audio) g.audio.beep(2); }
        } else {
            cm.visible = false; a.nextGate.visible = false;
            if (!c.land) { this.airDone(c); return; }
            const rw = c.site.runway, on = p.x > rw.x0 - 30 && p.x < rw.x1 + 30 && Math.abs(p.z - rw.z) < 40;
            a.gpsTarget = { x: (rw.x0 + rw.x1) / 2, z: rw.z }; a.gpsLabel = 'Runway';
            if (on && v.speed < 2) { c.landT += dt; if (c.landT > 1) { this.airDone(c); return; } } else c.landT = 0;
            if (v.crashed || (v.damage !== undefined && v.damage > 2)) { a.endActivity('Lesson failed: that was not a landing'); return; }
        }
        const left = c.rings.length - c.idx;
        g.ui.mission(`${c.title}<br><span style="font-size:28px">${fmt(c.time)}</span><br><span style="font-size:14px">${left > 0 ? `${left} ring${left > 1 ? 's' : ''} to go` : 'land and stop'} &middot; gold ${fmt(c.par)} &middot; E gives up</span>`);
        if (g.input.consume('start')) { cm.scale.setScalar(1); a.nextGate.scale.setScalar(1); a.endActivity('Flight abandoned'); }
    }
    airDone(c) {
        const g = this.game, a = this.act, s = c.site, t = c.time;
        a.checkpointMesh.scale.setScalar(1); a.nextGate.scale.setScalar(1);
        const medal = t <= c.par ? 'GOLD' : t <= c.par * 1.2 ? 'SILVER' : t <= c.par * 1.45 ? 'BRONZE' : null;
        const pay = (medal === 'GOLD' ? 1200 : medal === 'SILVER' ? 700 : medal === 'BRONZE' ? 400 : 100) * (s.kind === 'airrace' ? 1.5 : 1);
        let note = '';
        if (s.kind === 'flight') {
            const r = this.prog.acts[s.id] || (this.prog.acts[s.id] = { n: 0 });
            r.l = r.l || [];
            if (medal && !r.l.includes(c.lesson)) { r.l.push(c.lesson); note = r.l.length === 4 ? '  Pilot\'s licence earned!' : `  Lesson ${c.lesson + 2} next.`; }
            else if (!medal) note = '  Again, a little quicker, to pass.';
            r.n++;
        } else if (this.record(s, t, false)) note = '  (new best)';
        this.pay(pay + (note.includes('licence') ? 5000 : 0), 'flight');
        g.ui.big(medal ? `${medal}!` : 'DONE', 2.5);
        a.endActivity(`${c.title}: ${fmt(t)}  +$${Math.round(pay)}${note}`);
        if (g.audio) g.audio.fanfare();
    }

    // ------------------------------------------------------------------ callouts
    // Towing, paramedic and fire: a call 250 to 900 m away; drive there and stop; then
    // (tow, paramedic) take it to the yard or the nearest hospital; (fire) hold still by
    // it for six seconds. One after another until E, or a call is missed.
    callSpot(from, rMin = 250, rMax = 900) {
        for (let k = 0; k < 30; k++) {
            const a = this.rng.float(0, Math.PI * 2), r = this.rng.float(rMin, rMax);
            const sp = this.act.kerbSpot(from.x + Math.cos(a) * r, from.z + Math.sin(a) * r);
            if (sp && this.world.onLand(sp.x, sp.z)) return { ...sp, dist: Math.hypot(sp.x - from.x, sp.z - from.z) };
        }
        return null;
    }
    startCallouts(s) {
        const g = this.game, self = this;
        const c = { kind: s.kind, site: s, car: g.vehicle, calls: 0, earned: 0, stage: 'go', time: 0, limit: 0, hold: 0, target: null,
            update(dt) { self.updateCallouts(this, dt); },
            blips(out) { if (!this.target) return; const b = this.blip || (this.blip = { size: 6, edge: true, cat: 'objective', color: '#ffc23a' }); b.x = this.target.x; b.z = this.target.z; b.label = this.label; b.kind = this.what; out.push(b); } };
        this.act.current = c;
        this.act.setMarkersVisible(false);
        g.ui.big({ tow: 'TOW TRUCK', ambulance: 'PARAMEDIC', fire: 'FIREFIGHTER' }[s.kind], 2);
        this.nextCall(c);
    }
    nextCall(c) {
        const g = this.game, P = g.playerPos(), sp = this.callSpot(P);
        if (!sp) { this.act.endActivity('No calls right now'); return; }
        c.stage = 'go'; c.target = sp; c.time = 0; c.hold = 0; c.limit = Math.round(25 + sp.dist / 9);
        const where = this.world.districtName(sp.x, sp.z);
        c.label = { tow: 'Breakdown', ambulance: 'Patient', fire: 'Fire' }[c.kind];
        c.what = { tow: 'tow job: hook up the broken-down car here', ambulance: 'paramedic: pick up the patient here', fire: 'fire: stop by it and put it out' }[c.kind];
        this.act.placeFare(sp);
        g.ui.message({ tow: `A breakdown in ${where}. ${c.limit} s.`, ambulance: `A patient in ${where} needs a hospital. ${c.limit} s.`, fire: `A fire in ${where}! ${c.limit} s.` }[c.kind], 3.5);
    }
    updateCallouts(c, dt) {
        const g = this.game, a = this.act, v = g.vehicle;
        const over = (msg) => a.endActivity(`${msg}: ${c.calls} call${c.calls === 1 ? '' : 's'}, $${c.earned}`);
        if (!v || v !== c.car) { over('Shift over'); return; }
        c.time += dt;
        const p = v.group.position, tg = c.target, d = Math.hypot(p.x - tg.x, p.z - tg.z), left = c.limit - c.time;
        a.gpsTarget = tg; a.gpsLabel = c.label;
        if (left < 0 && c.stage !== 'hold') { over({ tow: 'Too late: someone else got the tow', ambulance: 'Too late for the patient', fire: 'Too late: the fire took hold' }[c.kind] || 'Too late'); return; }
        const stopped = v.speed < 2.5;
        if (c.stage === 'go' && d < (c.kind === 'fire' ? 12 : 8) && stopped) {
            if (c.kind === 'fire') { c.stage = 'hold'; c.hold = 0; g.ui.message('Hold still: hosing it down...', 2); }
            else {
                // on to the yard (tow) or the nearest hospital (paramedic)
                let to = null;
                if (c.kind === 'tow') to = { x: c.site.x, z: c.site.z };
                else { let bd = 1e9; for (const h of this.world.content.spots.hospitals || []) { const dd = Math.hypot(h.x - p.x, h.z - p.z); if (dd < bd) { bd = dd; to = h; } } }
                if (!to) { over('Nowhere to take it'); return; }
                const dist = Math.hypot(to.x - p.x, to.z - p.z);
                c.stage = 'back'; c.target = { x: to.x, z: to.z, dist }; c.time = 0; c.limit = Math.round(30 + dist / 10);
                c.label = c.kind === 'tow' ? c.site.name : to.name || 'Hospital'; c.what = c.kind === 'tow' ? 'tow job: drop the car at the yard' : 'paramedic: the hospital';
                a.placeFare(c.target);
                g.ui.message(c.kind === 'tow' ? `Hooked up. To the yard: ${c.limit} s.` : `Patient aboard. To ${c.label}: ${c.limit} s.`, 3);
            }
        } else if (c.stage === 'hold') {
            if (d > 16) { c.stage = 'go'; } else if (stopped) c.hold += dt;
            if (c.hold > 6) this.callPaid(c, Math.round(220 + Math.max(0, left) * 4));
        } else if (c.stage === 'back' && d < 9 && stopped) {
            const dmg = v.damage ? Math.min(0.5, v.damage * 0.3) : 0;
            this.callPaid(c, Math.round((140 + tg.dist * 0.1 + Math.max(0, left) * 3) * (1 - dmg)));
        }
        g.ui.mission(`${({ tow: 'TOW TRUCK', ambulance: 'PARAMEDIC', fire: 'FIREFIGHTER' })[c.kind]} &middot; ${c.label}<br><span style="font-size:26px">${c.stage === 'hold' ? `${Math.max(0, 6 - c.hold).toFixed(1)} s` : `${Math.round(d)} m`}</span> &middot; ${Math.max(0, Math.ceil(left))} s<br><span style="font-size:14px">calls ${c.calls} &middot; $${c.earned} &middot; E to end the shift</span>`);
        if (g.input.consume('start')) over('Shift over');
    }
    callPaid(c, n) {
        const g = this.game;
        n = this.pay(n, c.kind);
        c.calls++; c.earned += n;
        this.record(c.site, c.calls);
        g.ui.message({ tow: `Delivered to the yard: +$${n}`, ambulance: `Patient delivered: +$${n}`, fire: `Fire out: +$${n}` }[c.kind], 3);
        this.nextCall(c);
    }

    // ------------------------------------------------------------------ the street
    // A person put down at a kerb near (x, z) (the people of ai/peds.js), or null.
    person(x, z, r = 40) {
        const g = this.game;
        if (!g.peds) return null;
        const nr = this.plan.nearestRoad(x, z, r);
        if (!nr) return null;
        // (every person of the pool is out: the one furthest from the player makes room)
        if (!g.peds.free.length) {
            const P = g.playerPos(), L = g.peds.list;
            let fi = -1, fd = -1;
            for (let i = 0; i < L.length; i++) { const q = L[i]; if (q.mission) continue; const d = (q.x - P.x) ** 2 + (q.z - P.z) ** 2; if (d > fd) { fd = d; fi = i; } }
            if (fi >= 0) g.peds.remove(fi);
        }
        const p = g.peds.spawnAt(nr.edge, 1, nr.t * nr.edge.len, 1);
        if (!p) return null;
        p.mission = true;
        return p;
    }
    alive(p) { return !!p && this.game.peds.list.includes(p); }
    down(p) { return p.mode === 'dead' || p.mode === 'down' || (p.hp !== undefined && p.hp <= 0); }
    startBounty(s) {
        const g = this.game, P = g.playerPos(), self = this;
        const sp = this.callSpot(P, 160, 420);
        const p = sp && this.person(sp.x, sp.z);
        if (!p) { g.ui.message('No word on the target right now. Try later.', 3); return; }
        p.mode = 'idle'; p.idle = 9999; p.hp = 90;
        const c = { kind: 'bounty', site: s, p, time: 0, limit: 150, seen: false, onEnd() { p.mission = false; },
            update(dt) { self.updateHunted(this, dt, 'bounty'); },
            blips(out) { const b = this.blip || (this.blip = { size: 6, edge: true, cat: 'objective', color: '#ff3d3d', label: s.name.replace('Bounty: ', ''), kind: 'bounty: bring him down' }); b.x = this.p.x; b.z = this.p.z; out.push(b); } };
        this.act.current = c;
        this.act.setMarkersVisible(false);
        g.ui.big('BOUNTY', 2);
        g.ui.message(`${s.name.replace('Bounty: ', '')} was seen in ${this.world.districtName(sp.x, sp.z)}. Bring him down: ${c.limit} s.`, 4);
    }
    updateHunted(c, dt, what) {
        const g = this.game, a = this.act, p = c.p, P = g.playerPos();
        c.time += dt;
        if (!this.alive(p)) { a.endActivity(what === 'bounty' ? 'The target got away' : 'The robber got away'); this.cooldown(c.site); return; }
        const d = Math.hypot(p.x - P.x, p.z - P.z), left = c.limit - c.time;
        a.gpsTarget = p; a.gpsLabel = what === 'bounty' ? 'Target' : 'Robber';
        if (this.down(p)) {
            const pay = what === 'bounty' ? 600 + (c.site.id % 5) * 100 : 300;
            this.pay(pay, what);
            this.record(c.site, c.time, false);
            g.ui.big(what === 'bounty' ? 'BOUNTY COLLECTED' : 'ROBBER STOPPED', 2.5);
            a.endActivity(what === 'bounty' ? `Bounty paid: +$${pay}` : `The shopkeeper's reward: +$${pay}`);
            if (what !== 'bounty') this.cooldown(c.site);
            return;
        }
        // seen: he runs (and keeps running)
        if (d < 30 || c.seen) {
            if (!c.seen) { c.seen = true; g.ui.message(what === 'bounty' ? 'He has seen you: he runs!' : 'After him!', 2); }
            if (p.mode !== 'flee' && p.mode !== 'stagger' && g.peds) g.peds.flee(p, P.x, P.z, 12);
        }
        if (left < 0 || d > 700) { a.endActivity(what === 'bounty' ? 'The target got away' : 'The robber got away'); this.cooldown(c.site); return; }
        g.ui.mission(`${what === 'bounty' ? 'BOUNTY' : 'ROBBERY'} &middot; ${what === 'bounty' ? c.site.name.replace('Bounty: ', '') : 'stop the robber'}<br><span style="font-size:26px">${Math.round(d)} m</span> &middot; ${Math.ceil(left)} s<br><span style="font-size:14px">bring him down &middot; E gives up</span>`);
        if (g.input.consume('start')) a.endActivity('Given up');
    }
    startRampage(s) {
        const g = this.game, self = this;
        if (g.mode !== 'foot') { g.ui.message('Rampages are on foot', 2); return; }
        if (g.weapons) g.weapons.equip('mp5', true);
        const dead = new Set();
        for (const p of g.peds ? g.peds.list : []) if (this.down(p)) dead.add(p);
        const want = s.county === 0 ? 8 : 6;
        const c = { kind: 'rampage', site: s, time: 0, limit: 60, n: 0, want, dead,
            update(dt) { self.updateRampage(this, dt); }, blips() {} };
        this.act.current = c;
        this.act.setMarkersVisible(false);
        g.ui.big('RAMPAGE', 2);
        g.ui.message(`Sixty seconds: take down ${want}.`, 3);
    }
    updateRampage(c, dt) {
        const g = this.game, a = this.act;
        c.time += dt;
        for (const p of g.peds ? g.peds.list : []) if (!c.dead.has(p) && p.mode === 'dead') { c.dead.add(p); c.n++; }
        const left = c.limit - c.time;
        if (c.n >= c.want || left <= 0) {
            const won = c.n >= c.want, pay = won ? 800 + Math.round(left) * 10 : c.n * 40;
            this.pay(pay, 'rampage');
            const rec = this.record(c.site, c.n);
            g.ui.big(won ? 'RAMPAGE COMPLETE' : 'RAMPAGE OVER', 2.5);
            a.endActivity(`${c.n} down  +$${pay}${rec ? ' (best)' : ''}`);
            return;
        }
        g.ui.mission(`RAMPAGE<br><span style="font-size:28px">${c.n} / ${c.want}</span><br><span style="font-size:14px">${Math.ceil(left)} s left &middot; E gives up</span>`);
        if (g.input.consume('start')) a.endActivity(`Rampage given up: ${c.n} down`);
    }
    cooldown(s) { if (s) { s.cool = this.game.realTime + 240; this.nearT = 0; } }
    startEncounter(s) {
        const g = this.game, self = this, a = this.act;
        if (s.kind === 'robbery') {
            const p = this.person(s.x, s.z, 30);
            if (!p) { this.cooldown(s); return; }
            p.hp = 60;
            g.peds.flee(p, s.x + Math.sin(s.yaw || 0), s.z + Math.cos(s.yaw || 0), 12);
            const c = { kind: 'robbery', site: s, p, time: 0, limit: 60, seen: true, onEnd() { p.mission = false; },
                update(dt) { self.updateHunted(this, dt, 'robbery'); },
                blips(out) { const b = this.blip || (this.blip = { size: 6, edge: true, cat: 'objective', color: '#9ef0ff', label: 'Robber', kind: 'robbery: stop him' }); b.x = this.p.x; b.z = this.p.z; out.push(b); } };
            a.current = c; a.setMarkersVisible(false);
            g.ui.big('ROBBERY IN PROGRESS', 2);
            g.ui.message('Stop thief! Bring the robber down before he gets away.', 3.5);
            return;
        }
        if (s.kind === 'lift') {
            const p = this.person(s.x, s.z, 30);
            if (!p) { this.cooldown(s); return; }
            p.mode = 'idle'; p.idle = 9999; p.wave = 1;
            const pv = g.peds.pave(this.plan.edges[s.edge] || this.plan.nearestRoad(s.x, s.z, 40).edge, 1, (s.t || 0.5) * (this.plan.edges[s.edge] ? this.plan.edges[s.edge].len : 20), {}); p.x = pv.x; p.z = pv.z;
            const c = { kind: 'lift', site: s, passenger: p, stage: 'pickup', time: 0, limit: 40, pick: { x: p.x, z: p.z }, car: g.vehicle,
                update(dt) { self.updateLift(this, dt); },
                blips(out) { const t = this.stage === 'pickup' ? this.pick : this.drop; if (!t) return; const b = this.blip || (this.blip = { size: 6, edge: true, cat: 'objective', color: '#9ef0ff' }); b.x = t.x; b.z = t.z; b.label = this.stage === 'pickup' ? 'Hitch-hiker' : 'Drop-off'; b.kind = 'encounter: someone needs a lift'; out.push(b); } };
            a.current = c; a.setMarkersVisible(false);
            a.placeFare(c.pick);
            g.ui.message('Someone is waving for a lift. Stop beside them.', 3.5);
            return;
        }
        if (s.kind === 'chase') {
            const T = g.traffic, P = g.playerPos();
            let best = null, bd = 220 * 220;
            if (T) for (const ag of T.agents) { const d = (ag.x - P.x) ** 2 + (ag.z - P.z) ** 2; if (d > 400 && d < bd) { bd = d; best = ag; } }
            if (!best) { s.cool = g.realTime + 30; return; }
            const c = { kind: 'chase', site: s, ag: best, time: 0, limit: 80, close: 0, car: g.vehicle,
                update(dt) { self.updateChase(this, dt); },
                blips(out) { const b = this.blip || (this.blip = { size: 6, edge: true, cat: 'objective', color: '#ff3d3d', label: 'Getaway car', kind: 'car chase: stay right on it' }); b.x = this.ag.x; b.z = this.ag.z; out.push(b); } };
            a.current = c; a.setMarkersVisible(false);
            g.ui.big('CAR CHASE', 2);
            g.ui.message('A getaway car! Stay right on its tail (within 12 m) for five seconds.', 4);
        }
    }
    updateLift(c, dt) {
        const g = this.game, a = this.act, v = g.vehicle;
        if (!v || v !== c.car) { a.endActivity('The hitch-hiker gave up on you'); this.cooldown(c.site); return; }
        c.time += dt;
        const p = v.group.position, tg = c.stage === 'pickup' ? c.pick : c.drop, d = Math.hypot(p.x - tg.x, p.z - tg.z), left = c.limit - c.time;
        a.gpsTarget = tg; a.gpsLabel = c.stage === 'pickup' ? 'Hitch-hiker' : 'Drop-off';
        if (left < 0) { a.endActivity(c.stage === 'pickup' ? 'The hitch-hiker got another lift' : 'Your passenger got out, fed up'); this.cooldown(c.site); return; }
        if (d < 7 && v.speed < 2.5) {
            if (c.stage === 'pickup') {
                if (g.people && c.passenger) g.people.seq.fare(v, true, c.passenger, c.passenger.look);
                if (c.passenger && g.peds) { const i = g.peds.list.indexOf(c.passenger); if (i >= 0) g.peds.remove(i); c.passenger = null; }
                const sp = this.callSpot(p, 600, 1600);
                if (!sp) { a.endActivity('Never mind'); return; }
                c.drop = sp; c.stage = 'drop'; c.time = 0; c.limit = Math.round(35 + sp.dist / 9); c.dist = sp.dist;
                a.placeFare(sp);
                g.ui.message(`"${this.world.districtName(sp.x, sp.z)}, if you're going that way." ${c.limit} s.`, 3.5);
            } else {
                if (g.people) g.people.seq.fare(v, false);
                const pay = this.pay(40 + c.dist * 0.06 + Math.max(0, left) * 2, 'lift');
                this.record(c.site);
                a.endActivity(`"Thanks for the lift!" +$${pay}`);
                this.cooldown(c.site);
                return;
            }
        }
        g.ui.mission(`A LIFT &middot; ${c.stage === 'pickup' ? 'pick up' : 'drop off'}<br><span style="font-size:26px">${Math.round(d)} m</span> &middot; ${Math.ceil(left)} s<br><span style="font-size:14px">E gives up</span>`);
        if (g.input.consume('start')) { a.endActivity('Given up'); this.cooldown(c.site); }
    }
    updateChase(c, dt) {
        const g = this.game, a = this.act, v = g.vehicle, T = g.traffic;
        if (!v || v !== c.car) { a.endActivity('The getaway car is gone'); this.cooldown(c.site); return; }
        c.time += dt;
        const p = v.group.position, ag = c.ag, gone = !T || !T.agents.includes(ag);
        const d = Math.hypot(p.x - ag.x, p.z - ag.z), left = c.limit - c.time;
        if (gone) {
            // rammed (it became a car of its own) or lost
            if (d < 40) this.chaseWon(c); else { a.endActivity('You lost them'); this.cooldown(c.site); }
            return;
        }
        a.gpsTarget = ag; a.gpsLabel = 'Getaway car';
        // it drives off quicker than the traffic round it
        ag.vmax = Math.max(ag.vmax || 0, 24);
        if (d < 12) c.close += dt;
        if (c.close >= 5) { this.chaseWon(c); return; }
        if (left < 0 || d > 600) { a.endActivity('They got away'); this.cooldown(c.site); return; }
        g.ui.mission(`CAR CHASE<br><span style="font-size:26px">${Math.round(d)} m</span> &middot; ${Math.ceil(left)} s<br><span style="font-size:14px">on its tail ${c.close.toFixed(1)} / 5 s &middot; E gives up</span>`);
        if (g.input.consume('start')) { a.endActivity('Given up'); this.cooldown(c.site); }
    }
    chaseWon(c) {
        const pay = this.pay(500 + Math.max(0, c.limit - c.time) * 5, 'chase');
        this.record(c.site, c.time, false);
        this.game.ui.big('STOPPED THEM', 2);
        this.act.endActivity(`The police thank you: +$${pay}`);
        this.cooldown(c.site);
    }

    // ------------------------------------------------------------------ car meets
    carMeet(s) {
        const g = this.game, v = g.vehicle, sp = v.spec || {};
        if (s.judged && g.realTime - s.judged < 90) { g.ui.message('The judges have seen this one. Come back later.', 2.5); return; }
        s.judged = g.realTime;
        const pw = (sp.power || 150000) / Math.max(400, sp.mass || 1400);      // watts a kilo
        const tune = v.tune ? Object.values(v.tune).reduce((a, b) => a + (Number(b) || 0), 0) : 0;
        const finish = { chrome: 12, pearl: 9, metallic: 6, matte: 7, carbon: 10, satin: 5 }[(v.finish || (g.carConfig && v === g.ownCar ? g.carConfig.finish : '')) || ''] || 3;
        const dmg = Math.min(30, (v.damage || 0) * 25);
        const score = Math.max(5, Math.min(100, Math.round(pw * 0.22 + tune * 4 + finish + this.rng.float(0, 12) - dmg)));
        const stars = Math.max(1, Math.min(5, Math.round(score / 20)));
        const pay = this.pay(score * 8, 'meet');
        const rec = this.record(s, score);
        g.ui.big(`${'*'.repeat(stars)} ${score} POINTS`, 2.5);
        g.ui.message(`The judges: ${score >= 80 ? '"A proper machine."' : score >= 55 ? '"Nice build."' : score >= 30 ? '"It goes, I suppose."' : '"Did you drive it through a hedge?"'}  +$${pay}${rec ? ' (your best here)' : ''}`, 4.5);
    }
    cinema(s) {
        const g = this.game;
        if (g.money < 12) { g.ui.message('A ticket is $12', 2); return; }
        g.money -= 12;
        const film = FILMS[(s.id + Math.floor(g.hour)) % FILMS.length];
        g.ui.fade(true);
        g.hour = (g.hour + 2) % 24;
        this.record(s);
        setTimeout(() => { g.ui.fade(false); g.ui.message(`You saw "${film}". Two hours have gone by.`, 4); }, 900);
    }
    huntStand(s) {
        const g = this.game, H = g.hunting;
        if (!H) return;
        if (g.mode !== 'foot') { g.ui.message('Get out to hunt', 2); return; }
        if (H.bag.length) H.sell(H.bag.reduce((a, b) => a + b.pay, 0), H.bagText());
        else if (H.active) H.end('Hunt called off');
        else H.start({ x: s.x, z: s.z, mx: s.x, mz: s.z, my: s.y, name: s.name, r: 3 });
    }

    // ------------------------------------------------------------------ games with a meter
    // A bar runs up and down; E stops it. Where it stops against the green part scores.
    minigame(s) {
        const g = this.game, self = this, a = this.act;
        const cost = { gym: 10, golf: 10, bowling: 8, arcade: 2, bar: 8, club: 15 }[s.kind] || 0;
        if (g.money < cost) { g.ui.message(`That costs $${cost}`, 2); return; }
        g.money -= cost;
        const cfg = GAMES[s.kind];
        if (!cfg) return;
        if (s.kind === 'bar') { const L = g.loadouts && g.loadouts[g.who]; if (L) L.health = Math.min(100, L.health + 20); }
        const c = { kind: 'meter', site: s, t: this.rng.float(0, 2), n: 0, score: 0, last: '', over: false, cfg, frames: [],
            update(dt) { self.updateMeter(this, dt); }, blips() {} };
        a.current = c; a.setMarkersVisible(false);
        g.ui.big(cfg.title.toUpperCase(), 1.6);
    }
    updateMeter(c, dt) {
        const g = this.game, a = this.act, cfg = c.cfg, s = c.site, P = g.playerPos();
        if (Math.hypot(P.x - s.x, P.z - s.z) > 8 || g.mode !== 'foot') { a.endActivity('You walked off'); return; }
        const sp = cfg.speed + (cfg.faster || 0) * c.n;
        c.t += dt;
        const m = 0.5 - 0.5 * Math.cos(c.t * sp);
        const [lo, hi] = cfg.zone(c);
        let bar = '';
        for (let k = 0; k < 24; k++) {
            const x = (k + 0.5) / 24, cur = Math.abs(x - m) < 0.5 / 24;
            bar += cur ? '<b style="color:#fff">|</b>' : x >= lo && x <= hi ? '<span style="color:#7dff9a">=</span>' : '<span style="color:#557">-</span>';
        }
        g.ui.mission(`${cfg.title}<br><span style="font-family:monospace;font-size:20px">[${bar}]</span><br><span style="font-size:14px">${c.last} &middot; ${cfg.count(c)} &middot; E: now</span>`);
        a.gpsTarget = null;
        if (g.input.consume('start')) {
            const inZone = m >= lo && m <= hi, close = 1 - Math.min(1, Math.abs(m - (lo + hi) / 2) / Math.max(0.05, (hi - lo) / 2 + 0.25));
            c.last = cfg.hit(c, inZone, close, m, this.rng);
            c.n++;
            c.t = this.rng.float(0, 2);
            if (c.over || c.n >= cfg.rounds) {
                const r = cfg.end(c, this.rng), rec = this.record(s, r.score);
                const pay = this.pay(r.pay, s.kind);
                if (s.kind === 'gym') { const L = g.loadouts && g.loadouts[g.who]; if (L) L.health = 100; this.prog.fitness = (this.prog.fitness || 0) + r.score; }
                if (s.kind === 'club') g.hour = (g.hour + 1) % 24;
                a.endActivity(`${r.text}${pay ? `  +$${pay}` : ''}${rec ? '  (your best here)' : ''}`);
            }
        }
    }

    // ------------------------------------------------------------------ the test
    // One kind played through in the page by script (web/test/activitymap.mjs --play 1, one
    // call per kind): the place of that kind nearest where the test began, started at its
    // marker, its objective met by moving the player or the car there, finished.
    testKinds() { return TEST_KINDS.slice(); }
    async selfTest(kind) {
        const g = this.game, a = this.act;
        // (n frames, or twenty seconds at most: a test never hangs on a game that stopped)
        const frames = (n) => new Promise((r) => { const f0 = g.stats.frames, t0 = performance.now(); const t = () => (g.stats.frames >= f0 + n || performance.now() - t0 > 20000 ? r() : setTimeout(t, 10)); t(); });
        const press = async () => { g.input.edges.add('start'); await frames(2); };
        const O = this.testFrom || (this.testFrom = { x: g.playerPos().x, z: g.playerPos().z });
        const nearest = (list) => { let best = null, bd = 1e12; for (const s of list) { const d = (s.x - O.x) ** 2 + (s.z - O.z) ** 2; if (d < bd) { bd = d; best = s; } } return best; };
        const near = (k) => nearest(this.sites.filter((s) => s.kind === k));
        const car = () => { if (g.mode !== 'drive') { const c = g.ownCar; if (c) g.enterVehicle(c, true); } return g.vehicle; };
        const toFoot = async () => { if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); await frames(30); if (g.people && g.people.seq && g.people.seq.player) g.people.seq.player.finish(true); await frames(3); } };
        const goto = async (x, z, foot) => {
            if (foot) { await toFoot(); g.player.place(x, this.world.groundAt(x, z, 1e9), z, 0); }
            else { const v = car(); v.place(x, this.world.groundAt(x, z), z, 0); v.vel.set(0, 0, 0); }
            this.nearT = 0; await frames(4);
        };
        const money = () => g.money;
        const meter = ['gym', 'hoops', 'golf', 'tennis', 'bowling', 'arcade', 'bar', 'club', 'fishing'];
        const run = async () => {
            // (the going-out places are rooms: game/venues.js plays one of the kind; none with a building near: the marker's game below)
            if (g.venues && g.venues.sites.some((q) => q.kind === kind)) { const r = await g.venues.selfTest(kind, frames); if (r) return r; }
            if (meter.includes(kind)) {
                const s = near(kind); if (!s) return { ok: true, note: 'none on the map' };
                g.money += 100;
                await goto(s.x, s.z, true);
                await press();
                if (!a.current || a.current.kind !== 'meter') return { ok: false, note: `did not start (${a.current && a.current.kind}) hint "${g.ui.hintText}"` };
                for (let k = 0; k < 60 && a.current; k++) await press();
                const r = this.prog.acts[s.id];
                return { ok: !a.current && !!r && r.n > 0, note: `${s.name}: ${r ? `played ${r.n}, best ${r.b}` : 'no record'}` };
            }
            if (['sprint', 'circuit', 'trial', 'drag', 'offroad', 'dirtbike'].includes(kind)) {
                const s = near(kind); if (!s) return { ok: true, note: 'none on the map' };
                await goto(s.x, s.z, false);
                const m0 = money();
                await press();
                const c = a.current;
                if (!c || c.kind !== 'race') return { ok: false, note: `did not start (hint "${g.ui.hintText}")` };
                c.time = 0.01;
                for (let k = 0; k < 80 && a.current; k++) { const cp = c.race.checkpoints[c.idx]; if (!cp) break; g.vehicle.place(cp.x, this.world.groundAt(cp.x, cp.z), cp.z, 0); c.time += 2; await frames(2); }
                const best = g.progress.races[c.race.id];
                return { ok: !a.current && best > 0 && money() > m0, note: `${s.name}: ${c.race.checkpoints.length} gates, ${Math.round(c.race.length)} m, best ${best}, par ${c.race.par}` };
            }
            if (['tow', 'ambulance', 'fire'].includes(kind)) {
                const s = near(kind); if (!s) return { ok: true, note: 'none on the map' };
                await goto(s.x, s.z, false);
                await press();
                const c = a.current;
                if (!c || c.kind !== kind) return { ok: false, note: `did not start (hint "${g.ui.hintText}")` };
                for (let k = 0; k < 6 && a.current === c && c.calls < 1; k++) {
                    const t = c.target; g.vehicle.place(t.x, this.world.groundAt(t.x, t.z), t.z, 0); g.vehicle.vel.set(0, 0, 0);
                    await frames(kind === 'fire' ? 420 : 8);
                }
                const calls = c.calls;
                a.endActivity();
                return { ok: calls >= 1, note: `${s.name}: ${calls} call(s), $${c.earned}` };
            }
            if (kind === 'meet') { const s = near('meet'); if (!s) return { ok: true, note: 'none' }; await goto(s.x, s.z, false); const m0 = money(); await press(); return { ok: money() > m0, note: `${s.name}: ${this.best(s)} points` }; }
            if (kind === 'cinema') { const s = near('cinema'); if (!s) return { ok: true, note: 'none' }; g.money += 20; await goto(s.x, s.z, true); const h0 = g.hour; await press(); await frames(80); return { ok: ((g.hour - h0 + 24) % 24) > 1.9 && ((g.hour - h0 + 24) % 24) < 3.5, note: `${s.name}: ${h0.toFixed(1)} h -> ${g.hour.toFixed(1)} h` }; }
            if (kind === 'package') { const k = nearest(this.packages.filter((q) => !this.prog.packages.includes(q.id))); await goto(k.x, k.z, true); await frames(10); return { ok: this.prog.packages.includes(k.id), note: `package ${k.id + 1} of ${this.packages.length}` }; }
            if (kind === 'card') { const k = nearest(this.cards.filter((q) => !this.prog.postcards.includes(q.id))); await goto(k.x, k.z, true); await frames(10); return { ok: this.prog.postcards.includes(k.id), note: `postcard ${k.id}, ${this.prog.postcards.length}/${this.totalCards()}` }; }
            if (kind === 'flight') {
                const s = near('flight'); if (!s) return { ok: true, note: 'none' };
                await goto(s.x, s.z, false); await press();
                const refused = !a.current;
                // in one of the aircraft on the apron (the rental fleet puts them there as the player comes near)
                await frames(30);
                let plane = null, bd = 1e12;
                for (const v of g.vehicles) if (v.type === 'plane') { const d = (v.group.position.x - s.x) ** 2 + (v.group.position.z - s.z) ** 2; if (d < bd) { bd = d; plane = v; } }
                if (!plane) return { ok: refused, note: 'a car is refused; no aircraft near to fly the lesson' };
                await toFoot(); g.enterVehicle(plane, true); await frames(3);
                plane.place(s.x, this.world.groundAt(s.x, s.z), s.z, 0); plane.vel.set(0, 0, 0);
                this.nearT = 0; await frames(4); await press();
                const c = a.current;
                let rings = 0;
                if (c && c.kind === 'air') for (let k = 0; k < 20 && a.current === c; k++) { const r = c.rings[c.idx]; if (!r) break; plane.place(r.x, r.y, r.z, 0); if (plane.pos) { plane.pos.y = r.y; if (plane.prevPos) plane.prevPos.copy(plane.pos); plane.onGround = false; } plane.vel.set(0, 0, 0); await frames(2); rings++; }
                if (a.current) a.endActivity();
                if (g.vehicle === plane) { g.exitVehicle(); await frames(20); if (g.people && g.people.seq && g.people.seq.player) g.people.seq.player.finish(true); }
                const why = c ? '' : ` (hint "${g.ui.hintText}", in ${this.inSite ? this.inSite.name : 'none'}, act marker ${a.inMarker ? a.inMarker.type : 'none'}, mode ${g.mode}, vehicle ${g.vehicle && g.vehicle.type}, dy ${(g.playerPos().y - s.y).toFixed(1)}, d ${Math.hypot(g.playerPos().x - s.x, g.playerPos().z - s.z).toFixed(1)})`;
                return { ok: refused && !!c && rings > 0 && rings <= c.rings.length + 1 && this.lessonsDone(s) > 0, note: `a car is refused${why}; in the ${plane.name || 'aircraft'} a lesson of ${c ? c.rings.length : 0} rings, ${rings} flown through, lessons passed ${this.lessonsDone(s)}` };
            }
            if (kind === 'bounty' || kind === 'robbery') {
                const s = near(kind); if (!s) return { ok: true, note: 'none' };
                await goto(s.x, s.z, true);
                if (kind === 'bounty') await press(); else this.startEncounter(s);
                const c = a.current; if (!c || c.kind !== kind) { const C = g.crimes, P = g.playerPos(); return { ok: false, note: `did not start (hint "${g.ui.hintText}", in ${this.inSite ? this.inSite.name : 'none'}, near ${this.near.includes(s)}, ${Math.hypot(P.x - s.x, P.z - s.z).toFixed(1)} m, dy ${(P.y - s.y).toFixed(1)}, crime busy ${!!(C && C.busy())} freeze ${!!(C && C.freeze)}, act marker ${a.inMarker ? a.inMarker.type : 'none'}, mode ${g.mode})` }; }
                const m0 = money();
                g.peds.shot(c.p, 500, 1, 0, true); await frames(4);
                return { ok: !a.current && money() > m0, note: `${s.name}: brought down, +$${money() - m0}` };
            }
            if (kind === 'rampage') {
                const s = near(kind); if (!s) return { ok: true, note: 'none' };
                await goto(s.x, s.z, true); await press();
                const c = a.current; if (!c || c.kind !== 'rampage') return { ok: false, note: `did not start (hint "${g.ui.hintText}")` };
                await frames(30);
                let n = 0;
                for (const p of g.peds.list.slice()) if (p.mode !== 'dead' && n < c.want) { g.peds.shot(p, 500, 1, 0, true); n++; }
                await frames(4);
                const done = !a.current;
                return { ok: done || n < c.want, note: `${s.name}: ${n} people near, ${done ? 'complete' : 'not enough people here to finish'}` };
            }
            if (kind === 'lift') {
                const s = near(kind); if (!s) return { ok: true, note: 'none' };
                await goto(s.x + 30, s.z, false);
                this.startEncounter(s);
                const c = a.current; if (!c || c.kind !== 'lift') return { ok: false, note: 'did not start' };
                const m0 = money();
                g.vehicle.place(c.pick.x, this.world.groundAt(c.pick.x, c.pick.z), c.pick.z, 0); g.vehicle.vel.set(0, 0, 0);
                await frames(6);
                if (c.stage !== 'drop') return { ok: false, note: `not picked up (stage ${c.stage})` };
                await frames(240);
                g.vehicle.place(c.drop.x, this.world.groundAt(c.drop.x, c.drop.z), c.drop.z, 0); g.vehicle.vel.set(0, 0, 0);
                await frames(240);
                return { ok: !a.current && money() > m0, note: `${s.name}: driven ${Math.round(c.dist)} m, +$${money() - m0}` };
            }
            if (kind === 'chase') {
                const s = near(kind); if (!s) return { ok: true, note: 'none' };
                await goto(s.x + 20, s.z, false);
                await frames(60);
                this.startEncounter(s);
                const c = a.current; if (!c || c.kind !== 'chase') return { ok: true, note: 'no traffic near to chase (it starts when there is)' };
                const m0 = money();
                for (let k = 0; k < 400 && a.current === c; k++) { const ag = c.ag; g.vehicle.place(ag.x - Math.sin(ag.yaw) * 8, this.world.groundAt(ag.x, ag.z), ag.z - Math.cos(ag.yaw) * 8, ag.yaw); g.vehicle.vel.set(0, 0, 0); await frames(1); }
                return { ok: !a.current && money() > m0, note: `${s.name}: on its tail ${c.close.toFixed(1)} s, +$${money() - m0}` };
            }
            if (kind === 'hunt') {
                const s = near(kind); if (!s) return { ok: true, note: 'none' };
                await goto(s.x, s.z, true); await press();
                const H = g.hunting, on = !!(H && H.active);
                if (on) H.end(null);
                return { ok: on, note: `${s.name}: the hunt starts` };
            }
            if (kind === 'boatrace' || kind === 'airrace') {
                const s = near(kind); if (!s) return { ok: true, note: 'none' };
                const r = kind === 'boatrace' ? this.raceFor(s) : null;
                return { ok: kind === 'airrace' || (!!r && r.checkpoints.length >= 4), note: r ? `${s.name}: ${r.checkpoints.length} gates on the water, par ${r.par}` : `${s.name}` };
            }
            if (kind === 'stunt') {
                const r = nearest(a.ramps.filter((q) => q.instanced));
                const h = this.world.groundAt(r.x + r.fx * 6, r.z + r.fz * 6), h0 = this.world.groundAt(r.x - r.fx * 3, r.z - r.fz * 3);
                return { ok: h > h0 + 1, note: `ramp ${r.id}: ground ${h0.toFixed(1)} m before it, ${h.toFixed(1)} m near its top` };
            }
            return { ok: false, note: 'no test for this kind' };
        };
        let res;
        try { res = await run(); } catch (e) { res = { ok: false, note: String(e && e.stack || e).slice(0, 400) }; }
        if (a.current) a.endActivity();
        await frames(2);
        return res;
    }
}

// The games with a meter. zone(c): the green part [lo, hi]; hit(c, inZone, close, m, rng)
// returns what to say; end(c, rng) -> { score, pay, text }.
const GAMES = {
    gym: { title: 'Bench press', rounds: 12, speed: 3.2, faster: 0.15, zone: (c) => [0.7 + c.n * 0.012, 0.95], count: (c) => `rep ${c.n + 1} of 12 · ${c.score} done`,
        hit: (c, z) => { if (z) { c.score++; return 'up!'; } c.over = true; return 'the bar wins'; }, end: (c) => ({ score: c.score, pay: 0, text: `${c.score} reps. Health restored.` }) },
    hoops: { title: 'Free throws', rounds: 10, speed: 3.4, zone: () => [0.62, 0.8], count: (c) => `shot ${c.n + 1} of 10 · ${c.score} in`,
        hit: (c, z, close) => { if (z || close > 0.85) { c.score++; return 'swish'; } return 'off the rim'; }, end: (c) => ({ score: c.score, pay: c.score * 10, text: `${c.score} of 10 baskets` }) },
    golf: { title: 'Pitch and putt', rounds: 6, speed: 2.9, zone: () => [0.74, 0.86], count: (c) => `ball ${c.n + 1} of 6 · ${c.score} points`,
        hit: (c, z, close) => { const p = Math.round(close * 10); c.score += p; return z ? `${(1 + (1 - close) * 3).toFixed(1)} m from the pin` : `${Math.round(8 + (1 - close) * 30)} m off`; }, end: (c) => ({ score: c.score, pay: Math.max(0, c.score - 25) * 6, text: `${c.score} points` }) },
    tennis: { title: 'Tennis rally', rounds: 30, speed: 3.0, faster: 0.12, zone: (c) => [0.68 + Math.min(0.15, c.n * 0.01), 0.95], count: (c) => `${c.score} returns`,
        hit: (c, z) => { if (z) { c.score++; return 'good return'; } c.over = true; return 'into the net'; }, end: (c) => ({ score: c.score, pay: c.score * 8, text: `A rally of ${c.score}` }) },
    bowling: { title: 'Bowling', rounds: 10, speed: 3.0, zone: () => [0.78, 0.9], count: (c) => `frame ${Math.floor(c.n / 2) + 1} of 5 · ${c.score} points`,
        hit: (c, z, close, m, rng) => {
            const first = c.n % 2 === 0;
            if (first) { c.left = 10; }
            const pins = Math.min(c.left, Math.round((z ? 7 + close * 3 : close * 8) * (0.9 + rng.next() * 0.1)));
            c.left -= pins; c.score += pins;
            if (first && c.left === 0) { c.n++; c.score += 5; return 'STRIKE!'; }
            if (!first && c.left === 0) { c.score += 3; return 'spare'; }
            return `${pins} pin${pins === 1 ? '' : 's'}`;
        }, end: (c) => ({ score: c.score, pay: Math.max(0, c.score - 40) * 4, text: `${c.score} points` }) },
    arcade: { title: 'Arcade: Star Courier', rounds: 10, speed: 3.0, faster: 0.35, zone: (c) => [0.55 + c.n * 0.015, 0.8 - c.n * 0.01], count: (c) => `level ${c.n + 1} · ${c.score} points`,
        hit: (c, z, close) => { if (z) { c.score += 100 * (c.n + 1); return 'level clear'; } c.over = true; return 'GAME OVER'; }, end: (c) => ({ score: c.score, pay: Math.round(c.score / 50), text: `${c.score} points (tickets swapped for cash)` }) },
    bar: { title: 'Darts', rounds: 9, speed: 3.6, zone: () => [0.46, 0.54], count: (c) => `dart ${c.n + 1} of 9 · ${c.score}`,
        hit: (c, z, close) => { const p = z ? 50 : Math.round(close * 40) ; c.score += p; return z ? 'BULLSEYE' : `${p}`; }, end: (c) => ({ score: c.score, pay: Math.max(0, c.score - 180) * 2, text: `${c.score} with nine darts` }) },
    club: { title: 'On the dance floor', rounds: 12, speed: 4.2, zone: () => [0.85, 1.0], count: (c) => `beat ${c.n + 1} of 12 · $${c.score} in tips`,
        hit: (c, z, close) => { if (z) { c.score += 12; return 'the crowd loves it'; } if (close > 0.6) { c.score += 4; return 'not bad'; } return 'off the beat'; }, end: (c) => ({ score: c.score, pay: c.score, text: `Danced for an hour: $${c.score} in tips` }) },
    fishing: { title: 'Fishing: cast, then reel', rounds: 6, speed: 2.6, zone: (c) => (c.n === 0 ? [0.82, 1.0] : [0.4, 0.62]), count: (c) => (c.n === 0 ? 'cast as far as you can' : `reel ${c.n} of 5`),
        hit: (c, z, close, m) => { if (c.n === 0) { c.cast = m; return `cast ${Math.round(8 + m * 40)} m`; } if (z) { c.score++; return 'reel in'; } c.slack = (c.slack || 0) + 1; if (c.slack >= 2) c.over = true; return 'the line slackens'; },
        end: (c, rng) => {
            if (c.score < 3) return { score: undefined, pay: 0, text: 'It got away' };
            const fish = c.cast > 0.85 ? ['a striped bass', 'a red snapper', 'a pike'] : ['a perch', 'a mackerel', 'a trout'];
            const kg = Math.round((0.6 + c.cast * 3 + c.score * 0.6) * (0.7 + rng.next() * 0.6) * 10) / 10;
            return { score: kg, pay: Math.round(kg * 30), text: `You caught ${fish[Math.floor(rng.next() * fish.length)]}, ${kg} kg` };
        } },
};

// A steel wedge, 7 m long, rising 1.7 m, with striped sides (as activities.js's ramps)
export function rampGeometry() {
    const L = 7, W = 4.2, Hh = 1.7;
    const g = new THREE.BufferGeometry();
    const v = [
        -W / 2, 0, 0, W / 2, 0, 0, W / 2, Hh, L, -W / 2, 0, 0, W / 2, Hh, L, -W / 2, Hh, L,
        -W / 2, 0, 0, -W / 2, Hh, L, -W / 2, 0, L, W / 2, 0, 0, W / 2, 0, L, W / 2, Hh, L,
        -W / 2, 0, L, -W / 2, Hh, L, W / 2, Hh, L, -W / 2, 0, L, W / 2, Hh, L, W / 2, 0, L,
    ];
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 4, 0, 0, 1, 4, 0, 4, 0, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0], 2));
    g.computeVertexNormals();
    g.addGroup(0, 6, 1); g.addGroup(6, 12, 0);
    return g;
}
function rampMaterials() {
    return [new THREE.MeshStandardMaterial({ color: 0x8a8f96, metalness: 0.7, roughness: 0.4 }), new THREE.MeshStandardMaterial({ color: 0xffc837, metalness: 0.3, roughness: 0.5 })];
}
