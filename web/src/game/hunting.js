// Hunting: a cabin in each forest of Cedar Fork (Blackpine Forest, Millbrook, North
// Hollow), found by rule: a forest lot with a road along it, a few hundred metres from
// the district's ranger station or sawmill. E at the cabin starts a hunt (the rifle in
// hand, the way to the nearest deer or boar on the map); deer and boar shot in the wild
// are bagged and paid for at any cabin ($350 a deer, $250 a boar, a fifth more for a
// clean head shot). In the forests shooting is lawful at any time; in the farmland only
// during a hunt. On the maps: "Hunting cabins".
//
// For other code (game.hunting):
//   hunting.cabins                 [{ x, z, name, mx, mz }]
//   hunting.active                 the cabin the running hunt started from, or null
//   hunting.bag                    what has been shot and not yet sold: [{ name, pay }]
//   hunting.bagged(animal, head)   called by the animals (world/animals/animals.js)
//   hunting.legalHere(pos)         may a gun be fired here without it being a crime?

import * as THREE from 'three';
import { DISTRICTS } from '../world/plan.js';
import { part, merge, BOX } from '../core/geom.js';
import { rate } from './prices.js';

const COLOR = 0xd9a35b;

export class Hunting {
    constructor(game) {
        this.game = game;
        this.world = game.world;
        this.perfName = 'hunting';
        this.cabins = [];
        this.active = null;
        this.bag = [];
        this.earned = 0;
        this.group = new THREE.Group();
        this.group.name = 'hunting cabins';
        game.scene.add(this.group);
        this.findCabins();
        this.buildCabins();
        if (game.ui && game.ui.mapCategory) {
            game.ui.mapCategory('hunting', {
                name: 'Hunting cabins', kind: 'hunting cabin', color: '#d9a35b', icon: 'antlers',
                draw: (c) => {
                    // a deer's head with antlers
                    c.beginPath(); c.ellipse(0, 0.3, 0.32, 0.5, 0, 0, Math.PI * 2); c.fill();
                    c.lineWidth = 0.16; c.strokeStyle = c.fillStyle; c.lineCap = 'round';
                    c.beginPath();
                    for (const s of [-1, 1]) { c.moveTo(s * 0.15, -0.1); c.lineTo(s * 0.55, -0.75); c.moveTo(s * 0.4, -0.5); c.lineTo(s * 0.85, -0.45); c.moveTo(s * 0.3, -0.32); c.lineTo(s * 0.1, -0.8); }
                    c.stroke();
                },
            });
        }
        if (game.world.farCull) game.world.farCull.watch(this.group);
    }

    // ------------------------------------------------------------------ where
    findCabins() {
        const W = this.world, places = (W.content && W.content.places) || [];
        const seen = new Set();
        for (const p of places) {
            if (p.name !== 'ranger' && p.name !== 'sawmill') continue;
            const ds = DISTRICTS[p.district];
            if (!ds || seen.has(ds.id)) continue;
            const lots = W.lotsNear(p.x, p.z, 700, (l) => l.landUse === 'forest' && l.lot !== p.lot && l.county === 2 && !!(l.roads.north || l.roads.south || l.roads.east || l.roads.west), 120);
            let best = null, bs = 1e9;
            for (const l of lots) {
                const d = Math.hypot(l.x - p.x, l.z - p.z);
                if (d < 160) continue;
                const s = Math.abs(d - 260);
                if (s < bs && l.w > 24 && l.d > 24) { bs = s; best = l; }
            }
            if (!best) continue;
            seen.add(ds.id);
            // the cabin a little in from the road, the marker between it and the road
            const r = best.roads;
            let nx = 0, nz = 0, half = 0;
            if (r.north) { nz = -1; half = best.d / 2; } else if (r.south) { nz = 1; half = best.d / 2; } else if (r.west) { nx = -1; half = best.w / 2; } else { nx = 1; half = best.w / 2; }
            const x = best.x + nx * (half - 9), z = best.z + nz * (half - 9);
            const mx = best.x + nx * (half - 3), mz = best.z + nz * (half - 3);
            this.cabins.push({ x, z, y: W.groundAt(x, z), mx, mz, my: W.groundAt(mx, mz), yaw: Math.atan2(nx, nz), name: `${ds.name} Hunting Cabin`, district: ds.name, r: 3.2 });
        }
    }

