// The animals of the three counties: what each looks like (the numbers the body
// generator in bodies.js turns into a shape), how it moves and what it does.
//
// Body plans: 'quad' (a quadruped: torso, neck, head, snout, ears, four two-part legs,
// tail, horns or antlers, a mane), 'bird' (body, neck, head, beak, two-part wings, tail,
// legs) and 'fish' (body that bends, tail, fins; a dolphin bends up and down).
// Every species is one row of a small float texture that the vertex shader reads, so all
// quadrupeds are one draw call, all birds another, all fish a third.
//
// Coats: [colour A, colour B, pattern] (pattern 0: the species' own, see PAT).
//
// Shape rows (8 texels of 4 numbers, metres and radians before the instance's scale):
//   quad  t0 bodyLen bodyH bodyW legLen | t1 neckLen neckAngle headLen headSize
//         t2 tailLen tailAngle earLen earType(0 up, 1 floppy, 2 round, 3 long, 4 sideways)
//         t3 hornLen legThick snoutLen fluff | t4 pattern hornType(1 cow, 2 goat, 3 antler, 4 tusk) maneLen tailThick
//         t5 colour C (hooves, nose, eyes) rgb, sockLen | t6 headTilt chest neckThick snoutThick
//   bird  t0 bodyLen bodyH bodyW legLen | t1 neckLen neckAngle headSize beakLen
//         t2 span chord tailLen tailWidth | t3 beakDepth tipDark crest legThick
//         t4 head colour rgb, pattern | t5 beak and leg colour rgb, wing membrane (bat)
//   fish  t0 len height width tail | t1 dorsal fins beak vertical(1: dolphin)
//
// Behaviour keys (animals.js): herd (farm grazers in a field or pen), wild (deer, boar,
// rabbits, foxes, coyotes, bears), dog, cat, squirrel, rat, chicken, flock (pigeons,
// gulls, songbirds), duck, raptor, owl, bat, pelican, fish, dolphin.

import { FLORIDA_SPECIES } from './species_florida.js';

// (colours are given as sRGB hex and kept linear, as the renderer works)
const lin = (v) => Math.pow(v / 255, 2.2);
const C = (hex) => [lin((hex >> 16) & 255), lin((hex >> 8) & 255), lin(hex & 255)];

// pattern ids (the fragment shader's mask between colour A and colour B)
export const PAT = { PLAIN: 0, PATCHES: 1, BELLY: 2, DARK_POINTS: 3, SPOTS: 4, STRIPES: 5, SADDLE: 6, SOCKS: 7 };

// active(h, rain): how much of the species is about at hour h (0..24) in rain 0..1
const day = (h) => (h > 6.5 && h < 19.5 ? 1 : h > 5.5 && h < 21 ? 0.4 : 0);
const night = (h) => (h > 20.5 || h < 5 ? 1 : h > 19.5 || h < 6 ? 0.4 : 0);
const always = () => 1;
const duskDawn = (h) => (Math.abs(h - 6.5) < 1.8 || Math.abs(h - 19) < 1.8 ? 1 : h > 8 && h < 17.5 ? 0.45 : 0.35);

