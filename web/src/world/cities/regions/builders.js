// The landmark builders the Content pack's regions share (round 31): the places of small towns, the countryside, the
// desert, the mountains and the coast, each an original model of the game's own primitives (world/lots.js G) through
// Seattle's tools (./../seattle/kit.js: a local frame turned by the hook's yaw, boxes, drums, lettering, lights).
// A region's module (world/cities/<id>/index.js) lists the ones it uses; a landmark hook names one in `build` and may
// give `sign` (the words on it) and `size` (1 = as drawn). No new material or shader: the same instanced batches.
//
//   lighthouse  a white tower with a red band, a gallery and a lit lantern, a keeper's cottage
//   dam         a concrete dam wall across a valley mouth with a spillway and a road along its top
//   chairlift   a ski lift: a base station, a row of towers up the slope with chairs, a top station
//   lodge       a big timber lodge with a stone chimney and a deck
//   mine        a mine head: a timber headframe, a wheel, a shed and ore carts on a short track
//   lookout     a fire lookout: a cabin on a steel tower with a stair
//   barn        a red barn with a gambrel roof, a silo and a fenced yard
//   windmill    a farm windmill on a lattice tower with a water tank
//   church      a white country church with a steeple
//   diner       a chrome roadside diner with a big sign
//   motel       a one-storey motel in an L round a car park, with a tall sign
//   gasstation  a canopy over pumps and a small shop
//   depot       a small railway depot with a platform, a water tower and a short train of wagons
//   watertower  a town water tank on legs with the town's name
//   pier        a wooden pier out over the water with a shack at its end
//   arch        a big sign arch over the road into a town ("Welcome to ...")
//   ranger      a ranger station: a log cabin with a flagpole and a map board
//   hotsprings  pools of steaming water in stone rims with a bath house
//   mesa        a rock butte of stacked layers (the desert)
//   radiotower  a tall lattice mast with red lights
//   grandstand  a rodeo or fair ground: an oval arena fence and a covered grandstand
//   ferrydock   a ferry slip with a ramp, a waiting shed and pilings
//   bridgecov   a red covered bridge over a creek (a timber shed on a deck)
import { tools, COL, FAC } from '../seattle/kit.js';

const TAU = Math.PI * 2;
const C = { white: 0xf0f0ea, red: 0xb83224, barnRed: 0x9a2a20, timber: 0x6a4a30, timberDark: 0x4a3222, stone: 0x8a8478, steel: 0x7a8088, chrome: 0xc8ccd0, roof: 0x3a3e44, roofGreen: 0x3a5a44, rock: 0xb0603a, rockLight: 0xc88050, rockDark: 0x8a4a2a, cream: 0xe8dcc0, yellow: 0xffc837, sky: 0x00abeb, navy: 0x051a53, glassLit: 0xffe8a0, sand: 0xd8c49a, water: 0x2a5a78, fence: 0xd8d0c0 };
const signOf = (ctx, d) => (ctx.def && ctx.def.sign) || d;
// a neon sign's coloured spill on the ground in front of it (world/city.js: a 'neon' light carries col [r, g, b] and the ground's height)
const neon = (T, lx, y, lz, hex) => T.light(lx, y, lz, 'neon', { col: [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255], gy: T.H(lx, lz), r: 5 });

