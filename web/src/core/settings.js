// (round 26: imported for the Mini edition's look only; core/mini26.js imports nothing)
import { MINI_MODERN, MINI_RETRO } from './mini26.js';
// Settings and saved progress, kept in localStorage. Every access is wrapped: a private
// window or blocked storage simply means nothing is remembered, never an error.

// (antialias: the scene target is multisampled; every level smooths edges with FXAA, see PASSES)
// dprCap: how many drawn pixels per screen pixel at most. A laptop set to 150 % or 200 %
// display scaling reports 1.5 or 2; drawing at that density costs 2.25 to 4 times the
// pixels for a difference few can see at this distance from the screen. The scene itself
// is drawn below that (PASSES renderScale and pixels) and scaled up by the last pass.
// (round 9: the shares of render/taa.js UPSCALE, kept here too so that this file imports nothing)
export const UPSCALE_SHARE = { off: 0, quality: 0.77, balanced: 0.67, performance: 0.5, ultraperf: 0.33, hq: 0.67, native: 1 };      // (round 20: Ultra Performance)
// (round 19) the upscaling choices that run the temporal resolve's higher-quality mode (render/taa.js: lock on thin
// detail, disocclusion by depth and by motion, Lanczos-style reconstruction, a stronger final sharpen)
export const UPSCALE_HQ = { hq: true, native: true };
// (round 19) Settings, Picture, Colour: the looks (render/colorlut.js builds each as a 3D table the last pass reads)
export const COLOR_PRESETS = ['natural', 'miami', 'film', 'vivid', 'noir'];
export const COLOR_NAMES = { natural: 'Natural', miami: 'Warm "Miami"', film: 'Film', vivid: 'Vivid', noir: 'Noir (black and white)' };

export const QUALITY = {
    // Very low: for weak integrated graphics (Intel HD 620 class). What is built into the
    // island (the caps, textures, water) is Low's, so Low and Very low change into each
    // other in play without a restart; what is drawn is far less (draw distance, trees,
    // props, the passes, the people and the traffic: see PASSES and game.applySettings).
    verylow: { resScale: 0.55, shadows: false, shadowSize: 1024, shadowRange: 60, drawDistance: 450, textureSize: 256, treeNear: 45, treeNearCap: 500, treeFarCap: 5000, propRadius: 55, propCap: 1500, plainCap: 16000, waterDetail: 64, antialias: false, dprCap: 1 },
    low: { resScale: 0.6, shadows: false, shadowSize: 1024, shadowRange: 70, drawDistance: 700, textureSize: 256, treeNear: 70, treeNearCap: 500, treeFarCap: 5000, propRadius: 110, propCap: 1500, plainCap: 16000, waterDetail: 64, antialias: false, dprCap: 1 },
    medium: { resScale: 0.8, shadows: true, shadowSize: 1024, shadowRange: 80, drawDistance: 850, textureSize: 512, treeNear: 85, treeNearCap: 700, treeFarCap: 5000, propRadius: 110, propCap: 1800, plainCap: 22000, waterDetail: 80, antialias: false, dprCap: 1 },
    // (round 8: High and Ultra draw further, with more near trees and street furniture; High draws a multisampled
    // scene (antialias: MSAA and alpha-to-coverage on leaves and fences). Ultra draws at the window's own size with
    // FXAA: with MSAA on, Ultra took the software renderer of the build machine past 8 GB, so it is left off there
    // until it is measured on a real graphics chip)
    high: { resScale: 1.0, shadows: true, shadowSize: 2048, shadowRange: 130, drawDistance: 1300, textureSize: 512, treeNear: 145, treeNearCap: 1500, treeFarCap: 10000, propRadius: 185, propCap: 3400, plainCap: 44000, waterDetail: 112, antialias: true, dprCap: 1 },
    ultra: { resScale: 1.0, shadows: true, shadowSize: 2048, shadowRange: 200, drawDistance: 1650, textureSize: 512, treeNear: 190, treeNearCap: 2200, treeFarCap: 13000, propRadius: 230, propCap: 4400, plainCap: 50000, waterDetail: 128, antialias: false, dprCap: 1.5 },
    // (the HD edition, desktop only: Ultra and more. Larger and sharper shadow maps reaching further, a
    // further draw distance with more of the far land in full detail, denser trees and props near the
    // camera, finer water; the HD pack's textures and models stream in on top (assets/hdstream.js).
    // core/autotune.js chooses it only on a strong machine: 16 GB or more and a graphics card)
    hd: { resScale: 1.0, shadows: true, shadowSize: 4096, shadowRange: 300, drawDistance: 2200, textureSize: 1024, treeNear: 260, treeNearCap: 3600, treeFarCap: 20000, propRadius: 300, propCap: 7000, plainCap: 70000, waterDetail: 160, antialias: false, dprCap: 2 },
};
// (the HD level exists in the HD edition only: elsewhere a saved 'hd' reads as Ultra)
const HD_EDITION = typeof window !== 'undefined' && window.__NH_EDITION === 'hd';
if (!HD_EDITION) delete QUALITY.hd;
// (round 15, "Potato": the Mini edition's Very low draws far less - fewer trees, props and plain buildings near,
// smaller generated textures, coarser water: about half the triangles of Very low)
// (round 26) the Mini edition's two looks (core/mini26.js, which imports nothing either): Classic is rounds 15 to 25's very low
// "Potato"; Modern (the default) draws Medium's lit pipeline with the trims below, held at 27 a second by the frame guard
const MINI_ED = typeof window !== 'undefined' && window.__NH_EDITION === 'mini';
export const MINI_MODERN_ON = MINI_ED && MINI_MODERN;
export const MINI_RETRO_ON = MINI_ED && MINI_RETRO;
if (MINI_MODERN_ON) Object.assign(QUALITY.medium, {
    // (round 29, for Intel UHD 600 class chips: fewer near trees, whose cut-out leaves are drawn over each other (35 m, was 45), props to 40 m (was 50))
    resScale: 0.85, shadows: true, shadowSize: 512, shadowRange: 45, drawDistance: 380, textureSize: 256, treeNear: 35, treeNearCap: 120, treeFarCap: 900,
    propRadius: 40, propCap: 600, plainCap: 7000, waterDetail: 48, antialias: false, dprCap: 1,
});
if (MINI_ED) Object.assign(QUALITY.verylow, {
    drawDistance: 200, resScale: 0.5, textureSize: 128, treeNear: 0, treeNearCap: 0, treeFarCap: 0, propRadius: 32, propCap: 500, plainCap: 6000, waterDetail: 32,
});