export const SPECIES = {
    // ---------------------------------------------------------------- farm
    cow: {
        plan: 'quad', name: 'cow', behave: 'herd', farm: true, scale: [0.9, 1.08], mass: 600, hp: 220, flee: 9, walk: 1.0, run: 4.5, runGait: 2, sound: 'moo', every: 26,
        shape: [[1.9, 0.86, 0.74, 0.74], [0.46, 0.3, 0.52, 0.34], [0.78, -1.35, 0.14, 4], [0.14, 0.15, 0.12, 0], [1, 1, 0, 0.035], [...C(0x2a2522), 0.07], [-1.15, 1.08, 0.36, 0.18]],
        coats: [[0xf2f0ea, 0x1d1b1a, 0], [0xf0ede4, 0x6a3a22, 0], [0x6a3a22, 0xf0ede4, 7], [0x2a2420, 0x2a2420, 0], [0x9a5a32, 0xe8e0d0, 7]],
        active: always,
    },
    horse: {
        plan: 'quad', name: 'horse', behave: 'herd', farm: true, scale: [0.92, 1.06], mass: 500, hp: 200, flee: 10, walk: 1.3, run: 9, runGait: 2, sound: 'neigh', every: 40,
        shape: [[1.6, 0.74, 0.54, 0.96], [0.76, 0.72, 0.62, 0.26], [0.85, -1.1, 0.14, 0], [0, 0.11, 0.2, 0], [7, 0, 1, 0.07], [...C(0x1c1916), 0.07], [-1.55, 1.05, 0.34, 0.15]],
        coats: [[0x6a3a1e, 0x1a1512, 0], [0x8a4a22, 0xe8e2d6, 0], [0x1d1a18, 0x1d1a18, 0], [0x9a9692, 0xd8d4cc, 0], [0xc8a878, 0xe8e2d6, 0], [0x4a2a18, 0xe8e2d6, 0]],
        active: always,
    },
    sheep: {
        plan: 'quad', name: 'sheep', behave: 'herd', farm: true, scale: [0.85, 1.05], mass: 70, hp: 80, flee: 10, walk: 0.8, run: 4.2, runGait: 1, sound: 'baa', every: 14,
        shape: [[1.08, 0.66, 0.6, 0.42], [0.24, 0.45, 0.3, 0.19], [0.14, -1.4, 0.1, 4], [0, 0.09, 0.07, 0.06], [3, 0, 0, 0.05], [...C(0x1a1816), 0.45], [-0.85, 1.0, 0.5, 0.2]],
        coats: [[0xe8e2d2, 0x1d1b19, 0], [0xddd5c0, 0xd8cdb8, 0], [0xe2dccb, 0x3a2e26, 0], [0x4a423c, 0x2a2420, 0]],
        active: always,
    },
    pig: {
        plan: 'quad', name: 'pig', behave: 'herd', farm: true, scale: [0.8, 1.05], mass: 120, hp: 100, flee: 7, walk: 0.7, run: 3.6, runGait: 1, sound: 'oink', every: 12,
        shape: [[1.2, 0.58, 0.54, 0.3], [0.08, 0.05, 0.3, 0.3], [0.13, 0.8, 0.11, 1], [0, 0.12, 0.1, 0], [0, 0, 0, 0.025], [...C(0xd89a8a), 0.06], [-0.2, 1.0, 0.95, 0.2]],
        coats: [[0xf0b4a6, 0xf0b4a6, 0], [0xe8a898, 0x3a2a26, 0], [0x3a302c, 0xe8c8b8, 0], [0xd4a090, 0xd4a090, 0]],
        active: always,
    },
    goat: {
        plan: 'quad', name: 'goat', behave: 'herd', farm: true, scale: [0.85, 1.05], mass: 50, hp: 60, flee: 8, walk: 0.9, run: 4.6, runGait: 1, sound: 'bleat', every: 16,
        shape: [[0.95, 0.46, 0.36, 0.55], [0.32, 0.8, 0.28, 0.15], [0.12, 0.9, 0.12, 4], [0.22, 0.1, 0.1, 0], [7, 2, 0, 0.03], [...C(0x2a2622), 0.08], [-1.3, 1.0, 0.45, 0.25]],
        coats: [[0xeeeae0, 0xeeeae0, 0], [0x7a5034, 0xeeeae0, 0], [0x2a2420, 0xe0d8c8, 0], [0xb08a5a, 0x2a2420, 0]],
        active: always,
    },
    // ---------------------------------------------------------------- dogs and cats
    dog: {
        plan: 'quad', name: 'dog', behave: 'dog', pet: true, scale: [0.75, 1.2], mass: 28, hp: 50, flee: 0, walk: 1.3, run: 8, runGait: 2, sound: 'bark', every: 9,
        shape: [[0.76, 0.36, 0.27, 0.31], [0.16, 0.48, 0.25, 0.19], [0.38, -0.25, 0.09, 1], [0, 0.12, 0.13, 0], [2, 0, 0, 0.045], [...C(0x141210), 0.06], [-0.8, 1.12, 0.72, 0.26]],
        coats: [[0xd8b47a, 0xf0e2c4, 0], [0x1a1716, 0x2a2624, 0], [0x5a3420, 0x6a442c, 0], [0xf2efe8, 0x1a1816, 4], [0x8a5a2e, 0x1a1614, 6], [0x1a1716, 0xf0ece4, 7], [0xb8742e, 0xf2eee6, 7]],
        active: always,
    },
    farmdog: {
        plan: 'quad', name: 'farm dog', behave: 'dog', farm: true, pet: true, scale: [0.9, 1.05], mass: 22, hp: 50, flee: 0, walk: 1.4, run: 8.5, runGait: 2, sound: 'bark', every: 10,
        shape: [[0.78, 0.34, 0.26, 0.33], [0.16, 0.48, 0.25, 0.18], [0.42, -0.4, 0.1, 0], [0, 0.11, 0.14, 0.02], [7, 0, 0, 0.06], [...C(0x141210), 0.25], [-0.8, 1.1, 0.7, 0.24]],
        coats: [[0x1a1716, 0xf0ece4, 0], [0x7a4a24, 0xf0ece4, 0], [0x5a5a60, 0xf0ece4, 0]],
        active: always,
    },
    cat: {
        plan: 'quad', name: 'cat', behave: 'cat', pet: true, scale: [0.85, 1.1], mass: 4, hp: 20, flee: 5, walk: 0.8, run: 6, runGait: 2, sound: 'meow', every: 30,
        shape: [[0.46, 0.17, 0.14, 0.17], [0.06, 0.6, 0.1, 0.11], [0.42, 0.75, 0.055, 0], [0, 0.2, 0.025, 0.01], [5, 0, 0, 0.022], [...C(0xd89a9a), 0.0], [-0.75, 1.02, 0.75, 0.3]],
        coats: [[0x8a8a88, 0x3a3a3a, 0], [0xd8803a, 0xa8501e, 0], [0x1a1818, 0x1a1818, 0], [0xf0ece6, 0xf0ece6, 0], [0x6a5a48, 0x2a2420, 0], [0xf0ece6, 0x1a1818, 1]],
        active: always,
    },
    // ---------------------------------------------------------------- wild
    deer: {
        plan: 'quad', name: 'white-tailed deer', behave: 'wild', wild: true, game: 350, scale: [0.85, 1.1], mass: 80, hp: 90, flee: 38, walk: 1.0, run: 12, runGait: 2, sound: 'snort', every: 60,
        shape: [[1.3, 0.52, 0.36, 0.86], [0.5, 0.95, 0.3, 0.17], [0.15, 0.25, 0.17, 4], [0, 0.085, 0.12, 0], [2, 0, 0, 0.05], [...C(0x1c1816), 0.06], [-1.45, 1.05, 0.38, 0.22]],
        coats: [[0x8a6440, 0xeee6d8, 0], [0x7a5a3a, 0xeae0d0, 0], [0x9a7048, 0xf0e8da, 0]],
        active: duskDawn,
    },
    rabbit: {
        plan: 'quad', name: 'cottontail rabbit', behave: 'wild', wild: true, scale: [0.85, 1.15], mass: 1.5, hp: 10, flee: 12, walk: 0.5, run: 7, runGait: 3, sound: null, every: 0,
        shape: [[0.34, 0.2, 0.17, 0.11], [0.05, 0.5, 0.12, 0.11], [0.06, 0.6, 0.12, 3], [0, 0.22, 0.03, 0.02], [2, 0, 0, 0.05], [...C(0x2a2420), 0.0], [-0.6, 1.0, 0.8, 0.3]],
        coats: [[0x8a7a62, 0xeeeae2, 0], [0x7a6a54, 0xe8e2d8, 0], [0x9a8a72, 0xf2eee6, 0]],
        active: (h) => duskDawn(h) * 0.8 + 0.2,
    },
    fox: {
        plan: 'quad', name: 'red fox', behave: 'wild', wild: true, predator: true, scale: [0.9, 1.1], mass: 7, hp: 25, flee: 30, walk: 1.1, run: 9, runGait: 2, sound: 'yip', every: 50,
        shape: [[0.62, 0.25, 0.19, 0.32], [0.18, 0.6, 0.2, 0.14], [0.42, -0.35, 0.09, 0], [0, 0.11, 0.11, 0.025], [2, 0, 0, 0.07], [...C(0x16120f), 0.35], [-1.2, 1.05, 0.55, 0.22]],
        coats: [[0xc8602a, 0xf2ece2, 0], [0xb85a2a, 0xeee6da, 0], [0xd06e32, 0xf4eee4, 0]],
        active: (h) => (night(h) + duskDawn(h)) * 0.6,
    },
    coyote: {
        plan: 'quad', name: 'coyote', behave: 'wild', wild: true, predator: true, scale: [0.9, 1.1], mass: 14, hp: 40, flee: 40, walk: 1.2, run: 10, runGait: 2, sound: 'howl', every: 70,
        shape: [[0.8, 0.32, 0.24, 0.42], [0.22, 0.6, 0.24, 0.16], [0.4, -0.7, 0.11, 0], [0, 0.11, 0.13, 0.03], [2, 0, 0, 0.065], [...C(0x2a2622), 0.06], [-1.25, 1.05, 0.55, 0.22]],
        coats: [[0x9a8462, 0xe0d6c4, 0], [0x8a7658, 0xd8ccb8, 0], [0xa08a6a, 0xe2d8c6, 0]],
        active: (h) => (night(h) * 0.8 + duskDawn(h) * 0.5),
    },
    boar: {
        plan: 'quad', name: 'wild boar', behave: 'wild', wild: true, game: 250, scale: [0.8, 1.1], mass: 90, hp: 110, flee: 28, walk: 0.8, run: 7, runGait: 1, sound: 'grunt', every: 18,
        shape: [[1.1, 0.56, 0.42, 0.34], [0.1, 0.1, 0.42, 0.3], [0.16, -1.2, 0.08, 0], [0.07, 0.13, 0.15, 0.04], [0, 4, 0.5, 0.025], [...C(0x1a1612), 0.08], [-0.45, 1.3, 0.95, 0.22]],
        coats: [[0x3e342c, 0x3e342c, 0], [0x4a3c30, 0x4a3c30, 0], [0x2e2824, 0x2e2824, 0]],
        active: always,
    },
    bear: {
        plan: 'quad', name: 'black bear', behave: 'wild', wild: true, bear: true, scale: [0.9, 1.1], mass: 200, hp: 260, flee: 20, walk: 0.9, run: 9, runGait: 2, sound: 'growl', every: 40,
        shape: [[1.45, 0.84, 0.72, 0.46], [0.22, 0.35, 0.36, 0.32], [0.08, -0.6, 0.07, 2], [0, 0.15, 0.15, 0.06], [0, 0, 0, 0.03], [...C(0x1a1410), 0.1], [-0.55, 1.12, 0.75, 0.24]],
        coats: [[0x1c1916, 0x5a4636, 0], [0x2a2018, 0x6a5240, 0], [0x4a3426, 0x7a6048, 0]],
        active: always,
    },
    squirrel: {
        plan: 'quad', name: 'grey squirrel', behave: 'squirrel', wild: true, scale: [0.9, 1.1], mass: 0.5, hp: 6, flee: 6, walk: 0.6, run: 4.5, runGait: 3, sound: 'chitter', every: 30,
        shape: [[0.2, 0.1, 0.085, 0.07], [0.04, 0.6, 0.07, 0.068], [0.24, 1.25, 0.03, 0], [0, 0.22, 0.02, 0.01], [2, 0, 0, 0.06], [...C(0x1a1612), 0.0], [-0.5, 1.0, 0.7, 0.3]],
        coats: [[0x8a8680, 0xe8e4dc, 0], [0x9a6440, 0xe8dccc, 0], [0x7a7670, 0xe2ded6, 0]],
        active: (h, rain) => day(h) * (1 - rain * 0.8),
    },
    rat: {
        plan: 'quad', name: 'brown rat', behave: 'rat', wild: true, scale: [0.85, 1.15], mass: 0.4, hp: 5, flee: 8, walk: 0.7, run: 3.5, runGait: 1, sound: 'squeak', every: 25,
        shape: [[0.2, 0.08, 0.07, 0.045], [0.03, 0.3, 0.06, 0.06], [0.2, -0.15, 0.025, 2], [0, 0.25, 0.04, 0.01], [2, 0, 0, 0.012], [...C(0xc89090), 0.0], [-0.3, 1.0, 0.75, 0.3]],
        coats: [[0x5a4c40, 0x8a7c6c, 0], [0x4a4038, 0x7a6c5e, 0], [0x3a3430, 0x6a5e54, 0]],
        active: (h) => night(h),
    },
    // ---------------------------------------------------------------- birds
    pigeon: {
        plan: 'bird', name: 'pigeon', behave: 'flock', urban: true, scale: [0.9, 1.1], mass: 0.35, hp: 4, flee: 4, walk: 0.5, run: 1.4, fly: 9, sound: 'coo', every: 20, flap: 7,
        shape: [[0.3, 0.13, 0.13, 0.05], [0.05, 1.0, 0.07, 0.025], [0.62, 0.15, 0.1, 0.12], [0.012, 0.6, 0, 0.012], [...C(0x6a6c78), 0], [...C(0xd87a6a), 0]],
        coats: [[0x8a8c98, 0x6e707c], [0x9a9ca6, 0x7c7e8a], [0x5a5a62, 0x4a4a52], [0xd8d4cc, 0xb8b4ac], [0x7a6a5e, 0x6a5a50]],
        active: (h, rain) => day(h) * (1 - rain * 0.5),
    },
    gull: {
        plan: 'bird', name: 'herring gull', behave: 'flock', coast: true, scale: [0.9, 1.1], mass: 1, hp: 6, flee: 6, walk: 0.6, run: 1.6, fly: 10, sound: 'gull', every: 14, flap: 3.2,
        shape: [[0.48, 0.17, 0.17, 0.09], [0.08, 0.9, 0.09, 0.06], [1.35, 0.22, 0.16, 0.16], [0.018, 0.75, 0, 0.014], [...C(0xf4f4f2), 0], [...C(0xe8c040), 0]],
        coats: [[0xf6f6f4, 0xb4bcc4], [0xf2f2f0, 0xa8b0b8], [0xf8f8f6, 0xbcc4cc]],
        active: (h, rain) => day(h) * 0.9 + 0.1 - rain * 0.4,
    },
    songbird: {
        plan: 'bird', name: 'songbird', behave: 'flock', small: true, scale: [0.85, 1.15], mass: 0.03, hp: 2, flee: 5, walk: 0.4, run: 1, fly: 7, sound: 'song', every: 6, flap: 14,
        shape: [[0.13, 0.065, 0.06, 0.03], [0.02, 1.0, 0.045, 0.014], [0.22, 0.06, 0.06, 0.04], [0.007, 0.3, 0, 0.006], [...C(0x6a5040), 0], [...C(0x3a3028), 0]],
        coats: [[0x8a6a4a, 0x6a5038, 1], [0xc85a30, 0x5a5048, 1], [0x4a6a8a, 0x3a4a5a, 1], [0xd8b840, 0x5a5a3a, 1], [0x6a5a4a, 0x4a3a2c, 1]],
        active: (h, rain) => day(h) * (1 - rain * 0.85),
    },
    chicken: {
        plan: 'bird', name: 'chicken', behave: 'chicken', farm: true, scale: [0.9, 1.1], mass: 2, hp: 6, flee: 4, walk: 0.5, run: 3, fly: 2, sound: 'cluck', every: 7, flap: 9,
        shape: [[0.34, 0.26, 0.2, 0.17], [0.12, 1.1, 0.09, 0.03], [0.55, 0.16, 0.18, 0.14], [0.02, 0, 1, 0.016], [...C(0xf2eee6), 0], [...C(0xe0b040), 0]],
        coats: [[0xf2eee6, 0xe8e2d6, 1], [0x9a4a22, 0x7a3a1a, 1], [0x1a1818, 0x2a2826, 1], [0xc88a4a, 0xa86a3a, 1], [0xe8d8b8, 0xc8b898, 1]],
        active: (h, rain) => day(h) * (1 - rain * 0.7),
    },
    duck: {
        plan: 'bird', name: 'mallard', behave: 'duck', scale: [0.9, 1.1], mass: 1.1, hp: 6, flee: 12, walk: 0.5, run: 1.2, fly: 14, sound: 'quack', every: 12, flap: 8,
        shape: [[0.42, 0.18, 0.2, 0.05], [0.06, 1.1, 0.1, 0.06], [0.85, 0.16, 0.1, 0.12], [0.02, 0, 0, 0.012], [...C(0x1a5a2a), 1], [...C(0xd8b030), 0]],
        coats: [[0x8a8a86, 0x6a5a4a], [0x8a6a4a, 0x6a5038, 1], [0x7a5a3e, 0x5a4a3a, 1]],
        active: always,
    },
    hawk: {
        plan: 'bird', name: 'red-tailed hawk', behave: 'raptor', wild: true, scale: [0.9, 1.1], mass: 1.2, hp: 8, flee: 0, walk: 0.5, run: 1, fly: 11, sound: 'screech', every: 30, flap: 3,
        shape: [[0.5, 0.17, 0.17, 0.1], [0.06, 1.0, 0.1, 0.05], [1.25, 0.32, 0.2, 0.22], [0.03, 0.15, 0, 0.018], [...C(0x5a3a22), 0], [...C(0x3a3028), 0]],
        coats: [[0x6a4a2a, 0x5a3a20], [0x7a5432, 0x4a3018]],
        active: (h) => day(h),
    },
    owl: {
        plan: 'bird', name: 'barred owl', behave: 'owl', wild: true, scale: [0.9, 1.1], mass: 0.8, hp: 6, flee: 0, walk: 0.3, run: 1, fly: 7, sound: 'hoot', every: 18, flap: 3.5,
        shape: [[0.36, 0.26, 0.24, 0.06], [0.02, 1.2, 0.2, 0.03], [1.05, 0.3, 0.14, 0.18], [0.03, 0.1, 0, 0.016], [...C(0x8a7458), 0], [...C(0xd8c890), 0]],
        coats: [[0x8a7254, 0x6a5440], [0x7a6a5a, 0x5a4a3c]],
        active: (h) => night(h),
    },
    bat: {
        plan: 'bird', name: 'bat', behave: 'bat', wild: true, scale: [0.85, 1.1], mass: 0.02, hp: 2, flee: 0, walk: 0.2, run: 1, fly: 7, sound: null, every: 0, flap: 11,
        shape: [[0.09, 0.05, 0.05, 0.01], [0.01, 0.8, 0.045, 0.012], [0.32, 0.12, 0.02, 0.05], [0.006, 0, 0, 0.004], [...C(0x2a221e), 0], [...C(0x2a221e), 1]],
        coats: [[0x3a2e28, 0x2a221e], [0x2e2622, 0x221c18]],
        active: (h) => (h > 20 || h < 5 ? 1 : 0),
    },
    pelican: {
        plan: 'bird', name: 'brown pelican', behave: 'pelican', coast: true, scale: [0.9, 1.1], mass: 3.5, hp: 10, flee: 0, walk: 0.4, run: 1, fly: 11, sound: null, every: 0, flap: 2.2,
        shape: [[0.8, 0.3, 0.3, 0.12], [0.32, 0.7, 0.13, 0.36], [2.1, 0.36, 0.14, 0.18], [0.08, 0.3, 0, 0.03], [...C(0xe8e0c8), 0], [...C(0xb89a6a), 0]],
        coats: [[0x6a6258, 0x5a524a], [0x7a7064, 0x5a5248]],
        active: (h) => day(h),
    },
    // ---------------------------------------------------------------- water
    fish: {
        plan: 'fish', name: 'largemouth bass', behave: 'fish', wild: true, scale: [0.8, 1.3], mass: 2, hp: 4, flee: 0, sound: 'splash', every: 0,
        shape: [[0.42, 0.13, 0.07, 0.11], [0.05, 0.05, 0, 0]],
        coats: [[0x4a6a3a, 0xd8dcc8], [0x5a6a48, 0xe0e0cc], [0x6a6a5a, 0xe8e8dc]],
        active: always,
    },
    dolphin: {
        plan: 'fish', name: 'bottlenose dolphin', behave: 'dolphin', coast: true, scale: [0.9, 1.1], mass: 200, hp: 80, flee: 0, sound: 'splash', every: 0,
        shape: [[2.4, 0.46, 0.44, 0.5], [0.24, 0.26, 0.12, 1]],
        coats: [[0x6a7480, 0xd8dce0], [0x5a646e, 0xccd0d6]],
        active: always,
    },
};

