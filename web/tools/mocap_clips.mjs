// SBS - Sandbox Simulator (round 31): everyday motions from the CMU Graphics Lab Motion Capture Database, for the
// Content pack. Uses the round 26 pipeline (web/tools/mocap_cmu.mjs: the same skeleton reading, the same turning of
// every frame into the angles of the game's figure, figure.js's P).
//
//   node web/tools/mocap_clips.mjs           fetch the listed trials once (web/tools/mocap/cache/, not committed), turn
//                                            them into the game's numbers and write web/models/anim/ (committed: the
//                                            pack tool takes them from there, web/tools/packs/content_anim.mjs)
//
// Licence: "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from
// NSF EIA-0196217." Free to use for any purpose (mocap.cs.cmu.edu/faqs.php). The credit and the list of trials go into
// the pack as anim/cmu/CREDITS.txt, and into web/models/anim/CREDITS.txt.
//
// What is made:
//   gait.json.gz      more walking and running cycles, the same Fourier cycles as the game's own (mocap_data.js): slow
//                     walks, walks and jogs of people the game has no walk of yet. The game adds them to its walks
//                     (game/mocapgait.js addGaitRows) when the pack is there
//   <cat>.bin.gz      sampled clips, 30 frames a second, the 30 channels of mocap_data.js's MOCAP_CH as 16-bit numbers in
//                     1/2000 of a radian or of a leg length (thigh + shin), frame after frame. idle (standing about,
//                     waiting), talk (conversation with the hands, laughing, arguing), dance, gesture (a phone call, a
//                     drink, a wave), seated (on a stool: fidgets, chin in hand, used for the upper body of someone on a
//                     bench)
//   index.json        what is where: { CH, Q, fps, clips: [{ n: trial, cat, file, off (frames), frames, loop, desc }] }
// A clip is taken in the person's own frame at its start (facing +z), its root offsets in leg lengths. Its slow wander
// over the floor is taken out (a 4 s moving mean: a dancer keeps to his spot); its knees are straightened by the
// capture's calibration offset (as mocap_cmu.mjs does for the walks); a clip that is noisy (a joint that jumps) or wanders
// too far is left out and named.
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as THREE from '../vendor/three.module.min.js';
import { fetchOnce, parseASF, parseAMC, pose, angles, restAnkles, CH } from './mocap_cmu.mjs';

const TOOLS = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(TOOLS, '..', 'models', 'anim');
const FPS = 30, Q = 2000;

// the extra walk and run cycles: [trial, kind] (a person needs two walks at least to be a family of his own)
export const GAIT = [
    ['07_05', 'walk'], ['08_11', 'walk'], ['16_34', 'walk'], ['37_01', 'walk'], ['91_10', 'walk'], ['91_27', 'walk'],
    ['104_35', 'walk'], ['105_10', 'walk'], ['105_27', 'walk'], ['120_19', 'walk'],                          // slow walks
    ['07_02', 'walk'], ['07_03', 'walk'], ['08_02', 'walk'], ['08_03', 'walk'], ['38_01', 'walk'], ['38_02', 'walk'],
    ['45_01', 'walk'], ['46_01', 'walk'], ['26_01', 'walk'], ['27_01', 'walk'], ['32_01', 'walk'], ['32_02', 'walk'],
    ['91_02', 'walk'], ['104_02', 'walk'], ['105_02', 'walk'],      // walks (straight lines only: the cycles need one)
    ['104_01', 'run'], ['104_04', 'run'], ['35_17', 'run'],    // jogs
];
// the sampled clips: [trial, category, use] (use: 'body' a whole-body loop, 'upper' arms, spine and head only)
export const CLIPS = [
    // standing about, waiting (the stylised "waits" of subject 137 are its normal, old man's, teenager's and lady's)
    ['77_02', 'idle'], ['111_28', 'idle'], ['113_21', 'idle'], ['137_28', 'idle'], ['137_32', 'idle'], ['137_19', 'idle'],
    ['137_23', 'idle'], ['137_41', 'idle'], ['140_06', 'idle'], ['140_07', 'idle'], ['141_20', 'idle'], ['40_10', 'idle'], ['40_11', 'idle'],
    // talking with the hands, arguing, laughing
    ['18_08', 'talk'], ['19_08', 'talk'], ['18_10', 'talk'], ['18_11', 'talk'], ['19_10', 'talk'], ['19_11', 'talk'], ['80_48', 'talk'],
    ['13_14', 'talk'], ['13_15', 'talk'], ['13_16', 'talk'], ['14_17', 'talk'], ['14_18', 'talk'], ['14_19', 'talk'],
    // a phone call, a drink, a wave, a stretch
    ['79_36', 'gesture'], ['80_25', 'gesture'], ['79_37', 'gesture'], ['80_26', 'gesture'], ['13_07', 'gesture'], ['13_09', 'gesture'],
    ['14_37', 'gesture'], ['14_05', 'gesture'], ['13_26', 'gesture'], ['14_24', 'gesture'], ['42_01', 'gesture'],
    // sitting on a stool
    ['13_04', 'seated'], ['13_05', 'seated'], ['13_06', 'seated'], ['14_29', 'seated'], ['14_30', 'seated'], ['14_31', 'seated'], ['13_01', 'seated'], ['14_27', 'seated'],
    // dancing: salsa, charleston, lindy hop, a chicken dance, a lambada, others
    ...['60_01', '60_02', '60_03', '60_04', '60_05', '60_06', '60_07', '60_08', '60_09', '60_10', '60_11', '60_12', '60_13', '60_14', '60_15',
        '61_01', '61_02', '61_03', '61_04', '61_05', '61_06', '61_07', '61_08', '61_09', '61_10', '61_11', '61_12', '61_13', '61_14', '61_15',
        '93_03', '93_04', '93_05', '93_06', '93_08', '103_03', '103_04', '103_05', '103_06', '103_08',
        '18_15', '19_15', '20_01', '21_01', '55_02', '111_05', '113_04'].map((t) => [t, 'dance']),
];
const USE = { idle: 'body', talk: 'body', dance: 'body', gesture: 'upper', seated: 'upper' };

