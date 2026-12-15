// Tattoos: the designs, where on the body they go, and how they get onto the skin.
//
// Every design is drawn by code onto a small canvas when it is first wanted (paths in a
// box of 100 by 100): bands that go round a limb, patterns that cover a whole sleeve of
// skin, and pictures (anchors, roses, waves, suns, animals). No words, no emblems of
// anybody. All of them are original.
//
// On the skinned people (humans.js) a character's tattoos are one layer of the ink
// texture, in the layout of the skin's own texture: for each place the design is laid
// on the base body by a simple projection (round the arm, flat on the chest or the
// back) and painted into the layer triangle by triangle, so it follows every body and
// every pose with no new shader and nothing compiled. Gloves are the same ink, opaque,
// over the hands. On the figures of blocks (figure.js) a tattoo is a patch of ink colour
// on the block it belongs to.
//
//   DESIGNS     [{ id, name, kind: 'band' | 'sleeve' | 'art', price }]
//   PLACES      [{ id, name, on: 'arm' | 'chest' | 'back' | 'neck' | 'leg' }]
//   fits(design, place)                 can this design go there
//   designCanvas(id, size)              the design as a canvas (for the shop's pictures)
//   bakeInk(humans, layer, tattoos, glove)   paint a character's layer: tattoos { place: design }, glove colour or null

import { jointOf } from './humanpack.js';
import { usd, PRICE } from './prices.js';

const INK = '#141c26', RED = '#8a1c24', GREEN = '#1f5a3a', BLUE = '#1c3f7a', GOLD = '#a8801c', ORANGE = '#b85a1c';

