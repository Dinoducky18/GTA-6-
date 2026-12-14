// STREET LIFE (round 22): scenes of ordinary life on the pavements, by rule, in every city.
//
//   busk      street performers (a guitar, bucket drums, dancers, a juggler, a living statue: which, by city) and a
//             small crowd that comes and goes: passers-by stop to watch, clap, film, and move on
//   film      a film shoot: a camera on a tripod and its operator, a boom, two actors, a director in a chair, lights,
//             crew keeping people back, onlookers with their phones up; takes and pauses
//   photo     tourists: some pose, one takes the picture; a few pictures, then they walk on
//   protest   a line of people with placards and one with a megaphone
//   queue     a food cart with its seller and a queue along the pavement: the first is served and leaves, the rest
//             step up, passers-by join the end
//   wedding   a couple under an arch of flowers, a photographer, guests who clap and cheer
//   busstop   people waiting at a stop, looking up the road, one on the bench
//   cab       someone at the kerb with an arm out for a taxi
//   scaffold  scaffolding against the wall with workers on the ground and on its deck, cones and a barrier
//   argue     two people having it out, a few who watch
//   jog       joggers, alone or in a pair or three
//   dog       someone walking a dog (the animals' own dogs on leads)
//
// WHERE: a share of the pavements is a "site", chosen by a hash of the street piece's number, so the same corners
// are the lively ones every time. What happens at a site is chosen when the player comes near it, from the kind of
// district, the city (each has its own mix and its own kinds of performer and cart), the hour and the weather.
// Nothing names a coordinate.
//
// HOW: everyone in a scene is an ordinary townsperson of ai/peds.js who has been asked to stand somewhere
// (mode 'idle') and given a `scene` record that says what their arms and body do (game/people.js reads it). So
// they are drawn, lit, counted and animated as townsfolk are, and they react as townsfolk do: they look at the
// player, speak when bumped, duck or run from shots and crashes, jump out of the way of a car, fall when hit. Whoever
// has run does not come back; a scene whose main person has gone breaks up and the rest walk on.
//
// CLEAR OF ROADS: every place somebody or something stands is on the pavement, at least 0.3 m in from the kerb,
// or on open ground beyond the pavement's outer edge; a place inside a wall or on a slope is left empty.
//
// COST: far away, nothing: a look at the nine cells of the site grid round the player once a second. A scene
// exists only within about 130 m of the player (at most three at a time), its people are part of the townsfolk's
// own number (not extra), its props are a few instances of meshes drawn with the interiors' furniture material
// (already compiled: no new shader), hidden when no scene is near. Things held in the hand (placards, a guitar,
// phones) are placed from the figures' hands each frame only within 60 m. Nothing is made per frame.

import * as THREE from 'three';
import { MINI } from '../core/edition.js';
import { CITY } from '../core/city.js';
import { ROAD_BY_ID, DISTRICTS } from '../world/plan.js';
import { box, cyl, part, merge } from '../core/geom.js';
import { makeInstanced } from '../world/nearfield.js';
import { circleVs } from '../world/collision.js';
import { UPPER_CLIPS, CLIP_INFO } from './poses.js';
import { P } from './figure.js';
import { pickLook } from './humanroster.js';
import { PROFILES } from '../vehicles/carprofiles.js';
import { installR30, r30Shapes, isChild, R30_DANGER, MINI_KINDS, StreetBits, bitsShapes, BITS_CAP, setDistricts, SceneSounds } from './streetlife30.js';
import { PROP } from '../world/lots.js';      // (round 30: more scenes)

