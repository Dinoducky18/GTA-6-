// Builds SBS - Sandbox Simulator as a desktop app, end to end:
//   1. builds the game editions that are missing from web/dist (Full, Light, Mini), fetching
//      their assets first (web/tools/fetch_assets.mjs);
//   2. stages the app (main.js, preload.js, the launcher, the three game files and the
//      Content Security Policy hashes of their inline code);
//   3. packages it with Electron for Windows x64 (and Linux x64 for the tests), sets the icon
//      and version details, hardens the Electron binary (fuses);
//   4. zips the portable folder: desktop/out/SBS-Sandbox-Simulator-win-x64.zip.
//
//   node desktop/build-app.mjs                    Windows x64 portable zip (the default)
//   node desktop/build-app.mjs --platform linux   Linux x64 (used by the tests)
//   node desktop/build-app.mjs --platform all     both
//   options: --editions hd,full,light,mini   which editions to include (default: all four)
//            --no-build      use what is in web/dist, do not build missing editions
//            --rebuild       build the editions again even if web/dist has them
//            --allow-missing package even if an edition could not be built
//            --test-hooks    include the automated-test hooks (Linux test build only)
//            --no-zip        leave the folder, skip the zip
//            --unpack-game   keep the game files outside app.asar (for comparison)
//            --inline-script keep the game's main script inline (no V8 code cache; for comparison)
//            --no-music-apis do not let the game page load the YouTube/Spotify/SoundCloud
//                            player-API scripts (by default they are allowed, exactly those URLs,
//                            so the game can control the player: play/pause/volume/next)
//            --no-spotify-eval  keep 'unsafe-eval' out of the game page even with the music APIs
//                            (Spotify's API script needs it; without it Spotify uses its plain embed)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const DESKTOP = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(DESKTOP);
const WEB = path.join(ROOT, 'web');
const DIST = path.join(WEB, 'dist');
const OUT = path.join(DESKTOP, 'out');
const STAGE = path.join(OUT, 'stage');
const require = createRequire(import.meta.url);
const pkg = JSON.parse(fs.readFileSync(path.join(DESKTOP, 'package.json'), 'utf8'));

const argv = process.argv.slice(2);
const flag = (f) => argv.includes(f);
const opt = (f, d) => { const i = argv.indexOf(f); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const platformArg = opt('--platform', 'win32');
const PLATFORMS = platformArg === 'all' ? ['win32', 'linux'] : [platformArg === 'win' || platformArg === 'windows' ? 'win32' : platformArg];
const WANT = opt('--editions', 'hd,full,light,mini').split(',').map((s) => s.trim()).filter(Boolean);
const NAME = 'SBS-Sandbox-Simulator';

// Each edition: its file in web/dist, the build flags, the asset profile it needs.
const EDITIONS = {
    // (HD: its assets are files beside the page, web/dist/hd/assets/, made by the same build; the HD pack comes
    // from web/tools/fetch_hd_assets.mjs and ships unpacked in resources/hd-assets/, outside app.asar)
    hd: { dist: 'SBS-SandboxSimulator-HD.html', args: ['--hd'], profile: 'full', hdPack: true },
    full: { dist: 'SBS-SandboxSimulator.html', args: [], profile: 'full' },
    light: { dist: 'SBS-SandboxSimulator-Light.html', args: ['--light'], profile: 'small' },
    mini: { dist: 'SBS-SandboxSimulator-Mini.html', args: ['--mini'], profile: null },
};

const log = (...a) => console.log('[build-app]', ...a);
const run = (cmd, args, opts = {}) => {
    log('$', cmd, args.join(' '));
    const r = spawnSync(cmd, args, { stdio: 'inherit', cwd: ROOT, ...opts });
    return r.status === 0;
};
const mb = (n) => (n / 1048576).toFixed(1) + ' MB';

// ---- 1. the game editions ----
function ensureEdition(ed) {
    const e = EDITIONS[ed];
    const file = path.join(DIST, e.dist);
    const hdOk = !e.hdPack || fs.existsSync(path.join(DIST, 'hd', 'assets', 'core'));
    if (fs.existsSync(file) && hdOk && !flag('--rebuild')) { log(`${ed}: using web/dist/${e.dist} (${mb(fs.statSync(file).size)})`); return file; }
    if (flag('--no-build')) { log(`${ed}: web/dist/${e.dist} is missing (and --no-build)`); return null; }
    if (e.profile) {
        const index = path.join(WEB, 'assets', e.profile, 'index.json');
        if (!fs.existsSync(index) || flag('--rebuild')) {
            if (!run(process.execPath, [path.join(WEB, 'tools', 'fetch_assets.mjs'), '--profile', e.profile])) { log(`${ed}: fetching the "${e.profile}" assets failed`); return null; }
        }
    }
    if (e.hdPack && (!fs.existsSync(path.join(WEB, 'assets', 'hd', 'index.json')) || flag('--rebuild'))) {
        if (!run(process.execPath, [path.join(WEB, 'tools', 'fetch_hd_assets.mjs')])) { log(`${ed}: fetching the HD pack failed`); return null; }
    }
    // (round 30) --signal-url https://...: the multiplayer room server, passed to every edition's build and to the CSP
    const su = argv.indexOf('--signal-url'), signalArgs = su > 0 && argv[su + 1] ? ['--signal-url', argv[su + 1]] : [];
    if (!run(process.execPath, [path.join(WEB, 'build.mjs'), ...e.args, ...signalArgs])) { log(`${ed}: the build failed`); return null; }
    return fs.existsSync(file) ? file : null;
}

// The SHA-256 of every inline script that runs (not the data blocks), for the CSP.
function inlineScriptHashes(file) {
    const html = fs.readFileSync(file, 'utf8');
    const hashes = [];
    const re = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi;
    let m;
    while ((m = re.exec(html))) {
        const attrs = m[1] || '';
        if (/\ssrc\s*=/.test(attrs)) continue;
        const t = /\stype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs);
        if (t && !/^(text\/javascript|module|application\/javascript)$/i.test(t[1])) continue;
        hashes.push(crypto.createHash('sha256').update(m[2], 'utf8').digest('base64'));
    }
    return hashes;
}

