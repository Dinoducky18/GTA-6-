// Round 31 (sbs-r31-optimize): the hardware monitor, the game's half (the desktop app's half: desktop/hwmon.js).
//
// What it can know, honestly:
//   desktop app   what the PC gives any program without administrator rights: the CPU's load and the clock the system
//                 reports (on Windows its BASE clock, not the live boost clock), the CPU's temperature on Linux only, and
//                 the GPU's temperature, clock and load only through nvidia-smi when NVIDIA's driver put it there.
//   browser       nothing at all (no web page may read temperatures or clocks): every reading says "not available".
// What it works out by itself, everywhere: THROTTLING INFERRED from the frames. The main thread's time per frame (core/
// perf.js) at the same settings, over the last minute against the best minute since the settings last changed: when the
// same work takes THROTTLE_RISE more for two minutes running, the machine has most likely slowed itself down (heat or
// battery). Labelled "inferred", never shown as a temperature.
//
// What it does with it (Settings, "Ease off when hot", on by default): when hot (GPU at HOT_GPU degrees or more, CPU at
// HOT_CPU or more, or throttling inferred) the dynamic resolution's ceiling is lowered to EASE_SCALE for EASE_S seconds
// (core/dynres.js ceiling: the same mechanism it uses itself), so the chip does less while it is hot; it goes back by
// itself. Nothing else is changed. If dynamic resolution is off in the settings, nothing is eased and the overlay says so.
//
// The overlay (Settings, "Hardware monitor"): one small line in a corner, every POLL seconds.
// No browser needed for the rule (HwMonitor): web/test/hwmon.test.mjs.

export const HW = { POLL: 5, HOT_GPU: 85, HOT_CPU: 92, THROTTLE_RISE: 0.3, WINDOW: 60, EASE_SCALE: 0.8, EASE_S: 60 };

export class HwMonitor {
    constructor(read = null) {
        this.read = read;                  // async () => reading from the desktop app, or null (a browser)
        this.last = null;
        this.t = 0; this.pollT = 0;
        this.mins = [];                     // per minute: the median main-thread ms of its frames
        this.cur = []; this.curT = 0;
        this.best = 0; this.risen = 0;
        this.throttle = false; this.hot = false; this.why = '';
        this.eases = 0; this.easedUntil = 0;
        this.settingsKey = '';
    }

    // every frame: dt (s), the main thread's ms of this frame, a key of the settings (a change starts the comparison again)
    frame(dt, cpuMs, key) {
        this.t += dt;
        if (key !== this.settingsKey) { this.settingsKey = key; this.mins.length = 0; this.cur.length = 0; this.curT = 0; this.best = 0; this.risen = 0; this.throttle = false; }
        if (cpuMs > 0 && cpuMs < 500) this.cur.push(cpuMs);
        this.curT += dt;
        if (this.curT >= HW.WINDOW - 1e-6 && this.cur.length > 30) {
            const a = this.cur.slice().sort((x, y) => x - y), med = a[a.length >> 1];
            this.mins.push(med); if (this.mins.length > 10) this.mins.shift();
            this.cur.length = 0; this.curT = 0;
            if (!this.best || med < this.best) this.best = med;
            // (two minutes running with the same work dearer than the best minute: slowed down)
            this.risen = med > this.best * (1 + HW.THROTTLE_RISE) ? this.risen + 1 : 0;
            this.throttle = this.risen >= 2;
        }
    }

    // a reading from the app (or null): updates `hot` and its reason
    take(r) {
        this.last = r || null;
        const gpuT = r && r.gpu ? r.gpu.tempC : null, cpuT = r && r.cpu ? r.cpu.tempC : null;
        const why = [];
        if (gpuT !== null && gpuT !== undefined && gpuT >= HW.HOT_GPU) why.push(`graphics chip ${gpuT} °C`);
        if (cpuT !== null && cpuT !== undefined && cpuT >= HW.HOT_CPU) why.push(`processor ${cpuT} °C`);
        if (this.throttle) why.push('slowing down (inferred from the frame times)');
        this.hot = why.length > 0; this.why = why.join(', ');
        return this.hot;
    }

    async poll() { let r = null; try { r = this.read ? await this.read() : null; } catch (e) { r = null; } return this.take(r); }