const sin = Math.sin, cos = Math.cos, PI = Math.PI;
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const hsh = (n) => { const x = sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _s = new THREE.Vector3(), _c = new THREE.Color();
const _pt = { x: 0, z: 0 }, _hit = { nx: 0, nz: 0, depth: 0 };

// ------------------------------------------------------------------ what the arms do (upper-body clips, looping)
const cyc = (t, L) => (t / L) * PI * 2;
const SL_CLIPS = {
    // a phone or a camera held up in both hands, lowered now and then to look at the picture
    slPhoto(o, t, f) { const u = (t / 6 + f.seed) % 1, dn = u > 0.72 ? sin((u - 0.72) / 0.28 * PI) : 0; o[P.RSP] = 1.22 - 0.5 * dn; o[P.RE] = 1.55 + 0.3 * dn; o[P.RSR] = -0.12; o[P.RST] = -0.5; o[P.LSP] = 1.18 - 0.5 * dn; o[P.LE] = 1.5 + 0.3 * dn; o[P.LSR] = -0.12; o[P.LST] = -0.5; o[P.RGRIP] = 0.5; o[P.LGRIP] = 0.5; o[P.HP] = 0.05 + 0.3 * dn; o[P.SMILE] = 0.3; o[P.BLINK] = 0; },
    // clapping
    slClap(o, t, f) { const s = sin(t * 17 + f.seed * 6); o[P.LSP] = 0.95; o[P.RSP] = 0.95; o[P.LE] = 1.55; o[P.RE] = 1.55; o[P.LSR] = -0.22 + 0.13 * s; o[P.RSR] = -0.22 + 0.13 * s; o[P.LST] = -0.35; o[P.RST] = -0.35; o[P.SMILE] = 0.7; o[P.HP] = 0.04 * sin(t * 2 + f.seed); o[P.MOUTH] = 0.12; },
    // a cheer: both arms up, pumping
    slCheer(o, t, f) { const s = sin(t * 7 + f.seed * 5); o[P.LSR] = 2.5 + 0.2 * s; o[P.RSR] = 2.5 - 0.2 * s; o[P.LE] = 0.5 + 0.25 * s; o[P.RE] = 0.5 - 0.25 * s; o[P.LSP] = 0.25; o[P.RSP] = 0.25; o[P.HP] = -0.12; o[P.MOUTH] = 0.55; o[P.SMILE] = 0.8; o[P.BROW] = 0.5; o[P.LGRIP] = 0.8; o[P.RGRIP] = 0.8; },
    // a placard on a stick held up in both hands, bobbed in time
    slPlacard(o, t, f) { const s = sin(t * 4.2), b = Math.max(0, s); o[P.RSP] = 1.25 + 0.2 * b; o[P.RE] = 1.75 - 0.3 * b; o[P.RSR] = 0.05; o[P.RST] = -0.3; o[P.LSP] = 0.95 + 0.2 * b; o[P.LE] = 2.0 - 0.3 * b; o[P.LSR] = -0.05; o[P.LST] = -0.4; o[P.RGRIP] = 1; o[P.LGRIP] = 1; o[P.MOUTH] = 0.15 + 0.5 * b; o[P.BROW] = -0.3; o[P.HP] = -0.05; o[P.SP] = 0.02; void f; },
    // a guitar: the left hand out along the neck, the right strumming at the belly; singing
    slStrum(o, t, f) { const s = sin(t * 9); o[P.LSP] = 0.55; o[P.LSR] = 0.5; o[P.LE] = 1.35; o[P.LST] = 0.3; o[P.LGRIP] = 0.8; o[P.RSP] = 0.3; o[P.RSR] = 0.12; o[P.RE] = 1.45 + 0.16 * s; o[P.RST] = -0.55; o[P.RGRIP] = 0.5; o[P.HP] = 0.08 + 0.05 * sin(t * 2.25); o[P.HY] = 0.2 * sin(t * 0.6 + f.seed); o[P.MOUTH] = 0.15 + 0.4 * Math.max(0, sin(t * 4.5) * sin(t * 0.9 + 1)); o[P.SMILE] = 0.3; o[P.SP] = 0.04; },
    // drumming on upturned buckets: bent to them, the forearms beating in turn
    slDrum(o, t, f) { const a = sin(t * 13), b = sin(t * 13 + 2.1 + sin(t * 1.6)); o[P.SP] = 0.38; o[P.HP] = 0.1 + 0.06 * sin(t * 3.25); o[P.RSP] = 0.75; o[P.RE] = 1.05 + 0.4 * a; o[P.RSR] = 0.12; o[P.LSP] = 0.75; o[P.LE] = 1.05 + 0.4 * b; o[P.LSR] = 0.12; o[P.RGRIP] = 1; o[P.LGRIP] = 1; o[P.SMILE] = 0.4; o[P.HY] = 0.12 * sin(t * 0.8 + f.seed); },
    // juggling: the hands toss in turn, the eyes follow up
    slJuggle(o, t, f) { const a = sin(t * 6.5), b = sin(t * 6.5 + PI); o[P.RSP] = 0.6 + 0.12 * a; o[P.RE] = 1.5 - 0.3 * a; o[P.RSR] = 0.15; o[P.RST] = -0.4; o[P.LSP] = 0.6 + 0.12 * b; o[P.LE] = 1.5 - 0.3 * b; o[P.LSR] = 0.15; o[P.LST] = -0.4; o[P.HP] = -0.3; o[P.BROW] = 0.4; o[P.MOUTH] = 0.1; o[P.EYEY] = 0.25; void f; },
    // a living statue: one arm out, the other on the chest, quite still (a wink now and then)
    slStatue(o, t, f) { o[P.RSP] = 1.1; o[P.RSR] = 0.6; o[P.RE] = 0.25; o[P.LSP] = 0.7; o[P.LE] = 2.1; o[P.LSR] = -0.35; o[P.LST] = -0.6; o[P.HP] = -0.1; o[P.HY] = 0.25; o[P.SMILE] = 0.15; o[P.BLINK] = ((t / 7 + f.seed) % 1) < 0.03 ? 1 : 0; },
    // handing something over a counter, then back to work at it
    slServe(o, t, f) { const u = (t / 5 + f.seed) % 1, k = u < 0.3 ? sin(u / 0.3 * PI) : 0, w = sin(t * 5); o[P.RSP] = 0.6 + 0.75 * k; o[P.RE] = 1.4 - 1.0 * k; o[P.RSR] = 0.08; o[P.LSP] = 0.6; o[P.LE] = 1.35 + 0.1 * w * (1 - k); o[P.LSR] = 0.05; o[P.SP] = 0.12 + 0.12 * k; o[P.HP] = 0.25 - 0.3 * k; o[P.SMILE] = 0.5 * k; o[P.MOUTH] = 0.25 * k; },
    // a hammer: the right arm swings from the elbow, the left steadies the work
    slHammer(o, t, f) { const u = (t * 1.6 + f.seed) % 1, k = u < 0.7 ? u / 0.7 : 1 - (u - 0.7) / 0.3; o[P.RSP] = 1.05 + 0.45 * k; o[P.RE] = 1.0 + 0.9 * k; o[P.RSR] = 0.1; o[P.RGRIP] = 1; o[P.LSP] = 1.15; o[P.LE] = 0.7; o[P.LSR] = 0.05; o[P.LGRIP] = 0.6; o[P.HP] = 0.05; o[P.BROW] = -0.3; o[P.SP] = 0.05; },
    // a boom pole held high in both hands
    slBoom(o, t, f) { const s = 0.03 * sin(t * 0.9 + f.seed); o[P.RSP] = 2.5 + s; o[P.RE] = 0.55; o[P.RSR] = 0.2; o[P.LSP] = 2.2 + s; o[P.LE] = 0.8; o[P.LSR] = 0.2; o[P.RGRIP] = 1; o[P.LGRIP] = 1; o[P.HP] = -0.2; o[P.SP] = -0.04; },
    // at a camera on a tripod: an eye to it, a hand on the bar, the other at the lens
    slCamera(o, t, f) { o[P.RSP] = 1.05; o[P.RE] = 1.3; o[P.RSR] = 0.1; o[P.RST] = -0.3; o[P.LSP] = 1.2; o[P.LE] = 0.9; o[P.LSR] = -0.05; o[P.RGRIP] = 0.7; o[P.LGRIP] = 0.5; o[P.SP] = 0.2; o[P.HP] = 0.1; o[P.HR] = 0.12; o[P.BLINK] = 0.4; o[P.SY] = 0.04 * sin(t * 0.4 + f.seed); },
    // a megaphone at the mouth, the other fist in the air
    slMega(o, t, f) { const b = Math.max(0, sin(t * 4.2)); o[P.RSP] = 1.2; o[P.RE] = 2.15; o[P.RSR] = 0.25; o[P.RST] = -0.4; o[P.RGRIP] = 1; o[P.LSR] = 2.3 + 0.25 * b; o[P.LE] = 0.9 - 0.4 * b; o[P.LSP] = 0.2; o[P.LGRIP] = 1; o[P.MOUTH] = 0.3 + 0.5 * b; o[P.BROW] = -0.5; o[P.HP] = -0.08; void f; },
    // posing for a picture: a hand on the hip, the other up in a wave; a wide smile
    slPose(o, t, f) { const s = f.seed > 0.5 ? 1 : 0; o[P.LSP] = 0.0; o[P.LSR] = 0.55; o[P.LE] = 1.7; o[P.LST] = 0.6; o[P.RSP] = 0.3 + 0.9 * s; o[P.RSR] = 1.9 - 1.6 * s; o[P.RE] = 1.6 + 0.5 * s; o[P.RGRIP] = 0.5 * s; o[P.SMILE] = 0.95; o[P.MOUTH] = 0.2; o[P.BROW] = 0.3; o[P.HR] = 0.1 * sin(f.seed * 20); o[P.SR] = 0.05 * sin(f.seed * 9); void t; },
    // an arm out, palm forward: "wait here"
    slHalt(o, t, f) { o[P.RSP] = 1.4; o[P.RE] = 0.2; o[P.RSR] = 0.15; o[P.RST] = 0.5; o[P.LSP] = 0.0; o[P.LE] = 0.25; o[P.HY] = 0.2 * sin(t * 0.7 + f.seed); o[P.BROW] = -0.2; },
    // throwing confetti: a scoop from the hip and a fling overhead
    slConfetti(o, t, f) { const u = (t / 2.6 + f.seed) % 1, k = u < 0.5 ? sin(u / 0.5 * PI * 0.5) : cos((u - 0.5) / 0.5 * PI * 0.5); o[P.RSR] = 0.2 + 2.4 * k; o[P.RSP] = 0.5; o[P.RE] = 1.2 - 0.9 * k; o[P.LSR] = 0.2 + 2.2 * k; o[P.LSP] = 0.5; o[P.LE] = 1.2 - 0.9 * k; o[P.SMILE] = 0.9; o[P.MOUTH] = 0.4 * k; o[P.HP] = -0.15 * k; },
    // looking up the road for the bus: a lean out, a hand over the eyes for a while
    slLookOut(o, t, f) { const u = (t / 9 + f.seed) % 1, k = u < 0.4 ? sin(u / 0.4 * PI) : 0; o[P.SR] = 0.1 * k; o[P.HY] = 0.5 * k * (f.seed > 0.5 ? 1 : -1); o[P.RSP] = 0.4 + 0.9 * k; o[P.RSR] = 0.5 * k; o[P.RE] = 0.3 + 2.0 * k; o[P.LSP] = 0.0; o[P.LE] = 0.2; o[P.BROW] = -0.3 * k; },
    // a clipboard: held in the left arm, the right hand writing on it
    slClipboard(o, t, f) { const w = sin(t * 14) * 0.04 * (sin(t * 0.7 + f.seed) > 0 ? 1 : 0); o[P.LSP] = 0.6; o[P.LE] = 1.6; o[P.LSR] = -0.1; o[P.LST] = -0.6; o[P.RSP] = 0.65 + w; o[P.RE] = 1.6; o[P.RSR] = -0.15; o[P.RST] = -0.6; o[P.RGRIP] = 0.9; o[P.HP] = 0.4; o[P.SP] = 0.06; },
};
Object.assign(UPPER_CLIPS, SL_CLIPS);
for (const k of Object.keys(SL_CLIPS)) CLIP_INFO[k] = { len: 6, loop: true, layer: 'upper' };
void cyc;

// ------------------------------------------------------------------ the rules
// h: the hours it is seen ([from, to] pairs); rain: the most rain it stands; walk: the narrowest pavement; len: metres
// of pavement it needs; zones: how likely by kind of place
export const SL_KINDS = ['busk', 'film', 'photo', 'protest', 'queue', 'wedding', 'busstop', 'cab', 'scaffold', 'argue', 'jog', 'dog'];
const RULE = {
    busk: { h: [[11, 23.5]], rain: 0.15, walk: 3.4, len: 9, zones: { centre: 3, beach: 3, old: 2.5, res: 0.3 } },
    film: { h: [[7, 23]], rain: 0.25, walk: 3.4, len: 22, zones: { centre: 1.2, old: 1.2, res: 0.8, ind: 1, beach: 0.8 } },
    photo: { h: [[8, 21.5]], rain: 0.25, walk: 3.4, len: 6, zones: { centre: 2.5, beach: 3, old: 2, res: 0.2 } },
    protest: { h: [[10, 19]], rain: 0.45, walk: 3.4, len: 14, zones: { centre: 1.6, old: 0.5 } },
    queue: { h: [[7, 10], [11, 15], [17, 23.5]], rain: 0.35, walk: 3.4, len: 10, zones: { centre: 2.5, beach: 2.5, old: 2, ind: 1.2, res: 0.4 } },
    wedding: { h: [[11, 18.5]], rain: 0.08, walk: 3.4, len: 9, zones: { old: 1.2, res: 0.8, beach: 1.2, centre: 0.5 } },
    busstop: { h: [[5.5, 24]], rain: 1, walk: 3.4, len: 7, zones: { centre: 2.5, old: 2, res: 1.5, sub: 1, ind: 1.5, beach: 1 } },
    cab: { h: [[6, 24], [0, 3]], rain: 1, walk: 1.7, len: 4, zones: { centre: 2.5, old: 1.2, beach: 1.5, res: 0.3 } },
    scaffold: { h: [[7, 17.5]], rain: 0.3, walk: 3.4, len: 11, zones: { centre: 2, old: 1.6, ind: 1.5, res: 0.8 } },
    argue: { h: [[0, 24]], rain: 0.6, walk: 1.7, len: 6, zones: { centre: 0.35, old: 0.45, res: 0.2, ind: 0.3, beach: 0.25, sub: 0.1 } },
    jog: { h: [[5.5, 10], [16.5, 21]], rain: 0.3, walk: 1.7, len: 6, zones: { res: 2.5, sub: 2.5, beach: 3, open: 2, centre: 0.7, old: 0.8 } },
    dog: { h: [[6, 22]], rain: 0.5, walk: 1.7, len: 6, zones: { res: 1.6, sub: 1.8, beach: 1.2, old: 0.9, centre: 0.4, open: 0.8 } },
};
// each city's own flavour: how much of each kind (1 when not named), who performs, what the cart sells (its colours),
// what the placards look like, how big a shoot is
const FLAVOUR = {
    miami: { w: { busk: 1.3, photo: 1.4, queue: 1.2, jog: 1.3, cab: 0.6, scaffold: 0.7 }, acts: ['dance', 'drum', 'guitar', 'dance'], cart: [0x1f8a5a, 0xf2c230], signs: [0xf2f2ee, 0xffd23a, 0x4ad0c8], crew: 0 },
    newyork: { w: { cab: 3, scaffold: 2.2, protest: 1.8, queue: 1.6, busk: 1.2, busstop: 1.3, jog: 0.7, wedding: 0.5, film: 1.3 }, acts: ['drum', 'guitar', 'statue', 'dance'], cart: [0x2a4a9a, 0xf2c230], signs: [0xf2f2ee, 0x1a1a1a, 0xd82a2a], crew: 1 },
    atlanta: { w: { film: 2.2, wedding: 1.5, jog: 1.4, busstop: 1.2, queue: 1.1, cab: 0.5, protest: 1.2 }, acts: ['guitar', 'guitar', 'dance', 'drum'], cart: [0xf29a6a, 0xfff0d8], signs: [0xf2f2ee, 0xf29a6a, 0x2a6a44], crew: 1 },
    losangeles: { w: { film: 3, photo: 1.5, jog: 1.6, dog: 1.5, busk: 1.4, queue: 1.3, cab: 0.4, busstop: 0.8 }, acts: ['statue', 'guitar', 'juggle', 'dance'], cart: [0xd83a2a, 0x2aa6b8], signs: [0xf2f2ee, 0xf2c230, 0x2aa6b8], crew: 2 },
    houston: { w: { cab: 0.6, jog: 1.5, dog: 1.2, busstop: 1.1, scaffold: 1.5, queue: 1.3, film: 0.8, wedding: 1.2, protest: 0.8 }, acts: ['guitar', 'drum', 'guitar', 'dance'], cart: [0xe0702a, 0xfff4e0], signs: [0xf2f2ee, 0xe0702a, 0x1c2c58], crew: 1 },
    // (round 30) Chicago: cabs, scaffolds and the food queues; San Francisco: dogs, joggers, protests and buskers on the
    // hills; New Orleans: brass bands, weddings and second-line parades; Seattle: joggers, dogs and buskers in the rain
    chicago: { w: { cab: 1.6, scaffold: 1.6, queue: 1.6, busstop: 1.3, busk: 1.2, jog: 1.1, protest: 1.0, film: 0.9 }, acts: ['guitar', 'drum', 'dance', 'guitar'], cart: [0xd8202a, 0xf2c230], signs: [0xf2f2ee, 0x2a8ad8, 0xd8202a], crew: 1 },
    sanfrancisco: { w: { dog: 2, jog: 1.8, protest: 1.6, busk: 1.5, photo: 1.6, cab: 0.8, film: 1.2, scaffold: 1.0 }, acts: ['guitar', 'statue', 'juggle', 'drum'], cart: [0xe05a2a, 0xf8f0e0], signs: [0xf2f2ee, 0xe05a2a, 0x2a6a8a], crew: 1 },
    neworleans: { w: { busk: 2.6, wedding: 2.2, photo: 1.5, queue: 1.3, protest: 0.6, cab: 0.7, jog: 0.7, film: 1.2 }, acts: ['drum', 'guitar', 'dance', 'drum'], cart: [0x5a2a8a, 0xf2c230], signs: [0xf2f2ee, 0x5a2a8a, 0x2a8a4a], crew: 1 },
    seattle: { w: { jog: 1.8, dog: 1.8, busk: 1.6, queue: 1.3, busstop: 1.3, cab: 0.6, protest: 1.0, film: 0.8 }, acts: ['guitar', 'guitar', 'drum', 'statue'], cart: [0x2a6a4a, 0xf2e8d0], signs: [0xf2f2ee, 0x2a6a4a, 0x2a4a8a], crew: 1 },
    lasvegas: { w: { wedding: 3.5, photo: 2, busk: 1.8, cab: 1.5, queue: 1, jog: 0.5, dog: 0.6, protest: 0.5, scaffold: 0.8 }, acts: ['statue', 'juggle', 'dance', 'guitar'], cart: [0xe85aa0, 0xfff0f6], signs: [0xf2f2ee, 0xe85aa0, 0xf2c230], crew: 0 },
};
const HERE = FLAVOUR[CITY] || FLAVOUR.miami;
export const SL_FLAVOUR = FLAVOUR;
const ZONE = { downtown: 'centre', midtown: 'centre', beach: 'beach', old: 'old', blocks: 'old', villas: 'res', docks: 'ind', industry: 'ind', foundry: 'ind', suburb: 'sub', village: 'sub', town: 'sub', farm: 'farm', airfield: 'open', ridge: 'open',
    forest: 'open', woods: 'open', golf: 'open', quarry: 'open', deco: 'beach', towers: 'centre', civic: 'centre', marina: 'res', port: 'ind', airport: 'open', hills: 'res', strip: 'centre', resort: 'centre', park: 'open' };
const SHARE = 0.2;               // the share of the pavements long enough that are sites
const CELL = 220;                // metres: the grid the sites are kept in
const NEAR = 135, FAR = 195;     // a scene is made within NEAR of the player (and not nearer than 38 m), dropped beyond FAR
// (round 30: more at once, the city busier; the Mini edition one cheap scene at a time)
const MAX_BY_Q = MINI ? { verylow: 1, low: 1, medium: 1, high: 1, ultra: 1 } : { verylow: 1, low: 2, medium: 3, high: 4, ultra: 5 };
const SEEN_NEAR = 100;           // (round 30) a scene starts in the player's view only this far away or more: nothing appears close in sight
const inHours = (r, h) => r.h.some(([a, b]) => h >= a && h < b);

// ------------------------------------------------------------------ the props (origin on the ground, +z the way it faces)
const MP = [0, 0.6, 0, 0], MT = [1, 0.6, 0, 0], MG = [0, 0.6, 0, 1];
const SHAPES = {
    cart() {      // a food cart: body and canopy tinted, wheels, a counter, an umbrella
        const p = [box(1.9, 0.75, 0.95, 0xffffff, 0, 0.72, 0, MT), box(2.0, 0.05, 1.05, 0xd8d8d4, 0, 1.12, 0, MP), box(0.5, 0.3, 0.4, 0x8a8f96, -0.55, 1.3, 0.1, MP), box(0.35, 0.22, 0.3, 0xb8bcc2, 0.5, 1.26, 0.05, MP)];
        for (const x of [-0.7, 0.7]) p.push(cyl(0.3, 0.07, 0x1a1a1c, x, 0.3, 0.5, MP, 10, PI / 2), cyl(0.3, 0.07, 0x1a1a1c, x, 0.3, -0.5, MP, 10, PI / 2));
        p.push(cyl(0.025, 1.5, 0xd8d8d8, 0, 1.9, -0.3, MP, 5), part(new THREE.ConeGeometry(1.35, 0.42, 8, 1, true), 0xffffff, 0, 2.72, -0.3, 0, 0, 0, MT), box(1.5, 0.3, 0.03, 0xfff6e0, 0, 0.8, 0.49, MG));
        return merge(p);
    },
    tripodCam() { // a film camera on a tripod
        const p = [box(0.28, 0.24, 0.5, 0x1c1c20, 0, 1.52, 0, MP), cyl(0.08, 0.2, 0x0c0c0e, 0, 1.52, 0.34, MP, 8, PI / 2), box(0.3, 0.2, 0.02, 0x2a2a30, 0, 1.56, 0.47, MP), box(0.06, 0.14, 0.3, 0x2a2a30, 0, 1.72, -0.05, MP), cyl(0.012, 0.5, 0x2a2a30, 0.2, 1.36, -0.3, MP, 4, -0.9)];
        for (let k = 0; k < 3; k++) { const a = k * 2.094; p.push(cyl(0.022, 1.5, 0x2a2a30, sin(a) * 0.3, 0.72, cos(a) * 0.3, MP, 5, cos(a) * 0.4, 0, -sin(a) * 0.4)); }
        return merge(p);
    },
    light() {     // a film light on a stand (its face glows)
        const p = [cyl(0.02, 2.3, 0x2a2a30, 0, 1.15, 0, MP, 5), box(0.6, 0.45, 0.14, 0x1c1c20, 0, 2.35, 0, MP), box(0.52, 0.37, 0.02, 0xfff2d8, 0, 2.35, 0.08, MG)];
        for (let k = 0; k < 3; k++) { const a = k * 2.094; p.push(cyl(0.015, 0.7, 0x2a2a30, sin(a) * 0.28, 0.2, cos(a) * 0.28, MP, 4, cos(a) * 1.0, 0, -sin(a) * 1.0)); }
        return merge(p);
    },
    chair() {     // a folding chair with a canvas seat and back
        const p = [box(0.5, 0.03, 0.42, 0x1c2a4a, 0, 0.5, 0, MP), box(0.5, 0.22, 0.03, 0x1c2a4a, 0, 0.92, -0.2, MP)];
        for (const x of [-0.25, 0.25]) p.push(box(0.03, 0.95, 0.03, 0x8a6a42, x, 0.52, -0.2, MP), box(0.03, 0.5, 0.03, 0x8a6a42, x, 0.25, 0.18, MP), box(0.03, 0.03, 0.42, 0x8a6a42, x, 0.68, 0, MP));
        return merge(p);
    },
    amp() { return merge([box(0.42, 0.46, 0.28, 0x1c1c20, 0, 0.23, 0, MP), box(0.34, 0.3, 0.02, 0x3a3a40, 0, 0.22, 0.15, MP), box(0.3, 0.03, 0.2, 0x8a8f96, 0, 0.47, 0, MP)]); },
    hat() { return merge([cyl(0.16, 0.02, 0x2a2420, 0, 0.012, 0, MP, 10), cyl(0.1, 0.09, 0x2a2420, 0, 0.055, 0, MP, 10), cyl(0.07, 0.01, 0xd8c060, 0, 0.1, 0, MP, 8)]); },
    bucket() { return merge([cyl(0.15, 0.3, 0xffffff, 0, 0.15, 0, MT, 10, 0, 0, 0, 0.19)]); },
    busstop() {   // a stop: its pole and sign at the kerb, a roof on two posts with a bench under it
        const p = [cyl(0.03, 2.6, 0x8a8f96, 0, 1.3, -1.45, MP, 6), box(0.42, 0.42, 0.04, 0xffffff, 0, 2.45, -1.45, MT), box(0.3, 0.12, 0.045, 0xf2f2ee, 0, 2.45, -1.45, MP)];
        for (const x of [-1.3, 1.3]) p.push(box(0.06, 2.3, 0.06, 0x4a4f56, x, 1.15, 1.2, MP));
        p.push(box(2.9, 0.06, 1.2, 0x3a4048, 0, 2.33, 0.75, MP), box(2.6, 1.3, 0.03, 0x9ab8c8, 0, 1.45, 1.22, MP), box(2.0, 0.06, 0.36, 0x8a6a42, 0, 0.47, 0.95, MP), box(0.06, 0.45, 0.3, 0x4a4f56, -0.9, 0.23, 0.95, MP), box(0.06, 0.45, 0.3, 0x4a4f56, 0.9, 0.23, 0.95, MP));
        return merge(p);
    },
    scaffold() {  // one bay, 2.4 m long and 1.1 m deep: four poles, a deck of planks at 2.3 m, a guard rail, braces, netting behind
        const p = [];
        for (const x of [-1.2, 1.2]) for (const z of [-0.55, 0.55]) p.push(cyl(0.028, 4.4, 0x9aa0a8, x, 2.2, z, MP, 5));
        for (let k = 0; k < 4; k++) p.push(box(2.4, 0.04, 0.24, k % 2 ? 0xb89a6a : 0xa88a5a, 0, 2.28, -0.4 + k * 0.265, MP));
        p.push(cyl(0.022, 2.4, 0x9aa0a8, 0, 3.3, -0.55, MP, 5, 0, 0, PI / 2), cyl(0.022, 2.4, 0x9aa0a8, 0, 2.8, -0.55, MP, 5, 0, 0, PI / 2), cyl(0.022, 2.4, 0x9aa0a8, 0, 4.36, -0.55, MP, 5, 0, 0, PI / 2), cyl(0.022, 2.4, 0x9aa0a8, 0, 4.36, 0.55, MP, 5, 0, 0, PI / 2));
        p.push(cyl(0.02, 3.3, 0x9aa0a8, 0, 1.15, 0.55, MP, 5, 0, 0, 0.82), box(2.4, 2.0, 0.01, 0x2a6a44, 0, 3.35, 0.57, MP), box(2.4, 0.16, 0.03, 0xb89a6a, 0, 2.38, -0.55, MP));
        return merge(p);
    },
    ladder() { const p = [box(0.04, 2.6, 0.04, 0xb8bcc2, -0.2, 1.3, 0, MP), box(0.04, 2.6, 0.04, 0xb8bcc2, 0.2, 1.3, 0, MP)]; for (let k = 0; k < 8; k++) p.push(box(0.4, 0.025, 0.03, 0xb8bcc2, 0, 0.25 + k * 0.3, 0, MP)); return merge(p); },
    cone() { return merge([box(0.34, 0.03, 0.34, 0xe86818, 0, 0.015, 0, MP), cyl(0.13, 0.5, 0xe86818, 0, 0.28, 0, MP, 8, 0, 0, 0, 0.03), cyl(0.085, 0.09, 0xf2f2ee, 0, 0.34, 0, MP, 8, 0, 0, 0, 0.065)]); },
    barrier() { return merge([box(1.5, 0.18, 0.04, 0xe86818, 0, 0.85, 0, MP), box(1.5, 0.18, 0.04, 0xf2f2ee, 0, 0.55, 0, MP), box(0.05, 1.0, 0.4, 0x4a4f56, -0.7, 0.5, 0, MP), box(0.05, 1.0, 0.4, 0x4a4f56, 0.7, 0.5, 0, MP)]); },
    arch() {      // an arch of flowers
        const p = [];
        for (let k = 0; k <= 12; k++) { const a = k / 12 * PI, x = cos(a) * 1.05, y = 1.2 + sin(a) * 1.15; p.push(box(0.2, 0.2, 0.2, k % 3 === 0 ? 0xf2a0b8 : k % 3 === 1 ? 0xfaf6f0 : 0x6aa06a, x, y, 0, MP, a * 1.7, a, 0)); }
        for (const x of [-1.05, 1.05]) for (let k = 0; k < 5; k++) p.push(box(0.17, 0.2, 0.17, k % 2 ? 0xfaf6f0 : 0x6aa06a, x, 0.12 + k * 0.24, 0, MP, 0, k, 0));
        return merge(p);
    },
    suitcase() { return merge([box(0.42, 0.62, 0.24, 0xffffff, 0, 0.36, 0, MT), box(0.2, 0.03, 0.03, 0x1a1a1c, 0, 0.96, 0, MP), box(0.02, 0.3, 0.02, 0x8a8f96, -0.09, 0.81, 0, MP), box(0.02, 0.3, 0.02, 0x8a8f96, 0.09, 0.81, 0, MP)]); },
    // held in the hand (origin at the grip)
    placard() { return merge([cyl(0.014, 1.0, 0xb89a6a, 0, 0.4, 0, MP, 5), box(0.62, 0.44, 0.02, 0xffffff, 0, 1.05, 0, MT), box(0.5, 0.05, 0.025, 0x1a1a1c, 0, 1.14, 0, MP), box(0.42, 0.05, 0.025, 0x1a1a1c, 0, 1.04, 0, MP), box(0.3, 0.05, 0.025, 0x1a1a1c, 0, 0.94, 0, MP)]); },
    guitar() { return merge([box(0.34, 0.42, 0.09, 0xffffff, 0, 0, 0, MT), cyl(0.05, 0.095, 0x1a1410, 0, 0.02, 0, MP, 8, PI / 2), box(0.05, 0.6, 0.03, 0x3a2a1c, 0, 0.5, 0, MP), box(0.07, 0.14, 0.03, 0x1a1410, 0, 0.86, 0, MP)]); },
    phone() { return merge([box(0.075, 0.15, 0.012, 0x101014, 0, 0, 0, MP), box(0.065, 0.13, 0.004, 0x9ab8d8, 0, 0, -0.008, MG)]); },
    mega() { return merge([cyl(0.04, 0.16, 0xf2f2ee, 0, 0, 0.02, MP, 8, PI / 2), cyl(0.04, 0.26, 0xd82a2a, 0, 0, 0.22, MP, 10, PI / 2, 0, 0, 0.13), box(0.03, 0.12, 0.04, 0x1a1a1c, 0, -0.08, 0, MP)]); },
    boom() { return merge([cyl(0.012, 2.8, 0x1c1c20, 0, 1.4, 0, MP, 5), cyl(0.045, 0.24, 0x4a4a50, 0, 2.86, 0, MP, 8)]); },
};
const CAP = { cart: 3, tripodCam: 3, light: 6, chair: 3, amp: 3, hat: 3, bucket: 8, busstop: 3, scaffold: 12, ladder: 3, cone: 30, barrier: 10, arch: 3, suitcase: 4, placard: 30, guitar: 3, phone: 24, mega: 3, boom: 3 };
const HELD = { placard: 1, guitar: 1, phone: 1, mega: 1, boom: 1 };

class SLInst {
    constructor(group, geo, mat, cap, name) {
        geo.deleteAttribute('uv');
        const m = this.mesh = makeInstanced(geo, mat, cap, true, [{ name: 'aLamp', size: 1 }]);
        m.geometry.attributes.aLamp.array.fill(0);
        m.frustumCulled = false; m.name = name; m.visible = false; m.count = 0; m.castShadow = true;
        this.cap = cap; this.n = 0;
        group.add(m);
    }
    put(x, y, z, yaw, hex, pitch = 0, roll = 0, lamp = 0, s = 1) {
        if (this.n >= this.cap) return;
        const i = this.n++;
        _e.set(pitch, yaw, roll); _q.setFromEuler(_e);
        _m.compose(_v2.set(x, y, z), _q, _s.set(s, s, s));
        _m.toArray(this.mesh.instanceMatrix.array, i * 16);
        _c.setHex(hex);
        const c = this.mesh.instanceColor.array; c[i * 3] = _c.r; c[i * 3 + 1] = _c.g; c[i * 3 + 2] = _c.b;
        this.mesh.geometry.attributes.aLamp.array[i] = lamp;
    }
    done() {
        const m = this.mesh, n = this.n;
        m.count = n; m.visible = n > 0;
        if (n) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.geometry.attributes.aLamp.needsUpdate = true; }
        this.n = 0;
    }
}

