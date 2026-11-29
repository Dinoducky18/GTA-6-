// Unit test for the device classifier (web/src/core/device.js). No browser needed:
//
//   node web/test/device.test.mjs
//
// A table of real WebGL renderer strings (as Chrome, Edge, Firefox and Safari report
// them on Windows, macOS, Linux, Android and iOS) against the kind and tier expected,
// then the rules that hold the tier down, the measured refinement and the settings each
// tier chooses. web/test/smoke.mjs runs this table too before it opens the browser.

import { fileURLToPath } from 'node:url';
import { classifyRenderer, cleanRendererName, baseTier, refineTier, tierCeiling, settingsForTier, describeDevice, touchOnly, TIERS, BENCH_BUDGET_MS } from '../src/core/device.js';

// [renderer string, kind, tier, cleaned name (optional)]
export const RENDERERS = [
    // ---- software
    ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', 'software', 0],
    ['Google SwiftShader', 'software', 0],
    ['ANGLE (Google, Vulkan 1.1.0 (SwiftShader Device (LLVM 10.0.0) (0x0000C0DE)), SwiftShader driver-5.0.0)', 'software', 0],
    ['llvmpipe (LLVM 15.0.7, 256 bits)', 'software', 0],
    ['ANGLE (Mesa, llvmpipe (LLVM 17.0.6 256 bits), OpenGL 4.5)', 'software', 0],
    ['Mesa/X.org, llvmpipe (LLVM 12.0.0, 256 bits)', 'software', 0],
    ['softpipe', 'software', 0],
    ['ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)', 'software', 0],
    ['ANGLE (Microsoft, Microsoft Basic Render Driver (0x0000008C) Direct3D11 vs_5_0 ps_5_0, D3D11-10.0.19041.3636)', 'software', 0],
    ['Apple Software Renderer', 'software', 0],
    // ---- virtual machines
    ['SVGA3D; build: RELEASE;  LLVM;', 'virtual', 1],
    ['ANGLE (VMware, VMware SVGA 3D Direct3D11 vs_5_0 ps_5_0, D3D11)', 'virtual', 1],
    ['virgl (AMD Radeon RX 6600)', 'virtual', 1],
    ['Parallels Display Adapter (WDDM)', 'virtual', 1],
    // ---- Intel integrated
    ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x000046A6) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'integrated', 2, 'Intel Iris Xe Graphics'],
    ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11-30.0.101.1338)', 'integrated', 2, 'Intel Iris Xe Graphics'],
    ['Mesa Intel(R) Xe Graphics (TGL GT2)', 'integrated', 2, 'Intel Xe Graphics'],
    ['ANGLE (Intel, Mesa Intel(R) Xe Graphics (TGL GT2), OpenGL 4.6)', 'integrated', 2],
    ['ANGLE (Intel, Intel(R) Iris(R) Plus Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'integrated', 2],
    ['Intel(R) Iris(TM) Plus Graphics 655', 'integrated', 2, 'Intel Iris Plus Graphics 655'],
    ['Intel Iris Pro OpenGL Engine', 'integrated', 1, 'Intel Iris Pro'],
    ['ANGLE (Intel, Intel(R) Iris(R) Graphics 6100 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'integrated', 1],
    ['ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11-27.20.100.9664)', 'integrated', 1, 'Intel UHD Graphics 620'],
    ['ANGLE (Intel, Intel(R) UHD Graphics (0x00009A78) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'integrated', 1, 'Intel UHD Graphics'],
    ['ANGLE (Intel, Intel(R) UHD Graphics 630 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'integrated', 1],
    ['ANGLE (Intel, Intel(R) HD Graphics 630 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'integrated', 1],
    ['ANGLE (Intel, Intel(R) HD Graphics 4000 Direct3D11 vs_5_0 ps_5_0, D3D11-10.18.10.5161)', 'integrated', 1],
    ['ANGLE (Intel, Intel(R) HD Graphics Family Direct3D11 vs_5_0 ps_5_0, D3D11)', 'integrated', 1],
    ['Mesa Intel(R) UHD Graphics 620 (KBL GT2)', 'integrated', 1, 'Intel UHD Graphics 620'],
    ['Mesa DRI Intel(R) HD Graphics 520 (SKL GT2)', 'integrated', 1],
    ['Intel(R) UHD Graphics 630', 'integrated', 1],
    ['Intel(R) HD Graphics 400, or similar', 'integrated', 1],
    ['ANGLE (Intel, Intel(R) HD Graphics Direct3D11 vs_5_0 ps_5_0), or similar', 'integrated', 1],
    ['ANGLE (Intel, Intel(R) Arc(TM) Graphics (0x00007D55) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'integrated', 3, 'Intel Arc Graphics'],
    ['ANGLE (Intel, Intel(R) Arc(TM) 140V GPU (16GB) (0x000064A0) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'integrated', 3],
    // ---- Intel cards
    ['ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics (0x000056A0) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 5],
    ['ANGLE (Intel, Intel(R) Arc(TM) A380 Graphics (0x000056A5) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 4],
    ['ANGLE (Intel, Intel(R) Arc(TM) A310 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 3],
    ['ANGLE (Intel, Intel(R) Arc(TM) B580 Graphics (0x0000E20B) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 5],
    // ---- NVIDIA
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 5, 'NVIDIA GeForce RTX 3060'],
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 4090 (0x00002684) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 5],
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 2080 Ti Direct3D11 vs_5_0 ps_5_0, D3D11-27.21.14.5671)', 'discrete', 5],
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 4050 Laptop GPU (0x000028E1) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 4, 'NVIDIA GeForce RTX 4050 Laptop GPU'],
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3050 Ti Laptop GPU Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 4],
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 5070 (0x00002F04) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 5],
    ['ANGLE (NVIDIA, NVIDIA RTX A2000 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 4],
    ['ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 4],
    ['ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 4],
    ['ANGLE (NVIDIA, NVIDIA GeForce GTX 1080 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 5],
    ['NVIDIA GeForce GTX 1060 6GB/PCIe/SSE2', 'discrete', 4, 'NVIDIA GeForce GTX 1060 6GB'],
    ['ANGLE (NVIDIA Corporation, NVIDIA GeForce GTX 1050 Ti/PCIe/SSE2, OpenGL 4.5.0)', 'discrete', 3],
    ['ANGLE (NVIDIA, NVIDIA GeForce GTX 970 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 4],
    ['ANGLE (NVIDIA, NVIDIA GeForce GTX 960 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 3],
    ['ANGLE (NVIDIA, NVIDIA GeForce GTX 750 Ti Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 2],
    ['ANGLE (NVIDIA, NVIDIA GeForce MX450 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 3],
    ['ANGLE (NVIDIA, NVIDIA GeForce MX150 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 2],
    ['ANGLE (NVIDIA, NVIDIA GeForce GT 1030 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 2],
    ['ANGLE (NVIDIA, NVIDIA GeForce GT 710 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 1],
    ['ANGLE (NVIDIA, NVIDIA GeForce 940MX Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 2],
    ['ANGLE (NVIDIA, NVIDIA GeForce 920M Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 1],
    ['ANGLE (NVIDIA, NVIDIA Quadro P2000 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 4],
    ['ANGLE (NVIDIA, NVIDIA GeForce GTX 980 Direct3D11 vs_5_0 ps_5_0), or similar', 'discrete', 4, 'NVIDIA GeForce GTX 980'],
    ['GeForce GTX 980, or similar', 'discrete', 4, 'GeForce GTX 980'],
    // ---- AMD
    ['ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'integrated', 2, 'AMD Radeon Graphics'],
    ['ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'integrated', 2],
    ['AMD Radeon Graphics (radeonsi, renoir, LLVM 15.0.7, DRM 3.49, 6.1.0-13-amd64)', 'integrated', 2, 'AMD Radeon Graphics'],
    ['ANGLE (AMD, AMD Radeon(TM) Vega 8 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'integrated', 2],
    ['ANGLE (AMD, AMD Radeon(TM) Vega 3 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'integrated', 1],
    ['ANGLE (AMD, AMD Radeon(TM) 780M Direct3D11 vs_5_0 ps_5_0, D3D11)', 'integrated', 3, 'AMD Radeon 780M'],
    ['ANGLE (AMD, AMD Radeon(TM) 680M Direct3D11 vs_5_0 ps_5_0, D3D11)', 'integrated', 3],
    ['ANGLE (AMD, AMD Radeon(TM) 610M Direct3D11 vs_5_0 ps_5_0, D3D11)', 'integrated', 1],
    ['ANGLE (AMD, AMD Radeon(TM) R7 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'integrated', 1],
    ['ANGLE (AMD, AMD Radeon RX 580 Series Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 4, 'AMD Radeon RX 580 Series'],
    ['ANGLE (AMD, Radeon RX 560 Series Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 3],
    ['ANGLE (AMD, AMD Radeon RX 6600 XT Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 5],
    ['ANGLE (AMD, AMD Radeon RX 6500 XT Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 4],
    ['ANGLE (AMD, AMD Radeon RX 7900 XTX (0x0000744C) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 5],
    ['AMD Radeon RX 6700 XT (radeonsi, navi22, LLVM 15.0.7, DRM 3.49, 6.1.0)', 'discrete', 5, 'AMD Radeon RX 6700 XT'],
    ['ANGLE (AMD, Radeon RX Vega Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 5],
    ['AMD Radeon Pro 5300M OpenGL Engine', 'discrete', 4, 'AMD Radeon Pro 5300M'],
    ['AMD Radeon Pro 560X OpenGL Engine', 'discrete', 3],
    ['ANGLE (AMD, AMD Radeon R9 200 Series Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 3],
    ['Radeon R9 200 Series, or similar', 'discrete', 3],
    ['ANGLE (AMD, AMD Radeon HD 7700 Series Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete', 1],
    ['Radeon HD 5850, or similar', 'discrete', 2],
    // ---- Apple
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', 'integrated', 3, 'Apple M1'],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Pro, Unspecified Version)', 'integrated', 4, 'Apple M2 Pro'],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Max, Unspecified Version)', 'integrated', 5],
    ['ANGLE (Apple, Apple M3, OpenGL 4.1)', 'integrated', 3],
    ['Apple M1', 'integrated', 3],
    ['Apple GPU', 'integrated', 3],
    ['Apple A15 GPU', 'mobile', 2],
    // ---- phones, tablets, Snapdragon laptops
    ['Adreno (TM) 650', 'mobile', 2],
    ['ANGLE (Qualcomm, Adreno (TM) 740, OpenGL ES 3.2)', 'mobile', 3],
    ['Adreno (TM) 530', 'mobile', 1],
    ['Adreno (TM) 330', 'mobile', 0],
    ['ANGLE (Qualcomm, Qualcomm(R) Adreno(TM) X1-85 GPU Direct3D11 vs_5_0 ps_5_0, D3D11)', 'integrated', 3],
    ['Mali-G78 MP14', 'mobile', 2],
    ['Mali-G52 MC2', 'mobile', 1],
    ['ANGLE (ARM, Mali-G710, OpenGL ES 3.2)', 'mobile', 2],
    ['Mali-G57 MC2', 'mobile', 1],
    ['Mali-T880', 'mobile', 0],
    ['Immortalis-G715', 'mobile', 3],
    ['PowerVR Rogue GE8320', 'mobile', 0],
    ['PowerVR SGX 544MP', 'mobile', 0],
    ['ANGLE (Samsung Xclipse 920) on Vulkan 1.1.179', 'mobile', 2],
    // ---- hidden
    ['', 'unknown', 2],
    ['WebKit WebGL', 'unknown', 2],
    ['Mozilla', 'unknown', 2],
    ['Generic Renderer', 'unknown', 2],
];

export function runDeviceTests(log = () => {}) {
    const fails = [];
    const eq = (got, want, what) => { if (got !== want) fails.push(`${what}: got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); };
    for (const [raw, kind, tier, name] of RENDERERS) {
        const c = classifyRenderer(raw);
        eq(c.kind, kind, `kind of "${raw}"`);
        eq(c.tier, tier, `tier of "${raw}"`);
        if (name) eq(c.name, name, `name of "${raw}"`);
    }
    eq(cleanRendererName('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x000046A6) Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'Intel Iris Xe Graphics', 'cleaned name');
    eq(classifyRenderer('GeForce GTX 980, or similar').approx, true, 'Firefox bucket is approximate');
    eq(classifyRenderer('').approx, true, 'hidden renderer is approximate');

    // ---- what holds the tier down
    const rtx = 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)';
    const laptop = { renderer: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x000046A6) Direct3D11 vs_5_0 ps_5_0, D3D11)', cores: 8, memory: 8, maxTexture: 16384, screenW: 1920, screenH: 1080, dpr: 1 };
    eq(baseTier(laptop).tier, 2, 'Iris Xe laptop');
    eq(baseTier({ ...laptop, renderer: rtx }).tier, 5, 'RTX 3060 desktop');
    eq(baseTier({ ...laptop, renderer: rtx, cores: 2 }).tier, 1, 'two threads');
    eq(baseTier({ ...laptop, renderer: rtx, cores: 4 }).tier, 4, 'four threads');
    eq(baseTier({ ...laptop, renderer: rtx, memory: 4 }).tier, 3, '4 GB');
    eq(baseTier({ ...laptop, maxTexture: 2048 }).tier, 0, 'tiny textures');
    eq(baseTier({ ...laptop, renderer: 'Adreno (TM) 740', mobile: true, touchOnly: true }).tier, 2, 'a phone is held at tier 2');
    eq(baseTier({ ...laptop, batterySaver: true }).tier, 1, 'low battery drops a tier');
    eq(baseTier({ ...laptop, renderer: '' }).tier, 2, 'hidden renderer, ordinary laptop');
    eq(baseTier({ ...laptop, renderer: '', cores: 16 }).tier, 3, 'hidden renderer, big machine');
    eq(baseTier({ renderer: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', cores: 4 }).tier, 0, 'SwiftShader');

    // ---- (PERF r12) the ceiling: a measurement never lifts a weak machine to Ultra
    eq(tierCeiling({ ...laptop, renderer: rtx }), 5, 'RTX 3060, 8 threads, 8 GB: Ultra allowed');
    eq(tierCeiling(laptop), 4, 'Iris Xe laptop: never Ultra, however fast it measures');
    eq(tierCeiling({ ...laptop, renderer: rtx, memory: 4 }), 3, 'RTX with 4 GB: Medium at most');
    eq(tierCeiling({ ...laptop, renderer: rtx, cores: 6 }), 4, 'RTX with 6 threads: High at most');
    eq(tierCeiling({ ...laptop, renderer: '', cores: 16 }), 4, 'hidden chip: High at most');
    eq(tierCeiling({ renderer: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', cores: 4 }), 0, 'SwiftShader: Very low');
    eq(Math.min(tierCeiling(laptop), refineTier(baseTier(laptop).tier, BENCH_BUDGET_MS * 0.1)), 4, 'Iris Xe that measures very fast: held at High');

    // ---- the measurement decides
    const B = BENCH_BUDGET_MS;
    eq(refineTier(2, B * 0.8), 2, 'fits: keep');
    eq(refineTier(2, B * 0.4), 3, 'well inside: one up');
    eq(refineTier(2, B * 0.15), 4, 'far inside: two up');
    eq(refineTier(5, B * 0.1), 5, 'never above 5');
    eq(refineTier(3, B * 1.5), 2, 'too slow: one down');
    eq(refineTier(3, B * 2.5), 1, 'much too slow: two down');
    eq(refineTier(4, 900), 0, 'a second a frame: software');
    eq(refineTier(0, 900), 0, 'never below 0');
    eq(refineTier(3, NaN), 3, 'no measurement: keep');
    eq(refineTier(3, 0), 3, 'zero is no measurement');

    // ---- what each tier chooses
    const want = [['verylow', false], ['low', false], ['medium', true], ['high', true], ['high', true], ['ultra', true]];
    for (let t = 0; t < 6; t++) {
        const c = settingsForTier(t, laptop);
        eq(c.quality, want[t][0], `tier ${t} quality`);
        eq(c.shadows, want[t][1], `tier ${t} shadows`);
        eq(c.autoRes, true, `tier ${t} automatic resolution`);
        if (!(c.resScale >= 0.4 && c.resScale <= 1)) fails.push(`tier ${t}: resolution scale ${c.resScale}`);
        log(`tier ${t} (${TIERS[t].label}) on a 1920x1080 laptop: ${JSON.stringify(c)}`);
    }
    eq(settingsForTier(2, laptop).resScale, 0.75, 'Iris Xe at 1080p: 75 %');
    eq(settingsForTier(2, { ...laptop, screenW: 3840, screenH: 2160 }).resScale, 0.4, 'a 4K screen on integrated graphics');
    eq(settingsForTier(0, { screenW: 1280, screenH: 720, dpr: 1 }).resScale, 0.5, 'software at 720p');
    eq(settingsForTier(4, { ...laptop, reducedMotion: true }).effects, 'reduced', 'reduced motion asks for reduced effects');
    eq(settingsForTier(4, { ...laptop, cores: 4 }).traffic, 0.8, 'four threads: less traffic');
    const text = describeDevice({ name: 'Intel Iris Xe Graphics', kind: 'integrated', cores: 8, memory: 8, ms: 9.84, chosen: settingsForTier(2, laptop) });
    if (!/^Detected: Intel Iris Xe Graphics \(integrated\).*Chosen: Medium, 75 % resolution, shadows on/.test(text)) fails.push(`description: ${text}`);

    // ---- touch only
    eq(touchOnly({ coarse: true, anyFine: false, maxTouchPoints: 5, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile' }), true, 'a phone');
    eq(touchOnly({ coarse: false, anyFine: true, maxTouchPoints: 10, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }), false, 'a touch-screen laptop');
    eq(touchOnly({ coarse: true, anyFine: false, maxTouchPoints: 5, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari' }), true, 'an iPad that says Macintosh');
    eq(touchOnly({ coarse: false, anyFine: true, maxTouchPoints: 0, userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' }), false, 'a desktop');
    // the graphics chip's own time, where the browser measured it (render/gputime.js), is part of the device line
    const base = { name: 'Test chip', kind: 'integrated', approx: false, ms: 9, chosen: { quality: 'low', resScale: 0.6, shadows: false, drawDistance: 700, traffic: 1, people: 1, effects: 'reduced' } };
    eq(/Graphics chip: 11\.2 ms a frame \(slowest 5 %: 14\.0 ms\) at Low, scene drawn at 600x340\./.test(describeDevice({ ...base, gpu: { ms: 11.24, p95: 14.02, quality: 'low', drawn: '600x340' } })), true, 'the graphics chip time in the device line');
    eq(/Graphics chip/.test(describeDevice(base)), false, 'no graphics chip time where the browser cannot measure it');
    return { count: RENDERERS.length, fails };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const { count, fails } = runDeviceTests((l) => console.log('  ' + l));
    if (fails.length) {
        console.error(`[device] FAILED (${fails.length})`);
        for (const f of fails) console.error('  - ' + f);
        process.exit(1);
    }
    console.log(`[device] passed: ${count} renderer strings, tier rules, measurement, settings, touch`);
}