    // the overlay's line: real numbers where there are some, "not available" where there are none
    line() {
        const r = this.last, na = 'not available on this PC';
        const cpu = r && r.cpu ? `CPU ${r.cpu.loadPct !== null && r.cpu.loadPct !== undefined ? r.cpu.loadPct + '%' : '-'}, ${r.cpu.tempC !== null && r.cpu.tempC !== undefined ? r.cpu.tempC + ' °C' : 'temperature ' + na}, ${r.cpu.reportedMHz ? r.cpu.reportedMHz + ' MHz' + (r.cpu.mhzIsBase ? ' (base clock; the live boost clock is ' + na + ')' : '') : 'clock ' + na}` : `CPU: ${this.read ? na : 'not available in a browser'}`;
        const gpu = r && r.gpu ? `GPU ${r.gpu.tempC ?? '-'} °C, ${r.gpu.clockMHz ?? '-'} of ${r.gpu.maxClockMHz ?? '-'} MHz, ${r.gpu.loadPct ?? '-'}%` : `GPU: ${this.read ? na : 'not available in a browser'}`;
        const inf = this.throttle ? 'slowing down: inferred from the frame times' : this.mins.length >= 2 ? 'no slowing down seen' : 'watching the frame times';
        return `${cpu} | ${gpu} | ${inf}${this.hot ? ` | HOT: ${this.why}` : ''}`;
    }
}

// Into the game (game.js): the setting rows, the overlay, the poll, the easing.
export function installHwMonitor(game) {
    const bridge = typeof window !== 'undefined' && window.sbsDesktop && window.sbsDesktop.hw;
    const M = new HwMonitor(bridge && bridge.read ? () => bridge.read() : null);
    game.hwmon = M;
    const s = game.settings;
    if (s.hwOverlay === undefined) s.hwOverlay = false;
    if (s.hwEase === undefined) s.hwEase = true;
    if (game.ui && game.ui.addSettings) game.ui.addSettings(({ row, toggle }) => {
        row('Hardware monitor', toggle('hwOverlay'), 'A line in the corner with the processor\'s and the graphics chip\'s load, temperature and clock, where this PC gives them out (the Windows app: the GPU only with an NVIDIA driver; the CPU temperature and live boost clock are not given out by Windows without administrator rights; a browser gives none). Slowing down from heat is also worked out from the frame times, and labelled "inferred".');
        row('Ease off when hot', toggle('hwEase'), 'When the graphics chip or the processor is hot, or the game sees the PC slowing itself down, the picture is drawn a little smaller for a minute (with dynamic resolution on) so that the PC can cool down.');
    });
    let el = null;
    const show = () => {
        if (typeof document === 'undefined') return;
        if (!el) { el = document.createElement('div'); el.id = 'hwoverlay'; el.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:50;font:11px/1.3 system-ui,sans-serif;color:#fff;background:rgba(5,26,83,.72);padding:3px 7px;border-radius:4px;pointer-events:none;max-width:70vw'; document.body.appendChild(el); }
        el.textContent = M.line() + (M.eases ? ` | eased ${M.eases}x` : '');
        el.style.display = '';
    };
    game.systems.push({ perfName: 'hardware monitor', update: (dt) => {
        const cpu = game.lastScript || 0;
        M.frame(dt, cpu, `${s.quality}|${game.floorLevel | 0}|${s.resScale}|${s.drawDistance}`);
        M.pollT += dt;
        if (M.pollT < HW.POLL) return;
        M.pollT = 0;
        const want = s.hwOverlay || s.hwEase;
        if (!want) { if (el) el.style.display = 'none'; return; }
        M.poll().then((hot) => {
            if (s.hwOverlay) show(); else if (el) el.style.display = 'none';
            const D = game.dynRes;
            if (!hot || !s.hwEase || !D || M.t < M.easedUntil) return;
            if (!(D.on || D.armed)) { M.noEase = 'dynamic resolution is off in the settings'; return; }
            D.on = true;
            D.ceiling = Math.min(D.ceiling, HW.EASE_SCALE); D.ceilUntil = D.t + HW.EASE_S;
            if (D.scale > HW.EASE_SCALE) D.set(HW.EASE_SCALE, 'hot');
            M.eases++; M.easedUntil = M.t + HW.EASE_S;
            if (game.watchdog) game.watchdog.note('hw', `Hardware: hot (${M.why}); the picture drawn smaller for a minute`, 0, 0, false);
        });
    } });
    return M;
}
