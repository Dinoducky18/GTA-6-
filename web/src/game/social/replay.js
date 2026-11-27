// The rolling record and the clip viewer.
//
// Recorder: ten times a second the last twelve seconds are written into one preallocated
// ring of numbers: the camera, the player (where, which way, on foot or driving which car),
// the eight nearest vehicles (where and how turned) and the sixteen nearest townsfolk
// (where, which way, how far down, how fast, what they are doing). No video is captured
// and nothing is allocated in play: a sample is a few hundred numbers copied, about
// 0.01 ms (measured by web/test/social.mjs and stutter.mjs).
//
// A clip is a copy of the ring at the moment it is made (about 90 KB), with who filmed it
// from where. The viewer plays a clip back in the game's own renderer while the game is
// held (state 'modal'): every frame the vehicles' visuals, the townsfolk and the player are
// put where the record says (interpolated between samples), the camera stands at a phone's
// height beside the filmer and follows what happened with a hand's shake, and an HTML
// phone frame over the picture shows the filmer's name, the caption, the likes climbing
// and the comments. On closing, everything is put back where it was. A clip whose record
// is gone (one from a saved game) shows its still picture instead.
//
// Not replayed: the cars of the traffic that never woke up (they stand where they are),
// fire and smoke, debris, the sound.

import * as THREE from 'three';
import { big } from './text.js';

export const HZ = 10, SECS = 12, N = HZ * SECS, NV = 8, NP = 16;
const H = 15, VS = 8, PS = 7;                 // header numbers, numbers per vehicle, per person
export const STRIDE = H + NV * VS + NP * PS;
const MODES = ['walk', 'flee', 'down', 'dead', 'idle', 'stagger', 'cross', 'wait', 'return'];
const MODE_OF = Object.fromEntries(MODES.map((m, i) => [m, i]));
// the kinds of clip that are about a place (the camera holds on it) rather than the player
const PLACE_KINDS = { explosion: 1, carfire: 1, helidown: 1, shootout: 1, fight: 1 };
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _t = new THREE.Vector3(), _e = new THREE.Vector3();

export class Recorder {
    constructor(game) {
        this.game = game;
        this.buf = new Float32Array(N * STRIDE);
        this.vref = new Array(N * NV).fill(null);
        this.pref = new Array(N * NP).fill(null);
        this.car = new Array(N).fill(null);       // the vehicle the player drove in each sample
        this.head = 0;                            // the next sample to write
        this.n = 0;                               // how many samples are held
        this.acc = 0;
        this.time = 0;                            // seconds of play recorded
        this.cost = { ms: 0, max: 0, n: 0 };
        // (the nearest few, without sorting the lists: fixed arrays filled by insertion)
        this.bestV = new Array(NV).fill(null); this.bestVd = new Float64Array(NV);
        this.bestP = new Array(NP).fill(null); this.bestPd = new Float64Array(NP);
    }
    clear() { this.n = 0; this.head = 0; this.acc = 0; this.vref.fill(null); this.pref.fill(null); this.car.fill(null); }

    update(dt) {
        this.time += dt;
        this.acc += dt;
        if (this.acc < 1 / HZ) return;
        this.acc -= 1 / HZ;
        if (this.acc > 1 / HZ) this.acc = 0;
        const t0 = performance.now();
        this.sample();
        const ms = performance.now() - t0;
        const c = this.cost;
        c.ms = c.n ? c.ms * 0.95 + ms * 0.05 : ms; c.n++;
        if (ms > c.max) c.max = ms;
    }