// ---------------------------------------------------------------------- the designs
// ops: ['f', path, colour] fill; ['s', path, width, colour] stroke; ['c', path] cut out (skin shows);
// ['r', n, ops, cx, cy] the ops repeated n times round a point; ['m', ops] the ops and their mirror image
const A = (cx, cy, r) => `M ${cx - r} ${cy} A ${r} ${r} 0 1 0 ${cx + r} ${cy} A ${r} ${r} 0 1 0 ${cx - r} ${cy} Z`;
const ART = {
    anchor: [['s', A(50, 15, 7), 4], ['s', 'M 50 22 V 86', 7], ['s', 'M 31 35 H 69', 6], ['s', 'M 19 60 Q 22 86 50 88 Q 78 86 81 60', 7], ['f', 'M 10 66 L 19 49 L 30 67 Z'], ['f', 'M 90 66 L 81 49 L 70 67 Z']],
    wheel: [['s', A(50, 50, 29), 6], ['s', A(50, 50, 10), 5], ['f', A(50, 50, 4)], ['r', 8, [['s', 'M 50 40 V 6', 5], ['f', A(50, 7, 4.5)]], 50, 50]],
    compass: [['s', A(50, 50, 30), 2.5], ['r', 4, [['f', 'M 50 4 L 57 43 L 50 50 Z'], ['s', 'M 50 4 L 43 43 L 50 50 Z', 2]], 50, 50], ['r', 4, [['f', 'M 71 29 L 57 50 L 50 43 Z']], 50, 50], ['f', A(50, 50, 4)], ['c', A(50, 50, 1.6)]],
    lighthouse: [['f', 'M 38 86 L 44 32 H 56 L 62 86 Z'], ['c', 'M 41 60 H 59 L 60 70 H 40 Z'], ['c', 'M 43.5 40 H 56.5 L 57.3 48 H 42.7 Z'], ['s', 'M 42 22 H 58 V 31 H 42 Z', 3], ['f', 'M 39 22 L 50 9 L 61 22 Z'], ['s', 'M 40 26 L 10 16 M 40 28 L 8 34 M 60 26 L 90 16 M 60 28 L 92 34', 2.5], ['s', 'M 14 90 Q 26 82 38 90 T 62 90 T 86 90', 4]],
    swallow: [['f', 'M 6 30 Q 30 26 44 40 Q 52 20 78 8 Q 68 28 63 44 Q 78 46 94 38 Q 80 58 60 57 Q 54 72 42 94 Q 43 74 41 61 Q 31 80 14 88 Q 26 66 32 52 Q 18 44 6 30 Z'], ['c', A(22, 35, 1.8)], ['c', 'M 44 48 Q 52 52 58 50 Q 52 55 45 53 Z']],
    snake: [['s', 'M 44 12 C 88 14 88 42 50 46 C 12 50 12 78 50 82 C 68 84 78 88 84 95', 10], ['s', 'M 44 12 C 88 14 88 42 50 46 C 12 50 12 78 50 82 C 68 84 78 88 84 95', 3, GREEN, [3, 7]], ['f', 'M 46 4 Q 30 4 26 13 Q 30 22 46 21 Z'], ['c', A(35, 11, 1.8)], ['s', 'M 26 13 L 14 13 M 14 13 L 9 9 M 14 13 L 9 17', 1.8, RED]],
    koi: [['f', 'M 14 50 Q 38 18 70 40 Q 80 46 94 26 Q 90 50 94 76 Q 80 56 70 60 Q 38 82 14 50 Z', ORANGE], ['s', 'M 14 50 Q 38 18 70 40 Q 80 46 94 26 Q 90 50 94 76 Q 80 56 70 60 Q 38 82 14 50 Z', 3.5], ['f', A(27, 47, 2.6)], ['s', 'M 38 36 Q 46 50 38 64 M 50 34 Q 58 50 50 66 M 61 37 Q 67 50 61 63', 2.5], ['f', 'M 44 30 Q 52 14 64 24 Q 54 28 50 34 Z'], ['f', 'M 44 70 Q 50 84 62 76 Q 54 72 50 66 Z']],
    wolf: [['f', 'M 50 94 L 33 74 L 24 50 L 14 10 L 36 34 L 50 28 L 64 34 L 86 10 L 76 50 L 67 74 Z'], ['c', 'M 31 48 L 44 54 L 34 58 Z'], ['c', 'M 69 48 L 56 54 L 66 58 Z'], ['c', 'M 44 78 L 50 72 L 56 78 L 50 86 Z'], ['c', 'M 22 22 L 31 36 L 27 40 Z'], ['c', 'M 78 22 L 69 36 L 73 40 Z'], ['c', 'M 49 34 L 51 34 L 52 66 L 48 66 Z']],
    butterfly: [['m', [['f', 'M 49 44 C 34 6 4 14 12 44 C 16 56 38 56 49 50 Z', BLUE], ['s', 'M 49 44 C 34 6 4 14 12 44 C 16 56 38 56 49 50 Z', 3.5], ['f', 'M 49 53 C 36 56 16 62 25 82 C 34 94 46 78 49 62 Z', BLUE], ['s', 'M 49 53 C 36 56 16 62 25 82 C 34 94 46 78 49 62 Z', 3.5], ['c', A(24, 36, 4)], ['c', A(33, 72, 3)], ['s', 'M 49 32 Q 44 18 36 14', 2]]], ['f', 'M 47 30 Q 50 26 53 30 L 52 72 Q 50 78 48 72 Z']],
    shark: [['f', 'M 4 56 Q 28 36 52 40 L 61 18 L 69 42 Q 84 46 96 30 Q 92 50 97 68 Q 84 54 70 58 L 62 72 L 56 60 Q 30 68 4 56 Z'], ['c', A(20, 50, 1.8)], ['c', 'M 32 46 Q 30 52 32 58 L 34 58 Q 32 52 34 46 Z'], ['c', 'M 37 45 Q 35 52 37 59 L 39 59 Q 37 52 39 45 Z'], ['c', 'M 8 57 L 20 58 L 18 61 Z']],
    stag: [['f', 'M 40 58 L 60 58 L 56 84 L 50 94 L 44 84 Z'], ['m', [['s', 'M 43 59 C 36 42 22 40 16 12', 5], ['s', 'M 33 44 L 30 22', 4], ['s', 'M 24 36 L 8 30', 4], ['s', 'M 39 52 L 26 56', 4], ['f', 'M 40 60 L 28 62 L 38 68 Z']]], ['c', A(45, 70, 1.6)], ['c', A(55, 70, 1.6)]],
    rose: [['s', 'M 50 76 Q 52 88 46 97', 4, GREEN], ['f', 'M 49 84 Q 30 78 26 90 Q 40 96 49 88 Z', GREEN], ['f', 'M 52 82 Q 70 74 76 86 Q 62 94 52 87 Z', GREEN], ['f', 'M 50 14 C 74 14 86 34 80 54 C 76 70 62 78 50 78 C 38 78 24 70 20 54 C 14 34 26 14 50 14 Z', RED], ['s', 'M 50 14 C 74 14 86 34 80 54 C 76 70 62 78 50 78 C 38 78 24 70 20 54 C 14 34 26 14 50 14 Z', 3.5], ['s', 'M 50 34 C 62 32 68 46 60 53 C 52 60 40 55 42 46 C 44 38 55 39 54 46', 3], ['s', 'M 30 34 C 36 22 60 20 70 32 M 26 52 C 30 70 50 74 62 66 M 74 44 C 76 56 68 66 60 68', 3]],
    lotus: [['r', 1, [['f', 'M 50 16 Q 64 44 50 74 Q 36 44 50 16 Z']], 50, 50], ['s', 'M 50 74 Q 26 62 22 30 Q 40 40 50 74 M 50 74 Q 74 62 78 30 Q 60 40 50 74', 3.5], ['s', 'M 50 76 Q 20 78 6 52 Q 26 54 50 76 M 50 76 Q 80 78 94 52 Q 74 54 50 76', 3.5], ['s', 'M 24 86 Q 50 78 76 86', 4], ['c', 'M 50 28 Q 55 46 50 64 Q 45 46 50 28 Z']],
    laurel: [['m', [['s', 'M 46 90 C 22 80 12 54 22 16', 3.5], ['r', 1, [['f', 'M 24 22 Q 36 26 34 40 Q 24 34 24 22 Z'], ['f', 'M 20 40 Q 33 42 34 56 Q 22 52 20 40 Z'], ['f', 'M 22 58 Q 35 58 39 70 Q 27 70 22 58 Z'], ['f', 'M 30 74 Q 42 72 48 82 Q 37 86 30 74 Z'], ['f', 'M 18 30 Q 6 34 8 48 Q 18 42 18 30 Z'], ['f', 'M 16 50 Q 5 56 10 70 Q 19 62 16 50 Z'], ['f', 'M 22 68 Q 13 78 22 88 Q 28 78 22 68 Z']], 50, 50]]]],
    palm: [['s', 'M 46 94 Q 44 62 54 38', 6], ['s', 'M 54 38 Q 34 24 12 34 M 54 38 Q 36 34 22 54 M 54 38 Q 62 18 86 18 M 54 38 Q 72 34 86 52 M 54 38 Q 50 20 34 10', 5], ['s', 'M 20 94 Q 50 82 80 94', 5], ['f', A(50, 42, 3.4)], ['f', A(57, 43, 3.4)]],
    waves: [['s', 'M 4 66 C 14 34 44 30 50 50 C 53 60 44 66 38 60 C 34 55 38 49 43 51', 5.5], ['s', 'M 44 74 C 54 46 82 44 88 62 C 91 71 83 76 77 71 C 73 66 77 61 81 63', 5.5], ['s', 'M 4 82 Q 18 74 32 82 T 60 82 T 88 82 L 96 80', 4.5], ['s', 'M 10 92 Q 24 86 38 92 T 66 92 T 92 90', 3.5], ['f', A(24, 22, 2.2)], ['f', A(64, 30, 2.2)], ['f', A(40, 16, 1.6)]],
    sun: [['s', A(50, 50, 17), 5], ['f', A(50, 50, 9)], ['r', 8, [['f', 'M 46 28 L 50 4 L 54 28 Z']], 50, 50], ['r', 8, [['s', 'M 64 18 L 60 28', 3.5]], 50, 50]],
    moon: [['f', A(46, 52, 32)], ['c', A(60, 44, 27)], ['r', 1, [['f', 'M 74 18 L 77 27 L 86 30 L 77 33 L 74 42 L 71 33 L 62 30 L 71 27 Z'], ['f', 'M 88 54 L 90 59 L 95 61 L 90 63 L 88 68 L 86 63 L 81 61 L 86 59 Z'], ['f', 'M 60 60 L 61.5 64 L 66 65.5 L 61.5 67 L 60 71 L 58.5 67 L 54 65.5 L 58.5 64 Z']], 50, 50]],
    mountain: [['f', 'M 4 84 L 32 30 L 46 54 L 62 20 L 96 84 Z'], ['c', 'M 62 20 L 71 37 L 65 34 L 62 40 L 58 34 L 54 37 Z'], ['c', 'M 32 30 L 39 42 L 34 40 L 31 45 L 27 40 Z'], ['s', A(22, 20, 7), 3.5], ['s', 'M 4 92 H 96', 4]],
    bolt: [['f', 'M 60 4 L 22 54 L 44 54 L 34 96 L 80 40 L 56 40 Z'], ['s', 'M 14 20 L 22 26 M 10 40 L 18 40 M 86 62 L 78 60 M 84 80 L 76 74', 3]],
    flame: [['f', 'M 50 4 C 60 26 84 40 78 66 C 74 86 60 96 50 96 C 40 96 26 86 22 66 C 18 48 32 42 36 26 C 42 38 46 30 50 4 Z'], ['c', 'M 50 40 C 56 54 66 60 63 74 C 61 84 55 88 50 88 C 45 88 39 84 37 74 C 35 64 43 60 44 50 C 47 56 48 50 50 40 Z'], ['f', 'M 50 62 C 54 70 57 73 56 79 C 55 84 52 86 50 86 C 48 86 45 84 44 79 C 43 73 47 70 50 62 Z', ORANGE]],
    dagger: [['f', 'M 50 4 L 58 58 L 50 66 L 42 58 Z'], ['c', 'M 50 12 L 51.5 56 L 50 60 L 48.5 56 Z'], ['f', 'M 30 62 H 70 V 69 H 30 Z'], ['f', 'M 45.5 69 H 54.5 V 88 H 45.5 Z'], ['f', A(50, 92, 5)], ['c', 'M 45.5 74 H 54.5 V 76 H 45.5 Z M 45.5 80 H 54.5 V 82 H 45.5 Z']],
    skull: [['f', 'M 50 8 C 76 8 86 28 84 46 C 83 56 76 60 72 64 L 70 84 Q 50 92 30 84 L 28 64 C 24 60 17 56 16 46 C 14 28 24 8 50 8 Z'], ['c', 'M 28 40 Q 36 32 44 40 Q 44 52 36 54 Q 27 52 28 40 Z'], ['c', 'M 72 40 Q 64 32 56 40 Q 56 52 64 54 Q 73 52 72 40 Z'], ['c', 'M 50 54 L 55 66 H 45 Z'], ['c', 'M 37 72 H 39 V 86 H 37 Z M 44 73 H 46 V 88 H 44 Z M 54 73 H 56 V 88 H 54 Z M 61 72 H 63 V 86 H 61 Z'], ['c', 'M 32 74 H 68 V 76 H 32 Z']],
    spade: [['f', 'M 50 6 C 70 28 92 42 92 60 C 92 76 76 82 64 75 C 58 72 54 66 52 62 C 53 76 58 86 68 94 L 32 94 C 42 86 47 76 48 62 C 46 66 42 72 36 75 C 24 82 8 76 8 60 C 8 42 30 28 50 6 Z'], ['c', 'M 50 22 C 62 36 76 46 78 58 C 70 54 60 50 50 22 Z']],
    dice: [['f', 'M 10 40 L 40 28 L 54 58 L 24 70 Z'], ['c', A(24, 44, 3)], ['c', A(40, 54, 3)], ['c', A(32, 49, 3)], ['f', 'M 52 44 L 84 38 L 90 70 L 58 76 Z'], ['c', A(62, 50, 3)], ['c', A(80, 47, 3)], ['c', A(65, 67, 3)], ['c', A(83, 64, 3)], ['s', 'M 14 86 H 90', 3.5]],
    heart: [['f', 'M 50 88 C 16 62 8 40 18 26 C 28 12 46 18 50 32 C 54 18 72 12 82 26 C 92 40 84 62 50 88 Z', RED], ['s', 'M 50 88 C 16 62 8 40 18 26 C 28 12 46 18 50 32 C 54 18 72 12 82 26 C 92 40 84 62 50 88 Z', 4], ['s', 'M 6 70 L 94 30', 4], ['f', 'M 96 29 L 82 26 L 88 40 Z'], ['s', 'M 6 70 L 4 60 M 6 70 L 16 74 M 12 67 L 10 58 M 12 67 L 21 71', 2.5]],
    key: [['s', A(50, 22, 14), 6], ['s', 'M 50 36 V 92', 7], ['f', 'M 53 70 H 68 V 78 H 53 Z'], ['f', 'M 53 84 H 64 V 92 H 53 Z'], ['f', A(50, 22, 4)]],
    feather: [['f', 'M 26 92 C 14 60 30 20 76 6 C 86 40 70 76 34 88 Z'], ['c', 'M 28 88 C 40 60 56 34 74 10 L 76 12 C 58 36 42 62 31 89 Z'], ['c', 'M 36 54 L 30 42 L 33 41 L 40 50 Z M 48 38 L 44 26 L 47 25 L 52 34 Z M 52 70 L 64 72 L 64 69 L 54 66 Z M 62 52 L 74 52 L 74 49 L 63 48 Z'], ['s', 'M 28 90 L 20 98', 3]],
    hourglass: [['f', 'M 26 10 H 74 V 17 H 26 Z M 26 83 H 74 V 90 H 26 Z'], ['s', 'M 31 17 C 31 38 46 44 46 50 C 46 56 31 62 31 83 M 69 17 C 69 38 54 44 54 50 C 54 56 69 62 69 83', 4], ['f', 'M 38 30 H 62 C 58 40 52 44 50 48 C 48 44 42 40 38 30 Z'], ['f', 'M 36 83 C 38 72 46 68 50 66 C 54 68 62 72 64 83 Z'], ['s', 'M 50 50 V 66', 1.6]],
    crown: [['f', 'M 14 78 L 8 30 L 30 52 L 50 18 L 70 52 L 92 30 L 86 78 Z'], ['c', 'M 18 66 H 82 L 81.5 70 H 18.5 Z'], ['c', A(50, 52, 4)], ['c', A(30, 60, 2.6)], ['c', A(70, 60, 2.6)], ['f', A(8, 28, 4)], ['f', A(50, 15, 4.5)], ['f', A(92, 28, 4)], ['f', 'M 14 82 H 86 V 88 H 14 Z']],
    gem: [['s', 'M 28 18 H 72 L 92 40 L 50 90 L 8 40 Z', 4.5], ['s', 'M 8 40 H 92 M 28 18 L 38 40 L 50 90 L 62 40 L 72 18 M 50 18 L 38 40 M 50 18 L 62 40', 3], ['f', 'M 38 40 H 62 L 50 86 Z', BLUE]],
    arrows: [['r', 2, [['s', 'M 50 8 V 92', 4.5], ['f', 'M 50 2 L 58 18 H 42 Z'], ['s', 'M 50 78 L 41 88 M 50 78 L 59 88 M 50 86 L 41 96 M 50 86 L 59 96', 3]], 50, 50, 0.7854], ['s', A(50, 50, 9), 3.5]],
};
const BAND = {
    solid: [['f', 'M -1 26 H 101 V 54 H -1 Z'], ['f', 'M -1 64 H 101 V 74 H -1 Z']],
    dots: [['f', 'M -1 20 H 101 V 28 H -1 Z M -1 72 H 101 V 80 H -1 Z'], ['f', A(25, 50, 9)], ['f', A(75, 50, 9)]],
    zigzag: [['f', 'M -1 12 H 101 V 20 H -1 Z M -1 80 H 101 V 88 H -1 Z'], ['s', 'M -4 68 L 25 32 L 50 68 L 75 32 L 104 68', 9]],
    wave: [['s', 'M -2 50 C 14 18 36 18 50 50 C 64 82 86 82 102 50', 10], ['f', 'M -1 6 H 101 V 12 H -1 Z M -1 88 H 101 V 94 H -1 Z']],
    chain: [['s', 'M 3 50 A 22 14 0 1 0 47 50 A 22 14 0 1 0 3 50 Z', 7], ['s', 'M 53 50 A 22 14 0 1 0 97 50 A 22 14 0 1 0 53 50 Z', 7], ['f', 'M 40 44 H 60 V 56 H 40 Z M -5 44 H 5 V 56 H -5 Z M 95 44 H 105 V 56 H 95 Z']],
    braid: [['s', 'M -2 30 C 16 30 34 70 50 70 C 66 70 84 30 102 30', 9], ['s', 'M -2 70 C 16 70 34 30 50 30 C 66 30 84 70 102 70', 9]],
    thorn: [['s', 'M -2 50 C 14 38 36 38 50 50 C 64 62 86 62 102 50', 7], ['f', 'M 12 40 L 20 18 L 30 38 Z M 62 60 L 70 82 L 80 62 Z M 38 46 L 44 68 L 52 52 Z M 88 54 L 94 32 L 102 50 Z']],
    tri: [['f', 'M 0 72 L 25 28 L 50 72 Z M 50 28 L 100 28 L 75 72 Z'], ['f', 'M -1 8 H 101 V 16 H -1 Z M -1 84 H 101 V 92 H -1 Z']],
};
const SLEEVE = {
    hex: [['s', 'M 25 0 L 75 0 L 100 50 L 75 100 L 25 100 L 0 50 Z', 7], ['f', 'M 50 34 L 64 50 L 50 66 L 36 50 Z']],
    scales: [['s', 'M -25 50 A 25 25 0 0 0 25 50 A 25 25 0 0 0 75 50 A 25 25 0 0 0 125 50', 7], ['s', 'M 0 100 A 25 25 0 0 0 50 100 A 25 25 0 0 0 100 100', 7], ['s', 'M 0 0 A 25 25 0 0 0 50 0 A 25 25 0 0 0 100 0', 7]],
    diamond: [['s', 'M 50 0 L 100 50 L 50 100 L 0 50 Z', 7], ['f', 'M 50 30 L 70 50 L 50 70 L 30 50 Z']],
    chevron: [['s', 'M -4 12 L 50 44 L 104 12', 11], ['s', 'M -4 62 L 50 94 L 104 62', 11]],
    maze: [['s', 'M -2 12 H 86 V 86 H 14 V 38 H 60 V 62 H 38', 8], ['s', 'M -2 100 H 102', 4]],
    dotwork: [['f', A(25, 25, 13)], ['f', A(75, 75, 13)], ['f', A(75, 25, 7)], ['f', A(25, 75, 7)], ['f', A(50, 50, 3.5)], ['f', A(0, 50, 3.5)], ['f', A(100, 50, 3.5)], ['f', A(50, 0, 3.5)], ['f', A(50, 100, 3.5)]],
};
// (round 31: 2026 dollars, prices.js) the old (about 2020) shop prices x 'retail', never under the shop minimum (PRICE.tattoo.min)
const D = (id, name, kind, price) => ({ id, name, kind, price: Math.max(PRICE.tattoo.min, usd('retail', price)) });
export const DESIGNS = [
    D('b_solid', 'Solid bands', 'band', 90), D('b_dots', 'Dotted band', 'band', 90), D('b_zigzag', 'Zigzag band', 'band', 110), D('b_wave', 'Wave band', 'band', 110),
    D('b_chain', 'Chain band', 'band', 120), D('b_braid', 'Braided band', 'band', 120), D('b_thorn', 'Thorn band', 'band', 130), D('b_tri', 'Triangle band', 'band', 110),
    D('s_hex', 'Honeycomb sleeve', 'sleeve', 420), D('s_scales', 'Fish-scale sleeve', 'sleeve', 420), D('s_diamond', 'Diamond sleeve', 'sleeve', 380), D('s_chevron', 'Chevron sleeve', 'sleeve', 360),
    D('s_maze', 'Maze sleeve', 'sleeve', 450), D('s_dotwork', 'Dotwork sleeve', 'sleeve', 400),
    D('anchor', 'Anchor', 'art', 150), D('wheel', 'Ship\'s wheel', 'art', 180), D('compass', 'Compass rose', 'art', 200), D('lighthouse', 'Lighthouse', 'art', 220),
    D('swallow', 'Swallow', 'art', 160), D('snake', 'Snake', 'art', 240), D('koi', 'Koi', 'art', 260), D('wolf', 'Wolf', 'art', 240), D('butterfly', 'Butterfly', 'art', 180),
    D('shark', 'Shark', 'art', 220), D('stag', 'Stag', 'art', 230), D('rose', 'Rose', 'art', 200), D('lotus', 'Lotus', 'art', 190), D('laurel', 'Laurel wreath', 'art', 170),
    D('palm', 'Palm tree', 'art', 150), D('waves', 'Waves', 'art', 190), D('sun', 'Sun', 'art', 160), D('moon', 'Moon and stars', 'art', 160), D('mountain', 'Mountains', 'art', 180),
    D('bolt', 'Lightning bolt', 'art', 120), D('flame', 'Flame', 'art', 150), D('dagger', 'Dagger', 'art', 170), D('skull', 'Skull', 'art', 210), D('spade', 'Spade', 'art', 130),
    D('dice', 'Pair of dice', 'art', 150), D('heart', 'Heart and arrow', 'art', 160), D('key', 'Key', 'art', 120), D('feather', 'Feather', 'art', 150), D('hourglass', 'Hourglass', 'art', 170),
    D('crown', 'Crown', 'art', 180), D('gem', 'Diamond', 'art', 150), D('arrows', 'Crossed arrows', 'art', 140),
];
export const DESIGN = new Map(DESIGNS.map((d) => [d.id, d]));
export const REMOVAL = PRICE.tattoo.removal;      // what it costs to have one taken off (round 31: a laser session, 2026)