// the Everglades' animals and the iguanas of the warm parts (species_florida.js)
Object.assign(SPECIES, FLORIDA_SPECIES);

// The rows of the shape texture: one per species, by plan (each plan has its own texture).
export const PLANS = { quad: [], bird: [], fish: [] };
for (const [key, s] of Object.entries(SPECIES)) {
    s.key = key;
    s.row = PLANS[s.plan].length;
    PLANS[s.plan].push(s);
}

// How the legs swing for each gait (quadrupeds): the swing amplitude at the hip, the
// phase of each leg (front left, front right, back left, back right) as a fraction of
// a stride. Shared with the vertex shader (bodies.js) so the feet do not slide.
export const GAIT = {
    amp: [0.34, 0.5, 0.74, 0.62],
    off: [[0.25, 0.75, 0.0, 0.5], [0.0, 0.5, 0.5, 0.0], [0.58, 0.68, 0.0, 0.12], [0.5, 0.5, 0.0, 0.0]],
};
// Metres the body travels in one stride at full amplitude: with a sine swing the foot
// sweeps back 2 L sin(A) in half a stride, so a stride is 4 L sin(A a).
export function strideOf(legLen, gait, amp) { return Math.max(0.02, 4 * legLen * Math.sin(GAIT.amp[gait] * Math.max(0.15, amp))); }