    sample() {
        const g = this.game, b = this.buf, i = this.head, o = i * STRIDE;
        const cam = g.camera, P = g.playerPos();
        b[o] = this.time;
        b[o + 1] = cam.position.x; b[o + 2] = cam.position.y; b[o + 3] = cam.position.z;
        b[o + 4] = cam.quaternion.x; b[o + 5] = cam.quaternion.y; b[o + 6] = cam.quaternion.z; b[o + 7] = cam.quaternion.w;
        const pl = g.player;
        b[o + 8] = pl.pos.x; b[o + 9] = pl.pos.y; b[o + 10] = pl.pos.z; b[o + 11] = pl.yaw || 0;
        const driving = g.mode === 'drive' && g.vehicle;
        b[o + 12] = driving ? 1 : 0;
        this.car[i] = driving ? g.vehicle : null;
        // the nearest vehicles (the player's own always among them)
        const bv = this.bestV, bvd = this.bestVd;
        let nv = 0;
        for (const v of g.vehicles) {
            if (!v || !v.group) continue;
            const p = v.group.position, d = v === g.vehicle ? -1 : (p.x - P.x) ** 2 + (p.z - P.z) ** 2;
            if (d > 90 * 90) continue;
            nv = insert(bv, bvd, nv, NV, v, d);
        }
        b[o + 13] = nv;
        for (let k = 0; k < NV; k++) {
            const v = k < nv ? bv[k] : null, q = o + H + k * VS;
            this.vref[i * NV + k] = v;
            if (!v) continue;
            const gp = v.group.position, gq = v.group.quaternion;
            b[q] = gp.x; b[q + 1] = gp.y; b[q + 2] = gp.z; b[q + 3] = gq.x; b[q + 4] = gq.y; b[q + 5] = gq.z; b[q + 6] = gq.w;
        }
        // the nearest townsfolk
        const bp = this.bestP, bpd = this.bestPd, peds = g.peds;
        let np = 0;
        if (peds) for (const p of peds.list) {
            const d = (p.x - P.x) ** 2 + (p.z - P.z) ** 2;
            if (d > 60 * 60) continue;
            np = insert(bp, bpd, np, NP, p, d);
        }
        b[o + 14] = np;
        for (let k = 0; k < NP; k++) {
            const p = k < np ? bp[k] : null, q = o + H + NV * VS + k * PS;
            this.pref[i * NP + k] = p;
            if (!p) continue;
            b[q] = p.x; b[q + 1] = p.y; b[q + 2] = p.z; b[q + 3] = p.yaw; b[q + 4] = p.down || 0; b[q + 5] = p.cur || 0; b[q + 6] = MODE_OF[p.mode] ?? 0;
        }
        for (let k = 0; k < NV; k++) bv[k] = null;
        for (let k = 0; k < NP; k++) bp[k] = null;
        this.head = (i + 1) % N;
        if (this.n < N) this.n++;
    }

    // A copy of what is held, oldest first: a clip's record.
    snapshot() {
        const n = this.n;
        if (n < 4) return null;
        const frames = new Float32Array(n * STRIDE), vref = new Array(n * NV), pref = new Array(n * NP), car = new Array(n);
        const first = (this.head - n + N) % N;
        for (let j = 0; j < n; j++) {
            const i = (first + j) % N;
            frames.set(this.buf.subarray(i * STRIDE, (i + 1) * STRIDE), j * STRIDE);
            for (let k = 0; k < NV; k++) vref[j * NV + k] = this.vref[i * NV + k];
            for (let k = 0; k < NP; k++) pref[j * NP + k] = this.pref[i * NP + k];
            car[j] = this.car[i];
        }
        return { frames, vref, pref, car, n, t0: frames[0], t1: frames[(n - 1) * STRIDE] };
    }
}

// keep the k nearest in a fixed list (sorted by distance)
function insert(list, dist, n, max, item, d) {
    if (n === max && d >= dist[max - 1]) return n;
    let j = n < max ? n : max - 1;
    while (j > 0 && dist[j - 1] > d) { list[j] = list[j - 1]; dist[j] = dist[j - 1]; j--; }
    list[j] = item; dist[j] = d;
    return n < max ? n + 1 : n;
}

