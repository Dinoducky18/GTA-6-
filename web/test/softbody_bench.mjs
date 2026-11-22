// How much the soft-body solver costs.   node web/test/softbody_bench.mjs
//
// Prints microseconds per sub-step for one vehicle of each type (driving, and during a
// crash), where the time goes, and how many vehicles fit into a 22 ms frame (45 fps) at
// the 1920 Hz sub-step rate if the solver has a core to itself. Times are CPU time of
// this process (the build machine is shared), with wall time beside them.

import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (f) => pathToFileURL(path.resolve(here, '..', 'src', 'physics', f)).href;
const { SOFT } = await import(src('softbody.js'));
const { SOFTVEHICLE: V } = await import(src('softbody_vehicle.js'));

const cpu = () => { const u = process.cpuUsage(); return u.user + u.system; };
const RATE = 1920, FRAME = 0.022;
const subPerFrame = RATE * FRAME;
const wallEnv = {
    height: () => 0,
    statics: (x, z, r, out) => { out[0] = SOFT.S_BOX; out[1] = 0; out[2] = 62; out[3] = 30; out[4] = 2; out[5] = 1; out[6] = 0; out[7] = -1; out[8] = 10; return 1; },
};

function measure(fn, substeps) {
    const c0 = cpu(), t0 = performance.now();
    fn();
    return { cpu: (cpu() - c0) / substeps, wall: (performance.now() - t0) * 1000 / substeps };
}

console.log(`machine: ${os.cpus().length} x ${os.cpus()[0].model.trim()}, load average ${os.loadavg().map((x) => x.toFixed(1)).join(' ')}, node ${process.version}`);
console.log(`sub-step ${RATE} Hz (16 per 120 Hz tick); a 22 ms frame is ${subPerFrame.toFixed(1)} sub-steps\n`);
{   // let the engine compile the hot loops before anything is timed
    const w = new SOFT.SoftWorld({ substeps: 16, env: wallEnv });
    const v = new V.SoftVehicle(w, V.vehicleParams('hatch'));
    v.setPose(0, v.template.originY, 55, 0, 0, 0, 1, 0, 0, 14, 0, 0, 0);
    for (let i = 0; i < 600; i++) w.tick();
}
console.log('type      nodes  beams   driving us/sub-step (wall)   crash us/sub-step   vehicles per 22 ms frame (one core)');
const results = {};
for (const pass of [0, 1]) for (const type of Object.keys(V.TYPES)) {      // the first pass only warms the compiler up
    const w = new SOFT.SoftWorld({ substeps: 16, env: wallEnv });
    const v = new V.SoftVehicle(w, V.vehicleParams(type));
    v.place(0, 0, 0, 0);
    v.controls.throttle = 1;
    for (let i = 0; i < 240; i++) w.tick();                      // warm up (and get moving)
    let best = { cpu: 1e9, wall: 1e9 };
    for (let r = 0; r < 4; r++) { const m = measure(() => { for (let i = 0; i < 120; i++) w.tick(); }, 120 * 16); if (m.cpu < best.cpu) best = m; }
    // a crash: into the wall at whatever speed it has
    v.setPose(0, v.template.originY, 60 - v.meta.stZ[v.meta.dims[2] - 1] - 0.3, 0, 0, 0, 1, 0, 0, 16, 0, 0, 0);
    const cr = measure(() => { for (let i = 0; i < 60; i++) w.tick(); }, 60 * 16);
    results[type] = best.cpu;
    if (pass === 1) console.log(`${type.padEnd(8)} ${String(v.body.n).padStart(6)} ${String(v.body.nb).padStart(6)}   ${best.cpu.toFixed(1).padStart(8)} (${best.wall.toFixed(1)})              ${cr.cpu.toFixed(1).padStart(8)}            ${(FRAME * 1e6 / (subPerFrame * best.cpu)).toFixed(1).padStart(6)}`);
}

// where the time goes, for the sedan
{
    const w = new SOFT.SoftWorld({ substeps: 16, env: { height: () => 0 } });
    const v = new V.SoftVehicle(w, V.vehicleParams('sedan'));
    v.place(0, 0, 0, 0);
    v.controls.throttle = 0.5;
    for (let i = 0; i < 480; i++) w.tick();
    const b = v.body, N = 6000;
    const beams = measure(() => { for (let i = 0; i < N; i++) b.beamForces(); }, N);
    const veh = measure(() => { for (let i = 0; i < N; i++) v.forces(w.h); }, N);
    const rest = measure(() => { for (let i = 0; i < N; i++) { b.integrateVel(0, 0); b.collideGround(); b.collideStatics(); b.integratePos(0); } }, N);
    const tick = measure(() => { for (let i = 0; i < 2000; i++) { b.computeAABB(); v.preTick(1 / 120); v.postTick(1 / 120); } }, 2000 * 16);
    console.log(`\nsedan, per sub-step: beams ${beams.cpu.toFixed(1)} us (${(beams.cpu * 1000 / b.nb).toFixed(1)} ns per beam), wheels and drivetrain ${veh.cpu.toFixed(1)} us, integration and ground contact ${rest.cpu.toFixed(1)} us, per-tick work (frame, outputs, aerodynamics) ${tick.cpu.toFixed(1)} us`);
}

// several at once, two of them colliding
{
    console.log('\nseveral sedans in one world (two of them in a nose-to-tail collision):');
    for (const n of [1, 2, 4, 6, 10]) {
        const w = new SOFT.SoftWorld({ substeps: 16, env: { height: () => 0 } });
        const vs = [];
        for (let i = 0; i < n; i++) { const v = new V.SoftVehicle(w, V.vehicleParams('sedan')); v.place(i * 3, 0, 0, 0); v.controls.throttle = 0.6; vs.push(v); }
        if (n > 1) vs[1].setPose(0, vs[1].template.originY, -8, 0, 0, 0, 1, 0, 0, 12, 0, 0, 0);
        for (let i = 0; i < 60; i++) w.tick();
        const m = measure(() => { for (let i = 0; i < 120; i++) w.tick(); }, 120 * 16);
        const frame = m.cpu * subPerFrame / 1000;
        console.log(`  ${String(n).padStart(2)} vehicles: ${m.cpu.toFixed(1).padStart(6)} us per sub-step, ${frame.toFixed(1).padStart(5)} ms of solver per 22 ms frame (${(frame / 22 * 100).toFixed(0)} % of one core)`);
    }
}
const mean = Object.values(results).reduce((a, b) => a + b, 0) / Object.keys(results).length;
console.log(`\nmean over the types: ${mean.toFixed(1)} us per sub-step per vehicle -> ${(FRAME * 1e6 / (subPerFrame * mean)).toFixed(1)} vehicles would fill a whole core at 45 fps on this machine`);