// What each quality level switches on in the frame pipeline (web/src/render/). One
// entry per pass; the player's own choices in the settings go over them (qualityOf).
//   msaa         samples of the scene target (High 2 since round 8; none elsewhere: FXAA smooths edges)
//   fxaa         edge smoothing after tone mapping
//   ssao         samples of ambient occlusion (0: off)
//   bloom        levels of the bloom chain (0: off)
//   exposure     the picture's brightness follows the scene
//   renderScale  the share of the picture's size the scene is drawn at (on top of the
//                resolution scale); the last pass scales it up and sharpens it
//   pixels       at most this many pixels are drawn in the scene, whatever the screen
//                (about 1080p times renderScale squared): the scale goes down to meet it
//   cullPx       single small meshes under this many pixels across (in a 1080-line
//                picture) are not drawn (render/instcull.js)
//   cascades     shadow cascades from the sun (0: none, up to 3), shadowFar how far they
//                reach (m), shadowSize the three maps, shadowEvery: cascade i is redrawn
//                every n-th frame (the last one with buildings only)
//   reflections  'planar': the scene mirrored in wet roads; 'env': the sky probe only
//                reflScale the mirror's size against the picture, reflEvery every n-th frame
//   envSize      the reflection probe's sharpest level (cube face)
//   motionFx     vignette and chromatic aberration that grow with speed
//   drops        rain drops on the lens in heavy rain
//   refraction   the sea shows what is under it, bent
//   taa          (round 9) temporal upscaling: the share of the canvas the scene is drawn at, rebuilt to full size
//                from several jittered frames (render/taa.js); 0 off. Settings, Upscaling chooses it ('auto': this)
//   verylow only: simpleSky (the sky without clouds and stars: a fixed cost), farLite
//                (the far ring's land only, no skyline), lampLights (how many of the
//                street lamps nearest the camera light the world; render/nightlights.js),
//                envFrozen (the reflection probe is drawn once at load and never again),
//                beams (only this many of the activity markers' columns of light, the nearest),
//                trimCars (a physical car's cockpit pieces and brake calipers left out when seen from outside)
// Low and Medium freeze the probe too (envFrozen): its refresh was 80-90 ms on an Intel HD 620.
// (round 19, the look; every one of these is a number or a switch: nothing is compiled when it changes)
//   aniso        texture filtering at a slant (anisotropic), up to what the graphics chip offers
//   specAA       specular anti-aliasing: bumpy, shiny surfaces far away get rougher instead of sparkling (0..1)
//   ssr          screen-space reflections: steps of the half-size trace (0 off); ssrWet: only while the ground is wet
//   probes       a local reflection probe round the camera (box-projected), refreshed one face at a time
//   shafts       light shafts and sunlit haze (quarter size), samples along each ray (0 off)
//   softShadow   wider, softer shadow edges that grow with the distance to what casts them (PCSS style); 0 off
//   sunContact   contact shadows: a short march towards the sun in the depth (samples, 0 off)
//   xLights      the night's extra lights (neon signs, cars' headlights) in one fixed list (0 off)
//   heat         heat haze over hot, dry roads at midday
//   taaHQ        the temporal resolve's tuning (velocity-weighted history, reactive pixels): on wherever it runs
export const PASSES = {
    verylow: { taa: 0, renderScale: 0.8, pixels: 400000, cullPx: 24, fxaa: false, ssao: 0, bloom: 0, exposure: false, cascades: 0, shadowFar: 60, shadowSize: [1024, 1024, 1024], shadowEvery: [1, 2, 4], reflections: 'env', reflScale: 0.25, reflEvery: 2, envSize: 64, motionFx: false, drops: false, refraction: false, simpleSky: true, farLite: true, lampLights: 3, envFrozen: true, moonShadows: false, beams: 4, trimCars: true,
        aniso: 0, specAA: 0, ssr: 0, probes: false, shafts: 0, softShadow: 0, sunContact: 0, xLights: 0, heat: false },
    low: { taa: 0, renderScale: 0.85, pixels: 550000, cullPx: 10, fxaa: true, ssao: 0, bloom: 0, exposure: true, cascades: 0, shadowFar: 60, shadowSize: [1024, 1024, 1024], shadowEvery: [1, 2, 4], reflections: 'env', reflScale: 0.25, reflEvery: 2, envSize: 128, motionFx: true, drops: false, refraction: false, lampLights: 4, envFrozen: true, moonShadows: false,
        aniso: 4, specAA: 0.6, ssr: 0, probes: false, shafts: 0, softShadow: 0, sunContact: 0, xLights: 2, heat: false },
    medium: { mblur: true, taa: 0.67, renderScale: 0.85, pixels: 1000000, cullPx: 5, fxaa: true, ssao: 0, bloom: 4, exposure: true, cascades: 2, shadowFar: 100, shadowSize: [1024, 1024, 1024], shadowEvery: [1, 3, 4], reflections: 'env', reflScale: 0.25, reflEvery: 2, envSize: 128, motionFx: true, drops: false, refraction: true, lampLights: 4, envFrozen: true, moonShadows: false,
        aniso: 8, specAA: 1, ssr: 10, ssrWet: true, probes: false, shafts: 8, softShadow: 0, sunContact: 0, xLights: 4, heat: true },
    high: { mblur: true, taa: 0.77, renderScale: 0.9, pixels: 1800000, msaa: 2, cullPx: 2, fxaa: true, ssao: 8, ssaoDiv: 3, bloom: 5, exposure: true, cascades: 3, shadowFar: 200, shadowSize: [2048, 2048, 1024], shadowEvery: [1, 2, 4], reflections: 'planar', reflScale: 0.25, reflEvery: 2, envSize: 256, motionFx: true, drops: true, refraction: true, lampLights: 4, moonShadows: true,
        aniso: 16, specAA: 1, ssr: 16, probes: true, shafts: 12, softShadow: 1.3, sunContact: 8, xLights: 8, heat: true },
    ultra: { mblur: true, taa: 0.77, renderScale: 1.0, pixels: 2400000, cullPx: 1.5, fxaa: true, ssao: 12, bloom: 6, exposure: true, cascades: 3, shadowFar: 320, shadowSize: [4096, 2048, 2048], shadowEvery: [1, 2, 4], reflections: 'planar', reflScale: 0.34, reflEvery: 1, envSize: 256, motionFx: true, drops: true, refraction: true, lampLights: 4, moonShadows: true,
        aniso: 16, specAA: 1, ssr: 24, probes: true, shafts: 16, softShadow: 1.7, sunContact: 10, xLights: 12, heat: true },
    // HD: three cascades at 4096 px each reaching 380 m and redrawn more often, a sharper wet-road mirror drawn
    // every frame at half the picture's size, a 512 px reflection probe, more occlusion samples, more lamps
    hd: { mblur: true, taa: 0.77, renderScale: 1.0, pixels: 3600000, cullPx: 1, fxaa: true, ssao: 16, bloom: 6, exposure: true, cascades: 3, shadowFar: 380, shadowSize: [4096, 4096, 4096], shadowEvery: [1, 1, 2], reflections: 'planar', reflScale: 0.5, reflEvery: 1, envSize: 512, motionFx: true, drops: true, refraction: true, lampLights: 6, moonShadows: true,
        aniso: 16, specAA: 1, ssr: 24, probes: true, shafts: 16, softShadow: 1.4, sunContact: 10, xLights: 12, heat: true },
};
// (round 22) motion vectors for what sways in the wind and for the water's waves (render/motionsway.js): High and up
for (const k of ['high', 'ultra', 'hd']) PASSES[k].swayMv = true;
// (round 25) the "Laptop: 1440p at 45" preset (core/bestpick.js laptopPreset): what it trims from the level so that a modern
// integrated chip (Intel Arc 140V class: shared memory, about a quarter of a desktop card's bandwidth) holds 45 a second at
// 1440p. Each trim is one the eye hardly sees at that size: the nearest shadow map at 2048 (the soft-shadow filter blurs the
// edge past the difference), the wet-road mirror and the far cascades redrawn every second frame, fewer occlusion and
// reflection steps (the temporal resolve smooths their noise), and no more drawn pixels than 2.0 million (dynamic
// resolution may still lower that). Lamps, lights, draw distance, textures, trees, people and traffic are kept.
export const LAPTOP_TRIM = {
    ultra: { shadowSize: [2048, 2048, 2048], reflEvery: 2, ssr: 16, ssao: 10, pixels: 2000000 },
    hd: { shadowSize: [4096, 2048, 2048], shadowEvery: [1, 2, 4], reflScale: 0.34, reflEvery: 2, ssao: 12, ssr: 16, pixels: 2000000 },
};
// (round 25) Settings, Picture, "Output": the canvas's own size. 'auto': the level's pixel ratio cap (QUALITY dprCap);
// '1440': at most OUTPUT_PX pixels (2560 x 1600, "1440p class") on any screen, whatever the display scaling.
export const OUTPUT_PX = { '1080': 1920 * 1200, '1440': 2560 * 1600 };
export function outputDpr(settings, w, h, dpr, dprCap) {
    const o = settings && OUTPUT_PX[settings.outputRes];
    if (!o) return Math.min(dpr, dprCap);
    return Math.max(0.5, Math.min(dpr, Math.sqrt(o / Math.max(1, w * h))));
}
// (round 30, sbs-r30-graphics) Settings, Picture: anti-aliasing and texture quality.
//   taa   temporal anti-aliasing: every pixel drawn, edges rebuilt from several jittered frames (the steadiest on wires,
//         railings and far edges; a little softer in fast motion)
//   msaa  four samples per pixel on the scene's edges, then FXAA on what is left (shader edges, leaves): sharp and
//         stable, but four times the scene target's memory
//   fxaa  one cheap pass over the finished picture: smooth edges, some shimmer on thin lines in motion
//   off   nothing: the sharpest and the most jagged
export const AA_MODES = ['auto', 'taa', 'msaa', 'fxaa', 'off'];
// texture quality: the tier of the photographic textures (assets/textures.js TEXTURE_TIERS) and the painted ones' size
export const TEX_TIER_OF = { low: 0, medium: 1, high: 2, ultra: 3 };
const TEX_SIZE_OF_TIER = [256, 512, 512, 1024];
const LEVEL_TEX_TIER = { verylow: 0, low: 0, medium: 1, high: 2, ultra: 3, hd: 3 };
// (round 30, second pass) the Light edition, for 8 GB machines, takes one tier smaller at each level by default (Medium the
// 256 px set, High 512, Ultra 1024): measured on the shipped Light file at High, 737 MB of graphics memory with tier 2 and
// 628 MB with tier 1; at Medium 520 MB and 438 MB. Settings, Texture quality still chooses any tier by hand.
const LIGHT_TEX_TIER = { verylow: 0, low: 0, medium: 0, high: 1, ultra: 2 };
const LIGHT_ED = typeof window !== 'undefined' && window.__NH_EDITION === 'light';
// (assets/textures.js textureTier() is this: a tier set by the tests or the device first, then the choice, then the level's)
export function texTierOf(settings) {
    const t = settings && settings.textureTier;
    if (Number.isInteger(t) && t >= 0 && t <= 3) return t;
    if (!MINI_ED && settings && TEX_TIER_OF[settings.textures] !== undefined) return TEX_TIER_OF[settings.textures];
    return (LIGHT_ED ? LIGHT_TEX_TIER : LEVEL_TEX_TIER)[settings && settings.quality] ?? 2;
}
if (!HD_EDITION) delete PASSES.hd;// (round 15, "Potato": no lamp lights (each light the shader adds costs every pixel), two marker beams, a tiny probe)
if (typeof window !== 'undefined' && window.__NH_EDITION === 'mini') Object.assign(PASSES.verylow, { lampLights: 0, beams: 2, envSize: 32, renderScale: 1, potato: true });
// (round 26) Mini Modern: what gives the most look for each millisecond on a weak chip. Kept: one sun shadow cascade (60 m,
// redrawn every frame; the static world's shadows are baked), bloom (3 levels), the exposure and tone mapping with the
// natural grade, FXAA, the sky with clouds and its reflection on glass, water and car paint (64 px probe), four street
// lamps lighting the road at night and the night's extra lights (neon, headlights), the painted textures' normal and
// roughness detail. Left out: temporal upscaling (its history costs a full-size target; the 'sharp' resample instead),
// motion blur, screen-space reflections, light shafts, ambient occlusion (the facades carry baked occlusion), heat haze
// and the sea's refraction.
if (MINI_MODERN_ON) Object.assign(PASSES.medium, {
    mblur: false, taa: 0, renderScale: 1, pixels: 921600, cullPx: 10, fxaa: false, ssao: 0, bloom: 2, exposure: true, cascades: 1, shadowFar: 45,
    shadowSize: [512, 512, 512], shadowEvery: [2, 2, 4], reflections: 'env', reflScale: 0.25, reflEvery: 2, envSize: 64, motionFx: false, drops: false,
    refraction: false, lampLights: 2, envFrozen: true, moonShadows: false, beams: 4, trimCars: true, aniso: 2, specAA: 1, ssr: 0, ssrWet: false,
    probes: false, shafts: 0, softShadow: 0, sunContact: 0, xLights: 2, heat: false, simpleSky: false, farLite: true,
});
// (round 19) the desktop HD edition (window.__NH_EDITION 'hd', branch sbs-hd-assets) builds on the Full edition's code and
// is treated as Full: its Ultra is Full's Ultra