// ---------------------------------------------------------------------- the viewer
const CSS = `
#sclip{position:fixed;inset:0;z-index:60;pointer-events:auto;font-family:inherit;color:#fff}
#sclip.hidden{display:none}
#sclip .sc-frame{position:absolute;left:50%;top:50%;height:min(92vh,1100px);aspect-ratio:9/16;transform:translate(-50%,-50%);border-radius:30px;border:9px solid #0d0f14;box-shadow:0 0 0 100vmax rgba(5,10,24,.9),0 0 0 11px #2a2f3a;overflow:hidden}
#sclip .sc-frame img.sc-still{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:none}
#sclip .sc-frame.still img.sc-still{display:block}
#sclip .sc-top{position:absolute;left:0;right:0;top:0;padding:16px 14px 26px;background:linear-gradient(rgba(0,0,0,.55),transparent);display:flex;align-items:center;gap:8px;font-size:13px}
#sclip .sc-av{width:28px;height:28px;border-radius:50%;background:linear-gradient(135deg,#00abeb,#ffc837);flex:none;border:2px solid #fff}
#sclip .sc-user{font-weight:700}
#sclip .sc-when{opacity:.75;margin-left:auto;font-size:11px}
#sclip .sc-live{background:#e8283c;border-radius:4px;padding:1px 6px;font-weight:800;font-size:11px;display:none}
#sclip .sc-frame.live .sc-live{display:inline-block}
#sclip .sc-bottom{position:absolute;left:0;right:0;bottom:0;padding:40px 14px 14px;background:linear-gradient(transparent,rgba(0,0,0,.7));font-size:13px}
#sclip .sc-cap{font-weight:600;margin-bottom:6px;line-height:1.3}
#sclip .sc-likes{font-weight:800;color:#ff5a7a;margin-bottom:6px}
#sclip .sc-likes span{color:#fff;font-weight:600;opacity:.8;margin-left:8px}
#sclip .sc-com{font-size:12px;line-height:1.35;max-height:5.6em;overflow:hidden}
#sclip .sc-com div{opacity:.95;animation:scin .4s}
#sclip .sc-com b{margin-right:5px}
#sclip .sc-bar{position:absolute;left:12px;right:12px;bottom:6px;height:3px;background:rgba(255,255,255,.25);border-radius:2px}
#sclip .sc-bar i{display:block;height:100%;width:0;background:#fff;border-radius:2px}
#sclip .sc-note{position:absolute;left:12px;right:12px;top:56px;font-size:11px;background:rgba(0,0,0,.45);border-radius:6px;padding:4px 8px;display:none}
#sclip .sc-frame.still .sc-note{display:block}
#sclip .sc-help{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);font-size:12px;opacity:.75;white-space:nowrap}
#sclip .sc-paused{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:40px;opacity:.85;display:none}
#sclip.paused .sc-paused{display:block}
@keyframes scin{from{opacity:0;transform:translateY(6px)}to{opacity:.95}}
`;

export class ClipViewer {
    constructor(game, social) {
        this.game = game;
        this.social = social;
        this.active = false;
        this.clip = null;
        this.t = 0;
        this.paused = false;
        this.saved = null;
        this.build();
    }
    build() {
        const st = document.createElement('style');
        st.textContent = CSS;
        document.head.appendChild(st);
        const root = this.root = document.createElement('div');
        root.id = 'sclip'; root.className = 'hidden';
        root.innerHTML = '<div class="sc-frame"><img class="sc-still" alt=""><div class="sc-top"><span class="sc-av"></span><span class="sc-user"></span><span class="sc-live">LIVE</span><span class="sc-when"></span></div><div class="sc-note">Still picture: the replay of this clip was not kept (clips from a saved game keep their picture only)</div><div class="sc-paused">||</div><div class="sc-bottom"><div class="sc-cap"></div><div class="sc-likes"></div><div class="sc-com"></div></div><div class="sc-bar"><i></i></div></div><div class="sc-help">Space: pause &middot; Left / Right: seek &middot; R: from the start &middot; Backspace or Esc: back</div>';
        document.body.appendChild(root);
        const q = (s) => root.querySelector(s);
        this.e = { frame: q('.sc-frame'), still: q('.sc-still'), user: q('.sc-user'), when: q('.sc-when'), cap: q('.sc-cap'), likes: q('.sc-likes'), com: q('.sc-com'), bar: q('.sc-bar i') };
        window.addEventListener('keydown', (e) => {
            // (the key that opened it, still going round its listeners, is not a key for the viewer)
            if (!this.active || performance.now() - this.openT < 250 || e.repeat) return;
            const c = e.code;
            if (c === 'Space') { this.paused = !this.paused; root.classList.toggle('paused', this.paused); }
            else if (c === 'ArrowLeft') this.seek(-2);
            else if (c === 'ArrowRight') this.seek(2);
            else if (c === 'KeyR') { this.t = this.start(); this.paused = false; root.classList.remove('paused'); }
            else if (c === 'Backspace' || c === 'Enter' || c === 'NumpadEnter') this.close();
            else return;
            e.preventDefault();
        });
        root.addEventListener('mousedown', (e) => { e.preventDefault(); if (this.active) { this.paused = !this.paused; root.classList.toggle('paused', this.paused); } });
    }
    start() { const r = this.clip && this.clip.rec; return r ? Math.max(r.t0, (this.clip.tKey || r.t0) - 6.5) : 0; }
    seek(d) { const r = this.clip && this.clip.rec; if (!r) return; this.t = Math.max(this.start(), Math.min(r.t1, this.t + d)); }

