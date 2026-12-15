// SBS - Sandbox Simulator (the browser edition). Start-up: check WebGL, build the island while a
// loading bar fills, then the title screen over a slow flight round Downtown.

import { installDrawSort } from './render/drawsort.js';
import './core/fastmath.js';      // (Math.hypot without garbage: before anything runs)
import * as THREE from 'three';
import { loadSettings, qualityOf, hasSave, storageReady, outputDpr } from './core/settings.js';
import { AutoTune } from './core/autotune.js';
import { Input } from './core/input.js';
import { UI } from './ui/ui.js';
import { World } from './world/world.js';
import { preloadMiami } from './world/miami/data.js';
import { optStart } from './assets/optpack.js';
import { Game } from './game/game.js';
import { GameAudio } from './audio/audio.js';
import { SoundTest } from './ui/soundtest.js';
import { runStudio } from './game/studio.js';
import { loadPeoplePack } from './game/humanpack.js';
import { loadCarModels } from './vehicles/carglb.js';
import { loadCarAo } from './vehicles/carao.js';
import { lookStart } from './assets/lookpack.js';
import { packsStart } from './assets/packs.js';
import { carPackStart } from './assets/carpack.js';
import { loadVehicleModels } from './vehicles/vehglb.js';
import { loadWorldModels } from './world/worldmodels.js';
import { loadBuildingKit } from './world/kit/pieces.js';
import { MINI } from './core/edition.js';
import { registerR30 } from './world/kit/r30.js';
import { prebuild } from './vehicles/carprebuild.js';
import { loadPbr } from './world/pbr/pbr.js';
import { Post } from './world/pbr/post.js';
import { installCsm } from './render/csm.js';
import { installGpuMem } from './render/gpumem.js';
import { installGlLimits } from './render/gllimits.js';
import { MINI_RETRO_LOOK } from './core/edition.js';
const MINI_720 = window.__NH_EDITION === 'mini';      // (round 29: the Mini edition draws at 720p at most)

