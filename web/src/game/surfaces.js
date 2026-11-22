// What a bullet has hit, and what that looks and sounds like.
//
// The world's colliders say little about what they are made of, so the surface is
// worked out where the bullet lands: a tree is wood below and leaves above; street
// furniture is steel, timber or concrete by its kind; a wall takes the material of its
// building's facade style (curtain glass, brick, plaster and concrete, corrugated
// steel, timber), and its windows are glass where the facade's bays put them; the
// ground is asphalt on and beside a road, sand by the sea, earth elsewhere.
//
// Each surface answers differently (README, "Shooting feedback"): metal throws bright
// sparks with streaks and a flash, lights the surface round it and now and then
// whines; concrete and brick give dust and chips; wood splinters; glass throws shards;
// earth throws clods; leaves fall from foliage; water stands up in a column and
// spreads in rings. Each leaves its own mark.

import { FAC, FAC_INFO } from '../world/styles.js';
import { D, ROAD, ROAD_BY_ID } from '../world/plan.js';
import { PROP } from '../world/lots.js';
import { HOLE } from './gunfx.js';

const CELL = 64;
const STYLE_SURF = [];
for (const k of ['GLASS_BLUE', 'GLASS_TEAL', 'DARK_GOLD']) STYLE_SURF[FAC[k]] = 'glass';
for (const k of ['OFFICE', 'MODERN', 'HOTEL', 'STUCCO', 'CONCRETE', 'ROOF', 'SHOP0', 'SHOP1', 'SHOP2', 'SHOP3']) STYLE_SURF[FAC[k]] = 'concrete';
for (const k of ['BRICK_RED', 'BRICK_BROWN', 'FACTORY']) STYLE_SURF[FAC[k]] = 'brick';
for (const k of ['METAL_SHED', 'HANGAR']) STYLE_SURF[FAC[k]] = 'metal';
for (const k of ['HOUSE', 'WOOD']) STYLE_SURF[FAC[k]] = 'wood';
// (the styles of the suburbs and the farms)
for (const k of ['RANCH', 'BARN']) STYLE_SURF[FAC[k]] = 'wood';
for (const k of ['HOUSE_BRICK']) STYLE_SURF[FAC[k]] = 'brick';
for (const k of ['STRIP_MALL', 'PETROL']) STYLE_SURF[FAC[k]] = 'concrete';
for (const k of ['SILO', 'FARM_SHED']) STYLE_SURF[FAC[k]] = 'metal';
const frac = (v) => v - Math.floor(v);

export class Surfaces {
    constructor(world) {
        this.world = world;
        this.plan = world.plan;
        // the buildings by where they stand, so that a wall can be asked for its facade
        // (the land is built as the player goes: world.content.boxes grows, and the new
        // ones are taken in when a wall is next asked about)
        this.cells = new Map();
        this.src = null; this.seen = 0;
        this.take();
        this.wood = new Set([PROP.BENCH, PROP.LIFEGUARD]);
        this.stone = new Set([PROP.BARRIER, PROP.CONE, PROP.UMBRELLA]);
    }

