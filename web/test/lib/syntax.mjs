// Parses every module of the game (the bundler joins them without reading them, so a
// slip of the pen would only show in the browser).   node web/test/lib/syntax.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'src');
let bad = 0;
const walk = (d) => {
    for (const f of fs.readdirSync(d)) {
        const p = path.join(d, f);
        if (fs.statSync(p).isDirectory()) walk(p);
        else if (p.endsWith('.js')) {
            const r = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: fs.readFileSync(p) });
            if (r.status !== 0) { bad++; console.error(`${path.relative(src, p)}:\n${String(r.stderr).split('\n').slice(0, 6).join('\n')}`); }
        }
    }
};
walk(src);
console.log(bad ? `${bad} file(s) do not parse` : 'every module parses');
process.exit(bad ? 1 : 0);