// ------------------------------------------------------------------ the system
export class StreetLife {
    constructor(game) {
        this.game = game;
        this.perfName = 'streetlife';
        this.sites = null; this.grid = new Map();
        this.active = [];
        this.timer = 0.5; this.time = 0; this.tick = 0;
        this.stats = { made: 0, ended: 0, joined: 0, left: 0, sites: 0 };
        this.inst = null; this.group = null;
        this.on = true;
        this.propsDirty = false;
        this.rnd = Math.random;
    }

    // -------------------------------------------------------------- sites (once, the first time it is needed)
    plan() {
        const g = this.game, peds = g.peds, plan = g.world.plan;
        this.sites = [];
        if (!peds || !plan || !peds.walkEdges) return;
        for (const e of peds.walkEdges) {
            const i0 = peds.inset0(e), i1 = peds.inset1(e), L = i1 - i0;
            if (!(L >= 6)) continue;
            const id = e.id ?? 0, h = hsh(id * 1.713 + 0.37);
            if (h > SHARE) continue;
            const side = hsh(id * 3.11 + 1.9) < 0.5 ? 1 : -1, t = i0 + L * (0.35 + 0.3 * hsh(id * 5.3 + 2.2));
            const s = this.siteAt(e, side, t);
            if (!s) continue;
            s.seed = hsh(id * 7.7 + 4.1);
            this.sites.push(s);
            const key = Math.floor(s.x / CELL) + Math.floor(s.z / CELL) * 8192;
            let c = this.grid.get(key); if (!c) this.grid.set(key, c = []);
            c.push(s);
        }
        this.stats.sites = this.sites.length;
    }
    // a site on a pavement: its middle, the way along (u) and the way out from the road (n), what is there
    siteAt(e, side, t) {
        const g = this.game, peds = g.peds, plan = g.world.plan, cls = ROAD_BY_ID[e.cls];
        if (!cls || !(cls.walk > 0)) return null;
        const A = plan.nodes[e.a], B = plan.nodes[e.b];
        const ux = (B.x - A.x) / e.len, uz = (B.z - A.z) / e.len;
        peds.pave(e, side, t, _pt);
        const d = plan.district(_pt.x, _pt.z), ds = DISTRICTS[d];
        const zone = ds ? ZONE[ds.kind] || 'res' : 'res';
        if (zone === 'farm') return null;
        return { e, side, t, x: _pt.x, z: _pt.z, ux, uz, nx: -uz * side, nz: ux * side, walk: cls.walk, park: cls.park || 0, half: cls.width / 2, len: peds.inset1(e) - peds.inset0(e), zone, seed: 0, cool: 0, scene: null, y: 0 };
    }
    // what a site would show now (null: nothing)
    kindFor(s, hour, rain, salt = 0) {
        let total = 0;
        const w = this._w || (this._w = new Float32Array(SL_KINDS.length));
        for (let k = 0; k < SL_KINDS.length; k++) {
            const name = SL_KINDS[k], r = RULE[name];
            let v = (r.zones[s.zone] || 0) * (HERE.w[name] ?? 1);
            if (v > 0 && (!inHours(r, hour) || rain > r.rain || s.walk < r.walk || s.len < r.len || (r.park && !s.park))) v = 0;
            if (MINI && !MINI_KINDS.has(name)) v = 0;
            if (name === 'cab' && rain > 0.3) v *= 2;          // (everyone wants a taxi in the rain)
            w[k] = v; total += v;
        }
        if (!(total > 0)) return null;
        // (the same corner shows the same thing for a part of the day; one site in four rests)
        // (where little fits, the hour or the place, most sites rest)
        let t = hsh(s.seed * 91.7 + Math.floor(hour / 4) * 3.3 + salt) * Math.max(total, 4.5) * 1.33;
        for (let k = 0; k < SL_KINDS.length; k++) { t -= w[k]; if (t <= 0) return SL_KINDS[k]; }
        return null;
    }