async function main() {
    await storageReady();      // before the first read of settings or a save (see settings.js)
    if (/soundtest/i.test(window.location.hash)) {
        // the sound test on its own (SBS-SandboxSimulator.html#soundtest): no island is built
        const settings = loadSettings();
        const ui = new UI(settings, () => {});
        const audio = new GameAudio(settings);
        const test = new SoundTest(ui, settings, () => audio);
        test.standalone = true;
        ui.hideAll();
        window.__NH_started = true;
        test.show();
        return;
    }
    if (!window.__NH_webgl2) return;     // boot.js has already explained
    const canvas = document.getElementById('view');
    const settings = loadSettings();
    delete settings.firstRunSoftware;
    // first start: settings chosen for this device (measured once the island stands)
    const tuner = new AutoTune(settings);
    tuner.prepare();
    const quality = qualityOf(settings);
    let renderer;
    try {
        // (the canvas itself is never multisampled: the scene is drawn into the pipeline's own targets)
        renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
        installDrawSort(renderer);      // (round 16: big occluders first, then nearest first: less overdraw)
    } catch (e) {
        window.__NH_fatal('WebGL could not be started',
            'The browser has WebGL 2 but refused to create a drawing context for the game. Close other tabs that use 3D, update the graphics driver, or restart the browser.',
            String(e && e.stack || e));
        return;
    }
    // (r15 polish, the Mini edition) textures filtered with at most 2x anisotropy instead of 4-8x: on an Intel UHD 6xx
    // each extra tap at a grazing angle costs memory bandwidth the chip does not have (software-drawn frame -7 %)
    if (window.__NH_EDITION === 'mini') { const cap = renderer.capabilities, max = cap.getMaxAnisotropy(); cap.getMaxAnisotropy = () => Math.min(2, max); }
    installGpuMem(renderer);    // the ledger of everything put on the graphics card (render/gpumem.js)
    installCsm();               // cascaded shadows: two shader chunks, before any material is compiled (render/csm.js)
    installGlLimits(renderer);  // this chip's texture limits, and a refused shader said out loud (render/gllimits.js)
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x0b1d4d);
    let lostTimer = 0;
    canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        const saved = game ? game.contextLost() : false;
        // (the browser usually gives the context back within a second or two: the player is told to reload only if it does not)
        clearTimeout(lostTimer);
        lostTimer = setTimeout(() => window.__NH_fatal('The graphics context was lost',
            'The browser or the graphics driver reset the 3D drawing and did not give it back. Reload the page to continue. ' +
            (saved ? 'Your game was saved just now.' : 'Progress up to your last save is kept in this browser.'), ''), 6000);
        try { if (game && game.ui) game.ui.message('The graphics card was reset: getting the picture back...', 5); } catch (x) { /* only a message */ }
    });
    canvas.addEventListener('webglcontextrestored', () => {
        clearTimeout(lostTimer);
        const box = document.getElementById('fatal');
        if (box) box.className = 'hidden';
        try { if (game && game.resumeLoop()) game.ui.message('The picture is back.', 3); } catch (x) { /* only a message */ }
    });

    await packsStart();         // (round 31) the four optional packs, if any: headers checked, nothing else read (assets/packs.js)
    await lookStart(settings);  // (round 24) the Look and Content packs, Light and Mini only, if installed (assets/lookpack.js)
    await loadPeoplePack();     // the human meshes, clothes and skins, if the build embedded them (game/humanpack.js)
    loadCarAo();                // shading baked in Blender for the generated cars (vehicles/carao.js)
    await loadVehicleModels();  // the helicopter, aircraft and boat modelled in Blender (vehicles/vehglb.js)
    await loadCarModels();      // car models from files, if the build embedded any (vehicles/carglb.js)
    await carPackStart();       // (round 31) the car bodies the Full Content pack carries, if installed (assets/carpack.js)
    await loadWorldModels();    // street furniture and trees made in Blender, if the build embedded them (world/worldmodels.js)
    if (!MINI) registerR30();      // (round 30: the kit's new pieces, numbered after every city's own: world/kit/r30.js)
    await loadBuildingKit();    // the building kit's models (world/kit/pieces.js), if the build embedded them
    // #studio: a bare stage for looking at the vehicles and people (game/studio.js)
    if (/^#studio/.test(window.location.hash)) { runStudio(renderer, canvas); return; }

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(62, 1, 0.3, Math.max(quality.drawDistance * 1.6, 16000));
    const ui = new UI(settings, (key) => { tuner.manual(key); if (game) game.applySettings(key); });
    ui.show('loading');
    const input = new Input(canvas);
    input.sensitivity = settings.sensitivity;
    input.invertY = settings.invertY;

    let lastRatio = 0, lastW = 0, lastH = 0;
    const resize = () => {
        const w = window.innerWidth, h = window.innerHeight;
        // (round 25: Settings, Output '1440' holds the canvas at 1440p class whatever the display scaling: core/settings.js outputDpr)
        let dpr = outputDpr(settings, w, h, window.devicePixelRatio || 1, quality.dprCap);
        // (round 29, the Mini edition) the canvas is never more than 1280 x 720 (the window's shape kept inside that box) and
        // the browser scales it to the window: the game draws at 720p on a Chromebook whatever its screen or display
        // scaling; a smaller window is drawn at its own size (in its physical pixels, up to 720p)
        // (round 29, the Mini edition's Retro look) the canvas itself is 480 x 270 or 640 x 360 (Settings, "Retro pixel size") and the
        // browser stretches it with square pixels (image-rendering: pixelated, set below)
        if (MINI_RETRO_LOOK) { const ph = String(settings.retroPx) === '360' ? 360 : 270, pw = Math.round(ph * 16 / 9); dpr = Math.min(window.devicePixelRatio || 1, (pw + 0.999) / Math.max(1, w), (ph + 0.999) / Math.max(1, h)); }
        else if (MINI_720) dpr = Math.min(window.devicePixelRatio || 1, 1280.999 / Math.max(1, w), 720.999 / Math.max(1, h));      // (the canvas's size is the whole pixels under w and h times this: never over 1280 x 720, and 1366 x 768 gives 1280 x 720, not 1280 x 719)
        const post = game && game.post, dyn = post && post.dynamicResolution;
        // the canvas keeps the screen's size; the resolution scale (the setting, automatic
        // resolution, the quality level's own share) only sets how much of the pipeline's
        // targets is drawn, and the last pass scales that up and sharpens it
        // (round 19) supersampling (Settings, Picture: 125 %, 150 %, 200 %): the canvas holds that many times the screen's
        // pixels in each direction and the browser scales it down to the window; the level's pixel budget below is the
        // screen's, so the scene really is drawn larger (a strong graphics card's choice)
        const ss = dyn && post.fx ? post.fx.supersample || 1 : 1;
        const ratio = dyn ? dpr * ss : dpr * (game ? game.resScale : settings.resScale);
        if (dyn) {
            // and never more pixels than the level's budget (fx.pixels): a high-density
            // laptop screen is not drawn at four times the cost of a 1080p one
            const px = w * h * dpr * dpr, cap = post.fx.pixels ? Math.sqrt(post.fx.pixels / Math.max(1, px)) : 1;
            // (game.boost: room to spare, game.js boostStep: more pixels, never more than the picture's own size, and the level's pixel budget moves with it)
            const bo = game.boost || 1;
            // (round 20: dynamic resolution's factor on top, core/dynres.js)
            const dr = game.dynRes && game.dynRes.on ? game.dynRes.scale : 1;
            post.setScale(Math.min(game.resScale * (post.fx.renderScale || 1) * bo, cap * bo) * dr);
        }
        // (setting a canvas's size, even to what it is, throws its picture away: only when it changed)
        let changed = false;
        // (round 28: or the canvas is not that size: something else set it, as photo mode or a test can, and it stayed)
        if (ratio !== lastRatio || w !== lastW || h !== lastH || canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) {
            lastRatio = ratio; lastW = w; lastH = h;
            renderer.setPixelRatio(ratio);
            renderer.setSize(w, h, false);
            changed = true;
        }
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
        // the HUD grows on tall screens
        const hud = document.getElementById('hud');
        if (hud) hud.style.setProperty('--hud', String(Math.min(1.6, Math.max(1, h / 900)).toFixed(3)));
        if (game) game.pauseDraw = 3;       // (a paused game draws the world again after a resize)
        return changed;     // (false when only the scene's share of the targets moved: automatic resolution costs nothing)
    };
    let game = null;
    if (MINI_RETRO_LOOK) canvas.style.imageRendering = 'pixelated';      // (round 29: square pixels, no smoothing, when stretched)
    window.addEventListener('resize', resize);
    resize();

    await preloadMiami();       // (the Miami quarter's map data, unpacked before the plan of the land is made)
    await optStart();           // (round 31) the Optimization pack's data for this city, if installed (assets/optpack.js)
    const world = new World(renderer, scene, quality, 1);
    // the embedded textures and props first (nothing to do in a lite build)
    const pbr = await loadPbr(renderer, settings, (f, t) => ui.progress(0.3 + f * 0.2, t));
    const base = pbr.ready ? 0.5 : 0;
    await world.build((f, t) => ui.progress(base + f * (1 - base), t));
    game = new Game({ renderer, scene, camera, world, ui, input, settings, quality, canvas, resize });
    game.post = new Post(renderer, quality);
    game.post.attach(game);
    game.gpuMem = renderer.gpuMem;
    await game.init((f, t) => ui.progress(f, t));
    // the sound's synthesised samples and reverbs are finished behind the loading screen
    // (left to run on, each was a task of 35 to 90 ms in the first seconds of play)
    if (game.audio && game.audio.ready) {
        const t0 = performance.now();
        await Promise.race([game.audio.ready, new Promise((r) => setTimeout(r, 6000))]);
        window.__NH_audioWait = performance.now() - t0;
    }
    ui.progress(1, 'Ready');
    window.__NH_started = true;
    window.__NH = game;   // for the automated test and the curious
    game.prebuild = prebuild;
    resize();
    game.toTitle(hasSave());
    game.run();
    tuner.attach(game, ui);
    new SoundTest(ui, settings, () => game.audio);
    // menu buttons click (and the first click starts the sound, as browsers require)
    document.addEventListener('click', (e) => {
        if (!e.target.closest || !e.target.closest('button')) return;
        game.audio.resume();
        game.audio.click();
    });
    tuner.start();
    // after "Restart now to apply" in the settings: carry on where the player was
    let resume = null;
    try { resume = sessionStorage.getItem('sbs.resume'); sessionStorage.removeItem('sbs.resume'); } catch (e) { resume = null; }
    if (resume === '1' && hasSave()) game.startGame(true);
    // (round 21) after a flight from another city: carry on with this city's game, or start one
    let arrive = null;
    try { arrive = sessionStorage.getItem('sbs.arrive'); sessionStorage.removeItem('sbs.arrive'); } catch (e) { arrive = null; }
    if (arrive === 'play' && resume !== '1') game.startGame(hasSave());
}

main().catch((e) => {
    window.__NH_fatal('SBS - Sandbox Simulator could not start', 'Something went wrong while the island was being built. Try reloading the page, choosing a lower picture quality, or another browser.', String(e && e.stack || e));
});
