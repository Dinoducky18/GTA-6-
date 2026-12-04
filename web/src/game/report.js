// A report for support (round 22): Settings, Support, "Copy a report for support".
//
// One click copies plain text that says what the game is running on and how it is running: the game's version,
// edition and city; the graphics chip, its driver and its limits as the browser reports them (read from the
// game's own drawing context, never a new one); every setting; the window and the picture's size; the frame
// floor and dynamic resolution; the frame times of the last minute of play; the AI textures; the last 50
// warnings and errors (boot.js keeps them from the first moment of the page).
//
// Nothing personal is in it: no names, no folders (core/reportlib.js scrub: a path keeps only its last name), no
// links, nothing of a saved game but how many slots are in use, and the clipboard is only written, never read.
// Nothing is sent anywhere: the player copies the text, or saves it to a file, and sends it themselves.
//
//   game.report.text()        the report
//   game.report.copy()        to the clipboard: 'copied', or 'shown' (the text is in a box to select and copy)
//   game.report.saveFile()    desktop app: the app's own Save dialog (one checked call, desktop/report.js);
//                             browser: a download, like an exported save
//
// Cost in play: one number written into a ring each frame (game.js), nothing else until the button is pressed.

import { listSaves, SAVE_SLOTS } from '../core/settings.js';
import { CITY } from '../core/city.js';
import { scrub, settingsLines, FrameRing, frameStats, frameLines, logLines } from '../core/reportlib.js';

const LIMITS = ['MAX_TEXTURE_SIZE', 'MAX_CUBE_MAP_TEXTURE_SIZE', 'MAX_3D_TEXTURE_SIZE', 'MAX_ARRAY_TEXTURE_LAYERS', 'MAX_TEXTURE_IMAGE_UNITS', 'MAX_VERTEX_TEXTURE_IMAGE_UNITS', 'MAX_COMBINED_TEXTURE_IMAGE_UNITS',
    'MAX_VARYING_VECTORS', 'MAX_FRAGMENT_UNIFORM_VECTORS', 'MAX_VERTEX_UNIFORM_VECTORS', 'MAX_RENDERBUFFER_SIZE', 'MAX_DRAW_BUFFERS', 'MAX_COLOR_ATTACHMENTS', 'MAX_SAMPLES', 'MAX_VERTEX_ATTRIBS', 'MAX_UNIFORM_BUFFER_BINDINGS'];
// the extensions that decide what the game can do: float targets, compressed textures, the chip's timer
const EXTENSIONS = [
    ['Float targets', ['EXT_color_buffer_float', 'EXT_color_buffer_half_float', 'OES_texture_float_linear', 'EXT_float_blend']],
    ['Compressed textures', ['WEBGL_compressed_texture_s3tc', 'WEBGL_compressed_texture_s3tc_srgb', 'EXT_texture_compression_bptc', 'EXT_texture_compression_rgtc', 'WEBGL_compressed_texture_astc', 'WEBGL_compressed_texture_etc', 'WEBGL_compressed_texture_etc1', 'WEBGL_compressed_texture_pvrtc']],
    ['Timer query', ['EXT_disjoint_timer_query_webgl2']],
    ['Other', ['EXT_texture_filter_anisotropic', 'KHR_parallel_shader_compile', 'WEBGL_multi_draw', 'EXT_texture_norm16', 'OVR_multiview2', 'WEBGL_lose_context', 'WEBGL_debug_renderer_info']],
];
const yn = (v) => (v ? 'yes' : 'no');
const safe = (fn, fallback = '') => { try { const v = fn(); return v === undefined || v === null ? fallback : v; } catch (e) { return fallback; } };

export class Report {
    constructor(game) {
        this.game = game;
        this.ring = new FrameRing();
        this.note = ''; this.bad = false; this.shown = '';
    }