    // -------------------------------------------------------------- props
    makeProps() {
        const g = this.game, I = g.interiors || (g.world && g.world.interiors), mat = I && I.matProp ? I.matProp : null;
        this.inst = {};
        this.sounds = new SceneSounds(this, MINI);      // (round 30: the scenes' sounds)
        if (!mat || MINI) return;      // (round 30: Mini's scenes have no props: no meshes, no draw calls)
        this.group = new THREE.Group(); this.group.name = 'streetlife: props';
        g.scene.add(this.group);
        for (const [k, f] of Object.entries(SHAPES)) { if (MINI && (HELD[k] || BITS_CAP[k])) continue; this.inst[k] = new SLInst(this.group, f(), mat, CAP[k], `streetlife: ${k}`); }
        // (round 30) litter, banners and manhole steam (streetlife30.js StreetBits); not in Mini
        if (!MINI) { setDistricts(DISTRICTS); this.bits = new StreetBits(this, CITY, PROP.LAMP, ZONE); }
    }
    // the things that stand (when the scenes change), then, each frame near a scene, the things held
    putStatics() {
        const I = this.inst;
        if (!I || !I.cart) return;
        const night = this.game.hour < 6.5 || this.game.hour > 19 ? 1 : 0;
        for (const sc of this.active) for (const q of sc.props) if (I[q.k]) I[q.k].put(q.x, q.y, q.z, q.yaw, q.hex, q.pitch || 0, q.roll || 0, q.lamp ? (q.lamp > 1 ? 1 : night) : 0);
        for (const k of Object.keys(I)) if (!HELD[k]) I[k].done();
    }
    putHeld() {
        const I = this.inst, people = this.game.people;
        if (!I || !I.placard || !people || MINI) return;
        const cam = this.game.camera.position;
        for (const sc of this.active) {
            if ((sc.site.x - cam.x) ** 2 + (sc.site.z - cam.z) ** 2 > 70 * 70) continue;
            for (const p of sc.members) {
                const r = p.scene;
                if (!r || !r.held || p.gone || p.mode !== 'idle' || p.cower) continue;
                const e = people.pedFigs.get(p);
                if (!e || !e.fig.visible) continue;
                const fig = e.fig, yaw = fig.yaw;
                fig.handPos('R', _v);
                if (r.held === 'placard') I.placard.put(_v.x, _v.y - 0.25, _v.z, yaw, r.hex, 0.06 * sin(this.time * 4.2), 0);
                else if (r.held === 'guitar') { fig.handPos('L', _v2); I.guitar.put((_v.x * 0.75 + _v2.x * 0.25), _v.y + 0.02, (_v.z * 0.75 + _v2.z * 0.25), yaw, r.hex, 0, -1.15); }
                else if (r.held === 'phone') { fig.handPos('L', _v2); I.phone.put((_v.x + _v2.x) / 2, (_v.y + _v2.y) / 2 + 0.04, (_v.z + _v2.z) / 2, yaw, 0xffffff, 0, r.wide ? PI / 2 : 0, 2); }
                else if (r.held === 'mega') I.mega.put(_v.x, _v.y + 0.05, _v.z, yaw, 0xffffff, -0.15, 0);
                else if (r.held === 'boom') I.boom.put(_v.x, _v.y - 0.5, _v.z, yaw, 0xffffff, 0.75, 0);
                else if (r.held === 'paddle') I.paddle.put(_v.x, _v.y - 0.55, _v.z, yaw + (sin(this.time * 0.35 + r.a) > 0 ? PI : 0), 0xffffff, 0, 0);
                else if (r.held === 'shovel') { fig.handPos('L', _v2); I.shovel.put((_v.x + _v2.x) / 2, (_v.y + _v2.y) / 2, (_v.z + _v2.z) / 2, yaw, 0xffffff, 0.5 + 0.35 * sin(this.time * 2.2 + r.a), 0); }
            }
        }
        // (round 30) bicycles and boards under their riders, and the scene vehicles' flashing lights (to 120 m)
        for (const sc of this.active) {
            const d2 = (sc.site.x - cam.x) ** 2 + (sc.site.z - cam.z) ** 2;
            if (sc.flash && d2 < 120 * 120) for (const f of sc.flash) {
                const on = Math.floor(this.time * 3.2) % 2;
                if (f.two) { I.beacon.put(f.x, f.y, f.z, f.yaw, on ? 0xff2a2a : 0x2a5aff, 0, 0, 1); }
                else I.beacon.put(f.x, f.y, f.z, f.yaw, f.hex, 0, 0, on);
            }
            if (sc.kind !== 'ride' || d2 > 90 * 90) continue;
            for (const p of sc.members) { const r = p.scene; if (!r || !r.ride || p.gone || p.mode !== 'idle') continue; if (r.ride === 'bicycle') I.bicycle.put(p.x, p.y, p.z, p.yaw, r.hex); else I.skateboard.put(p.x, p.y - 0.1, p.z, p.yaw, r.hex); }
        }
        for (const k of Object.keys(HELD)) if (I[k]) I[k].done();
    }

