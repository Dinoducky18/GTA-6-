// Runs before the game script. Its only jobs: never leave a blank page. Any error during
// start-up (or a missing WebGL 2) is shown on screen in words a player can act on.
(function () {
    'use strict';
    var shown = false;
    // (round 22) The last 50 warnings and errors, kept from the first moment of the page for the support report
    // (game/report.js): console.warn, console.error, page errors and unhandled rejections, each with the time since
    // the page opened and how often the same line came. Kept in memory only; the report scrubs them before showing.
    var LOG = window.__NH_LOG = { items: [], max: 50, total: 0 };
    LOG.add = function (kind, text) {
        try {
            text = String(text).slice(0, 700);
            LOG.total++;
            var at = Math.round(performance.now()) / 1000;
            for (var i = LOG.items.length - 1; i >= 0; i--) { var it = LOG.items[i]; if (it.kind === kind && it.text === text) { it.n++; it.last = at; return; } }
            LOG.items.push({ kind: kind, text: text, at: at, last: at, n: 1 });
            if (LOG.items.length > LOG.max) LOG.items.shift();
        } catch (e) { /* never in the way */ }
    };
    ['warn', 'error'].forEach(function (k) {
        var orig = console[k];
        if (typeof orig !== 'function') return;
        console[k] = function () {
            try {
                var out = [];
                for (var i = 0; i < arguments.length; i++) { var a = arguments[i]; out.push(a && a.stack ? String(a.stack) : (a && typeof a === 'object' ? (function () { try { return JSON.stringify(a).slice(0, 240); } catch (e) { return String(a); } })() : String(a))); }
                LOG.add(k, out.join(' '));
            } catch (e) { /* never in the way */ }
            return orig.apply(console, arguments);
        };
    });
    function show(title, text, detail) {
        try {
            var box = document.getElementById('fatal');
            document.getElementById('fataltitle').textContent = title;
            document.getElementById('fataltext').innerHTML = text;
            document.getElementById('fatalstack').textContent = detail || '';
            box.className = '';
            var ld = document.getElementById('loading');
            if (ld) ld.className = 'screen hidden';
        } catch (e) {
            document.body.innerHTML = '<pre style="color:#fff;background:#051A53;padding:20px;white-space:pre-wrap">' +
                String(title) + '\n\n' + String(detail || text) + '</pre>';
        }
    }
    window.__NH_fatal = function (title, text, detail) {
        shown = true;
        show(title, text, detail);
    };
    window.__NH_started = false;
    // called between the embedded asset blocks while the page is still being read
    window.__NH_read = function (f) {
        try {
            document.getElementById('loadbar').style.width = (f * 30).toFixed(1) + '%';
            document.getElementById('loadtext').textContent = 'Reading the game file ' + Math.round(f * 100) + '%';
            var pc = document.getElementById('loadpct'); if (pc) pc.textContent = Math.round(f * 30) + '%';
        } catch (e) { /* the bar is not essential */ }
    };
    window.addEventListener('error', function (ev) {
        var err = ev.error;
        var detail = (err && err.stack) ? err.stack : (ev.message + ' (' + (ev.filename || 'page') + ':' + ev.lineno + ')');
        LOG.add('page error', detail);
        if (!window.__NH_started && !shown) {
            shown = true;
            show('SBS - Sandbox Simulator could not start', 'Something went wrong while the game was starting. Try reloading the page; if it happens again, try another browser (Chrome, Edge, Firefox or Safari).', detail);
        } else if (window.__NH_onRuntimeError) {
            window.__NH_onRuntimeError(detail);
        }
    });
    window.addEventListener('unhandledrejection', function (ev) {
        var r = ev.reason;
        var detail = (r && r.stack) ? r.stack : String(r);
        LOG.add('unhandled rejection', detail);
        if (!window.__NH_started && !shown) {
            shown = true;
            show('SBS - Sandbox Simulator could not start', 'Something went wrong while the game was starting. Try reloading the page.', detail);
        } else if (window.__NH_onRuntimeError) {
            window.__NH_onRuntimeError(detail);
        }
    });
    // WebGL 2 check, before anything heavy is parsed.
    window.__NH_webgl2 = (function () {
        try {
            var c = document.createElement('canvas');
            var gl = c.getContext('webgl2');
            if (!gl) return false;
            // which renderer: a software one (no graphics driver) starts at low quality
            try {
                // Firefox gives the real name in RENDERER (and warns about the extension);
                // Chrome and Safari say "WebKit WebGL" there and need the extension
                var name = String(gl.getParameter(gl.RENDERER) || '');
                if (!name || /^webkit webgl$/i.test(name)) {
                    var info = gl.getExtension('WEBGL_debug_renderer_info');
                    if (info) name = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) || name);
                }
                window.__NH_glRenderer = name;
            } catch (e) { window.__NH_glRenderer = ''; }
            var ext = gl.getExtension('WEBGL_lose_context');
            if (ext) ext.loseContext();
            return true;
        } catch (e) {
            return false;
        }
    })();
    if (!window.__NH_webgl2) {
        shown = true;
        show('WebGL 2 is not available',
            'SBS - Sandbox Simulator draws its 3D world with WebGL 2, and this browser did not provide it.<br><br>' +
            'What usually helps:<ul>' +
            '<li>Use an up-to-date Chrome, Edge, Firefox or Safari (version 15 or newer).</li>' +
            '<li>Turn on hardware acceleration: in Chrome or Edge, Settings &rarr; System &rarr; "Use graphics acceleration when available", then restart the browser.</li>' +
            '<li>Update the graphics driver of your computer.</li></ul>',
            'navigator.userAgent: ' + navigator.userAgent);
    }
})();
