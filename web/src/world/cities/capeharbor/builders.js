// Cape Harbor's own landmark builders (round 31, Content pack): the two places of a coast town the shared set
// (../regions/builders.js) lacks, each an original model of the game's own primitives through Seattle's tools (a local
// frame turned by the hook's yaw; the front is local +z). No new material or shader: the same instanced batches.
//
//   cannery    a long timber fish cannery on the wharf: a gabled shed, a boiler house and its stack, loading doors
//   surfshack  a row of small surf-rental shacks on the sand with boards leaning on them and a striped awning
import { tools, FAC } from '../seattle/kit.js';

const C = { timber: 0x6a4a30, timberDark: 0x4a3222, steel: 0x7a8088, rust: 0x8a4a2a, roof: 0x3a3e44, white: 0xf0f0ea, cream: 0xe8dcc0, red: 0xb83224, teal: 0x2a8a9a, yellow: 0xffc837, sky: 0x00abeb, sand: 0xd8c49a };
const signOf = (ctx, d) => (ctx.def && ctx.def.sign) || d;

export const CAPE_BUILDERS = {
    cannery(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-30, -18, 30, 18, 'plaza');
        // the long shed along the wharf, the boiler house behind it, its stack
        T.fbox(0, 0, 48, 18, y, 7, FAC.WOOD, { collide: true, name: ctx.def && ctx.def.name });
        T.G.gable(...T.at(0, 0), 48.6, 18.6, y + 7, 3.4, T.yaw, C.roof);
        T.fbox(-16, -13, 12, 8, y, 5, FAC.BRICK_RED, { collide: true });
        T.cyl(-20, y, -14, 0.9, 18, C.rust, { collide: true });
        T.cyl(-20, y + 18, -14, 1.05, 0.6, C.roof);
        // loading doors on the front, a canopy over them, the name in big letters
        for (const a of [-14, 0, 14]) T.pbox(a, y, 9.05, 5, 4.2, 0.12, C.timberDark);
        T.pbox(0, y + 4.6, 10.4, 46, 0.3, 2.8, C.teal);
        T.text(signOf(ctx, 'CANNERY'), 0, y + 6.1, 9.15, 1.4, 0, 1, 40);
        // pallets and fish totes by the doors
        for (const [a, b] of [[-22, 12], [-6, 13], [8, 12.5], [21, 13]]) T.pbox(a, y, b, 1.8, 1.1, 1.2, (a > 0 ? C.sky : C.white), { collide: true });
        T.lamp(-24, 14, 6); T.lamp(24, 14, 6);
    },
    surfshack(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-16, -8, 16, 8, 'plaza');
        const cols = [C.teal, C.yellow, C.red];
        for (let k = 0; k < 3; k++) {
            const a = -10 + k * 10;
            T.fbox(a, -1, 6, 5, y, 2.8, FAC.WOOD, { collide: true, tint: 0.9 + k * 0.1, name: k === 1 ? ctx.def && ctx.def.name : undefined });
            T.pbox(a, y + 2.8, 2.2, 6.6, 0.15, 2.4, cols[k]);
            // boards leaning on the front, nose up
            for (let b = 0; b < 3; b++) T.pbox(a - 2 + b * 1.6, y, 1.85, 0.55, 2.3, 0.08, [C.white, C.sky, C.yellow][(b + k) % 3]);
        }
        T.text(signOf(ctx, 'SURF'), 0, y + 3.4, 1.6, 0.7, 0, 0, 20);
    },
};
