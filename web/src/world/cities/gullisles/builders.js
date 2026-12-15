// Gull Isles' own landmark builders (round 31, Content pack): the pieces of a barrier-island coast the shared set
// (../regions/builders.js) lacks, each an original model of the game's own primitives through Seattle's tools (a local
// frame turned by the hook's yaw, boxes, drums, lettering, lights). No new material or shader.
//
//   boardwalk  a long timber deck on posts along the beach (its length along the hook's front), lamps, benches and a few
//              snack and surf-hire kiosks
//   fishplant  a seafood plant: a long metal packing shed, an ice house with its chute, a cold store, stacked crates and
//              fish totes, a big painted sign on the roof
//   hangar     a small airfield hangar with a curved roof, a wind sock and a fuel tank
import { tools, COL, FAC } from '../seattle/kit.js';

const C = { timber: 0x8a6a48, timberDark: 0x5a4030, rail: 0xe8e0d0, steel: 0x8a9098, white: 0xf0f0ea, roof: 0x5a6068, teal: 0x2a8a9a, coral: 0xe07a5a, yellow: 0xffc837, navy: 0x1c2c48, blue: 0x2a6aa8, orange: 0xf08a3a, ice: 0xd8e8f0 };
const signOf = (ctx, d) => (ctx.def && ctx.def.sign) || d;

export const GULL_BUILDERS = {
    boardwalk(ctx) {
        const T = tools(ctx), y = T.Y, L = (ctx.def && ctx.def.length) || 400, n = Math.ceil(L / 8);
        // the deck in pieces (each on the ground under it), the posts, the rails on the sea side
        for (let k = 0; k < n; k++) {
            const lz = -L / 2 + (k + 0.5) * (L / n), g = Math.max(y - 1, T.H(0, lz)), dy = g + 1.1;
            T.pbox(0, dy, lz, 7, 0.3, L / n + 0.05, C.timber, { collide: true });
            for (const e of [-3.2, 3.2]) T.cyl(e, g - 1.5, lz, 0.18, 2.7, C.timberDark, { kind: 3 });
            T.pbox(3.4, dy + 0.3, lz, 0.12, 0.9, L / n, C.rail);
            if (k % 6 === 3) T.lamp(-3.1, lz, 4.5);
            if (k % 9 === 5) T.pbox(2.6, dy + 0.3, lz, 0.8, 0.45, 2.4, C.timberDark);
        }
        // kiosks along the land side, each its own colour
        const cols = [C.teal, C.coral, C.yellow, C.blue], words = ['FRIES', 'SURF HIRE', 'ICE CREAM', 'BAIT'];
        for (let k = 0; k < 4; k++) {
            const lz = -L / 2 + L * (k + 0.6) / 4.4, g = Math.max(y - 1, T.H(-6.5, lz)) + 1.1;
            T.fbox(-6.5, lz, 5, 6, g, 3, FAC.WOOD, { collide: true, tint: 1.2 });
            T.pbox(-6.5, g + 3, lz, 5.6, 0.3, 6.6, cols[k]);
            T.text(words[k], -3.9, g + 2.2, lz, 0.5, 1, 0, 5);
        }
        T.text(signOf(ctx, 'BOARDWALK'), 0, y + 5.4, -L / 2 + 2, 0.9, 2, 1, 14);
        T.pbox(-3.4, y, -L / 2 + 2, 0.4, 6.2, 0.4, C.timberDark); T.pbox(3.4, y, -L / 2 + 2, 0.4, 6.2, 0.4, C.timberDark);
        T.pbox(0, y + 4.9, -L / 2 + 2, 7.2, 1.2, 0.3, C.navy);
    },
    fishplant(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-34, -24, 34, 26, 'plaza');
        // the packing shed and its low roof, a loading canopy along the front
        T.fbox(-6, -4, 44, 26, y, 7, FAC.METAL_SHED, { collide: true, name: ctx.def && ctx.def.name });
        T.pbox(-6, y + 7, -4, 45, 0.4, 27, C.roof);
        T.pbox(-6, y + 4.4, 11.5, 40, 0.3, 5, C.white);
        for (const e of [-24, -6, 12]) T.pbox(e, y, 13.6, 0.3, 4.4, 0.3, C.steel);
        // the ice house: a tall white box with a chute out over the dock
        T.fbox(24, -10, 12, 12, y, 12, FAC.CONCRETE, { collide: true });
        T.pbox(24, y + 9, -2, 1.4, 1.2, 10, C.steel, { turn: 0 });
        T.pbox(24, y + 12, -10, 12.4, 0.4, 12.4, C.roof);
        // the cold store and its humming units
        T.fbox(24, 10, 12, 10, y, 5, FAC.CONCRETE, { collide: true });
        for (const e of [20, 24, 28]) T.pbox(e, y + 5, 10, 2.4, 1.2, 2.4, 0x9aa0a8);
        // totes and crates on the apron
        const tote = [C.blue, C.orange, C.blue, C.white];
        for (let k = 0; k < 8; k++) T.pbox(-26 + k * 3.2, y, 20, 2.4, 1.1 + (k % 3) * 1.1, 1.8, tote[k % 4], { collide: k % 2 === 0 });
        // the sign on the roof
        T.pbox(-6, y + 7.4, -4, 30, 3.2, 0.4, C.navy);
        T.text(signOf(ctx, 'SEAFOOD'), -6, y + 9, -3.7, 1.8, 0, 1, 28);
        T.text('FRESH SHRIMP  OYSTERS  FLOUNDER', -6, y + 5.6, 14.1, 0.6, 0, 0, 30);
        T.light(24, y + 12.6, -10, 'beacon');
        T.lamp(-28, 22, 7); T.lamp(16, 22, 7);
    },
    hangar(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-22, -18, 22, 26, 'plaza');
        T.fbox(0, 0, 30, 22, y, 6, FAC.METAL_SHED, { collide: true, name: ctx.def && ctx.def.name });
        // the curved roof: a few drums laid sideways would need a turn; stacked slabs stepping in read the same from afar
        for (let k = 0; k < 4; k++) T.pbox(0, y + 6 + k * 0.7, 0, 30.4, 0.72, 22 - k * 5, k % 2 ? 0xa8b0b8 : 0x98a0a8);
        T.pbox(0, y, 11.05, 22, 5.2, 0.12, 0x6a7078);
        T.text(signOf(ctx, 'HANGAR'), 0, y + 5.6, 11.2, 0.8, 0, 1, 24);
        // the wind sock and the fuel tank
        T.cyl(-18, y, 20, 0.08, 7, C.steel, { kind: 3 });
        T.pbox(-17, y + 6.4, 20, 2.4, 0.6, 0.6, C.orange);
        T.cyl(18, y, 18, 1.6, 2.2, C.white, { collide: true });
        T.text('AVGAS', 18, y + 1.1, 19.65, 0.45, 0, 0, 3);
    },
};
export { COL };