// What one frame may cost at each level, everything counted (shadow cascades, the
// wet-road mirror, the post-processing passes): what a mid-range laptop graphics chip
// draws at 1080p within a 60 fps frame. web/test/budget.mjs measures views against it.
// The game's own work in a frame (web/test/budget.mjs --script 1, stutter.mjs): scriptMs
// the median script time of a frame driving through the city with nothing drawn, over8
// how many frames a minute may take over 8 ms, worstMs the longest one, allocKB the
// garbage a frame leaves (lite build, as stutter.mjs measures it, its own instruments
// included). Times are the build machine's, with room in them: about twice what the legs
// of stutter.mjs measured when the budgets were set (frames over 8 ms a minute 28, 48, 72
// and 90 at Very low to High; the longest 19 to 27 ms; 208 to 461 KB a frame).
export const BUDGET = {
    verylow: { calls: 100, triangles: 250000, scriptMs: 3, over8: 60, worstMs: 45, allocKB: 300 },
    low: { calls: 120, triangles: 400000, scriptMs: 3.5, over8: 90, worstMs: 45, allocKB: 450 },
    medium: { calls: 150, triangles: 600000, scriptMs: 4, over8: 130, worstMs: 50, allocKB: 480 },
    high: { calls: 200, triangles: 1000000, scriptMs: 4.5, over8: 160, worstMs: 55, allocKB: 600 },
    ultra: { calls: 250, triangles: 1500000, scriptMs: 5.5, over8: 200, worstMs: 60, allocKB: 700 },
};

