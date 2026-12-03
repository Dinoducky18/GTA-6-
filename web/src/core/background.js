// Round 20 (drive): the game in the background. A window that is hidden (another tab, minimised), or that is
// on screen but not the one the player is using, must not eat the processor and the memory:
//
//   state        when                                  what the game does
//   'active'     the window has the keyboard           everything
//   'unfocused'  on screen, another window in use      (Settings > Game > In the background: "Pause", the default) the game
//                                                      is paused and a frame is made at most five times a second; nothing
//                                                      is streamed, the soft bodies get no ticks, the sound's effects stop
//                                                      ("Keep running": as when active)
//   'hidden'     not on screen at all                  paused whatever the setting (a browser gives a hidden page no frames
//                                                      anyway; the desktop app does the same from this round on): no frame
//                                                      is made at all, the game's sound thread is suspended (a music link
//                                                      plays on if "Music in the background" is on), and after
//                                                      RELEASE_S seconds what can be made
//                                                      again is let go (game.releaseMemory: far land, spare car bodies,
//                                                      pooled effects)
//
// The game's state is kept: coming back shows the pause menu (or goes straight on, with "Keep running" and a window
// that was only unfocused). Nothing here runs per frame except gate(), which is two comparisons.
//
// window.__NH_NOBG (a test switch): the game ignores focus and visibility, as it did before round 20. So it does in a
// browser driven by a script (navigator.webdriver), unless window.__NH_BG is set (web/test/background.mjs).

const UNFOCUSED_MS = 200;        // at most five frames a second while unfocused and paused
const RELEASE_S = 20;            // hidden this long: caches that can be rebuilt are released

export class Background {
    constructor(game) {
        this.game = game;
        this.state = 'active';
        this.since = performance.now();
        this.last = 0;
        this.released = false;
        this.resumeAudio = false;
        this.timer = 0;
        this.counts = { hidden: 0, unfocused: 0, released: 0, skipped: 0 };
        // (a browser driven by a test script has no window a player could leave: it loses "focus" whenever the script
        // takes a picture. There the game ignores it, unless the test asks for the real thing with window.__NH_BG)
        this.off = typeof window !== 'undefined' && (!!window.__NH_NOBG || (typeof navigator !== 'undefined' && navigator.webdriver === true && !window.__NH_BG));
        if (typeof document === 'undefined' || this.off) return;
        this._check = () => this.check();
        document.addEventListener('visibilitychange', this._check);
        window.addEventListener('blur', this._check);
        window.addEventListener('focus', this._check);
        window.addEventListener('pagehide', this._check);
        window.addEventListener('pageshow', this._check);
    }

    // What the window is now.
    read() {
        if (document.hidden || document.visibilityState === 'hidden') return 'hidden';
        // (a music player's frame inside the page has the focus when the player clicks in it: the page is still the one in use)
        if (document.hasFocus && !document.hasFocus()) return 'unfocused';
        return 'active';
    }

    check() {
        if (this.off) return;
        const now = this.read();
        if (now === this.state) return;
        const was = this.state, g = this.game, s = g.settings;
        this.state = now;
        this.since = performance.now();
        const keep = s.background === 'run';        // "Keep running" while only unfocused
        if (now !== 'active') {
            this.counts[now]++;
            // pause: always when hidden; when unfocused unless the player asked the game to keep running
            if ((now === 'hidden' || !keep) && g.state === 'playing' && g.pause) { g.pause(); this.pausedHere = true; }
            if (now === 'hidden') this.hide();
        }
        if (was === 'hidden' && now !== 'hidden') this.show();
        if (g.perf && g.perf.note) g.perf.note(`window ${now}`);
    }

    hide() {
        const g = this.game, A = g.audio, s = g.settings;
        // the game's own sound is silent while paused (the master volume is at nothing): its thread is stopped too.
        // A music link (game/linkplayer.js) is not part of it: it plays on if the player wants it (settings.bgMusic).
        if (A && A.ctx && A.ctx.state === 'running') { try { A.ctx.suspend(); this.resumeAudio = true; } catch (e) { /* stays as it is */ } }
        void s;
        clearTimeout(this.timer);
        this.timer = setTimeout(() => { if (this.state === 'hidden') this.release(); }, RELEASE_S * 1000);
    }

    show() {
        const g = this.game, A = g.audio;
        clearTimeout(this.timer);
        if (this.resumeAudio && A && A.ctx && A.ctx.state === 'suspended') { try { A.ctx.resume(); } catch (e) { /* at the next click */ } }
        this.resumeAudio = false;
        this.released = false;
        // (the first frame back is not a 0.2 s step of everything)
        if (g.clock && g.clock.getDelta) g.clock.getDelta();
        g.lastFrameAt = 0;
        g.pauseDraw = Math.max(g.pauseDraw || 0, 3);
    }

    // Hidden for a while: what can be rebuilt is let go.
    release() {
        if (this.released) return;
        this.released = true;
        this.counts.released++;
        try { if (this.game.releaseMemory) this.game.releaseMemory('hidden'); } catch (e) { console.warn('release in the background: ' + (e && e.message)); }
    }

    // Once per refresh, before anything else: false means no frame now.
    gate(stamp) {
        if (this.state === 'active' || this.off) return true;
        if (this.state === 'hidden') { this.counts.skipped++; return false; }
        // unfocused: as usual while the game runs ("Keep running"); paused, a frame five times a second
        if (this.game.state === 'playing') return true;
        const t = stamp || performance.now();
        if (t - this.last < UNFOCUSED_MS) { this.counts.skipped++; return false; }
        this.last = t;
        return true;
    }

    report() { return { state: this.state, forMs: Math.round(performance.now() - this.since), ...this.counts }; }
}
