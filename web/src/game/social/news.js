// The news: after a big event (an explosion, a helicopter down, a police chase of three
// stars or more, a shoot-out, a bad crash, a car fire) Channel 9 puts out a report.
//   - A "BREAKING" post in the feed with the headline (and the picture of the clip, when the
//     clip has one).
//   - The televisions in homes, hotel rooms and bars (the interiors' 'tv' furniture, switched
//     on) show it for five minutes: the frozen frame, a red BREAKING band, the headline and a
//     ticker that scrolls. One plane with a canvas, placed on the screen of the television
//     nearest the player in the building they are in and drawn eight times a second only
//     while it is there (the venues' plain textured material: no new shader program).
//   - A news helicopter (the police helicopter's own code and model: crime/response.js,
//     repainted white and red, without the searchlight) flies to the scene and circles it
//     for a minute or two (over the player during a chase). It can be shot down: it smokes,
//     falls and burns as the police one does.
//   - A news van (a real car driven along the roads by the missions' driver) comes to the
//     scene, parks and stays a while.

import * as THREE from 'three';
import { MissionCars } from '../missions/actors.js';
import * as T from './text.js';

const HELI_HP = 900;
const _hs = new THREE.Vector3();
const hash = (n) => { const x = Math.sin(n * 91.7 + 17.3) * 43758.5453; return x - Math.floor(x); };

export class News {
    constructor(game, social) {
        this.game = game;
        this.S = social;
        this.story = null;            // what the televisions show: { headline, lines, pic, img, at, until }
        this.pending = null;          // a report being put together
        this.lastAt = -1e9;
        this.stats = { aired: 0, heli: 0, van: 0, tvShown: 0, heliDown: 0 };
        this.heli = null;
        this.van = null;
        this.buildHeli();
        this.buildTv();
    }

    // ------------------------------------------------------------------ deciding
    consider(kind, pos, w) {
        const K = T.KINDS[kind], g = this.game;
        if (!K || w < K.news) return;
        // (a bigger thing while a report is being made takes its place)
        if (this.pending && T.KINDS[this.pending.kind].weight < K.weight) { this.pending.kind = kind; this.pending.pos = { x: pos.x, y: pos.y || 0, z: pos.z }; }
        if (!this.pending && g.playTime - this.lastAt > 100) this.pending = { kind, pos: { x: pos.x, y: pos.y || 0, z: pos.z }, place: this.S.place(), due: g.playTime + 16 + hash(g.playTime) * 8 };
        if (kind === 'explosion' || kind === 'helidown' || kind === 'chase' || (kind === 'shootout' && w >= 1.8)) this.summonHeli(pos, kind === 'chase');
        if (kind === 'explosion' || kind === 'helidown' || kind === 'carfire' || kind === 'crash') this.summonVan(pos);
    }