    take() {
        const src = this.world.content.boxes || [];
        if (src === this.src && src.length === this.seen) return;
        for (let n = src === this.src ? this.seen : 0; n < src.length; n++) {
            const b = src[n];
            const i0 = Math.floor((b.x - b.w / 2 - 1) / CELL), i1 = Math.floor((b.x + b.w / 2 + 1) / CELL);
            const j0 = Math.floor((b.z - b.d / 2 - 1) / CELL), j1 = Math.floor((b.z + b.d / 2 + 1) / CELL);
            for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
                const k = (i + 512) * 1024 + (j + 512);
                let c = this.cells.get(k);
                if (!c) { c = []; this.cells.set(k, c); }
                c.push(b);
            }
        }
        this.src = src; this.seen = src.length;
    }

    // The building whose wall or roof is at a point (the smallest, if several), or null.
    boxAt(x, y, z) {
        this.take();
        const c = this.cells.get((Math.floor(x / CELL) + 512) * 1024 + (Math.floor(z / CELL) + 512));
        if (!c) return null;
        let best = null, ba = 1e18;
        for (let n = 0; n < c.length; n++) {
            const b = c[n];
            if (Math.abs(x - b.x) > b.w / 2 + 0.4 || Math.abs(z - b.z) > b.d / 2 + 0.4 || y < b.y0 - 0.5 || y > b.y0 + b.h + 0.6) continue;
            const a = b.w * b.d;
            if (a < ba) { ba = a; best = b; }
        }
        return best;
    }

    // The surface of a hit on a static collider (H: the hit of weapons.cast()).
    ofStatic(H) {
        const c = H.ref;
        if (c.tree) return (H.y - c.y0) > (c.y1 - c.y0) * 0.45 ? 'foliage' : 'wood';
        if (c.prop) return this.wood.has(c.prop.type) ? 'wood' : this.stone.has(c.prop.type) ? 'concrete' : 'metal';
        const b = this.boxAt(H.x, H.y, H.z);
        const dist = this.plan.district(H.x, H.z);
        const works = dist === D.HARBORSIDE || dist === D.RUSTBELT || dist === D.AIRFIELD;
        if (!b) return works ? 'metal' : 'concrete';       // containers, tanks, stacks; walls, rocks, piers
        const base = STYLE_SURF[b.style] || 'concrete';
        if (H.ny > 0.7) return base === 'metal' ? 'metal' : 'concrete';           // a roof
        const info = FAC_INFO[b.style];
        const up = H.y - (b.y0 + b.bury);
        if (b.style >= FAC.SHOP0 && b.style <= FAC.SHOP3) return up > 0.7 && up < 3.1 ? 'glass' : 'concrete';
        if (base === 'glass') return up < 0.5 ? 'concrete' : 'glass';
        if (!info || info.glass < 0.25) return base;
        // a window, where the facade's bays put one
        const along = Math.abs(H.nx) > Math.abs(H.nz) ? H.z - b.z + b.d / 2 : H.x - b.x + b.w / 2;
        const u = frac(along / info.bayW), v = frac(up / info.floorH);
        return u > 0.24 && u < 0.76 && v > 0.34 && v < 0.8 ? 'glass' : base;
    }

    // The surface of the ground at a point.
    ofGround(x, y, z) {
        const nr = this.plan.nearestRoad(x, z, 24);
        if (nr) {
            // half the road and its pavement, from the road's own class (a dirt track is earth)
            const c = ROAD_BY_ID[nr.edge.cls], w = c ? c.width / 2 + c.walk : 4;
            if (nr.dist < w) return c && c.id === ROAD.DIRT.id ? 'earth' : 'asphalt';
        }
        if (y < 2.4) return 'sand';
        return 'earth';
    }

    // What the bullet throws up, the mark it leaves and its sound (from where it hits:
    // sound.at(H), the spatial pool). d: the bullet's direction; near: 1 beside the
    // camera, down to 0.15 far off; night: 0 by day to 1.
    // Returns the surface (for the tests and for whoever wants to know).
    impact(fx, sound, surf, H, dx, dy, dz, near, night) {
        const x = H.x, y = H.y, z = H.z, nx = H.nx, ny = H.ny, nz = H.nz;
        const far = near < 0.3;
        switch (surf) {
            case 'metal': {
                fx.flash(x + nx * 0.03, y + ny * 0.03, z + nz * 0.03, nx, ny, nz, 0.16 + Math.random() * 0.1, 0.045);
                fx.spark(x, y, z, nx, ny, nz, far ? 5 : 10, 11, 0.26, 0xfff3c4);
                if (!far) fx.spark(x, y, z, nx, ny, nz, 4, 5, 0.42, 0xffa040);
                fx.glow(x, y, z, nx, ny, nz, 0xffc070, 1.3 + night * 1.5, 0.08, 0.3 + 0.7 * night);
                if (!far) fx.puff(x + nx * 0.08, y + ny * 0.08, z + nz * 0.08, 0x9a9690, 0.1, 0.5, 0.22, 3.5, 0.6);
                fx.hole(x, y, z, nx, ny, nz, 0.11 + Math.random() * 0.03, HOLE.metal, 0.08, 0.07, 0.07);
                sound.at(H).hit('metal', 0.9);
                // a glancing hit sings as it leaves
                if (Math.random() < (Math.abs(dx * nx + dy * ny + dz * nz) < 0.6 ? 0.45 : 0.14)) sound.at(H).ricochet(1);
                break;
            }
            case 'concrete':
                fx.puff(x + nx * 0.1, y + ny * 0.1, z + nz * 0.1, 0xc9c4b8, 0.16, 0.75, 0.5, 3.6, 0.35);
                fx.burst(x, y, z, nx, ny, nz, far ? 3 : 7, 0xb4afa4, 3.2, 0.028, 9.8, 0.5, 0.8);
                if (Math.random() < 0.3) fx.spark(x, y, z, nx, ny, nz, 2, 6, 0.16, 0xffe2a0);
                fx.hole(x, y, z, nx, ny, nz, 0.16 + Math.random() * 0.06, HOLE.concrete, 0.2, 0.2, 0.2);
                sound.at(H).hit('wall', 0.8);
                break;
            case 'brick':
                fx.puff(x + nx * 0.1, y + ny * 0.1, z + nz * 0.1, 0xb07a66, 0.17, 0.8, 0.52, 3.6, 0.3);
                fx.burst(x, y, z, nx, ny, nz, far ? 3 : 7, 0x94483a, 3.0, 0.032, 9.8, 0.55, 0.8);
                if (!far) fx.burst(x, y, z, nx, ny, nz, 3, 0xcdbfb0, 2.2, 0.02, 9.8, 0.45, 0.9);
                fx.hole(x, y, z, nx, ny, nz, 0.2 + Math.random() * 0.07, HOLE.brick, 0.26, 0.16, 0.14);
                sound.at(H).hit('wall', 0.8);
                break;
            case 'wood':
                fx.burst(x, y, z, nx, ny, nz, far ? 3 : 8, 0xcda571, 3.4, 0.011, 8, 0.6, 0.9, 5);
                if (!far) fx.puff(x + nx * 0.08, y + ny * 0.08, z + nz * 0.08, 0xd9c7a4, 0.1, 0.5, 0.3, 3, 0.3);
                fx.hole(x, y, z, nx, ny, nz, 0.15 + Math.random() * 0.05, HOLE.wood, 0.16, 0.1, 0.06);
                sound.at(H).hit('wood', 0.8);
                break;
            case 'foliage':
                fx.burst(x, y, z, nx * 0.4, 0.3, nz * 0.4, far ? 4 : 9, Math.random() < 0.5 ? 0x4e8a3a : 0x7aa64a, 2.2, 0.034, 2.6, 1.3, 1, 1.7, 2.4);
                fx.burst(x, y, z, nx, ny, nz, 3, 0xb89868, 3, 0.011, 8, 0.5, 0.9, 5);
                fx.hole(x, y, z, nx, ny, nz, 0.12, HOLE.wood, 0.16, 0.1, 0.06);
                sound.at(H).hit('wood', 0.7);
                break;
            case 'glass':
                fx.flash(x + nx * 0.03, y + ny * 0.03, z + nz * 0.03, nx, ny, nz, 0.1, 0.03);
                fx.burst(x, y, z, nx, ny, nz, far ? 4 : 9, 0xdff3ff, 3.6, 0.017, 9.8, 0.55, 0.9, 2.6);
                if (!far) fx.burst(x, y, z, -nx * 0.3, -0.4, -nz * 0.3, 4, 0xbfe6f5, 1.2, 0.02, 9.8, 0.7, 0.6, 2.2);
                fx.hole(x, y, z, nx, ny, nz, 0.32 + Math.random() * 0.14, HOLE.glass, 0.12, 0.14, 0.17);
                sound.at(H).hit('glass', 1);
                break;
            case 'asphalt':
                fx.puff(x, y + 0.08, z, 0x9a9894, 0.14, 0.6, 0.4, 3.4, 0.45);
                fx.burst(x, y, z, nx, ny, nz, far ? 2 : 5, 0x58585c, 2.8, 0.024, 9.8, 0.4, 0.8);
                if (Math.random() < 0.3) fx.spark(x, y, z, nx, ny, nz, 2, 6, 0.15, 0xffe2a0);
                fx.hole(x, y, z, nx, ny, nz, 0.12 + Math.random() * 0.03, HOLE.asphalt, 0.16, 0.16, 0.17);
                if (near > 0.5) sound.at(H).hit('dirt', 0.6);
                break;
            case 'sand':
                fx.puff(x, y + 0.1, z, 0xe2d2a4, 0.2, 0.8, 0.55, 3.6, 0.5);
                fx.burst(x, y, z, nx, ny, nz, far ? 3 : 8, 0xd9c890, 2.8, 0.016, 9.8, 0.5, 0.7);
                fx.hole(x, y, z, nx, ny, nz, 0.22, HOLE.earth, 0.62, 0.56, 0.44);
                if (near > 0.5) sound.at(H).hit('dirt', 0.5);
                break;
            case 'water':
                // a column that stands up and falls back, spray, and rings that spread
                fx.burst(x, y, z, 0, 1.6, 0, far ? 5 : 11, 0xe8f6ff, 3.6, 0.036, 9.8, 0.6, 0.22, 1.8);
                fx.puff(x, y + 0.15, z, 0xf2fbff, 0.22, 0.7, 0.5, 4, 1.4);
                fx.glow(x, y, z, 0, 1, 0, 0xcfe9f5, 0.4, 0.9, 0.5, true, 5.5);
                fx.glow(x, y, z, 0, 1, 0, 0xcfe9f5, 0.9, 1.3, 0.32, true, 4.5);
                sound.at(H).hit('water', 1);
                break;
            default:     // earth
                fx.burst(x, y, z, nx, ny, nz, far ? 3 : 7, 0x6b5236, 3.0, 0.036, 9.8, 0.5, 0.75);
                fx.puff(x, y + 0.1, z, 0x8f7a5c, 0.16, 0.7, 0.45, 3.4, 0.4);
                fx.hole(x, y, z, nx, ny, nz, 0.2 + Math.random() * 0.05, HOLE.earth, 0.36, 0.3, 0.24);
                if (near > 0.5) sound.at(H).hit('dirt', 0.6);
        }
        return surf;
    }
}
