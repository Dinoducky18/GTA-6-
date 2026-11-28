// Read the cached OpenStreetMap tiles (web/tools/miami/cache/*.osm, written by
// fetch_osm.mjs) into one store: nodes, ways and relations by id, each once. Only what
// the converter uses is kept (positions, tags, member lists); the editing history in
// the files (users, changesets, timestamps) is never read.
import fs from 'node:fs';
import path from 'node:path';

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unesc = (s) => s.indexOf('&') < 0 ? s : s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e] ?? m));
const attr = (line, k) => { const i = line.indexOf(` ${k}="`); if (i < 0) return null; const j = line.indexOf('"', i + k.length + 3); return line.slice(i + k.length + 3, j); };

export function loadStore(cacheDir) {
    const nodes = new Map(), ways = new Map(), rels = new Map();
    const files = fs.readdirSync(cacheDir).filter((f) => f.endsWith('.osm')).sort();
    for (const f of files) {
        const text = fs.readFileSync(path.join(cacheDir, f), 'utf8');
        let cur = null, kind = 0;
        let p = 0;
        while (p < text.length) {
            let q = text.indexOf('\n', p); if (q < 0) q = text.length;
            const line = text.slice(p, q).trim(); p = q + 1;
            if (line.startsWith('<node ')) {
                const id = +attr(line, 'id');
                const n = nodes.get(id) || { lat: +attr(line, 'lat'), lon: +attr(line, 'lon'), tags: null };
                nodes.set(id, n);
                cur = line.endsWith('/>') ? null : n; kind = 1;
            } else if (line.startsWith('<way ')) {
                const id = +attr(line, 'id');
                if (ways.has(id)) { cur = null; kind = 0; continue; }
                cur = { id, nds: [], tags: {} }; ways.set(id, cur); kind = 2;
            } else if (line.startsWith('<relation ')) {
                const id = +attr(line, 'id');
                const old = rels.get(id);
                cur = { id, members: [], tags: {} }; rels.set(id, cur); kind = 3;
                if (old) { cur.members = old.members; cur.tags = old.tags; cur.dup = true; }
            } else if (line.startsWith('<nd ')) {
                if (cur && kind === 2) cur.nds.push(+attr(line, 'ref'));
            } else if (line.startsWith('<member ')) {
                if (cur && kind === 3 && !cur.dup) cur.members.push({ type: attr(line, 'type'), ref: +attr(line, 'ref'), role: unesc(attr(line, 'role') || '') });
            } else if (line.startsWith('<tag ')) {
                if (!cur) continue;
                const k = unesc(attr(line, 'k')), v = unesc(attr(line, 'v'));
                if (kind === 1) (cur.tags || (cur.tags = {}))[k] = v;
                else if (!cur.dup) cur.tags[k] = v;
            } else if (line.startsWith('</')) { cur = null; kind = 0; }
        }
    }
    return { nodes, ways, rels };
}
