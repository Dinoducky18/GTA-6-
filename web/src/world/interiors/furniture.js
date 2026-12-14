// (round 30, details) Furniture built from its real parts instead of a few boxes: chairs with legs, aprons and
// cross-braces and a shaped back; office chairs on a five-star base with castors and a gas lift; bar stools with a
// footrest ring; tables with aprons; sofas and armchairs with separate cushions and feet; beds with a frame, legs, a
// headboard, a mattress, a duvet and pillows; televisions and monitors with thin bezels on stands, with cables; a
// laptop with its hinge and keyboard; fridges with handles and door seals; kitchen units with doors, handles and kick
// plates; wardrobes with handles and a plinth; lamps with a shade and a cord; plants with leaves on stems.
//
// Same form as world/interiors/props.js (front +z, origin on the floor in the middle): parts are boxes
// [w, h, d, x, y, z, colour, hint, [rx, ry, rz]] (y the underside) and cyl are cylinders
// [r, h, colour, x, y, z, side, hint, [rx, ry, rz], rTop, segments] (y the middle). Each kind is still one
// instanced mesh: more triangles a thing, no more draw calls. Mini keeps the old shapes (props.js).

const W = 0xf2efe8, WOOD = 0x8a6238, DWOOD = 0x5a3e26, LWOOD = 0xc9a56c, STEEL = 0x9aa2aa, DARK = 0x23262b, GREY = 0x6d7278, BLACK = 0x141518, CHROME = 0xcfd4d8, RUBBER = 0x1c1d20, SEAL = 0x9a9ea4;
const P = 0xffffff;      // the instance's own colour (with hint 'p')

// four legs at the corners of w x d (inset), height h, square s
const legs = (w, d, h, s, col, inset = 0, hint) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [s, h, s, a * (w / 2 - s / 2 - inset), 0, b * (d / 2 - s / 2 - inset), col, hint]);
// an apron (the rail under a table top or a seat) on four sides
const apron = (w, d, y, h, t, col) => [[w, h, t, 0, y, d / 2 - t / 2, col], [w, h, t, 0, y, -d / 2 + t / 2, col], [t, h, d, w / 2 - t / 2, y, 0, col], [t, h, d, -w / 2 + t / 2, y, 0, col]];
// a five-star base with castors (office chairs)
function starBase(r, y = 0.06) {
    const parts = [], cyl = [];
    for (let k = 0; k < 5; k++) {
        const a = k * Math.PI * 2 / 5, cx = Math.sin(a) * r / 2, cz = Math.cos(a) * r / 2;
        parts.push([0.05, 0.035, r, cx, y, cz, BLACK, 0, [0, a, 0]]);
        cyl.push([0.025, 0.03, RUBBER, Math.sin(a) * r, 0.025, Math.cos(a) * r, true, 0, [0, a + Math.PI / 2, Math.PI / 2], null, 8]);
        parts.push([0.02, 0.03, 0.02, Math.sin(a) * r, 0.04, Math.cos(a) * r, BLACK]);
    }
    cyl.push([0.045, 0.06, BLACK, 0, y + 0.02, 0, false, 0, null, null, 10]);
    return { parts, cyl };
}