export const REGION_BUILDERS = {
    lighthouse(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-16, -16, 16, 16, 'plaza');
        T.cyl(0, y, 0, 4.2, 4, C.stone, { collide: true });
        for (let k = 0; k < 6; k++) T.cyl(0, y + 4 + k * 4, 0, 3.6 - k * 0.22, 4.02, k === 3 ? C.red : C.white, { collide: k === 0 });
        T.cyl(0, y + 28, 0, 3.4, 0.4, C.roof);
        for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; T.cyl(Math.cos(a) * 3.2, y + 28.4, Math.sin(a) * 3.2, 0.06, 1.1, C.roof, { kind: 3 }); }
        T.cyl(0, y + 28.4, 0, 1.6, 2.6, C.glassLit);
        T.dome(0, y + 31, 0, 1.9, 1.4, C.red, 4);
        T.light(0, y + 29.6, 0, 'beacon');
        T.fbox(9, 4, 8, 6, y, 3.4, FAC.HOUSE, { collide: true, name: ctx.def && ctx.def.name });
        T.G.gable(...T.at(9, 4), 6.6, 8.6, y + 3.4, 2.2, T.yaw, C.red);
        T.text(signOf(ctx, 'LIGHTHOUSE'), 0, y + 1.8, 4.35, 0.7, 0, 0, 8);
    },
    dam(ctx) {
        const T = tools(ctx), y = T.Y, L = (ctx.def && ctx.def.length) || 220, H = (ctx.def && ctx.def.height) || 24;
        T.pbox(0, y - H, 0, L, H + 1.2, 10, COL.concrete, { collide: true });
        T.pbox(0, y + 0.2, -4.6, L, 1.1, 0.5, COL.concrete, { collide: true });
        T.pbox(0, y + 0.2, 4.6, L, 1.1, 0.5, COL.concrete, { collide: true });
        T.pbox(0, y - H + 2, 9, 26, H - 2, 8, 0xc8c4bc);
        for (let k = 0; k < 6; k++) T.pbox(-11 + k * 4.4, y - H * 0.3, 13.2, 3.4, 1.2, 0.6, 0xe8f0f4);
        for (let k = 0; k < 5; k++) T.lamp(-L / 2 + 20 + k * (L - 40) / 4, 4.2, 5);
        T.fbox(L / 2 - 14, 0, 9, 7, y + 0.2, 5, FAC.CONCRETE, { collide: true });
        T.text(signOf(ctx, 'DAM'), 0, y - 3, 5.1, 2.2, 0, 1, 60);
    },
    chairlift(ctx) {
        const T = tools(ctx), G = T.G, n = (ctx.def && ctx.def.towers) || 8, step = (ctx.def && ctx.def.step) || 70;
        // the base station at the hook, the line uphill along local +z
        const y0 = T.Y;
        T.ground(-14, -14, 14, 10, 'plaza');
        T.pbox(0, y0, 0, 14, 0.6, 10, COL.concrete, { collide: true });
        for (const e of [-1, 1]) T.pbox(e * 6, y0, 0, 0.6, 6, 0.6, C.steel);
        T.pbox(0, y0 + 6, 0, 14, 1.2, 10, C.yellow);
        T.text(signOf(ctx, 'CHAIRLIFT'), 0, y0 + 6.6, -5.1, 0.9, 2, 0, 12);
        let prev = { lz: 0, y: y0 + 6.5 };
        for (let k = 1; k <= n; k++) {
            const lz = k * step, g = T.H(0, lz), top = g + 9;
            T.cyl(0, g, lz, 0.45, 9, C.steel, { collide: true, kind: 3 });
            T.pbox(0, top, lz, 5.6, 0.5, 0.6, C.steel);
            // the cables and a chair or two between this tower and the last, as sloped short pieces
            const segs = 6;
            for (let s = 0; s < segs; s++) {
                const t = (s + 0.5) / segs, z = prev.lz + (lz - prev.lz) * t, yy = prev.y + (top + 0.3 - prev.y) * t;
                for (const e of [-2.5, 2.5]) T.pbox(e, yy, z, 0.08, 0.08, (lz - prev.lz) / segs + 0.3, 0x2a2a2a);
                if (s === 2) for (const e of [-2.5, 2.5]) { T.pbox(e, yy - 2.2, z, 0.08, 2.2, 0.08, 0x2a2a2a); T.pbox(e, yy - 2.6, z, 1.4, 0.4, 0.8, e < 0 ? C.sky : C.red); }
            }
            prev = { lz, y: top + 0.3 };
        }
        const gT = T.H(0, prev.lz + 12);
        T.pbox(0, gT, prev.lz + 12, 12, 0.6, 9, COL.concrete, { collide: true });
        T.pbox(0, gT + 5.6, prev.lz + 12, 12, 1, 9, C.yellow);
    },
    lodge(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-24, -18, 24, 18, 'plaza');
        T.fbox(0, 0, 36, 18, y, 7, FAC.WOOD, { collide: true, name: ctx.def && ctx.def.name });
        T.G.gable(...T.at(0, 0), 20, 38, y + 7, 6, T.yaw + Math.PI / 2, C.roofGreen);
        T.pbox(14, y, -1, 4, 16, 4, C.stone, { collide: true });
        T.pbox(0, y, 11, 30, 0.6, 5, C.timber, { collide: true });
        for (let k = 0; k < 7; k++) T.cyl(-14 + k * 4.6, y + 0.6, 13.2, 0.15, 1.1, C.timberDark, { kind: 3 });
        T.text(signOf(ctx, 'LODGE'), 0, y + 5.4, 9.1, 1.2, 0, 0, 20);
        for (const [a, b] of [[-20, 14], [20, 14]]) T.lamp(a, b, 4);
        for (const [a, b] of [[-22, -14], [22, -14], [-23, 0]]) T.tree(a, b, T.G.TREE.PINE, 1.3);
    },
    mine(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-18, -16, 18, 16, 'dirt');
        // the headframe: four sloped legs as stacked posts, a deck, the wheel
        for (const [a, b] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) T.pbox(a, y, b, 0.6, 16, 0.6, C.timber, { collide: true });
        for (let k = 1; k < 4; k++) { T.pbox(0, y + k * 4, -3, 6.6, 0.4, 0.4, C.timber); T.pbox(0, y + k * 4, 3, 6.6, 0.4, 0.4, C.timber); }
        T.pbox(0, y + 16, 0, 7, 0.6, 7, C.timberDark);
        for (let k = 0; k < 12; k++) { const a = k / 12 * TAU, a1 = (k + 1) / 12 * TAU, R = 2.6; T.pbox(0, y + 17.6 + Math.min(Math.sin(a), Math.sin(a1)) * R + R, (Math.cos(a) + Math.cos(a1)) / 2 * R, 0.3, Math.abs(Math.sin(a1) - Math.sin(a)) * R + 0.3, Math.abs(Math.cos(a1) - Math.cos(a)) * R + 0.3, 0x3a3a3a); }
        T.fbox(10, -4, 10, 8, y, 4.5, FAC.METAL_SHED, { collide: true });
        T.G.gable(...T.at(10, -4), 8.4, 10.4, y + 4.5, 1.8, T.yaw, 0x6a5a4a);
        for (let k = 0; k < 4; k++) { T.pbox(-6 - k * 3.2, y, 8, 2.4, 1.3, 1.4, 0x5a4a3a); }
        T.pbox(-11, y, 8, 16, 0.1, 1.2, C.timberDark);
        T.text(signOf(ctx, 'MINE'), 10, y + 3.2, 0.1, 0.8, 0, 0, 9);
    },
    lookout(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-8, -8, 8, 8, 'dirt');
        for (const [a, b] of [[-2.5, -2.5], [2.5, -2.5], [-2.5, 2.5], [2.5, 2.5]]) T.pbox(a, y, b, 0.35, 14, 0.35, C.steel, { collide: true });
        for (let k = 1; k < 4; k++) for (const e of [-2.5, 2.5]) { T.pbox(0, y + k * 3.5, e, 5.3, 0.2, 0.2, C.steel); T.pbox(e, y + k * 3.5, 0, 0.2, 0.2, 5.3, C.steel); }
        T.fbox(0, 0, 6, 6, y + 14, 3, FAC.WOOD, { collide: true, name: ctx.def && ctx.def.name });
        T.pbox(0, y + 17, 0, 7, 0.4, 7, C.roof);
        T.pbox(0, y + 17.4, 0, 3, 1, 3, C.roof);
        for (let k = 0; k < 7; k++) T.pbox(4, y + k * 2, -3 + k * 0.9, 1.2, 0.2, 1, C.steel);
        T.light(0, y + 18.6, 0, 'beacon');
    },
    barn(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-22, -18, 22, 20, 'dirt');
        T.fbox(0, 0, 14, 22, y, 6, FAC.BARN, { collide: true, name: ctx.def && ctx.def.name });
        // the gambrel roof: two pitches each side
        for (const e of [-1, 1]) { T.pbox(e * 5.2, y + 6, 0, 4.6, 0.4, 22.6, C.roof, { turn: 0 }); T.pbox(e * 2, y + 8.6, 0, 4.2, 0.4, 22.6, C.roof); }
        T.pbox(0, y + 6, 0, 13, 2.6, 22, C.barnRed);
        T.pbox(0, y, 11.05, 4.6, 4.6, 0.1, C.white);
        T.cyl(11, y, -4, 3, 14, 0xb8bcc0, { collide: true });
        T.dome(11, y + 14, -4, 3.1, 2.2, 0x8a9098, 4);
        // the fence round the yard
        for (let k = 0; k < 9; k++) { T.pbox(-20 + k * 5, y + 0.6, 18, 5, 0.15, 0.1, C.fence); T.pbox(-20 + k * 5, y, 18, 0.15, 1.3, 0.15, C.fence); }
        T.text(signOf(ctx, 'FARM'), 0, y + 4.8, 11.1, 0.9, 0, 0, 10);
    },
    windmill(ctx) {
        const T = tools(ctx), y = T.Y;
        for (const [a, b] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) T.pbox(a * (1 - 0), y, b, 0.2, 12, 0.2, C.steel, { collide: a < 0 && b < 0 });
        for (let k = 1; k < 4; k++) T.pbox(0, y + k * 3, 0, 3.4, 0.12, 3.4, C.steel);
        T.cyl(0, y + 12, 0, 0.4, 0.8, C.steel);
        for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; T.pbox(Math.cos(a) * 1.6, y + 12.4 + Math.sin(a) * 1.6, 0.8, 0.5, 1.6, 0.06, C.white, { turn: a }); }
        T.pbox(0, y + 12.2, -2.2, 0.1, 1.2, 2.6, C.red);
        T.cyl(5, y, 0, 2.4, 2.2, 0x8a9098, { collide: true });
    },
    church(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-12, -16, 12, 16, 'lawn');
        T.fbox(0, 0, 10, 20, y, 6, FAC.WOOD, { collide: true, tint: 1.25, name: ctx.def && ctx.def.name });
        T.G.gable(...T.at(0, 0), 10.6, 20.6, y + 6, 4, T.yaw + Math.PI / 2, C.roof);
        T.pbox(0, y, 10.5, 4, 12, 4, C.white, { collide: true });
        T.pyramid(0, y + 12, 10.5, 3.6, 0.3, 7, 8, C.white);
        T.cyl(0, y + 19, 10.5, 0.06, 2, 0xc8a83a, { kind: 3 });
        T.text(signOf(ctx, 'CHAPEL'), 0, y + 3, 12.6, 0.6, 0, 0, 8);
    },
    diner(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-20, -12, 20, 18, 'plaza');
        T.pbox(0, y, 0, 22, 4, 9, C.chrome, { collide: true });
        T.pbox(0, y + 1.2, 4.55, 20, 1.8, 0.1, C.glassLit);
        T.pbox(0, y + 3.2, 4.6, 22.2, 0.5, 0.2, C.red);
        T.cyl(0, y + 4, 0, 4.6, 0.4, C.chrome);
        T.pbox(-9, y, 12, 0.5, 9, 0.5, C.steel);
        T.pbox(-9, y + 9, 12, 8, 3, 0.6, C.red);
        T.text(signOf(ctx, 'DINER'), -9, y + 10.5, 12.35, 1.8, 0, 1, 7.4);
        T.text('OPEN 24 HOURS', 0, y + 2.1, 4.7, 0.6, 0, 0, 10);
        neon(T, -9, y + 10.5, 14, 0xff3a3a);
    },
    motel(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-28, -20, 28, 20, 'plaza');
        T.fbox(-8, -12, 40, 10, y, 3.6, FAC.STUCCO, { collide: true, name: ctx.def && ctx.def.name });
        T.fbox(17, 2, 10, 24, y, 3.6, FAC.STUCCO, { collide: true });
        T.pbox(-8, y + 3.6, -9, 40, 0.3, 4, C.sky);
        for (let k = 0; k < 10; k++) T.pbox(-26 + k * 4, y, -6.9, 1, 2.1, 0.1, k % 2 ? C.yellow : C.cream);
        T.pbox(-24, y, 16, 0.6, 12, 0.6, C.steel);
        T.pbox(-24, y + 8, 16, 7, 4, 0.8, C.navy);
        T.text(signOf(ctx, 'MOTEL'), -24, y + 10, 16.45, 2, 0, 1, 6.4);
        T.text('VACANCY', -24, y + 8.6, 16.45, 0.8, 0, 0, 6);
        neon(T, -24, y + 10, 18, 0xff4a8a);
    },
    gasstation(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-18, -14, 18, 14, 'plaza');
        for (const [a, b] of [[-8, -4], [8, -4], [-8, 4], [8, 4]]) T.pbox(a, y, b, 0.5, 5.2, 0.5, C.white, { collide: true });
        T.pbox(0, y + 5.2, 0, 22, 0.8, 12, C.white);
        T.pbox(0, y + 5.2, 6.05, 22, 0.8, 0.1, C.red);
        for (const a of [-4, 4]) T.pbox(a, y, 0, 1, 1.6, 0.6, C.red, { collide: true });
        T.fbox(0, -12, 14, 6, y, 3.6, FAC.PETROL, { collide: true });
        T.text(signOf(ctx, 'GAS'), 0, y + 5.6, 6.15, 0.6, 0, 0, 20);
    },
    depot(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-30, -12, 30, 12, 'plaza');
        T.fbox(0, -4, 18, 8, y, 4.2, FAC.BRICK_RED, { collide: true, name: ctx.def && ctx.def.name });
        T.G.gable(...T.at(0, -4), 10, 20, y + 4.2, 2.4, T.yaw + Math.PI / 2, C.roof);
        T.pbox(0, y, 3, 50, 0.9, 5, COL.concrete, { collide: true });
        for (const e of [8.2, 9.8]) T.pbox(0, y, e, 60, 0.15, 0.12, COL.rail);
        for (let k = 0; k < 4; k++) T.pbox(-18 + k * 11, y + 0.4, 9, 10, 3.2, 3, [0x7a2a20, 0x2a4a6a, 0x7a2a20, 0x3a3a3a][k], { collide: true });
        T.cyl(22, y, -8, 0.3, 8, C.timber, { kind: 3 });
        T.cyl(22, y + 8, -8, 2.4, 3.2, C.timber);
        T.text(signOf(ctx, 'DEPOT'), 0, y + 3.2, 0.1, 0.8, 0, 0, 16);
    },
    watertower(ctx) {
        const T = tools(ctx), y = T.Y;
        for (const [a, b] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) T.pbox(a, y, b, 0.35, 16, 0.35, C.steel, { collide: true });
        for (let k = 1; k < 4; k++) T.pbox(0, y + k * 4, 0, 6.4, 0.15, 6.4, C.steel);
        T.cyl(0, y + 16, 0, 5, 6, 0xc8ccd0);
        T.pyramid(0, y + 22, 0, 9.4, 1, 2.5, 5, 0x9aa0a8);
        T.text(signOf(ctx, 'WATER'), 0, y + 18.4, 5.05, 1.8, 0, 1, 9);
        T.text(signOf(ctx, 'WATER'), 0, y + 18.4, -5.05, 1.8, 2, 1, 9);
    },
    pier(ctx) {
        const T = tools(ctx), y = T.Y, L = (ctx.def && ctx.def.length) || 90;
        T.pbox(0, y + 1.4, L / 2, 6, 0.4, L, C.timber, { collide: true });
        for (let k = 0; k < L / 6; k++) for (const e of [-2.6, 2.6]) T.cyl(e, y - 4, k * 6 + 3, 0.25, 6, C.timberDark, { kind: 3 });
        for (let k = 0; k < L / 6; k++) for (const e of [-3, 3]) T.pbox(e, y + 1.8, k * 6 + 3, 0.1, 1, 6, C.fence);
        T.fbox(0, L - 5, 6, 6, y + 1.8, 3, FAC.WOOD, { collide: true, name: ctx.def && ctx.def.name });
        T.G.gable(...T.at(0, L - 5), 6.4, 6.4, y + 4.8, 1.6, T.yaw, C.red);
        T.text(signOf(ctx, 'PIER'), 0, y + 3.8, L - 1.9, 0.6, 0, 0, 6);
        T.lamp(-2.6, L / 2, 4); T.lamp(2.6, L - 12, 4);
    },
    arch(ctx) {
        const T = tools(ctx), y = T.Y, w = (ctx.def && ctx.def.width) || 22;
        for (const e of [-1, 1]) { T.pbox(e * w / 2, y, 0, 1.4, 9, 1.4, C.stone, { collide: true }); T.pbox(e * w / 2, y + 9, 0, 1.8, 0.6, 1.8, C.timberDark); }
        T.pbox(0, y + 7, 0, w + 1.4, 2.6, 0.8, C.timber);
        T.text(signOf(ctx, 'WELCOME'), 0, y + 8.3, 0.45, 1.6, 0, 1, w - 1);
        T.text(signOf(ctx, 'WELCOME'), 0, y + 8.3, -0.45, 1.6, 2, 1, w - 1);
    },
    ranger(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-14, -12, 14, 12, 'dirt');
        T.fbox(0, 0, 12, 8, y, 3.6, FAC.WOOD, { collide: true, tint: 0.8, name: ctx.def && ctx.def.name });
        T.G.gable(...T.at(0, 0), 8.6, 12.6, y + 3.6, 2.4, T.yaw, C.roofGreen);
        T.pbox(0, y, 5, 12, 0.4, 2, C.timber);
        T.cyl(8, y, 6, 0.1, 9, C.steel, { kind: 3 });
        T.pbox(8.6, y + 7.6, 6, 1.2, 0.8, 0.05, C.navy);
        T.pbox(-8, y, 7, 3, 2.2, 0.3, C.timberDark);
        T.text(signOf(ctx, 'RANGER STATION'), 0, y + 2.8, 4.1, 0.55, 0, 0, 10);
    },
    hotsprings(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-24, -20, 24, 20, 'plaza');
        for (const [a, b, r] of [[-8, 2, 6], [6, -4, 5], [8, 8, 4]]) { T.cyl(a, y, b, r + 0.8, 0.6, C.stone, { collide: false }); T.water(a, b, r * 2, r * 2, y + 0.45, true); }
        T.fbox(0, -15, 20, 7, y, 3.4, FAC.WOOD, { collide: true, name: ctx.def && ctx.def.name });
        T.G.gable(...T.at(0, -15), 7.6, 20.6, y + 3.4, 2, T.yaw + Math.PI / 2, C.roofGreen);
        T.text(signOf(ctx, 'HOT SPRINGS'), 0, y + 2.6, -11.4, 0.7, 0, 0, 14);
        for (const [a, b] of [[-18, 12], [18, 12], [-20, -4]]) T.tree(a, b, T.G.TREE.PINE, 1.2);
    },
    mesa(ctx) {
        const T = tools(ctx), y = T.Y, s = (ctx.def && ctx.def.size) || 1;
        const layers = [[70, 9, C.rockDark], [62, 12, C.rock], [58, 10, C.rockLight], [54, 14, C.rock], [50, 6, C.rockDark]];
        let h = y - 2;
        for (const [w, hh, col] of layers) { T.pbox(0, h, 0, w * s, hh * s, w * 0.7 * s, col, { collide: true }); h += hh * s; }
        for (const [a, b, r] of [[-30, 26, 5], [34, -20, 7], [-26, -28, 4]]) T.cyl(a * s, y - 1, b * s, r * s, 5 * s, C.rockLight, { collide: true });
    },
    radiotower(ctx) {
        const T = tools(ctx), y = T.Y, H = (ctx.def && ctx.def.height) || 70;
        for (let k = 0; k < H / 5; k++) { const w = 2.4 - k * 0.02; for (const [a, b] of [[-w / 2, -w / 2], [w / 2, -w / 2], [0, w / 2]]) T.pbox(a, y + k * 5, b, 0.12, 5.02, 0.12, k % 2 ? C.red : C.white); T.pbox(0, y + k * 5, 0, w, 0.1, w, C.steel); }
        T.light(0, y + H, 0, 'beacon');
        T.light(0, y + H / 2, 0, 'beacon');
        T.fbox(5, 0, 5, 4, y, 3, FAC.CONCRETE, { collide: true });
    },
    grandstand(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-40, -30, 40, 34, 'dirt');
        // the arena fence: an oval of rails
        for (let k = 0; k < 28; k++) { const a = k / 28 * TAU, a1 = (k + 1) / 28 * TAU, R = 30, r = 20; const x0 = Math.cos(a) * R, z0 = Math.sin(a) * r, x1 = Math.cos(a1) * R, z1 = Math.sin(a1) * r; T.pbox((x0 + x1) / 2, y + 0.8, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) + 0.2, 0.2, 0.15, C.fence, { turn: -Math.atan2(z1 - z0, x1 - x0) }); T.pbox(x0, y, z0, 0.2, 1.5, 0.2, C.fence); }
        for (let k = 0; k < 6; k++) T.pbox(0, y + k * 0.8, -26 - k * 1.2, 50, 0.8, 1.2, k % 2 ? 0x8a8e94 : 0x9aa0a8, { collide: true });
        for (const e of [-24, 0, 24]) T.pbox(e, y, -33, 0.4, 7, 0.4, C.steel);
        T.pbox(0, y + 7, -30, 52, 0.4, 9, C.red);
        T.text(signOf(ctx, 'RODEO GROUNDS'), 0, y + 7.6, -25.5, 1.2, 0, 1, 40);
        for (const e of [-34, 34]) { T.cyl(e, y, 26, 0.25, 14, C.steel, { kind: 3 }); T.light(e, y + 14, 26, 'flood'); }
    },
    ferrydock(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-16, -16, 16, 6, 'plaza');
        T.pbox(0, y - 0.2, 14, 10, 0.6, 26, COL.concrete, { collide: true });
        for (let k = 0; k < 5; k++) for (const e of [-7, 7]) T.cyl(e, y - 4, 4 + k * 6, 0.5, 6.5, C.timberDark, { collide: true, kind: 3 });
        T.fbox(-10, -8, 12, 7, y, 3.6, FAC.WOOD, { collide: true, name: ctx.def && ctx.def.name });
        T.G.gable(...T.at(-10, -8), 7.4, 12.4, y + 3.6, 1.6, T.yaw, C.red);
        T.text(signOf(ctx, 'FERRY'), -10, y + 2.6, -4.4, 0.7, 0, 0, 10);
        T.lamp(-5, 20, 5); T.lamp(5, 20, 5);
    },
    bridgecov(ctx) {
        const T = tools(ctx), y = T.Y, L = (ctx.def && ctx.def.length) || 34;
        T.pbox(0, y - 0.6, 0, 7, 0.8, L, C.timberDark, { collide: true });
        for (const e of [-1, 1]) T.pbox(e * 3.4, y + 0.2, 0, 0.3, 4.2, L, C.barnRed, { collide: true });
        T.G.gable(...T.at(0, 0), 7.6, L + 0.4, y + 4.4, 2.2, T.yaw + Math.PI / 2, C.roof);
        for (const e of [-1, 1]) T.pbox(0, y + 3.2, e * L / 2, 6.6, 1.2, 0.2, C.barnRed);
        T.text(signOf(ctx, 'COVERED BRIDGE'), 0, y + 3.8, L / 2 + 0.15, 0.55, 0, 0, 6.2);
    },
};
export { COL, FAC };