// ---------------------------------------------------------------------- where they go
// seg: the joints the limb runs between; at: how far along it the picture's middle is; size:
// the picture's height in tenths of a metre; band: [middle, height]; sleeve: [from, to]
export const PLACES = [
    { id: 'armLU', name: 'Left upper arm', on: 'arm', side: 1, seg: ['l-shoulder', 'l-elbow'], at: 0.56, size: 1.35, band: [0.72, 0.55], sleeve: [0.12, 0.96], block: ['uaL', 0.62] },
    { id: 'armRU', name: 'Right upper arm', on: 'arm', side: -1, seg: ['r-shoulder', 'r-elbow'], at: 0.56, size: 1.35, band: [0.72, 0.55], sleeve: [0.12, 0.96], block: ['uaR', 0.62] },
    { id: 'armLF', name: 'Left forearm', on: 'arm', side: 1, seg: ['l-elbow', 'l-hand'], at: 0.42, size: 1.15, band: [0.34, 0.5], sleeve: [0.06, 0.92], block: ['faL', 0.45] },
    { id: 'armRF', name: 'Right forearm', on: 'arm', side: -1, seg: ['r-elbow', 'r-hand'], at: 0.42, size: 1.15, band: [0.34, 0.5], sleeve: [0.06, 0.92], block: ['faR', 0.45] },
    { id: 'chest', name: 'Chest', on: 'chest', size: 2.5, block: ['chest', 1] },
    { id: 'back', name: 'Back', on: 'back', size: 3.3, block: ['chest', -1] },
    { id: 'neck', name: 'Neck', on: 'neck', side: 1, seg: ['neck', 'head'], at: 0.45, size: 0.72, band: [0.42, 0.3], block: ['neck', 0.5] },
    { id: 'legL', name: 'Left calf', on: 'leg', side: 1, seg: ['l-knee', 'l-ankle'], at: 0.4, size: 1.45, band: [0.5, 0.6], sleeve: [0.08, 0.9], block: ['shL', 0.45] },
    { id: 'legR', name: 'Right calf', on: 'leg', side: -1, seg: ['r-knee', 'r-ankle'], at: 0.4, size: 1.45, band: [0.5, 0.6], sleeve: [0.08, 0.9], block: ['shR', 0.45] },
];
export const PLACE = new Map(PLACES.map((p) => [p.id, p]));
// Bands go round a limb or the neck, sleeves cover an arm or a calf, pictures go anywhere.
export function fits(design, place) {
    const d = typeof design === 'string' ? DESIGN.get(design) : design, p = typeof place === 'string' ? PLACE.get(place) : place;
    if (!d || !p) return false;
    if (d.kind === 'band') return !!p.band;
    if (d.kind === 'sleeve') return !!p.sleeve;
    return true;
}
export const opsOf = (id) => (id.startsWith('b_') ? BAND[id.slice(2)] : id.startsWith('s_') ? SLEEVE[id.slice(2)] : ART[id]) || null;

