// Harbor Arms, the gun shop: a marker on the pavement (walk in with E). Inside: guns by
// class from the catalogue, ammunition by calibre and body armour, a gunsmith's bench
// where each gun takes the attachments its slots allow (the mesh and the numbers change
// with every part: bars show the gun as built against the factory gun), and the door to
// the shooting range. Everything is paid for with the game's money.

import * as THREE from 'three';
import { GUNS, CLASSES, CALIBRES } from '../data/guns.js';
import { gunOf, gunName, className, slotsOf, statsOf, partsOf, partName, partPrice, SLOT_NAMES, BARS, magSize } from './weapondata.js';
import { gunMaterial, drawGun, GUN_SCALE } from './gunmesh.js';
import { gunMatFor, finishPage, finishBuy, finWith, isFactory } from './gunfinish.js';
import { makeTextTexture } from '../world/textures.js';

const $ = (id) => document.getElementById(id);
import { PRICE, money } from './prices.js';     // (round 31: 2026 dollars)
const ARMOUR_PRICE = PRICE.gunshop.armourPoint;      // a point
const HEAL_PRICE = PRICE.gunshop.healPoint;          // a point of health
const RANGE_PRICE = PRICE.gunshop.rangeLane;
export const GRENADE_PRICE = PRICE.gunshop.grenade, GRENADE_MAX = 12;
const _f = new THREE.Vector3(), _r = new THREE.Vector3();
// What each explosive does, in a line (the shop's page; game/ordnance.js does it)
const EX_TEXT = {
    frag: 'Hold to cook it (it beeps; held too long it goes off in your hand), let go to throw. V: overhand or a short underhand lob. N throws one from the pocket.',
    pipe: 'Cheap. Lit when the button goes down: a short fuse of a second and a half to three and a half, a smaller blast and flying bits of pipe.',
    smoke: 'A thick cloud for 25 seconds. The police and anyone watching cannot see through it; the helicopter and the cars keep back.',
    flash: 'A white flash and a bang: people and officers who see it are stunned and cover their eyes; look away yourself.',
    gas: 'A cloud for 18 seconds: people cough, stagger and run out of it; officers stop at its edge.',
    c4: 'Throw it or put it on a wall, the ground, a car (it goes where the car goes) or a person. Up to five out at once; I sets them all off.',
    sticky: 'Smaller than C-4. Up to five out; I sets them all off, Shift+I one at a time in the order they were put down.',
    mine: 'Put it down; it arms after two seconds with a beep and blinks. A car or a person within two metres sets it off (you too, once you have left it).',
    satchel: 'A big charge, put down only. Its timer gives you ten seconds, beeping faster at the end.',
};

