// Builds the standalone soft-body demo page.
//
//   node web/test/build_softbody_demo.mjs            writes web/test/softbody_demo.html
//
// One self-contained HTML file (it opens from file://, nothing is loaded): three.js from
// the same place the game's build takes it (web/node_modules/three or web/vendor), the
// three physics modules with their import and export words taken off, and the page
// script web/test/softbody_demo.src.js.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(here, '..');

function threeSource() {
    for (const c of [path.join(WEB, 'node_modules', 'three', 'build', 'three.module.min.js'), path.join(WEB, 'vendor', 'three.module.min.js')]) {
        if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8');
    }
    throw new Error('three.js not found (run node web/build.mjs once: it fetches web/vendor/three.module.min.js)');
}

// three.module.min.js ends with export{a as B,...}: turn it into an object (as web/build.mjs does).
function wrapThree(text) {
    const at = text.lastIndexOf('export{');
    if (at < 0) throw new Error('three.js: export statement not found');
    const end = text.indexOf('}', at);
    const props = text.slice(at + 7, end).split(',').map((s) => s.trim()).filter(Boolean).map((item) => {
        const m = item.match(/^([\w$]+)\s+as\s+([\w$]+)$/);
        return m ? `${m[2]}:${m[1]}` : `${item}:${item}`;
    });
    return `(function(){\n${text.slice(0, at)}\nreturn {${props.join(',')}};\n})()`;
}

// The physics modules only use "import { a, b } from './x.js';" and "export function|const|class".
function plain(file) {
    let code = fs.readFileSync(path.join(WEB, 'src', 'physics', file), 'utf8');
    code = code.replace(/^import\s+\{[^}]*\}\s+from\s+['"][^'"]+['"];?\s*$/gm, '');
    code = code.replace(/^export\s+(function|const|class)\s/gm, '$1 ');
    if (/^\s*(import|export)\s/m.test(code)) throw new Error(`${file}: an import or export form this script does not know`);
    return `// ---- ${file}\n${code}`;
}

const script = [
    '"use strict";',
    `const THREE = ${wrapThree(threeSource())};`,
    plain('softbody.js'), plain('softbody_vehicle.js'), plain('softbody_worker.js'),
    fs.readFileSync(path.join(here, 'softbody_demo.src.js'), 'utf8'),
].join('\n').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>SBS - Sandbox Simulator soft-body demo</title>
<style>
html, body { margin: 0; height: 100%; background: #10141c; overflow: hidden; }
#view { display: block; width: 100vw; height: 100vh; }
#hud { position: fixed; left: 12px; top: 10px; right: 12px; color: #dfe7f2; font: 13px/1.45 ui-monospace, Menlo, Consolas, monospace; white-space: pre-wrap; text-shadow: 0 1px 2px #000; pointer-events: none; }
</style>
</head>
<body>
<canvas id="view"></canvas>
<div id="hud">starting</div>
<script>
${script}
</script>
</body>
</html>
`;
const out = path.join(here, 'softbody_demo.html');
fs.writeFileSync(out, html);
console.log(`wrote ${path.relative(process.cwd(), out)}: ${(fs.statSync(out).size / 1048576).toFixed(2)} MB`);
