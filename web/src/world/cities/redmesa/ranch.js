// Red Mesa's own landmark builder (round 31, Content pack), in the style of ../regions/builders.js: a ranch windmill
// whose every piece touches the next (the shared `windmill` hangs its blades and tail vane in the air beside the hub,
// which the clean-up sweep counts as floating). A lattice tower, a head on top, a shaft to a solid wheel of slats in
// front, a boom and a tail vane behind, a round stock tank and a trough at its foot.
import { tools } from '../seattle/kit.js';

const STEEL = 0x7a8088, WHEEL = 0xe8e4d8, VANE = 0xb83224, TANK = 0x8a9098, TROUGH = 0x6a6e72;

export const RANCH_BUILDERS = {
    ranchmill(ctx) {
        const T = tools(ctx), y = T.Y;
        // the tower: four legs to the top, braced every three metres, the head sitting on them
        for (const [a, b] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) T.pbox(a, y, b, 0.2, 12.1, 0.2, STEEL, { collide: a < 0 && b < 0 });
        for (let k = 1; k < 4; k++) T.pbox(0, y + k * 3, 0, 3.4, 0.12, 3.4, STEEL);
        T.pbox(0, y + 12, 0, 3.4, 0.14, 3.4, STEEL);
        const yc = y + 13.2;
        T.pbox(0, y + 12.1, 0, 0.8, 1.5, 1.6, STEEL);
        // the shaft forward to the wheel; the wheel a disc of horizontal slats, each touching the one below
        T.pbox(0, yc - 0.12, 0.6, 0.24, 0.24, 0.6, STEEL);
        const R = 1.9, rows = 10, step = 2 * R / rows;
        for (let k = 0; k < rows; k++) {
            const v = -R + (k + 0.5) * step, w = 2 * Math.sqrt(Math.max(0.05, R * R - v * v));
            T.pbox(0, yc - R + k * step, 0.92, w, step + 0.02, 0.08, WHEEL);
        }
        // the boom back to the tail vane
        T.pbox(0, yc - 0.06, -1.7, 0.12, 0.12, 2.0, STEEL);
        T.pbox(0, yc - 0.6, -3.1, 0.08, 1.2, 1.0, VANE);
        // the stock tank and its trough
        T.cyl(5, y, 0, 2.4, 1.4, TANK, { collide: true });
        T.pbox(5, y, 3.2, 3, 0.6, 0.9, TROUGH, { collide: true });
    },
};