const officeBase = starBase(0.3);
export const FURN = {
    // a dining chair: four legs, an apron under the seat, cross-braces low down, a seat pad, a back of two posts and three rails
    chair: { size: [0.46, 0.48, 0.9], sit: 0.46, parts: [
        ...legs(0.44, 0.44, 0.42, 0.035, DWOOD), [0.035, 0.5, 0.035, -0.2025, 0.42, -0.2025, DWOOD, 0, [-0.08, 0, 0]], [0.035, 0.5, 0.035, 0.2025, 0.42, -0.2025, DWOOD, 0, [-0.08, 0, 0]],
        ...apron(0.44, 0.44, 0.33, 0.06, 0.02, DWOOD), [0.4, 0.02, 0.02, 0, 0.12, 0.2, DWOOD], [0.4, 0.02, 0.02, 0, 0.12, -0.2, DWOOD], [0.02, 0.02, 0.4, 0.2, 0.15, 0, DWOOD], [0.02, 0.02, 0.4, -0.2, 0.15, 0, DWOOD],
        [0.42, 0.05, 0.42, 0, 0.39, 0.005, P, 'p'], [0.4, 0.05, 0.02, 0, 0.62, -0.215, DWOOD, 0, [-0.08, 0, 0]], [0.4, 0.08, 0.025, 0, 0.78, -0.228, DWOOD, 0, [-0.08, 0, 0]], [0.4, 0.04, 0.02, 0, 0.5, -0.21, DWOOD, 0, [-0.08, 0, 0]]] },
    // a bar stool: a round seat, a column, a footrest ring, a domed foot
    stool: { size: [0.4, 0.4, 0.75], sit: 0.75, parts: [], cyl: [
        [0.19, 0.06, P, 0, 0.71, 0, false, 'p', null, null, 14], [0.17, 0.02, BLACK, 0, 0.67, 0, false, 0, null, null, 14], [0.025, 0.64, CHROME, 0, 0.35, 0, false, 'm', null, null, 8],
        [0.2, 0.02, CHROME, 0, 0.01, 0, false, 'm', null, 0.15, 14], [0.06, 0.03, CHROME, 0, 0.035, 0, false, 'm', null, null, 10],
        ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => { const a = k * Math.PI / 4; return [0.012, 0.12, CHROME, Math.sin(a) * 0.15, 0.27, Math.cos(a) * 0.15, true, 'm', [0, a + Math.PI / 2, Math.PI / 2], null, 4]; }),
        ...[0, 1, 2, 3].map((k) => { const a = k * Math.PI / 2; return [0.01, 0.15, CHROME, Math.sin(a) * 0.075, 0.27, Math.cos(a) * 0.075, true, 'm', [0, a, Math.PI / 2], null, 4]; })] },
    // an office swivel chair: five-star base with castors, gas lift, seat with a padded cushion, arms, a curved mesh back on a spine
    officechair: { size: [0.55, 0.55, 1.0], sit: 0.48, parts: [
        ...officeBase.parts, [0.48, 0.05, 0.46, 0, 0.4, 0, BLACK], [0.46, 0.06, 0.44, 0, 0.44, 0.01, DARK],
        [0.03, 0.2, 0.03, -0.25, 0.45, 0, BLACK], [0.03, 0.2, 0.03, 0.25, 0.45, 0, BLACK], [0.06, 0.03, 0.24, -0.25, 0.64, 0.02, RUBBER], [0.06, 0.03, 0.24, 0.25, 0.64, 0.02, RUBBER],
        [0.06, 0.25, 0.04, 0, 0.42, -0.25, BLACK, 0, [-0.12, 0, 0]], [0.44, 0.52, 0.035, 0, 0.6, -0.27, 0x2e3238, 0, [-0.1, 0, 0]], [0.46, 0.04, 0.05, 0, 1.11, -0.31, BLACK, 0, [-0.1, 0, 0]], [0.2, 0.04, 0.05, -0.13, 0.62, -0.26, BLACK, 0, [-0.1, 0, 0]]],
        cyl: [...officeBase.cyl, [0.02, 0.32, CHROME, 0, 0.24, 0, false, 'm', null, null, 8]] },
    // a dining table: a top with an edge, an apron, four legs that taper
    table: { size: [1.4, 0.85, 0.76], solid: true, parts: [[1.4, 0.04, 0.85, 0, 0.72, 0, WOOD], [1.42, 0.015, 0.87, 0, 0.705, 0, DWOOD], ...apron(1.3, 0.75, 0.62, 0.08, 0.025, DWOOD), ...legs(1.3, 0.75, 0.7, 0.06, DWOOD)] },
    // a sofa: a plinth on four feet, two seat cushions, two back cushions, rolled arms, two scatter cushions
    sofa: { size: [2.0, 0.9, 0.8], solid: true, parts: [
        ...legs(1.92, 0.84, 0.08, 0.05, DWOOD, 0.04), [2.0, 0.22, 0.88, 0, 0.08, 0, P, 'p'], [0.2, 0.36, 0.88, -0.9, 0.3, 0, P, 'p'], [0.2, 0.36, 0.88, 0.9, 0.3, 0, P, 'p'], [0.22, 0.08, 0.9, -0.9, 0.62, 0, P, 'p'], [0.22, 0.08, 0.9, 0.9, 0.62, 0, P, 'p'],
        [1.6, 0.5, 0.16, 0, 0.3, -0.36, P, 'p'], [0.78, 0.14, 0.66, -0.4, 0.3, 0.07, P, 'p'], [0.78, 0.14, 0.66, 0.4, 0.3, 0.07, P, 'p'],
        [0.78, 0.42, 0.16, -0.4, 0.44, -0.22, P, 'p', [-0.18, 0, 0]], [0.78, 0.42, 0.16, 0.4, 0.44, -0.22, P, 'p', [-0.18, 0, 0]],
        [0.36, 0.34, 0.12, -0.6, 0.46, -0.08, 0xd8cdb4, 0, [-0.3, 0.3, 0.1]], [0.36, 0.34, 0.12, 0.62, 0.46, -0.08, 0x8a4a3a, 0, [-0.3, -0.35, -0.1]]] },
    armchair: { size: [0.9, 0.9, 0.8], solid: true, parts: [
        ...legs(0.84, 0.84, 0.08, 0.05, DWOOD, 0.04), [0.9, 0.22, 0.88, 0, 0.08, 0, P, 'p'], [0.16, 0.36, 0.88, -0.37, 0.3, 0, P, 'p'], [0.16, 0.36, 0.88, 0.37, 0.3, 0, P, 'p'], [0.18, 0.07, 0.9, -0.37, 0.62, 0, P, 'p'], [0.18, 0.07, 0.9, 0.37, 0.62, 0, P, 'p'],
        [0.6, 0.5, 0.16, 0, 0.3, -0.36, P, 'p'], [0.58, 0.14, 0.66, 0, 0.3, 0.07, P, 'p'], [0.56, 0.42, 0.15, 0, 0.44, -0.22, P, 'p', [-0.18, 0, 0]]] },
    // a double bed: frame rails, legs, a padded headboard, a footboard, mattress, duvet turned down, two pillows
    bed: { size: [1.5, 2.05, 0.6], solid: true, parts: [
        ...legs(1.5, 2.05, 0.14, 0.07, DWOOD), [1.5, 0.16, 0.05, 0, 0.12, 1.0, DWOOD], [0.05, 0.16, 2.0, -0.725, 0.12, 0, DWOOD], [0.05, 0.16, 2.0, 0.725, 0.12, 0, DWOOD],
        [1.56, 0.95, 0.08, 0, 0.12, -1.0, DWOOD], [1.4, 0.55, 0.05, 0, 0.42, -0.95, 0xd8cdb4], [1.42, 0.22, 1.94, 0, 0.26, 0.02, W],
        [1.46, 0.06, 1.5, 0, 0.48, 0.26, P, 'p'], [1.46, 0.08, 0.2, 0, 0.47, -0.42, P, 'p', [0.2, 0, 0]], [0.04, 0.22, 1.5, -0.74, 0.3, 0.26, P, 'p'], [0.04, 0.22, 1.5, 0.74, 0.3, 0.26, P, 'p'],
        [0.56, 0.12, 0.36, -0.35, 0.48, -0.74, W, 0, [-0.3, 0, 0]], [0.56, 0.12, 0.36, 0.35, 0.48, -0.74, W, 0, [-0.3, 0, 0]]] },
    single: { size: [0.95, 2.0, 0.55], solid: true, parts: [
        ...legs(0.95, 2.0, 0.14, 0.04, GREY, 0, 'm'), [0.95, 0.04, 2.0, 0, 0.14, 0, GREY, 'm'], [0.95, 0.65, 0.04, 0, 0.12, -0.98, GREY, 'm'], [0.88, 0.2, 1.92, 0, 0.18, 0, W],
        [0.92, 0.05, 1.3, 0, 0.38, 0.3, P, 'p'], [0.04, 0.2, 1.3, -0.46, 0.22, 0.3, P, 'p'], [0.04, 0.2, 1.3, 0.46, 0.22, 0.3, P, 'p'], [0.6, 0.12, 0.34, 0, 0.38, -0.72, W, 0, [-0.25, 0, 0]]] },
    // a TV on a low unit: a slim panel with a thin bezel on a pedestal, the cable down the back, drawers with handles
    tv: { size: [1.4, 0.45, 1.25], solid: true, parts: [
        [1.4, 0.4, 0.44, 0, 0.05, 0, DWOOD], ...legs(1.36, 0.4, 0.05, 0.04, BLACK), [0.66, 0.01, 0.01, -0.34, 0.3, 0.221, LWOOD], [0.66, 0.01, 0.01, 0.34, 0.3, 0.221, LWOOD], [0.12, 0.015, 0.02, -0.34, 0.37, 0.225, CHROME, 'm'], [0.12, 0.015, 0.02, 0.34, 0.37, 0.225, CHROME, 'm'],
        [0.3, 0.015, 0.18, 0, 0.45, 0, BLACK], [0.05, 0.12, 0.03, 0, 0.46, -0.02, BLACK], [1.16, 0.67, 0.035, 0, 0.56, 0, BLACK], [1.13, 0.64, 0.01, 0, 0.575, 0.018, 0x4a78b8, 'e'],
        [0.015, 0.4, 0.015, 0.2, 0.25, -0.05, BLACK], [0.06, 0.02, 0.02, 0.5, 0.46, 0.02, 0x2a2c30]] },
    tvoff: { size: [1.4, 0.45, 1.25], parts: [[1.4, 0.4, 0.44, 0, 0.05, 0, DWOOD], ...legs(1.36, 0.4, 0.05, 0.04, BLACK), [0.3, 0.015, 0.18, 0, 0.45, 0, BLACK], [0.05, 0.12, 0.03, 0, 0.46, -0.02, BLACK], [1.16, 0.67, 0.035, 0, 0.56, 0, BLACK], [1.13, 0.64, 0.01, 0, 0.575, 0.018, 0x0c0e12], [0.015, 0.4, 0.015, 0.2, 0.25, -0.05, BLACK]] },
    // a desk: a top on two leg frames with feet and a modesty panel, a drawer pedestal with handles; a monitor with a thin
    // bezel on an arm and foot, its cable; a keyboard with keys, a mouse on a pad; an open laptop on its hinge
    desk: { size: [1.5, 0.75, 0.75], solid: true, parts: [
        [1.5, 0.03, 0.75, 0, 0.72, 0, LWOOD], [0.05, 0.7, 0.05, -0.7, 0.02, 0.3, GREY, 'm'], [0.05, 0.7, 0.05, -0.7, 0.02, -0.3, GREY, 'm'], [0.05, 0.03, 0.7, -0.7, 0, 0, GREY, 'm'], [0.05, 0.05, 0.6, -0.7, 0.62, 0, GREY, 'm'],
        [1.2, 0.35, 0.02, -0.05, 0.3, -0.3, GREY, 'm'], [0.42, 0.68, 0.6, 0.5, 0.03, 0, W], ...[0, 1, 2].flatMap((k) => [[0.4, 0.005, 0.005, 0.5, 0.25 + k * 0.22, 0.301, GREY], [0.12, 0.015, 0.02, 0.5, 0.18 + k * 0.22, 0.305, CHROME, 'm']]),
        [0.2, 0.012, 0.16, -0.15, 0.75, -0.2, BLACK], [0.04, 0.2, 0.04, -0.15, 0.76, -0.23, BLACK], [0.56, 0.33, 0.02, -0.15, 0.9, -0.2, BLACK], [0.54, 0.31, 0.005, -0.15, 0.91, -0.188, 0x7fb0e0, 'e'],
        [0.012, 0.012, 0.25, -0.15, 0.76, -0.33, BLACK], [0.42, 0.018, 0.14, -0.15, 0.75, 0.1, DARK], ...[0, 1, 2, 3].map((k) => [0.38, 0.005, 0.022, -0.15, 0.768, 0.05 + k * 0.03, 0x4a4e54]),
        [0.22, 0.003, 0.18, 0.22, 0.75, 0.12, 0x2a3a4a], [0.06, 0.025, 0.1, 0.22, 0.753, 0.12, BLACK],
        [0.32, 0.015, 0.22, 0.48, 0.75, 0.05, 0xb8bec4, 'm'], [0.28, 0.003, 0.12, 0.48, 0.765, 0.07, BLACK], [0.32, 0.21, 0.01, 0.48, 0.765, -0.065, 0xb8bec4, 'm', [-0.25, 0, 0]], [0.29, 0.18, 0.003, 0.48, 0.778, -0.058, 0x9fd0ff, 'e', [-0.25, 0, 0]], [0.3, 0.012, 0.012, 0.48, 0.762, -0.065, 0x8a9096]] },
    // a fridge: body on a kick grille, freezer and fridge doors with a seal line between, long handles on stand-offs
    fridge: { size: [0.75, 0.7, 1.85], solid: true, parts: [
        [0.75, 1.77, 0.64, 0, 0.08, -0.02, 0xe4e7ea, 'm'], [0.7, 0.08, 0.6, 0, 0, -0.03, BLACK], ...[0, 1, 2, 3, 4, 5].map((k) => [0.6, 0.008, 0.01, 0, 0.02 + k * 0.01, 0.29, GREY]),
        [0.74, 0.55, 0.04, 0, 1.3, 0.32, 0xe8ebee, 'm'], [0.74, 1.2, 0.04, 0, 0.09, 0.32, 0xe8ebee, 'm'], [0.75, 0.012, 0.045, 0, 1.285, 0.32, SEAL],
        [0.02, 0.32, 0.025, 0.31, 1.42, 0.37, CHROME, 'm'], [0.02, 0.6, 0.025, 0.31, 0.7, 0.37, CHROME, 'm'], ...[1.43, 1.73, 0.72, 1.29].map((y) => [0.02, 0.02, 0.03, 0.31, y, 0.35, CHROME, 'm'])] },
    // a kitchen unit: kick plate, two doors with a gap, bar handles, a worktop with a front edge
    counter: { size: [1.2, 0.6, 0.92], solid: true, parts: [
        [1.16, 0.1, 0.5, 0, 0, -0.02, 0x3a3d40], [1.2, 0.76, 0.56, 0, 0.1, -0.01, W], [0.585, 0.72, 0.02, -0.3, 0.12, 0.28, W], [0.585, 0.72, 0.02, 0.3, 0.12, 0.28, W],
        [0.12, 0.015, 0.02, -0.08, 0.74, 0.3, CHROME, 'm'], [0.12, 0.015, 0.02, 0.08, 0.74, 0.3, CHROME, 'm'], [1.24, 0.04, 0.62, 0, 0.87, 0, GREY], [1.24, 0.02, 0.02, 0, 0.87, 0.31, 0x55595e]] },
    // a wardrobe: plinth, two doors with a gap, handles, a cornice
    wardrobe: { size: [1.2, 0.6, 2.0], solid: true, parts: [
        [1.16, 0.08, 0.56, 0, 0, -0.01, DWOOD], [1.2, 1.86, 0.58, 0, 0.08, -0.01, LWOOD], [0.595, 1.8, 0.02, -0.3, 0.1, 0.29, LWOOD], [0.595, 1.8, 0.02, 0.3, 0.1, 0.29, LWOOD],
        [0.02, 0.3, 0.025, -0.04, 0.9, 0.31, CHROME, 'm'], [0.02, 0.3, 0.025, 0.04, 0.9, 0.31, CHROME, 'm'], [1.24, 0.06, 0.62, 0, 1.94, 0, DWOOD]] },
    // a ceiling lamp: a rose, a cord and a shade with a bulb under it
    lamp: { size: [0.6, 0.6, 0], parts: [[0.12, 0.03, 0.12, 0, -0.03, 0, W], [0.01, 0.45, 0.01, 0, -0.48, 0, BLACK], [0.06, 0.06, 0.06, 0, -0.54, 0, DARK]],
        cyl: [[0.22, 0.18, 0xf2efe8, 0, -0.62, 0, false, 0, null, 0.08, 14], [0.06, 0.04, 0xfff4d6, 0, -0.69, 0, false, 'e', null, null, 10]] },
    // a pot plant: a tapered pot with a rim, soil, a stem and leaves on it
    plant: { size: [0.5, 0.5, 1.3], parts: [
        [0.05, 0.55, 0.05, 0, 0.35, 0, 0x4a3a22], ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => { const a = k * 0.8, y = 0.55 + (k % 4) * 0.15; return [0.08, 0.02, 0.34, Math.sin(a) * 0.12, y, Math.cos(a) * 0.12, k % 2 ? 0x2f6f3a : 0x3c8a48, 0, [0.5, a, 0]]; })],
        cyl: [[0.18, 0.36, 0xa8643c, 0, 0.18, 0, false, 0, null, 0.2, 12], [0.2, 0.04, 0x96582f, 0, 0.36, 0, false, 0, null, null, 12], [0.17, 0.02, 0x3a2a1a, 0, 0.34, 0, false, 0, null, null, 12]] },
};