function largestInlineScript(html) {
    const re = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi;
    let m, best = null;
    while ((m = re.exec(html))) {
        const attrs = m[1] || '';
        if (/\ssrc\s*=|\stype\s*=/i.test(attrs)) continue;
        if (!best || m[2].length > best.code.length) best = { start: m.index, end: m.index + m[0].length, code: m[2] };
    }
    return best;
}

function copyDir(src, dst) {
    fs.mkdirSync(dst, { recursive: true });
    for (const n of fs.readdirSync(src)) {
        const s = path.join(src, n), d = path.join(dst, n);
        if (fs.statSync(s).isDirectory()) copyDir(s, d); else fs.copyFileSync(s, d);
    }
}

// (round 31) the app's own scripts, and the files shared with the game that are staged beside them (name in the app -> source)
export const APP_FILES = ['main.js', 'preload.js', 'aicache.js', 'oldsaves.js', 'report.js', 'hdpack.js', 'hdtex.js', 'packs.js', 'hwmon.js'];      // (round 31 integration: hwmon.js, the optimize branch's hardware monitor)
export const APP_SHARED = { 'pack_format.mjs': path.join(DESKTOP, '..', 'web', 'src', 'assets', 'pack_format.js') };
// Every local file a staged script loads: require('./x.js'), and (round 31) the modules it imports by file name
// (path.join(__dirname, 'x.mjs') handed to import(): desktop/packs.js)
export function stagedNeeds(src) {
    const out = [];
    for (const m of src.matchAll(/require\(\s*['"](\.\/[^'"]+)['"]\s*\)/g)) out.push(m[1]);
    for (const m of src.matchAll(/path\.join\(__dirname,\s*['"]([A-Za-z0-9_.-]+\.m?js)['"]\)/g)) out.push('./' + m[1]);
    return out;
}

async function main() {
    const t0 = Date.now();
    for (const ed of WANT) if (!EDITIONS[ed]) throw new Error(`unknown edition "${ed}" (full, light, mini)`);
    const files = {};
    for (const ed of WANT) { const f = ensureEdition(ed); if (f) files[ed] = f; }
    const missing = WANT.filter((ed) => !files[ed]);
    if (missing.length && !flag('--allow-missing')) throw new Error(`could not build: ${missing.join(', ')} (see above; --allow-missing packages the others)`);
    if (!Object.keys(files).length) throw new Error('no edition to package');

    // ---- 2. stage ----
    fs.rmSync(STAGE, { recursive: true, force: true });
    fs.mkdirSync(path.join(STAGE, 'game'), { recursive: true });
    for (const f of APP_FILES) fs.copyFileSync(path.join(DESKTOP, f), path.join(STAGE, f));
    // (round 31) the pack format, shared with the game and the pack tool, staged as an ES module beside desktop/packs.js
    for (const [to, from] of Object.entries(APP_SHARED)) fs.copyFileSync(from, path.join(STAGE, to));
    // (round 27) every local file the app's own scripts require must be staged: a missing one only shows on the
    // player's PC as "Cannot find module" at start (round 26's hdtex.js), so the build stops here instead
    for (const f of fs.readdirSync(STAGE).filter((x) => x.endsWith('.js'))) {
        const src = fs.readFileSync(path.join(STAGE, f), 'utf8');
        for (const m of stagedNeeds(src)) {
            if (m === './test-hooks.js') continue;   // optional, loaded inside try only in test builds
            if (!fs.existsSync(path.join(STAGE, m))) throw new Error(`${f} requires ${m}, which is not staged: add it to the file list above`);
        }
    }
    if (flag('--test-hooks')) fs.copyFileSync(path.join(DESKTOP, 'test-hooks.js'), path.join(STAGE, 'test-hooks.js'));
    copyDir(path.join(DESKTOP, 'launcher'), path.join(STAGE, 'launcher'));
    const csp = {};
    const evalFor = [];
    for (const [ed, f] of Object.entries(files)) {
        const dst = path.join(STAGE, 'game', `${ed}.html`);
        let html = fs.readFileSync(f, 'utf8');
        // The codec worker (web/src/assets/codecs.js) runs the Basis/Draco/meshopt decoders,
        // whose Emscripten code needs eval/new Function. A worker made from a blob: URL inherits
        // the page's CSP (no 'unsafe-eval'), so here the worker is started from the app's own
        // app://<edition>/codec-worker.js instead (a 1-line loader served with its own CSP that
        // allows eval inside that worker only: no page, no network), and is handed the same
        // worker code as its first message. If the game's code changes and the line is not
        // found in an edition that has decoders, that edition's page gets 'unsafe-eval' (warning).
        const BLOBWORKER = "const url = URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' }));\n        worker = new Worker(url);";
        if (html.includes(BLOBWORKER)) html = html.split(BLOBWORKER).join("const url = '/codec-worker.js';\n        worker = new Worker(url); worker.postMessage(WORKER);");
        else if (/id="nh-codec-[a-z]/.test(html)) { evalFor.push(ed); log(`WARNING ${ed}: the codec worker line was not found: this edition's CSP allows 'unsafe-eval'`); }
        // The game's main script (megabytes of code, the last inline script) is moved into its own
        // file, served as app://<edition>/game.js: Chromium keeps V8's compiled code for external
        // scripts in its code cache (not for inline ones), so later starts skip recompiling it.
        // It still runs at the same point of the page, as a parser-blocking classic script.
        if (!flag('--inline-script')) {
            const big = largestInlineScript(html);
            if (big && big.code.length > 1024 * 1024) {
                fs.writeFileSync(path.join(STAGE, 'game', `${ed}.js`), big.code);
                html = html.slice(0, big.start) + '<script src="/game.js"></script>' + html.slice(big.end);
                log(`${ed}: main script (${mb(big.code.length)}) served as app://${ed}/game.js for the code cache`);
            }
        }
        fs.writeFileSync(dst, html);
        csp[ed] = inlineScriptHashes(dst);
        log(`${ed}: ${mb(fs.statSync(f).size)}, ${csp[ed].length} inline script(s) pinned by hash in the CSP`);
    }
    fs.writeFileSync(path.join(STAGE, 'game', 'csp.json'), JSON.stringify({ hashes: csp, evalFor, musicApis: !flag('--no-music-apis'), spotifyEval: !flag('--no-spotify-eval'), signal: (() => { const i = argv.indexOf('--signal-url'); try { const u = i > 0 ? new URL(argv[i + 1]) : null; return u && u.protocol === 'https:' ? u.origin : ''; } catch (x) { return ''; } })() }));
    log(flag('--no-music-apis') ? 'music player-API scripts NOT allowed (--no-music-apis): plain embeds only' : 'music player-API scripts allowed in the game page (official Spotify, YouTube, SoundCloud URLs only; --no-music-apis turns this off)');
    const appPkg = { name: pkg.name, productName: pkg.productName, version: pkg.version, description: pkg.description, main: 'main.js', author: pkg.author, license: pkg.license };
    fs.writeFileSync(path.join(STAGE, 'package.json'), JSON.stringify(appPkg, null, 2));

    // ---- 3. package ----
    const { packager } = require('@electron/packager');
    const { flipFuses, FuseVersion, FuseV1Options } = require('@electron/fuses');
    const electronVersion = require('electron/package.json').version;
    const results = [];
    for (const platform of PLATFORMS) {
        const tag = platform === 'win32' ? 'win-x64' : `${platform}-x64`;
        const finalDir = path.join(OUT, `${NAME}-${tag}`);
        fs.rmSync(finalDir, { recursive: true, force: true });
        // (HD: web/dist/hd/assets/ becomes resources/hd-assets/ beside app.asar: hundreds of MB of textures and
        // models the game reads one by one while it runs; inside the archive each read would go through it)
        const hdAssets = files.hd ? path.join(OUT, 'hd-assets') : null;
        if (hdAssets) {
            fs.rmSync(hdAssets, { recursive: true, force: true });
            const link = (src, dst) => { fs.mkdirSync(dst, { recursive: true }); for (const n of fs.readdirSync(src)) { const a = path.join(src, n), b = path.join(dst, n); if (fs.statSync(a).isDirectory()) link(a, b); else { try { fs.linkSync(a, b); } catch (x) { fs.copyFileSync(a, b); } } } };
            link(path.join(DIST, 'hd', 'assets'), hdAssets);
        }
        // (round 22: the neural voices' files, web/dist/voices/, become resources/voices/ for the Full and HD editions;
        // without them, or with --no-voices, the game speaks with its other voices)
        const voicesFrom = path.join(DIST, 'voices');
        const voices = (files.hd || files.full) && !flag('--no-voices') && fs.existsSync(path.join(voicesFrom, 'nv.json')) ? path.join(OUT, 'voices') : null;
        if (voices) {
            fs.rmSync(voices, { recursive: true, force: true });
            fs.mkdirSync(voices, { recursive: true });
            let bytes = 0;
            // (round 23) --voices-in-pack: the voices' data files (the model, its voices, the dictionary, their list) are left to
            // the optional HD pack (web/build.mjs --hd-pack-voices); the worker, the runtime and the licence records stay here
            const inPack = flag('--voices-in-pack'), DATA = new Set(['nv.json', 'nv-model.onnx', 'nv-voices.bin', 'nv-lexicon.json']);
            for (const n of fs.readdirSync(voicesFrom)) { const a = path.join(voicesFrom, n), b = path.join(voices, n); if (!fs.statSync(a).isFile() || (inPack && DATA.has(n))) continue; try { fs.linkSync(a, b); } catch (x) { fs.copyFileSync(a, b); } bytes += fs.statSync(b).size; }
            log(`neural voices: ${mb(bytes)} in resources/voices/${inPack ? ' (their data files left to the HD pack: --voices-in-pack)' : ''}`);
        } else log('neural voices: not in this build (no web/dist/voices/: run node web/tools/voices/fetch_voices.mjs, then build again)');
        const extra = [hdAssets, voices].filter(Boolean);
        const [outPath] = await packager({
            ...(extra.length ? { extraResource: extra } : {}),
            dir: STAGE,
            out: OUT,
            name: NAME,
            executableName: NAME,
            platform,
            arch: 'x64',
            electronVersion,
            // --unpack-game: the game files outside app.asar (app.asar.unpacked), for comparison.
            asar: flag('--unpack-game') ? { unpack: '**/game/*.{html,js}' } : true,
            prune: false,
            overwrite: true,
            icon: path.join(DESKTOP, 'assets', platform === 'win32' ? 'icon.ico' : 'icon.png'),
            appCopyright: 'SBS - Sandbox Simulator',
            appVersion: pkg.version,
            buildVersion: pkg.version,
            win32metadata: { CompanyName: 'SBS', FileDescription: 'SBS - Sandbox Simulator', ProductName: 'SBS - Sandbox Simulator', InternalName: NAME, OriginalFilename: `${NAME}.exe` },
            ignore: [/^\/node_modules($|\/)/],
        });
        fs.renameSync(outPath, finalDir);
        const exe = path.join(finalDir, platform === 'win32' ? `${NAME}.exe` : NAME);
        // Harden the Electron binary: it cannot be run as plain Node, ignores NODE_OPTIONS and
        // --inspect, loads the app only from its app.asar, encrypts cookies.
        await flipFuses(exe, {
            version: FuseVersion.V1,
            [FuseV1Options.RunAsNode]: false,
            [FuseV1Options.EnableCookieEncryption]: true,
            [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
            [FuseV1Options.EnableNodeCliInspectArguments]: false,
            [FuseV1Options.OnlyLoadAppFromAsar]: true,
            [FuseV1Options.GrantFileProtocolExtraPrivileges]: false,
        });
        // (round 30) --locales en-US,en-GB,...: keep only these Chromium language files (the browser's own menus and
        // dialogs; the game's text is its own). Chromium falls back to en-US for any other language. Saves about 8 MB in the installer.
        const keepLoc = opt('--locales', '');
        if (keepLoc) {
            const keep = new Set(keepLoc.split(',').map((x) => x.trim() + '.pak').concat('en-US.pak')), dir = path.join(finalDir, 'locales');
            let gone = 0;
            if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) if (f.endsWith('.pak') && !keep.has(f)) { gone += fs.statSync(path.join(dir, f)).size; fs.rmSync(path.join(dir, f)); }
            log(`${platform}: kept the ${[...keep].join(', ')} language files, removed ${mb(gone)} of others`);
        }
        fs.writeFileSync(path.join(finalDir, 'READ ME FIRST.txt'), readme(platform).replace(/\n/g, platform === 'win32' ? '\r\n' : '\n'));
        log(`${platform}: ${finalDir}`);
        let zip = null;
        if (!flag('--no-zip')) {
            zip = path.join(OUT, `${NAME}-${tag}.zip`);
            fs.rmSync(zip, { force: true });
            // zip -y keeps symbolic links as links (Linux build); Windows has none.
            if (!run('zip', ['-r', '-y', '-9', '-q', zip, path.basename(finalDir)], { cwd: OUT })) {
                const py = `import os,sys,zipfile\nz=zipfile.ZipFile(sys.argv[1],'w',zipfile.ZIP_DEFLATED,compresslevel=9)\nfor r,ds,fs in os.walk(sys.argv[2]):\n  for f in fs:\n    p=os.path.join(r,f); z.write(p, os.path.relpath(p, os.path.dirname(sys.argv[2])))\nz.close()`;
                if (!run('python3', ['-c', py, zip, finalDir])) throw new Error('could not make the zip (install zip or python3)');
            }
            log(`${platform}: ${zip} (${mb(fs.statSync(zip).size)})`);
        }
        results.push({ platform, dir: finalDir, exe, zip, zipBytes: zip ? fs.statSync(zip).size : 0 });
    }
    fs.writeFileSync(path.join(OUT, 'build-info.json'), JSON.stringify({ when: new Date().toISOString(), electron: electronVersion, editions: Object.fromEntries(Object.entries(files).map(([k, f]) => [k, fs.statSync(f).size])), results, seconds: Math.round((Date.now() - t0) / 1000) }, null, 2));
    log(`done in ${Math.round((Date.now() - t0) / 1000)} s`);
}

function readme(platform) {
    const exe = platform === 'win32' ? `${NAME}.exe` : NAME;
    return `SBS - Sandbox Simulator (desktop app)
=====================================

1. Keep this whole folder together (the program needs every file in it).
2. Double-click ${exe} to start.
${platform === 'win32' ? `3. The first time, Windows may show "Windows protected your PC". The app is not signed with a
   paid certificate, so Windows does not know it yet. Click "More info", then "Run anyway".
` : ''}
In the launcher, pick an edition:
  HD    - 16 GB RAM and a good graphics card (2K textures and many more models, streamed in;
          its files are in resources\hd-assets: keep them)
  Full  - computers with 16 GB of memory or more
  Light - computers with 8 GB of memory
  Mini  - laptops with 4 GB of memory
Tick "Start straight into this edition next time" to skip the launcher.

Keys: F11 full screen, Ctrl+Shift+L back to the launcher.
Saves are kept on this computer (in your user profile, not in this folder), separately for
each edition, and stay when you delete or replace this folder.
`;
}

// (round 31: run only as a program; the tests import the staging lists above without building)
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error('[build-app] FAILED:', e.message); process.exit(1); });
