// Los Angeles (round 23): what the city draws and moves by itself once the game stands (browser only: three.js).
// The game calls install(game) through the cities' runtime registry (world/cities/runtime.js; game/cities.js).
//   - the Hollywood Sign's letters lit at night: a face on the front of every stroke of the nine letters
//     (LA_SITES.SIGN, left by landmarks.js), one mesh with one small shader that reads no texture, drawn from
//     dusk to dawn, bright enough for the bloom; by day the letters are the white boxes of the static pass
//   - the beach's moving parts (beach_rt.js): the wheel turning, the coaster's train, the surfers and swimmers
import * as THREE from 'three';
import { CITY } from '../../../core/city.js';
import { LA_SITES } from './sites.js';
import { BeachScene } from './beach_rt.js';

const HERE = CITY === 'losangeles';

const SIGN_VERT = /* glsl */`
    attribute float aV;
    attribute vec3 aOut;      // the way this corner grows when the letter is seen from far (the face's own plane)
    uniform float uNight;
    varying float vV; varying float vK;
    void main() {
        vV = aV;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float d = distance(cameraPosition, wp.xyz);
        // (from across the city a stroke is thinner than a pixel: the letters grow a little bolder with distance, so
        // the word still reads as the bloom takes it)
        wp.xyz += aOut * clamp((d - 300.0) * 0.00034, 0.0, 1.5);
        // (the air takes a little of it far off; within a few metres it is no brighter than a lit board)
        vK = uNight * (0.55 + 0.45 * exp(-d * 0.00025)) * mix(0.55, 1.0, smoothstep(8.0, 60.0, d));
        gl_Position = projectionMatrix * viewMatrix * wp;
    }`;
const SIGN_FRAG = /* glsl */`
    uniform vec3 uCol;
    varying float vV; varying float vK;
    void main() {
        // lit from the floodlights at its foot: brightest low on the letter, a little less at its top
        float k = vK * (1.15 - 0.35 * vV);
        gl_FragColor = vec4(uCol * k, 1.0);
    }`;

// one quad per stroke, a hand's breadth in front of its face
export function signMesh(strokes) {
    const n = strokes.length, pos = new Float32Array(n * 12), av = new Float32Array(n * 4), out = new Float32Array(n * 12), idx = [];
    strokes.forEach((s, i) => {
        const c = Math.cos(s.yaw), sn = Math.sin(s.yaw), hw = s.w / 2 - 0.04, hh = s.h / 2 - 0.04;
        // the frame's u axis in the world: (cos, -sin); the face looks along v: (sin, cos)
        const ux = c, uz = -sn;
        const P = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
        P.forEach(([u, v], k) => { const o = (i * 4 + k) * 3; pos[o] = s.x + ux * u; pos[o + 1] = s.y + v; pos[o + 2] = s.z + uz * u; av[i * 4 + k] = v > 0 ? 1 : 0; out[o] = ux * Math.sign(u); out[o + 1] = Math.sign(v); out[o + 2] = uz * Math.sign(u); });
        const b = i * 4; idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aV', new THREE.BufferAttribute(av, 1));
    geo.setAttribute('aOut', new THREE.BufferAttribute(out, 3));
    geo.setIndex(idx);
    geo.computeBoundingSphere(); geo.boundingSphere.radius += 4;
    const mat = new THREE.ShaderMaterial({
        uniforms: { uNight: { value: 0 }, uCol: { value: new THREE.Color(1.0, 0.97, 0.9).multiplyScalar(2.4) } },
        vertexShader: SIGN_VERT, fragmentShader: SIGN_FRAG,
        side: THREE.FrontSide, fog: false, toneMapped: false, depthWrite: true,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'hollywood sign letters'; mesh.visible = false; mesh.renderOrder = 2;
    mesh.userData.motion = 'none';
    return mesh;
}

export default {
    install(game) {
        if (!HERE) return null;
        const scene = game.world.scene, out = { sign: null, beach: null };
        if (LA_SITES.SIGN.length) { out.sign = signMesh(LA_SITES.SIGN); scene.add(out.sign); }
        try { if (LA_SITES.BEACH) out.beach = new BeachScene(game, LA_SITES.BEACH); } catch (e) { console.warn('Los Angeles beach:', e && e.message); }
        game.losangeles = out;
        return {
            perfName: 'losangeles',
            update(dt) {
                const sky = game.world.sky, night = sky ? sky.night : 0;
                if (out.sign) {
                    // (from dusk: the lights come on as the sun goes, full by night)
                    const k = Math.min(1, Math.max(0, (night - 0.05) / 0.5));
                    out.sign.visible = k > 0;
                    out.sign.material.uniforms.uNight.value = k;
                }
                if (out.beach) out.beach.update(dt, night);
            },
        };
    },
};