export const DEFAULTS = {
    quality: 'high',
    neuralVoice: 'on',     // round 22: neural voices (src/audio/neuralvoice): 'on' | 'off'
    aiTex: 'on',           // round 20: AI texture enhancement (src/assets/aiupscale): 'on' | 'off'
    resScale: 1.0,
    shadows: true,
    drawDistance: 1400,
    effects: 'full',
    traffic: 1.0,
    people: 1.0,
    volume: 0.8,
    music: 0.5,            // Music volume: the radio and the score
    voices: 0.9,           // Voices volume: spoken lines (people, police, missions, the DJs)
    sfxVolume: 1,          // (round 11) Effects volume: engines, guns, crashes, people (audio.js)
    ambienceVolume: 1,     // (round 11) Ambience volume: the place's beds and the crowd's murmur
    background: 'pause',   // (round 20) the window on screen but not in use: 'pause' (paused, a frame five times a second) or 'run' (keeps running); hidden, the game always stops (core/background.js)
    bgMusic: false,        // (round 20) a music link keeps playing while the game is in the background
    audioBuffer: 'stable', // (round 18) the sound's output buffer: low (about 10 ms), stable (about 60 ms), extra (the browser's playback size); audio/audio.js
    sensitivity: 1.0,
    weather: 'auto',       // 'auto' is Dynamic (the simulation), or one kind held everywhere (world/weather/sim.js KIND_IDS)
    wxv: 2,                // (settings saved before the weather's version 2 are looked at once: loadSettings)
    season: 'auto',        // auto (the calendar), spring, summer, autumn, winter
    disasters: 'rare',     // off, rare, often
    hurricanes: 'season',  // off, rare, season, often: how often a hurricane comes by itself (game/disasters, sbs-r11-storm)
    dayMinutes: 12,
    invertY: false,
    autoRes: true,
    mph: false,
    softBody: true,        // SOFT-BODY HOOK (optional): node-and-beam physics for the player's car and those near it
    softBodySoftness: 1.5, // how easily the bodywork bends (1 the solver's own default, 2 very soft)
    crashDetail: 'auto',   // 'auto' (Simple at Low and Very low, Full above) | 'simple' | 'full': see crashDetailOf() below
    blood: true,
    // the frame pipeline's passes: 'auto' follows the quality level (PASSES above)
    ssao: 'auto',          // 'auto' | 'on' | 'off'
    bloom: 'auto',         // 'auto' | 'on' | 'off'
    fxaa: 'auto',          // 'auto' | 'on' | 'off'
    reflections: 'auto',   // 'auto' | 'planar' | 'env'
    upscaling: 'auto',     // (round 9) temporal upscaling: 'auto' (the level's) | 'off' | 'quality' | 'balanced' | 'performance' (render/taa.js) | (round 15) 'sharp' (edge-adaptive, no temporal pass)
    motionFx: true,        // vignette and colour fringes at speed
    motionBlur: 'auto',    // (r15 polish) a light camera motion blur: 'auto' (Medium and up), 'on', 'off' (never in Mini)
    packPeople: 'auto',    // (round 24) the Content pack's realistic people: 'auto' (on in Light, off in Mini: +200 MB of memory there), 'on', 'off' (assets/lookpack.js)
    lensDrops: true,       // rain drops on the lens (where the quality level has them)
    grain: false,          // film grain
    lensFx: false,         // round 31: Lens (a soft vignette, a faint edge fringe, a little more glow, all the time; never in Mini)
    hwOverlay: false,      // round 31: the hardware monitor's line in the corner (core/hwmon.js)
    hwEase: true,          // round 31: ease off (a smaller picture for a minute) when the PC is hot or slowing down
    frameFloor: 'gentle',  // the frame floor (core/floor.js): 'gentle' | 'strict' | 'off'
    floorTarget: 30,       // ... the frame rate it holds the slowest 1 % of frames at: 30 or 60
    fpsCap: 'auto',        // the frame rate: 'auto' (the highest even rate the device holds), 60, 45, 30, or 0 for every refresh
    fpv: 2,                // (settings saved before the frame rate's Automatic are looked at once: loadSettings)
    watchdog: true,        // round 31: the glitch watchdog frees a stuck player (game/watchdog.js)
    showFps: true,         // the frame counter in the corner of the screen (game.js)
    dynRes: 'auto',        // (round 20) dynamic resolution (core/dynres.js): 'auto' (on at Very low to Medium, at High and up once the cap is missed) | 'on' | 'off'
    perfGraph: false,      // (round 20) the frame-time graph (ui/framegraph.js; F3 shows and hides it)
    drv: 1,                // (round 20) settings saved before the one Dynamic resolution setting are looked at once (loadSettings)
    autoAim: true,         // pulling the trigger also aims down the sights (or the scope)
    autosave: 1,           // minutes between automatic saves (0: off; 1, 2, 5, 10)
    uiAnim: true,          // menu and HUD animation (the system's "reduce motion" switches it off too)
    navChevrons: true,     // a line of chevrons on the road ahead while a route is set
    crossStyle: 'auto',    // crosshair: auto (by weapon class), cross, dot, circle
    crossColor: 'white',   // white, aqua, gold, pink, green
    crossSize: 1,          // 0.7 to 1.6
    hitSound: true,        // a short tick when a shot lands on something that counts
    slowmo: 'normal',      // slow-motion moments (game/slowmo.js): 'off' | 'rare' | 'normal' | 'often'
    // ---- round 19 (sbs-r19-render): the look
    sharpness: 0.5,        // the last pass's contrast-adaptive sharpen, 0..1 (0.5: the level's own amount; 0 none, 1 twice it)
    colorPreset: 'natural',// the colour look (render/colorlut.js): natural, miami, film, vivid, noir
    supersample: 1,        // draw more pixels than the screen has and scale down: 1, 1.25, 1.5, 2 (strong graphics cards)
    aniso: 'auto',         // texture filtering at a slant: 'auto' (the level's) | 1 | 4 | 8 | 16
    ssr: 'auto',           // screen-space reflections: 'auto' | 'on' | 'off'
    shafts: 'auto',        // light shafts and sunlit haze: 'auto' | 'on' | 'off'
    localProbes: 'auto',   // the local reflection probe round the camera: 'auto' | 'on' | 'off'
    xLights: 'auto',       // neon and headlights that light what is round them: 'auto' | 'on' | 'off'
    softShadows: 'auto',   // soft shadow edges and contact shadows: 'auto' | 'on' | 'off'
    heliHover: true,       // (sbs-hd-vehicles) the helicopter's hover assist: holds height and levels itself (game/airsea/)
    // ---- round 25 (sbs-r25-render)
    outputRes: 'auto',     // the canvas's size: 'auto' (the level's pixel ratio cap) | '1080' | '1440' (OUTPUT_PX)
    // ---- round 30 (sbs-r30-ui): reading and seeing the interface (ui/ui.js applyLook)
    uiText: 1,             // the size of all the interface's text and the HUD: 0.9, 1, 1.15, 1.3
    subSize: 1,            // subtitles: 1, 1.2, 1.4 times their own size
    subBg: 'soft',         // subtitles' background: 'soft' (a light shade) | 'solid' (a dark box) | 'none'
    cbMarkers: false,      // colour-blind-safe colours for the map's markers and routes (Okabe-Ito), the objective's route dashed
    preset: '',            // a one-click preset that is on: '' | 'laptop1440' (its trims: LAPTOP_TRIM); a change of quality by hand clears it
    // ---- round 30 (sbs-r30-graphics)
    antiAliasing: 'auto',  // edge smoothing: 'auto' (the level's) | 'taa' (temporal, every pixel) | 'msaa' (4 samples + FXAA) | 'fxaa' | 'off' (AA_MODES)
    textures: 'auto',      // texture quality: 'auto' (the level's) | 'low' | 'medium' | 'high' | 'ultra' (TEX_TIER_OF); applies after a restart
};

