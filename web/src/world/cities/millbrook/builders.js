// Millbrook's own landmark builders (round 31, Content pack): the two places of a farm-country county seat the shared set
// (../regions/builders.js) lacks, in the same style: Seattle's tools (../seattle/kit.js), the game's own primitives, no new
// material or shader.
//
//   courthouse  the county courthouse on its square: a brick hall on a stone base, a columned porch, a clock tower with
//               a dome, a flagpole and lamps on the lawn
//   elevator    a grain elevator by the railway: a row of tall concrete bins, the headhouse on top, a steel leg and a
//               spout, a scale house and a loading shed over the track
import { tools, COL, FAC } from '../seattle/kit.js';

const C = { white: 0xf0f0ea, stone: 0xc8c0b0, stoneDark: 0x9a9284, roof: 0x3a3e44, copper: 0x6a9a84, gold: 0xc8a83a, bins: 0xc8c4b8, binsDark: 0xb0aca0, steel: 0x7a8088, rust: 0x8a4a2a, red: 0x9a2a20, glassLit: 0xffe8a0 };
const signOf = (ctx, d) => (ctx.def && ctx.def.sign) || d;

export const MILLBROOK_BUILDERS = {
    courthouse(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-36, -32, 36, 32, 'lawn');
        T.ground(-3, 14, 3, 32, 'plaza');
        // the stone base and the brick hall
        T.pbox(0, y, 0, 34, 1.4, 24, C.stoneDark, { collide: true });
        T.fbox(0, 0, 32, 22, y + 1.4, 11, FAC.BRICK_RED, { collide: true, name: ctx.def && ctx.def.name });
        T.pbox(0, y + 12.4, 0, 33, 0.8, 23, C.stone);
        T.G.gable(...T.at(0, 0), 32.4, 22.4, y + 13.2, 3, T.yaw, C.roof);
        // the porch: steps, six columns, the pediment
        for (let k = 0; k < 3; k++) T.pbox(0, y + k * 0.45, 12.6 + (2 - k) * 0.6, 16, 0.45, 1.2 + k * 0.1, C.stone, { collide: k === 0 });
        for (let k = 0; k < 6; k++) T.cyl(-6.5 + k * 2.6, y + 1.4, 13.4, 0.45, 9.6, C.white, { collide: true });
        T.pbox(0, y + 11, 13.4, 16, 1.2, 2.4, C.white);
        T.G.gable(...T.at(0, 13.4), 2.4, 16, y + 12.2, 2.2, T.yaw + Math.PI / 2, C.white);
        T.text(signOf(ctx, 'COURTHOUSE'), 0, y + 11.6, 14.65, 0.8, 0, 1, 14);
        // the clock tower and its dome
        T.pbox(0, y + 13.2, 0, 7, 6, 7, C.stone, { collide: false });
        T.pbox(0, y + 19.2, 0, 6, 4, 6, C.white);
        for (const f of [0, 1, 2, 3]) {
            const [lx, lz] = [[0, 3.05], [3.05, 0], [0, -3.05], [-3.05, 0]][f];
            T.cyl(lx, y + 20.6, lz, 1.3, 0.12, C.glassLit);
            T.text('XII', lx, y + 21.5, lz, 0.4, f, 0, 1.2);
        }
        T.dome(0, y + 23.2, 0, 3.3, 3.4, C.copper, 7);
        T.cyl(0, y + 26.6, 0, 0.12, 2.4, C.gold, { kind: 3 });
        T.light(0, y + 20.6, 0, 'beacon');
        // the flagpole, the lamps and a bench row on the lawn
        T.cyl(-14, y, 22, 0.12, 12, C.white, { kind: 3 });
        T.pbox(-13.1, y + 10.4, 22, 1.8, 1.1, 0.05, C.red);
        for (const [a, b] of [[-26, -24], [26, -24], [-26, 24], [26, 24], [-8, 26], [8, 26]]) T.lamp(a, b, 4.5);
        for (const e of [-18, 18]) T.pbox(e, y, 24, 3, 0.5, 0.7, 0x4a3222, { collide: true });
    },
    // a farm windpump: as the shared windmill, but its wheel and its tail vane hang on one boom over the tower's head, so
    // every piece of it is held up by the tower
    windpump(ctx) {
        const T = tools(ctx), y = T.Y, TAU = Math.PI * 2;
        for (const [a, b] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) T.pbox(a, y, b, 0.2, 12.1, 0.2, C.steel, { collide: a < 0 && b < 0 });
        for (let k = 1; k < 4; k++) T.pbox(0, y + k * 3, 0, 3.4, 0.12, 3.4, C.steel);
        T.pbox(0, y + 12, 0, 3.4, 0.2, 3.4, C.steel);
        T.cyl(0, y + 12.2, 0, 0.4, 0.8, C.steel);
        T.pbox(0, y + 12.6, -0.9, 0.3, 0.4, 4.4, C.steel);
        for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; T.pbox(Math.cos(a) * 1.4, y + 12.8 + Math.sin(a) * 1.4, 1.3, 0.5, 1.6, 0.12, C.white, { turn: a }); }
        T.pbox(0, y + 12.5, 1.2, 0.5, 0.6, 0.12, C.steel);
        for (const [a, b, w, h] of [[0, 14.4, 3.2, 0.1], [0, 11.2, 3.2, 0.1], [-1.6, 11.2, 0.1, 3.3], [1.6, 11.2, 0.1, 3.3]]) T.pbox(a, y + b, 1.24, w, h, 0.06, C.steel);
        T.pbox(0, y + 12.4, -3, 0.1, 1.2, 2.2, C.red);
        T.cyl(5, y, 0, 2.4, 2.2, 0x8a9098, { collide: true });
    },
    elevator(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-30, -16, 30, 16, 'gravel');
        // the bins: two rows of tall concrete drums
        for (let k = 0; k < 5; k++) for (const e of [-3.4, 3.4]) T.cyl(-12 + k * 6.6, y, e - 4, 3.3, 30, k % 2 ? C.binsDark : C.bins, { collide: true });
        T.pbox(0, y + 30, -4, 34, 1, 14, C.bins);
        // the headhouse on top, the leg and the spout
        T.fbox(-4, -4, 12, 8, y + 31, 9, FAC.SILO, { collide: false, name: ctx.def && ctx.def.name });
        T.G.gable(...T.at(-4, -4), 12.4, 8.4, y + 40, 1.4, T.yaw, C.roof);
        T.pbox(-16.5, y, -4, 1.6, 42, 1.6, C.steel, { collide: true });
        // (the spout: each piece overlaps the one before, the first the leg, so it hangs off the leg in one piece)
        for (let k = 0; k < 8; k++) T.pbox(-16.5 + k * 0.4, y + 39.4 - k * 1.6, -3.6 + k * 1.1, 0.6, 1.9, 1.5, C.rust);
        T.text(signOf(ctx, 'GRAIN'), 0, y + 26, 3.35, 3.2, 0, 1, 30);
        T.text(signOf(ctx, 'GRAIN'), 0, y + 26, -11.35, 3.2, 2, 1, 30);
        // the loading shed over the track and the scale house
        for (const [a, b] of [[16, -9], [28, -9], [16, 1], [28, 1]]) T.pbox(a, y, b, 0.5, 7, 0.5, C.steel, { collide: true });
        T.pbox(22, y + 7, -4, 14, 0.5, 12, C.roof);
        for (const e of [10.2, 11.8]) T.pbox(0, y, e, 60, 0.15, 0.12, COL.rail);
        T.fbox(22, 9, 6, 4, y, 3, FAC.FARM_SHED, { collide: true });
        T.text('SCALE', 22, y + 2.2, 11.05, 0.5, 0, 0, 5);
        T.light(0, y + 41, -4, 'beacon');
    },
};
