// Social media, viral clips, the news and fame (game.social).
//
// When the player does something wild where townsfolk can see it (a big crash, a stunt
// jump, an explosion, a shoot-out, a police chase going past, a fight, a car on fire, a
// helicopter coming down), one to three people nearby stop, turn to it, hold a phone up
// (the upper-body clip 'film', a handset in the hand) and say something in their own
// voice. A few seconds later what they filmed is a CLIP in the feed: a replay from the
// rolling record (replay.js) seen from where they stood, with their username, a caption,
// likes that climb for a couple of minutes and comments. The feed also has the
// townsfolk's own posts (weather, food, traffic, events, nightlife), photographs the
// player posts from the phone's camera, livestreamers met in the street (LIVE) and the
// news (BREAKING). Likes bring followers, followers make FAME (six levels, text.js
// FAME_LEVELS), and fame changes the town: people recognise the player, film them and ask
// for selfies (E), clubs let them in free, the police do not lose them so easily, and
// local businesses send sponsorship money at each new level.
//
// For other pieces (the phone's Instagram app reads the feed through this):
//   game.social.feed()            the posts, newest first: { id, kind ('clip' | 'photo' |
//                                 'town' | 'live' | 'news' | 'fan' | 'milestone'), user, text,
//                                 likes, views, comments: [{ user, text }], pic (a data URL or
//                                 null), hasReplay, mine, live, ago() }
//   game.social.post({ text, pic, user, kind })   a post (the player's own when no user)
//   game.social.open(post | id)   play a clip's replay (or show its picture)
//   game.social.on('post' | 'fame' | 'like' | 'news', fn)   game.social.off(name, fn)
//   game.social.fame              the level, 0 to 5;  .followers, .levelName
//   game.social.incident(kind, pos, { weight })   something wild happened here (for other pieces:
//                                 a heist's getaway, a stunt of the activities)
//
// Cost: the rolling record is 10 samples a second (about 0.01 ms each, under 0.002 ms a
// frame on average: web/test/social.mjs measures it); everything else runs on timers
// (twice a second) or when something happens. Nothing is allocated per frame. The
// handsets in townsfolk's hands are up to four small meshes in the guns' material (no new
// shader program); the news helicopter and the television screen are made while the game
// loads and drawn only when they are there.

import { POLICE_NAME, CITY_NAME } from '../../data/cities/index.js';
import * as THREE from 'three';
import { box, merge } from '../../core/geom.js';
import { gunMaterial } from '../gunmesh.js';
import { UPPER_CLIPS } from '../poses.js';
import { P as J } from '../figure.js';
import { Recorder, ClipViewer } from './replay.js';
import { News } from './news.js';
import { feedApp } from './feedapp.js';
import * as T from './text.js';
import { usd, rate } from '../prices.js';
import { voiceKey } from '../../audio/speech.js';

const MAX_POSTS = 50, KEEP_REPLAYS = 6, PIC_BUDGET = 260000;
const _v = new THREE.Vector3();
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// the poses: a phone held up to film, and a phone on a stick held out to talk to
const sin = Math.sin;
UPPER_CLIPS.film = (o, t, f) => {
    const s = sin(t * 1.7 + f.seed) * 0.02;
    o[J.RSP] = 1.05 + s; o[J.RE] = 1.5; o[J.RSR] = -0.15; o[J.RST] = -0.4;
    o[J.LSP] = 1.0 - s; o[J.LE] = 1.55; o[J.LSR] = -0.35; o[J.LST] = 0.3;
    o[J.HP] = 0.06; o[J.SP] = 0.04; o[J.RGRIP] = 0.8; o[J.LGRIP] = 0.5; o[J.BROW] = 0.4;
    o[J.MOUTH] = 0.1 + 0.25 * Math.max(0, sin(t * 6 + f.seed));
};
UPPER_CLIPS.stream = (o, t, f) => {
    const g = sin(t * 2.1 + f.seed);
    o[J.RSP] = 1.7 + g * 0.04; o[J.RE] = 0.15; o[J.RSR] = 0.22; o[J.RGRIP] = 1;
    o[J.LSP] = 0.4 + Math.max(0, g) * 0.5; o[J.LE] = 1.2 + g * 0.3; o[J.LSR] = 0.15;
    o[J.HP] = -0.12; o[J.HY] = -0.1 + g * 0.08; o[J.SP] = 0.02; o[J.SMILE] = 0.5;
    o[J.MOUTH] = 0.12 + 0.45 * Math.max(0, sin(t * 10 + f.seed) * sin(t * 1.9 + 1));
};

export function installSocial(game) {
    const S = new Social(game);
    game.social = S;
    game.systems.push(S);
    return S;
}