// ---------------------------------------------------------------------- drawing a design
const canvases = new Map();
function run(cx, ops) {
    for (const op of ops) {
        const k = op[0];
        if (k === 'f') { cx.fillStyle = op[2] || INK; cx.fill(new Path2D(op[1])); }
        else if (k === 's') { cx.strokeStyle = op[3] || INK; cx.lineWidth = op[2]; cx.setLineDash(op[4] || []); cx.stroke(new Path2D(op[1])); cx.setLineDash([]); }
        else if (k === 'c') { cx.globalCompositeOperation = 'destination-out'; cx.fillStyle = '#000'; cx.fill(new Path2D(op[1])); cx.globalCompositeOperation = 'source-over'; }
        else if (k === 'r') { const n = op[1]; for (let i = 0; i < n; i++) { cx.save(); cx.translate(op[3], op[4]); cx.rotate(i / n * Math.PI * 2 + (op[5] || 0) * (n === 2 ? (i ? -1 : 1) : 1)); cx.translate(-op[3], -op[4]); run(cx, op[2]); cx.restore(); } }
        else if (k === 'm') { run(cx, op[1]); cx.save(); cx.translate(100, 0); cx.scale(-1, 1); run(cx, op[1]); cx.restore(); }
    }
}
// The design as a canvas of size x size pixels (kept: each is drawn once).
export function designCanvas(id, size = 128) {
    const key = `${id}:${size}`;
    let cv = canvases.get(key);
    if (cv) return cv;
    cv = document.createElement('canvas'); cv.width = cv.height = size;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.scale(size / 100, size / 100);
    cx.lineCap = 'round'; cx.lineJoin = 'round';
    const ops = opsOf(id);
    if (ops) run(cx, ops);
    canvases.set(key, cv);
    return cv;
}
const pixels = new Map();
function designPixels(id) {
    let d = pixels.get(id);
    if (!d) { const cv = designCanvas(id, 128); d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, 128, 128).data; pixels.set(id, d); }
    return d;
}

