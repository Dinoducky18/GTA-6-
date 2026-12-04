// Unit test for the support report's plain functions (web/src/core/reportlib.js). No browser needed:
//
//   node web/test/report.test.mjs
//
// The scrubber (nothing that says who the player is or where their files are may pass), the settings as they may
// be shown, the frame-time numbers and the lines of the warnings log.

import { scrub, publicSettings, settingsLines, FrameRing, frameStats, frameLines, logLines } from '../src/core/reportlib.js';

let failed = 0, n = 0;
const ok = (cond, what) => { n++; if (!cond) { failed++; console.log(`  FAILED: ${what}`); } };
const eq = (got, want, what) => ok(got === want, `${what}\n      got:  ${JSON.stringify(got)}\n      want: ${JSON.stringify(want)}`);

// ---- the scrubber: [input, expected] (null: only "the user's part is gone" is checked)
const CASES = [
    ['plain text stays', 'plain text stays'],
    ['at main (file:///C:/Users/Marta%20Lopez/Desktop/SBS-SandboxSimulator.html:1203:17)', 'at main (<path>/SBS-SandboxSimulator.html:1203:17)'],
    ['file:///home/marta/games/sbs/SBS-SandboxSimulator-lite.html', '<path>/SBS-SandboxSimulator-lite.html'],
    ['Failed to load C:\\Users\\Marta Lopez\\AppData\\Roaming\\SBS - Sandbox Simulator\\sbs-desktop.json now', 'Failed to load <path>/sbs-desktop.json now'],
    ['C:\\Users\\Marta', '<path>/<user>'],
    ['open D:/Spiele/SBS/game.js:10:2 failed', 'open <path>/game.js:10:2 failed'],
    // (a Unix path with a space in a folder name ends at the space: what matters is that the user's part is gone)
    ['ENOENT: /home/marta/.config/SBS - Sandbox Simulator/x.txt', null],
    ['read "/Users/marta/Library/Application Support/SBS/save.json"', null],
    ['(/home/marta)', '(<path>/<user>)'],
    ['\\\\nas01\\marta\\saves\\slot1.json', '<path>/slot1.json'],
    ['could not play https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abcdef', 'could not play https://open.spotify.com/...'],
    ['https://user:secret@example.com/a/b', 'https://example.com/...'],
    ['https://www.youtube.com/', 'https://www.youtube.com/'],
    ['spotify:playlist:37i9dQZF1DXcBWIGoYBM5M', 'spotify:...'],
    ['mail marta.lopez@example.org please', 'mail <email> please'],
    ['app://hd/game.js:1:2345', 'app://hd/game.js:1:2345'],
    ['ratio 16:9, time 12:30/45, a/b/c', 'ratio 16:9, time 12:30/45, a/b/c'],
    ['ANGLE (Intel, Intel(R) Arc(TM) Graphics (0x00007D55) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (Intel, Intel(R) Arc(TM) Graphics (0x00007D55) Direct3D11 vs_5_0 ps_5_0, D3D11)'],
    ['blob:file:///C:/Users/Marta/x.html#1', 'blob:<path>/x.html'],
];
for (const [input, want] of CASES) {
    const got = scrub(input);
    if (want === null) ok(!/marta/i.test(got) && got.includes('<path>'), `scrub(${JSON.stringify(input)}) still names the user: ${got}`);
    else eq(got, want, `scrub(${JSON.stringify(input)})`);
}
// whatever goes in, none of these may come out
const NASTY = CASES.map((c) => c[0]).join('\n') + '\nC:\\Users\\Marta Lopez\\Documents\\My Games\\error log.txt\n/Users/marta\n/home/marta/a b/c\nError at C:\\Users\\Marta\n';
const cleaned = scrub(NASTY);
ok(!/marta|lopez/i.test(cleaned), `a user name is left: ${cleaned.split('\n').filter((l) => /marta|lopez/i.test(l)).join(' // ')}`);
ok(!/file:\/\//i.test(cleaned), 'a file:// address is left');
ok(!/(^|[^A-Za-z])[A-Za-z]:[\\/]/.test(cleaned), 'a drive-letter path is left');
ok(!/37i9dQZF1DXcBWIGoYBM5M|secret/.test(cleaned), 'a link\'s own part is left');
eq(scrub(undefined), '', 'scrub(undefined)');
eq(scrub(12), '12', 'scrub(12)');
eq(scrub(cleaned), cleaned, 'scrubbing twice changes nothing more');

// ---- the settings as they may be shown
const S = { quality: 'high', resScale: 0.85, shadows: true, volume: 0.80000001, fpsCap: 'auto', lastLink: 'https://open.spotify.com/track/abc', playerName: 'Marta', homeFolder: 'C:\\Users\\Marta',
    manual: { quality: true, drawDistance: true }, device: { v: 1, raw: 'ANGLE (Intel, Intel(R) Arc(TM) Graphics, D3D11)', tier: 4, chosen: { quality: 'high' } },
    fx: { shadowSize: [512, 512, 512] }, weird: 'spotify:track:abc', recentLinks: ['https://a.example/x'], nested: { deep: { deeper: { deepest: { gone: { x: 1 } } } } }, fn: () => 1, nothing: null };
const pub = publicSettings(S);
eq(pub.quality, 'high', 'a plain setting stays');
eq(pub.volume, 0.8, 'a number is rounded');
eq(pub.shadows, true, 'a switch stays');
eq(pub.lastLink, '(left out)', 'a link is left out');
eq(pub.playerName, '(left out)', 'a name is left out');
eq(pub.homeFolder, '(left out)', 'a folder is left out');
eq(pub.weird, '(left out)', 'a value that looks like a link is left out, whatever its name');
eq(pub.recentLinks, '(left out)', 'a list of links is left out');
eq(pub.device.raw, 'ANGLE (Intel, Intel(R) Arc(TM) Graphics, D3D11)', 'the device record stays');
eq(JSON.stringify(pub.fx), '{"shadowSize":[512,512,512]}', 'nested numbers stay');
ok(!('fn' in pub), 'a function is not a setting');
ok(JSON.stringify(pub.nested).includes('(...)'), 'deep nesting is cut');
const lines = settingsLines(S).join('\n');
ok(/quality=high/.test(lines) && /manual: \{/.test(lines), 'the settings lines carry the plain and the nested values');
ok(!/Marta|spotify\.com|abc/.test(lines), `the settings lines carry nothing personal: ${lines}`);

// ---- the frame-time numbers
const ring = new FrameRing(3600);
eq(frameStats(ring).frames, 0, 'an empty ring');
ok(/No frames/.test(frameLines(frameStats(ring))[0]), 'an empty ring says so');
for (let i = 0; i < 1000; i++) ring.push(16);
ring.push(40); ring.push(60); ring.push(100);
let st = frameStats(ring, 600000);
eq(st.frames, 1003, 'all the frames');
eq(st.median, 16, 'the median');
eq(st.worst, 100, 'the worst');
eq(st.over33, 3, 'frames over 33 ms');
eq(st.over50, 2, 'frames over 50 ms');
ok(Math.abs(st.avg - (16000 + 200) / 1003) < 0.01, 'the average');
eq(st.low1, 16, 'the 1 % low (the 99th percentile frame)');
eq(st.low01, 60, 'the 0.1 % low');
// only the last minute counts, and the ring forgets its oldest
const r2 = new FrameRing(3600);
for (let i = 0; i < 5000; i++) r2.push(i < 2000 ? 500 : 20);
st = frameStats(r2, 60000);
eq(st.frames, 3000, 'a minute of 20 ms frames');
eq(st.worst, 20, 'the 500 ms frames of long ago are not in it');
eq(r2.n, 3600, 'the ring holds 3600');
ok(frameLines(st).join('\n').includes('1 % low'), 'the lines name the 1 % low');

// ---- the log
const log = logLines([{ kind: 'warn', text: 'slow', at: 1.234, last: 9.5, n: 3 }, { kind: 'error', text: 'TypeError: x\n    at f (file:///C:/Users/Marta/SBS.html:1:2)', at: 12, last: 12, n: 1 }]);
ok(/\[\s+1\.2 s\] warn x3 \(last at 9\.5 s\): slow/.test(log[0]), `a repeated line: ${log[0]}`);
ok(/error: TypeError: x \| at f \(<path>\/SBS\.html:1:2\)/.test(log[1]) && !/Marta/.test(log[1]), `a stack is one line and scrubbed: ${log[1]}`);
eq(logLines([])[0], 'None.', 'an empty log');
eq(logLines(Array.from({ length: 80 }, (_, i) => ({ kind: 'warn', text: 'w' + i, at: i, n: 1 }))).length, 50, 'at most 50 lines');

console.log(failed ? `[report.test] FAILED: ${failed} of ${n} checks` : `[report.test] passed: ${n} checks`);
process.exit(failed ? 1 : 0);
