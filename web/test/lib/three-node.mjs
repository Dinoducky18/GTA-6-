// Lets node import the game's modules that use three.js (the body generator, the wheels):
//   node --import ./web/test/lib/three-node.mjs script.mjs
// 'three' resolves to the copy in web/vendor/.
import { register } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const vendor = pathToFileURL(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'vendor', 'three.module.min.js')).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { if (s === 'three') return { url: ${JSON.stringify(vendor)}, shortCircuit: true }; return n(s, c); }`));