// Storage keys. The game was called Neon Harbor before it was SBS - Sandbox Simulator:
// what an earlier version saved under the old keys is copied to the new ones once, at
// the first read (which is after storageReady(), see below), and left where it was.
const SKEY = 'sbs.settings.v1';
import { SAVE_SUFFIX, CITY } from './city.js';
// (round 21: each city has its own saved games: the key ends in the city's id; Miami's keys are what they always were)
const GKEY = 'sbs.save.v1' + SAVE_SUFFIX;            // the autosave slot; manual slots are GKEY + '.slot1' ...
const MKEY = 'sbs.migrated';
const OLD = [['neonharbor.settings.v1', SKEY], ['neonharbor.save.v1', GKEY]];
export const SAVE_SLOTS = ['auto', 'slot1', 'slot2', 'slot3'];
export const SLOT_NAMES = { auto: 'Autosave', slot1: 'Slot 1', slot2: 'Slot 2', slot3: 'Slot 3' };
const slotKey = (slot) => (slot === 'auto' || !slot ? GKEY : `${GKEY}.${slot}`);

// Why the last write failed: '' (it did not), 'full' or 'blocked'. Nothing fails
// silently: the game shows storageError() wherever a save was asked for.
let lastError = '';
export function storageError() { return lastError; }
export function storageErrorText() {
    return lastError === 'full' ? 'The browser\'s storage for this page is full: delete a save slot or export your save to a file'
        : lastError === 'blocked' ? 'This browser does not let the page store anything (a private window, or site data is blocked): export your save to a file instead' : '';
}

