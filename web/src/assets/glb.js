// The project's own reader of .glb files (glTF 2.0 binary): the container, the JSON, the
// accessors, and from them three.js geometries, materials and a tree of nodes. Skins and
// animations come back as plain typed arrays for the game's own animation code.
//
//   const glb = await loadGlb(bytes, { renderer, material, texture, anisotropy, maxTexture });
//   glb.scene        THREE.Group: the default scene's nodes (Object3D, Mesh; a mesh of
//                    several primitives is a Group of Meshes), named as in the file
//   glb.nodes[i]     the Object3D of node i;  glb.meshes[i]  [{ geometry, material }] per primitive
//   glb.materials[i] THREE.MeshStandardMaterial (or whatever opts.material returned)
//   glb.skins[i]     { name, joints: [node index], inverseBindMatrices: Float32Array (16 per joint) }
//   glb.animations[i] { name, duration, channels: [{ node, path: 'translation' | 'rotation' | 'scale' | 'weights',
//                    interpolation, times: Float32Array, values: Float32Array }] }
//   glb.json         the glTF document, for anything else
//
// Hooks (all optional):
//   opts.material(def, index, glb)   return a material to use instead of the standard one
//   opts.texture(def, index, glb)    return a texture (or a promise of one) to use instead
//   opts.geometry(geometry, primitive, meshDef)   called for every geometry made
// Extensions read: KHR_mesh_quantization, KHR_texture_transform, KHR_materials_emissive_strength,
// KHR_texture_basisu (KTX2 images, through assets/ktx2.js), KHR_draco_mesh_compression and
// EXT_meshopt_compression (through the official decoders in assets/codecs.js), EXT_texture_webp.
// Not read: cameras, lights, morph targets' names, sparse accessors (an error says so).

import * as THREE from 'three';
import { decodeDraco, decodeMeshopt, hasCodec } from './codecs.js';
import { loadKtx2 } from './ktx2.js';

const COMPONENT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const ITEMS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const ATTRIBUTE = { POSITION: 'position', NORMAL: 'normal', TANGENT: 'tangent', TEXCOORD_0: 'uv', TEXCOORD_1: 'uv1', COLOR_0: 'color', JOINTS_0: 'skinIndex', WEIGHTS_0: 'skinWeight' };
const WRAP = { 33071: THREE.ClampToEdgeWrapping, 33648: THREE.MirroredRepeatWrapping, 10497: THREE.RepeatWrapping };
const FILTER = { 9728: THREE.NearestFilter, 9729: THREE.LinearFilter, 9984: THREE.NearestMipmapNearestFilter, 9985: THREE.LinearMipmapNearestFilter, 9986: THREE.NearestMipmapLinearFilter, 9987: THREE.LinearMipmapLinearFilter };

// The container: { json, bin } (bin: the binary chunk as a Uint8Array, or null).
export function parseGlb(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    if (u8.byteLength < 20 || dv.getUint32(0, true) !== 0x46546C67) throw new Error('GLB: not a binary glTF file');
    if (dv.getUint32(4, true) !== 2) throw new Error(`GLB: version ${dv.getUint32(4, true)} is not supported (2 is)`);
    const total = Math.min(dv.getUint32(8, true), u8.byteLength);
    let json = null, bin = null;
    for (let o = 12; o + 8 <= total;) {
        const len = dv.getUint32(o, true), type = dv.getUint32(o + 4, true);
        if (o + 8 + len > total) throw new Error('GLB: a chunk runs past the end of the file');
        if (type === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(u8.subarray(o + 8, o + 8 + len)));
        else if (type === 0x004E4942 && !bin) bin = u8.subarray(o + 8, o + 8 + len);
        o += 8 + len + ((4 - (len % 4)) % 4);
    }
    if (!json) throw new Error('GLB: no JSON chunk');
    if (!json.asset || !/^2\./.test(String(json.asset.version))) throw new Error('GLB: not glTF 2.0');
    return { json, bin };
}