    // -------------------------------------------------------------- making a scene
    // is a place free to stand: on the pavement in from the kerb or on open, level ground beyond it, not in a wall
    free(s, a, b) {
        if (b < -s.walk / 2 + 0.3) return false;
        const w = this.game.world, x = s.x + s.ux * a + s.nx * b, z = s.z + s.uz * a + s.nz * b;
        const gy = w.groundAt(x, z, s.y + 2);
        if (Math.abs(gy - s.y) > 0.45) return false;
        const cols = w.colliders.query(x, z, 0.5);
        for (let i = 0; i < cols.length; i++) { const c = cols[i]; if (c.y1 > gy + 0.3 && c.y0 < gy + 1.9 && circleVs(c, x, z, 0.38, _hit)) return false; }
        return true;
    }
    // somebody for a scene at (a along, b out) facing yaw; rec: their scene record. null when the place is not free.
    member(sc, a, b, yaw, role, rec, dye) {
        const s = sc.site, g = this.game, peds = g.peds;
        if (!this.free(s, a, b)) return null;
        const p = peds.spawnAt(s.e, s.side, s.t, 1);
        if (!p) return null;
        p.x = s.x + s.ux * a + s.nx * b; p.z = s.z + s.uz * a + s.nz * b;
        p.y = g.world.groundAt(p.x, p.z, s.y + 2) + (rec.deck || 0);
        p.yaw = yaw; p.mode = 'idle'; p.idle = 1e7; p.cur = 0; p.dogChecked = true; p.gx = p.x; p.gz = p.z;
        if (g.people && g.people.pool && g.people.pool.humans) {
            const L = pickLook(role || 'ped', g.people.where(p.x, p.z), this.rnd);
            for (const k of Object.keys(p.look)) delete p.look[k];
            Object.assign(p.look, L);
            if (dye) p.look.dye = dye;
        }
        rec.a = a; rec.b = b; rec.yaw = yaw; rec.sc = sc;
        p.scene = rec;
        sc.members.push(p);
        // (round 30: a child is never asked to stand in a scene)
        if (isChild(p)) { this.release(p); sc.members.pop(); return null; }
        return p;
    }
    rec(up, o) { if (up && !UPPER_CLIPS[up]) up = null; return Object.assign({ up: up || null, body: null, look: 0, fx: 0, fy: 0, fz: 0, held: null, hex: 0xffffff, wide: 0, deck: 0, role: '', a: 0, b: 0, yaw: 0, sc: null, until: 0, to: null, drop: 0, dv: 0, ups: null }, o || {}); }
    prop(sc, k, a, b, yaw, hex = 0xffffff, o) {
        const s = sc.site, x = s.x + s.ux * a + s.nx * b, z = s.z + s.uz * a + s.nz * b;
        sc.props.push(Object.assign({ k, x, y: this.game.world.groundAt(x, z, s.y + 2), z, yaw, hex }, o || {}));
    }
    // yaw that faces along +u, out from the road (+n), or from one place to another
    yawOf(s, da, db) { return Math.atan2(s.ux * da + s.nx * db, s.uz * da + s.nz * db); }
    focus(sc, r, a, b, h = 1.5) { const s = sc.site; r.look = 1; r.fx = s.x + s.ux * a + s.nx * b; r.fz = s.z + s.uz * a + s.nz * b; r.fy = s.y + h; return r; }

    start(s, kind) {
        const g = this.game;
        s.y = g.world.groundAt(s.x, s.z, 80);
        const sc = { site: s, kind, members: [], props: [], t: 0, next: 4 + this.rnd() * 6, phase: 0, main: null, said: 0, state: 0, max: 0, band: Math.min(1.55, s.walk / 2 - 0.2) };
        const ok = this.build[kind].call(this, sc, s);
        if (!ok || (!sc.members.length && kind !== 'jog' && kind !== 'dog')) { this.drop(sc, true); s.cool = this.time + 60; return null; }
        s.scene = sc; this.active.push(sc); this.stats.made++; this.propsDirty = true;
        return sc;
    }
    // everyone left walks on from where they stand; the props go
    drop(sc, quiet) {
        for (const p of sc.members) this.release(p);
        sc.members.length = 0; sc.props.length = 0;
        if (sc.cars || sc.hid) this.dropCars(sc);
        if (sc.flock) { const A = this.game.animals; if (A && A.groups && A.groups.includes(sc.flock)) A.dropGroup(sc.flock); sc.flock = null; }
        sc.flash = null;
        if (sc.site.scene === sc) sc.site.scene = null;
        const i = this.active.indexOf(sc); if (i >= 0) this.active.splice(i, 1);
        if (!quiet) { this.stats.ended++; sc.site.cool = this.time + 150 + this.rnd() * 150; }
        this.propsDirty = true;
    }
    // back to an ordinary walker, from where they stand (no jump to the middle of the pavement)
    release(p, dir) {
        const r = p.scene;
        if (!r) return;
        const s = r.sc.site, peds = this.game.peds;
        // (round 23: a site off the street, a city's own pedestrian place such as Las Vegas's Fremont Street, has no pavement
        // to walk on along: whoever leaves its scene stays standing where they are, and goes when the player is far)
        if (s.offStreet || r.off) {
            p.scene = undefined; p.wave = 0;
            if (!p.gone && p.mode === 'idle' && !p.cower) { p.idle = 1e7; (this.loiter || (this.loiter = [])).push(p); }
            return;
        }
        if (r.deck && !p.gone) { r.drop = p.y; r.dv = 0; r.up = null; r.body = null; r.held = null; (this.falling || (this.falling = [])).push(p); } else p.scene = undefined;
        if (p.gone) { p.scene = undefined; return; }
        p.wave = 0;
        if (p.mode !== 'idle' || p.cower) return;       // (running, ducking, down: the townsfolk's own rules take them from here)
        const a = (p.x - s.x) * s.ux + (p.z - s.z) * s.uz, b = (p.x - s.x) * s.nx + (p.z - s.z) * s.nz;
        const d = dir || (this.rnd() < 0.5 ? 1 : -1);
        p.e = s.e; p.side = s.side; p.t = Math.max(peds.inset0(s.e) + 0.3, Math.min(peds.inset1(s.e) - 0.3, s.t + a)); p.dir = d;
        p.off = Math.max(-2.5, Math.min(2.5, b * d * s.side)); p.offTo = 0;
        p.mode = 'idle'; p.idle = 0.2 + this.rnd() * 2.5;
    }
    // a passer-by on this pavement stops and joins (they stand where they are, turned to what there is to see)
    recruit(sc, a0, a1, rec, faceA, faceB) {
        const s = sc.site, list = this.game.peds.list;
        for (let i = 0; i < list.length; i++) {
            const p = list[i];
            if (p.mode !== 'walk' || p.e !== s.e || p.side !== s.side || p.scene || p.gone || p.mission || p.keeper || p.witness || p.fighting || p.limp || p.dog || p.hurry > 0 || p.fear > 0 || isChild(p)) continue;
            const a = (p.x - s.x) * s.ux + (p.z - s.z) * s.uz, b = (p.x - s.x) * s.nx + (p.z - s.z) * s.nz;
            if (a < a0 || a > a1 || b < -s.walk / 2 + 0.3) continue;
            p.mode = 'idle'; p.idle = 1e7; p.cur = 0; p.yaw = this.yawOf(s, faceA - a, faceB - b);
            rec.a = a; rec.b = b; rec.yaw = p.yaw; rec.sc = sc; p.scene = rec;
            sc.members.push(p); this.stats.joined++;
            return p;
        }
        return null;
    }
    // somebody of a scene walks along the pavement to another place in it (a queue stepping up) and stands again there
    walkTo(p, a, b) {
        const r = p.scene, s = r.sc.site, peds = this.game.peds;
        const a0 = (p.x - s.x) * s.ux + (p.z - s.z) * s.uz;
        const dir = a >= a0 ? 1 : -1;
        r.to = r.to || { a: 0, b: 0, off: 0 };
        r.to.a = a; r.to.b = b; r.to.off = b * dir * s.side;
        p.e = s.e; p.side = s.side; p.t = s.t + a0; p.dir = dir; p.off = r.to.off; p.offTo = r.to.off; p.speed = 0.9; p.mode = 'walk'; p.idle = 0;
        r.walking = 1;
        void peds;
    }