    // Open a post's clip. Returns false when the game cannot be held now.
    open(post) {
        const g = this.game;
        if (this.active || !post || g.state !== 'playing') return false;
        this.post = post;
        this.openT = performance.now();
        this.clip = post.clip || null;
        const rec = this.clip && this.clip.rec;
        this.active = true;
        this.paused = false;
        this.root.classList.remove('hidden', 'paused');
        this.e.frame.classList.toggle('still', !rec);
        this.e.frame.classList.toggle('live', post.kind === 'live');
        if (!rec) { this.e.still.src = post.pic || ''; }
        this.e.user.textContent = `@${post.user}`;
        this.e.cap.textContent = post.text;
        this.e.com.textContent = '';
        this.shownComments = 0;
        this.likesShown = -1;
        // hold the game (the world's figures are drawn where the record says: game.js updateModal)
        this.state0 = g.state;
        g.state = 'modal'; g.modal = this;
        g.input.releaseLock(); g.input.clearButtons();
        if (g.weapons && g.weapons.hide) g.weapons.hide();
        g.ui.showHud(false);
        this.saveWorld();
        this.t = this.start();
        this.thumbWant = rec && !post.pic;
        this.shake = 0;
        this.look = null; this.lastT = null;
        this.opened = (this.opened || 0) + 1;
        this.tick(0);
        return true;
    }

    close() {
        if (!this.active) return;
        const g = this.game;
        this.active = false;
        this.root.classList.add('hidden');
        this.restoreWorld();
        if (g.state === 'modal' && g.modal === this) { g.state = 'playing'; g.modal = null; }
        g.ui.showHud(true);
        if (g.weapons && g.weapons.refresh) g.weapons.refresh();
        g.input.clearButtons();
        this.clip = null;
        const back = this.post; this.post = null;
        if (this.social.onViewerClosed) this.social.onViewerClosed(back);
    }

    // What is moved during the replay, kept to be put back.
    saveWorld() {
        const g = this.game, cam = g.camera, s = this.saved = { peds: [], fov: cam.fov, pl: g.player.pos.clone(), yaw: g.player.yaw, figVis: g.people && g.people.playerFig ? g.people.playerFig.visible : true };
        const rec = this.clip && this.clip.rec;
        if (!rec) return;
        const seen = new Set();
        for (const p of rec.pref) if (p && !seen.has(p)) { seen.add(p); s.peds.push({ p, x: p.x, y: p.y, z: p.z, yaw: p.yaw, down: p.down, cur: p.cur, mode: p.mode, phase: p.phase }); }
    }
    restoreWorld() {
        const g = this.game, s = this.saved, cam = g.camera;
        if (!s) return;
        for (const r of s.peds) { const p = r.p; p.x = r.x; p.y = r.y; p.z = r.z; p.yaw = r.yaw; p.down = r.down; p.cur = r.cur; p.mode = r.mode; p.phase = r.phase; }
        g.player.pos.copy(s.pl); g.player.yaw = s.yaw;
        if (g.people && g.people.playerFig) g.people.playerFig.visible = s.figVis;
        cam.fov = s.fov; cam.updateProjectionMatrix(); cam.up.set(0, 1, 0);
        // (the vehicles' visuals follow their physics again at the next frame: syncVisual)
        for (const v of g.vehicles) if (v.syncVisual) v.syncVisual(1, 0);
        this.saved = null;
    }

