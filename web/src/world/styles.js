// Facade styles: one layer each of the facade texture array. A layer is one repeating
// tile of a wall: `bays` window bays across and `floors` storeys up, bayW metres per bay
// and floorH metres per storey. Building sizes are snapped to whole bays and storeys so
// windows never get cut at a corner.

export const FAC = {
    GLASS_BLUE: 0, GLASS_TEAL: 1, OFFICE: 2, DARK_GOLD: 3,
    BRICK_RED: 4, BRICK_BROWN: 5, STUCCO: 6, HOTEL: 7,
    METAL_SHED: 8, FACTORY: 9, HOUSE: 10, MODERN: 11,
    SHOP0: 12, SHOP1: 13, SHOP2: 14, SHOP3: 15,
    ROOF: 16, HANGAR: 17, CONCRETE: 18, WOOD: 19,
    // the counties: suburban houses (weatherboard and brick), barns, silos and grain
    // elevators, strip malls, petrol station shops, farm and machine sheds
    RANCH: 20, HOUSE_BRICK: 21, BARN: 22, SILO: 23, STRIP_MALL: 24, PETROL: 25, FARM_SHED: 26,
    // the coastal city (world/districts/): Art Deco hotels and apartments in pastel render,
    // with banded floors and corner windows
    DECO: 27,
};
export const FAC_LAYERS = 28;

// tileW = bays*bayW, tileH = floors*floorH
export const FAC_INFO = [
    { bays: 4, floors: 4, bayW: 3.0, floorH: 3.8, glass: 1.0 },    // glass blue
    { bays: 4, floors: 4, bayW: 3.0, floorH: 3.8, glass: 1.0 },    // glass teal
    { bays: 4, floors: 4, bayW: 3.2, floorH: 3.6, glass: 0.6 },    // office grid
    { bays: 4, floors: 4, bayW: 3.0, floorH: 3.8, glass: 0.9 },    // dark glass, bronze fins
    { bays: 3, floors: 3, bayW: 3.4, floorH: 3.4, glass: 0.4 },    // red brick
    { bays: 3, floors: 3, bayW: 3.6, floorH: 3.6, glass: 0.4 },    // brown brick, arches
    { bays: 3, floors: 3, bayW: 3.6, floorH: 3.3, glass: 0.4 },    // stucco, shutters
    { bays: 3, floors: 3, bayW: 3.8, floorH: 3.2, glass: 0.5 },    // hotel balconies
    { bays: 4, floors: 2, bayW: 4.0, floorH: 4.5, glass: 0.2 },    // corrugated shed
    { bays: 3, floors: 2, bayW: 4.5, floorH: 5.0, glass: 0.4 },    // factory brick
    { bays: 3, floors: 2, bayW: 3.2, floorH: 3.0, glass: 0.4 },    // house siding
    { bays: 4, floors: 3, bayW: 3.0, floorH: 3.2, glass: 0.6 },    // modern white
    { bays: 1, floors: 1, bayW: 10, floorH: 4.6, glass: 0.7 },     // shop fronts
    { bays: 1, floors: 1, bayW: 10, floorH: 4.6, glass: 0.7 },
    { bays: 1, floors: 1, bayW: 10, floorH: 4.6, glass: 0.7 },
    { bays: 1, floors: 1, bayW: 10, floorH: 4.6, glass: 0.7 },
    { bays: 1, floors: 1, bayW: 12, floorH: 12, glass: 0 },        // roof
    { bays: 2, floors: 1, bayW: 8, floorH: 10, glass: 0.1 },       // hangar
    { bays: 3, floors: 3, bayW: 3.4, floorH: 3.4, glass: 0.3 },    // concrete panels
    { bays: 2, floors: 1, bayW: 3.0, floorH: 3.0, glass: 0.3 },    // wood cabin
    { bays: 3, floors: 2, bayW: 3.4, floorH: 3.0, glass: 0.4 },    // suburban house, weatherboard
    { bays: 3, floors: 2, bayW: 3.6, floorH: 3.0, glass: 0.4 },    // suburban house, brick
    { bays: 2, floors: 1, bayW: 6.0, floorH: 6.4, glass: 0.05 },   // barn: boards, a big door
    { bays: 2, floors: 2, bayW: 4.5, floorH: 8.0, glass: 0 },      // silo, grain elevator: bare ribbed metal
    { bays: 3, floors: 1, bayW: 4.0, floorH: 5.6, glass: 0.3 },    // strip mall (shop fronts below)
    { bays: 3, floors: 1, bayW: 4.0, floorH: 4.8, glass: 0.5 },    // petrol station shop
    { bays: 2, floors: 1, bayW: 6.0, floorH: 4.6, glass: 0.05 },   // farm shed
    { bays: 3, floors: 3, bayW: 3.4, floorH: 3.3, glass: 0.5 },    // Art Deco: pastel render, bands, ribbon windows
];
export const SHOP_H = 4.6;

export function snapW(style, w) {
    const b = FAC_INFO[style].bayW;
    return Math.max(b, Math.round(w / b) * b);
}
export function snapH(style, h) {
    const f = FAC_INFO[style].floorH;
    return Math.max(f, Math.round(h / f) * f);
}