    // ---------------------------------------------------------------- the sections
    gameLines() {
        const g = this.game, W = window;
        const here = g.cities && g.cities.here;
        const used = safe(() => listSaves().filter((s) => !s.empty).length, 0);
        const where = W.sbsDesktop ? 'desktop app' : safe(() => (W.location.protocol === 'file:' ? 'browser, opened as a file' : `browser, ${W.location.protocol.replace(':', '')}`), 'browser');
        return [
            `Version: ${W.__NH_BUILD || 'unknown'}   Edition: ${W.__NH_EDITION || 'unknown'}   City: ${here ? `${here.name} (${here.id || CITY})` : CITY}`,
            `Running in: ${where}   State: ${g.state}   Page open for ${Math.round(performance.now() / 1000)} s   Frames drawn: ${g.stats ? g.stats.frames : 0}`,
            `Browser engine: ${scrub(safe(() => navigator.userAgent, ''))}`,
            `Processor threads: ${safe(() => navigator.hardwareConcurrency, '?')}   Memory (as the browser says): ${safe(() => navigator.deviceMemory, '?')} GB${W.sbsDesktop && W.sbsDesktop.totalMemGB ? `   Memory (the app's figure): ${W.sbsDesktop.totalMemGB} GB` : ''}${safe(() => (performance.memory ? `   Script heap: ${Math.round(performance.memory.usedJSHeapSize / 1048576)} MB` : ''), '')}`,
            `Save slots in use: ${used} of ${SAVE_SLOTS.length}`,
        ];
    }

    gpuLines() {
        const out = [];
        let gl = null;
        try { gl = this.game.renderer.getContext(); } catch (e) { gl = null; }
        if (!gl) return ['The drawing context could not be read.'];
        const P = (name) => safe(() => { const v = gl.getParameter(gl[name]); return v && v.length !== undefined && typeof v !== 'string' ? Array.from(v).join(' x ') : v; }, 'not told');
        let dbg = null;
        try { dbg = gl.getExtension('WEBGL_debug_renderer_info'); } catch (e) { dbg = null; }
        out.push(`Renderer: ${dbg ? safe(() => gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL), 'not told') : P('RENDERER')}`);
        out.push(`Vendor: ${dbg ? safe(() => gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL), 'not told') : P('VENDOR')}`);
        out.push(`As seen at start: ${window.__NH_glRenderer || 'not told'}`);
        out.push(`WebGL version: ${P('VERSION')}`);
        out.push(`Shading language: ${P('SHADING_LANGUAGE_VERSION')}`);
        if (safe(() => gl.isContextLost(), false)) out.push('The drawing context is lost right now: the limits below may read as nothing.');
        const lim = LIMITS.map((n) => `${n} ${P(n)}`);
        lim.push(`MAX_VIEWPORT_DIMS ${P('MAX_VIEWPORT_DIMS')}`);
        out.push('Limits:');
        for (let i = 0; i < lim.length; i += 3) out.push('  ' + lim.slice(i, i + 3).join('   '));
        const fmt = safe(() => { const f = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT); return `${f.precision} bits (range ${f.rangeMin}..${f.rangeMax})`; }, 'not told');
        out.push(`  Fragment highp float: ${fmt}`);
        const have = new Set(safe(() => gl.getSupportedExtensions(), []) || []);
        out.push(`Extensions (${have.size} offered):`);
        for (const [title, names] of EXTENSIONS) out.push(`  ${title}: ${names.map((n) => `${n} ${yn(have.has(n))}`).join(', ')}`);
        const at = safe(() => gl.getContextAttributes(), null);
        if (at) out.push(`Context: antialias ${yn(at.antialias)}, alpha ${yn(at.alpha)}, depth ${yn(at.depth)}, stencil ${yn(at.stencil)}, power preference ${at.powerPreference || 'default'}`);
        const L = window.__NH_GL;
        const failed = L && Array.isArray(L.failed) ? L.failed : [];
        out.push(`Shaders refused by the chip: ${failed.length}`);
        for (const f of failed.slice(0, 12)) out.push(`  ${String(f).slice(0, 300)}`);
        return out;
    }

