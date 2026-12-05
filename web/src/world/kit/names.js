// The building kit's pieces by name and number (no imports: the map's generator, lots.js,
// uses these numbers in node as well as in the browser). The models: pieces.js.

// the names in the file, in the order of the index the rules use (a number per piece keeps the placements small)
export const PIECE_NAMES = [
    'sill', 'lintel', 'cornice', 'coping', 'balcony', 'balconyGlass', 'balconySolid', 'fireEscape', 'fireLadder', 'acWall', 'bay',
    'fascia', 'pilaster', 'riser', 'signbox', 'awning', 'canopy', 'roofAc', 'stairhouse', 'waterTank', 'vent', 'antenna',
    'petrolCanopy', 'petrolPump', 'kioskFront', 'cupola', 'barnDoor', 'steeple', 'hangarGantry', 'portico',
    'clockTop', 'towerCrown', 'pierRail', 'terminalFins', 'stadiumTruss', 'cable', 'wallLamp', 'poolWater',
    // the second file, kit2.glb (make_kit2.py): Art Deco details, balconies, shop fronts, entrance canopies, rooftop
    // plant, the Keys' stilt houses and docks, the Everglades' shacks and airboat docks
    'decoEyebrow', 'decoFin', 'decoPorthole', 'decoCrown', 'decoStripe', 'decoTowerTop',
    'balconyCurved', 'balconyBox', 'balconyIron', 'balconyJuliet',
    'awningStriped', 'awningBox', 'canopyRods', 'shutterBox', 'signFrame', 'neonFrame',
    'porteCochere', 'canopyDeco',
    'roofHvac', 'chiller', 'dishCluster', 'roofBillboard', 'solarArray', 'elevatorOverrun',
    'stiltFrame', 'stiltDeck', 'stiltStair', 'tinRoof', 'dockDeck', 'dockEnd', 'boatLift',
    'shackWalls', 'floatDock', 'dockRail', 'fuelPump', 'woodSignFrame',
];
// the first piece of the second file (kit2.glb): the pieces before it are kit.glb's
export const KIT2_FIRST = PIECE_NAMES.indexOf('decoEyebrow');
export const P = Object.fromEntries(PIECE_NAMES.map((n, i) => [n, i]));
export const MITRE = new Set([P.cornice, P.coping]);
// (round 23) a city's own pieces, made in its folder (world/cities/<id>/): added after the files' pieces, by name; returns
// the piece's number. Its geometry goes in KIT_EXTRA: name -> [L0, L1], each { n, pos, nrm, col, mat } as pieces.js
// reads a model (pieces.js takes it for a name the files do not have). A name already there keeps its number.
export const KIT_EXTRA = new Map();
export function addPiece(name) {
    if (P[name] === undefined) { P[name] = PIECE_NAMES.length; PIECE_NAMES.push(name); }
    return P[name];
}

// A colour (0xrrggbb) as a kit tint for a part whose base colour is `base` (the tint multiplies the base, linear).
export const kitTint = (hex, base = 0.83) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => { v /= 255; return (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) / base; });

