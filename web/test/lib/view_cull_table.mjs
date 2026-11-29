// The before/after table of web/test/view_cull.mjs, as Markdown:
//   node web/test/lib/view_cull_table.mjs before1.json[,before2.json] after1.json[,after2.json]
import fs from 'node:fs';

// (each argument may be several files joined by commas: their levels are merged)
const load = (list) => { const out = { levels: {} }; for (const f of list.split(',')) { const j = JSON.parse(fs.readFileSync(f, 'utf8')); for (const [l, v] of Object.entries(j.levels)) out.levels[l] = { views: { ...((out.levels[l] || {}).views || {}), ...v.views } }; } return out; };
const [a, b] = process.argv.slice(2).map(load);
const k = (n) => (n >= 10000 ? `${(n / 1000).toFixed(0)}k` : `${n}`);
const pct = (x, y) => (x ? `${y <= x ? '-' : '+'}${Math.abs(Math.round((y - x) / x * 100))} %` : '');
const rows = [];
rows.push('| Quality | View | Draw calls before → after | Triangles before → after | Shadow draws before → after | Shadow triangles before → after | Instances drawn before → after | City script ms before → after |');
rows.push('|---|---|---|---|---|---|---|---|');
const tot = {};
for (const level of Object.keys(b.levels)) {
    const A = a.levels[level] && a.levels[level].views, B = b.levels[level].views;
    if (!A) continue;
    for (const v of Object.keys(B)) {
        const x = A[v], y = B[v];
        if (!x || !y) continue;
        const t = tot[level] || (tot[level] = { c0: 0, c1: 0, t0: 0, t1: 0, s0: 0, s1: 0, st0: 0, st1: 0, n: 0 });
        t.c0 += x.calls; t.c1 += y.calls; t.t0 += x.tris; t.t1 += y.tris; t.s0 += x.shadowCalls; t.s1 += y.shadowCalls; t.st0 += x.shadowTris; t.st1 += y.shadowTris; t.n++;
        const i0 = x.inst ? x.inst[0] : 0, i1 = y.inst ? y.inst[0] : 0;
        rows.push(`| ${level} | ${v.replace(/_/g, ' ')} | ${x.calls} → ${y.calls} (${pct(x.calls, y.calls)}) | ${k(x.tris)} → ${k(y.tris)} (${pct(x.tris, y.tris)}) | ${x.shadowCalls} → ${y.shadowCalls} | ${k(x.shadowTris)} → ${k(y.shadowTris)} | ${k(i0)} → ${k(i1)} | ${x.cityMs} → ${y.cityMs} |`);
    }
}
rows.push('');
rows.push('| Quality | Views | Draw calls, sum | Triangles, sum | Shadow draws, sum | Shadow triangles, sum |');
rows.push('|---|---|---|---|---|---|');
for (const [level, t] of Object.entries(tot)) rows.push(`| ${level} | ${t.n} | ${t.c0} → ${t.c1} (${pct(t.c0, t.c1)}) | ${k(t.t0)} → ${k(t.t1)} (${pct(t.t0, t.t1)}) | ${t.s0} → ${t.s1} (${pct(t.s0, t.s1)}) | ${k(t.st0)} → ${k(t.st1)} (${pct(t.st0, t.st1)}) |`);
console.log(rows.join('\n'));
