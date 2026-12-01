// Round 18: the owner's budget for the soft-body crash cars, at most 100 nodes and 600 beams
// a vehicle (it was 126-192 nodes and 1,047-1,371 beams), and the crash still deforms: every
// game car kind into a wall at 50 km/h dents its front (more than 10 cm), keeps its cabin
// (less than a quarter of the front, for the cars with a bonnet: on a pickup, van, truck or bus the cab
// is at the front), and a crash at 25 km/h dents less than one at 50.
//   node web/test/softbody_budget.test.mjs
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (f) => pathToFileURL(path.resolve(here, '..', 'src', 'physics', f)).href;
const { SOFT } = await import(src('softbody.js'));
const { SOFTVEHICLE: V } = await import(src('softbody_vehicle.js'));
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.log('  FAIL', msg); } };
const wall = { height: () => 0, statics: (x, z, r, out) => { out[0] = SOFT.S_BOX; out[1] = 0; out[2] = 22; out[3] = 20; out[4] = 2; out[5] = 1; out[6] = 0; out[7] = -1; out[8] = 10; return 1; } };
function crash(type, kmh) {
    const w = new SOFT.SoftWorld({ substeps: 16, env: wall });
    const v = new V.SoftVehicle(w, V.vehicleParams(type));
    const m = v.meta, NZ = m.dims[2];
    v.setPose(0, v.template.originY, 20 - m.stZ[NZ - 1] - 0.5, 0, 0, 0, 1, 0, 0, kmh / 3.6, 0, 0, 0);
    for (let i = 0; i < 180; i++) w.tick();
    const cl = v.cageLocal, cr = v.cageRest;
    let front = 0;
    for (let j = 0; j < V.NY; j++) for (let i = 0; i < V.NX; i++) { const n = (i + V.NX * (j + V.NY * (NZ - 1))) * 3; front += (cr[n + 2] - cl[n + 2]) / (V.NX * V.NY); }
    return { front, cabin: v.damageReport().deform.cabin };
}
console.log('type      nodes  beams  lattice   25 km/h front   50 km/h front / cabin');
const kinds = [...new Set(Object.values(V.KIND_TYPE)), 'truck', 'bus'];
for (const type of Object.keys(V.TYPES)) {
    const { body, meta } = V.buildVehicle(V.vehicleParams(type), 1 / 1920);
    check(body.n <= 100, `${type}: ${body.n} nodes (at most 100)`);
    check(body.nb <= 600, `${type}: ${body.nb} beams (at most 600)`);
    let line = `${type.padEnd(8)} ${String(body.n).padStart(6)} ${String(body.nb).padStart(6)}  ${meta.dims.join('x').padEnd(8)}`;
    if (kinds.includes(type)) {
        const a = crash(type, 25), b = crash(type, 50);
        line += `  ${(a.front * 100).toFixed(1).padStart(8)} cm   ${(b.front * 100).toFixed(1).padStart(8)} cm / ${(b.cabin * 100).toFixed(1)} cm`;
        check(b.front > 0.1, `${type}: 50 km/h dents the front only ${(b.front * 100).toFixed(1)} cm`);
        if (['sedan', 'hatch', 'suv', 'sports'].includes(type)) check(b.cabin < 0.25 * b.front + 0.02, `${type}: the cabin moved ${(b.cabin * 100).toFixed(1)} cm`);
        check(a.front < b.front, `${type}: 25 km/h dents as much as 50 km/h`);
    }
    console.log(line);
}
if (fails) { console.log(`softbody budget: ${fails} FAILED`); process.exit(1); }
console.log('softbody budget: all passed');