let migrated = false;
function migrate() {
    if (migrated) return;
    migrated = true;
    try {
        const ls = window.localStorage;
        if (ls.getItem(MKEY)) return;
        let any = false;
        for (const [from, to] of OLD) {
            const v = ls.getItem(from);
            if (v !== null && ls.getItem(to) === null) { ls.setItem(to, v); any = true; }
        }
        if (any || ls.getItem(SKEY) !== null) ls.setItem(MKEY, '1');
    } catch (e) { /* nothing to migrate where nothing can be stored */ }
}

function read(key) {
    migrate();
    try {
        const s = window.localStorage.getItem(key);
        return s ? JSON.parse(s) : null;
    } catch (e) {
        return null;
    }
}
function write(key, value) {
    migrate();
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
        lastError = '';
        return true;
    } catch (e) {
        lastError = e && (e.name === 'QuotaExceededError' || e.code === 22 || e.code === 1014) ? 'full' : 'blocked';
        return false;
    }
}
function remove(key) {
    try { window.localStorage.removeItem(key); lastError = ''; return true; } catch (e) { lastError = 'blocked'; return false; }
}

// Resolves when the page may first touch localStorage. Chromium now and then shows a page
// opened from a file an empty store if it touches storage in the first moments after a
// reload (the data is there again on the next reload): the game would start as if nothing
// had ever been saved. Measured on a bare file:// page: an empty store on 14 of 100
// reloads when read while the page loads or in its load event, on 0 of 100 two frames
// after the load event. Everything that reads settings or a save waits for this first.
export function storageReady() {
    return new Promise((resolve) => {
        const settle = () => {
            let done = false;
            const go = () => { if (!done) { done = true; resolve(); } };
            requestAnimationFrame(() => requestAnimationFrame(go));
            setTimeout(go, 300);        // a tab in the background draws no frames
        };
        if (document.readyState === 'complete') settle();
        else window.addEventListener('load', settle, { once: true });
    });
}

