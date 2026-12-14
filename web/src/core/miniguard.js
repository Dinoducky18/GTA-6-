// Round 26 (Mini, Modern look): the frame guard. The promise: the slowest frames stay at 27 a second or better (a
// frame longer than 37 ms is "late") by lowering the picture before the frame rate falls. It does not add a third
// governor: it sets the two the game already has to the Mini edition's own rule and watches them.
//
//   1. dynamic resolution (core/dynres.js), level 'mini26': the drawn share of the picture goes down at once when frames
//      are late, to half the picture at the lowest, and comes back up slowly when there is room;
//   2. the gentle frame floor (core/floor.js): when the picture is at its smallest and frames are still late, it takes
//      the graphics steps in order (post effects and reflections, trees and props, draw distance, sun shadows, plainer
//      walls, then the picture to 45 % and 40 %) and, when the main thread is the cause, fewer people and cars, slower
//      world building, half-rate simulations;
//   3. both count a frame as late from 37 ms (1000 / 27) instead of the usual target plus half a refresh (41.7 ms);
//   4. a first start on a software renderer or a weak chip (core/device.js class) starts lower (the dynamic scale at 75 %
//      of the 720p picture, round 29) so that the first minute is not the one that teaches the guard;
//   5. the first play session decides the detailed surfaces (core/mini26.js MINI_SURF): after 25 s of play at the full
//      picture with no step taken, frames with room for about 60 % more drawing (the slowest 1 % under 22 ms) turn them on
//      from the next start; otherwise they stay off. Remembered; Settings, "Surface detail" overrides it.
//   6. if every step is taken and the slowest 1 % of frames is still under 27 a second for 30 s: on the first start (no look
//      chosen yet) the Classic look is chosen for the next start and remembered (the first start's automatic pick); if the
//      player chose Modern by hand, they are only told that Classic is the lighter way to play on this machine.
//
// game.miniGuard.state() is what the tests read; hold(0) holds the full picture (for pictures), release() lets go.

import { MINI_LOOK, MINI_LOOK_CHOSEN, setMiniLook, MINI_SURF, setMiniSurf } from './mini26.js';
import { softwareRenderer } from './settings.js';

export const FLOOR_FPS_MINI = 27;
export const LATE_MS = 1000 / FLOOR_FPS_MINI;