export class GunShop {
    constructor(game) {
        this.game = game;
        this.world = game.world;
        this.body = $('shopbody');
        this.tabsEl = $('shoptabs');
        this.tab = 'guns';
        this.cls = 'pistol';
        this.sel = null;         // the gun looked at
        this.t = 0;
        this.markers = [];
        // the shops: a ring on the pavement and a sign over it
        const signTex = makeTextTexture('HARBOR ARMS', { w: 512, h: 128, bg: '#051A53', color: '#FFC837', size: 74 });
        const signMat = new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false });
        const postMat = new THREE.MeshStandardMaterial({ color: 0x20242c, roughness: 0.6, metalness: 0.5 });
        for (const s of this.world.content.spots.gunshops || []) {
            // the spot is at the kerb: the marker goes on the pavement beside it
            const ox = -Math.cos(s.yaw), oz = Math.sin(s.yaw);
            let x = s.x + ox * 3.4, z = s.z + oz * 3.4, dx = ox, dz = oz;
            const a = this.world.plan.nearestRoad(x, z, 80), b = this.world.plan.nearestRoad(s.x - ox * 3.4, s.z - oz * 3.4, 80);
            if (a && b && b.dist > a.dist) { x = s.x - ox * 3.4; z = s.z - oz * 3.4; dx = -ox; dz = -oz; }
            // along the street to a stretch of pavement with no tree or lamp post in the ring
            const ax = Math.sin(s.yaw), az = Math.cos(s.yaw);
            for (const d of [0, 3.5, -3.5, 7, -7, 10.5, -10.5]) {
                const tx = x + ax * d, tz = z + az * d;
                let clear = true;
                for (const c of this.world.colliders.query(tx, tz, 4)) if (!c.parked && c.y1 - c.y0 > 1 && Math.hypot(c.x - tx, c.z - tz) < 2.6 + Math.min(c.r, 1)) { clear = false; break; }
                if (clear) { x = tx; z = tz; break; }
            }
            const m = game.activities.addMarker('gunshop', x, z, 2.2, { name: s.name, out: { x: dx, z: dz }, foot: true });
            m.use = () => this.open(m);
            m.hint = `E: ${s.name} (guns, ammunition, gunsmith, shooting range)`;
            m.hintDrive = `${s.name}: get out and walk in`;
            this.markers.push(m);
            const g = new THREE.Group();
            const sign = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.65, 0.08), [postMat, postMat, postMat, postMat, signMat, signMat]);
            sign.position.y = 3.3;
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.2, 8), postMat);
            post.position.y = 1.6;
            g.add(sign); g.add(post);
            // the sign stands at the kerb and faces up and down the street
            // (round 12: the post on the ground where it stands, not at the marker's height 2.7 m off: it stood up to 0.3 m in the air on a slope)
            { const px = x - dx * 0.9 + ax * 2.7, pz = z - dz * 0.9 + az * 2.7; g.position.set(px, this.world.groundAt(px, pz, m.y + 2) - 0.1, pz); }
            g.name = 'gunshop: sign';
            g.rotation.y = s.yaw;
            game.scene.add(g);
        }
        if (game.parked) for (const m of this.markers) game.parked.clearAround(m.x, m.z, m.r + 1.5);
        // the gun on show: its own mesh in front of a dark disc
        this.preview = new THREE.Mesh(new THREE.BufferGeometry(), gunMaterial());
        this.preview.frustumCulled = false; this.preview.visible = false;
        this.disc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 40), new THREE.MeshBasicMaterial({ color: 0x12357f, transparent: true, opacity: 0.85, toneMapped: false, fog: false }));
        this.disc.visible = false;
        game.scene.add(this.preview); game.scene.add(this.disc);
        const ui = game.ui;
        ui.on('leaveshop', () => this.close());
        const click = (e) => {
            const b = e.target.closest('[data-do]');
            if (b) this.act(b.dataset);
        };
        this.body.addEventListener('click', click);
        this.tabsEl.addEventListener('click', click);
        // pointing at a part shows what it would do to the bars
        this.body.addEventListener('mouseover', (e) => {
            const b = e.target.closest('[data-do="part"]');
            this.hoverPart(b ? b.dataset : null);
            if (this.tab === 'fin') this.hoverFin(e.target.closest('[data-do="fin"]'));
        });
    }

    get L() { return this.game.loadouts[this.game.who]; }

    open(marker) {
        const g = this.game;
        if (g.state !== 'playing' || g.mode !== 'foot') return;
        // (still getting out of the car: the sequence would pull him back from the range)
        if (g.people && g.people.seq.active) return;
        if (g.police && g.police.wanted > 0) { g.ui.message('Harbor Arms is closed to you while the police are looking for you', 3); return; }
        this.marker = marker;
        g.autosaveSoon('building');        // (walking into a shop is a safe moment)
        if (g.wantSave && g.safeToSave()) { g.wantSave = null; g.save('auto'); }
        g.state = 'gunshop';
        g.weapons.hide();
        g.input.releaseLock(); g.input.clearButtons();
        g.player.vel.set(0, 0, 0);
        $('shoptitle').textContent = marker.name || 'Harbor Arms';
        g.ui.show('gunshop');
        this.sel = this.L.current || this.L.all()[1] || GUNS[0].id;
        if (CLASSES.find((c) => c.id === gunOf(this.sel).cls).store) this.sel = this.L.all().find((id) => id && !gunOf(id).tool) || GUNS[0].id;      // (tools are sold elsewhere)
        this.cls = gunOf(this.sel).cls;
        if (this.tab === 'range') this.tab = 'guns';
        this.render();
        g.ui.showHud(false);
        // inside: the hall the shooting range uses is shown while the shop is open (the
        // walk-in store shows its own room: gunstore.js)
        if (!this.walkIn) g.range.group.visible = true;
        else g.player.setVisible(false);
        this.preview.visible = true; this.disc.visible = true;
        this.showGun();
        this.update(0);
    }

    close() {
        const g = this.game;
        if (g.state !== 'gunshop') return;
        g.state = 'playing';
        this.preview.visible = false; this.disc.visible = false;
        if (!g.range.active) g.range.group.visible = false;
        if (this.walkIn) { g.player.setVisible(true); this.walkIn = null; }
        g.headLights[1].intensity = 0;
        g.ui.hideAll();
        g.ui.showHud(true);
        g.canvas.focus();
        g.input.clearButtons();
        g.weapons.refresh();
        g.autosaveSoon('shop');
    }

    // The gun on show, with the parts fitted if it is owned (or with a part being tried).
    showGun(tryAtt = null) {
        const gun = gunOf(this.sel);
        if (!gun) return;
        const it = this.L.inv[this.sel];
        const att = tryAtt || (it ? it.att : partsOf(gun));
        const s = this.game.weapons.specOf(gun, att);
        this.preview.geometry = s.geo;
        this.preview.material = gunMatFor(s.spec, gunMaterial());
        s.geo.computeBoundingBox();
        this.box = s.geo.boundingBox;
    }

    // The shop is open: the gun turns slowly on its stand.
    update(dt) {
        this.t += dt;
        const g = this.game, cam = g.camera, R = g.range;
        cam.up.set(0, 1, 0);
        if (this.walkIn) {
            // in the store: through the player's eyes, looking at the rack, case or bench in front
            const P = g.player.pos, w = this.walkIn;
            cam.position.set(P.x, P.y + 1.6, P.z);
            cam.lookAt(w.x, w.y, w.z);
        } else {
            // the camera stands in the hall behind the shop and looks at its plain side wall
            cam.position.set(R.cx + 3, R.Y + 1.5, R.cz + 2.4);
            cam.lookAt(R.cx - 7, R.Y + 1.5, R.cz + 2.4);
        }
        if (cam.fov !== 36) { cam.fov = 36; cam.updateProjectionMatrix(); }
        cam.updateMatrixWorld();
        cam.getWorldDirection(_f);
        _r.set(1, 0, 0).applyQuaternion(cam.quaternion);
        // the left part of the picture is free of the panel: the gun goes there
        const dist = 1.7, half = Math.tan(cam.fov * Math.PI / 360) * dist * cam.aspect;
        const free = cam.aspect > 1.25 ? 0.4 : 1;
        const cx = cam.aspect > 1.25 ? -half * (1 - free) : 0;
        const b = this.box;
        const len = b ? b.max.z - b.min.z : 0.5, hgt = b ? b.max.y - b.min.y : 0.2;
        const k = Math.min(1.9, (half * 2 * free * 0.84) / len, 0.5 / hgt);
        this.preview.scale.setScalar(k);
        const yaw = Math.atan2(_r.x, _r.z) + Math.sin(this.t * 0.7) * 0.45;
        this.preview.rotation.set(0, yaw, 0);
        // centred on its own middle
        const mz = b ? (b.max.z + b.min.z) / 2 : 0, my = b ? (b.max.y + b.min.y) / 2 : 0;
        this.preview.position.copy(cam.position).addScaledVector(_f, dist).addScaledVector(_r, cx);
        this.preview.position.x -= Math.sin(yaw) * mz * k; this.preview.position.z -= Math.cos(yaw) * mz * k; this.preview.position.y -= my * k;
        this.disc.position.copy(cam.position).addScaledVector(_f, dist + 0.5).addScaledVector(_r, cx * 1.28);
        this.disc.quaternion.copy(cam.quaternion);
        this.disc.scale.setScalar(Math.min(1.5, half * free * 1.2 / 0.62));
        const L1 = g.headLights[1];
        L1.position.copy(cam.position).addScaledVector(_r, cx - 0.4); L1.position.y += 0.5;
        L1.target.position.copy(this.preview.position); L1.target.updateMatrixWorld();
        L1.intensity = 30 + 20 * g.world.sky.dusk; L1.angle = 0.6; L1.distance = 12;
        void GUN_SCALE;
    }

    // ------------------------------------------------------------------ the pages
    render() {
        const g = this.game, L = this.L;
        $('shopmoney').innerHTML = `Money: <b>${money(g.money)}</b>`;
        const tabs = [['guns', 'Guns'], ['ammo', 'Ammunition and armour'], ['smith', 'Gunsmith'], ['fin', 'Finishes'], ['range', 'Shooting range']];
        this.tabsEl.innerHTML = tabs.map(([id, n]) => `<button data-do="tab" data-v="${id}" class="${this.tab === id ? 'on' : ''}">${n}</button>`).join('');
        let h = '';
        if (this.tab === 'guns') h = this.pageGuns();
        else if (this.tab === 'ammo') h = this.pageAmmo();
        else if (this.tab === 'smith') h = this.pageSmith();
        else if (this.tab === 'fin') h = this.pageFin();
        else h = this.pageRange();
        this.body.innerHTML = h;
        // the outlines
        for (const c of this.body.querySelectorAll('canvas[data-gun]')) {
            const id = c.dataset.gun, it = L.inv[id];
            const spec = g.weapons.wheel.spec(id, it ? it.att : undefined);
            drawGun(c.getContext('2d'), spec, 4, 3, c.width - 8, c.height - 6, it ? '#f4f8ff' : 'rgba(244,248,255,0.62)');
        }
        this.showGun();
    }

    btn(what, v, label, price, on = false, extra = '') {
        const cant = price > this.game.money && !on;
        return `<button data-do="${what}" data-v="${v}" ${extra} class="${on ? 'on' : ''} ${cant ? 'cant' : ''}">${label}${price ? ` <small>${money(price)}</small>` : ''}</button>`;
    }

    bars(gun, att, base, mode = 0) {
        const st = statsOf(gun, att, mode), b0 = base ? statsOf(gun, base, mode) : null;
        let h = '<div class="bars" id="shopbars">';
        for (const [name, fn] of BARS) {
            const v = fn(st), v0 = b0 ? fn(b0) : v;
            const cls = v > v0 + 0.004 ? 'up' : v < v0 - 0.004 ? 'dn' : '';
            h += `<span>${name}</span><div class="bar"><i class="was" style="width:${(v0 * 100).toFixed(1)}%"></i><i class="now ${cls}" style="width:${(v * 100).toFixed(1)}%"></i></div>`;
        }
        return h + '</div>';
    }
    facts(gun, att, mode = 0) {
        const s = statsOf(gun, att, mode);
        return `<div class="facts"><b>${Math.round(s.dmg)}${s.pellets > 1 ? ` x ${s.pellets}` : ''}</b> damage &nbsp; <b>${s.rpm}</b> rounds a minute &nbsp; <b>${s.mag}</b> in the magazine &nbsp; <b>${Math.round(s.range)} m</b> &nbsp; reload <b>${s.reload.toFixed(1)} s</b>${s.shells ? ' a shell' : ''} &nbsp; <b>${gun.wt} kg</b> &nbsp; ${gun.modes.join(' / ')}</div>`;
    }

    pageGuns() {
        const L = this.L, gun = gunOf(this.sel);
        let h = '<div class="classes">';
        for (const c of CLASSES) if (c.id !== 'hands' && !c.store) h += `<button data-do="cls" data-v="${c.id}" class="${this.cls === c.id ? 'on' : ''}">${c.name} <small>${L.owned(c.id).length}/${GUNS.filter((x) => x.cls === c.id).length}</small></button>`;
        h += '</div><div class="cards">';
        for (const x of GUNS) {
            if (x.cls !== this.cls) continue;
            const own = L.has(x.id);
            h += `<button data-do="sel" data-v="${x.id}" class="card ${this.sel === x.id ? 'on' : ''} ${own ? 'own' : ''}"><canvas data-gun="${x.id}" width="150" height="46"></canvas><span class="nm">${gunName(x)}</span><span class="pr">${own ? 'owned' : money(x.$)}</span></button>`;
        }
        h += '</div>';
        if (gun) {
            const own = L.has(gun.id), it = L.inv[gun.id];
            h += `<div class="detail"><h3>${gunName(gun)} <small>${className(gun)} &middot; ${CALIBRES[gun.cal].name}</small></h3>${this.facts(gun, own ? it.att : null)}${this.bars(gun, own ? it.att : null, null)}<div class="opts">`;
            if (gun.ex) h += this.exButtons(gun);      // (explosives: one at a time, up to what can be carried)
            else if (own) h += `${this.btn('equip', gun.id, L.current === gun.id ? 'In your hands' : 'Take it in hand', 0, L.current === gun.id)}${gun.melee ? '' : this.btn('tosmith', gun.id, 'To the gunsmith', 0) + this.btn('ammo', `${gun.cal}|1`, `${CALIBRES[gun.cal].name}: ${CALIBRES[gun.cal].pack > 1 ? `box of ${CALIBRES[gun.cal].pack}` : 'one'}`, CALIBRES[gun.cal].price)}`;
            else h += this.btn('buy', gun.id, gun.melee ? `Buy the ${gun.model.toLowerCase()}` : `Buy the ${gun.model} with two boxes of ${CALIBRES[gun.cal].name}`, gun.$);
            h += '</div></div>';
        }
        return h;
    }

    // An explosive (game/ordnance.js): how many are carried, buy one or fill up, take it in hand.
    exButtons(gun) {
        const L = this.L, c = CALIBRES[gun.cal], have = L.ammo[gun.cal] || 0, room = c.cap - have;
        let h = `<span class="have">${have} / ${c.cap}</span> `;
        h += room > 0 ? this.btn('exbuy', `${gun.id}|1`, 'Buy one', c.price) + (room > 1 ? this.btn('exbuy', `${gun.id}|0`, `Fill up (${room})`, room * c.price) : '') : '<span class="small">all you can carry</span>';
        if (L.has(gun.id)) h += this.btn('equip', gun.id, L.current === gun.id ? 'In your hands' : 'Take it in hand', 0, L.current === gun.id);
        return h + `<div class="small">${EX_TEXT[gun.ex] || ''}</div>`;
    }

    pageAmmo() {
        const L = this.L, g = this.game;
        const cals = [];
        for (const x of GUNS) if (L.has(x.id) && (!x.melee || x.ex) && !cals.includes(x.cal)) cals.push(x.cal);
        let h = '<div class="rows">';
        for (const cal of cals) {
            const c = CALIBRES[cal], have = L.ammo[cal] || 0, room = c.cap - have;
            const fill = Math.ceil(room / c.pack) * c.price;
            const users = GUNS.filter((x) => x.cal === cal && L.has(x.id)).map((x) => x.model).join(', ');
            h += `<div class="row"><div><b>${c.name}</b> <span class="small">${users}</span><br><span class="have">${have} / ${c.cap}</span></div><div class="opts">${room > 0 ? this.btn('ammo', `${cal}|1`, c.pack > 1 ? `Box of ${c.pack}` : 'One', c.price) + this.btn('ammo', `${cal}|0`, 'Fill up', fill) : '<span class="small">all you can carry</span>'}</div></div>`;
        }
        const need = Math.ceil(100 - L.armour);
        h += `<div class="row"><div><b>Body armour</b> <span class="small">takes most of a hit while it lasts</span><br><span class="have">${Math.round(L.armour)} / 100</span></div><div class="opts">${need > 0 ? this.btn('armour', 1, 'Body armour', need * ARMOUR_PRICE) : '<span class="small">as new</span>'}</div></div>`;
        const heal = Math.ceil(100 - L.health);
        h += `<div class="row"><div><b>First aid</b> <span class="small">health also comes back by itself out of trouble</span><br><span class="have">${Math.round(L.health)} / 100</span></div><div class="opts">${heal > 0 ? this.btn('heal', 1, 'First aid kit', Math.ceil(heal * HEAL_PRICE)) : '<span class="small">in good health</span>'}</div></div>`;
        // hand grenades (N throws them: game/ordnance.js); the other explosives are under Guns, Explosives
        const have = L.ammo.frag || 0;
        h += `<div class="row"><div><b>M67 hand grenade</b> <span class="small">N throws it (hold to cook); it brings walls down. More explosives under Guns, Explosives</span><br><span class="have">${have} / ${GRENADE_MAX}</span></div><div class="opts">${have < GRENADE_MAX ? this.btn('grenade', 1, 'One grenade', GRENADE_PRICE) + this.btn('grenade', 4, 'Box of four', GRENADE_PRICE * 4) : '<span class="small">all you can carry</span>'}</div></div>`;
        void g;
        return h + '</div>';
    }

    pageSmith() {
        const L = this.L;
        const owned = L.all().filter((x) => x && !gunOf(x).melee);
        if (!L.has(this.sel) || gunOf(this.sel).melee) this.sel = L.current && !gunOf(L.current).melee ? L.current : owned[0];
        const gun = gunOf(this.sel), it = L.inv[this.sel];
        let h = '<div class="classes">';
        for (const id of owned) h += `<button data-do="sel" data-v="${id}" class="${this.sel === id ? 'on' : ''}">${gunName(gunOf(id))}</button>`;
        h += '</div>';
        if (!gun || !it) return h + '<p>Buy a gun first.</p>';
        const slots = slotsOf(gun);
        h += `<div class="detail"><h3>${gunName(gun)} <small>${className(gun)} &middot; ${CALIBRES[gun.cal].name}</small></h3>${this.facts(gun, it.att, it.mode)}`;
        h += `<div class="legend"><i class="was"></i> as it left the factory &nbsp; <i class="now"></i> as built &nbsp; <i class="now up"></i> better &nbsp; <i class="now dn"></i> worse</div>`;
        h += this.bars(gun, it.att, partsOf(gun), it.mode);
        h += '</div><div class="slots">';
        const keys = Object.keys(slots);
        if (!keys.length) h += '<p>This gun takes no attachments.</p>';
        for (const slot of keys) {
            h += `<div class="group"><h3>${SLOT_NAMES[slot]}</h3><div class="opts">`;
            for (const p of slots[slot]) {
                const have = it.have[slot].includes(p), on = it.att[slot] === p;
                h += this.btn('part', `${slot}|${p}`, partName(gun, slot, p), have ? 0 : partPrice(gun, slot, p), on, `data-slot="${slot}" data-part="${p}"`);
            }
            h += '</div></div>';
        }
        return h + '</div>';
    }

    // Finishes (gunfinish.js): pointing at one shows it on the gun on show.
    pageFin() {
        const L = this.L;
        const owned = L.all().filter((x) => x && !gunOf(x).melee);      // (guns: not what is swung or poured)
        if (!owned.includes(this.sel)) this.sel = owned.includes(L.current) ? L.current : owned[0];
        const gun = gunOf(this.sel), it = L.inv[this.sel];
        let h = '<div class="classes">';
        for (const id of owned) h += `<button data-do="sel" data-v="${id}" class="${this.sel === id ? 'on' : ''}">${gunName(gunOf(id))}</button>`;
        h += '</div>';
        if (!gun || !it) return h + '<p>Buy a gun first.</p>';
        return h + `<div class="detail"><h3>${gunName(gun)} <small>finishes: point at one to see it, choose it to buy it</small></h3></div>` + finishPage(it, (...a) => this.btn(...a), it.att.laser === 'laser');
    }
    hoverFin(b) {
        const key = b ? `${b.dataset.k}|${b.dataset.v}` : '';
        if (key === this.hoverKey) return;
        this.hoverKey = key;
        const it = this.L.inv[this.sel];
        if (!it) return;
        if (!b) { this.showGun(); return; }
        const f = finWith(it, { k: b.dataset.k, v: b.dataset.v });
        const att = { ...it.att };
        if (isFactory(f)) delete att.fin; else att.fin = f;
        this.showGun(att);
    }

    pageRange() {
        const g = this.game, best = (g.progress.range && g.progress.range.best) || 0;
        return `<div class="detail"><h3>The range out back</h3>
            <p>Sixty seconds, steel targets from ten to fifty metres that stand up for a few seconds each. The closer to the middle and the further away, the more a hit scores. Ammunition is on the house while you are on the range; nobody outside hears a thing.</p>
            <p>Best score: <b>${best}</b> &nbsp; Prize money: a dollar a point, up to $400.</p>
            <div class="opts">${this.btn('range', 1, 'Shoot a round on the range', RANGE_PRICE)}</div></div>`;
    }

    // Pointing at a part: the bars show the gun with it (the mesh too).
    hoverPart(d) {
        if (this.tab !== 'smith') return;
        const key = d ? `${d.slot}|${d.part}` : '';
        if (key === this.hoverKey) return;
        this.hoverKey = key;
        const gun = gunOf(this.sel), it = this.L.inv[this.sel];
        if (!gun || !it) return;
        const att = d ? { ...it.att, [d.slot]: d.part } : it.att;
        const el = $('shopbars');
        if (el) el.outerHTML = this.bars(gun, att, d ? it.att : partsOf(gun), it.mode);
        this.showGun(att);
    }

    pay(price) {
        const g = this.game;
        if (price > g.money) {
            g.ui.message(`Not enough money: that costs ${money(price)}`, 2.5);
            if (g.audio) g.audio.beep(3);
            return false;
        }
        g.money -= price;
        if (g.audio && price > 0) g.audio.cash();
        return true;
    }

    act(d) {
        const g = this.game, L = this.L, what = d.do, v = d.v;
        if (what === 'tab') this.tab = v;
        else if (what === 'cls') { this.cls = v; const own = L.owned(v); this.sel = own[0] || GUNS.find((x) => x.cls === v).id; }
        else if (what === 'sel') this.sel = v;
        else if (what === 'tosmith') { this.sel = v; this.tab = 'smith'; }
        else if (what === 'buy') {
            const gun = gunOf(v);
            if (!gun || L.has(v) || !this.pay(gun.$)) return;
            L.give(v, 2);
            g.weapons.equip(v, true);
            g.ui.message(`${gunName(gun)}: yours`, 2);
        } else if (what === 'equip') g.weapons.equip(v, true);
        else if (what === 'ammo') {
            const [cal, boxes] = v.split('|'), c = CALIBRES[cal];
            const room = c.cap - (L.ammo[cal] || 0);
            if (room <= 0) return;
            const n = boxes === '0' ? Math.ceil(room / c.pack) : 1;
            if (!this.pay(n * c.price)) return;
            L.addAmmo(cal, n * c.pack);
        } else if (what === 'armour') {
            const need = Math.ceil(100 - L.armour);
            if (need <= 0 || !this.pay(need * ARMOUR_PRICE)) return;
            L.armour = 100;
        } else if (what === 'heal') {
            const need = Math.ceil(100 - L.health);
            if (need <= 0 || !this.pay(Math.ceil(need * HEAL_PRICE))) return;
            L.health = 100;
        } else if (what === 'grenade') {
            if (g.ordnance) g.ordnance.migrate();
            const n = Math.min(Number(v), GRENADE_MAX - (L.ammo.frag || 0));
            if (n <= 0 || !this.pay(n * GRENADE_PRICE)) return;
            if (!L.has('m67')) L.give('m67', 0);
            L.addAmmo('frag', n);
        } else if (what === 'exbuy') {
            // an explosive: one, or as many as can be carried (game/ordnance.js)
            const [id, k] = v.split('|'), gun = gunOf(id);
            if (!gun || !gun.ex) return;
            const c = CALIBRES[gun.cal], room = c.cap - (L.ammo[gun.cal] || 0);
            const n = k === '0' ? room : Math.min(1, room);
            if (n <= 0 || !this.pay(n * c.price)) return;
            if (!L.has(id)) L.give(id, 0);
            L.addAmmo(gun.cal, n);
            g.ui.message(`${gun.model}: ${L.ammo[gun.cal]} carried`, 2);
        } else if (what === 'part') {
            const gun = gunOf(this.sel), it = L.inv[this.sel];
            if (!gun || !it || it.att[d.slot] === d.part) return;
            const have = it.have[d.slot].includes(d.part);
            if (!have && !this.pay(partPrice(gun, d.slot, d.part))) return;
            g.weapons.setPart(this.sel, d.slot, d.part);
            this.hoverKey = null;
            void magSize;
        } else if (what === 'fin') {
            if (!finishBuy(L, this.sel, { k: d.k, v: v }, (p) => this.pay(p))) return;
            if (this.sel === L.current) g.weapons.refresh();
            this.hoverKey = null;
        } else if (what === 'range') {
            if (!g.range) return;
            if (!this.pay(RANGE_PRICE)) return;
            const m = this.marker;
            this.close();
            g.range.start(m);
            return;
        }
        this.render();
        g.autosaveSoon('bought');
    }
}