// True when the browser draws with a software renderer (no graphics driver): SwiftShader,
// llvmpipe, Microsoft Basic Render Driver and the like.
export function softwareRenderer(name = (typeof window !== 'undefined' && window.__NH_glRenderer) || '') {
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

export function loadSettings() {
    const s = read(SKEY);
    const saved = s && typeof s === 'object' ? s : null;
    const out = { ...DEFAULTS, ...(saved || {}) };
    if (!saved && softwareRenderer()) {
        // first start without a graphics driver: the lightest settings
        const p = QUALITY.low;
        Object.assign(out, { quality: 'low', resScale: p.resScale, shadows: p.shadows, drawDistance: p.drawDistance, autoRes: true });
        out.firstRunSoftware = true;
    }
    if (out.quality === 'hd' && !QUALITY.hd) out.quality = 'ultra';
    if (!QUALITY[out.quality]) out.quality = 'high';
    // (the Potato button of earlier versions also held the weather clear, which looked like a
    // weather system that did nothing: settings it left are given the dynamic weather back, once)
    if (saved && !saved.wxv) {
        if (saved.weather === 'clear' && saved.quality === 'verylow' && saved.traffic === 0.3 && saved.people === 0.3 && saved.autoRes === false) out.weather = 'auto';
        out.wxv = 2;
    }
    // (60 was the default before there was an Automatic frame rate: settings saved then go to
    // Automatic once, which is 60 wherever the device holds it and an even 30 where it does not)
    if (saved && !saved.fpv) { if (saved.fpsCap === 60 || saved.fpsCap === undefined) out.fpsCap = 'auto'; out.fpv = 2; }
    if (out.fpsCap !== 'auto' && !(typeof out.fpsCap === 'number' && out.fpsCap >= 0)) out.fpsCap = 'auto';
    // (round 20: one setting for the picture's size, Dynamic resolution; settings saved with the older "Automatic resolution"
    // switched off keep a fixed size: Dynamic resolution Off, once. From then on autoRes follows dynRes: core/dynres.js)
    if (saved && !saved.drv) { if (saved.autoRes === false && saved.dynRes === undefined) out.dynRes = 'off'; out.drv = 1; }
    if (out.dynRes !== 'auto' && out.dynRes !== 'on' && out.dynRes !== 'off') out.dynRes = 'auto';
    if (typeof window !== 'undefined' && window.__NH_EDITION === 'mini') miniSettings(out);
    return out;
}
// The Mini edition (core/edition.js) holds very low settings, whatever was saved: no shadows, a short draw
// distance, 0.6 of the resolution, 30 frames a second, the passes off, no hurricanes or disasters. Marked as
// chosen by hand so that the automatic settings (core/autotune.js) leave them. (Here and not imported:
// this file imports nothing.)
export const MINI_FORCED = { quality: 'verylow', resScale: 0.5, shadows: false, drawDistance: 200, autoRes: false, fpsCap: 30, traffic: 0.4, people: 0.4, effects: 'reduced',
    ssao: 'off', bloom: 'off', fxaa: 'off', reflections: 'env', upscaling: 'off', motionFx: false, motionBlur: 'off', lensDrops: false, grain: false, crashDetail: 'simple', softBody: false,
    // (round 19: none of the new look; the Mini edition stays as it was)
    supersample: 1, ssr: 'off', shafts: 'off', localProbes: 'off', xLights: 'off', softShadows: 'off', colorPreset: 'natural', aniso: 'auto', sharpness: 0.5,
    antiAliasing: 'auto', textures: 'auto',      // (round 30: the new choices stay at the level's own in Mini)
    disasters: 'off', hurricanes: 'off',
    // (round 15: one weather, no blood, no music or radio, no spoken voices (subtitles stay), lettering instead of logos)
    weather: 'clear', blood: false, music: 0, voices: 0, logos: false };
// (round 26) the Modern look's held settings: Medium with Mini's trims (QUALITY / PASSES above), the frame guard on
// (dynamic resolution and the gentle frame floor: core/miniguard.js), the day's clock and the weather back
// (round 29: the whole 720p canvas (main.js resize: 1280 x 720 at most, pixels 921,600 above; was 0.85 of the window with
// at most 640,000 pixels); dynamic resolution takes it down to 60 % when frames are late: core/dynres.js MIN_SCALE.mini26)
export const MINI_FORCED_MODERN = { quality: 'medium', resScale: 1, shadows: true, drawDistance: 380, autoRes: true, dynRes: 'auto', frameFloor: 'gentle', fpsCap: 30,
    traffic: 0.4, people: 0.4, effects: 'reduced',
    ssao: 'off', bloom: 'on', fxaa: 'off', reflections: 'env', upscaling: 'off', motionFx: false, motionBlur: 'off', lensDrops: false, grain: false, crashDetail: 'simple', softBody: false,
    supersample: 1, ssr: 'off', shafts: 'off', localProbes: 'off', xLights: 'auto', softShadows: 'off', colorPreset: 'natural', aniso: 'auto', sharpness: 0.55,
    antiAliasing: 'auto', textures: 'auto',
    disasters: 'off', hurricanes: 'off', weather: 'auto', blood: false, music: 0, voices: 0, logos: false };
// (round 29) Retro: Classic's settings with the whole (small) canvas drawn, no dynamic resolution (the pixels stay square), a shorter view
export const MINI_FORCED_RETRO = { resScale: 1, dynRes: 'off', drawDistance: 170 };
export function miniSettings(out) {
    Object.assign(out, MINI_MODERN_ON ? MINI_FORCED_MODERN : MINI_FORCED);
    if (MINI_RETRO_ON) Object.assign(out, MINI_FORCED_RETRO);
    if (MINI_ED) out.retroPx = String(out.retroPx) === '360' ? '360' : '270';
    out.manual = { ...(out.manual || {}), quality: true, resScale: true, shadows: true, drawDistance: true, traffic: true, people: true, effects: true, autoRes: true };
    return out;
}
export function saveSettings(s) { return write(SKEY, s); }

// "Crash detail" as it applies: 'simple' (the drawn body follows a crash ten times a second, fewer pieces fly,
// only the player's car and one car that was hit are soft bodies) or 'full' (thirty times a second, all the
// pieces, as many soft bodies as the quality allows). 'auto' is Simple at Low and Very low.
export function crashDetailOf(settings) {
    const c = settings.crashDetail;
    if (c === 'simple' || c === 'full') return c;
    return settings.quality === 'low' || settings.quality === 'verylow' ? 'simple' : 'full';
}

// The full quality description used by the renderer: preset plus the player's choices.
export function qualityOf(settings) {
    const q = { ...QUALITY[settings.quality] };
    // (Very low is Low to every system that keys its own tables by the level's name: the
    // traffic, the people, the rain, the interiors; what differs is in q.level and q.fx)
    q.level = settings.quality;
    // (HD is Ultra to every system that keys its own tables by the level's name; what differs is in q and fx)
    q.name = settings.quality === 'verylow' ? 'low' : settings.quality === 'hd' ? 'ultra' : settings.quality;
    q.hd = settings.quality === 'hd';
    // how much wall and roof detail the buildings are drawn with (world/pbr/facade.js uDetail): 1 Very low, 2 Low, 3 Medium and above; game.applySettings takes it to 0 when the frame floor has to
    q.detail = settings.quality === 'verylow' ? 1 : settings.quality === 'low' ? 2 : 3;
    // (round 16, owner) the plain look: plain facades, simpler ground, baked shadows only for the static world, at Low and
    // Very low (and always in the Mini edition); Medium and above keep the full look
    q.plain = settings.quality === 'verylow' || settings.quality === 'low';
    q.resScale = settings.resScale;
    q.shadows = settings.shadows;
    // (a level's own draw distance is its ceiling unless the player moved the slider)
    q.drawDistance = settings.manual && settings.manual.drawDistance ? settings.drawDistance : Math.min(settings.drawDistance, QUALITY[settings.quality].drawDistance);
    // the passes of the frame pipeline: the level's, then the player's own choices
    const fx = { ...(PASSES[settings.quality] || PASSES.high) };
    const hi = PASSES.high;
    if (settings.ssao === 'on') fx.ssao = fx.ssao || hi.ssao; else if (settings.ssao === 'off') fx.ssao = 0;
    if (settings.bloom === 'on') fx.bloom = fx.bloom || hi.bloom; else if (settings.bloom === 'off') fx.bloom = 0;
    if (settings.fxaa === 'on') fx.fxaa = true; else if (settings.fxaa === 'off') fx.fxaa = false;
    if (settings.reflections === 'planar' || settings.reflections === 'env') fx.reflections = settings.reflections;
    // ---- round 9: temporal upscaling (render/taa.js; the share comes from its table, 'auto' keeps the level's)
    if (UPSCALE_SHARE[settings.upscaling] !== undefined) fx.taa = UPSCALE_SHARE[settings.upscaling];
    // (round 15) 'sharp': no temporal upscaling; the small picture goes up to the screen in one pass with the Mini
    // edition's edge-adaptive resample and sharpen (render/grade.js, mode 3): the cheapest way to a clean picture
    // on a weak laptop at Low and Medium, with no ghosting in motion
    if (settings.upscaling === 'sharp') { fx.taa = 0; fx.potato = true; }
    // ---- round 19: the higher-quality temporal resolve ('hq' 67 %, 'native' 100 %), and the new passes by hand
    fx.taaHQ = !!UPSCALE_HQ[settings.upscaling];
    if (settings.aniso !== 'auto' && Number(settings.aniso) >= 1) fx.aniso = Number(settings.aniso);
    const hiR = PASSES.high, ul = PASSES.ultra;
    if (settings.ssr === 'on') { fx.ssr = fx.ssr || hiR.ssr; fx.ssrWet = false; } else if (settings.ssr === 'off') fx.ssr = 0;
    if (settings.shafts === 'on') fx.shafts = fx.shafts || hiR.shafts; else if (settings.shafts === 'off') fx.shafts = 0;
    if (settings.localProbes === 'on') fx.probes = true; else if (settings.localProbes === 'off') fx.probes = false;
    if (settings.xLights === 'on') fx.xLights = Math.max(fx.xLights || 0, hiR.xLights); else if (settings.xLights === 'off') fx.xLights = 0;
    if (settings.softShadows === 'on') { fx.softShadow = fx.softShadow || ul.softShadow; fx.sunContact = fx.sunContact || ul.sunContact; } else if (settings.softShadows === 'off') { fx.softShadow = 0; fx.sunContact = 0; }
    fx.supersample = [1, 1.25, 1.5, 2].includes(Number(settings.supersample)) ? Number(settings.supersample) : 1;
    // (the level's samples where it has them: High 2; none where the level does not antialias)
    fx.msaa = q.antialias ? (fx.msaa || 4) : 0;
    // (round 25) the laptop preset's trims, while it is on and the level is the one it set
    if (settings.preset === 'laptop1440' && LAPTOP_TRIM[settings.quality]) { Object.assign(fx, LAPTOP_TRIM[settings.quality]); fx.laptop = true; }
    // (round 30) the anti-aliasing choice (AA_MODES): one switch over the three techniques the pipeline has. Not in Mini.
    if (!MINI_ED) {
        const aa = settings.antiAliasing;
        if (aa === 'taa') { if (!(fx.taa > 0)) fx.taa = UPSCALE_SHARE.native; fx.fxaa = true; fx.msaa = 0; if (fx.taa >= 1) fx.taaHQ = true; }
        else if (aa === 'msaa') { fx.taa = 0; fx.potato = false; fx.fxaa = true; fx.msaa = 4; }
        else if (aa === 'fxaa') { fx.taa = 0; fx.fxaa = true; fx.msaa = 0; }
        else if (aa === 'off') { fx.taa = 0; fx.fxaa = false; fx.msaa = 0; }
        fx.aaMode = AA_MODES.includes(aa) && aa !== 'auto' ? aa : (fx.taa > 0 ? 'taa' : fx.msaa > 0 ? 'msaa' : fx.fxaa ? 'fxaa' : 'off');
        // (round 30) texture quality by hand: the painted textures' size in a build without photographs (lite)
        const tt = TEX_TIER_OF[settings.textures];
        if (tt !== undefined) q.textureSize = TEX_SIZE_OF_TIER[tt];
    }
    q.texTier = texTierOf(settings);
    // (settings.fx: single entries by hand, e.g. { shadowSize: [512, 512, 512] }; the tests use it)
    if (settings.fx && typeof settings.fx === 'object') Object.assign(fx, settings.fx);
    if (!q.shadows) fx.cascades = 0; else if (!fx.cascades) fx.cascades = 1;
    q.fx = fx;
    return q;
}

// ---------------------------------------------------------------- saved games
// Four slots: the autosave and three the player saves into by hand. A save is one JSON
// object: { version: 1, savedAt, money, hour, pos, progress, car, playTime, characters,
// character, summary: { who, place, money, playTime } }.
function valid(g) { return !!g && typeof g === 'object' && g.version === 1; }

// A slot's save, or with no slot named the newest save there is (what Continue loads).
export function loadGame(slot) {
    if (slot) { const g = read(slotKey(slot)); return valid(g) ? g : null; }
    let best = null;
    for (const s of SAVE_SLOTS) {
        const g = read(slotKey(s));
        if (valid(g) && (!best || (g.savedAt || 0) > (best.savedAt || 0))) { best = g; best.slot = s; }
    }
    return best;
}
export function saveGame(g, slot = 'auto') { return write(slotKey(slot), { ...g, version: 1, savedAt: Date.now() }); }
export function deleteSave(slot) { return remove(slotKey(slot)); }
export function hasSave() { return !!loadGame(); }

// What the slots hold, for the save screen: [{ slot, name, empty, savedAt, summary }].
export function listSaves() {
    return SAVE_SLOTS.map((slot) => {
        const g = read(slotKey(slot));
        if (!valid(g)) return { slot, name: SLOT_NAMES[slot], empty: true };
        const sm = g.summary || {};
        return { slot, name: SLOT_NAMES[slot], empty: false, savedAt: g.savedAt || 0,
            summary: { who: sm.who || 'Player', place: sm.place || 'Miami', money: sm.money ?? g.money ?? 0, playTime: sm.playTime ?? g.playTime ?? 0, wearing: typeof sm.wearing === 'string' ? sm.wearing.slice(0, 80) : '' } };
    });
}

// A save as the text of a file, and back. The file says what it is, so that a wrong
// file is refused with a reason.
export function exportSave(slot) {
    const g = loadGame(slot);
    if (!g) return null;
    const { slot: _s, ...save } = g;
    const extras = saveExtras();
    return JSON.stringify({ format: 'sbs-save', game: 'SBS - Sandbox Simulator', version: 1, exportedAt: Date.now(), save, ...(extras ? { extras } : {}) }, null, 1);
}
// (round 22) What belongs to a save but is kept beside it: the traveller's record shared by all cities (wallet, flights,
// cities visited: sbs.traveller.v1) and this city's album of sights (sbs.album.v1.<city>). They go into an exported file
// (and come over with a save brought from another edition of the desktop app) as they are stored, and are put back by
// importSave when they are a JSON object of a sensible size. A file without them imports as before.
export const EXTRA_KEYS = { traveller: 'sbs.traveller.v1', album: `sbs.album.v1.${CITY}` };
const EXTRA_MAX = 524288;
function saveExtras() {
    const out = {};
    let any = false;
    try {
        for (const [k, key] of Object.entries(EXTRA_KEYS)) { const v = window.localStorage.getItem(key); if (typeof v === 'string' && v.length > 1 && v.length <= EXTRA_MAX) { out[k] = v; any = true; } }
    } catch (e) { return null; }
    return any ? out : null;
}
function putExtras(extras) {
    if (!extras || typeof extras !== 'object') return 0;
    let n = 0;
    for (const [k, key] of Object.entries(EXTRA_KEYS)) {
        const v = extras[k];
        if (typeof v !== 'string' || v.length < 2 || v.length > EXTRA_MAX) continue;
        try { const o = JSON.parse(v); if (!o || typeof o !== 'object') continue; window.localStorage.setItem(key, v); n++; } catch (e) { /* not JSON, or no room: the save itself is in */ }
    }
    return n;
}
export function importSave(text, slot) {
    let o;
    try { o = JSON.parse(text); } catch (e) { return { ok: false, error: 'That file is not a save of this game (it is not JSON)' }; }
    const save = o && o.format === 'sbs-save' ? o.save : o;      // (a bare save object is accepted too)
    if (!valid(save) || typeof save.money !== 'number') return { ok: false, error: 'That file is not a save of this game' };
    if (!write(slotKey(slot), save)) return { ok: false, error: storageErrorText() || 'The save could not be stored' };
    const extras = o && o.format === 'sbs-save' ? putExtras(o.extras) : 0;
    return { ok: true, save, extras };
}