    air() {
        const g = this.game, s = this.pending;
        this.pending = null;
        this.lastAt = g.playTime;
        const headline = T.fill(T.pick(T.NEWS[s.kind] || T.NEWS.crash), { place: String(s.place || 'MIAMI').toUpperCase() });
        // the clip of it, if one was posted
        const clip = this.S.posts.find((p) => p.kind === 'clip' && p.clip && p.clip.kind === s.kind && g.playTime - p.at < 90);
        const lines = [headline, ...[...T.NEWS_TICKER].sort(() => hash(g.playTime + 1) - 0.5).slice(0, 4)];
        // the frozen frame: the clip's picture, or one taken from the news helicopter as the report goes out
        const pic = clip && clip.pic ? clip.pic : this.heliShot(s.pos);
        const st = this.story = { kind: s.kind, headline, lines, clip: clip || null, pic, img: null, at: g.playTime, until: g.playTime + 300, scroll: 0 };
        this.loadImg(st);
        this.post = this.S.post({ user: 'channel9news', kind: 'news', ckind: s.kind, text: `BREAKING: ${headline}`, pic: st.pic, likes: 800 + Math.round(this.S.followers * 0.1) });
        if (clip) this.post.link = clip.id;
        this.stats.aired++;
        if (g.ui && g.ui.toast) g.ui.toast(`*${T.CHANNEL}*: BREAKING: ${headline}`, { kind: 'bad', icon: 'info', key: 'news', secs: 5 });
        this.S.emit('news', { headline, kind: s.kind, post: this.post });
        this.S.gain(150);
    }
    // The scene seen from the news helicopter, as a small JPEG: the frame is drawn once more from
    // there (the phone camera's way: phone/camera.js), then the game's own frame draws over it.
    heliShot(pos) {
        const g = this.game, h = this.heli, cam = g.camera;
        if (!h || h.dead || !pos || g.noDraw) return null;
        const p0 = cam.position.clone(), q0 = cam.quaternion.clone(), f0 = cam.fov, u0 = cam.up.clone();
        try {
            cam.position.set(h.x, h.y - 2.2, h.z);
            cam.up.set(0, 1, 0);
            cam.lookAt(pos.x, (pos.y || g.world.groundAt(pos.x, pos.z, h.y)) + 1, pos.z);
            cam.fov = 40; cam.updateProjectionMatrix();
            if (g.post && !g.post.failed) g.post.render(g.scene, cam, g.world.sky.night); else g.renderer.render(g.scene, cam);
            const cv = g.canvas || g.renderer.domElement, c = document.createElement('canvas');
            c.width = 256; c.height = 144;
            const sh = Math.min(cv.height, cv.width * 9 / 16), sw = sh * 16 / 9;
            c.getContext('2d').drawImage(cv, (cv.width - sw) / 2, (cv.height - sh) / 2, sw, sh, 0, 0, 256, 144);
            this.stats.heliShots = (this.stats.heliShots || 0) + 1;
            return c.toDataURL('image/jpeg', 0.6);
        } catch (e) { console.warn('news picture', e); return null; } finally {
            cam.position.copy(p0); cam.quaternion.copy(q0); cam.up.copy(u0); cam.fov = f0; cam.updateProjectionMatrix();
        }
    }
    loadImg(st) {
        if (!st.pic || typeof Image === 'undefined') { st.img = null; return; }
        const im = new Image();
        im.onload = () => { st.img = im; this.redrawn = false; };
        im.src = st.pic;
    }

    // ------------------------------------------------------------------ every frame
    update(dt) {
        const g = this.game;
        if (this.pending && g.playTime >= this.pending.due) this.air();
        // (a clip's picture made after the report: the frozen frame gets it)
        const st = this.story;
        if (st && !st.pic && st.clip && st.clip.pic) { st.pic = st.clip.pic; this.loadImg(st); if (this.post && !this.post.pic) this.post.pic = st.pic; }
        if (st && g.playTime > st.until) this.story = null;
        this.updateHeli(dt);
        this.updateVan(dt);
        this.tvT = (this.tvT || 0) - dt;
        if (this.tvT <= 0) { this.tvT = 0.5; this.placeTv(); }
        if (this.tv.mesh.visible) { this.drawT = (this.drawT || 0) - dt; if (this.drawT <= 0) { this.drawT = 0.125; this.drawTv(dt + 0.125); } }
    }

