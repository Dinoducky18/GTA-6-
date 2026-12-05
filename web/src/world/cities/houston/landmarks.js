// The places people know in Houston (round 23), each an original model made of the game's own primitives at its
// real position (data/cities/houston.js `landmarks`): facade boxes for the walls (their windows light at night),
// plain boxes and drums for the rest, the game's lamps and beacons, lettering for the names. No model, texture or
// logo comes from anywhere else, and the names are descriptive or invented.
import { tools, COL, FAC } from './kit.js';
import { toGame } from '../../miami/consts.js';      // (world/region.js re-exports with a form the game's bundler does not take)
import { ANY_ROAD } from '../../plan.js';

const ROAD_HALF = [9.2, 5.8, 3, 4, 8.5, 3, 4.2];
const hcol = { granite: 0x4a4c52, redGranite: 0x8a4a3e, bronze: 0x3a3228, orange: 0xe0702a, navy: 0x1c2c58, limestone: 0xd9d3c2, scrubs: 0x5a8ab8, steel: 0x8a9098, water: 0x5ab0e0, foam: 0xdcefff };

// a level row of gables along local x (a roof of pointed peaks): n peaks across width w at height y
function gables(T, lx, lz, w, d, y, h, n, color) {
    const pw = w / n;
    for (let k = 0; k < n; k++) T.G.gable(...T.at(lx - w / 2 + pw * (k + 0.5), lz), pw, d, y, h, T.yaw + Math.PI / 2, color);
}