    // -------------------------------------------------------------- every frame
    update(dt, game) {
        if (!this.on) return;
        this.time += dt;
        // (someone who stood on a deck comes down to the ground: a drop, not a jump of 2 m in one frame)
        const F = this.falling;
        if (F && F.length) for (let i = F.length - 1; i >= 0; i--) {
            const p = F[i], r = p.scene;
            if (!r || p.gone) { F.splice(i, 1); if (r) p.scene = undefined; continue; }
            r.dv += 9.8 * dt; r.drop -= r.dv * dt;
            const gy = game.world.groundAt(p.x, p.z, r.drop + 0.6);
            if (r.drop <= gy) { p.y = gy; p.scene = undefined; F.splice(i, 1); } else p.y = r.drop;
        }
        const A = this.active;
        for (let i = 0; i < A.length; i++) this.frame(A[i], dt);
        if (A.length && this.inst) { if (this.propsDirty) { this.propsDirty = false; this.putStatics(); } this.putHeld(); }
        else if (this.propsDirty && this.inst) { this.propsDirty = false; this.putStatics(); this.putHeld(); }
        if (this.bits) this.bits.update(dt);     // (round 30: after the props above, which may empty every mesh)
        if (this.active.length) this.makeZones(); else if (this.zones) this.zones.length = 0;      // (round 30: for the traffic)
        if (this.sounds) this.sounds.update(dt);
        this.timer -= dt;
        if (this.timer > 0) return;
        this.timer = 1;
        this.second(game);
    }
    // each frame, each scene: whoever is stepping to a new place keeps to their line and stands again when there
    frame(sc, dt) {
        if (sc.kind === 'ride') this.rideFrame(sc, dt);
        const M = sc.members;
        for (let i = 0; i < M.length; i++) {
            const p = M[i], r = p.scene;
            if (!r || !r.walking) continue;
            if (p.mode !== 'walk' || p.gone) { r.walking = 0; continue; }
            const s = sc.site;
            p.off = r.to.off; p.offTo = r.to.off;
            if ((p.t - (s.t + r.to.a)) * p.dir >= 0) {
                r.walking = 0; r.a = r.to.a; r.b = r.to.b;
                p.x = s.x + s.ux * r.a + s.nx * r.b; p.z = s.z + s.uz * r.a + s.nz * r.b; p.yaw = r.yaw;
                p.mode = 'idle'; p.idle = 1e7; p.cur = 0; p.off = 0; p.offTo = 0;
            }
        }
        void dt;
    }
    // once a second: scenes that are too far go, the ones that are there live on, a new one may start
    second(game) {
        const P = game.playerPos(), A = this.active, hour = game.hour, w = game.world.weather || {}, rain = w.rain || 0;
        if (!this.sites) { this.plan(); this.makeProps(); }
        this.tick++;
        // (round 23) the ones left standing at an off-street site go once the player is far
        const LO = this.loiter;
        if (LO && LO.length) for (let i = LO.length - 1; i >= 0; i--) {
            const p = LO[i];
            if (p.gone || p.scene || p.mode !== 'idle') { LO.splice(i, 1); continue; }
            if ((p.x - P.x) ** 2 + (p.z - P.z) ** 2 > FAR * FAR) { const k = game.peds.list.indexOf(p); if (k >= 0) game.peds.remove(k); LO.splice(i, 1); }
        }
        for (let i = A.length - 1; i >= 0; i--) {
            const sc = A[i], s = sc.site, d2 = (s.x - P.x) ** 2 + (s.z - P.z) ** 2;
            if (d2 > FAR * FAR && (d2 > (FAR + 80) ** 2 || !this.inView(s.x, s.z, 14))) { this.drop(sc, true); s.cool = this.time + 20; continue; }
            this.live(sc, P, d2);
        }
        const max = MAX_BY_Q[game.quality && game.quality.name] ?? 2;
        if (A.length >= max || this.hold > this.time) return;
        // (not while a mission or a heist is on: the street is the mission's)
        if ((game.missions && game.missions.active) || (game.crimes && game.crimes.busy && game.crimes.busy())) return;
        const cx = Math.floor(P.x / CELL), cz = Math.floor(P.z / CELL);
        let best = null, bd = NEAR * NEAR, bk = null;
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
            const c = this.grid.get(cx + dx + (cz + dz) * 8192);
            if (!c) continue;
            for (let i = 0; i < c.length; i++) {
                const s = c[i];
                if (s.scene || s.cool > this.time) continue;
                const d2 = (s.x - P.x) ** 2 + (s.z - P.z) ** 2;
                if (d2 >= bd || d2 < 38 * 38) continue;
                if (d2 < SEEN_NEAR * SEEN_NEAR && this.inView(s.x, s.z, 14)) continue;      // (round 30: never appears in sight)
                const k = this.kindFor(s, hour, rain);
                if (!k) continue;
                // (not two of a kind at once)
                let dup = false;
                for (let j = 0; j < A.length; j++) if (A[j].kind === k || (A[j].site.e === s.e)) dup = true;
                if (dup) continue;
                best = s; bd = d2; bk = k;
            }
        }
        if (best) { this.start(best, bk); this.hold = this.time + 3; }
    }
    // a scene's own second: who has gone, and what its kind does
    live(sc, P, d2) {
        const M = sc.members;
        for (let i = M.length - 1; i >= 0; i--) {
            const p = M[i], r = p.scene;
            // (gone, or no longer standing where they were asked to: they have run, been knocked down, been shot)
            if (p.gone || !r || r.sc !== sc || (p.mode !== 'idle' && !r.walking && !r.moving)) {
                if (r && r.sc === sc) { if (r.deck && !p.gone) this.release(p); else p.scene = undefined; }
                p.wave = 0;
                M.splice(i, 1); this.stats.left++;
                if (sc.main === p) sc.main = null;
            }
        }
        sc.t += 1;
        const end = this.life[sc.kind].call(this, sc, P, d2);
        if (end) this.drop(sc);
    }
    // a line from someone in a scene when the player walks up (once in a while)
    say(sc, p, list) {
        const V = this.game.voiceLines;
        if (!V || !p || sc.said > this.time) return;
        sc.said = this.time + 14;
        V.ped(p, list, 0.1);
    }
    // (round 30) is a place (with a margin of r metres) inside the camera's view: from the camera's heading and its field of view
    inView(x, z, r = 2) {
        const cam = this.game.camera, cp = cam.position, dx = x - cp.x, dz = z - cp.z, d = Math.hypot(dx, dz);
        if (d < r + 4) return true;
        cam.getWorldDirection(_v);
        const f = Math.hypot(_v.x, _v.z) || 1, c = (dx * _v.x + dz * _v.z) / (d * f);
        const half = Math.atan(Math.tan((cam.fov || 60) * PI / 360) * (cam.aspect || 1.78)) + Math.asin(Math.min(1, r / d)) + 0.12;
        return Math.acos(Math.max(-1, Math.min(1, c))) < half;
    }
    // (round 30) the game day (the weather's clock when there is one), for what happens on some days only
    dayNo() { const w = this.game.world && this.game.world.weather && this.game.world.weather.sim; const t = w && typeof w.t === 'number' ? w.t : this.time / 60; return Math.floor(t / 24) + 3; }
    nearPlayer(sc, P, r) { const s = sc.site; return this.game.onFoot !== false && !this.game.vehicle && (s.x - P.x) ** 2 + (s.z - P.z) ** 2 < r * r; }

    // -------------------------------------------------------------- for tests and the studio
    // Make a scene of a kind now, on the pavement nearest to (x, z) that can hold it. Returns it (or null).
    force(kind, x, z) {
        const g = this.game, peds = g.peds, plan = g.world.plan;
        if (!this.sites) { this.plan(); this.makeProps(); }
        const P = g.playerPos(); x = x ?? P.x; z = z ?? P.z;
        const r = RULE[kind];
        // (the nearest pavements that are wide and long enough, nearest first: one may have something standing on it)
        const cand = [];
        for (const e of peds.walkEdges) {
            const cls = ROAD_BY_ID[e.cls], L = peds.inset1(e) - peds.inset0(e);
            if (cls.walk < r.walk || L < r.len) continue;
            const A = plan.nodes[e.a], B = plan.nodes[e.b], mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2, d = (mx - x) ** 2 + (mz - z) ** 2;
            if (d < 250 * 250) cand.push([d, e]);
        }
        cand.sort((p, q) => p[0] - q[0]);
        for (let k = 0; k < Math.min(cand.length, 16); k++) for (const side of [1, -1]) {
            const e = cand[k][1], s = this.siteAt(e, side, (peds.inset0(e) + peds.inset1(e)) / 2) || null;
            if (!s) continue;
            s.seed = this.rnd(); s.zone = s.zone === 'farm' ? 'res' : s.zone; s.forced = true;
            if (r.park && !s.park) continue;
            const sc = this.start(s, kind);
            if (sc) return sc;
        }
        return null;
    }
    // is somebody standing inside something solid (tests)
    inWall(p) { const cols = this.game.world.colliders.query(p.x, p.z, 0.5); for (let i = 0; i < cols.length; i++) { const c = cols[i]; if (c.y1 > p.y + 0.4 && c.y0 < p.y + 1.6 && circleVs(c, p.x, p.z, 0.25, _hit)) return true; } return false; }
    // what is there now, in plain numbers (tests)
    debug() {
        return this.active.map((sc) => {
            const s = sc.site;
            return { kind: sc.kind, x: s.x, z: s.z, n: sc.members.length, props: sc.props.length, t: sc.t,
                members: sc.members.map((p) => ({ x: p.x, z: p.z, y: p.y, mode: p.mode, cower: !!p.cower, up: p.scene ? p.scene.up : null, role: p.scene ? p.scene.role : '', kerb: (p.x - s.x) * s.nx + (p.z - s.z) * s.nz + s.walk / 2 })),
                propAt: sc.props.map((q) => ({ k: q.k, kerb: (q.x - s.x) * s.nx + (q.z - s.z) * s.nz + s.walk / 2 })) };
        });
    }
}