export class Social {
    constructor(game) {
        this.game = game;
        this.perfName = 'social';
        this.modal = true;                  // (the replay viewer poses the world inside game.js updateModal)
        this.posts = [];
        this.nextId = 1;
        this.followers = 0;
        this.peak = 0;                      // the highest fame level reached (sponsors come once a level)
        this.listeners = {};
        this.rec = new Recorder(game);
        this.viewer = new ClipViewer(game, this);
        this.filmers = [];                  // { p, until, at, kind } holding a phone up
        this.pending = [];                  // clips being filmed: made a few seconds after the moment
        this.lastKind = {};                 // when each kind of incident last made a clip (recorder time)
        this.lastClip = -1e9;
        this.timer = 0; this.townT = 40; this.fanT = 30; this.streamT = 50; this.chaseT = 0;
        this.streamer = null;
        this.air = 0; this.lastSpeed = 0;
        this.stats = { clips: 0, filmed: 0, incidents: 0, selfies: 0, sponsors: 0, recognised: 0, streams: 0 };
        this.makeHandsets();
        this.news = new News(game, this);
        this.hook();
    }

    // ------------------------------------------------------------------ the API
    feed() { return this.posts; }
    get fame() { return T.fameLevel(this.followers); }
    get levelName() { return T.FAME_LEVELS[this.fame].name; }
    get handle() { const R = this.game.roster, s = R && R.cur && R.cur.def ? R.cur.def.short || R.cur.def.name : 'player'; return `${String(s).toLowerCase().replace(/[^a-z]/g, '')}.mia`; }
    on(name, fn) { (this.listeners[name] || (this.listeners[name] = [])).push(fn); return fn; }
    off(name, fn) { const l = this.listeners[name]; if (l) { const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); } }
    emit(name, d) { const l = this.listeners[name]; if (l) for (const fn of l.slice()) { try { fn(d); } catch (e) { console.warn(e); } } }

    // A post. o: { text, pic, user, kind, likes, comments, clip, topic, live }
    post(o = {}) {
        const g = this.game, mine = !o.user;
        const id = this.nextId++;
        const kind = o.kind || (o.clip ? 'clip' : o.pic ? 'photo' : 'town');
        const seed = id * 97 + Math.floor(g.realTime * 10);
        const place = this.place();
        const target = o.likes ?? (mine ? 40 + this.followers * (0.04 + hash(seed) * 0.05) : 20 + hash(seed) * 400);
        const p = {
            id, kind, user: o.user || this.handle, text: String(o.text || ''), pic: o.pic || null,
            likes: 0, target: Math.round(target), views: 0, comments: o.comments || [], ckind: o.ckind || 'any',
            at: g.playTime, hour: g.hour, place, mine, topic: o.topic || '', clip: o.clip || null, live: !!o.live, seed,
            fol: o.followers || 0, folGiven: 0,
        };
        p.ago = () => ago(g.playTime - p.at);
        Object.defineProperty(p, 'hasReplay', { get: () => !!(p.clip && p.clip.rec), enumerable: false });
        if (!p.comments.length) p.comments = T.comments(p.ckind, 4 + Math.floor(hash(seed + 1) * 7), seed, { place, who: this.whoName() });
        this.posts.unshift(p);
        // (the record of older clips is let go: their picture stays)
        let kept = 0;
        for (const q of this.posts) if (q.clip && q.clip.rec && ++kept > KEEP_REPLAYS) q.clip.rec = null;
        if (this.posts.length > MAX_POSTS) this.posts.length = MAX_POSTS;
        if (mine) this.stats.posted = (this.stats.posted || 0) + 1;
        this.emit('post', p);
        this.changed(p);
        return p;
    }
    // play a clip (or show a post's picture) in the viewer
    open(which) {
        const p = typeof which === 'number' ? this.posts.find((x) => x.id === which) : which;
        if (!p) return false;
        const ph = this.game.phone;
        this.fromPhone = !!(ph && ph.isOpen);
        if (ph && ph.isOpen) ph.hide();
        return this.viewer.open(p);
    }
    onViewerClosed() {
        const ph = this.game.phone;
        if (this.fromPhone && ph && this.game.state === 'playing') { ph.show(); ph.openApp(this.appId || 'feed'); }
        this.fromPhone = false;
    }
    changed(p) { this.dirty = true; void p; }

    whoName() { const R = this.game.roster; return R && R.cur && R.cur.def ? R.cur.def.short || R.cur.def.name : 'them'; }
    place() { try { const P = this.game.playerPos(); return this.game.world.districtName(P.x, P.z) || CITY_NAME; } catch (e) { return CITY_NAME; } }

    // ------------------------------------------------------------------ hooks into the game
    hook() {
        const g = this.game;
        // a hard knock between the player's car and another
        const hit = g.onCarHit;
        g.onCarHit = (a, b, impact, vaN, vbN) => {
            const r = hit ? hit(a, b, impact, vaN, vbN) : undefined;
            const mine = g.vehicle;
            if (mine && (a === mine || b === mine) && impact > 9) this.incident('crash', mine.group.position, { weight: Math.min(2.5, impact / 12) });
            return r;
        };
        // explosions (grenades, petrol pumps, cars going up, gas bottles)
        const D = g.destruction;
        if (D && D.blast) {
            const blast = D.blast.bind(D);
            D.blast = (x, y, z, energy = 500, radius = 7, opts = {}) => {
                // (what the blast sets off on its way, the gunfire the police hear in it, is part of the explosion)
                const was = this.inBlast;
                this.inBlast = true;
                let r;
                try { r = blast(x, y, z, energy, radius, opts); } finally { this.inBlast = was; }
                if (energy >= 300 && !opts.quiet) this.incident('explosion', { x, y, z }, { weight: Math.min(3, 1 + energy / 900), radius });
                return r;
            };
        }
        const pol = g.police;
        if (pol) {
            const crime = pol.crime.bind(pol);
            pol.crime = (type, pos, ...rest) => {
                const r = crime(type, pos, ...rest);
                if ((type === 'shots' || type === 'shootped' || type === 'shootcop') && pos && !this.inBlast) this.incident('shootout', pos, { weight: type === 'shots' ? 1.2 : 1.8 });
                return r;
            };
        }
        const C = g.crimes;
        if (C) {
            const report = C.report.bind(C);
            C.report = (type, pos, o = {}) => {
                const e = report(type, pos, o);
                if ((type === 'assault' || (type === 'murder' && o.victim)) && pos) this.incident('fight', pos, { weight: type === 'murder' ? 1.4 : 1 });
                return e;
            };
            const F = C.fire;
            if (F && F.igniteCar) {
                const ign = F.igniteCar.bind(F);
                F.igniteCar = (car, ...rest) => {
                    const was = car && car.fire;
                    const r = ign(car, ...rest);
                    if (car && !was && car.fire && car.group) this.incident('carfire', car.group.position, { weight: 1.2 });
                    return r;
                };
            }
            const R = C.response;
            if (R && R.heliDown) {
                const down = R.heliDown.bind(R);
                R.heliDown = (game, h, mine) => { const was = h && h.dead; const r = down(game, h, mine); if (h && !was) this.incident('helidown', { x: h.x, y: h.y, z: h.z }, { weight: 3 }); return r; };
            }
            // a face everybody knows: at fame 4 and up a patrol car that is near knows it, whatever is worn
            if (R && R.recognise) {
                const rec = R.recognise.bind(R);
                R.recognise = (u, d) => rec(u, d) || (this.fame >= 4 && d < 55);
            }
        }
        // famous enough, the doorman lets you in
        const V = g.venues;
        if (V && V.feeDue) {
            const due = V.feeDue.bind(V);
            V.feeDue = (s) => {
                const d = due(s);
                if (d && this.fame >= 3) { if (!this.toldDoor || g.playTime - this.toldDoor > 60) { this.toldDoor = g.playTime; if (Math.hypot(s.x - g.player.pos.x, s.z - g.player.pos.z) < 25) g.ui.message('The doorman recognises you: "You are on the list. Go on in."', 3); } return false; }
                return d;
            };
        }
        // missions done are talked about
        const M = g.missions;
        if (M && M.on) M.on('done', (info) => { this.gain(250 + Math.round((info && info.money ? info.money : 0) / rate('reward', 40))); /* (round 31: missions pay 2026 dollars) */ this.post({ user: T.username(this.nextId * 3 + 7), text: T.fill(T.pick(['Something big just went down in {place}. Everyone is talking about {who}', 'Not saying who, but {who} was seen leaving {place} in a hurry 👀', 'The rumours about {who} are TRUE']), { place: this.place(), who: this.whoName() }), ckind: 'fan' }); });
        // the phone: the Feed app, or the Instagram app of the phone's own piece reading this feed
        const ph = g.phone;
        if (ph) {
            this.attachPhone();
            const onStart = g.onStart;
            g.onStart = (cont) => { if (onStart) onStart(cont); this.attachPhone(); };
        }
    }
    attachPhone() {
        const ph = this.game.phone;
        if (!ph) return;
        const ig = ph.apps.find((a) => a.id === 'instagram');
        if (ig) {
            ig.social = this;
            if (typeof ig.useSocial === 'function') { try { ig.useSocial(this); } catch (e) { console.warn(e); } }
            else if (!ig.socialFeed) {
                // the phone's Instagram shows this feed (clips, fame, the news, posted photos)
                const f = feedApp(this.game, ph, this);
                ig.socialFeed = true; ig.ownOpen = ig.open; ig.open = f.open;
            }
            this.appId = 'instagram';
            const i = ph.apps.findIndex((a) => a.id === 'feed');
            if (i >= 0) ph.apps.splice(i, 1);
            return;
        }
        if (!ph.apps.find((a) => a.id === 'feed')) ph.addApp(feedApp(this.game, ph, this));
        this.appId = 'feed';
    }

    // ------------------------------------------------------------------ incidents and the people who film them
    // Something wild happened at pos: people near it film it, the news may come.
    incident(kind, pos, o = {}) {
        const g = this.game, K = T.KINDS[kind];
        if (!K || !pos || g.state !== 'playing') return null;
        const now = this.rec.time, w = o.weight || K.weight;
        this.stats.incidents++;
        this.news.consider(kind, pos, w);
        if (this.streamer) this.streamReact(pos, kind);
        if (now - (this.lastKind[kind] ?? -1e9) < 12 || now - this.lastClip < 5) return null;
        // who films it: up to three people 6 to 50 m away who can see it and are on their feet
        const peds = g.peds, people = g.people;
        if (!peds || !people) return null;
        const minD = Math.max(6, (o.radius || 0) * 1.4);
        const cand = [];
        for (const p of peds.list) {
            if (p.mode === 'dead' || p.mode === 'down' || p.mode === 'stagger' || p.witness || p.mission || p.streamer || p.filming) continue;
            const d = Math.hypot(p.x - pos.x, p.z - pos.z);
            if (d < minD || d > 50) continue;
            cand.push({ p, d });
        }
        cand.sort((a, b) => a.d - b.d);
        const want = Math.min(this.hands.length - this.filmers.length, kind === 'fan' ? 1 : w > 1.8 ? 3 : w > 1.1 ? 2 : 1);
        const got = [];
        const C = g.world.colliders;
        for (const c of cand) {
            if (got.length >= want) break;
            // (a wall in the way: they did not see it)
            if (C && C.raycast && C.raycast(c.p.x, (c.p.y || 0) + 1.5, c.p.z, pos.x, (pos.y || 0) + 1, pos.z, 2.5) < 1) continue;
            got.push(c.p);
        }
        if (!got.length) return null;
        this.lastKind[kind] = now; this.lastClip = now;
        got.forEach((p, i) => this.film(p, pos, kind, i));
        const f = got[0];
        this.pending.push({ kind, at: { x: pos.x, y: pos.y || 0, z: pos.z }, tKey: now, due: now + (kind === 'chase' ? 3 : 3.8), filmer: f, from: { x: f.x, y: f.y || 0, z: f.z }, w, user: this.userOf(f) });
        return got;
    }
    userOf(p) { return p.social || (p.social = T.username(p.slot * 131 + Math.floor(hash(p.slot + p.look.height * 100) * 9973))); }

    // A townsperson stops, turns to it and holds a phone up.
    film(p, pos, kind, i) {
        const g = this.game, people = g.people, secs = 7 + hash(p.slot + this.rec.time) * 4;
        const hand = this.hands.find((h) => !h.p);
        if (!hand) return;
        hand.p = p;
        p.mode = 'idle'; p.idle = secs; p.cross = null; p.wave = 0; p.vx = 0; p.vz = 0;
        p.yaw = Math.atan2(pos.x - p.x, pos.z - p.z);
        p.filming = true;
        people.gesture(p, 'film', secs);
        people.carry(p, hand.mesh);
        this.filmers.push({ p, hand, until: this.rec.time + secs, at: { x: pos.x, z: pos.z } });
        this.stats.filmed++;
        if (i === 0) this.say(p, T.pick(T.FILM_LINES[kind] || T.FILM_LINES.crash), kind === 'explosion' || kind === 'shootout' || kind === 'helidown' ? 'scared' : 'joking', 0.5);
    }
    // a vehicle coming fast at someone
    danger(p) {
        for (const v of this.game.vehicles) {
            const sp = v.speed;
            if (!(sp > 6)) continue;
            const c = v.group.position, dx = p.x - c.x, dz = p.z - c.z;
            if (dx * dx + dz * dz > 400) continue;
            // (coming at them, as the pavement walker judges it: peds.js step)
            const vx = v.vel.x / sp, vz = v.vel.z / sp, ahead = dx * vx + dz * vz, lat = Math.abs(-dx * vz + dz * vx);
            if (ahead > -2 && ahead < sp * 1.6 && lat < 3.2) return true;
        }
        return false;
    }
    stopFilming(f) {
        const p = f.p, people = this.game.people;
        p.filming = false;
        if (people) { people.carry(p, null); if (p.mode === 'idle') people.gesture(p, 'film', 0.01); }
        f.hand.p = null; f.hand.mesh.visible = false;
    }
    say(p, text, emo = 'joking', delay = 0.3) {
        const A = this.game.audio, sp = A && A.ok ? A.speech : null;
        if (!sp || !p || !text) return null;
        try { return sp.say(text, { kind: 'ped', who: voiceKey(p), female: !!(p.look && p.look.female), pitch: p.look && p.look.voice, at: { x: p.x, y: p.y || 0, z: p.z }, actor: p, delay, emo }); } catch (e) { return null; }
    }

    // A clip is made from the rolling record a few seconds after the moment.
    makeClip(c) {
        const rec = this.rec.snapshot();
        if (!rec) return null;
        const K = T.KINDS[c.kind], g = this.game;
        const place = this.place();
        const seed = this.nextId * 53 + Math.floor(c.tKey * 10);
        const r = T.rng(seed);
        const viral = (0.85 + r() * 0.5) * (c.w / K.weight) * (1 + this.fame * 0.35);
        const likes = Math.round(K.base * 9 * viral);
        const fol = Math.round(K.base * (0.9 + r() * 0.4) * Math.max(0.6, c.w / K.weight));
        const p = this.post({
            user: c.user, kind: 'clip', ckind: c.kind, likes, followers: fol,
            text: T.fill(T.pick(T.CAPTIONS[c.kind] || T.CAPTIONS.crash, r), { place, who: this.whoName() }),
            clip: { rec, kind: c.kind, at: c.at, tKey: c.tKey, filmer: c.filmer, from: c.from },
            comments: T.comments(c.kind, 8 + Math.floor(r() * 6), seed, { place, who: this.whoName() }),
        });
        this.stats.clips++;
        if (g.ui && g.ui.toast && c.kind !== 'fan') g.ui.toast(`*@${c.user}* posted a clip of you: ${p.text.length > 48 ? `${p.text.slice(0, 46)}...` : p.text}`, { kind: 'info', icon: 'info', key: 'social', secs: 4 });
        return p;
    }

    // ------------------------------------------------------------------ followers and fame
    gain(n) {
        if (!(n > 0)) return;
        const before = this.fame;
        this.followers += n;
        const now = this.fame;
        if (now > before) this.levelUp(now);
    }
    levelUp(level) {
        const g = this.game;
        this.emit('fame', { level, name: T.FAME_LEVELS[level].name, followers: this.followers });
        if (g.ui) g.ui.toast(`Fame: *${T.FAME_LEVELS[level].name}* (${T.big(this.followers)} followers)`, { kind: 'good', icon: 'info', key: 'fame', secs: 5 });
        this.post({ text: T.fill(T.pick(T.MILESTONE_LINES), { n: T.big(T.FAME_LEVELS[level].followers) }), kind: 'milestone', ckind: 'fan', likes: Math.round(this.followers * 0.3) });
        if (level > this.peak) {
            this.peak = level;
            // a local business wants in
            const money = usd('reward', [0, 500, 2000, 6000, 15000, 40000][level] || 0);      // (round 31: 2026 dollars, prices.js)
            if (money) {
                const brand = T.SPONSORS[(level * 3 + Math.floor(hash(this.followers) * 8)) % T.SPONSORS.length];
                g.money += money;
                this.stats.sponsors++;
                const text = T.fill(T.pick(T.SPONSOR_LINES), { who: this.whoName(), brand, n: money.toLocaleString('en-US') });
                if (g.phone) g.phone.notify({ from: brand, text, kind: 'sponsor' }); else if (g.ui) g.ui.toast(text, { key: 'sponsor' });
            }
        }
    }

    // ------------------------------------------------------------------ every frame
    update(dt, game) {
        const g = game;
        if (g.state === 'modal') { if (this.viewer.active) this.viewer.pose(dt); return; }
        if (g.state !== 'playing') return;
        this.rec.update(dt);
        this.watchDriving(dt);
        // the people holding a phone up keep facing it, and stop when their time is up or they are disturbed
        for (let i = this.filmers.length - 1; i >= 0; i--) {
            const f = this.filmers[i], p = f.p;
            // (startled by the noise, they run a step, then film again: unless a car is still coming at them)
            if (p.mode === 'flee' && this.rec.time < f.until - 1 && !this.danger(p)) { p.mode = 'idle'; p.idle = f.until - this.rec.time; p.vx = 0; p.vz = 0; p.wave = 0; p.yaw = Math.atan2(f.at.x - p.x, f.at.z - p.z); g.people.gesture(p, 'film', p.idle); }
            // (a filmer who became a witness of a crime phones the police instead: crime/crimes.js has them)
            const gone = !g.peds.list.includes(p) || p.mode !== 'idle' || this.rec.time > f.until || !!p.witness || !!p.calling;
            if (gone) { this.lastStop = { mode: p.mode, gone: !g.peds.list.includes(p), late: this.rec.time > f.until, danger: this.danger(p), left: Math.round((f.until - this.rec.time) * 10) / 10 }; this.stopFilming(f); this.filmers.splice(i, 1); continue; }
            f.hand.mesh.visible = !!this.game.people.carry(p, f.hand.mesh);
            // (another system's gesture, a shout or a shove, does not end the filming: back to it, facing the scene)
            p.yaw = Math.atan2(f.at.x - p.x, f.at.z - p.z);
            if (g.people.gestureOf(p) !== 'film' && f.until - this.rec.time > 0.3) g.people.gesture(p, 'film', f.until - this.rec.time);
        }
        for (let i = this.pending.length - 1; i >= 0; i--) if (this.rec.time >= this.pending[i].due) { const c = this.pending.splice(i, 1)[0]; this.makeClip(c); }
        this.timer += dt;
        if (this.timer >= 0.5) { this.tick(this.timer); this.timer = 0; }
        this.news.update(dt);
        if (this.streamer) this.streamFrame(dt);
        if (this.fan) this.fanOffer();
    }

    // a hard stop against something, a jump: what the player's own driving does
    watchDriving(dt) {
        const g = this.game, v = g.mode === 'drive' ? g.vehicle : null;
        if (!v || !v.vel) { this.air = 0; this.lastSpeed = 0; return; }
        const sp = Math.hypot(v.vel.x, v.vel.z);
        if (this.lastSpeed > 14 && this.lastSpeed - sp > 9 && dt < 0.12) this.incident('crash', v.group.position, { weight: Math.min(2.5, (this.lastSpeed - sp) / 9) });
        this.lastSpeed = sp;
        const airborne = typeof v.groundedCount === 'number' ? v.groundedCount === 0 : false;
        if (airborne) { this.air += dt; this.airSpeed = Math.max(this.airSpeed || 0, sp); } else {
            if (this.air > 1.0 && (this.airSpeed || 0) > 12) this.incident('stunt', v.group.position, { weight: Math.min(2.5, this.air) });
            this.air = 0; this.airSpeed = 0;
        }
        // a police chase going past people
        this.chaseT -= dt;
        if (this.chaseT <= 0) {
            this.chaseT = 0.5;
            const pol = g.police;
            if (pol && pol.wanted >= 2 && sp > 14) {
                const P = v.group.position;
                let near = false;
                for (const u of pol.units) { const c = u.car.group.position; if ((c.x - P.x) ** 2 + (c.z - P.z) ** 2 < 70 * 70) { near = true; break; } }
                if (near) this.incident('chase', P, { weight: 1 + pol.wanted * 0.2 });
            }
        }
    }

    // twice a second: likes climb, followers come, the town posts, fans, streamers
    tick(dt) {
        const g = this.game;
        for (const p of this.posts) {
            if (p.likes >= p.target) continue;
            // most of the likes come in the first two minutes
            const k = Math.min(1, dt * 0.035);
            const before = p.likes;
            p.likes = Math.min(p.target, p.likes + Math.max(1, (p.target - p.likes) * k));
            p.views = Math.round(p.likes * (7 + (p.seed % 5)));
            if (p.fol) { const want = Math.round(p.fol * p.likes / p.target); if (want > p.folGiven) { this.gain(want - p.folGiven); p.folGiven = want; } }
            if (Math.floor(p.likes / 50) !== Math.floor(before / 50)) this.emit('like', p);
        }
        // the townsfolk's own posts
        this.townT -= dt;
        if (this.townT <= 0) { this.townT = 25 + hash(g.realTime) * 30; this.townPost(); }
        // fans
        this.fanT -= dt;
        if (this.fanT <= 0) { this.fanT = 18 + hash(g.realTime * 1.3) * 22; if (this.fame >= 2) this.fanMoment(); }
        if (this.fan) this.fanTick();
        // a livestreamer now and then
        this.streamT -= dt;
        if (this.streamT <= 0) { this.streamT = 70 + hash(g.realTime * 0.7) * 70; if (!this.streamer) this.startStream(); }
        // the police know the famous: harder to lose
        const pol = g.police;
        if (pol && pol.wanted > 0 && this.fame >= 4 && !pol.seen && pol.seenTimer > 0) pol.seenTimer = Math.max(0, pol.seenTimer - dt * 0.35);
        if (this.dirty) { this.dirty = false; this.emit('changed', null); }
    }

    townPost() {
        const g = this.game, place = this.place(), h = g.hour;
        const wx = g.world.weather || {};
        let topic = T.TOWN_TOPICS[Math.floor(hash(g.realTime * 3.1) * T.TOWN_TOPICS.length)];
        if (topic === 'night' && h > 6 && h < 19) topic = 'events';
        let list;
        if (topic === 'weather') {
            const sky = (wx.lightning || 0) > 0.2 || (wx.storm || 0) > 0.3 ? 'storm' : (wx.rain || 0) > 0.25 ? 'rain' : (wx.fog || 0) > 0.4 ? 'fog' : (wx.overcast || 0) > 0.5 ? 'cloud' : 'clear';
            list = T.TOWN.weather[sky];
        } else list = T.TOWN[topic];
        const seed = this.nextId * 17 + Math.floor(g.realTime);
        this.post({ user: T.username(seed), text: T.fill(T.pick(list, T.rng(seed)), { place, time: T.timeWord(h) }), kind: 'town', topic, likes: 10 + Math.round(hash(seed) * 300) });
    }

    // ------------------------------------------------------------------ fans (fame 2 and up)
    fanMoment() {
        const g = this.game, peds = g.peds, P = g.player.pos;
        if (g.mode !== 'foot' || (g.police && g.police.wanted > 0) || this.fan) return;
        let best = null, bd = 18 * 18;
        for (const p of peds.list) {
            if (p.mode !== 'walk' && p.mode !== 'idle') continue;
            if (p.filming || p.streamer || p.witness || p.mission) continue;
            const d = (p.x - P.x) ** 2 + (p.z - P.z) ** 2;
            if (d < bd && d > 9) { bd = d; best = p; }
        }
        if (!best) return;
        this.stats.recognised++;
        // at fame 3 and up they come over for a selfie; otherwise they film from where they are
        if (this.fame >= 3 && hash(g.realTime) < 0.7) {
            this.fan = { p: best, t: 0, asked: false };
            best.filming = true;
            this.say(best, T.pick(T.FAN_LINES), 'joking', 0.2);
        } else {
            const hand = this.hands.find((h) => !h.p);
            if (hand) {
                this.lastKind.fan = -1e9;
                this.incidentFan(best);
            }
        }
    }
    incidentFan(p) {
        const P = this.game.player.pos, now = this.rec.time;
        if (now - (this.lastKind.fan ?? -1e9) < 30) return;
        this.lastKind.fan = now;
        this.film(p, P, 'fan', 0);
        this.pending.push({ kind: 'fan', at: { x: P.x, y: P.y, z: P.z }, tKey: now, due: now + 3, filmer: p, from: { x: p.x, y: p.y || 0, z: p.z }, w: 0.6, user: this.userOf(p) });
    }
    fanTick() {
        const g = this.game, f = this.fan, p = f.p, P = g.player.pos;
        f.t += 0.5;
        if (!g.peds.list.includes(p) || p.mode === 'dead' || p.mode === 'down' || p.mode === 'flee' || f.t > 25 || g.mode !== 'foot') { this.endFan(); return; }
        const d = Math.hypot(p.x - P.x, p.z - P.z);
        // walk over (one step of the pavement walker each tick would be odd: a short glide at walking pace)
        p.mode = 'idle'; p.idle = 3; p.yaw = Math.atan2(P.x - p.x, P.z - p.z);
        if (d > 2.2) { const k = Math.min(1, 0.7 / d); p.x += (P.x - p.x) * k; p.z += (P.z - p.z) * k; p.cur = 1.4; }
        else { p.cur = 0; if (!f.asked) { f.asked = true; if (g.people) g.people.gesture(p, 'wave', 1.5); } }
    }
    // (the prompt is offered every frame while the fan stands there: crimes.offer)
    fanOffer() {
        const f = this.fan, g = this.game;
        if (!f || !f.asked || !g.crimes) return;
        const p = f.p, P = g.player.pos;
        if (Math.hypot(p.x - P.x, p.z - P.z) > 3.5) return;
        g.crimes.offer({ text: 'E: take a selfie with the fan', e: () => this.selfie(), pri: 1 });
    }
    selfie() {
        const g = this.game, f = this.fan;
        if (!f) return;
        const p = f.p;
        this.stats.selfies++;
        if (g.people) { g.people.gesture(p, 'film', 2.2); g.people.playerAnim.playUpperBody('wave', 1.2); }
        this.say(p, T.pick(T.SELFIE_THANKS), 'joking', 0.8);
        this.gain(40 + this.fame * 30);
        this.post({ user: this.userOf(p), kind: 'fan', ckind: 'fan', text: T.fill(T.pick(T.CAPTIONS.fan), { place: this.place(), who: this.whoName() }), likes: 200 + Math.round(this.followers * 0.05) });
        if (g.ui) g.ui.message('Selfie taken: the fan posts it', 2.5);
        this.endFan();
    }
    endFan() { const f = this.fan; if (f) { f.p.filming = false; if (f.p.mode === 'idle') f.p.idle = 1.5; } this.fan = null; }

    // ------------------------------------------------------------------ livestreamers
    startStream() {
        const g = this.game, peds = g.peds, P = g.player.pos;
        if (!peds || g.mode === 'drive' && g.vehicle && Math.hypot(g.vehicle.vel.x, g.vehicle.vel.z) > 20) return;
        let best = null;
        for (const p of peds.list) {
            if (p.mode !== 'walk' || p.filming || p.witness || p.mission) continue;
            const d = Math.hypot(p.x - P.x, p.z - P.z);
            if (d > 15 && d < 55) { best = p; break; }
        }
        if (!best) return;
        const hand = this.stick;
        const name = T.STREAMER_NAMES[(this.stats.streams + Math.floor(hash(g.realTime) * 12)) % T.STREAMER_NAMES.length];
        best.streamer = true; best.mode = 'idle'; best.idle = 200; best.social = name;
        const s = this.streamer = { p: best, t: 0, dur: 90 + hash(g.realTime * 2) * 60, lineT: 3, viewers: 40 + Math.floor(hash(g.realTime * 5) * 900), user: name };
        if (g.people) { g.people.gesture(best, 'stream', 200); g.people.carry(best, hand); }
        s.post = this.post({ user: name, kind: 'live', live: true, ckind: 'any', text: T.fill(T.pick(T.LIVE_TITLES), { place: this.place() }), likes: s.viewers });
        this.stats.streams++;
    }
    streamFrame(dt) {
        const g = this.game, s = this.streamer, p = s.p, P = g.player.pos;
        s.t += dt;
        const ok = g.peds.list.includes(p) && p.mode === 'idle' && s.t < s.dur;
        if (!ok) { this.endStream(); return; }
        this.stick.visible = !!(g.people && g.people.carry(p, this.stick));
        s.lineT -= dt;
        const d = Math.hypot(p.x - P.x, p.z - P.z);
        if (s.lineT <= 0 && d < 28) {
            s.lineT = 7 + hash(s.t) * 5;
            const near = d < 9 && this.fame >= 1;
            if (near) p.yaw = Math.atan2(P.x - p.x, P.z - p.z);
            this.say(p, T.fill(T.pick(near ? T.STREAM_LINES.near : T.STREAM_LINES.idle), { place: this.place() }), 'joking', 0.1);
        }
        if (s.post) { s.post.likes = Math.max(s.post.likes, s.viewers + Math.floor(s.t * 3)); s.post.target = Math.max(s.post.target, s.post.likes); }
    }
    // something happens near a streamer: they react live, and their view is a clip
    streamReact(pos, kind) {
        const s = this.streamer, p = s.p, now = this.rec.time;
        if (Math.hypot(p.x - pos.x, p.z - pos.z) > 45 || now - (s.reactT ?? -1e9) < 10) return;
        s.reactT = now;
        p.yaw = Math.atan2(pos.x - p.x, pos.z - p.z);
        this.say(p, T.pick(T.STREAM_LINES.react), 'shout', 0.2);
        s.viewers = Math.round(s.viewers * 1.8 + 300);
        if (s.post) { s.post.text = `${s.post.text.replace(/ · .*$/, '')} · chat is going crazy`; s.post.comments.unshift({ user: T.username(now * 10), text: 'CLIP IT CLIP IT' }); }
        this.pending.push({ kind: kind === 'fan' ? 'chase' : kind, at: { x: pos.x, y: pos.y || 0, z: pos.z }, tKey: now, due: now + 3.5, filmer: p, from: { x: p.x, y: p.y || 0, z: p.z }, w: 1.5, user: s.user });
    }
    endStream() {
        const s = this.streamer, g = this.game;
        if (!s) return;
        s.p.streamer = false;
        if (g.people) { g.people.carry(s.p, null); if (s.p.mode === 'idle') g.people.gesture(s.p, 'stream', 0.01); }
        if (s.p.mode === 'idle') s.p.idle = 1;
        this.stick.visible = false;
        if (s.post) { s.post.live = false; s.post.text = `${s.post.text.replace(/ · .*$/, '')} (was live)`; }
        this.streamer = null;
    }

    // ------------------------------------------------------------------ the handsets
    makeHandsets() {
        const body = [0, 0.7, 0.1, 0], glow = [0, 0.4, 0, 1];
        // (in the hand's frame, as the phone's own handset: phone.js makeMesh)
        const geo = merge([box(0.078, 0.16, 0.014, 0x1b1c22, 0, 0.06, 0.05, body), box(0.068, 0.142, 0.003, 0x9fe6ff, 0, 0.061, 0.0585, glow)]);
        this.hands = [];
        for (let i = 0; i < 4; i++) {
            const m = new THREE.Mesh(geo, gunMaterial());
            m.name = 'social:handset'; m.visible = false; m.frustumCulled = false;
            this.game.scene.add(m);
            this.hands.push({ mesh: m, p: null });
        }
        // a phone on a stick, held out
        const sgeo = merge([box(0.022, 0.022, 0.75, 0x2a2a2e, 0, 0.04, 0.36, body), box(0.16, 0.078, 0.014, 0x1b1c22, 0, 0.06, 0.74, body), box(0.142, 0.068, 0.003, 0x9fe6ff, 0, 0.06, 0.732, glow)]);
        this.stick = new THREE.Mesh(sgeo, gunMaterial());
        this.stick.name = 'social:stick'; this.stick.visible = false; this.stick.frustumCulled = false;
        this.game.scene.add(this.stick);
    }

    // ------------------------------------------------------------------ saved
    serialize() {
        let budget = PIC_BUDGET;
        const posts = [];
        for (const p of this.posts) {
            let pic = p.pic && typeof p.pic === 'string' ? p.pic : null;
            if (pic) { if (pic.length > budget) pic = null; else budget -= pic.length; }
            posts.push({ id: p.id, kind: p.kind, user: p.user, text: p.text, likes: Math.round(p.likes), target: p.target, views: p.views, at: Math.round(p.at), hour: Math.round(p.hour * 10) / 10, place: p.place, mine: p.mine, topic: p.topic, ckind: p.ckind, seed: p.seed, pic, fol: p.fol, folGiven: p.folGiven, comments: p.comments.slice(0, 8) });
        }
        return { v: 1, followers: Math.round(this.followers), peak: this.peak, nextId: this.nextId, posts, news: this.news.serialize() };
    }
    load(d) {
        this.reset();
        if (!d || typeof d !== 'object') return;
        const g = this.game;
        this.followers = Math.max(0, Number(d.followers) || 0);
        this.peak = Math.max(0, Math.min(5, d.peak | 0));
        this.nextId = Math.max(1, d.nextId | 0);
        if (Array.isArray(d.posts)) for (const q of d.posts.slice(0, MAX_POSTS)) {
            if (!q || typeof q !== 'object' || typeof q.text !== 'string') continue;
            const p = {
                id: q.id | 0 || this.nextId++, kind: String(q.kind || 'town'), user: String(q.user || 'someone'), text: q.text.slice(0, 300), pic: typeof q.pic === 'string' && q.pic.startsWith('data:image/') ? q.pic : null,
                likes: Number(q.likes) || 0, target: Number(q.target) || Number(q.likes) || 0, views: Number(q.views) || 0, at: Number(q.at) || 0, hour: Number(q.hour) || 12, place: String(q.place || ''), mine: !!q.mine, topic: String(q.topic || ''), ckind: String(q.ckind || 'any'), seed: q.seed | 0,
                comments: Array.isArray(q.comments) ? q.comments.filter((c) => c && typeof c.text === 'string').map((c) => ({ user: String(c.user || 'someone'), text: c.text.slice(0, 200) })) : [], clip: null, live: false, fol: Number(q.fol) || 0, folGiven: Number(q.folGiven) || 0,
            };
            p.ago = () => ago(g.playTime - p.at);
            Object.defineProperty(p, 'hasReplay', { get: () => false, enumerable: false });
            this.posts.push(p);
        }
        this.news.load(d.news);
    }
    reset() {
        for (const f of this.filmers) this.stopFilming(f);
        this.filmers.length = 0; this.pending.length = 0;
        if (this.streamer) this.endStream();
        this.endFan();
        this.posts = []; this.followers = 0; this.peak = 0; this.nextId = 1; this.lastKind = {}; this.lastClip = -1e9;
        this.rec.clear();
        this.news.reset();
    }
}

const ago = (s) => (s < 60 ? 'now' : s < 3600 ? `${Math.floor(s / 60)}m` : `${Math.floor(s / 3600)}h`);
void _v;