const median = (a) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
const wrapA = (a) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;

// one trial into frames of the game's channels (30 a second): { frames: Float32Array(n * CH.length), n } or null
function sample(asf, amc, fps, name, cat) {
    const B = asf.bones, leg = B.lfemur.len + B.ltibia.len;
    const step = Math.max(1, Math.round(fps / FPS));
    const raw = parseAMC(amc, asf.scale);
    const poses = [];
    for (let i = 0; i < raw.length; i += step) poses.push(pose(asf, raw[i]));
    // (half a second off each end: the capture's start and stop)
    const cut = Math.min(Math.floor(poses.length * 0.1), FPS / 2);
    const P = poses.slice(cut, poses.length - cut), n = P.length;
    if (n < FPS * 2) return { why: 'shorter than 2 s' };
    const mid = P.map((p) => p.lfemur.start.clone().add(p.rfemur.start).multiplyScalar(0.5));
    const low = P.map((p) => Math.min(p.lfoot.end.y, p.ltoes.end.y, p.rfoot.end.y, p.rtoes.end.y));
    const ground = [...low].sort((a, b) => a - b)[Math.floor(n * 0.03)];
    const ankStance = Math.min(...P.map((p) => Math.min(p.ltibia.end.y, p.rtibia.end.y) - ground));
    // the facing at the start (the pelvis's forward, over the first half second)
    const fw = new THREE.Vector3();
    for (let i = 0; i < Math.min(n, FPS / 2); i++) fw.add(new THREE.Vector3(0, 0, 1).applyMatrix4(new THREE.Matrix4().extractRotation(P[i].root.R)));
    const heading = Math.atan2(fw.x, fw.z);
    const fz = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading)), left = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), fz);
    const restAnk = restAnkles(asf), C = CH.length, F = new Float32Array(n * C);
    const iX = CH.indexOf('X'), iY = CH.indexOf('Y'), iZ = CH.indexOf('Z'), iYaw = CH.indexOf('YAW');
    for (let i = 0; i < n; i++) {
        const o = angles(asf, P[i], heading, restAnk), r = i * C;
        for (let j = 0; j < C; j++) F[r + j] = o[CH[j]] ?? 0;
        const rel = mid[i].clone().sub(mid[0]);
        F[r + iX] = rel.dot(left) / leg; F[r + iZ] = rel.dot(fz) / leg;
        F[r + iY] = (mid[i].y - ground - (B.lfemur.len + B.ltibia.len + ankStance)) / leg;
        // (every angle made continuous: a spin, or an arm turned past 180 degrees, is not a jump from +180 to -180)
        if (i) for (let j = 0; j < C; j++) if (j !== iX && j !== iY && j !== iZ) F[r + j] = F[r - C + j] + wrapA(F[r + j] - F[r - C + j]);
    }
    // a one-frame spike (a marker lost for a frame) taken out: the middle of each three frames
    for (let j = 0; j < C; j++) {
        let a0 = F[j], a1 = F[C + j];
        for (let i = 1; i < n - 1; i++) { const a2 = F[(i + 1) * C + j]; F[i * C + j] = Math.max(Math.min(a0, a1), Math.min(Math.max(a0, a1), a2)); a0 = a1; a1 = a2; }
    }
    // the knees: straightened by the capture's calibration offset (their straightest, less 5 degrees), the ankles given
    // the same back, the pelvis raised by what that adds (as mocap_cmu.mjs does for the walks)
    const iLK = CH.indexOf('LK'), iRK = CH.indexOf('RK'), iLA = CH.indexOf('LA'), iRA = CH.indexOf('RA');
    const kmins = []; for (let i = 0; i < n; i++) kmins.push(Math.min(F[i * C + iLK], F[i * C + iRK]));
    const kSorted = [...kmins].sort((a, b) => a - b), off = Math.max(0, Math.min(0.3, kSorted[Math.floor(n * 0.02)] - 5 * Math.PI / 180));
    if (off > 0) for (let i = 0; i < n; i++) {
        const r = i * C, kl = F[r + iLK], kr = F[r + iRK], ks = Math.min(kl, kr);
        F[r + iLK] = Math.max(0.02, kl - off); F[r + iRK] = Math.max(0.02, kr - off);
        F[r + iLA] += kl - F[r + iLK]; F[r + iRA] += kr - F[r + iRK];
        F[r + iY] += (Math.cos(Math.max(0.02, ks - off) / 2) - Math.cos(ks / 2)) * 0.98;
    }
    // seated: only the stretch where the pelvis is lowest (sitting), its longest run
    let a = 0, b = n;
    if (cat === 'seated') {
        const ys = []; for (let i = 0; i < n; i++) ys.push(F[i * C + iY]);
        const yLow = Math.min(...ys), yHigh = median(ys.slice(0, Math.min(n, FPS)));
        if (yHigh - yLow < 0.2) return { why: 'never sits down' };
        const th = yLow + (yHigh - yLow) * 0.25;
        let best = [0, 0];
        for (let i = 0; i < n;) { if (ys[i] > th) { i++; continue; } let j = i; while (j < n && ys[j] <= th) j++; if (j - i > best[1] - best[0]) best = [i, j]; i = j; }
        a = best[0] + 6; b = best[1] - 6;
        if (b - a < FPS * 2) return { why: 'sits for under 2 s' };
    }
    // the clean stretches: an arm raised overhead can flip its angles from one frame to the next (the same arm, other
    // numbers); the clip is cut there and each stretch of 4 s or more kept (2 s for the seated)
    const bad = new Uint8Array(b - a + 1);
    for (let i = a + 1; i < b; i++) for (let j = 0; j < C; j++) { if (j === iX || j === iY || j === iZ) continue; if (Math.abs(F[i * C + j] - F[(i - 1) * C + j]) > 0.6) { bad[i - a] = 1; break; } }
    const minLen = cat === 'seated' ? FPS * 2 : FPS * 4, segs = [], why = [];
    for (let i = a; i < b;) {
        let j = i + 1; while (j < b && !bad[j - a]) j++;
        if (j - i >= minLen) segs.push([i, j]); else why.push(j - i);
        i = j;
    }
    if (!segs.length) return { why: `no clean stretch of ${minLen / FPS} s (angles flip between frames)` };
    const out = [];
    for (const [sa, sb] of segs) {
        const m = sb - sa, G = new Float32Array(m * C);
        G.set(F.subarray(sa * C, sb * C));
        // the slow wander over the floor and the slow turn out (a 4 s moving mean of the root's place and of its turn)
        const win = FPS * 4;
        for (const j of [iX, iZ, iYaw]) {
            const v = new Float32Array(m); for (let i = 0; i < m; i++) v[i] = G[i * C + j];
            const pre = new Float64Array(m + 1); for (let i = 0; i < m; i++) pre[i + 1] = pre[i] + v[i];
            for (let i = 0; i < m; i++) { const lo = Math.max(0, i - win / 2), hi = Math.min(m, i + win / 2); G[i * C + j] = v[i] - (pre[hi] - pre[lo]) / (hi - lo); }
        }
        // a stretch that still wanders (more than 0.9 leg lengths; a dance 1.4) is left out
        let wander = 0; for (let i = 0; i < m; i++) wander = Math.max(wander, Math.hypot(G[i * C + iX], G[i * C + iZ]));
        if (wander > (cat === 'dance' ? 1.4 : 0.9)) { why.push(`wanders ${wander.toFixed(2)}`); continue; }
        // (back into -180..180 degrees: the game turns between two frames the short way)
        for (let i = 0; i < m; i++) for (let j = 0; j < C; j++) if (j !== iX && j !== iY && j !== iZ) G[i * C + j] = wrapA(G[i * C + j]);
        out.push({ frames: G, n: m });
    }
    if (!out.length) return { why: `every stretch wanders too far (${why.join(', ')})` };
    return { segs: out, leg };
}