    displayLines() {
        const g = this.game, c = g.renderer.domElement, P = g.pacing;
        const out = [];
        out.push(`Window: ${window.innerWidth} x ${window.innerHeight}   Canvas: ${c.width} x ${c.height} (shown at ${c.clientWidth} x ${c.clientHeight})   Device pixel ratio: ${window.devicePixelRatio || 1}`);
        out.push(`Screen: ${safe(() => `${screen.width} x ${screen.height}`, 'not told')}   Full screen: ${yn(!!document.fullscreenElement)}   Resolution scale in use: ${safe(() => Math.round(g.resScale * 100), '?')} %`);
        const used = safe(() => { const r = g.post && g.post.report ? g.post.report() : null; return r ? `${r.usedWidth} x ${r.usedHeight}` : ''; }, '');
        if (used) out.push(`Scene drawn at: ${used}`);
        if (P) out.push(`Screen refresh as measured: ${P.refreshHz.toFixed(1)} Hz (${P.measured ? 'measured' : 'not measured yet: the default'})   A frame every ${P.every} refresh${P.every === 1 ? '' : 'es'}, ${P.even ? 'even' : 'uneven'}`);
        const pc = safe(() => (g.tuner ? g.tuner.pace(g) : null), null);
        if (pc) out.push(`Frame rate aimed at: ${Math.round(pc.fps)} a second (${pc.auto ? `automatic, rung ${pc.rung}` : pc.cap > 0 ? 'set by hand' : 'unlimited'})`);
        return out;
    }

    floorLines() {
        const F = this.game.tuner && this.game.tuner.floor;
        if (!F) return ['Not running.'];
        const sm = safe(() => F.summary(), {});
        const out = [`Mode: ${F.mode}   Level: ${F.level} of ${sm.total !== undefined ? sm.total : '?'}   Target: ${F.target} frames a second for the slowest 1 %`];
        out.push(`Steps taken: ${F.taken && F.taken.length ? F.taken.join(', ') : 'none'}${sm.gpu ? `   (for the graphics chip ${sm.gpu.length}, for the processor ${sm.cpu.length})` : ''}`);
        out.push(`1 % low now: ${F.low ? `${Number(F.low).toFixed(0)} fps` : 'not measured'}   Limited by: ${sm.side || 'nothing'}   Steps down ${F.steps || 0}, back up ${F.ups || 0}, undone ${F.undone || 0}   Long frames seen: ${F.hitches || 0}${sm.topHitch ? ` (mostly: ${sm.topHitch})` : ''}`);
        const log = Array.isArray(F.log) ? F.log.slice(-16) : [];
        if (log.length) { out.push('History (seconds of play, level, why, step):'); for (const l of log) out.push(`  ${l[0]} s: level ${l[1]}, ${l[2] || '-'}${l[3] ? `, ${l[3]}` : ''}`); }
        return out;
    }

    dynResLines() {
        const D = this.game.dynRes;
        const r = D && D.report ? safe(() => D.report(), null) : null;
        if (!r) return ['Not running.'];
        return [`Mode: ${r.mode}   On: ${yn(r.on)}   Armed: ${yn(r.armed)}   Scale: ${Math.round(r.scale * 100)} % (lowest ${Math.round(r.min * 100)} %, ceiling ${Math.round(r.ceiling * 100)} %)`,
            `Load: ${r.load >= 0 ? r.load : 'not measured'}   Steps up ${r.ups}, down ${r.downs}, undone ${r.undone}, changes ${r.changes}${r.why ? `   Last reason: ${r.why}` : ''}`];
    }

    perfLines() {
        const out = frameLines(frameStats(this.ring, 60000));
        const text = safe(() => this.game.perf.report(), '');
        if (text) { out.push('What took the time (the game\'s own timing, since this game started):'); for (const l of text.split('\n')) out.push('  ' + l); }
        return out;
    }

