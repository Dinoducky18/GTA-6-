// Puts the main sound measurements from web/test/audio/report.json into web/README.md,
// between the two AUDIO-TABLE markers. Run after node web/test/audio.mjs:
//
//   node web/test/lib/readme-table.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const report = JSON.parse(fs.readFileSync(path.join(here, '..', 'audio', 'report.json'), 'utf8'));
const readme = path.join(here, '..', '..', 'README.md');
const rows = report.rows;
const num = (s) => parseFloat(s);

// ---- levels, one line a scene
let levels = '| Scene (web/test/audio/*.wav) | Seconds | Peak, dBFS | RMS, dBFS | DC offset | Largest step between samples |\n| --- | --- | --- | --- | --- | --- |\n';
let worstPeak = -99, worstDc = 0, worstStep = 0;
for (const [name, title, seconds, stereo] of report.files) {
    const r = rows.find((x) => x[0] === name && x[1].startsWith('peak / rms'));
    const [peak, rms, dc, step] = r[2].split(' / ');
    worstPeak = Math.max(worstPeak, num(peak)); worstDc = Math.max(worstDc, Math.abs(num(dc))); worstStep = Math.max(worstStep, num(step));
    levels += `| ${name}: ${title} | ${seconds}${stereo ? ', stereo' : ''} | ${num(peak).toFixed(1)} | ${num(rms).toFixed(1)} | ${dc} | ${step.replace(' x the typical step', ' x typical')} |\n`;
}

// ---- the measurements that say what each sound is
let table = '| Sound | Measurement | Result | Intended |\n| --- | --- | --- | --- |\n';
const dsp = rows.filter((x) => x[0].startsWith('dsp ') && x[1].startsWith('firing peak'));
const off = dsp.map((x) => { const got = x[2].split(' Hz')[0].split(' / ').map(num), want = x[3].split(' Hz')[0].split(' / ').map(num); return Math.max(Math.abs(got[0] / want[0] - 1), Math.abs(got[1] / want[1] - 1)); });
table += `| engine voice, all ${dsp.length} engine types (in node) | firing frequency at two speeds, the second twice the first | within ${(100 * Math.max(...off)).toFixed(2)} % of rpm / 120 x cylinders for every engine | within 1.5 % |\n`;
const pairs = (scene) => rows.filter((x) => x[0] === scene && / against /.test(x[1])).map((x) => num(x[2]));
for (const r of rows) {
    const [scene, what, value, expected] = r;
    if (scene.startsWith('dsp ') || what.startsWith('peak / rms') || / against /.test(what) || what.startsWith('samples in the soft clip')) continue;
    table += `| ${scene} | ${what} | ${value} | ${expected} |\n`;
}
const e = pairs('engines'), rd = pairs('radio');
if (e.length) table += `| engines against each other | mean difference of the third-octave spectra at the same revs, ${e.length} pairs | ${Math.min(...e).toFixed(1)} to ${Math.max(...e).toFixed(1)} dB | 3 dB or more: measurably different |\n`;
if (rd.length) table += `| radio stations against each other | mean difference of the third-octave spectra, ${rd.length} pairs | ${Math.min(...rd).toFixed(1)} to ${Math.max(...rd).toFixed(1)} dB | 3 dB or more |\n`;

const text = `Levels (full scale is 0 dBFS; the highest peak is ${worstPeak.toFixed(1)} dBFS, the largest DC offset ${worstDc.toExponential(1)}, the largest step between two samples ${worstStep.toFixed(3)} of full scale: nothing clips, and a click would show as a far larger step):\n\n${levels}\nWhat each sound is (${rows.length} measurements in all, ${rows.filter((x) => !x[4]).length} outside their range):\n\n${table}`;
let md = fs.readFileSync(readme, 'utf8');
const a = '<!-- AUDIO-TABLE -->', b = '<!-- /AUDIO-TABLE -->';
const i = md.indexOf(a), j = md.indexOf(b);
if (i < 0) { console.error('README.md has no AUDIO-TABLE marker'); process.exit(1); }
md = md.slice(0, i) + a + '\n' + text + b + (j >= 0 ? md.slice(j + b.length) : md.slice(i + a.length));
fs.writeFileSync(readme, md);
console.log(`README.md: ${report.files.length} scenes, ${rows.length} measurements`);
