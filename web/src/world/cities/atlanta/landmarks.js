// The places people know in Atlanta (round 21), each an original model made of the game's own primitives at its
// real position (data/cities/atlanta.js `landmarks`): facade boxes for the walls (their windows light at night),
// plain boxes and drums for the rest, the game's lamps and beacons, lettering for the names. No model, texture or
// logo comes from anywhere else.
import { tools, COL, FAC } from './kit.js';
import { toGame } from '../../miami/consts.js';      // (world/region.js re-exports with a form the game's bundler does not take)

export const landmarks = {
    // Bank of America Plaza: the tallest tower of the city, a red-brown shaft with notched corners under an open
    // gilded pyramid and a spire (312 m)
    plaza(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-46, -46, 46, 46, 'plaza');
        T.fbox(0, 0, 60, 60, y, 11.4, FAC.CONCRETE, { flags: 1, name: 'Bank of America Plaza' });
        T.fbox(0, 0, 42, 42, y + 11.4, 228, FAC.DARK_GOLD, { tint: 1.12, collide: false });
        // (the corners stand back: four slimmer shafts fill the cross)
        T.fbox(0, 0, 48, 30, y + 11.4, 220.4, FAC.DARK_GOLD, { tint: 1.0, collide: false });
        T.fbox(0, 0, 30, 48, y + 11.4, 220.4, FAC.DARK_GOLD, { tint: 1.0, collide: false });
        T.pbox(0, y + 239.4, 0, 43, 1.6, 43, COL.redGranite);
        // the open pyramid: gilded courses with the sky between them, a solid core behind
        T.pyramid(0, y + 241, 0, 40, 5, 44, 20, COL.gold, true);
        T.pyramid(0, y + 241, 0, 30, 3, 44, 10, COL.goldDark, false);
        T.cyl(0, y + 285, 0, 1.3, 20, COL.gold);
        T.cyl(0, y + 305, 0, 0.5, 7, COL.gold, { kind: 3 });
        T.light(0, y + 312.5, 0, 'beacon');
        for (const [a, b] of [[-20, -20], [20, -20], [20, 20], [-20, 20]]) T.light(a, y + 242, b, 'flood');
        for (const [a, b] of [[-34, 34], [34, 34], [-34, -34], [34, -34]]) T.lamp(a, b);
        T.text('BANK OF AMERICA PLAZA', 0, y + 8.6, 30.2, 1.5, 0, 1, 40);
    },

    // The Westin Peachtree Plaza: a round tower of dark glass with a lift tube up its side and a revolving
    // restaurant under the crown (220 m)
    westin(ctx) {
        const T = tools(ctx), y = T.Y;
        T.fbox(0, 0, 66, 66, y, 15.2, FAC.CONCRETE, { flags: 1, name: 'Westin Peachtree Plaza' });
        T.round(0, 0, 28.98, y + 15.2, 186.2, FAC.GLASS_BLUE, 6, { tint: 0.62 });
        T.cyl(0, y + 201.4, 0, 30.5, 1.2, COL.dark);
        T.round(0, 0, 26.1, y + 202.6, 7.6, FAC.GLASS_TEAL, 6, { tint: 1.1 });        // the revolving restaurant
        T.cyl(0, y + 210.2, 0, 27.5, 1.4, COL.concrete);
        T.cyl(0, y + 211.6, 0, 20, 5.5, COL.dark);
        T.cyl(0, y + 217.1, 0, 0.45, 9, COL.white, { kind: 3 });
        T.cyl(31.2, y, 0, 4.2, 214, COL.glass);                                         // the lift tube
        T.light(0, y + 226.5, 0, 'beacon');
        T.light(31.2, y + 214.5, 0, 'beacon');
        T.text('WESTIN', 0, y + 204.4, 26.4, 3.2, 0, 1);
        T.text('WESTIN PEACHTREE PLAZA', 0, y + 11.6, 33.2, 1.5, 0, 1, 44);
        for (const [a, b] of [[-37, 37], [37, 37]]) T.lamp(a, b);
    },

    // The Georgia State Capitol: limestone wings, a portico of columns, and the gold dome on its drum
    capitol(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-70, -52, 70, 60, 'lawn');
        T.ground(-12, 20, 12, 58, 'plaza');
        T.fbox(0, 0, 105.6, 39.6, y, 23.4, FAC.MODERN, { tint: 0.94, name: 'Georgia State Capitol' });
        T.fbox(0, 0, 38.4, 57.6, y, 26.4, FAC.MODERN, { tint: 0.96, collide: false });
        for (const e of [-1, 1]) T.fbox(e * 44, 0, 19.2, 48, y, 23.4, FAC.MODERN, { tint: 0.92 });
        T.pbox(0, y + 23.4, 0, 107, 1.2, 41, COL.limestone); T.pbox(0, y + 26.4, 0, 40, 1.2, 59, COL.limestone);
        // the portico on the west front: steps, six columns, a pediment
        for (let k = 0; k < 5; k++) T.pbox(0, y + k * 0.5, 31.5 + (4 - k) * 1.1, 30, 0.5, 6 + (4 - k) * 2.2, COL.limestone, { collide: k === 4 });
        for (let k = 0; k < 6; k++) T.cyl(-12.5 + k * 5, y + 2.5, 33.4, 0.95, 15, COL.limestone, { kind: 1, collide: true });
        T.pbox(0, y + 17.5, 32.4, 29, 1.6, 6.4, COL.limestone);
        ctx.G.gable(...T.at(0, 32.4), 29, 6.4, y + 19.1, 5, T.yaw, COL.limestone);
        // the drum: a ring of columns, then windows, then the dome
        T.cyl(0, y + 26.4, 0, 14.6, 5, COL.limestone, { kind: 1 });
        T.round(0, 0, 11.6, y + 31.4, 10.8, FAC.MODERN, 6, { tint: 0.98 });
        for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; T.cyl(Math.cos(a) * 13.4, y + 31.4, Math.sin(a) * 13.4, 0.55, 10.8, COL.limestone, { kind: 1 }); }
        T.cyl(0, y + 42.2, 0, 14.4, 1.5, COL.limestone, { kind: 1 });
        T.cyl(0, y + 43.7, 0, 12.2, 4.2, COL.limestone, { kind: 1 });
        T.dome(0, y + 47.9, 0, 12, 13.5, COL.gold, 10);
        // the lantern and the statue with her torch
        T.cyl(0, y + 61.3, 0, 2.6, 6.2, COL.limestone, { kind: 1 });
        T.dome(0, y + 67.5, 0, 2.7, 2.6, COL.gold, 4);
        T.cyl(0, y + 70.1, 0, 0.45, 4.6, 0x7a8a80); T.pbox(0.5, y + 73.6, 0, 0.25, 2.2, 0.25, 0x7a8a80);
        T.light(0.5, y + 76, 0, 'flood');
        for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + 0.39; T.light(Math.cos(a) * 15, y + 44.5, Math.sin(a) * 15, 'flood'); }
        for (const [a, b] of [[-20, 44], [20, 44], [-48, 30], [48, 30], [-48, -30], [48, -30]]) T.lamp(a, b, 6);
        for (const [a, b] of [[-60, 40], [60, 40], [-62, -10], [62, -10], [-30, 52], [30, 52]]) T.tree(a, b, ctx.G.TREE.LIVEOAK, 1.5);
        T.text('GEORGIA STATE CAPITOL', 0, y + 20.6, 35.7, 1.3, 0, 1, 26);
    },

    // The stadium with the pinwheel roof: an eight-sided bowl of glass and angled steel, eight roof petals that
    // close like a camera's shutter round the opening, a ring of light under them
    stadium(ctx) {
        const T = tools(ctx), y = T.Y, A = 118, side = 2 * A * Math.tan(Math.PI / 8);
        T.ground(-150, -150, 150, 150, 'plaza');
        for (let k = 0; k < 8; k++) {
            const a = k * Math.PI / 4, cx = Math.sin(a), cz = Math.cos(a);
            T.fbox(cx * (A - 14), cz * (A - 14), side + 0.5, 28, y, 49.4, k % 2 ? FAC.GLASS_TEAL : FAC.GLASS_BLUE, { turn: a, tint: 0.8, bury: 1 });
            // the angled steel fins at each corner, and the upper wall leaning back
            const b = a + Math.PI / 8;
            T.pbox(Math.sin(b) * (A + 6), y, Math.cos(b) * (A + 6), 14, 58, 5, 0x4a5058, { turn: b + 0.5, collide: true });
            T.pbox(cx * (A - 24), y + 49.4, cz * (A - 24), side * 0.86, 9, 22, 0x565c66, { turn: a });
        }
        // the seats and the pitch seen through the roof
        T.cyl(0, y + 0.2, 0, 104, 1.2, 0x3a3e46); T.cyl(0, y + 1.4, 0, 60, 0.4, 0x3f8a3a);
        // the roof: eight long petals, each turned off the radius, overlapping round the opening
        const ry = y + 58.4;
        for (let k = 0; k < 8; k++) {
            const a = k * Math.PI / 4 + 0.2, r = 70;
            T.pbox(Math.sin(a) * r, ry + (k % 2) * 1.2, Math.cos(a) * r, 46, 2.4, 104, COL.white, { turn: a + 0.62 });
            T.pbox(Math.sin(a) * r, ry + (k % 2) * 1.2 + 2.4, Math.cos(a) * r, 3, 1.2, 104, 0x8a9098, { turn: a + 0.62 });
            T.light(Math.sin(a) * 40, ry - 1, Math.cos(a) * 40, 'flood');
            T.light(Math.sin(a) * (A + 4), y + 30, Math.cos(a) * (A + 4), 'flood');
        }
        T.cyl(0, ry - 3.4, 0, 46, 3.2, 0x20242a);        // the ring of screens under the opening
        T.text('ATLANTA STADIUM', 0, y + 40, A + 0.4, 5, 0, 1, 80);
        T.text('ATLANTA STADIUM', 0, y + 40, -A - 0.4, 5, 2, 1, 80);
        T.text('HOME OF THE ATLANTA FIREBIRDS', A + 0.4, y + 40, 0, 3, 1, 1, 80);
        for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2 + 0.13; T.lamp(Math.sin(a) * 142, Math.cos(a) * 142, 9); }
    },

    // Centennial Olympic Park: the fountain of rings in its paved court, the tall light towers round it
    fountain(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-52, -40, 52, 40, 'plaza');
        // five interlocked rings laid flat: each a rim of stone with water inside
        for (const [a, b] of [[-22, -6], [0, -6], [22, -6], [-11, 7], [11, 7]]) {
            T.cyl(a, y, b, 10.4, 0.28, COL.granite, { kind: 1 });
            T.water(a, b, 19, 19, y + 0.34, true);
            for (let k = 0; k < 5; k++) { const an = k / 5 * Math.PI * 2; T.cyl(a + Math.cos(an) * 5.5, y + 0.3, b + Math.sin(an) * 5.5, 0.16, 2.6 + (k % 2) * 1.4, 0xcfe6f2); }
            T.cyl(a, y + 0.3, b, 0.2, 5.2, 0xcfe6f2);
        }
        for (const [a, b] of [[-44, -30], [44, -30], [-44, 30], [44, 30], [0, -34], [0, 34]]) {
            T.cyl(a, y, b, 0.9, 1.2, COL.granite, { kind: 1, collide: true });
            T.cyl(a, y + 1.2, b, 0.42, 19, 0xc8ccd0, { kind: 3 });
            T.pbox(a, y + 20.2, b, 2.4, 3.2, 2.4, 0xe8e2c8);
            T.light(a, y + 23.6, b, 'lamp', { gy: y });
        }
        for (let k = 0; k < 8; k++) { T.cyl(-49 + k * 14, y, 39, 0.07, 9, 0xd0d0d0, { kind: 3 }); T.pbox(-48.2 + k * 14, y + 7.6, 39, 1.6, 1.1, 0.06, [0xc83a3a, 0x3a6ac8, 0xe8c83a, 0x3a9a5a][k % 4]); }
        T.pbox(0, y, -39, 30, 1.5, 1.2, COL.granite, { collide: true });
        T.text('CENTENNIAL OLYMPIC PARK', 0, y + 0.75, -38.3, 1.0, 0, 1, 28);
        for (const [a, b] of [[-50, 0], [50, 0], [-30, 38], [30, 38], [-30, -44], [30, -44]]) T.tree(a, b, ctx.G.TREE.LIVEOAK, 1.4);
    },

    // The big wheel on the edge of the park: the game's own wheel (world/landmarks.js builds and turns it)
    wheel(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-22, -16, 22, 16, 'plaza');
        ctx.G.C.landmarks.wheel = { x: T.X, z: T.Z, y };
        T.fbox(0, 13, 16, 6.4, y, 4.6, FAC.SHOP1, { flags: 1, name: 'The Big Wheel' });
        T.text('THE BIG WHEEL', 0, y + 5.4, 16.3, 1.2, 0, 1);
        for (const e of [-1, 1]) T.lamp(e * 19, 12, 6);
    },

    // The Fox Theatre: a Moorish picture palace of cream and tan brick, onion domes and minarets, its marquee
    // over the pavement
    fox(ctx) {
        const T = tools(ctx), y = T.Y;
        T.fbox(0, -6, 57.6, 66, y, 19.8, FAC.STUCCO, { tint: 1.0, name: 'Fox Theatre' });
        T.fbox(0, 20, 43.2, 21.6, y, 23.1, FAC.STUCCO, { tint: 1.06, flags: 1, collide: false });
        for (let k = 0; k < 4; k++) T.pbox(0, y + 5 + k * 4.6, 31.0, 43.6, 0.5, 0.5, 0xb08a58);       // the bands of tan brick
        T.fbox(-6, -26, 36, 25.2, y + 19.8, 10.8, FAC.BRICK_BROWN, { tint: 1.1, collide: false });       // the stage house
        for (let k = 0; k < 9; k++) T.pbox(-20 + k * 5, y + 23.1, 30.6, 2.6, 1.8 + (k % 2) * 1.2, 0.8, COL.cream);            // the crenellated parapet
        // the corner towers with their onion domes, the big dome over the entrance, two minarets
        for (const [a, b, r] of [[-19, 28, 4.2], [19, 28, 4.2], [0, 22, 6.4]]) {
            T.cyl(a, y + 23.1, b, r, 7.6, COL.cream, { kind: 1 });
            T.cyl(a, y + 30.7, b, r * 1.12, 1.6, COL.copper);
            T.dome(a, y + 32.3, b, r * 1.12, r * 1.25, COL.copper, 7);
            T.cyl(a, y + 32.3 + r * 1.25, b, 0.25, 3.2, COL.gold, { kind: 3 });
        }
        for (const e of [-1, 1]) { T.cyl(e * 27.5, y, 30, 1.5, 34, COL.cream, { kind: 1, collide: true }); T.dome(e * 27.5, y + 34, 30, 1.9, 2.6, COL.copper, 4); T.cyl(e * 27.5, y + 36.6, 30, 0.14, 2.4, COL.gold, { kind: 3 }); }
        // the marquee and the upright sign
        T.pbox(0, y + 4.6, 34.4, 22, 2.2, 7, 0x2a1a14);
        T.pbox(0, y + 6.8, 34.4, 22.6, 0.3, 7.6, COL.gold);
        T.text('FOX THEATRE', 0, y + 5.7, 37.95, 1.5, 0, 1, 20);
        T.text('FOX THEATRE', 11.05, y + 5.7, 34.4, 1.2, 1, 1, 6.6); T.text('FOX THEATRE', -11.05, y + 5.7, 34.4, 1.2, 3, 1, 6.6);
        T.pbox(13, y + 9, 32.6, 1.2, 15, 3.2, 0x8a1a1a);
        T.text('FOX', 13, y + 21.6, 34.25, 2.0, 0, 1, 3);
        for (let k = 0; k < 5; k++) T.light(-8 + k * 4, y + 4.4, 35, 'lamp', { gy: y });
        T.light(0, y + 46, 22, 'flood');
    },

    // The aquarium: a ship's hull of blue glass and metal riding a wave of white roofs
    aquarium(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-80, -62, 80, 70, 'plaza');
        T.fbox(-8, -8, 118.8, 79.2, y, 19, FAC.MODERN, { tint: 0.86, name: 'Georgia Aquarium' });
        // the hull: two long glass flanks that meet at the bow
        for (const e of [-1, 1]) T.fbox(34 + 0, e * 15.5, 76.8, 15, y, 30.4, FAC.GLASS_BLUE, { turn: e * 0.2, tint: 0.92 });
        T.fbox(20, 0, 60, 30, y, 30.4, FAC.GLASS_BLUE, { tint: 0.85, collide: false });
        T.pbox(73, y, 0, 6, 34, 2.2, 0x2a66b0, { turn: 0 });
        for (const e of [-1, 1]) T.pbox(34, y + 30.4, e * 15.5, 78, 1.6, 16.4, 0x2a66b0, { turn: e * 0.2 });
        // the wave: white roof slabs stepping up and down behind the hull
        for (let k = 0; k < 9; k++) T.pbox(-62 + k * 13.2, y + 19, -8, 13.4, 2.2 + 5.5 * (0.5 + 0.5 * Math.sin(k * 0.9)), 80, k % 2 ? COL.white : 0xcfe0ee);
        T.fbox(-8, 40, 44, 16, y, 7.6, FAC.SHOP2, { flags: 1, collide: false });
        T.text('GEORGIA AQUARIUM', -8, y + 9.2, 48.2, 2.2, 0, 1, 40);
        T.text('GEORGIA AQUARIUM', 38, y + 24, 30, 2.6, 0, 1, 60);
        for (const [a, b] of [[-60, 56], [-30, 60], [0, 60], [30, 60], [60, 52]]) T.lamp(a, b);
        for (let k = 0; k < 6; k++) T.light(-50 + k * 20, y + 28, 34, 'flood');
    },

    // Ponce City Market: the vast brick mail-order warehouse on Ponce de Leon Avenue, its tower, and the big
    // letters on the roof
    pcm(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-104, -56, 104, 88, 'concrete');
        T.fbox(0, -36, 189, 40, y, 40, FAC.FACTORY, { tint: 1.02, flags: 1, name: 'Ponce City Market' });
        for (const a of [-72, -24, 24, 72]) T.fbox(a, 22, 40.5, 80, y, a === -24 || a === 24 ? 35 : 30, FAC.FACTORY, { tint: 0.96 + (a > 0 ? 0.05 : 0) });
        T.fbox(0, -36, 27, 27, y + 40, 28, FAC.BRICK_RED, { tint: 1.05, collide: false });      // the tower
        T.pyramid(0, y + 68, -36, 28, 6, 9, 5, 0x5a6a62);
        T.cyl(0, y + 77, -36, 0.3, 8, COL.white, { kind: 3 }); T.light(0, y + 85.5, -36, 'beacon');
        // the sign on the roof: a steel frame and letters as tall as a floor
        for (let k = 0; k < 9; k++) T.cyl(-56 + k * 14, y + 40, -52, 0.22, 11, COL.dark, { kind: 3 });
        T.pbox(0, y + 44, -52, 114, 0.5, 0.5, COL.dark); T.pbox(0, y + 50.6, -52, 114, 0.5, 0.5, COL.dark);
        T.text('PONCE CITY MARKET', 0, y + 47.4, -52.4, 5.6, 2, 1, 110);
        T.text('PONCE CITY MARKET', 0, y + 47.4, -51.6, 5.6, 0, 1, 110);
        // roof tanks, the food hall's awnings on the yard side, lamps in the courts
        for (const a of [-60, 60]) { T.cyl(a, y + 40, -30, 3.2, 6, 0x7a5a3e, { kind: 2 }); }
        for (const a of [-48, 0, 48]) { T.pbox(a, y + 4.2, 64, 18, 0.3, 4, COL.awning); T.text(['THE FOOD HALL', 'CENTRAL KITCHENS', 'THE SHED'][(a + 48) / 48], a, y + 5.2, 62.3, 0.9, 0, 0); }
        for (const a of [-48, 0, 48]) for (const b of [0, 40]) T.lamp(a, b + 20, 6);
        for (let k = 0; k < 8; k++) T.light(-84 + k * 24, y + 30, -57, 'flood');
    },

    // Lake Clara Meer in Piedmont Park: the long lake in its hollow, the stone bridge end and the gazebo on the shore
    lake(ctx) {
        const T = tools(ctx), y = T.Y, wy = y + 1.25;
        T.ground(-150, -80, 150, 80, 'lawn');
        T.water(0, 0, 150, 88, wy, true); T.water(-62, 6, 96, 62, wy, true); T.water(62, -4, 96, 66, wy, true);
        // the gazebo on the north shore, the dock on the south
        T.cyl(-30, y + 1.9, -52, 5.2, 0.5, COL.limestone, { kind: 1, collide: true });
        for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; T.cyl(-30 + Math.cos(a) * 4.4, y + 2.4, -52 + Math.sin(a) * 4.4, 0.16, 3.2, COL.white, { kind: 3 }); }
        T.dome(-30, y + 5.6, -52, 5.6, 2.6, COL.green, 5);
        T.pbox(20, y + 1.5, 48, 4, 0.3, 22, COL.wood); T.pbox(20, y + 1.5, 38, 14, 0.3, 4, COL.wood);
        for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2; T.tree(Math.cos(a) * 128, Math.sin(a) * 66, k % 3 ? ctx.G.TREE.LIVEOAK : ctx.G.TREE.BROAD, 1.3 + (k % 4) * 0.15); }
        for (const [a, b] of [[-90, -50], [0, -62], [90, -48], [-80, 54], [70, 56]]) T.lamp(a, b, 5);
        T.text('LAKE CLARA MEER', 0, y + 3.2, -66, 0.8, 0, 2);
    },

    // a pond or a reservoir: still water in a level hollow, a rim of stone (def.w, def.d: its size)
    pond(ctx) {
        const T = tools(ctx), y = T.Y, w = ctx.def.w || 60, d = ctx.def.d || 40, big = w > 150;
        T.ground(-w / 2 - 14, -d / 2 - 14, w / 2 + 14, d / 2 + 14, 'lawn');
        T.water(0, 0, w, d, y + 1.2, !big);
        if (big) { for (const e of [-1, 1]) { T.pbox(0, y + 1.0, e * (d / 2 + 1), w + 4, 1.0, 2, COL.concrete, { collide: true }); T.pbox(e * (w / 2 + 1), y + 1.0, 0, 2, 1.0, d + 4, COL.concrete, { collide: true }); } T.fbox(-w / 2 - 16, 0, 12, 21.6, y + 2, 10.8, FAC.BRICK_RED, { name: ctx.def.name }); }
        else for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + 0.4; T.tree(Math.cos(a) * (w / 2 + 9), Math.sin(a) * (d / 2 + 9), ctx.G.TREE.BROAD, 1.1); }
        T.text(ctx.def.name.toUpperCase(), 0, y + 3.4, d / 2 + 6, 0.7, 0, 2);
    },

    // The BeltLine's Eastside Trail: the old railway round the city as a wide concrete path with lamps, benches,
    // murals on the walls beside it and its green signs (def.path: the line it follows)
    beltline(ctx) {
        const G = ctx.G, pts = ctx.def.path.map(([la, lo]) => toGame(la, lo));
        let n = 0;
        for (let k = 0; k + 1 < pts.length; k++) {
            const [ax, az] = pts[k], [bx, bz] = pts[k + 1], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, rot = Math.atan2(-uz, ux);
            const steps = Math.ceil(L / 9);
            for (let i = 0; i < steps; i++, n++) {
                const t = (i + 0.5) / steps, x = ax + (bx - ax) * t, z = az + (bz - az) * t, g = G.H(x, z);
                const nr = G.plan.nearestRoad(x, z, 14);
                if (nr && nr.dist < 7) continue;                                    // (a street crosses here)
                G.plain(x, g - 0.5, z, L / steps + 0.6, 0.58, 4.4, 0xb9b4a8, { rot, asIs: true });
                if (n % 3 === 0) G.plain(x + uz * 3.2, g - 0.5, z - ux * 3.2, L / steps + 0.6, 0.54, 1.4, 0x8a8478, { rot, asIs: true });
                const sideX = -uz, sideZ = ux;
                if (n % 5 === 0) { const lx = x + sideX * 3.1, lz = z + sideZ * 3.1, lg = G.H(lx, lz); G.cyl(lx, lg, lz, 0.1, 5, 0x2a2e34, { collide: false, kind: 3 }); G.C.lights.push({ x: lx, y: lg + 5, z: lz, kind: 'lamp', gy: lg }); }
                if (n % 7 === 3) G.prop(G.PROP.BENCH, x - sideX * 3.0, z - sideZ * 3.0, rot);
                if (n % 11 === 5 && !G.isOcc(x - sideX * 7, z - sideZ * 7)) G.tree(x - sideX * 7, z - sideZ * 7, n % 2 ? G.TREE.LIVEOAK : G.TREE.PINE, 1.2);
                // a painted wall now and then
                if (n % 17 === 8) { const wx = x + sideX * 5.4, wz = z + sideZ * 5.4, wg = G.H(wx, wz); G.plain(wx, wg, wz, 10, 3, 0.4, [0xd8442c, 0x2a8a9a, 0xe8b830, 0x7a3a9a, 0x3a9a5a][(n / 17 | 0) % 5], { rot, asIs: true, collide: true, a: -rot }); G.plain(wx, wg + 3, wz, 10, 0.5, 0.45, [0xe8b830, 0xd8442c, 0x2a8a9a, 0x3a9a5a, 0x7a3a9a][(n / 17 | 0) % 5], { rot, asIs: true }); }
            }
            // a green trail sign where each stretch begins
            const T = tools({ G, x: ax + ux * 6 - uz * 4.6, z: az + uz * 6 + ux * 4.6, y: 0, yaw: Math.atan2(ux, uz) });
            T.roadSign(k % 2 ? 'EASTSIDE TRAIL' : 'ATLANTA BELTLINE', 0, 0, 2, 2.6, 0.5);
        }
    },

    // The Downtown Connector: the freeway through the middle of the city is the map's own; here are its big green
    // signs on gantries over the lanes and the lamp masts along the cutting
    connector(ctx) {
        const G = ctx.G, plan = G.plan;
        const names = [['I-75  I-85  NORTH', 'MARIETTA  GREENVILLE'], ['I-75  I-85  SOUTH', 'MACON  MONTGOMERY'], ['DOWNTOWN CONNECTOR', 'EXIT 249  PEACHTREE ST'], ['I-20  EAST  WEST', 'AUGUSTA  BIRMINGHAM']];
        let n = 0, last = null;
        // every stretch of expressway within 2.4 km of the hook: a gantry about every 600 m, masts between
        const hw = plan.edges.filter((e) => e.cls === 4 && e.miami && Math.hypot((plan.nodes[e.a].x + plan.nodes[e.b].x) / 2 - ctx.x, (plan.nodes[e.a].z + plan.nodes[e.b].z) / 2 - ctx.z) < 2400);
        hw.sort((p, q) => (plan.nodes[p.a].z + plan.nodes[p.b].z) - (plan.nodes[q.a].z + plan.nodes[q.b].z));
        const placed = [];
        for (const e of hw) {
            const a = plan.nodes[e.a], b = plan.nodes[e.b], L = Math.hypot(b.x - a.x, b.z - a.z); if (L < 40) continue;
            const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
            if (placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < 520)) continue;
            placed.push([x, z]);
            const ux = (b.x - a.x) / L, uz = (b.z - a.z) / L, yaw = Math.atan2(ux, uz), g = G.H(x, z), half = 10.5;
            const T = tools({ G, x, z, y: g, yaw });
            for (const s of [-1, 1]) T.cyl(s * half, g, 0, 0.32, 8.2, 0x8a8f94, { kind: 3, collide: true });
            T.pbox(0, g + 7.4, 0, half * 2 + 0.6, 0.8, 0.5, 0x8a8f94);
            const nm = names[n++ % names.length];
            for (const [s, face] of [[-1, 0], [1, 2]]) {
                T.pbox(s * 4.6, g + 6.2, 0, 8.6, 3.4, 0.16, 0x0a5a34);
                T.text(nm[0], s * 4.6, g + 8.6, face === 0 ? 0.12 : -0.12, 0.85, face, 2, 8);
                T.text(nm[1], s * 4.6, g + 7.2, face === 0 ? 0.12 : -0.12, 0.7, face, 2, 8);
            }
            last = [x, z];
        }
        if (!last) throw new Error('no expressway near the hook');
    },

    // A MARTA rail station on its viaduct: the concrete deck on round piers, two platforms under a long canopy,
    // a silver train standing at one of them, the stair tower down to the street
    marta(ctx) {
        const T = tools(ctx), y = T.Y, dy = y + 8.2, L = 190;
        for (let k = 0; k <= 12; k++) { const lx = -L / 2 + k * (L / 12); for (const e of [-1, 1]) T.cyl(lx, y, e * 4.2, 0.9, 8.2, COL.concrete, { kind: 1, collide: true }); T.pbox(lx, dy - 1.1, 0, 2.2, 1.1, 12, COL.concrete); }
        T.pbox(0, dy, 0, L, 0.9, 10.4, COL.concrete);
        // tracks, platforms, the canopy on its posts
        for (const e of [-1, 1]) { for (const r of [-0.72, 0.72]) T.pbox(0, dy + 0.9, e * 2.3 + r, L, 0.16, 0.12, COL.rail); T.pbox(0, dy + 0.9, e * 6.4, 120, 1.1, 3.6, 0xc8c4bc); T.pbox(0, dy + 2.0, e * 4.75, 120, 0.06, 0.5, 0xe8c830); }
        for (let k = 0; k < 9; k++) for (const e of [-1, 1]) T.cyl(-56 + k * 14, dy + 2, e * 7.4, 0.16, 4, COL.steel, { kind: 3 });
        T.pbox(0, dy + 6, 0, 122, 0.4, 17.6, 0x3a6a8a); T.pbox(0, dy + 6.4, 0, 122, 0.5, 6, 0xd8dce0);
        for (let k = 0; k < 8; k++) T.light(-49 + k * 14, dy + 5.8, 0, 'lamp', { gy: dy + 2 });
        // the train: three silver cars with the blue, yellow and orange band
        for (let k = 0; k < 3; k++) { const lx = -24 + k * 23.4; T.pbox(lx, dy + 1.25, 2.3, 22.6, 3.3, 3.0, 0xc4c8cc); T.pbox(lx, dy + 2.6, 2.3, 22.7, 0.9, 3.04, 0x20262c); T.pbox(lx, dy + 1.7, 2.3, 22.7, 0.2, 3.06, 0x2a5ab0); T.pbox(lx, dy + 1.5, 2.3, 22.7, 0.2, 3.06, 0xe8b820); T.pbox(lx, dy + 1.3, 2.3, 22.7, 0.2, 3.06, 0xe0702a); }
        // the station building under the deck and the stair tower
        T.fbox(0, 16, 36, 14.4, y, 7.6, FAC.CONCRETE, { flags: 1, name: 'King Memorial MARTA Station' });
        T.fbox(22, 12, 7.2, 7.2, y, 15.2, FAC.GLASS_TEAL, { collide: false });
        T.text('KING MEMORIAL', 0, y + 8.6, 23.4, 1.3, 0, 1); T.text('MARTA', 0, y + 6.3, 23.4, 1.0, 0, 0);
        T.text('KING MEMORIAL', 0, dy + 4.6, 8.9, 0.8, 0, 2); T.text('KING MEMORIAL', 0, dy + 4.6, -8.9, 0.8, 2, 2);
        for (const a of [-30, 30]) T.lamp(a, 26, 6);
    },
};