async function main() {
    fs.mkdirSync(OUT, { recursive: true });
    const credit = 'The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.';
    // 1. the walks (the round 26 pipeline, run on this list)
    const tmp = path.join(TOOLS, 'mocap', 'cache', 'gait_trials.json'), gj = path.join(TOOLS, 'mocap', 'cache', 'gait_rows.json');
    fs.mkdirSync(path.dirname(tmp), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(GAIT));
    console.log(execFileSync(process.execPath, [path.join(TOOLS, 'mocap_cmu.mjs'), '--trials', tmp, '--json', gj, '--slow-knee', '0.5'], { encoding: 'utf8' }).trim().split('\n').map((l) => `  gait: ${l}`).join('\n'));
    const gait = JSON.parse(fs.readFileSync(gj, 'utf8'));
    fs.writeFileSync(path.join(OUT, 'gait.json.gz'), zlib.gzipSync(Buffer.from(JSON.stringify(gait)), { level: 9 }));
    // 2. the clips
    const index = { CH, Q, fps: FPS, credit, clips: [] }, bins = {}, asfs = {}, left = [];
    let desc = {};
    try { for (const r of JSON.parse(fs.readFileSync(path.join(TOOLS, 'mocap', 'cache', 'index.json'), 'utf8'))) desc[r.id] = r; } catch (e) { desc = {}; }
    for (const [t, cat] of CLIPS) {
        const s = t.split('_')[0];
        try {
            asfs[s] ||= parseASF(await fetchOnce(`${s}.asf`));
            const fps = (desc[t] && desc[t].fps) || 120;
            const r = sample(asfs[s], await fetchOnce(`${t}.amc`), fps, t, cat);
            if (!r.segs) { left.push(`${t} (${cat}): ${r.why}`); continue; }
            r.segs.forEach((g, k) => {
                const q = new Int16Array(g.frames.length);
                for (let i = 0; i < q.length; i++) q[i] = Math.max(-32767, Math.min(32767, Math.round(g.frames[i] * Q)));
                const off = (bins[cat] || []).reduce((a, x) => a + x.length / CH.length, 0);
                (bins[cat] ||= []).push(q);
                index.clips.push({ n: r.segs.length > 1 ? `${t}_${k + 1}` : t, cat, use: USE[cat], file: `${cat}.bin.gz`, off, frames: g.n, desc: desc[t] ? desc[t].desc : '' });
            });
        } catch (e) { left.push(`${t} (${cat}): ${e.message}`); }
    }
    let total = 0;
    for (const [cat, list] of Object.entries(bins)) {
        const all = new Int16Array(list.reduce((a, x) => a + x.length, 0));
        let o = 0; for (const x of list) { all.set(x, o); o += x.length; }
        const gz = zlib.gzipSync(Buffer.from(all.buffer), { level: 9 });
        fs.writeFileSync(path.join(OUT, `${cat}.bin.gz`), gz);
        total += gz.length;
        console.log(`  ${cat}: ${list.length} clips, ${(all.length / CH.length / FPS).toFixed(0)} s, ${(gz.length / 1024).toFixed(0)} KB gzipped`);
    }
    fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index));
    const trials = [...new Set([...gait.rows.map((g) => g.n), ...index.clips.map((c) => c.n.split('_').slice(0, 2).join('_'))])];
    fs.writeFileSync(path.join(OUT, 'CREDITS.txt'), `Motion capture: CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu).\n${credit}\nFree to use for any purpose (mocap.cs.cmu.edu/faqs.php).\nTrials used: ${trials.join(', ')}.\nConverted by web/tools/mocap_clips.mjs (round 31).\n`);
    for (const l of left) console.log(`  left out: ${l}`);
    console.log(`wrote ${path.relative(process.cwd(), OUT)}: ${gait.rows.length} walk/run cycles, ${index.clips.length} clips, ${((total + fs.statSync(path.join(OUT, 'gait.json.gz')).size) / 1e6).toFixed(2)} MB`);
}
await main();