// ---------------------------------------------------------------------- onto the skin (the skinned people)
// For every place, once: the triangles of the body it can reach, each with its corners in
// the skin texture and in the design ([u, v] across the texture, [x, y] across the
// picture, or round and along the limb for bands and sleeves).
function prepare(H) {
    const P = H.pack, V = P.base, M = H.mask, map = P.body.map, uv = P.body.uv, idx = P.body.idx;
    const J = (name) => jointOf(P, V, name, [0, 0, 0]);
    const out = {};
    const shL = J('l-shoulder'), shR = J('r-shoulder');
    const tri = (list, t, a, b, c) => { const ia = idx[t], ib = idx[t + 1], ic = idx[t + 2]; list.push(uv[ia * 2], uv[ia * 2 + 1], a[0], a[1], uv[ib * 2], uv[ib * 2 + 1], b[0], b[1], uv[ic * 2], uv[ic * 2 + 1], c[0], c[1]); };
    for (const pl of PLACES) {
        const art = [], round = [];
        if (pl.seg) {
            const A0 = J(pl.seg[0]), B0 = J(pl.seg[1]);
            let dx = B0[0] - A0[0], dy = B0[1] - A0[1], dz = B0[2] - A0[2];
            const len = Math.hypot(dx, dy, dz); dx /= len; dy /= len; dz /= len;
            // the outer side of the limb: away from the body's middle, square to the limb
            let ox = pl.side, oy = 0, oz = 0;
            const k = ox * dx; ox -= dx * k; oy -= dy * k; oz -= dz * k;
            const ol = Math.hypot(ox, oy, oz); ox /= ol; oy /= ol; oz /= ol;
            const fx = dy * oz - dz * oy, fy = dz * ox - dx * oz, fz = dx * oy - dy * ox;
            const mine = pl.on === 'arm' ? (v) => M.arm[v] > 0.02 && M.arm[v] < 0.99 : pl.on === 'leg' ? (v) => M.leg[v] > 0.02 && M.leg[v] < 0.96 : (v) => M.arm[v] < 0.02 && M.leg[v] < 0.02;
            // where a vertex is on the limb: along (0 .. 1), round (radians from the outer side), how far out
            const at = (v, o) => { const x = V[v * 3] - A0[0], y = V[v * 3 + 1] - A0[1], z = V[v * 3 + 2] - A0[2]; const t = x * dx + y * dy + z * dz; const rx = x - dx * t, ry = y - dy * t, rz = z - dz * t; o[0] = t / len; o[1] = Math.atan2(rx * fx + ry * fy + rz * fz, rx * ox + ry * oy + rz * oz); o[2] = Math.hypot(rx, ry, rz); return o; };
            // the limb's mean radius there
            let rs = 0, rn = 0;
            const q = [0, 0, 0];
            for (let v = 0; v < P.nBody; v++) { if (!mine(v) || Math.sign(V[v * 3]) !== pl.side && pl.on !== 'neck') continue; at(v, q); if (q[0] > 0.15 && q[0] < 0.85 && q[2] < 1.2) { rs += q[2]; rn++; } }
            const R = rn ? rs / rn : 0.45;
            pl.R = R; pl.len = len;
            const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0];
            for (let t = 0; t < idx.length; t += 3) {
                const va = map[idx[t]], vb = map[idx[t + 1]], vc = map[idx[t + 2]];
                if (!mine(va) || !mine(vb) || !mine(vc)) continue;
                if (pl.on !== 'neck' && (Math.sign(V[va * 3]) !== pl.side || Math.sign(V[vb * 3]) !== pl.side)) continue;
                at(va, a); at(vb, b); at(vc, c);
                if (Math.max(a[2], b[2], c[2]) > R * 2.4 || Math.min(a[0], b[0], c[0]) > 1.15 || Math.max(a[0], b[0], c[0]) < -0.15) continue;
                // (the angle of the other two corners taken the short way round from the first)
                for (const o of [b, c]) { while (o[1] - a[1] > Math.PI) o[1] -= 2 * Math.PI; while (o[1] - a[1] < -Math.PI) o[1] += 2 * Math.PI; }
                // a picture on the outer side: across by the arc, down by the length
                const px = (o) => [0.5 - o[1] * R / pl.size, 0.5 + (o[0] - pl.at) * len / pl.size];
                const pa = px(a), pb = px(b), pc = px(c);
                if (Math.abs(a[1]) < 2.4 && Math.min(pa[0], pb[0], pc[0]) < 1 && Math.max(pa[0], pb[0], pc[0]) > 0 && Math.min(pa[1], pb[1], pc[1]) < 1 && Math.max(pa[1], pb[1], pc[1]) > 0) tri(art, t, pa, pb, pc);
                // round the limb: [turns round, along the limb]
                tri(round, t, [a[1] / (2 * Math.PI), a[0]], [b[1] / (2 * Math.PI), b[0]], [c[1] / (2 * Math.PI), c[0]]);
            }
        } else {
            // flat on the chest or the back, seen from in front or from behind
            const front = pl.on === 'chest', cy = (shL[1] + shR[1]) / 2 - (front ? 1.35 : 1.5), s = pl.size;
            const px = (v) => [0.5 + (front ? 1 : -1) * V[v * 3] / s, 0.5 - (V[v * 3 + 1] - cy) / s];
            for (let t = 0; t < idx.length; t += 3) {
                const va = map[idx[t]], vb = map[idx[t + 1]], vc = map[idx[t + 2]];
                if (M.arm[va] > 0.12 || M.leg[va] > 0.02 || M.head[va] > 0.02 || M.arm[vb] > 0.12 || M.arm[vc] > 0.12) continue;
                // which way the triangle faces
                const ux = V[vb * 3] - V[va * 3], uy = V[vb * 3 + 1] - V[va * 3 + 1], uz = V[vb * 3 + 2] - V[va * 3 + 2], wx = V[vc * 3] - V[va * 3], wy = V[vc * 3 + 1] - V[va * 3 + 1], wz = V[vc * 3 + 2] - V[va * 3 + 2];
                const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, nl = Math.hypot(nx, ny, nz) || 1;
                if ((front ? nz : -nz) / nl < 0.25) continue;
                const pa = px(va), pb = px(vb), pc = px(vc);
                if (Math.min(pa[0], pb[0], pc[0]) < 1 && Math.max(pa[0], pb[0], pc[0]) > 0 && Math.min(pa[1], pb[1], pc[1]) < 1 && Math.max(pa[1], pb[1], pc[1]) > 0) tri(art, t, pa, pb, pc);
            }
        }
        out[pl.id] = { art: new Float32Array(art), round: new Float32Array(round) };
    }
    // the hands (gloves): from just above the wrist
    const hands = [];
    for (let t = 0; t < idx.length; t += 3) {
        const va = map[idx[t]], vb = map[idx[t + 1]], vc = map[idx[t + 2]];
        if (M.arm[va] > 0.9 && M.arm[vb] > 0.9 && M.arm[vc] > 0.9) tri(hands, t, [0, 0], [0, 0], [0, 0]);
    }
    out.hands = new Float32Array(hands);
    return out;
}