    // game.js updateModal: before the people are drawn (social.js update while the viewer is open)
    pose(dt) {
        if (!this.active) return;
        const rec = this.clip && this.clip.rec;
        if (!rec) return;
        if (!this.paused) {
            this.t += dt;
            if (this.t > rec.t1 + 1.2) this.t = this.start();
        }
        const g = this.game, b = rec.frames, t = Math.min(this.t, rec.t1);
        // the two samples either side of t
        let j = 0;
        while (j < rec.n - 2 && b[(j + 1) * STRIDE] <= t) j++;
        const oa = j * STRIDE, ob = (j + 1) * STRIDE, ta = b[oa], tb = b[ob];
        const k = tb > ta ? Math.max(0, Math.min(1, (t - ta) / (tb - ta))) : 0;
        // vehicles (their visuals only: the physics stays where it is)
        for (let s = 0; s < NV; s++) {
            const v = rec.vref[j * NV + s];
            if (!v || !v.group) continue;
            const qa = oa + H + s * VS;
            // the same vehicle in the next sample (it may have moved in the list)
            let qb = -1;
            for (let s2 = 0; s2 < NV; s2++) if (rec.vref[(j + 1) * NV + s2] === v) { qb = ob + H + s2 * VS; break; }
            if (qb < 0) qb = qa;
            v.group.position.set(lerp(b[qa], b[qb], k), lerp(b[qa + 1], b[qb + 1], k), lerp(b[qa + 2], b[qb + 2], k));
            _q.set(b[qa + 3], b[qa + 4], b[qa + 5], b[qa + 6]); _q2.set(b[qb + 3], b[qb + 4], b[qb + 5], b[qb + 6]);
            v.group.quaternion.slerpQuaternions(_q, _q2, k);
        }
        // the townsfolk
        for (let s = 0; s < NP; s++) {
            const p = rec.pref[j * NP + s];
            if (!p) continue;
            const qa = oa + H + NV * VS + s * PS;
            let qb = -1;
            for (let s2 = 0; s2 < NP; s2++) if (rec.pref[(j + 1) * NP + s2] === p) { qb = ob + H + NV * VS + s2 * PS; break; }
            if (qb < 0) qb = qa;
            p.x = lerp(b[qa], b[qb], k); p.y = lerp(b[qa + 1], b[qb + 1], k); p.z = lerp(b[qa + 2], b[qb + 2], k);
            p.yaw = b[qa + 3] + wrap(b[qb + 3] - b[qa + 3]) * k;
            p.down = lerp(b[qa + 4], b[qb + 4], k); p.cur = b[qa + 5];
            p.mode = MODES[b[qa + 6] | 0] || 'walk';
            if (p.mode === 'idle' && !(p.idle > 0)) p.idle = 1;
        }
        // the player: on foot as recorded; at the wheel the figure goes with the car's visual
        const fig = g.people && g.people.playerFig;
        const wasDriving = b[oa + 12] > 0.5, nowDriving = g.mode === 'drive';
        if (!wasDriving && !nowDriving) {
            g.player.pos.set(lerp(b[oa + 8], b[ob + 8], k), lerp(b[oa + 9], b[ob + 9], k), lerp(b[oa + 10], b[ob + 10], k));
            g.player.yaw = b[oa + 11] + wrap(b[ob + 11] - b[oa + 11]) * k;
            if (fig) fig.visible = true;
        } else if (fig) fig.visible = wasDriving && nowDriving && rec.car[j] === g.vehicle;
        this.camera(dt, b, oa, ob, k, t);
    }

