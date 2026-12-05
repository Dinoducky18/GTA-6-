// Round 22 (graphics): the motion vectors of what sways (render/motionsway.js), the part that needs no browser.
//   node --import ./web/test/lib/three-node.mjs web/test/r22mv.test.mjs
// The motion pass takes each swaying material's displacement from the colour material itself. The lawn's grass
// (world/pbr/clutter.js) only exists in the builds with the photographed assets, which the browser test
// (r22mv.mjs, the build without assets) cannot draw; here its material is made as the game makes it and the shader
// the motion pass builds from it is checked for its shape: the sway is there, as a function of the phase given.
// The far tree cards' material (world/impostor.js) likewise.
import * as THREE from 'three';
import { Sway } from '../src/render/motionsway.js';
import { Grass } from '../src/world/pbr/clutter.js';
import { impostorMaterial } from '../src/world/impostor.js';

let fail = 0;
const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fail++; };
const motion = { uniforms: { uCurVP: { value: new THREE.Matrix4() }, uPrevVP: { value: null }, tDepth: { value: null }, uProj: { value: new THREE.Vector4() } }, culler: null };
const sway = new Sway(motion);
const body = (vs) => vs.slice(vs.indexOf('vec3 nhSwayPos('), vs.indexOf('void main()'));

// the lawn's grass
const city = { quality: { name: 'high', antialias: false }, plan: {}, scene: { add() {} } };
const grass = new Grass(city, { atlas: { blades: { data: new Uint8Array(4 * 4 * 4), size: 4 } }, masks: {} });
ok(grass.ok && grass.mesh.material.userData.motionSway && grass.mesh.material.userData.motionSway.kind === 'grass', 'the lawn\'s grass says that it sways');
const it = sway.add(grass.mesh);
ok(!!it, 'the motion pass takes the grass');
if (it) {
    const vs = it.mat.vertexShader, b = body(vs);
    ok(/vec3 nhSwayPos\(float nhA0\)/.test(vs) && b.includes('transformed.x += w * 0.07 * position.y') && b.includes('sin(nhA0 * 1.7'), 'its motion shader holds the grass\'s own sway, by the phase it is given');
    ok(!/\buTime\b/.test(b) && vs.includes('nhSwayPos(uTime)') && vs.includes('nhSwayPos(nhP0)'), 'evaluated with this frame\'s phase and the last frame\'s');
    ok(it.mat.uniforms.uTime === grass.uTime && it.mat.uniforms.uGust === grass.uGust && it.mat.uniforms.uCam === grass.uCam, 'reading the grass\'s own uniforms (the same objects)');
    ok(it.tU === grass.uTime, 'and its phase is the one the pass follows');
}

// the far tree cards
const wind = { uTime: { value: 0 }, uWindL: { value: new THREE.Vector3(1, 0.2, 0) } };
const card = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), impostorMaterial(null, { treeNear: 145, antialias: false }, wind), 4);
const ic = sway.add(card);
ok(!!ic && ic.kind === 'card' && ic.from === 145, 'the far cards are taken, from where the near trees end');
if (ic) {
    const vs = ic.mat.vertexShader, b = body(vs);
    ok(/vec3 nhSwayPos\(float nhA0, vec3 nhA1\)/.test(vs) && b.includes('float s = nhA1.y;') && !/\buTime\b|\buWindL\b/.test(b), 'their motion shader sways by the phase and the wind it is given');
    ok(vs.includes('nhSwayPos(uTime, uWindL)') && vs.includes('nhSwayPos(nhP0, nhP1)') && ic.tU === wind.uTime && ic.wU === wind.uWindL, 'now and a frame ago, from the cards\' own uniforms');
}
// a material that does not sway, or of another shape, is left alone
ok(sway.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial())) === null, 'a material without the mark is not taken');
const odd = new THREE.MeshStandardMaterial(); odd.userData.motionSway = { kind: 'grass' };
const warn = console.warn; let warned = 0; console.warn = () => { warned++; };
ok(sway.add(new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), odd, 1)) === null && warned === 1, 'a marked material with no sway in its shader is refused with a warning (it keeps the camera\'s reprojection)');
console.warn = warn;

console.log(fail ? `[r22mv.test] FAILED (${fail})` : '[r22mv.test] passed');
process.exit(fail ? 1 : 0);
