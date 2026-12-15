// Round 31 (sbs-r31-optimize): the hardware monitor's desktop half. READ-ONLY, no administrator rights, no driver or
// package installed, no new npm package. It answers ONE question from the game's page ('sbs:hw-read', checked by
// fromApp in main.js) with plain numbers, or null where this PC does not give them out:
//
//   CPU   model, cores, the clock Node reports (os.cpus: on Windows that is the base clock, not the live boost clock, and
//         it is labelled so), the load over the last reading (os.cpus times), the temperature where the system gives it
//         to any program (Linux: /sys/class/thermal; Windows and macOS do not without administrator rights or a driver:
//         null, "not available on this PC")
//   GPU   only through nvidia-smi when it is ALREADY on the PC (it comes with NVIDIA's driver): temperature, current and
//         maximum graphics clock, load. Nothing else is tried: AMD and Intel give these out only through their own
//         tools or drivers (null, "not available on this PC")
//
// nvidia-smi is run directly (no shell), at most once every MIN_GAP ms, with a time limit; if it is not there or fails, it
// is not tried again this session. The answer never carries a path or anything typed by the page.
'use strict';

const os = require('os');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const MIN_GAP = 3000;
let last = null, lastAt = 0, prevTimes = null, smiPath, smiOff = false, busy = null;

function findSmi() {
    if (smiPath !== undefined) return smiPath;
    const tries = process.platform === 'win32'
        ? [path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'nvidia-smi.exe'), path.join(process.env.ProgramFiles || 'C:\\Program Files', 'NVIDIA Corporation', 'NVSMI', 'nvidia-smi.exe')]
        : ['/usr/bin/nvidia-smi', '/usr/local/bin/nvidia-smi'];
    smiPath = tries.find((f) => { try { return fs.statSync(f).isFile(); } catch (e) { return false; } }) || null;
    return smiPath;
}

function cpuLoad() {
    const t = os.cpus().map((c) => c.times);
    let pct = null;
    if (prevTimes && prevTimes.length === t.length) {
        let busyT = 0, all = 0;
        for (let i = 0; i < t.length; i++) {
            const a = prevTimes[i], b = t[i];
            const idle = b.idle - a.idle, tot = (b.user - a.user) + (b.nice - a.nice) + (b.sys - a.sys) + (b.irq - a.irq) + idle;
            busyT += tot - idle; all += tot;
        }
        pct = all > 0 ? Math.round(busyT / all * 100) : null;
    }
    prevTimes = t;
    return pct;
}

function cpuTemp() {
    if (process.platform !== 'linux') return null;
    try {
        let best = null;
        for (const z of fs.readdirSync('/sys/class/thermal')) {
            if (!z.startsWith('thermal_zone')) continue;
            const type = fs.readFileSync(`/sys/class/thermal/${z}/type`, 'utf8').trim();
            if (!/x86_pkg|cpu|soc|k10|coretemp|acpitz/i.test(type)) continue;
            const v = Number(fs.readFileSync(`/sys/class/thermal/${z}/temp`, 'utf8')) / 1000;
            if (Number.isFinite(v) && v > 0 && v < 130 && (best === null || v > best)) best = v;
        }
        return best === null ? null : Math.round(best);
    } catch (e) { return null; }
}

function gpuSmi() {
    const smi = smiOff ? null : findSmi();
    if (!smi) return Promise.resolve(null);
    return new Promise((resolve) => {
        execFile(smi, ['--query-gpu=name,temperature.gpu,clocks.sm,clocks.max.sm,utilization.gpu', '--format=csv,noheader,nounits'], { timeout: 1500, windowsHide: true, shell: false }, (err, out) => {
            if (err || !out) { smiOff = true; resolve(null); return; }
            const f = String(out).split('\n')[0].split(',').map((s) => s.trim());
            const num = (s) => { const v = Number(s); return Number.isFinite(v) ? v : null; };
            resolve({ name: String(f[0] || '').slice(0, 80), tempC: num(f[1]), clockMHz: num(f[2]), maxClockMHz: num(f[3]), loadPct: num(f[4]), source: 'nvidia-smi' });
        });
    });
}

async function read() {
    const now = Date.now();
    if (last && now - lastAt < MIN_GAP) return last;
    if (busy) return busy;
    busy = (async () => {
        const c = os.cpus();
        const gpu = await gpuSmi();
        last = {
            at: now, platform: process.platform,
            cpu: { model: String((c[0] && c[0].model) || '').trim().slice(0, 80), cores: c.length, reportedMHz: c[0] && c[0].speed > 0 ? c[0].speed : null, mhzIsBase: process.platform === 'win32', loadPct: cpuLoad(), tempC: cpuTemp() },
            gpu,
        };
        lastAt = now; busy = null;
        return last;
    })();
    return busy;
}

function install(ipcMain, fromApp) {
    ipcMain.handle('sbs:hw-read', async (event) => (fromApp(event) ? read() : null));
}

module.exports = { install, read };