    aiLines() {
        const W = window;
        if (typeof W.__NH_AI_REPORT === 'function') { const t = safe(() => String(W.__NH_AI_REPORT()), ''); if (t) return t.split('\n').slice(0, 40); }
        const A = W.__NH_AI;
        if (!A) return ['Not in this edition.'];
        const out = [`State: ${A.state || 'unknown'}${A.reason ? ` (${A.reason})` : ''}   Engine: ${A.engine || 'none'}   Device: ${A.device || 'none'}`,
            `Done: ${A.done || 0} of ${A.total || 0}   From the cache: ${A.cached || 0}   Failed: ${A.failed || 0}${A.version ? `   Version: ${A.version}` : ''}`];
        const errs = Array.isArray(A.errors) ? A.errors : [];
        if (errs.length) { out.push(`Errors (${errs.length}):`); for (const e of errs.slice(-8)) out.push('  ' + String(e && e.message ? e.message : typeof e === 'string' ? e : safe(() => JSON.stringify(e), String(e))).slice(0, 300)); }
        return out;
    }

    logLines() {
        const L = window.__NH_LOG;
        const out = logLines(L ? L.items : []);
        if (L && L.total > 0) out.unshift(`${L.total} in all since the page opened; the last ${Math.min(L.items.length, 50)} different ones:`);
        if (!L) out.unshift('The log was not started on this page.');
        // (what stopped a frame, if anything did: game.js keeps the last twenty)
        const el = this.game.errorLog || [];
        for (const e of el.slice(-10)) out.push(`[frame error at ${e.at} s of play] ${String(e.text).replace(/\s*\n\s*/g, ' | ').slice(0, 500)}`);
        return out;
    }

    // ---------------------------------------------------------------- the whole text
    text() {
        const d = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const when = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
        const parts = [
            ['Game', () => this.gameLines()],
            ['Graphics chip and driver', () => this.gpuLines()],
            ['Window and screen', () => this.displayLines()],
            ['Settings', () => settingsLines(this.game.settings)],
            ['Frame floor', () => this.floorLines()],
            ['Dynamic resolution', () => this.dynResLines()],
            ['Frame times, last minute of play', () => this.perfLines()],
            ['AI textures', () => this.aiLines()],
            ['Warnings and errors', () => this.logLines()],
        ];
        const lines = [`SBS - Sandbox Simulator: report for support, made ${when}`,
            'Nothing personal is in this text: no names, no folders, no links, nothing from a saved game.'];
        for (const [title, fn] of parts) {
            lines.push('', `== ${title} ==`);
            let body;
            try { body = fn(); } catch (e) { body = [`This part could not be read: ${String(e && e.message || e)}`]; }
            for (const l of body) lines.push(l);
        }
        lines.push('', '== End of the report ==');
        // (everything goes through the scrubber once more: a renderer name, a setting or an error may carry a path)
        return scrub(lines.join('\n')).slice(0, 200000);
    }