export function installMiniGuard(game) {
    const ring = new Float32Array(600);
    let at = 0, n = 0, badT = 0, told = false, held = false;
    const sorted = new Float32Array(600);
    const low1 = () => {
        if (n < 60) return 0;
        sorted.set(ring.subarray(0, n)); const a = sorted.subarray(0, n); a.sort();
        const k = Math.max(1, Math.round(n * 0.01)); let s = 0; for (let i = n - k; i < n; i++) s += a[i];
        return s / k;
    };
    const g = {
        perfName: 'mini guard',
        late: LATE_MS,
        started: false,
        state() {
            const d = game.dynRes, F = game.tuner && game.tuner.floor;
            const l = low1();
            return { look: MINI_LOOK, scale: d ? +d.scale.toFixed(3) : 1, dyn: d ? d.on : false, floor: F ? F.level : 0, taken: F ? F.taken.slice() : [], exhausted: F ? !!F.exhausted : false,
                low1ms: +l.toFixed(1), low1fps: l > 0 ? +(1000 / l).toFixed(1) : 0, held, told, autoClassic: !!this.autoClassic };
        },
        hold() {
            held = true;
            const d = game.dynRes; if (d) { d._heldMode = true; d.configure('off', 'mini26', 30); }
            const F = game.tuner && game.tuner.floor; if (F) { F.configure('off', 30); if (game.tuner) game.applyFloor(F.knobs, 0); }
        },
        release() { held = false; const F = game.tuner && game.tuner.floor; if (F) { F.configure('gentle', 30); F.lateCap = LATE_MS; } },
        update(dt) {
            const F = game.tuner && game.tuner.floor, d = game.dynRes;
            if (!this.started) {
                this.started = true;
                if (F) { F.lateCap = LATE_MS; F.configure(held ? 'off' : 'gentle', 30); }
                // first start on a slow chip: begin lower
                const s = game.settings;
                if (!s.mini26Start) {
                    s.mini26Start = 1;
                    const dev = s.device || {};
                    if (softwareRenderer() || dev.kind === 'software' || (dev.tier !== undefined && dev.tier <= 0)) {
                        // (round 29: the dynamic scale starts at 75 % of the 720p picture and climbs back when there is room; the setting
                        // itself stays whole, so the picture is not held at the lower size for the whole first session as it was)
                        this._weak = true;
                    }
                }
            }
            if (d) d.lateCap = LATE_MS;
            if (this._weak && d && d.on && !held) { this._weak = false; d.set(Math.max(d.min, 0.75), 'weak chip start'); }
            if (held || game.state !== 'playing') return;
            const ms = dt * 1000;
            if (ms > 0 && ms < 2000) { ring[at] = ms; at = (at + 1) % ring.length; if (n < ring.length) n++; }
            // the detailed surfaces, decided once by the first play session
            if (!MINI_SURF && !this._surfDone && d && F) {
                const full = d.scale >= 0.99 && F.level === 0;
                this._surfT = full ? (this._surfT || 0) + dt : 0;
                if (this._surfT > 25 && n >= 300) {
                    this._surfDone = true;
                    const room = low1() < 22;
                    setMiniSurf(room ? 'on' : 'off');
                    game.settings.miniSurf = 'auto';
                    if (room && game.ui) game.ui.message('This computer has room for more detail: detailed surfaces from the next start.', 6);
                } else if (!full && (this._lowT = (this._lowT || 0) + dt) > 60) { this._surfDone = true; setMiniSurf('off'); }
            }
            const ws = game.settings.miniSurf;
            if ((ws === 'on' || ws === 'off') && ws !== this._seenSurf) { if (this._seenSurf !== undefined) { setMiniSurf(ws); if (game.ui) game.ui.message(`Surface detail ${ws === 'on' ? 'On' : 'Off'} from the next start (reload the page).`, 5); } this._seenSurf = ws; }
            // the Classic look offered once, when nothing is left to give
            if (!told && F && F.exhausted && ((this._lowT2 = (this._lowT2 || 0) + dt) >= 0.5)) {
                // (round 29: looked at twice a second, not every frame: it sorts the last 600 frames)
                const l = low1(), step = this._lowT2; this._lowT2 = 0;
                badT = l > LATE_MS ? badT + step : 0;
                if (badT > 30) {
                    told = true;
                    // (the first start's pick, once: a look never chosen before goes to Classic from the next start; a look the
                    // player chose by hand is only advised, never changed)
                    if (!MINI_LOOK_CHOSEN) { setMiniLook('classic'); game.settings.miniLook = 'classic'; this._seen = 'classic'; this.autoClassic = true; }
                    if (game.ui) game.ui.message(this.autoClassic ? 'This computer cannot hold 27 frames a second with the Modern look: the Classic look from the next start (Settings, Picture, "Mini look" to change it back).' : 'This computer cannot hold 27 frames a second with the Modern look. Settings, Picture, "Mini look": Classic is the lightest way to play.', 8);
                }
            }
            // Settings, "Mini look": a change is stored for the next start
            const want = game.settings.miniLook;
            if ((want === 'classic' || want === 'modern') && want !== this._seen) {
                if (this._seen !== undefined && want !== MINI_LOOK) { setMiniLook(want); if (game.ui) game.ui.message(`Mini look: ${want === 'classic' ? 'Classic' : 'Modern'} from the next start (reload the page).`, 5); }
                this._seen = want;
            }
        },
    };
    if (game.settings.miniLook !== 'classic' && game.settings.miniLook !== 'modern') game.settings.miniLook = MINI_LOOK;
    if (!['auto', 'on', 'off'].includes(game.settings.miniSurf)) game.settings.miniSurf = 'auto';
    game.miniGuard = g;
    game.systems.push(g);
    if (game.ui && game.ui.addSettings) game.ui.addSettings(({ row, select }) => {
        row('Mini look', select('miniLook', ['modern', 'classic'], ['Modern: painted textures, shadows, bloom, night lights (held at 27 a second)', 'Classic: the lightest look of earlier versions (fixed midday)']),
            'Applies from the next start. Modern lowers the picture by itself to stay at 27 frames a second or better.');
        row('Surface detail', select('miniSurf', ['auto', 'on', 'off'], ['Automatic: chosen by the first minute of play', 'On: painted relief and shine on roads, walls and ground', 'Off: the plain painted surfaces (faster)']),
            'Modern look only. Applies from the next start. On costs about 60 % more drawing time.');
    });
    return g;
}
