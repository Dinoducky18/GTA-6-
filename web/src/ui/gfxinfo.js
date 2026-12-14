// Round 30 (sbs-r30-graphics): what each graphics setting does, in plain words, and what it costs.
//
// Settings, Picture shows these under the setting's row (ui/ui.js reads GFX_INFO by the setting's key).
// The costs are estimates for a mid-range laptop graphics chip (Iris Xe / Radeon 680M class) drawing at 1080p,
// as a share of a 60-a-second frame (16.7 ms). They were worked out from what each pass reads and writes per pixel
// (web/test/r30graphics.mjs measures draw calls and memory; the build machine draws in software, so its times only
// show the difference between two settings, not a graphics chip's). Real figures: the Performance report (Esc,
// Settings, Support) lists each pass's own time where the browser measures it. Nothing here is read by the game's
// rules: it is text.
//
//   what   one or two sentences: what the player sees
//   cost   the estimate: 'none', 'low', 'medium', 'high', 'very high', with the reason
//   mem    graphics memory it adds, where that matters
export const GFX_INFO = {
    quality: { what: 'The preset: sets every option below to a matched level. Low and Medium suit integrated graphics, High a graphics card or a strong laptop chip, Ultra a fast graphics card.',
        cost: 'Low about 6 ms a frame, Medium about 10 ms, High about 15 ms, Ultra about 22 ms (1080p, mid-range laptop chip: estimates).' },
    resScale: { what: 'The share of the picture\'s width and height the world is drawn at; the last pass scales it up and sharpens it. 100 % is every pixel.',
        cost: 'The biggest single lever: the frame\'s cost follows the pixel count, so 70 % costs about half of 100 %.' },
    dynRes: { what: 'Lowers the drawn share for a moment when the frame rate drops and raises it again when there is room.',
        cost: 'None by itself: it saves time when needed.' },
    shadows: { what: 'Shadows from the sun and the moon on the world, the cars and the people.',
        cost: 'Medium to high: the shadow-casting world is drawn again into up to three shadow maps (about 2 to 4 ms).', mem: '12 to 64 MB' },
    softShadows: { what: 'Shadow edges that get softer the further they fall from what casts them, and small dark contact shadows where things touch the ground.',
        cost: 'Low to medium: a few more shadow-map reads per pixel and a short march in the depth buffer (about 0.5 to 1 ms).' },
    ssao: { what: 'Ambient occlusion: soft darkening in corners, under cars and where walls meet the ground, so things sit in the world instead of floating.',
        cost: 'Medium: drawn at a third or half of the picture\'s size with 8 to 12 samples, then blurred (about 1 to 1.5 ms).', mem: '4 to 8 MB' },
    ssr: { what: 'Screen-space reflections: wet roads, puddles, windows and car paint reflect what is on screen; elsewhere they show the sky and the reflection probe.',
        cost: 'Medium: a ray traced through the depth at half size (about 1 to 2 ms); "By quality" at Medium runs it only on wet ground.', mem: '8 MB' },
    reflections: { what: 'Wet roads: the street mirrored (a second, small view of the scene) or the sky only.',
        cost: 'Mirrored: high while the road is wet (the scene drawn again at a quarter size, about 2 to 3 ms); nothing on a dry road.', mem: '8 to 16 MB' },
    localProbes: { what: 'A small picture of the street round you, refreshed one side at a time, so cars and windows reflect the buildings and lights near them.',
        cost: 'Low: one small cube face every few frames (about 0.3 ms on average).', mem: '2 MB' },
    shafts: { what: 'Sunlight in the air: beams between buildings and through the palms, and a soft glow towards a low sun.',
        cost: 'Low to medium: a march through the shadow map at a quarter of the picture\'s size (about 0.5 to 1 ms).' },
    xLights: { what: 'At night, neon signs, shop windows and the traffic\'s headlights light the walls and the road round them.',
        cost: 'Low to medium at night (each light adds work on the pixels it reaches); nothing by day.' },
    bloom: { what: 'Bright lights and the sun glow softly into what is round them.',
        cost: 'Low: a chain of small blurred copies of the picture (about 0.5 ms).', mem: '4 to 10 MB' },
    antiAliasing: { what: 'Smooths jagged edges. Temporal (TAA) is the steadiest on wires, railings and far edges and can be a little soft in fast motion; MSAA keeps edges sharp and stable but costs memory; FXAA is the cheapest and shimmers on thin lines; Off is the sharpest and most jagged.',
        cost: 'TAA low (about 0.7 ms); MSAA high (four times the scene\'s memory and more drawing, about 2 to 3 ms); FXAA very low (about 0.3 ms).', mem: 'MSAA: about 60 MB more at 1080p' },
    fxaa: { what: 'The cheap edge smoothing pass over the finished picture (also used after temporal upscaling for a light sharpen).',
        cost: 'Very low (about 0.3 ms).' },
    upscaling: { what: 'Draws the world smaller and rebuilds a sharp full-size picture from several frames. Quality 77 %, Balanced 67 %, Performance 50 %. Native is temporal anti-aliasing at full size.',
        cost: 'Saves time: Balanced draws about 45 % of the pixels for about 0.7 ms of rebuilding.', mem: '20 to 40 MB of history' },
    sharpness: { what: 'How much the last pass sharpens the picture: edges only, never the noise.',
        cost: 'None noticeable.' },
    supersample: { what: 'Draws more pixels than the screen has and scales them down: the cleanest picture there is.',
        cost: 'Very high: 150 % draws 2.25 times the pixels, 200 % four times.' },
    outputRes: { what: 'The finished picture\'s own size: on a very sharp laptop screen, 1440p class looks almost the same and costs far less.',
        cost: 'Saves time on screens over 1440p.' },
    aniso: { what: 'Texture filtering at a slant: keeps roads, pavements and walls sharp when you look along them.',
        cost: 'Very low on a graphics card, low on integrated graphics (about 0.3 ms at 16x).' },
    textures: { what: 'The size of the surface textures (roads, walls, ground, cars). Higher is sharper up close. Applies after a restart.',
        cost: 'Little time, but graphics memory. Measured in the Light edition at the High preset: Low 209 MB of textures, Medium 292 MB, High 401 MB (Ultra more; the Full edition more again). By quality, the Light edition uses one size smaller than its preset to fit 8 GB machines.' },
    drawDistance: { what: 'How far the world is drawn in full; beyond it, a lighter far view of the land and the skyline.',
        cost: 'Medium: more buildings, trees and props drawn (and more draw calls) the further it reaches.' },
    traffic: { what: 'How many cars drive round you.', cost: 'Low on the graphics chip; more on the processor.' },
    people: { what: 'How many people walk round you.', cost: 'Low on the graphics chip; more on the processor.' },
    motionBlur: { what: 'A light blur from the camera\'s own movement when you turn or drive fast.', cost: 'Low (about 0.4 ms).' },
    motionFx: { what: 'A darker edge and colour fringes at high speed.', cost: 'None noticeable.' },
    lensDrops: { what: 'Rain drops on the camera in heavy rain.', cost: 'None noticeable.' },
    grain: { what: 'A fine film grain over the picture.', cost: 'None noticeable.' },
    colorPreset: { what: 'A colour look over the whole picture.', cost: 'None noticeable.' },
};

// The cost line under a setting's row ('' when there is none).
export function gfxNote(key) {
    const g = GFX_INFO[key];
    if (!g) return '';
    return `Cost: ${g.cost}${g.mem ? ` Graphics memory: ${g.mem}.` : ''}`;
}
