// The Everglades' animals (and the iguanas of the warm parts of the map): the same three body
// plans and the same rows of numbers as species.js (its header says what each number is),
// so they draw in the same three calls as every other animal. Their behaviour is
// world/animals/florida.js.
//
// behave: gator (alligators and crocodiles), python, wader (wading birds in flocks in the
// shallows), anhinga (perched with its wings held out to dry), swimmer (otters, manatees),
// shark, basker (turtles on banks and logs), iguana; the panther, the hogs, raccoons and
// armadillos use the farm county's 'wild', the osprey and the vultures its 'raptor'.

const lin = (v) => Math.pow(v / 255, 2.2);
const C = (hex) => [lin((hex >> 16) & 255), lin((hex >> 8) & 255), lin(hex & 255)];
const day = (h) => (h > 6.5 && h < 19.5 ? 1 : h > 5.5 && h < 21 ? 0.4 : 0);
const always = () => 1;
const dusk = (h) => (Math.abs(h - 19.2) < 1.4 || Math.abs(h - 6.2) < 1.2 ? 1 : 0.04);
const warm = (h) => (h > 8 && h < 18.5 ? 1 : 0.15);

export const FLORIDA_SPECIES = {
    // ---------------------------------------------------------------- reptiles
    alligator: {
        plan: 'quad', name: 'American alligator', behave: 'gator', wild: true, aquatic: true, reptile: true, scale: [0.75, 1.3], mass: 300, hp: 180, flee: 0, walk: 0.5, run: 4, runGait: 1, sound: 'hiss', every: 0,
        shape: [[2.0, 0.34, 0.58, 0.17], [0.14, 0.04, 0.52, 0.17], [1.85, -0.05, 0.0, 2], [0, 0.32, 0.36, 0.01], [2, 0, 0, 0.17], [...C(0x16160f), 0.0], [-0.04, 1.0, 1.25, 0.32]],
        coats: [[0x2a2c20, 0x98906c, 2], [0x22241a, 0x8a8464, 2], [0x30302a, 0xa09878, 2]],
        active: always,
    },
    crocodile: {
        plan: 'quad', name: 'American crocodile', behave: 'gator', wild: true, aquatic: true, reptile: true, croc: true, scale: [0.8, 1.25], mass: 350, hp: 200, flee: 0, walk: 0.5, run: 4, runGait: 1, sound: 'hiss', every: 0,
        shape: [[2.1, 0.32, 0.54, 0.18], [0.14, 0.04, 0.62, 0.15], [1.95, -0.05, 0.0, 2], [0, 0.3, 0.46, 0.01], [2, 0, 0, 0.16], [...C(0x1a1a12), 0.0], [-0.04, 1.0, 1.2, 0.24]],
        coats: [[0x5a5e46, 0xb8b088, 2], [0x62644c, 0xc0b890, 2]],
        active: always,
    },
    python: {
        plan: 'fish', name: 'Burmese python', behave: 'python', wild: true, landFish: true, invasive: true, scale: [0.7, 1.4], mass: 40, hp: 45, flee: 6, sound: 'hiss', every: 0,
        shape: [[3.2, 0.15, 0.15, 0.0], [0.0, 0.0, 0.07, 0]],
        coats: [[0x6a5634, 0xc8b490], [0x5a4a30, 0xb8a480], [0x7a6440, 0xd0bc96]],
        active: (h) => (h > 9 && h < 18 ? 0.8 : 0.5),
    },
    turtle: {
        plan: 'quad', name: 'Florida softshell turtle', behave: 'basker', wild: true, aquatic: true, reptile: true, scale: [0.7, 1.3], mass: 8, hp: 20, flee: 9, walk: 0.15, run: 0.8, runGait: 0, sound: 'splash', every: 0,
        shape: [[0.38, 0.14, 0.34, 0.05], [0.14, 0.25, 0.07, 0.06], [0.06, -0.2, 0.0, 2], [0, 0.28, 0.03, 0], [1, 0, 0, 0.02], [...C(0x2a2a1a), 0.0], [0.0, 1.0, 0.45, 0.3]],
        coats: [[0x3a3a28, 0x5a5a3a, 1], [0x4a4632, 0x6a6448, 1]],
        active: day,
    },
    iguana: {
        plan: 'quad', name: 'green iguana', behave: 'iguana', wild: true, reptile: true, scale: [0.7, 1.25], mass: 4, hp: 12, flee: 5, walk: 0.3, run: 3.5, runGait: 1, sound: null, every: 0,
        shape: [[0.42, 0.13, 0.13, 0.08], [0.08, 0.4, 0.11, 0.07], [0.85, -0.08, 0.0, 2], [0, 0.25, 0.05, 0.02], [5, 0, 0.25, 0.035], [...C(0x3a4a2a), 0.0], [-0.2, 1.0, 0.6, 0.4]],
        coats: [[0x5a8a3a, 0x3a6a2a, 5], [0x6a7a3a, 0x4a5a2a, 5], [0xa06a3a, 0x5a4a2a, 5]],
        active: warm,
    },
    // ---------------------------------------------------------------- mammals
    panther: {
        plan: 'quad', name: 'Florida panther', behave: 'wild', wild: true, shy: true, scale: [0.9, 1.1], mass: 55, hp: 90, flee: 45, walk: 1.0, run: 11, runGait: 2, sound: 'growl', every: 0,
        shape: [[1.15, 0.44, 0.34, 0.44], [0.2, 0.5, 0.22, 0.15], [0.78, -0.55, 0.06, 2], [0, 0.13, 0.07, 0], [2, 0, 0, 0.05], [...C(0x2a2018), 0.0], [-0.6, 1.05, 0.7, 0.3]],
        coats: [[0xa8865a, 0xe8dcc4, 0], [0x9a7a50, 0xe0d4bc, 0]],
        active: dusk,
    },
    hog: {
        plan: 'quad', name: 'wild hog', behave: 'wild', wild: true, scale: [0.8, 1.1], mass: 80, hp: 100, flee: 26, walk: 0.8, run: 6.5, runGait: 1, sound: 'grunt', every: 20,
        shape: [[1.05, 0.54, 0.4, 0.33], [0.1, 0.1, 0.4, 0.29], [0.16, -1.2, 0.08, 0], [0.06, 0.13, 0.15, 0.04], [1, 4, 0.4, 0.025], [...C(0x1a1612), 0.08], [-0.45, 1.3, 0.95, 0.22]],
        coats: [[0x2a2420, 0x2a2420, 0], [0x4a3a2c, 0x2a221c, 1], [0x2a2420, 0xc89a8a, 1]],
        active: always,
    },
    raccoon: {
        plan: 'quad', name: 'raccoon', behave: 'wild', wild: true, scale: [0.85, 1.15], mass: 7, hp: 18, flee: 12, walk: 0.6, run: 4.5, runGait: 1, sound: 'chitter', every: 40,
        shape: [[0.5, 0.25, 0.24, 0.17], [0.06, 0.4, 0.13, 0.12], [0.32, -0.3, 0.06, 0], [0, 0.14, 0.07, 0.04], [3, 0, 0, 0.06], [...C(0x141210), 0.0], [-0.6, 1.05, 0.7, 0.3]],
        coats: [[0x7a7672, 0x2a2826, 3], [0x6a6662, 0x222020, 3]],
        active: (h) => (h > 18 || h < 7 ? 1 : 0.35),
    },
    armadillo: {
        plan: 'quad', name: 'nine-banded armadillo', behave: 'wild', wild: true, scale: [0.85, 1.15], mass: 5, hp: 15, flee: 7, walk: 0.4, run: 2.5, runGait: 1, sound: null, every: 0,
        shape: [[0.42, 0.22, 0.24, 0.07], [0.03, 0.1, 0.13, 0.07], [0.32, -0.3, 0.05, 0], [0, 0.2, 0.08, 0], [5, 0, 0, 0.025], [...C(0x5a4a3a), 0.0], [-0.4, 1.0, 0.6, 0.2]],
        coats: [[0x9a8a76, 0x7a6a58, 5], [0x8a7a66, 0x6a5a4a, 5]],
        active: (h) => (h > 17 || h < 8 ? 1 : 0.3),
    },
    otter: {
        plan: 'quad', name: 'river otter', behave: 'swimmer', wild: true, aquatic: true, scale: [0.85, 1.15], mass: 9, hp: 20, flee: 14, walk: 0.6, run: 3, runGait: 1, sound: 'chitter', every: 30,
        shape: [[0.75, 0.2, 0.2, 0.1], [0.1, 0.3, 0.12, 0.1], [0.45, -0.15, 0.03, 2], [0, 0.2, 0.05, 0], [2, 0, 0, 0.05], [...C(0x141210), 0.0], [-0.2, 1.0, 0.9, 0.4]],
        coats: [[0x4a3424, 0x8a7058, 2], [0x3e2c1e, 0x7a624c, 2]],
        active: day,
    },
    manatee: {
        plan: 'fish', name: 'West Indian manatee', behave: 'swimmer', wild: true, scale: [0.8, 1.15], mass: 500, hp: 200, flee: 0, sound: 'splash', every: 0,
        shape: [[3.0, 0.95, 1.05, 0.8], [0.0, 0.32, 0.14, 1]],
        coats: [[0x5a5e60, 0x6a6e70], [0x62625e, 0x72726c]],
        active: always,
    },
    // ---------------------------------------------------------------- the sea
    nurseshark: {
        plan: 'fish', name: 'nurse shark', behave: 'shark', wild: true, scale: [0.8, 1.2], mass: 100, hp: 80, flee: 0, sound: 'splash', every: 0,
        shape: [[2.4, 0.42, 0.5, 0.6], [0.18, 0.32, 0.0, 0]],
        coats: [[0x9a7a5a, 0xc8b090], [0x8a6e50, 0xb8a080]],
        active: always,
    },
    bullshark: {
        plan: 'fish', name: 'bull shark', behave: 'shark', wild: true, biter: true, scale: [0.85, 1.15], mass: 130, hp: 90, flee: 0, sound: 'splash', every: 0,
        shape: [[2.3, 0.55, 0.5, 0.7], [0.34, 0.4, 0.0, 0]],
        coats: [[0x6a7480, 0xe0e4e8], [0x5e6874, 0xd8dce0]],
        active: always,
    },
    // fish of the swamp (and the catch of fishing: game/everglades/activities.js)
    gar: {
        plan: 'fish', name: 'Florida gar', behave: 'fish', wild: true, scale: [0.8, 1.3], mass: 3, hp: 5, flee: 0, sound: 'splash', every: 0,
        shape: [[1.0, 0.12, 0.11, 0.16], [0.06, 0.06, 0.16, 0]],
        coats: [[0x5a6a4a, 0xc8ccb0], [0x4a5a3a, 0xb8bc9e]],
        active: always,
    },
    snook: {
        plan: 'fish', name: 'common snook', behave: 'fish', wild: true, scale: [0.8, 1.3], mass: 5, hp: 5, flee: 0, sound: 'splash', every: 0,
        shape: [[0.8, 0.18, 0.12, 0.2], [0.12, 0.08, 0.0, 0]],
        coats: [[0xb8b8a0, 0xe8e8d8]],
        active: always,
    },
    tarpon: {
        plan: 'fish', name: 'tarpon', behave: 'fish', wild: true, scale: [0.8, 1.3], mass: 30, hp: 10, flee: 0, sound: 'splash', every: 0,
        shape: [[1.5, 0.38, 0.2, 0.4], [0.12, 0.14, 0.0, 0]],
        coats: [[0xc0c8d0, 0xf0f0f0]],
        active: always,
    },
    // ---------------------------------------------------------------- birds
    spoonbill: {
        plan: 'bird', name: 'roseate spoonbill', behave: 'wader', wild: true, scale: [0.9, 1.1], mass: 1.5, hp: 6, flee: 26, walk: 0.4, run: 1.2, fly: 9, sound: 'wings', every: 0, flap: 3.6,
        shape: [[0.5, 0.2, 0.2, 0.42], [0.32, 0.9, 0.08, 0.18], [1.25, 0.24, 0.12, 0.14], [0.03, 0.0, 0, 0.012], [...C(0xe8d8d8), 0], [...C(0x8a8a7a), 0]],
        coats: [[0xe890a8, 0xd8607a], [0xf0a0b4, 0xe06a84]],
        active: day,
    },
    flamingo: {
        plan: 'bird', name: 'American flamingo', behave: 'wader', wild: true, scale: [0.9, 1.1], mass: 2.5, hp: 7, flee: 30, walk: 0.45, run: 1.4, fly: 11, sound: 'wings', every: 0, flap: 3.2,
        shape: [[0.55, 0.22, 0.22, 0.78], [0.62, 1.1, 0.08, 0.12], [1.45, 0.26, 0.12, 0.14], [0.05, 0.6, 0, 0.012], [...C(0xf08a8a), 0], [...C(0xe07070), 0]],
        coats: [[0xf47a78, 0xe85a5a], [0xf88a80, 0xec6262]],
        active: day,
    },
    egret: {
        plan: 'bird', name: 'great egret', behave: 'wader', wild: true, scale: [0.9, 1.1], mass: 0.9, hp: 5, flee: 18, walk: 0.35, run: 1.2, fly: 9, sound: null, every: 0, flap: 2.8,
        shape: [[0.42, 0.17, 0.15, 0.55], [0.55, 1.2, 0.07, 0.13], [1.35, 0.22, 0.12, 0.12], [0.02, 0, 0, 0.01], [...C(0xf4f4f0), 0], [...C(0x1a1a1a), 0]],
        coats: [[0xf6f6f2, 0xeeeeea]],
        active: day,
    },
    heron: {
        plan: 'bird', name: 'great blue heron', behave: 'wader', wild: true, scale: [0.9, 1.1], mass: 2.2, hp: 6, flee: 20, walk: 0.35, run: 1.2, fly: 9, sound: null, every: 0, flap: 2.3,
        shape: [[0.5, 0.2, 0.18, 0.62], [0.6, 1.15, 0.08, 0.15], [1.8, 0.3, 0.14, 0.14], [0.025, 0.1, 0.06, 0.012], [...C(0xe0e0e0), 0], [...C(0xa08a50), 0]],
        coats: [[0x7c8ca2, 0x5a6a80]],
        active: day,
    },
    ibis: {
        plan: 'bird', name: 'white ibis', behave: 'wader', wild: true, scale: [0.9, 1.1], mass: 0.9, hp: 5, flee: 16, walk: 0.4, run: 1.2, fly: 9, sound: null, every: 0, flap: 4,
        shape: [[0.36, 0.15, 0.15, 0.3], [0.24, 0.9, 0.07, 0.17], [0.95, 0.2, 0.1, 0.1], [0.015, 0.4, 0, 0.01], [...C(0xf4f4f0), 0], [...C(0xe05a30), 0]],
        coats: [[0xf4f4f0, 0xeeeeea]],
        active: day,
    },
    anhinga: {
        plan: 'bird', name: 'anhinga', behave: 'anhinga', wild: true, scale: [0.9, 1.1], mass: 1.2, hp: 5, flee: 14, walk: 0.3, run: 1, fly: 9, sound: null, every: 0, flap: 3.4,
        shape: [[0.45, 0.13, 0.13, 0.08], [0.4, 0.8, 0.05, 0.1], [1.15, 0.24, 0.25, 0.14], [0.012, 0, 0, 0.01], [...C(0x1a1a1a), 0], [...C(0xb08a40), 0]],
        coats: [[0x161616, 0x8a8a8a]],
        active: day,
    },
    osprey: {
        plan: 'bird', name: 'osprey', behave: 'raptor', wild: true, scale: [0.9, 1.1], mass: 1.5, hp: 8, flee: 0, walk: 0.5, run: 1, fly: 11, sound: 'screech', every: 40, flap: 3,
        shape: [[0.5, 0.17, 0.17, 0.1], [0.06, 1.0, 0.1, 0.05], [1.6, 0.3, 0.2, 0.2], [0.03, 0.3, 0, 0.018], [...C(0xf0f0ec), 0], [...C(0x2a2a2a), 0]],
        coats: [[0xf0eee8, 0x4a3a2a]],
        active: day,
    },
    vulture: {
        plan: 'bird', name: 'turkey vulture', behave: 'raptor', wild: true, scale: [0.9, 1.1], mass: 1.8, hp: 8, flee: 0, walk: 0.5, run: 1, fly: 10, sound: null, every: 0, flap: 2,
        shape: [[0.6, 0.22, 0.22, 0.12], [0.08, 1.0, 0.08, 0.06], [1.75, 0.4, 0.22, 0.24], [0.03, 0, 0, 0.02], [...C(0x9a3a2a), 0], [...C(0xd8d0c0), 0]],
        coats: [[0x1e1c1c, 0x2a2828]],
        active: day,
    },
};