// Paint triangles into a layer. sample(x, y, rgba) fills rgba for a point of the design
// (false: nothing there).
function paint(data, size, tris, sample) {
    const rgba = [0, 0, 0, 0];
    for (let i = 0; i < tris.length; i += 12) {
        const x0 = tris[i] * size - 0.5, y0 = tris[i + 1] * size - 0.5, x1 = tris[i + 4] * size - 0.5, y1 = tris[i + 5] * size - 0.5, x2 = tris[i + 8] * size - 0.5, y2 = tris[i + 9] * size - 0.5;
        const den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
        if (Math.abs(den) < 1e-9) continue;
        const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2))), maxX = Math.min(size - 1, Math.ceil(Math.max(x0, x1, x2)));
        const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2))), maxY = Math.min(size - 1, Math.ceil(Math.max(y0, y1, y2)));
        for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
            const w0 = ((y1 - y2) * (x - x2) + (x2 - x1) * (y - y2)) / den, w1 = ((y2 - y0) * (x - x2) + (x0 - x2) * (y - y2)) / den, w2 = 1 - w0 - w1;
            if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue;      // (a little over the edge: no gaps between triangles)
            const u = w0 * tris[i + 2] + w1 * tris[i + 6] + w2 * tris[i + 10], v = w0 * tris[i + 3] + w1 * tris[i + 7] + w2 * tris[i + 11];
            if (!sample(u, v, rgba)) continue;
            const o = (y * size + x) * 4, a = rgba[3] / 255;
            if (a >= 0.999 || data[o + 3] === 0) { data[o] = rgba[0]; data[o + 1] = rgba[1]; data[o + 2] = rgba[2]; data[o + 3] = rgba[3]; }
            else { data[o] += (rgba[0] - data[o]) * a; data[o + 1] += (rgba[1] - data[o + 1]) * a; data[o + 2] += (rgba[2] - data[o + 2]) * a; data[o + 3] = Math.max(data[o + 3], rgba[3]); }
        }
    }
}
// a design's pixel at (x, y) of its square, both 0 .. 1 (between pixels: the mean of four)
function texel(px, x, y, rgba) {
    const fx = x * 128 - 0.5, fy = y * 128 - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    let r = 0, g = 0, b = 0, a = 0;
    for (let k = 0; k < 4; k++) {
        const xx = (x0 + (k & 1)) & 127, yy = Math.min(127, Math.max(0, y0 + (k >> 1))), w = ((k & 1) ? tx : 1 - tx) * ((k >> 1) ? ty : 1 - ty), o = (yy * 128 + xx) * 4, al = px[o + 3] * w;
        r += px[o] * al; g += px[o + 1] * al; b += px[o + 2] * al; a += al;
    }
    if (a < 6) return false;
    // (ink is never quite opaque: opaque is for gloves)
    rgba[0] = r / a; rgba[1] = g / a; rgba[2] = b / a; rgba[3] = Math.min(225, a * 0.9);
    return true;
}

