// The building kit's pieces by name and number (no imports: the map's generator, lots.js,
// uses these numbers in node as well as in the browser). The models: pieces.js.

// the names in the file, in the order of the index the rules use (a number per piece keeps the placements small)
export const PIECE_NAMES = [
    'sill', 'lintel', 'cornice', 'coping', 'balcony', 'balconyGlass', 'balconySolid', 'fireEscape', 'fireLadder', 'acWall', 'bay',
    'fascia', 'pilaster', 'riser', 'signbox', 'awning', 'canopy', 'roofAc', 'stairhouse', 'waterTank', 'vent', 'antenna',
    'petrolCanopy', 'petrolPump', 'kioskFront', 'cupola', 'barnDoor', 'steeple', 'hangarGantry', 'portico',
    'clockTop', 'towerCrown', 'pierRail', 'terminalFins', 'stadiumTruss', 'cable', 'wallLamp', 'poolWater',
];
export const P = Object.fromEntries(PIECE_NAMES.map((n, i) => [n, i]));
export const MITRE = new Set([P.cornice, P.coping]);