    // ---------------------------------------------------------------- copy, save
    // The clipboard is written (never read). 'copied', or 'shown': both ways were refused and the text is in the box.
    async copy() {
        const text = this.text();
        let ok = false;
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); ok = true; }
        } catch (e) { ok = false; }
        if (!ok) {
            // the older way: a hidden box, selected, and the browser's copy command
            const ta = document.createElement('textarea');
            ta.value = text; ta.setAttribute('readonly', ''); ta.setAttribute('aria-hidden', 'true');
            ta.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;';
            document.body.appendChild(ta);
            try { ta.focus(); ta.select(); ok = document.execCommand('copy'); } catch (e) { ok = false; }
            ta.remove();
        }
        if (ok) { this.shown = ''; this.say('Report copied: paste it into a message to support.'); return 'copied'; }
        this.shown = text;
        this.say('This browser would not copy by itself. The report is in the box below: click it, select all (Ctrl+A) and copy (Ctrl+C).', true);
        return 'shown';
    }

    fileName(d = new Date()) {
        const pad = (n) => String(n).padStart(2, '0');
        return `SBS-report-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.txt`;
    }
    // 'ok', 'cancelled', or a word for what went wrong
    async saveFile() {
        const text = this.text();
        const D = window.sbsDesktop;
        if (D && typeof D.saveReport === 'function') {
            let r = 'error';
            try { r = await D.saveReport(text); } catch (e) { r = 'error'; }
            if (r === 'ok') this.say('Report saved where you chose.');
            else if (r === 'cancelled') this.say('Not saved: the Save box was closed.');
            else if (r === 'busy') this.say('The Save box is already open.', true);
            else { this.shown = text; this.say('The file could not be written there. The report is in the box below: select it and copy.', true); }
            return r;
        }
        try {
            const url = URL.createObjectURL(new Blob([text.replace(/\n/g, '\r\n')], { type: 'text/plain' }));
            const a = document.createElement('a');
            a.href = url; a.download = this.fileName();
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 4000);
            this.say('Report saved: the file is in your downloads folder.');
            return 'ok';
        } catch (e) {
            this.shown = text;
            this.say('This browser would not write the file. The report is in the box below: select it and copy.', true);
            return 'error';
        }
    }

    // ---------------------------------------------------------------- the settings rows
    say(text, bad = false) { this.note = text || ''; this.bad = !!bad; this.paint(); }
    paint() {
        const n = document.getElementById('reportnote'), box = document.getElementById('reportbox');
        if (n) { n.textContent = this.note; n.classList.toggle('bad', this.bad); }
        if (box) { box.value = this.shown; box.style.display = this.shown ? '' : 'none'; if (this.shown) { try { box.focus(); box.select(); } catch (e) { /* the player selects it */ } } }
    }
    rows({ section, row, form }) {
        const ui = this.game.ui;
        section('Support');
        const copy = ui.button('Copy a report for support', () => { this.copy(); }, 'btn');
        copy.id = 'btn-report-copy';
        row('Something wrong?', copy, 'Copies a text that says what the game is running on and how it is running: version, graphics chip and driver, settings, frame times, the last warnings and errors. Nothing personal is in it: no names, no folders, nothing from your saved games. Paste it into a message to support. Nothing is sent by the game.');
        const save = ui.button('Save report to a file', () => { this.saveFile(); }, 'btn');
        save.id = 'btn-report-save';
        row('Or as a file', save, window.sbsDesktop && window.sbsDesktop.saveReport ? 'The same text as a file: you choose where it goes.' : 'The same text as a file in your downloads folder.');
        const note = ui.el('div', 'note', this.note);
        note.id = 'reportnote'; note.setAttribute('role', 'status'); note.setAttribute('aria-live', 'polite');
        note.style.gridColumn = '1 / -1';
        note.classList.toggle('bad', this.bad);
        note.dataset.sec = 'Support';
        form.appendChild(note);
        const box = document.createElement('textarea');
        box.id = 'reportbox'; box.readOnly = true; box.rows = 10; box.spellcheck = false;
        box.setAttribute('aria-label', 'Report for support');
        box.style.cssText = 'grid-column: 1 / -1; width: 100%; box-sizing: border-box; font: 0.68rem/1.35 ui-monospace, Consolas, monospace; color: inherit; background: rgba(0,0,0,0.25); border: 1px solid rgba(255,255,255,0.25); border-radius: 0.4rem; padding: 0.4rem; user-select: text;';
        // (shown and hidden by its own style: the settings tabs own the 'hidden' class of every row)
        box.style.display = this.shown ? '' : 'none';
        box.value = this.shown;
        box.dataset.sec = 'Support';
        form.appendChild(box);
    }
}

export function installReport(game) {
    if (game.report) return game.report;
    const r = new Report(game);
    game.report = r;
    if (game.ui && game.ui.addSettings) game.ui.addSettings((api) => r.rows(api));
    return r;
}
