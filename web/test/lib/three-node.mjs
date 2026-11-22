// Lets node import the game's modules that use three.js (the body generator, the wheels):
//   node --import ./web/test/lib/three-node.mjs script.mjs
// 'three' resolves to the copy in web/vendor/, 'three/addons/...' to web/vendor/addons/.
import { register } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'vendor');
const vendor = pathToFileURL(path.join(dir, 'three.module.min.js')).href;
const addons = pathToFileURL(path.join(dir, 'addons')).href + '/';
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) {
    if (s === 'three') return { url: ${JSON.stringify(vendor)}, shortCircuit: true };
    if (s.startsWith('three/addons/')) return { url: ${JSON.stringify(addons)} + s.slice(13), shortCircuit: true };
    return n(s, c);
}`));
