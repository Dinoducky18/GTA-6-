// Round 31: the hardware monitor's rule (core/hwmon.js) and the desktop half (desktop/hwmon.js), without a browser.
//   node web/test/hwmon.test.mjs
import { createRequire } from 'node:module';
import { HwMonitor, HW } from '../src/core/hwmon.js';

const require = createRequire(import.meta.url);
let fails = 0;
const ok = (c, name, detail) => { console.log(`  ${c ? 'ok  ' : 'FAIL'} ${name}${detail !== undefined ? ': ' + detail : ''}`); if (!c) fails++; };

console.log('[hwmon] 1. a browser: nothing to read, says so');
{
    const M = new HwMonitor(null);
    await M.poll();
    ok(/not available in a browser/.test(M.line()) && !/°C/.test(M.line()), 'no made-up numbers', M.line());
}
console.log('[hwmon] 2. the Windows app with an NVIDIA chip: real numbers, the base clock labelled, no CPU temperature');
{
    const M = new HwMonitor(async () => ({ cpu: { loadPct: 40, tempC: null, reportedMHz: 2400, mhzIsBase: true }, gpu: { tempC: 71, clockMHz: 1800, maxClockMHz: 2100, loadPct: 88 } }));
    await M.poll();
    const L = M.line();
    ok(/GPU 71 °C, 1800 of 2100 MHz, 88%/.test(L), 'the GPU\'s numbers', L);
    ok(/temperature not available on this PC/.test(L) && /base clock/.test(L), 'the CPU: temperature "not available", the clock said to be the base clock');
    ok(!M.hot, 'at 71 °C: not hot');
}
console.log('[hwmon] 3. hot');
{
    const M = new HwMonitor(async () => ({ cpu: { tempC: null }, gpu: { tempC: 88 } }));
    ok(await M.poll() && /88 °C/.test(M.why), 'the GPU at 88 °C: hot', M.why);
}
console.log('[hwmon] 4. slowing down inferred from the frame times');
{
    const M = new HwMonitor(null);
    const minute = (ms) => { for (let i = 0; i < 60 * 30; i++) M.frame(1 / 30, ms, 'k'); };
    minute(10); minute(10); minute(10.5);
    ok(!M.throttle, 'steady frames: no');
    minute(14); ok(!M.throttle, 'one dearer minute: not yet');
    minute(14);
    await M.poll();
    ok(M.throttle && M.hot && /inferred/.test(M.why), 'two minutes 40 % dearer with the same settings: inferred, and hot', M.why);
    M.frame(1 / 30, 14, 'other settings');
    ok(!M.throttle, 'the settings changed: the comparison starts again');
}
console.log('[hwmon] 5. the desktop half, on this machine');
{
    const H = require('../../desktop/hwmon.js');
    const r = await H.read();
    ok(r && r.cpu && r.cpu.cores > 0, 'reads the CPU', JSON.stringify(r.cpu));
    ok(r.gpu === null || (r.gpu.source === 'nvidia-smi'), 'the GPU only through nvidia-smi, or null', JSON.stringify(r.gpu));
    ok(r.cpu.tempC === null || (r.cpu.tempC > 0 && r.cpu.tempC < 130), 'a CPU temperature only if real', r.cpu.tempC);
    const r2 = await H.read();
    ok(r2 === r, 'asked again within 3 s: the same answer (no new process)');
}
console.log(fails ? `[hwmon] FAILED: ${fails}` : '[hwmon] all checks passed');
process.exit(fails ? 1 : 0);