// ------------------------------------------------------------------ the kinds: how each is laid out ...
const PH = [0xffffff];
StreetLife.prototype.build = {
    busk(sc, s) {
        const B = sc.band, act = HERE.acts[Math.floor(s.seed * 977) % HERE.acts.length], fy = this.yawOf(s, 0, -1);
        sc.act = act;
        const n = act === 'dance' ? 2 : 1;
        for (let k = 0; k < n; k++) {
            const a = n === 1 ? 0 : k * 1.5 - 0.75;
            const r = this.rec(act === 'guitar' ? 'slStrum' : act === 'drum' ? 'slDrum' : act === 'juggle' ? 'slJuggle' : act === 'statue' ? 'slStatue' : null, { role: 'act' });
            if (act === 'dance') r.body = k ? 'danceArms' : 'danceStep';
            if (act === 'guitar') { r.held = 'guitar'; r.hex = [0xb8763a, 0x2a2420, 0xd8b060][Math.floor(s.seed * 31) % 3]; }
            const p = this.member(sc, a, B - 0.35, fy, act === 'statue' ? 'nightlife' : 'ped', r, act === 'statue' ? { shirt: 0xb8bcc2, pants: 0xb8bcc2, hair: 0xb8bcc2 } : null);
            if (p && !sc.main) sc.main = p;
        }
        if (!sc.main) return false;
        this.prop(sc, 'hat', 0.2, B - 1.2, fy);
        if (act === 'guitar' || act === 'dance') this.prop(sc, 'amp', act === 'dance' ? 0 : -0.9, B - 0.1, fy);
        if (act === 'drum') for (let k = 0; k < 3; k++) this.prop(sc, 'bucket', -0.42 + k * 0.42, B - 0.85, fy, [0xf2f2ee, 0xe86818, 0x2a6ad8][k]);
        // the crowd: a flattened half ring towards the kerb
        sc.slots = [[-3.0, 0.5], [-2.3, -0.5], [-1.4, -1.15], [-0.5, -1.3], [0.5, -1.3], [1.4, -1.15], [2.3, -0.5], [3.0, 0.5], [-3.5, -0.6], [3.5, -0.6]];
        const want = 3 + Math.floor(this.rnd() * 4);
        for (let k = 0; k < sc.slots.length && sc.members.length < want + n; k++) { const q = sc.slots[(k * 3 + 1) % sc.slots.length]; this.watcher(sc, q[0], Math.max(q[1], -s.walk / 2 + 0.4), 0, B - 0.4); }
        return true;
    },
    film(sc, s) {
        const B = sc.band, big = HERE.crew, up = this.yawOf(s, 1, 0), dn = this.yawOf(s, -1, 0);
        // two actors, the camera and its operator, the boom, the director, lights
        const a1 = this.member(sc, 0, 0.2, up, 'ped', this.rec('talk', { role: 'actor', ups: ['talk', 'talkOpen', 'listen', 'talkPoint'] }));
        const a2 = this.member(sc, 1.15, 0.25, dn, 'ped', this.rec('listen', { role: 'actor', ups: ['listen', 'talk', 'talkBeat', 'angry'] }));
        sc.main = this.member(sc, -4.1, 0.15, up, 'ped', this.focus(sc, this.rec('slCamera', { role: 'camera' }), 0.5, 0.2));
        if (!sc.main || (!a1 && !a2)) return false;
        this.prop(sc, 'tripodCam', -3.45, 0.2, up);
        this.member(sc, 0.5, B - 0.25, this.yawOf(s, 0, -1), 'ped', this.focus(sc, this.rec('slBoom', { role: 'boom', held: 'boom' }), 0.5, 0.2));
        this.member(sc, -5.0, B - 0.3, up, 'ped', this.focus(sc, this.rec('talkPoint', { role: 'director', body: 'benchSit', ups: ['talkPoint', 'listen', 'slClipboard'] }), 0.5, 0.2));
        this.prop(sc, 'chair', -5.0, B - 0.42, up);
        this.prop(sc, 'light', -1.6, B - 0.1, this.yawOf(s, 1, -0.8), 0xffffff, { lamp: 2 });
        this.prop(sc, 'light', 2.9, B - 0.1, this.yawOf(s, -1, -0.8), 0xffffff, { lamp: 2 });
        if (big) this.member(sc, -3.0, B - 0.3, up, 'ped', this.focus(sc, this.rec('slClipboard', { role: 'crew' }), 0.5, 0.2));
        // crew who keep people back, cones, and people who have stopped to look
        const e0 = -(7 + big), e1 = 5.5 + big;
        this.member(sc, e0, -0.2, dn, 'builder', this.rec('slHalt', { role: 'crew', ups: ['slHalt', 'listen', 'slHalt'] }));
        this.member(sc, e1, -0.2, up, 'builder', this.rec('slHalt', { role: 'crew', ups: ['slHalt', 'phoneTalk', 'slHalt'] }));
        for (const a of [e0 - 0.6, e1 + 0.6]) for (const b of [-1.2, 0.3, B]) this.prop(sc, 'cone', a, b, 0);
        sc.slots = [[e0 - 1.8, -0.7], [e0 - 2.2, 0.7], [e1 + 1.6, 0.5], [e1 + 2.2, -0.8], [e0 - 3.0, 0], [e1 + 3.0, 0.2]];
        const want = 2 + Math.floor(this.rnd() * 3);
        for (let k = 0; k < want; k++) { const q = sc.slots[k]; this.watcher(sc, q[0], q[1], 0.5, 0.2, 0.75); }
        return true;
    },
    photo(sc, s) {
        const B = sc.band, n = 1 + Math.floor(this.rnd() * 3), fy = this.yawOf(s, 0, -1);
        for (let k = 0; k < n; k++) this.member(sc, (k - (n - 1) / 2) * 0.62, B - 0.3, fy, 'tourist', this.focus(sc, this.rec('slPose', { role: 'pose' }), 0, -1.2, 1.45));
        sc.main = this.member(sc, 0, -Math.min(1.25, s.walk / 2 - 0.4), this.yawOf(s, 0, 1), 'tourist', this.focus(sc, this.rec('slPhoto', { role: 'photo', held: 'phone', wide: 1 }), 0, B - 0.3, 1.5));
        if (this.rnd() < 0.5) this.prop(sc, 'suitcase', 1.2, B - 0.2, fy, [0x2a4a9a, 0xd83a2a, 0x2a2a30, 0xe8b830][Math.floor(this.rnd() * 4)]);
        return !!sc.main && sc.members.length >= 2;
    },
    protest(sc, s) {
        const B = sc.band, n = 6 + Math.floor(this.rnd() * 5), fy = this.yawOf(s, 0, -1);
        for (let k = 0; k < n; k++) {
            const a = (k - (n - 1) / 2) * 1.05, b = k % 2 ? B - 0.2 : B - 1.05, sign = hsh(s.seed * 7 + k) < 0.72;
            this.member(sc, a, b, fy, hsh(s.seed + k * 3.1) < 0.3 ? 'student' : 'ped', this.rec(sign ? 'slPlacard' : (k % 3 ? 'slCheer' : 'slClap'), { role: 'march', held: sign ? 'placard' : null, hex: HERE.signs[Math.floor(hsh(s.seed * 3 + k * 1.7) * HERE.signs.length) % HERE.signs.length], ups: sign ? null : ['slCheer', 'slClap', 'angry'] }));
        }
        sc.main = this.member(sc, 0, -Math.min(1.0, s.walk / 2 - 0.45), this.yawOf(s, 0.4, 1), 'ped', this.rec('slMega', { role: 'lead', held: 'mega' }));
        return sc.members.length >= 4;
    },
    queue(sc, s) {
        const B = sc.band, up = this.yawOf(s, 1, 0), b = Math.min(0.75, B - 0.55);
        this.prop(sc, 'cart', 0, b, this.yawOf(s, -1, 0) + PI / 2, HERE.cart[0], { lamp: 1 });
        sc.main = this.member(sc, 1.25, b, this.yawOf(s, -1, 0), 'chef', this.rec('slServe', { role: 'seller' }));
        if (!sc.main) return false;
        sc.qb = b; sc.qn = 0;
        const n = 2 + Math.floor(this.rnd() * 4);
        for (let k = 0; k < n; k++) this.queuer(sc, up);
        sc.next = 10 + this.rnd() * 8;
        return sc.qn >= 1;
    },
    wedding(sc, s) {
        const B = sc.band, fy = this.yawOf(s, 0, -1);
        this.prop(sc, 'arch', 0, B - 0.05, fy);
        const white = CITY === 'lasvegas' && s.seed < 0.5;
        const bride = this.member(sc, -0.32, B - 0.5, this.yawOf(s, 0.3, -1), 'office', this.rec('slPose', { role: 'couple', ups: ['slPose', 'talk', 'slCheer'] }), { shirt: 0xf6f4ee, pants: 0xf6f4ee });
        const groom = this.member(sc, 0.32, B - 0.5, this.yawOf(s, -0.3, -1), 'office', this.rec(null, { role: 'couple', ups: [null, 'listen', 'wave'] }), white ? { shirt: 0xf2f0e8, pants: 0xf2f0e8 } : { shirt: 0x1a1c22, pants: 0x1a1c22 });
        sc.main = bride || groom;
        if (!bride || !groom) return false;
        this.member(sc, 0, -Math.min(1.3, s.walk / 2 - 0.4), this.yawOf(s, 0, 1), 'ped', this.focus(sc, this.rec('slPhoto', { role: 'photo', held: 'phone', wide: 1 }), 0, B - 0.5, 1.5));
        const G = [[-1.6, 0.3], [-2.3, -0.6], [-2.7, 0.9], [-3.4, 0.0], [1.6, 0.3], [2.3, -0.6], [2.7, 0.9], [3.4, 0.0]], n = 4 + Math.floor(this.rnd() * 5);
        for (let k = 0; k < n; k++) { const q = G[(k * 5 + 2) % G.length]; this.member(sc, q[0], Math.min(q[1], B), this.yawOf(s, -q[0], B - 0.5 - q[1]), k % 3 === 2 ? 'pensioner' : 'office', this.focus(sc, this.rec(k % 2 ? 'slClap' : 'slConfetti', { role: 'guest', ups: ['slClap', 'slConfetti', 'slCheer', 'slPhoto', 'talk'] }), 0, B - 0.5, 1.5)); }
        return true;
    },
    busstop(sc, s) {
        const B = sc.band, fy = this.yawOf(s, 0, -1);
        this.prop(sc, 'busstop', 0, 0.25, fy, [0x2a6ad8, 0xd83a2a, 0x2a8a5a, 0xe8b830, 0x7a3aa0, 0xe0702a, 0x2a8ad8, 0xe05a2a, 0x5a2a8a, 0x2a6a4a][['miami', 'newyork', 'atlanta', 'losangeles', 'lasvegas', 'houston', 'chicago', 'sanfrancisco', 'neworleans', 'seattle'].indexOf(CITY) % 10] || 0x2a6ad8);
        // (traffic comes from the left of someone facing the road, where they drive on the right)
        const from = s.side > 0 ? -1 : 1;
        const sit = this.member(sc, 0.35, 1.0, fy, 'pensioner', this.rec(null, { role: 'wait', body: 'benchSit' }));
        sc.slots = [[-1.9, 0.1], [-1.0, -0.5], [1.5, -0.3], [2.3, 0.3], [-2.8, -0.4], [3.1, -0.4]];
        const n = 2 + Math.floor(this.rnd() * 4);
        for (let k = 0; k < n; k++) this.waiter(sc, k, from);
        sc.from = from;
        sc.main = sit || sc.members[0] || null;
        return sc.members.length >= 2;
    },
    cab(sc, s) {
        const from = s.side > 0 ? -1 : 1;
        const p = this.member(sc, 0, -s.walk / 2 + 0.35, this.yawOf(s, from * 0.8, -1), this.rnd() < 0.4 ? 'tourist' : this.rnd() < 0.5 ? 'office' : 'ped', this.focus(sc, this.rec(null, { role: 'hail' }), from * 30, -s.walk / 2 - 3, 1.2));
        if (!p) return false;
        p.wave = 1; sc.main = p;
        if (p.look && typeof p.look.id === 'string' && p.look.id.startsWith('tourist')) this.prop(sc, 'suitcase', 0.55, -s.walk / 2 + 0.55, 0, [0x2a4a9a, 0xd83a2a, 0x2a2a30][Math.floor(this.rnd() * 3)]);
        sc.next = 25 + this.rnd() * 30;
        return true;
    },
    scaffold(sc, s) {
        // a wall to stand it against: within 4.5 m beyond the pavement's outer edge
        const w = this.game.world, y = s.y + 1.4, o = s.walk / 2 - 1.2, x0 = s.x + s.nx * o, z0 = s.z + s.nz * o, R = 5.7;
        let hit = 1;
        for (const a of [-2.4, 0, 2.4]) hit = Math.min(hit, w.colliders.raycast(x0 + s.ux * a, y, z0 + s.uz * a, x0 + s.ux * a + s.nx * R, y, z0 + s.uz * a + s.nz * R, 2.5));
        if (hit >= 1) return false;
        const wall = o + hit * R, bS = wall - 0.75;          // (the middle of the scaffold's depth)
        if (bS < -s.walk / 2 + 1.1) return false;
        const fy = this.yawOf(s, 0, 1), n = s.len > 16 ? 4 : 3;
        for (let k = 0; k < n; k++) this.prop(sc, 'scaffold', (k - (n - 1) / 2) * 2.4, bS, fy);
        this.prop(sc, 'ladder', -(n / 2) * 2.4 + 0.5, bS - 0.62, fy, 0xffffff, { pitch: 0.2 });
        for (const a of [-(n / 2) * 2.4 - 0.6, (n / 2) * 2.4 + 0.6]) { this.prop(sc, 'cone', a, bS - 0.9, 0); this.prop(sc, 'barrier', a, bS - 0.2, this.yawOf(s, 0, 1) + PI / 2); }
        const hard = this.game.people && this.game.people.pool && this.game.people.pool.humans ? 'builder' : 'ped';
        // on the deck (2.3 m up), at the wall; and on the ground in front
        sc.main = this.deckhand(sc, -1.3, bS + 0.1, fy, hard, 'slHammer');
        this.deckhand(sc, 1.6, bS + 0.1, fy, hard, 'slHammer');
        this.member(sc, 0.6, bS - 1.15, this.yawOf(s, -0.3, 1), hard, this.rec('slClipboard', { role: 'work', ups: ['slClipboard', 'talkPoint', 'phoneTalk', 'slLookOut'] }));
        this.member(sc, -2.2, bS - 1.2, this.yawOf(s, 0.5, 1), hard, this.rec('carryBox', { role: 'work', ups: ['carryBox', 'listen', 'idle'] }));
        return sc.members.length >= 2;
    },
    argue(sc, s) {
        const b = Math.min(0.5, sc.band - 0.5);
        const A = this.member(sc, -0.5, b, this.yawOf(s, 1, 0), 'ped', this.rec('angry', { role: 'row', ups: ['angry', 'talkPoint', 'angry', 'talkOpen'] }));
        const Bm = this.member(sc, 0.5, b, this.yawOf(s, -1, 0), 'ped', this.rec('talkOpen', { role: 'row', ups: ['talkOpen', 'angry', 'shrug', 'angry'] }));
        if (!A || !Bm) return false;
        sc.main = A;
        if (s.walk >= 3.4) { sc.slots = [[-2.7, -0.6], [2.6, 0.9], [0.2, -1.3], [3.2, -0.4]]; const n = 1 + Math.floor(this.rnd() * 3); for (let k = 0; k < n; k++) { const q = sc.slots[k]; this.watcher(sc, q[0], q[1], 0, b, 0.5); } }
        sc.next = 25 + this.rnd() * 35;
        return true;
    },
    jog(sc, s) {
        if (!this.free(s, 0, 0) || !this.free(s, -3, 0) || !this.free(s, 3, 0)) return false;
        const peds = this.game.peds, n = 1 + Math.floor(this.rnd() * 2.6), dir = this.rnd() < 0.5 ? 1 : -1, sp = 2.9 + this.rnd() * 0.5, humans = this.game.people && this.game.people.pool && this.game.people.pool.humans;
        for (let k = 0; k < n; k++) {
            const p = peds.spawnAt(s.e, s.side, Math.max(peds.inset0(s.e) + 0.2, Math.min(peds.inset1(s.e) - 0.2, s.t - dir * k * 1.5)), dir);
            if (!p) break;
            p.speed = sp + (k ? 0.05 : 0); p.dogChecked = true; p.off = k % 2 ? 0.55 : -0.2; p.offTo = p.off;
            if (humans) { const L = pickLook('jogger', '', this.rnd); for (const q of Object.keys(p.look)) delete p.look[q]; Object.assign(p.look, L); }
            const r = this.rec(null, { role: 'jog' }); r.sc = sc; r.moving = 1; p.scene = r;
            sc.members.push(p);
        }
        return sc.members.length > 0;
    },
    dog(sc, s) {
        const g = this.game, peds = g.peds, A = g.animals;
        if (!A || !A.spawn || A.walked >= 14) return false;
        if (!this.free(s, 0, 0)) return false;
        const dir = this.rnd() < 0.5 ? 1 : -1;
        const p = peds.spawnAt(s.e, s.side, s.t, dir);
        if (!p) return false;
        p.dogChecked = true; p.speed = 1.0 + this.rnd() * 0.3;
        const a = A.spawn('dog', p.x - s.ux * dir * 1.2, p.z - s.uz * dir * 1.2, { role: 'walked' });
        if (a) { a.owner = p; a.lastOwner = p; p.dog = a; a.role = 'walked'; if (a.group) a.group.role = 'walked'; a.yaw = p.yaw; a.state = 'follow'; A.walked++; }
        const r = this.rec(null, { role: 'dog' }); r.sc = sc; r.moving = 1; p.scene = r;
        sc.members.push(p);
        return !!a;
    },
};
// someone who has stopped to watch: now clapping, now filming, now just standing
StreetLife.prototype.watcher = function (sc, a, b, fa, fb, phones = 0.3) {
    const s = sc.site, k = this.rnd();
    const r = this.focus(sc, this.rec(k < phones ? 'slPhoto' : k < phones + 0.3 ? 'slClap' : k < phones + 0.5 ? 'listen' : null, { role: 'watch' }), fa, fb, 1.4);
    if (r.up === 'slPhoto') r.held = 'phone';
    r.until = sc.t + 25 + this.rnd() * 70;
    return this.member(sc, a, b, this.yawOf(s, fa - a, fb - b), R30_DANGER.has(sc.kind) ? 'commuter' : 'ped', r);
};
StreetLife.prototype.queuer = function (sc, yaw) {
    const k = sc.qn, a = -1.35 - k * 0.85;
    if (a < -sc.site.len / 2 + 1) return null;
    const p = this.member(sc, a, sc.qb, yaw, 'ped', this.rec([null, 'text', 'phoneText', null, 'listen', 'slLookOut'][Math.floor(this.rnd() * 6)], { role: 'queue' }));
    if (p) sc.qn++;
    return p;
};
StreetLife.prototype.waiter = function (sc, k, from) {
    const s = sc.site, q = sc.slots[k % sc.slots.length];
    const r = this.focus(sc, this.rec(['slLookOut', 'text', 'phoneText', null, 'phoneTalk', 'idleWatch'][Math.floor(this.rnd() * 6)], { role: 'wait', ups: ['slLookOut', 'text', null, 'phoneText'] }), from * 40, -s.walk / 2 - 3, 1.2);
    if (r.up === 'idleWatch') { r.up = null; r.body = 'idleWatch'; }
    r.until = sc.t + 50 + this.rnd() * 120;
    return this.member(sc, q[0], Math.max(q[1], -s.walk / 2 + 0.4), this.yawOf(s, from * 0.35, -1), this.rnd() < 0.3 ? 'office' : 'ped', r);
};
StreetLife.prototype.deckhand = function (sc, a, b, yaw, role, up) {
    return this.member(sc, a, b, yaw, role, this.rec(up, { role: 'deck', deck: 2.32, ups: [up, up, 'slClipboard', up] }));
};