    // a phone held up beside the filmer, following what happened
    camera(dt, b, oa, ob, k, t) {
        const g = this.game, cam = g.camera, c = this.clip;
        const f = c.from;
        // the filmer, as recorded (if they are in this sample), else where they stood
        let fx = f.x, fy = f.y, fz = f.z;
        const rec = c.rec, j = Math.floor(oa / STRIDE);
        if (c.filmer) for (let s = 0; s < NP; s++) if (rec.pref[j * NP + s] === c.filmer) { const q = oa + H + NV * VS + s * PS; fx = b[q]; fy = b[q + 1]; fz = b[q + 2]; break; }
        // what to look at: the player (their car, if they were driving: it is the first of the
        // record's vehicles), and for a blast or a fire the place itself around its moment
        let px = lerp(b[oa + 8], b[ob + 8], k), py = lerp(b[oa + 9], b[ob + 9], k), pz = lerp(b[oa + 10], b[ob + 10], k);
        if (rec.car[j] && rec.vref[j * NV] === rec.car[j]) { const qa = oa + H, qb = rec.vref[(j + 1) * NV] === rec.car[j] ? ob + H : qa; px = lerp(b[qa], b[qb], k); py = lerp(b[qa + 1], b[qb + 1], k) - 0.3; pz = lerp(b[qa + 2], b[qb + 2], k); }
        const dk = t - (c.tKey || t);
        const place = PLACE_KINDS[c.kind] ? 1 : 0.15;
        const w = place * (dk < -1.5 ? 0.3 : dk < 2.5 ? 1 : Math.max(0.15, 1 - (dk - 2.5) / 2));
        _t.set(lerp(px, c.at.x, w), lerp(py + 0.8, (c.at.y || py) + 0.8, w), lerp(pz, c.at.z, w));
        // (a seek, or the first frame: straight there)
        if (!this.look || Math.abs(t - (this.lastT ?? -1e9)) > 0.6) this.look = (this.look || new THREE.Vector3()).copy(_t); else this.look.lerp(_t, Math.min(1, dt * 3.5));
        this.lastT = t;
        // the lens a little in front of the eyes, towards what is filmed
        _v.set(this.look.x - fx, 0, this.look.z - fz);
        const dist = Math.max(0.5, _v.length());
        _v.multiplyScalar(0.6 / dist);
        cam.position.set(fx + _v.x, fy + 1.52, fz + _v.z);
        // a hand's shake: more at the moment, a little always
        const sh = (Math.abs(dk) < 1.2 ? 0.05 : 0.012) + this.shake;
        const tt = this.t;
        _e.set(Math.sin(tt * 7.1) * sh * 0.5, Math.sin(tt * 5.3 + 1) * sh * 0.4, Math.sin(tt * 6.2 + 2) * sh * 0.3);
        cam.up.set(Math.sin(tt * 1.3) * 0.03, 1, 0).normalize();
        cam.lookAt(this.look.x + _e.x, this.look.y + _e.y, this.look.z + _e.z);
        // zoom with the distance, as people do
        const fov = Math.max(42, Math.min(66, 66 - (dist - 12) * 0.5));
        if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }
    }

    // game.js updateModal, after the people: the frame's HTML, and the picture for the feed
    update(dt) { this.tick(dt); }
    tick(dt) {
        if (!this.active) return;
        const post = this.post, rec = this.clip && this.clip.rec;
        // likes and comments (they keep climbing while it is watched)
        const L = Math.round(post.likes);
        if (L !== this.likesShown) { this.likesShown = L; this.e.likes.innerHTML = `&#9829; ${big(L)}<span>${big(post.views || L * 9)} views</span>`; }
        const want = Math.min(post.comments.length, 3 + Math.floor((rec ? (this.t - this.start()) : this.game.realTime % 20) / 1.6));
        if (want !== this.shownComments && post.comments.length) {
            this.shownComments = want;
            const list = post.comments.slice(Math.max(0, want - 4), want);
            this.e.com.innerHTML = list.map((c) => `<div><b>${escHtml(c.user)}</b>${escHtml(c.text)}</div>`).join('');
        }
        this.e.when.textContent = post.ago ? post.ago() : '';
        if (rec) this.e.bar.style.width = `${Math.round(100 * Math.max(0, Math.min(1, (this.t - this.start()) / Math.max(0.1, rec.t1 - this.start()))))}%`;
        // the feed's picture: the frame just after the moment, taken once
        if (this.thumbWant && rec && this.t >= (this.clip.tKey || rec.t0) + 0.25) {
            this.thumbWant = false;
            const pic = this.capture();
            if (pic) { post.pic = pic; if (this.social.changed) this.social.changed(post); }
        }
        void dt;
    }

    // The picture in the phone's frame now, as a small JPEG (drawn once more first: the canvas keeps nothing).
    capture(w = 108) {
        const g = this.game, cv = g.canvas || g.renderer.domElement;
        try {
            if (g.post && !g.post.failed) g.post.render(g.scene, g.camera, g.world.sky.night); else g.renderer.render(g.scene, g.camera);
            return cropJpeg(cv, w, 0.6);
        } catch (e) { console.warn('social clip picture', e); return null; }
    }
}

let scratch = null;
// the middle of a picture at 9:16, w pixels wide, as a JPEG data URL
export function cropJpeg(src, w, q) {
    const c = scratch || (scratch = document.createElement('canvas'));
    const h = Math.round(w * 16 / 9);
    c.width = w; c.height = h;
    const sh = src.height, sw = Math.min(src.width, sh * 9 / 16);
    c.getContext('2d').drawImage(src, (src.width - sw) / 2, 0, sw, sh, 0, 0, w, h);
    return c.toDataURL('image/jpeg', q);
}
const lerp = (a, b, k) => a + (b - a) * k;
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
export const escHtml = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