// Paint a character's layer of ink. tattoos: { placeId: designId }; glove: a colour, or null.
export function bakeInk(H, layer, tattoos, glove) {
    if (!H || !H.inkArr) return;
    const prep = H.inkPrep || (H.inkPrep = prepare(H));
    const size = H.inkSize, data = H.inkArr.image.data.subarray(layer * size * size * 4, (layer + 1) * size * size * 4);
    data.fill(0);
    for (const pl of PLACES) {
        const id = tattoos && tattoos[pl.id], d = id ? DESIGN.get(id) : null;
        if (!d || !fits(d, pl)) continue;
        const px = designPixels(id), T = prep[pl.id];
        if (d.kind === 'art') paint(data, size, T.art, (x, y, o) => (x < 0 || x > 1 || y < 0 || y > 1 ? false : texel(px, x, y, o)));
        else {
            // so many pictures round the limb that each is about square
            const band = d.kind === 'band', cell = band ? pl.band[1] : Math.min(1.1, 2 * Math.PI * pl.R / 3), rep = Math.max(2, Math.round(2 * Math.PI * pl.R / cell));
            const t0 = band ? pl.band[0] - pl.band[1] / pl.len / 2 : pl.sleeve[0], t1 = band ? pl.band[0] + pl.band[1] / pl.len / 2 : pl.sleeve[1];
            const rows = band ? 1 : Math.max(1, Math.round((t1 - t0) * pl.len / (2 * Math.PI * pl.R / rep)));
            paint(data, size, T.round, (turn, t, o) => { if (t < t0 || t > t1) return false; const x = turn * rep, y = (t - t0) / (t1 - t0) * rows; return texel(px, x - Math.floor(x), Math.min(0.999, y - Math.floor(y)), o); });
        }
    }
    if (typeof glove === 'number') {
        const r = (glove >> 16) & 255, g = (glove >> 8) & 255, b = glove & 255;
        paint(data, size, prep.hands, (x, y, o) => { o[0] = r; o[1] = g; o[2] = b; o[3] = 255; return true; });
    }
    H.inkChanged(layer);
}