    buildCabins() {
        const parts = [];
        const logs = 0x6a4a30, dark = 0x3a2a1c, roof = 0x3a3e38, stone = 0x8a8478;
        for (const c of this.cabins) {
            const g = new THREE.Group();
            const P = (geo, color, x, y, z, rx, ry, rz, sx, sy, sz) => {
                const q = part(geo, color, x, y, z, rx, ry, rz, null, sx, sy, sz);
                // into the cabin's place and facing
                q.applyMatrix4(new THREE.Matrix4().makeRotationY(c.yaw)).translate(c.x, c.y, c.z);
                parts.push(q);
            };
            // walls of logs (a few courses that stand out), a porch towards the road, a gable roof
            for (let k = 0; k < 6; k++) {
                const y = 0.25 + k * 0.5, s = k % 2 ? 1.0 : 0.96;
                P(BOX, k % 2 ? logs : 0x5e4028, 0, y, 0, 0, 0, 0, 6.4 * s, 0.5, 5.2 * s);
            }
            P(BOX, stone, 0, -0.45, 0, 0, 0, 0, 6.8, 1.0, 5.6);           // (round 12: the footing a metre deep: on a slope its low side stood in the air)
            P(BOX, dark, 0.9, 1.05, 2.62, 0, 0, 0, 1.0, 2.0, 0.08);         // door
            P(BOX, 0xd8c890, -1.6, 1.6, 2.62, 0, 0, 0, 1.0, 0.8, 0.06);    // window (lit)
            P(BOX, 0x7a5a3c, 0, 0.0, 3.6, 0, 0, 0, 6.4, 0.5, 2.0);         // porch (round 12: its top where it was, its foot 25 cm down)
            for (const s of [-1, 1]) P(BOX, 0x5a3e28, s * 3.0, 1.2, 4.5, 0, 0, 0, 0.18, 2.9, 0.18);
            P(BOX, roof, 0, 3.75, 3.7, -0.12, 0, 0, 6.8, 0.12, 2.1);       // porch roof
            for (const s of [-1, 1]) P(BOX, roof, 0, 3.75, s * 1.4, s * -0.62, 0, 0, 7.0, 0.16, 3.6);
            P(BOX, logs, 0, 3.6, 0, 0, 0, 0, 6.0, 1.2, 0.6);
            P(BOX, stone, -2.4, 3.6, -1.2, 0, 0, 0, 0.8, 2.6, 0.8);        // chimney
            // a pair of antlers over the door, a sign board
            P(BOX, 0xe0d4b4, 0, 2.95, 2.68, 0, 0, 0, 1.6, 0.4, 0.06);
            P(BOX, 0xc8b898, -0.35, 3.35, 2.7, 0, 0, 0.6, 0.06, 0.55, 0.06);
            P(BOX, 0xc8b898, 0.35, 3.35, 2.7, 0, 0, -0.6, 0.06, 0.55, 0.06);
            // the colliders: walls and porch posts
            const W = this.world;
            const ax = Math.abs(Math.sin(c.yaw)) > 0.5;
            if (W.colliders) W.colliders.addBox(c.x, c.z, ax ? 2.7 : 3.3, ax ? 3.3 : 2.7, c.y - 1, c.y + 4.5);
            void g;
        }
        if (parts.length) {
            const geo = merge(parts);
            const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }));
            mesh.castShadow = true; mesh.receiveShadow = true;
            mesh.name = 'hunting cabins';
            this.group.add(mesh);
        }
        // the markers: a ring and a beam where a hunt starts and the bag is sold
        const A = this.game.activities;
        const ringGeo = (A && A.ringGeo) || new THREE.TorusGeometry(1, 0.08, 6, 40).rotateX(Math.PI / 2);
        const beamGeo = (A && A.beamGeo) || new THREE.CylinderGeometry(1, 1, 60, 20, 1, true).translate(0, 30, 0);
        const ringMat = new THREE.MeshBasicMaterial({ color: COLOR, toneMapped: false, transparent: true, opacity: 0.9 });
        const beamMat = A && A.beamMaterial ? A.beamMaterial(COLOR) : new THREE.MeshBasicMaterial({ color: COLOR, transparent: true, opacity: 0.2, depthWrite: false });
        this.markers = this.cabins.map((c) => {
            const ring = new THREE.Mesh(ringGeo, ringMat); ring.scale.setScalar(c.r); ring.position.set(c.mx, c.my + 0.25, c.mz);
            const beam = new THREE.Mesh(beamGeo, beamMat); beam.scale.set(c.r * 0.55, 1, c.r * 0.55); beam.position.set(c.mx, c.my + 0.1, c.mz);
            this.group.add(ring); this.group.add(beam);
            return { ring, beam };
        });
    }

    // ------------------------------------------------------------------ the law
    legalHere(pos) {
        const W = this.world;
        if (W.countyAt(pos.x, pos.z) !== 2) return false;
        const ds = DISTRICTS[W.plan.district(pos.x, pos.z)];
        if (!ds) return false;
        if (ds.kind === 'forest' || ds.kind === 'woods') return true;
        return !!this.active && ds.kind === 'farm';
    }

    bagged(a, head) {
        const sp = a.sp;
        if (!sp.game || !sp.wild) return;
        const pay = Math.round(rate('reward', sp.game * (head ? 1.2 : 1)));      // (round 31: 2026 dollars, prices.js: species.js keeps the old figure)
        this.bag.push({ name: sp.name, key: sp.key, pay });
        const ui = this.game.ui;
        if (ui) ui.toast(`${sp.name.charAt(0).toUpperCase() + sp.name.slice(1)} bagged${head ? ' (clean shot)' : ''}: *$${pay}* at a hunting cabin`, { kind: 'mission', icon: 'check', secs: 4, key: 'hunt' });
    }

    // ------------------------------------------------------------------ the frame
    update(dt, game) {
        const P = game.playerPos(), ui = game.ui;
        const k = 0.85 + 0.15 * Math.sin(game.realTime * 4);
        const busy = game.activities && game.activities.current;
        let inC = null;
        this.cabins.forEach((c, i) => {
            const m = this.markers[i];
            m.ring.visible = m.beam.visible = !busy;
            m.ring.scale.setScalar(c.r * k);
            if (!busy && Math.hypot(P.x - c.mx, P.z - c.mz) < c.r + 1 && Math.abs(P.y - c.my) < 5) inC = c;
        });
        if (inC) {
            if (game.mode !== 'foot') ui.hint('Get out to go into the cabin');
            else {
                const sum = this.bag.reduce((s, b) => s + b.pay, 0);
                const what = this.bagText();
                ui.hint(this.bag.length ? `E: sell ${what} ($${sum})` : this.active ? 'E: call off the hunt' : `E: hunt deer and boar with a rifle (${inC.name})`);
                if (game.input.consume('start')) {
                    if (this.bag.length) this.sell(sum, what);
                    else if (this.active) this.end('Hunt called off');
                    else this.start(inC);
                }
            }
        }
        if (this.active) {
            const c = this.active;
            const far = Math.hypot(P.x - c.x, P.z - c.z);
            this.missionHtml = `<b>Hunting</b> · ${this.bag.length ? `bagged: ${this.bagText()}` : 'deer and boar in the woods round the cabin'}${far > 600 ? ' · back to a cabin to be paid' : ''}`;
            ui.mission(this.missionHtml);
            if (far > 3000) this.end('Too far from the hunting grounds: the hunt is over');
            // the way: to the nearest deer or boar, until something is bagged, then back
            this.navT = (this.navT || 0) - dt;
            if (this.navT <= 0 && game.nav) {
                this.navT = 3;
                if (this.bag.length) game.nav.setWaypoint(c.mx, c.mz, c.name, { objective: true, beam: false, quiet: true, radius: 4 });
                else {
                    const t = this.nearestGame(P);
                    if (t) game.nav.setWaypoint(t.x, t.z, `${t.sp.name}`, { objective: true, beam: false, quiet: true, radius: 30 });
                }
            }
        }
    }

    bagText() {
        const n = {};
        for (const b of this.bag) n[b.name] = (n[b.name] || 0) + 1;
        return Object.entries(n).map(([k, v]) => `${v} ${k}${v > 1 && !k.endsWith('deer') ? 's' : ''}`).join(', ');
    }

    nearestGame(P) {
        const A = this.game.animals;
        if (!A) return null;
        let best = null, bd = 1500 * 1500;
        for (const a of A.list) {
            if (a.dead || !a.sp || !a.sp.game) continue;
            const d = (a.x - P.x) ** 2 + (a.z - P.z) ** 2;
            if (d < bd) { bd = d; best = a; }
        }
        return best;
    }

    start(c) {
        const g = this.game;
        this.active = c;
        this.navT = 0;
        if (g.weapons) { if (!g.weapons.equip('r700', true)) g.weapons.equip('mosin', true); }
        g.ui.big('HUNTING', 2);
        g.ui.message('Deer and boar live in the woods round here; deer come out at dusk and dawn. Shots here are lawful. Bring what you bag back to a cabin.', 6);
        if (g.audio) g.audio.click();
    }

    sell(sum, what) {
        const g = this.game;
        g.money += sum;
        this.earned += sum;
        this.bag.length = 0;
        if (g.audio) g.audio.cash();
        g.ui.toast(`Sold ${what}: *+$${sum}*`, { kind: 'money', icon: 'cash', secs: 4 });
        if (this.active) this.end(null);
        if (g.autosaveSoon) g.autosaveSoon('hunt');
    }

    end(msg) {
        const g = this.game;
        this.active = null;
        this.missionHtml = null;
        if (g.nav) g.nav.clear('objective');
        g.ui.mission(null);
        if (msg) g.ui.message(msg, 3);
    }

    blips(out) {
        for (const c of this.cabins) out.push({ x: c.mx, z: c.mz, color: '#d9a35b', size: 5, edge: false, cat: 'hunting', icon: 'antlers', label: c.name, kind: 'hunting cabin: rifle hunts for deer and boar, paid by the head' });
    }
}

export function installHunting(game) {
    const h = new Hunting(game);
    game.hunting = h;
    // (the activities clear the mission panel every frame when none of theirs runs: a hunt keeps it)
    const ui = game.ui;
    if (ui && ui.mission) {
        const mission = ui.mission.bind(ui);
        ui.mission = (text) => (!text && h.active && h.missionHtml && !(game.activities && game.activities.current) ? mission(h.missionHtml) : mission(text));
    }
    game.systems.push(h);
    return h;
}