    // ------------------------------------------------------------------ the television
    buildTv() {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 278;
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
        m.name = 'news:tv'; m.frustumCulled = false; m.visible = false;
        m.scale.set(1.07, 0.58, 1);
        this.game.scene.add(m);
        this.tv = { canvas: c, ctx: c.getContext('2d'), tex, mesh: m, item: null };
    }
    // The television nearest the player in the building they are in (switched on), or none.
    placeTv() {
        const g = this.game, tv = this.tv, I = g.interiors;
        let best = null;
        if (this.story && I && I.inside) {
            const ins = I.inside, F = ins.o && ins.o.floors && ins.o.floors.get(ins.s), P = g.player.pos;
            if (F && F.items) {
                let bd = 16 * 16;
                for (const it of F.items) {
                    if (it.t !== 'tv') continue;
                    const d = (it.x - P.x) ** 2 + (it.z - P.z) ** 2;
                    if (d < bd) { bd = d; best = it; }
                }
            }
        }
        if (!best) { if (tv.mesh.visible) tv.mesh.visible = false; tv.item = null; return; }
        if (tv.item !== best) {
            tv.item = best;
            const r = best.rot || 0;
            tv.mesh.position.set(best.x + Math.sin(r) * 0.042, best.y + 0.89, best.z + Math.cos(r) * 0.042);
            tv.mesh.rotation.set(0, r, 0);
            this.stats.tvShown++;
            this.redrawn = false;
        }
        tv.mesh.visible = true;
    }
    drawTv(dt) {
        const st = this.story, tv = this.tv, x = tv.ctx, W = tv.canvas.width, Hh = tv.canvas.height;
        if (!st) return;
        st.scroll += dt * 90;
        // the frozen frame (or a dark studio picture when there is none)
        if (st.img) {
            const im = st.img, k = Math.max(W / im.width, Hh / im.height);
            x.drawImage(im, (W - im.width * k) / 2, (Hh - im.height * k) / 2, im.width * k, im.height * k);
        } else {
            const gr = x.createLinearGradient(0, 0, W, Hh);
            gr.addColorStop(0, '#0b1d4a'); gr.addColorStop(1, '#05112c');
            x.fillStyle = gr; x.fillRect(0, 0, W, Hh);
            x.fillStyle = 'rgba(0,171,235,0.18)';
            for (let i = 0; i < 6; i++) x.fillRect(0, 30 + i * 36, W, 2);
            x.fillStyle = '#ffc837'; x.font = 'bold 22px sans-serif'; x.textAlign = 'center';
            x.fillText('LIVE FROM THE SCENE', W / 2, Hh * 0.42);
            x.textAlign = 'left';
        }
        // the channel's corner, LIVE
        x.fillStyle = 'rgba(255,255,255,0.92)'; x.beginPath(); x.arc(W - 30, 28, 18, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#051a53'; x.font = 'bold 22px sans-serif'; x.textAlign = 'center'; x.fillText('9', W - 30, 36); x.textAlign = 'left';
        x.fillStyle = '#e8283c'; x.fillRect(12, 14, 50, 22); x.fillStyle = '#fff'; x.font = 'bold 15px sans-serif'; x.fillText('LIVE', 19, 31);
        // the lower third: BREAKING, the headline
        x.font = 'bold 18px sans-serif';
        x.fillStyle = '#e8283c'; x.fillRect(0, Hh - 104, x.measureText('BREAKING NEWS').width + 22, 30);
        x.fillStyle = '#fff'; x.fillText('BREAKING NEWS', 10, Hh - 82);
        x.fillStyle = 'rgba(5,26,83,0.94)'; x.fillRect(0, Hh - 74, W, 44);
        x.fillStyle = '#fff'; x.font = 'bold 19px sans-serif';
        fitText(x, st.headline, 10, Hh - 45, W - 20);
        // the ticker
        x.fillStyle = '#ffc837'; x.fillRect(0, Hh - 30, W, 30);
        x.fillStyle = '#051a53'; x.font = 'bold 15px sans-serif';
        const tick = st.lines.join('   •   ') + '   •   ';
        const tw = x.measureText(tick).width || 1, off = st.scroll % tw;
        x.fillText(tick, 8 - off, Hh - 10); x.fillText(tick, 8 - off + tw, Hh - 10);
        tv.tex.needsUpdate = true;
        this.drawn = (this.drawn || 0) + 1;
    }
    // The picture the TV shows, as an image (the test looks at it).
    tvPicture() { return this.tv.canvas.toDataURL('image/jpeg', 0.8); }

    // ------------------------------------------------------------------ the helicopter
    buildHeli() {
        const g = this.game, R = g.crimes && g.crimes.response;
        if (!R || !R.buildHeli) return;
        // the police helicopter's code on an object of its own: the same model, the same wreck
        const H = this.H = Object.create(Object.getPrototypeOf(R));
        H.game = g; H.crimes = R.crimes; H.heli = null;
        H.buildHeli();
        if (H.beam) g.scene.remove(H.beam);
        if (H.spot) g.scene.remove(H.spot);
        // white and red; a helicopter of one car material (a model from a file) takes the white as its paint
        this.paint(false);
        H.heliMesh.name = 'news:heli';
        // a bullet's ray tests the news helicopter as well as the police one
        const test = R.heliTest.bind(R), hit = R.heliHit.bind(R), blast = R.heliBlast.bind(R);
        R.heliTest = (ox, oy, oz, dx, dy, dz, best) => {
            const t = test(ox, oy, oz, dx, dy, dz, best);
            this.hitNews = false;
            if (!this.heli || this.heli.dead) return t;
            const t2 = H.heliTest(ox, oy, oz, dx, dy, dz, t >= 0 ? Math.min(best, t) : best);
            if (t2 >= 0 && (t < 0 || t2 < t)) { this.hitNews = true; return t2; }
            return t;
        };
        R.heliHit = (Hit, dmg, mine) => { if (this.hitNews) { this.hitNews = false; this.heliHit(Hit, dmg, mine); return; } hit(Hit, dmg, mine); };
        R.heliBlast = (x, y, z, radius, energy, mine) => {
            blast(x, y, z, radius, energy, mine);
            const h = this.heli;
            if (!h || h.dead) return;
            const d = Math.hypot(h.x - x, h.y - y, h.z - z);
            if (d > radius + 5) return;
            h.hp -= energy * 1.6 * (1 - d / (radius + 5));
            if (h.hp <= 0) this.heliDown(mine);
        };
    }
    // The livery, or charred (shot down). Several plain materials (the built model): body, trim, dark.
    // One material (a car-material model): its paint and state uniforms.
    paint(charred) {
        const mats = (this.H && this.H.heliMats) || [];
        if (mats.length > 1) {
            mats.forEach((m, i) => { if (m && m.color) m.color.setHex(charred ? 0x1b1b1b : i === 0 ? 0xf0f2f5 : i === 1 ? 0xd42a34 : m.userData.newsDark ?? (m.userData.newsDark = m.color.getHex())); });
            return;
        }
        const m = mats[0], u = m && m.userData;
        if (u && u.uPaint && u.uPaint.value && u.uPaint.value.setHex) u.uPaint.value.setHex(charred ? 0x1b1b1b : 0xf0f2f5);
        else if (u && u.uPaint) u.uPaint.value = charred ? 0x1b1b1b : 0xf0f2f5;
        if (u && u.uState && u.uState.value && u.uState.value.set) u.uState.value.set(1, 0, 0, 0);
        if (m && m.color && !(u && u.uPaint)) m.color.setHex(charred ? 0x1b1b1b : 0xf0f2f5);
    }
    summonHeli(pos, follow) {
        const g = this.game, H = this.H;
        if (!H) return;
        const h = this.heli;
        if (h && !h.dead) { h.tx = pos.x; h.tz = pos.z; h.follow = follow; h.life = Math.max(h.life, h.t + 70); return; }
        if (h && h.dead) return;
        if (g.playTime - (this.heliAt || -1e9) < 40) return;
        this.heliAt = g.playTime;
        const a = hash(g.playTime) * Math.PI * 2, P = g.playerPos();
        this.heli = H.heli = { x: pos.x + Math.cos(a) * 330, y: P.y + 110, z: pos.z + Math.sin(a) * 330, yaw: a + Math.PI, a: a + Math.PI, tx: pos.x, tz: pos.z, follow, t: 0, life: 80 + hash(a) * 50, thump: 0, hp: HELI_HP, dead: false, smokeT: 0, leave: false };
        this.paint(false);
        H.rotor.visible = H.rotor2.visible = H.tail.visible = true;
        H.heliMesh.visible = true;
        this.stats.heli++;
        if (g.ui) g.ui.toast(`*${T.CHANNEL}* is sending its helicopter`, { kind: 'info', icon: 'info', key: 'newsheli', secs: 3 });
    }
    updateHeli(dt) {
        const g = this.game, H = this.H, h = this.heli;
        if (!H || !h) return;
        if (h.dead) { H.updateHeliWreck(dt, g, h); if (!H.heli) this.heli = null; return; }
        h.t += dt;
        const P = g.playerPos();
        if (h.follow) { h.tx = P.x; h.tz = P.z; if (!(g.police && g.police.wanted > 0) && h.t > 20) h.follow = false; }
        if (h.t > h.life) h.leave = true;
        let tx, tz;
        if (h.leave) { tx = h.x + Math.sin(h.yaw) * 80; tz = h.z + Math.cos(h.yaw) * 80; } else { h.a += dt * 0.22; tx = h.tx + Math.cos(h.a) * 48; tz = h.tz + Math.sin(h.a) * 48; }
        const dx = tx - h.x, dz = tz - h.z, d = Math.hypot(dx, dz);
        const sp = Math.min(d * 0.8, h.leave ? 40 : 46);
        if (d > 0.01) { h.x += dx / d * sp * dt; h.z += dz / d * sp * dt; h.yaw += wrap(Math.atan2(dx, dz) - h.yaw) * Math.min(1, dt * 2); }
        const ground = g.world.groundAt(h.x, h.z, 500);
        const hurt = 1 - Math.max(0, h.hp) / HELI_HP;
        const ty = Math.max(P.y, ground) + (h.leave ? 120 : 58) - (hurt > 0.75 ? (hurt - 0.75) * 120 : 0);
        h.y += (ty - h.y) * Math.min(1, dt * 0.7);
        const m = H.heliMesh;
        m.position.set(h.x, h.y, h.z);
        // (nose a little down, the camera's side towards the scene)
        m.rotation.set(Math.min(0.28, sp * 0.006), h.yaw, h.leave ? 0 : -0.12, 'YXZ');
        if (hurt > 0.45) H.heliSmoke(dt, g, h, hurt);
        H.rotor.rotation.y += dt * 38; H.rotor2.rotation.y += dt * 38; H.tail.rotation.x += dt * 50;
        h.thump -= dt;
        const dc = g.camera.position.distanceTo(m.position);
        if (h.thump <= 0 && dc < 500 && g.audio && g.audio.ok) { h.thump = 0.095; g.audio.at(m.position).burst(0.4, 105, 0.05, 'lowpass', 1.2, 0, 'heli'); }
        h.arrived = h.arrived || Math.hypot(h.x - h.tx, h.z - h.tz) < 80;
        if (h.leave && Math.hypot(h.x - P.x, h.z - P.z) > 480) { this.heli = null; H.heli = null; m.visible = false; }
    }
    heliHit(Hit, dmg, mine) {
        const g = this.game, h = this.heli;
        if (!h || h.dead) return;
        const fx = g.weapons && g.weapons.fx;
        if (fx) fx.spark(Hit.x, Hit.y, Hit.z, Hit.nx || 0, Hit.ny || 1, Hit.nz || 0, 5, 9, 0.28);
        h.hp -= dmg * (this.H.heliPart === 1 ? 1.4 : 1);
        if (mine && g.police && !this.shotAt) { this.shotAt = true; g.police.crime('shots', g.playerPos()); }
        if (h.hp <= 0) this.heliDown(mine);
    }
    heliDown(mine) {
        const g = this.game, h = this.heli, H = this.H;
        if (!h || h.dead) return;
        h.dead = true; h.hp = 0; h.leave = false;
        h.vy = 0; h.vx = Math.sin(h.yaw) * 12; h.vz = Math.cos(h.yaw) * 12;
        h.spin = (hash(g.playTime) < 0.5 ? -1 : 1) * (3 + hash(g.playTime + 3) * 3);
        h.deadT = 0; h.boom = 0;
        this.paint(true);
        this.shotAt = false;
        this.stats.heliDown++;
        if (g.destruction) g.destruction.blast(h.x, h.y, h.z, 700, 10, { byPlayer: !!mine, noFire: true });
        if (g.ui) g.ui.message('News helicopter down!', 3);
    }

    // ------------------------------------------------------------------ the van
    summonVan(pos) {
        const g = this.game;
        if (this.van || g.playTime - (this.vanAt || -1e9) < 120 || !g.spawnCar) return;
        if (!g.world.plan || !g.world.plan.nearestRoad) return;
        this.vanAt = g.playTime;
        if (!this.cars) this.cars = new MissionCars(g);
        const at = g.activities && g.activities.kerbSpot ? g.activities.kerbSpot(pos.x, pos.z, 8, 60) : null;
        const to = at ? { x: at.x, z: at.z } : { x: pos.x, z: pos.z };
        let from = null;
        for (let k = 0; k < 8 && !from; k++) {
            const a = hash(g.playTime + k) * Math.PI * 2;
            const nr = g.world.plan.nearestRoad(to.x + Math.sin(a) * 140, to.z + Math.cos(a) * 140, 90);
            if (!nr) continue;
            const s = g.laneSpot ? g.laneSpot(nr.edge, nr.t) : { x: nr.x, z: nr.z, yaw: 0 };
            if (Math.hypot(s.x - to.x, s.z - to.z) > 70) from = s;
        }
        if (!from) return;
        const van = this.van = { car: null, to, t: 0, parked: false };
        this.cars.spawn({ kind: 'van', mode: 'route', to, speed: 15, paint: 0xf4f4f6, finish: 'gloss', tint: 0.2 }, from.x, from.z, from.yaw || 0, (car) => { van.car = car; car.name = `${T.CHANNEL} van`; car.newsVan = true; });
        this.stats.van++;
    }
    updateVan(dt) {
        const van = this.van;
        if (!this.cars) return;
        this.cars.update(dt);
        if (!van) return;
        van.t += dt;
        const c = van.car, g = this.game;
        if (c && !van.parked && Math.hypot(c.group.position.x - van.to.x, c.group.position.z - van.to.z) < 9) { van.parked = true; c.ai.mode = 'park'; c.ai.pts = null; van.parkedAt = van.t; }
        const P = g.playerPos();
        const far = c && Math.hypot(c.group.position.x - P.x, c.group.position.z - P.z) > 260;
        if (van.t > 200 || (van.parked && van.t - van.parkedAt > 90 && far) || (c && !g.vehicles.includes(c) && g.vehicle !== c)) {
            if (c && g.vehicle !== c) this.cars.remove(c);
            this.van = null;
        }
    }

    // ------------------------------------------------------------------ saved
    serialize() { const s = this.story; return s ? { headline: s.headline, kind: s.kind, left: Math.max(0, Math.round(s.until - this.game.playTime)), pic: s.pic && s.pic.length < 20000 ? s.pic : null } : null; }
    load(d) {
        if (!d || typeof d.headline !== 'string') return;
        const g = this.game;
        this.story = { kind: String(d.kind || 'crash'), headline: d.headline.slice(0, 120), lines: [d.headline.slice(0, 120), ...T.NEWS_TICKER.slice(0, 4)], clip: null, pic: typeof d.pic === 'string' && d.pic.startsWith('data:image/') ? d.pic : null, img: null, at: g.playTime, until: g.playTime + Math.min(300, Number(d.left) || 0), scroll: 0 };
        this.loadImg(this.story);
    }
    reset() {
        this.story = null; this.pending = null; this.lastAt = -1e9;
        const H = this.H;
        if (H) { this.heli = null; H.heli = null; H.heliMesh.visible = false; }
        if (this.cars) this.cars.clear();
        this.van = null;
        if (this.tv) { this.tv.mesh.visible = false; this.tv.item = null; }
    }
}

function fitText(x, text, px, py, maxW) {
    let size = 19;
    x.font = `bold ${size}px sans-serif`;
    while (x.measureText(text).width > maxW && size > 11) { size--; x.font = `bold ${size}px sans-serif`; }
    x.fillText(text, px, py);
}
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
void _hs;