export async function loadGlb(bytes, opts = {}) {
    const { json, bin } = parseGlb(bytes);
    const need = json.extensionsRequired || [];
    const known = ['KHR_mesh_quantization', 'KHR_texture_transform', 'KHR_materials_emissive_strength', 'KHR_texture_basisu', 'KHR_draco_mesh_compression', 'EXT_meshopt_compression', 'EXT_texture_webp'];
    for (const e of need) if (!known.includes(e)) throw new Error(`GLB: the file requires ${e}, which this reader does not have`);
    const glb = { json, scene: null, scenes: [], nodes: [], meshes: [], materials: [], textures: [], skins: [], animations: [] };

    // ---- buffer views (meshopt-compressed ones are decoded first)
    const views = json.bufferViews || [];
    const viewBytes = new Array(views.length);
    const bufferOf = (i) => { if (i !== 0 || !bin) throw new Error('GLB: only the embedded binary buffer is supported'); return bin; };
    const view = async (i) => {
        if (viewBytes[i]) return viewBytes[i];
        const v = views[i], mo = v.extensions && v.extensions.EXT_meshopt_compression;
        if (mo) {
            if (!hasCodec('meshopt')) throw new Error('GLB: the file is meshopt-compressed and this build has no decoder for it');
            const src = bufferOf(mo.buffer).subarray(mo.byteOffset || 0, (mo.byteOffset || 0) + mo.byteLength);
            viewBytes[i] = await decodeMeshopt(src, mo.count, mo.byteStride, mo.mode, mo.filter || 'NONE');
        } else viewBytes[i] = bufferOf(v.buffer).subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
        return viewBytes[i];
    };

    // ---- accessors: a typed array of its own (tightly packed, aligned)
    const accessorCache = new Map();
    const accessor = async (i) => {
        if (accessorCache.has(i)) return accessorCache.get(i);
        const a = json.accessors[i];
        if (a.sparse) throw new Error('GLB: sparse accessors are not supported');
        const T = COMPONENT[a.componentType], n = ITEMS[a.type];
        if (!T || !n) throw new Error('GLB: unknown accessor type');
        let array;
        if (a.bufferView === undefined) array = new T(a.count * n);
        else {
            const v = views[a.bufferView], src = await view(a.bufferView), off = a.byteOffset || 0;
            const stride = v.byteStride || T.BYTES_PER_ELEMENT * n;
            if (stride === T.BYTES_PER_ELEMENT * n && (src.byteOffset + off) % T.BYTES_PER_ELEMENT === 0) array = new T(src.buffer, src.byteOffset + off, a.count * n).slice();
            else {
                array = new T(a.count * n);
                const dv = new DataView(src.buffer, src.byteOffset + off), B = T.BYTES_PER_ELEMENT;
                const get = T === Float32Array ? (o) => dv.getFloat32(o, true) : T === Uint32Array ? (o) => dv.getUint32(o, true) : T === Uint16Array ? (o) => dv.getUint16(o, true) : T === Int16Array ? (o) => dv.getInt16(o, true) : T === Uint8Array ? (o) => dv.getUint8(o) : (o) => dv.getInt8(o);
                for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) array[k * n + c] = get(k * stride + c * B);
            }
        }
        const out = { array, itemSize: n, normalized: !!a.normalized, count: a.count, min: a.min, max: a.max };
        accessorCache.set(i, out);
        return out;
    };

    // ---- textures
    const texturePromises = new Map();
    const image = async (index) => {
        const im = json.images[index];
        if (im.bufferView === undefined) throw new Error('GLB: images outside the file are not supported');
        return { bytes: await view(im.bufferView), mime: im.mimeType || '' };
    };
    const texture = (index, srgb) => {
        const key = `${index}:${srgb ? 1 : 0}`;
        if (texturePromises.has(key)) return texturePromises.get(key);
        const p = (async () => {
            const def = json.textures[index];
            if (opts.texture) { const t = await opts.texture(def, index, glb, srgb); if (t) return t; }
            const ex = def.extensions || {};
            const basisu = ex.KHR_texture_basisu, webp = ex.EXT_texture_webp;
            const source = basisu ? basisu.source : webp ? webp.source : def.source;
            const im = await image(source);
            const s = json.samplers && def.sampler !== undefined ? json.samplers[def.sampler] : {};
            let tex;
            if (basisu || im.mime === 'image/ktx2') {
                tex = await loadKtx2(im.bytes, opts.renderer, { anisotropy: opts.anisotropy, skipLevels: opts.skipLevels || 0 });
            } else {
                const blob = new Blob([im.bytes], { type: im.mime || 'image/png' });
                const o = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
                let bmp = await createImageBitmap(blob, o);
                if (opts.maxTexture && Math.max(bmp.width, bmp.height) > opts.maxTexture) {
                    const k = opts.maxTexture / Math.max(bmp.width, bmp.height);
                    const small = await createImageBitmap(blob, { ...o, resizeWidth: Math.max(1, Math.round(bmp.width * k)), resizeHeight: Math.max(1, Math.round(bmp.height * k)), resizeQuality: 'high' });
                    bmp.close(); bmp = small;
                }
                tex = new THREE.Texture(bmp);
                tex.flipY = false;
                tex.magFilter = FILTER[s.magFilter] || THREE.LinearFilter;
                tex.minFilter = FILTER[s.minFilter] || THREE.LinearMipmapLinearFilter;
                tex.anisotropy = opts.anisotropy || 1;
                tex.needsUpdate = true;
            }
            tex.wrapS = WRAP[s.wrapS] || THREE.RepeatWrapping; tex.wrapT = WRAP[s.wrapT] || THREE.RepeatWrapping;
            tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            tex.name = def.name || im.name || '';
            return tex;
        })();
        texturePromises.set(key, p);
        return p;
    };
    const mapOf = async (info, srgb) => {
        if (!info) return null;
        let tex = await texture(info.index, srgb);
        const tt = info.extensions && info.extensions.KHR_texture_transform;
        if (tt) {
            tex = tex.clone(); tex.needsUpdate = true;
            if (tt.offset) tex.offset.fromArray(tt.offset);
            if (tt.scale) tex.repeat.fromArray(tt.scale);
            if (tt.rotation) tex.rotation = tt.rotation;
        }
        tex.channel = info.texCoord || 0;
        return tex;
    };

    // ---- materials
    const material = async (index) => {
        if (index === undefined) return (glb.defaultMaterial ||= new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }));
        if (glb.materials[index]) return glb.materials[index];
        const def = json.materials[index];
        let m = opts.material ? await opts.material(def, index, glb) : null;
        if (!m) {
            const pbr = def.pbrMetallicRoughness || {};
            m = new THREE.MeshStandardMaterial({ roughness: pbr.roughnessFactor ?? 1, metalness: pbr.metallicFactor ?? 1 });
            m.name = def.name || '';
            if (pbr.baseColorFactor) { m.color.setRGB(pbr.baseColorFactor[0], pbr.baseColorFactor[1], pbr.baseColorFactor[2]); m.opacity = pbr.baseColorFactor[3] ?? 1; }
            m.map = await mapOf(pbr.baseColorTexture, true);
            const mr = await mapOf(pbr.metallicRoughnessTexture, false);
            if (mr) { m.roughnessMap = mr; m.metalnessMap = mr; }
            m.normalMap = await mapOf(def.normalTexture, false);
            if (m.normalMap && def.normalTexture.scale !== undefined) m.normalScale.set(def.normalTexture.scale, def.normalTexture.scale);
            m.aoMap = await mapOf(def.occlusionTexture, false);
            if (m.aoMap && def.occlusionTexture.strength !== undefined) m.aoMapIntensity = def.occlusionTexture.strength;
            if (def.emissiveFactor) m.emissive.setRGB(def.emissiveFactor[0], def.emissiveFactor[1], def.emissiveFactor[2]);
            m.emissiveMap = await mapOf(def.emissiveTexture, true);
            const es = def.extensions && def.extensions.KHR_materials_emissive_strength;
            if (es && es.emissiveStrength !== undefined) m.emissiveIntensity = es.emissiveStrength;
            if (def.alphaMode === 'MASK') m.alphaTest = def.alphaCutoff ?? 0.5;
            else if (def.alphaMode === 'BLEND') { m.transparent = true; m.depthWrite = false; }
            if (def.doubleSided) m.side = THREE.DoubleSide;
        }
        glb.materials[index] = m;
        return m;
    };

    // ---- meshes
    const mesh = async (index) => {
        if (glb.meshes[index]) return glb.meshes[index];
        const def = json.meshes[index], prims = [];
        for (const p of def.primitives) {
            if (p.mode !== undefined && p.mode !== 4) { console.warn(`GLB: mesh "${def.name || index}" has a primitive that is not triangles, skipped`); continue; }
            const g = new THREE.BufferGeometry();
            const dr = p.extensions && p.extensions.KHR_draco_mesh_compression;
            if (dr) {
                if (!hasCodec('draco')) throw new Error('GLB: the file is Draco-compressed and this build has no decoder for it');
                const types = {};
                for (const name in dr.attributes) { const a = json.accessors[p.attributes[name]]; types[name] = (COMPONENT[a ? a.componentType : 5126] || Float32Array).name; }
                const r = await decodeDraco(await view(dr.bufferView), dr.attributes, types);
                for (const name in r.attributes) {
                    const a = json.accessors[p.attributes[name]], at = r.attributes[name];
                    g.setAttribute(ATTRIBUTE[name] || name.toLowerCase(), new THREE.BufferAttribute(at.array, at.itemSize, !!(a && a.normalized)));
                }
                if (r.index) g.setIndex(new THREE.BufferAttribute(g.attributes.position && g.attributes.position.count < 65536 ? new Uint16Array(r.index) : r.index, 1));
            } else {
                for (const name in p.attributes) {
                    const a = await accessor(p.attributes[name]);
                    g.setAttribute(ATTRIBUTE[name] || name.toLowerCase(), new THREE.BufferAttribute(a.array, a.itemSize, a.normalized));
                }
                if (p.indices !== undefined) { const a = await accessor(p.indices); g.setIndex(new THREE.BufferAttribute(a.array instanceof Uint8Array ? new Uint16Array(a.array) : a.array, 1)); }
            }
            const pa = p.attributes.POSITION !== undefined ? json.accessors[p.attributes.POSITION] : null;
            if (pa && pa.min && pa.max && !pa.normalized) {
                g.boundingBox = new THREE.Box3(new THREE.Vector3().fromArray(pa.min), new THREE.Vector3().fromArray(pa.max));
                g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
            } else { g.computeBoundingBox(); g.computeBoundingSphere(); }
            if (!g.attributes.normal) g.computeVertexNormals();
            if (opts.geometry) opts.geometry(g, p, def);
            prims.push({ geometry: g, material: await material(p.material) });
        }
        glb.meshes[index] = prims;
        return prims;
    };

    // ---- nodes
    const defs = json.nodes || [];
    for (let i = 0; i < defs.length; i++) {
        const d = defs[i];
        let o;
        if (d.mesh !== undefined) {
            const prims = await mesh(d.mesh);
            if (prims.length === 1) o = new THREE.Mesh(prims[0].geometry, prims[0].material);
            else { o = new THREE.Group(); for (const p of prims) o.add(new THREE.Mesh(p.geometry, p.material)); }
        } else o = new THREE.Object3D();
        o.name = d.name || '';
        if (d.matrix) { o.matrix.fromArray(d.matrix); o.matrix.decompose(o.position, o.quaternion, o.scale); }
        else {
            if (d.translation) o.position.fromArray(d.translation);
            if (d.rotation) o.quaternion.fromArray(d.rotation);
            if (d.scale) o.scale.fromArray(d.scale);
        }
        o.userData.gltf = { node: i, skin: d.skin, extras: d.extras };
        glb.nodes.push(o);
    }
    for (let i = 0; i < defs.length; i++) for (const c of defs[i].children || []) glb.nodes[i].add(glb.nodes[c]);
    for (const s of json.scenes || []) {
        const g = new THREE.Group();
        g.name = s.name || '';
        for (const n of s.nodes || []) g.add(glb.nodes[n]);
        glb.scenes.push(g);
    }
    glb.scene = glb.scenes[json.scene || 0] || new THREE.Group();

    // ---- skins and animations, as numbers
    for (const s of json.skins || []) {
        const ibm = s.inverseBindMatrices !== undefined ? (await accessor(s.inverseBindMatrices)).array : null;
        glb.skins.push({ name: s.name || '', joints: s.joints.slice(), skeleton: s.skeleton, inverseBindMatrices: ibm });
    }
    for (const a of json.animations || []) {
        const channels = [];
        let duration = 0;
        for (const c of a.channels) {
            const smp = a.samplers[c.sampler];
            const times = (await accessor(smp.input)).array, out = await accessor(smp.output);
            // (normalized integers, as KHR_mesh_quantization allows for rotations, become floats)
            let values = out.array;
            if (!(values instanceof Float32Array)) {
                const k = out.normalized ? (values instanceof Int8Array ? 1 / 127 : values instanceof Uint8Array ? 1 / 255 : values instanceof Int16Array ? 1 / 32767 : 1 / 65535) : 1;
                values = Float32Array.from(values, (v) => Math.max(-1, v * k));
            }
            if (times.length) duration = Math.max(duration, times[times.length - 1]);
            channels.push({ node: c.target.node, path: c.target.path, interpolation: smp.interpolation || 'LINEAR', times: times instanceof Float32Array ? times : Float32Array.from(times), values });
        }
        glb.animations.push({ name: a.name || '', duration, channels });
    }
    return glb;
}