export const landmarks = {
    // The five-sided tower: the tallest in Texas, a dark granite shaft with one corner cut off on the diagonal, a
    // granite plaza round it (305 m)
    pentad(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-40, -40, 40, 40, 'plaza');
        T.fbox(0, 0, 50, 50, y, 12, FAC.CONCRETE, { flags: 1, name: 'Pentad Tower', tint: 0.8 });
        T.fbox(-2.5, -2.5, 40, 40, y + 12, 289, FAC.OFFICE, { tint: 0.5, collide: false });
        // (the cut corner: a slab turned on the diagonal closes the fifth face)
        T.fbox(9, 9, 30, 8, y + 12, 289, FAC.OFFICE, { tint: 0.46, collide: false, turn: Math.PI / 4 });
        T.pbox(-1, y + 301, -1, 41, 1.6, 41, hcol.granite);
        T.cyl(-6, y + 302.6, -6, 0.5, 9, COL.white, { kind: 3 });
        T.light(-6, y + 312, -6, 'beacon');
        for (const [a, b] of [[-36, 36], [36, 36], [-36, -36], [36, -36]]) T.lamp(a, b);
        T.text('PENTAD TOWER', 0, y + 9.4, 25.2, 1.4, 0, 1, 40);
    },

    // The tower of gables: three stepped wings of red granite, each crowned with a row of pointed gables and
    // pinnacles like an old Dutch town hall stretched to 238 m
    gables(ctx) {
        const T = tools(ctx), y = T.Y;
        T.G = ctx.G;
        T.ground(-38, -38, 38, 38, 'plaza');
        T.fbox(0, 0, 52, 40, y, 14, FAC.BRICK_BROWN, { flags: 1, name: 'Gable Crown Center', tint: 0.9 });
        const tiers = [[0, 46, 34, 14, 108], [0, 38, 28, 122, 54], [0, 30, 22, 176, 44]];
        for (const [, w, d, y0, h] of tiers) {
            T.fbox(0, 0, w, d, y + y0, h, FAC.DARK_GOLD, { tint: 0.74, collide: false });
            T.pbox(0, y + y0 + h, 0, w + 0.6, 0.8, d + 0.6, hcol.redGranite);
            gables(T, 0, 0, w, d, y + y0 + h + 0.8, 7, Math.max(3, Math.round(w / 9)), hcol.redGranite);
            for (const e of [-1, 1]) T.cyl(e * (w / 2 - 0.6), y + y0 + h + 0.8, d / 2 - 0.6, 0.5, 9, hcol.redGranite);
        }
        T.cyl(0, y + 228, 0, 0.6, 10, hcol.redGranite, { kind: 3 });
        T.light(0, y + 238.5, 0, 'beacon');
        for (const [a, b] of [[-34, 34], [34, 34]]) T.lamp(a, b);
        T.text('GABLE CROWN CENTER', 0, y + 11, 20.2, 1.3, 0, 1, 40);
    },

    // Bluewater Plaza: blue glass with rounded ends, stepping in near the top (302 m)
    bluetower(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-38, -38, 38, 38, 'plaza');
        T.fbox(0, 0, 60, 46, y, 10, FAC.CONCRETE, { flags: 1, name: 'Bluewater Plaza', tint: 0.95 });
        const stage = (w, d, y0, h) => {
            T.fbox(0, 0, w - d, d, y + y0, h, FAC.GLASS_BLUE, { tint: 0.86, collide: false });
            for (const e of [-1, 1]) T.round(e * (w - d) / 2, 0, d / 2, y + y0, h, FAC.GLASS_BLUE, 5, { tint: 0.86 });
        };
        stage(52, 34, 10, 200); stage(46, 30, 210, 50); stage(38, 24, 260, 30); stage(28, 18, 290, 10);
        T.pbox(0, y + 300, 0, 18, 2, 12, COL.dark);
        T.light(0, y + 303, 0, 'beacon');
        for (const [a, b] of [[-34, 30], [34, 30]]) T.lamp(a, b);
        T.text('BLUEWATER PLAZA', 0, y + 7.6, 23.2, 1.3, 0, 1, 40);
    },

    // Twin Wedges: two dark bronze towers, trapezoids in plan with sloping roofs that look at each other across a gap
    // of three metres, a glass atrium joining their feet (151 m)
    twins(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-32, -32, 32, 32, 'plaza');
        for (const e of [-1, 1]) {
            const cx = e * 13.5;
            T.fbox(cx, 0, 24, 44, y, 128, FAC.DARK_GOLD, { tint: 0.55, name: e < 0 ? 'Twin Wedges' : undefined, flags: e < 0 ? 1 : 0, collide: true });
            // (the wedge: each tower's roof falls away from the gap in eight steps)
            for (let k = 0; k < 8; k++) { const w = 24 - k * 3, h = 2.9; T.fbox(cx + e * (k * 1.5) - e * 0, 0, w, 44, y + 128 + k * h, h, FAC.DARK_GOLD, { tint: 0.52, collide: false }); }
        }
        // the atriums: glass roofs sloping down off the towers
        for (const s of [-1, 1]) T.pbox(0, y, s * 27, 50, 14, 10, 0x6a8aa8);
        T.light(-12, y + 152, 0, 'beacon'); T.light(12, y + 152, 0, 'beacon');
        T.text('TWIN WEDGES', 0, y + 15.2, 32.2, 1.2, 0, 1, 40);
    },

    // City Hall on its square: a limestone block of 1939 with a stepped tower, and the long reflecting pool in front
    cityhall(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-40, -40, 40, 40, 'lawn');
        T.fbox(0, -24, 50, 26, y, 18, FAC.MODERN, { tint: 0.92, name: 'City Hall' });
        T.fbox(0, -24, 26, 22, y + 18, 18, FAC.MODERN, { tint: 0.95, collide: false });
        T.fbox(0, -24, 18, 16, y + 36, 14, FAC.MODERN, { tint: 0.97, collide: false });
        T.pbox(0, y + 50, -24, 12, 3, 10, hcol.limestone);
        T.cyl(0, y + 53, -24, 0.3, 6, COL.white, { kind: 3 });
        for (let k = 0; k < 6; k++) T.cyl(-10 + k * 4, y, -10.4, 0.7, 12, hcol.limestone, { kind: 1, collide: true });
        T.water(0, 14, 14, 30, y + 0.3, false);
        for (const e of [-1, 1]) T.pbox(e * 8, y, 14, 1.2, 0.5, 32, COL.granite, { collide: true });
        for (const [a, b] of [[-22, 6], [22, 6], [-22, 26], [22, 26]]) T.tree(a, b, ctx.G.TREE.LIVEOAK, 1.3);
        for (const [a, b] of [[-12, 0], [12, 0]]) T.lamp(a, b, 5);
        T.text('CITY HALL', 0, y + 14.4, -10.8, 1.6, 0, 1, 30);
    },

    // The ballpark in the old railway station: the brick station front with its tall arched windows, the stands
    // behind under a roof that slides open, a locomotive on a track along the left-field wall
    ballpark(ctx) {
        const T = tools(ctx), y = T.Y, W = 168, D = 150;
        T.ground(-W / 2 - 8, -D / 2 - 8, W / 2 + 8, D / 2 + 8, 'plaza');
        // the station front (local front, +z) and the long brick walls
        T.fbox(-30, D / 2 - 12, 90, 22, y, 24, FAC.BRICK_RED, { tint: 1.0, flags: 1, name: 'Union Station Ballpark' });
        for (let k = 0; k < 6; k++) T.pbox(-65 + k * 14, y + 6, D / 2 - 0.6, 6, 14, 0.6, 0x3a5a7a);
        T.text('UNION STATION', -30, y + 21, D / 2 - 0.4, 2.6, 0, 1, 60);
        T.fbox(40, D / 2 - 30, 40, 50, y, 32, FAC.GLASS_TEAL, { tint: 0.8 });
        T.fbox(-W / 2 + 8, -10, 16, D - 40, y, 30, FAC.BRICK_RED, { tint: 0.94 });
        T.fbox(W / 2 - 8, -10, 16, D - 40, y, 30, FAC.CONCRETE, { tint: 0.9 });
        T.fbox(0, -D / 2 + 8, W - 30, 16, y, 26, FAC.CONCRETE, { tint: 0.88 });
        // the field and the stands inside
        T.pbox(0, y + 0.1, -12, W - 50, 0.2, D - 70, 0x3f8a3a, { asIs: true });
        T.pbox(-20, y + 0.32, -2, 30, 0.06, 30, 0xb08050, { turn: Math.PI / 4 });
        for (let k = 0; k < 3; k++) T.pbox(0, y + 2 + k * 6, -D / 2 + 22 + k * 6, W - 40, 6, 8, k === 2 ? 0xd8d8dc : hcol.navy);
        // the roof: three steel panels on the rails, the one over the field drawn half open
        for (let k = 0; k < 3; k++) {
            const lx = -56 + k * 56 + (k === 1 ? 22 : 0);
            T.pbox(lx, y + 46, -6, 58, 2.2, D - 16, k === 1 ? 0xb8bcc4 : 0xa8acb4);
            for (let s = -2; s <= 2; s++) T.pbox(lx, y + 48.2, -6 + s * 30, 58, 1.2, 1, 0x7a7e86);
        }
        for (const e of [-1, 1]) T.pbox(0, y + 44, e * (D / 2 - 10), W + 4, 2, 3, COL.dark);
        // the locomotive on its track along the top of the left-field wall
        T.pbox(-W / 2 + 8, y + 30.4, -10, 3, 0.4, D - 44, COL.rail);
        T.pbox(-W / 2 + 8, y + 30.8, -30, 3.2, 4.2, 14, 0x2a2a2e); T.cyl(-W / 2 + 8, y + 35, -36, 0.5, 2, 0x2a2a2e);
        T.pbox(-W / 2 + 8, y + 30.8, -16, 3.2, 3.0, 10, 0x8a2a1e);
        for (let k = 0; k < 6; k++) T.light(-W / 2 + 20 + k * 30, y + 45, -D / 2 + 16, 'flood');
        T.text('HOME OF THE HOUSTON GUSHERS', 40, y + 26, D / 2 - 4.6, 1.5, 0, 1, 40);
    },

    // The arena: a low box of glass and silver panels with a band of screens round its top
    arena(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-70, -60, 70, 60, 'plaza');
        T.fbox(0, 0, 124, 96, y, 34, FAC.GLASS_TEAL, { tint: 0.75, name: 'The Bayou Arena' });
        T.pbox(0, y + 34, 0, 126, 2, 98, 0xc8ccd0);
        T.pbox(0, y + 24, 48.4, 100, 6, 0.4, 0x1a1e26); T.pbox(0, y + 24, -48.4, 100, 6, 0.4, 0x1a1e26);
        T.text('THE BAYOU ARENA', 0, y + 27, 48.7, 3, 0, 1, 90);
        T.text('THE BAYOU ARENA', 0, y + 27, -48.7, 3, 2, 1, 90);
        for (const [a, b] of [[-60, 54], [0, 54], [60, 54]]) T.lamp(a, b);
        for (let k = 0; k < 4; k++) T.light(-45 + k * 30, y + 36, 0, 'flood');
    },

    // The soccer stadium in EaDo: orange and black, a skin of slatted panels and a roof over the stands on all sides
    soccer(ctx) {
        const T = tools(ctx), y = T.Y, W = 156, D = 120;
        T.ground(-W / 2 - 6, -D / 2 - 6, W / 2 + 6, D / 2 + 6, 'plaza');
        for (const [lx, lz, w, d] of [[0, D / 2 - 7, W, 14], [0, -D / 2 + 7, W, 14], [W / 2 - 7, 0, 14, D - 28], [-W / 2 + 7, 0, 14, D - 28]]) T.fbox(lx, lz, w, d, y, 22, FAC.METAL_SHED, { tint: 0.5, name: lz > 50 ? 'EaDo Stadium' : undefined, flags: lz > 50 ? 1 : 0 });
        for (let k = 0; k < 26; k++) T.pbox(-W / 2 + 3 + k * 6, y + 4, D / 2 + 0.3, 2.2, 16, 0.4, k % 2 ? hcol.orange : 0x1a1a1a);
        T.pbox(0, y + 0.1, 0, W - 34, 0.2, D - 34, 0x3f8a3a);
        for (const e of [-1, 1]) { T.pbox(0, y + 26, e * (D / 2 - 14), W, 1.4, 28, 0x2a2a2a); T.pbox(e * (W / 2 - 14), y + 26, 0, 28, 1.4, D - 56, 0x2a2a2a); }
        T.pbox(0, y + 0.32, 0, 0.3, 0.04, D - 36, COL.white); T.cyl(0, y + 0.3, 0, 8, 0.05, COL.white);
        for (const [a, b] of [[-W / 2 + 6, -D / 2 + 6], [W / 2 - 6, -D / 2 + 6], [-W / 2 + 6, D / 2 - 6], [W / 2 - 6, D / 2 - 6]]) { T.cyl(a, y, b, 0.6, 38, COL.steel, { kind: 3, collide: true }); T.light(a, y + 38, b, 'flood'); }
        T.text('EADO STADIUM', 0, y + 19, D / 2 + 0.6, 3, 0, 1, 80);
        T.text('SHIP CHANNEL FC', 0, y + 19, -D / 2 - 0.6, 3, 2, 1, 80);
    },

    // Discovery Green: the lawn by the convention centre, its lake, the stage with the big screen, the trees and the
    // lights hung between poles (no building: the lawn is open)
    greenlawn(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-60, -50, 60, 50, 'lawn');
        T.water(-24, 18, 46, 26, y + 0.3, true);
        T.pbox(30, y, -20, 22, 1.2, 12, COL.concrete, { collide: true });
        T.pbox(30, y + 1.2, -25.5, 22, 9, 0.6, 0x1a1e26);
        for (const e of [-1, 1]) T.cyl(30 + e * 11, y, -20, 0.25, 11, COL.steel, { kind: 3 });
        T.pbox(30, y + 11, -20, 23, 0.4, 13, COL.white);
        for (let k = 0; k < 8; k++) T.cyl(-50 + k * 14, y, -44, 0.12, 6, COL.dark, { kind: 3 });
        for (let k = 0; k < 8; k++) T.light(-50 + k * 14, y + 6, -44, 'lamp', { gy: y });
        for (const [a, b] of [[-50, -10], [-40, 40], [0, 44], [44, 30], [50, 6], [-6, -30], [-30, -34]]) T.tree(a, b, ctx.G.TREE.LIVEOAK, 1.5);
        T.text('DISCOVERY GREEN', 30, y + 10.4, -14.2, 1.2, 0, 2, 20);
    },

    // The fountain at the museums' circle: a round basin with a ring of jets round a tall one
    fountain(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-24, -24, 24, 24, 'plaza');
        T.cyl(0, y, 0, 15, 0.5, COL.granite, { kind: 1, collide: true });
        T.water(0, 0, 28, 28, y + 0.55, true);
        T.cyl(0, y + 0.5, 0, 3, 1.4, COL.granite, { kind: 1 });
        T.cyl(0, y + 1.9, 0, 0.5, 8, hcol.foam);
        for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; T.cyl(Math.cos(a) * 9, y + 0.5, Math.sin(a) * 9, 0.25, 3 + (k % 2) * 1.6, hcol.foam); }
        for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + 0.3; T.lamp(Math.cos(a) * 20, Math.sin(a) * 20, 5); }
        T.text('MUSEUM CIRCLE', 0, y + 1.4, 16, 0.8, 0, 2);
    },

    // The fine arts halls: a limestone hall with a row of columns, and a long low modern hall of glass behind
    museum(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-46, -30, 46, 30, 'plaza');
        T.fbox(-20, 0, 48, 34, y, 16, FAC.MODERN, { tint: 0.96, name: 'The Fine Arts Halls' });
        for (let k = 0; k < 7; k++) T.cyl(-40 + k * 6.6, y, 18.5, 0.8, 13, hcol.limestone, { kind: 1, collide: true });
        T.pbox(-20, y + 13, 18.5, 44, 1.6, 3.4, hcol.limestone);
        T.fbox(25, 0, 36, 44, y, 12, FAC.GLASS_TEAL, { tint: 0.92 });
        T.pbox(25, y + 12, 0, 38, 0.8, 46, COL.white);
        T.text('THE FINE ARTS HALLS', -20, y + 15.2, 20.4, 1.2, 0, 1, 40);
    },

    // Hermann Park's reflecting pool: a long sheet of still water between rows of oaks, a stone obelisk at the far end
    pool(ctx) {
        const T = tools(ctx), y = T.Y, L = 170, Wd = 22;
        T.ground(-Wd / 2 - 16, -L / 2 - 12, Wd / 2 + 16, L / 2 + 12, 'lawn');
        T.water(0, 0, Wd, L, y + 0.35, false);
        for (const e of [-1, 1]) T.pbox(e * (Wd / 2 + 0.6), y, 0, 1.2, 0.5, L + 2, COL.granite);
        for (const e of [-1, 1]) T.pbox(0, y, e * (L / 2 + 0.6), Wd + 2.4, 0.5, 1.2, COL.granite);
        T.pbox(0, y, -L / 2 - 8, 6, 1, 6, COL.granite, { collide: true });
        T.pyramid(0, y + 1, -L / 2 - 8, 3.2, 1.2, 20, 6, hcol.limestone);
        for (let k = 0; k < 9; k++) for (const e of [-1, 1]) T.tree(e * (Wd / 2 + 9), -L / 2 + 10 + k * (L - 20) / 8, ctx.G.TREE.LIVEOAK, 1.4 + (k % 3) * 0.1);
        T.text('REFLECTING POOL', 0, y + 1.2, L / 2 + 6, 0.8, 0, 2);
    },

    // The Medical Center's tower: a tall white hospital with green glass, a helipad and its red H on the roof
    hospital(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-46, -46, 46, 46, 'plaza');
        T.fbox(0, 0, 72, 52, y, 16, FAC.MODERN, { tint: 1.0, flags: 1, name: 'Medical Center Tower' });
        T.fbox(0, 0, 52, 30, y + 16, 124, FAC.MODERN, { tint: 1.02, collide: false });
        T.fbox(0, 0, 54, 12, y + 16, 118, FAC.GLASS_TEAL, { tint: 0.9, collide: false });
        T.cyl(0, y + 140, 0, 11, 1.2, COL.concrete);
        T.cyl(0, y + 141.2, 0, 8, 0.06, 0xd03030);
        T.pbox(0, y + 141.3, 0, 1.2, 0.04, 6, COL.white); T.pbox(-2, y + 141.3, 0, 0.6, 0.04, 6, COL.white); T.pbox(2, y + 141.3, 0, 0.6, 0.04, 6, COL.white);
        for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; T.light(Math.cos(a) * 10.5, y + 141.6, Math.sin(a) * 10.5, 'beacon'); }
        T.pbox(0, y + 4, 26.4, 28, 4, 6, COL.white); T.text('EMERGENCY', 0, y + 5.8, 29.5, 1.2, 0, 1, 24);
        T.text('MEDICAL CENTER TOWER', 0, y + 13, 26.2, 1.4, 0, 1, 50);
        for (const [a, b] of [[-40, 40], [40, 40]]) T.lamp(a, b);
    },
    // the children's hospital beside it: lower, in panels of colour
    hospital2(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-40, -40, 40, 40, 'plaza');
        T.fbox(0, 0, 60, 44, y, 14, FAC.MODERN, { tint: 1.0, flags: 1, name: 'Bayou Children\'s Hospital' });
        T.fbox(0, 0, 44, 30, y + 14, 80, FAC.GLASS_BLUE, { tint: 1.05, collide: false });
        for (let k = 0; k < 5; k++) T.pbox(-22.3, y + 18 + k * 15, 0, 0.5, 9, 26, [0xe8442c, 0xe8b830, 0x2ab0c0, 0x7a3ac0, 0x3a9a5a][k]);
        T.cyl(0, y + 94, 0, 9, 1, COL.concrete); T.cyl(0, y + 95, 0, 6.5, 0.06, 0xd03030);
        T.light(0, y + 96, 0, 'beacon');
        T.text('BAYOU CHILDREN\'S HOSPITAL', 0, y + 11, 22.2, 1.2, 0, 1, 44);
    },

    // The trail along Buffalo Bayou: a wide path on the south bank with lamps, benches and live oaks, from the
    // west end of the park to Downtown, found by rule along the water's edge (no line written in: the path runs at
    // a set distance from the bank, wherever the bayou bends); and the old reservoir's cistern by the trail, a low
    // concrete hall on columns (def.path gives the stretch: its two ends)
    bayoutrail(ctx) {
        const G = ctx.G, plan = G.plan, pts = ctx.def.path;
        const ends = [pts[0], pts[pts.length - 1]].map(([la, lo]) => toGame(la, lo));
        const wet = (x, z) => plan.heightAt(x, z) < -0.4;
        let n = 0, prev = null, cist = false;
        for (let x = ends[0][0]; x < ends[1][0]; x += 9) {
            const z0 = ends[0][1] + (ends[1][1] - ends[0][1]) * (x - ends[0][0]) / (ends[1][0] - ends[0][0]);
            // the water's south bank near the line: the first dry ground south of the water
            let bank = null;
            for (let dz = -260; dz <= 260 && bank === null; dz += 4) if (wet(x, z0 + dz) && !wet(x, z0 + dz + 4)) { let k = dz + 4; while (k < dz + 60 && wet(x, z0 + k)) k += 2; bank = z0 + k; }
            if (bank === null) { prev = null; continue; }
            const z = bank + 16, g = G.H(x, z);
            if (wet(x, z) || G.isOcc(x, z)) { prev = null; continue; }
            const nr = plan.nearestRoad(x, z, 14, ANY_ROAD);
            if (nr && nr.dist < 8) { prev = null; continue; }
            const rot = prev ? Math.atan2(-(z - prev[1]), x - prev[0]) : 0;
            G.plain(x, g - 0.45, z, 10.2, 0.52, 3.6, 0xbab4a6, { rot, asIs: true });
            if (n % 5 === 0) { const lz = z + 2.8, lg = G.H(x, lz); G.cyl(x, lg, lz, 0.1, 4.6, 0x2a2e34, { collide: false, kind: 3 }); G.C.lights.push({ x, y: lg + 4.6, z: lz, kind: 'lamp', gy: lg }); }
            if (n % 7 === 3) G.prop(G.PROP.BENCH, x, z + 2.6, rot + Math.PI);
            if (n % 6 === 1 && !G.isOcc(x, z + 9) && !wet(x, z + 9)) G.tree(x, z + 9, n % 3 ? G.TREE.LIVEOAK : G.TREE.BROAD, 1.3);
            // the cistern, once, where the trail has room for it
            if (!cist && n > 40 && !G.isOcc(x, z + 26) && !wet(x, z + 26)) {
                const nr2 = plan.nearestRoad(x, z + 26, 40, ANY_ROAD);
                if (!nr2 || nr2.dist > 30) {
                    const T = tools({ G, x, z: z + 26, y: G.H(x, z + 26), yaw: 0 });
                    T.fbox(0, 0, 30, 18, T.Y, 3.2, FAC.CONCRETE, { tint: 0.86, name: 'The Old Cistern' });
                    T.text('THE OLD CISTERN', 0, T.Y + 2.4, -9.2, 0.6, 2, 2);
                    cist = true;
                }
            }
            prev = [x, z]; n++;
        }
        if (n < 20) throw new Error('no bank found for the trail');
    },

    // The freeways round Downtown are the map's own; here are their big green signs on gantries over the lanes
    loopsigns(ctx) {
        const G = ctx.G, plan = G.plan;
        const names = [['I-45  NORTH', 'DALLAS'], ['I-10  WEST', 'SAN ANTONIO'], ['I-45  SOUTH', 'GALVESTON'], ['I-10  EAST', 'BEAUMONT'], ['US-59  SOUTH', 'VICTORIA'], ['US-59  NORTH', 'CLEVELAND'], ['DOWNTOWN', 'EXITS 47A-48B']];
        let n = 0;
        const hw = plan.edges.filter((e) => e.cls === 4 && e.miami && Math.hypot((plan.nodes[e.a].x + plan.nodes[e.b].x) / 2 - ctx.x, (plan.nodes[e.a].z + plan.nodes[e.b].z) / 2 - ctx.z) < 2600);
        hw.sort((p, q) => (plan.nodes[p.a].z + plan.nodes[p.b].z) - (plan.nodes[q.a].z + plan.nodes[q.b].z));
        const placed = [];
        for (const e of hw) {
            const a = plan.nodes[e.a], b = plan.nodes[e.b], L = Math.hypot(b.x - a.x, b.z - a.z); if (L < 50) continue;
            const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
            if (placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < 520)) continue;
            // (only where the freeway runs on the ground, and nothing else crosses the gantry's span: a road under or
            // over it, or a deck's edge, would leave a post in a lane or in the air)
            const g = plan.edgeHeight(e, 0.5);
            if (!Number.isFinite(g) || Math.abs(g - G.H(x, z)) > 0.4) continue;
            const ux = (b.x - a.x) / L, uz = (b.z - a.z) / L, half = 10.4;
            let clash = false;
            for (const s of [-1, 1]) {
                const px = x - s * uz * half, pz = z + s * ux * half, nr = plan.nearestRoad(px, pz, 14, ANY_ROAD);
                if (nr && nr.edge !== e && nr.dist < ROAD_HALF[nr.edge.cls] + 1.5) clash = true;
                if (Math.abs(G.H(px, pz) - g) > 0.6) clash = true;
            }
            if (clash) continue;
            placed.push([x, z]);
            const T = tools({ G, x, z, y: g, yaw: Math.atan2(ux, uz) });
            for (const s of [-1, 1]) T.cyl(s * half, g, 0, 0.3, 9.4, 0x8a8f94, { kind: 3, collide: true });
            T.pbox(0, g + 8.8, 0, half * 2 + 0.6, 0.6, 0.45, 0x8a8f94);
            const nm = names[n++ % names.length];
            for (const [s, face] of [[-1, 0], [1, 2]]) {
                T.pbox(s * 4.4, g + 5.6, face === 0 ? 0.3 : -0.3, 8.2, 3.2, 0.16, 0x0a5a34);
                T.text(nm[0], s * 4.4, g + 7.9, face === 0 ? 0.42 : -0.42, 0.85, face, 2, 7.6);
                T.text(nm[1], s * 4.4, g + 6.5, face === 0 ? 0.42 : -0.42, 0.7, face, 2, 7.6);
            }
        }
        if (!placed.length) throw new Error('no freeway near the hook');
    },
};