// ... and how each lives, once a second (true: it is over)
const cycleUps = function (sc, every = 9) {
    for (const p of sc.members) { const r = p.scene; if (r && r.ups && (sc.t + Math.floor(r.a * 3 + 50)) % every === 0) { const u = r.ups[Math.floor(this.rnd() * r.ups.length)]; r.up = u === 'idle' || (u && !UPPER_CLIPS[u]) ? null : u; r.held = r.up === 'slPhoto' ? 'phone' : r.held === 'phone' && r.role !== 'photo' ? null : r.held; } }
};
// watchers go when they have seen enough; passers-by stop
const churn = function (sc, fa, fb, max, a0, a1, phones) {
    for (const p of sc.members) { const r = p.scene; if (r && r.role === 'watch' && r.until && sc.t > r.until) { this.release(p); } }
    let n = 0; for (const p of sc.members) if (p.scene && p.scene.role === 'watch') n++;
    if (n < max && this.rnd() < 0.25) {
        const k = this.rnd(), r = this.focus(sc, this.rec(k < phones ? 'slPhoto' : k < phones + 0.3 ? 'slClap' : null, { role: 'watch' }), fa, fb, 1.4);
        if (r.up === 'slPhoto') r.held = 'phone';
        r.until = sc.t + 20 + this.rnd() * 60;
        this.recruit(sc, a0, a1, r, fa, fb);
    }
};
StreetLife.prototype.life = {
    busk(sc, P) {
        if (!sc.main) return true;
        churn.call(this, sc, 0, sc.band - 0.4, 8, -4, 4, 0.3);
        // (now and then everyone claps)
        if (sc.t % 24 === 20) for (const p of sc.members) if (p.scene && p.scene.role === 'watch' && p.scene.up !== 'slPhoto') p.scene.up = 'slClap';
        if (sc.t % 24 === 2) for (const p of sc.members) if (p.scene && p.scene.role === 'watch' && p.scene.up === 'slClap' && this.rnd() < 0.6) p.scene.up = this.rnd() < 0.5 ? 'listen' : null;
        if (this.nearPlayer(sc, P, 4.5)) this.say(sc, sc.main, 'sceneBusk');
        return false;
    },
    film(sc, P) {
        if (!sc.main) return true;
        // a take (the actors play, everyone still), then a pause (the director talks, the crew ease off)
        const take = sc.t % 34 < 24;
        for (const p of sc.members) {
            const r = p.scene; if (!r) continue;
            if (r.role === 'actor' && sc.t % 6 === 0) r.up = take ? r.ups[Math.floor(this.rnd() * r.ups.length)] : (this.rnd() < 0.5 ? 'phoneText' : null);
            else if (r.role === 'director' && sc.t % 5 === 0) r.up = take ? 'listen' : r.ups[Math.floor(this.rnd() * 2) * 0 + (this.rnd() < 0.7 ? 0 : 2)];
            else if (r.role === 'boom') { r.up = take ? 'slBoom' : null; r.held = take ? 'boom' : null; }
            else if (r.role === 'crew' && r.ups && sc.t % 11 === 0) r.up = r.ups[Math.floor(this.rnd() * r.ups.length)];
        }
        churn.call(this, sc, 0.5, 0.2, 5, -12, 12, 0.7);
        if (this.nearPlayer(sc, P, 7)) { let c = null; for (const p of sc.members) if (p.scene && p.scene.role === 'crew') c = p; this.say(sc, c || sc.main, 'sceneFilm'); }
        return false;
    },
    photo(sc, P) {
        if (!sc.main || sc.members.length < 2) return true;
        // a few pictures (the pose changes between them), then they walk on together
        if (sc.t > sc.next) {
            sc.next = sc.t + 10 + this.rnd() * 10; sc.phase++;
            if (sc.phase > 3) return true;
            for (const p of sc.members) if (p.scene && p.scene.role === 'pose') p.scene.up = this.rnd() < 0.7 ? 'slPose' : 'wave';
        }
        if (this.nearPlayer(sc, P, 3.2)) this.say(sc, sc.main, 'scenePhoto');
        return false;
    },
    protest(sc, P) {
        if (sc.members.length < 3) return true;
        cycleUps.call(this, sc, 7);
        if (sc.main && sc.t % 9 === 4 && this.game.voiceLines && (sc.site.x - P.x) ** 2 + (sc.site.z - P.z) ** 2 < 30 * 30) this.say(sc, sc.main, 'sceneProtest');
        return false;
    },
    queue(sc, P) {
        if (!sc.main) return true;
        const Q = sc.members.filter((p) => p.scene && p.scene.role === 'queue').sort((x, y) => y.scene.a - x.scene.a);
        // (whoever has run has left a gap: the places are counted again)
        if (sc.t > sc.next && Q.length) {
            sc.next = sc.t + 12 + this.rnd() * 10;
            const head = Q.shift();
            this.release(head, 1); this.stats.left++;
        }
        sc.qn = Q.length;
        const up = this.yawOf(sc.site, 1, 0);
        for (let k = 0; k < Q.length; k++) { const p = Q[k], r = p.scene, a = -1.35 - k * 0.85; if (!r.walking && p.mode === 'idle' && a - r.a > 0.3) { r.yaw = up; this.walkTo(p, a, sc.qb); } }
        if (Q.length < 6 && this.rnd() < 0.3) {
            const a = -1.35 - Q.length * 0.85, r = this.rec([null, 'text', 'phoneText', 'slLookOut'][Math.floor(this.rnd() * 4)], { role: 'queue' });
            const p = this.recruit(sc, a - 3.5, a + 0.2, r, 4, sc.qb);
            if (p) { r.yaw = up; this.walkTo(p, a, sc.qb); }
        }
        if (this.nearPlayer(sc, P, 3.5)) this.say(sc, sc.main, 'sceneCart');
        return false;
    },
    wedding(sc, P) {
        if (!sc.main || sc.members.length < 3) return true;
        cycleUps.call(this, sc, 8);
        for (const p of sc.members) if (p.scene && p.scene.up === 'slPhoto') p.scene.held = 'phone';
        if (this.nearPlayer(sc, P, 4.5)) { let g = null; for (const p of sc.members) if (p.scene && p.scene.role === 'guest') g = p; this.say(sc, g || sc.main, 'sceneWedding'); }
        return false;
    },
    busstop(sc, P) {
        // people give up and go, others come to wait; the stop itself stays
        for (const p of sc.members) { const r = p.scene; if (r && r.role === 'wait' && r.until && sc.t > r.until) this.release(p); }
        cycleUps.call(this, sc, 13);
        let n = 0; for (const p of sc.members) if (p.scene && p.scene.role === 'wait') n++;
        if (n < 5 && this.rnd() < 0.08) {
            const s = sc.site, r = this.focus(sc, this.rec(['slLookOut', 'text', null][Math.floor(this.rnd() * 3)], { role: 'wait', ups: ['slLookOut', 'text', null, 'phoneText'] }), sc.from * 40, -s.walk / 2 - 3, 1.2);
            r.until = sc.t + 50 + this.rnd() * 120;
            this.recruit(sc, -3.5, 3.5, r, sc.from * 3, -4);
        }
        if (this.nearPlayer(sc, P, 3)) this.say(sc, sc.members[0], 'sceneBus');
        return sc.members.length === 0 && sc.t > 60;
    },
    cab(sc, P) {
        if (!sc.main) return true;
        // (a taxi near by: they have got one; or they give up)
        if (sc.t > sc.next) return true;
        if (this.nearPlayer(sc, P, 3)) this.say(sc, sc.main, 'taxi');
        return false;
    },
    scaffold(sc) {
        cycleUps.call(this, sc, 10);
        for (const p of sc.members) if (p.scene && p.scene.role === 'work') p.scene.body = null;
        return sc.members.length === 0;
    },
    argue(sc, P) {
        let rows = 0; for (const p of sc.members) if (p.scene && p.scene.role === 'row') rows++;
        if (rows < 2) return true;
        cycleUps.call(this, sc, 4);
        // (the player steps in between them: one says what they think of that, and it is over)
        if (this.nearPlayer(sc, P, 2.2)) { this.say(sc, sc.main || sc.members[0], 'sceneArgue'); sc.next = Math.min(sc.next, sc.t + 3); }
        if (sc.t > sc.next) {
            // they part, each their own way
            let d = 1; for (const p of sc.members.slice()) if (p.scene && p.scene.role === 'row') { this.release(p, d); d = -d; }
            return true;
        }
        return false;
    },
    jog(sc) { return sc.members.length === 0; },
    dog(sc) { return sc.members.length === 0; },
};
void PH;

// (round 30) the new kinds, their props and rules (streetlife30.js)
{
    const X = r30Shapes(THREE, { box, cyl, part, merge });
    Object.assign(SHAPES, X.S, bitsShapes(THREE, { box, merge })); Object.assign(CAP, X.CAP, BITS_CAP); Object.assign(HELD, X.HELD);
    installR30(StreetLife.prototype, { RULE, SL_KINDS, FLAVOUR, CITY, cycleUps, churn, PROFILES, circleVs, _hit, pickLook });
}

export function installStreetLife(game) {
    if (game.streetlife) return game.streetlife;
    const S = game.streetlife = new StreetLife(game);
    // (after the townsfolk have been moved, before the figures are posed)
    const i = game.systems.indexOf(game.peds);
    if (i >= 0) game.systems.splice(i + 1, 0, S); else game.systems.push(S);
    return S;
}
