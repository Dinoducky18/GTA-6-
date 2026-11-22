// Puts the island on screen: ground, roads, buildings, roofs, trees, street furniture,
// signs, water features, lamp glows and the traffic-light heads, each category as one
// mesh (instanced where it repeats), refreshed around the camera as it moves.

import * as THREE from 'three';
import { NearField, makeInstanced } from './nearfield.js';
import { buildBuildings } from './buildings.js';
import { buildGround, groundMaterial } from './roads.js';
import { Terrain, paintAlbedo, terrainMaterial } from './terrain.js';
import { makeFacadeArray, makeSignAtlas, makeRoadArray, makeDetailTexture, makeLeafTexture, makeGlowTexture, SIGN_COLS, SIGN_ROWS } from './textures.js';
import { propGeometry, smallLampGeometry, treeCrownNear, treeCrownFar, treeTrunk, containerGeometry, PROP_PHYS } from './props.js';
import { hintedMaterial } from '../core/geom.js';
import { PROP, TREE } from './lots.js';
import { FAC } from './styles.js';
import { Colliders } from './collision.js';
import { WORLD } from './plan.js';
import { PBR, pbrTerrain, pbrGround, pbrFacade, pbrPlain, pbrCyl, pbrContainer, pbrGable, pbrTrunk, pbrLeaf, pbrSwapProps, pbrDress, pbrUpdate } from './pbr/hooks.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);

export class City {
    constructor(plan, content, renderer, scene, quality) {
        this.plan = plan;
        this.C = content;
        this.scene = scene;
        this.quality = quality;
        this.fields = [];
        this.materials = { night: [], wet: [] };
        this.time = 0;
        this.renderer = renderer;
    }

    build(progress) {
        const q = this.quality;
        const C = this.C, scene = this.scene;
        const texSize = q.textureSize;
        // ------------------------------------------------ textures
        this.tex = {
            facade: PBR.ready ? null : makeFacadeArray(texSize, this.renderer),
            road: PBR.ready ? null : makeRoadArray(texSize, this.renderer),
            signs: makeSignAtlas(texSize >= 512 ? 1 : 0.5),
            detail: makeDetailTexture(256),
            leafBroad: pbrLeaf('broad') || makeLeafTexture('broad', 256),
            leafPine: pbrLeaf('pine') || makeLeafTexture('pine', 256),
            leafPalm: makeLeafTexture('palm', 256),
            glow: makeGlowTexture(128, 2.0),
        };
        progress && progress('textures');
        // ------------------------------------------------ collision
        this.colliders = new Colliders(WORLD.x0, WORLD.z0, WORLD.x1, WORLD.z1);
        for (const c of C.cols) {
            if (c.t === 'box') this.colliders.addBox(c.x, c.z, c.hx, c.hz, c.y0, c.y1, { tree: false });
            else if (c.t === 'obb') this.colliders.addOBB(c.x, c.z, c.hx, c.hz, c.a, c.y0, c.y1, {});
            else this.colliders.addCircle(c.x, c.z, c.r, c.y0, c.y1, { tree: !!c.tree });
        }
        // ------------------------------------------------ terrain
        const albedo = paintAlbedo(this.plan, C, q.textureSize >= 512 ? 1 : 0.6);
        this.albedo = albedo;
        const tmat = pbrTerrain(this, albedo) || terrainMaterial(albedo, this.tex.detail);
        this.materials.wet.push(tmat);
        this.terrain = new Terrain(this.plan, tmat);
        scene.add(this.terrain.group);
        progress && progress('ground');
        // ------------------------------------------------ roads, pavements, runway
        const gmat = pbrGround(this) || groundMaterial(this.tex.road);
        gmat.userData.uDetail.value = this.tex.detail;
        this.materials.wet.push(gmat);
        const ggeo = buildGround(this.plan, C);
        this.groundMesh = new THREE.Mesh(ggeo, gmat);
        this.groundMesh.receiveShadow = true;
        this.groundMesh.matrixAutoUpdate = false;
        scene.add(this.groundMesh);
        // ------------------------------------------------ buildings
        {
            const built = buildBuildings(C, this.tex.facade);
            const mesh = built.mesh, items = built.items, mat = pbrFacade(this) || built.mat;
            mesh.material = mat;
            // (cast shadows whatever the quality the island is built with: the sun's castShadow
            // and the renderer decide whether a shadow pass runs, and Shadows can be turned on in play)
            mesh.castShadow = true; mesh.receiveShadow = true;
            this.buildings = mesh;
            this.materials.night.push(mat);
            this.facadeMat = mat;
            const industrial = new Set([FAC.METAL_SHED, FAC.FACTORY, FAC.HANGAR]);
            const nf = new NearField(mesh, items, {
                radiusFn: (q) => q.drawDistance + 150, quality: q,
                matrixOf: (b, m) => m.compose(_p.set(b.x, b.y0, b.z), _q.identity(), _s.set(b.w, b.h, b.d)),
                extra: [
                    { name: 'aBox', size: 4, fill: (b, a, o) => { a[o] = b.style; a[o + 1] = b.seed; a[o + 2] = (b.flags & 1) | (industrial.has(b.style) ? 2 : 0); a[o + 3] = b.bury; } },
                    { name: 'aTint', size: 1, fill: (b, a, o) => { a[o] = b.tint; } },
                ],
            });
            this.fields.push(nf);
            scene.add(mesh);
        }
        progress && progress('buildings');
        // ------------------------------------------------ plain boxes (roof clutter, cornices, hedges, fences)
        {
            const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
            const mat = pbrPlain(this) || new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.05 });
            const mesh = makeInstanced(geo, mat, Math.min(C.plain.length, q.plainCap), true);
            mesh.castShadow = true; mesh.receiveShadow = true;
            this.fields.push(new NearField(mesh, C.plain, {
                radiusFn: (q) => Math.min(900, q.drawDistance), quality: q,
                matrixOf: (b, m) => m.compose(_p.set(b.x, b.y, b.z), _q.setFromAxisAngle(UP, b.rot || 0), _s.set(b.w, b.h, b.d)),
                colorOf: (b, c) => c.setHex(b.color),
            }));
            scene.add(mesh);
        }
        // ------------------------------------------------ gabled roofs
        {
            const geo = gableGeometry();
            const mat = pbrGable(this) || roofMaterial();
            const mesh = makeInstanced(geo, mat, C.gables.length, true);
            mesh.castShadow = true; mesh.receiveShadow = true;
            this.fields.push(new NearField(mesh, C.gables, {
                radiusFn: (q) => q.drawDistance, quality: q,
                matrixOf: (b, m) => m.compose(_p.set(b.x, b.y, b.z), _q.setFromAxisAngle(UP, b.rot || 0), _s.set(b.w, b.h, b.d)),
                colorOf: (b, c) => c.setHex(b.color),
            }));
            scene.add(mesh);
        }
        // ------------------------------------------------ cylinders (tanks, chimneys, columns)
        {
            const geo = new THREE.CylinderGeometry(1, 1, 1, 20, 1); geo.translate(0, 0.5, 0);
            const mat = pbrCyl(this) || new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.3 });
            const mesh = makeInstanced(geo, mat, C.cyl.length, true);
            mesh.castShadow = true; mesh.receiveShadow = true;
            this.fields.push(new NearField(mesh, C.cyl, {
                radiusFn: (q) => q.drawDistance, quality: q,
                matrixOf: (b, m) => m.compose(_p.set(b.x, b.y, b.z), _q.identity(), _s.set(b.r, b.h, b.r)),
                colorOf: (b, c) => c.setHex(b.color),
            }));
            scene.add(mesh);
        }
        // ------------------------------------------------ shipping containers
        {
            const geo = containerGeometry();
            const mat = pbrContainer(this) || containerMaterial();
            const mesh = makeInstanced(geo, mat, C.containers.length, true);
            mesh.castShadow = true; mesh.receiveShadow = true;
            this.fields.push(new NearField(mesh, C.containers, {
                radiusFn: (q) => Math.min(1200, q.drawDistance), quality: q,
                matrixOf: (b, m) => m.compose(_p.set(b.x, b.y, b.z), _q.setFromAxisAngle(UP, b.rot), _s.set(1, 1, 1)),
                colorOf: (b, c) => c.setHex(b.color),
            }));
            scene.add(mesh);
        }
        // ------------------------------------------------ signs
        {
            const geo = new THREE.PlaneGeometry(1, 1);
            const mat = signMaterial(this.tex.signs);
            this.materials.night.push(mat);
            const mesh = makeInstanced(geo, mat, C.signs.length, false, [{ name: 'aUvRect', size: 4 }]);
            const rows = SIGN_ROWS, cols = SIGN_COLS;
            this.fields.push(new NearField(mesh, C.signs, {
                radiusFn: (q) => Math.min(700, q.drawDistance), quality: q,
                matrixOf: (b, m) => m.compose(_p.set(b.x, b.y, b.z), _q.setFromAxisAngle(UP, b.rot), _s.set(b.w, b.h, 1)),
                extra: [{ name: 'aUvRect', size: 4, fill: (b, a, o) => { const i = b.idx % (rows * cols); a[o] = (i % cols) / cols; a[o + 1] = 1 - (Math.floor(i / cols) + 1) / rows; a[o + 2] = 1 / cols; a[o + 3] = 1 / rows; } }],
            }));
            scene.add(mesh);
        }
        // ------------------------------------------------ pools and fountains
        {
            const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
            const mat = new THREE.MeshStandardMaterial({ color: 0x3fb8d8, roughness: 0.04, metalness: 0.2, emissive: 0x0a3a4a, emissiveIntensity: 0.6 });
            const mesh = makeInstanced(geo, mat, C.pools.length, false);
            this.fields.push(new NearField(mesh, C.pools, {
                radius: 700,
                matrixOf: (b, m) => m.compose(_p.set(b.x, b.y, b.z), _q.identity(), _s.set(b.round ? b.w * 0.9 : b.w, 1, b.round ? b.d * 0.9 : b.d)),
            }));
            scene.add(mesh);
        }
        progress && progress('details');
        // ------------------------------------------------ trees
        this.buildTrees();
        // ------------------------------------------------ props
        this.propMat = hintedMaterial();
        this.materials.night.push(this.propMat);
        this.propFields = {};
        const byType = {};
        for (const p of C.props) (byType[p.type] || (byType[p.type] = [])).push(p);
        for (const t of Object.keys(byType)) {
            const type = Number(t);
            const list = byType[type];
            const small = list.filter((p) => p.small), normal = pbrSwapProps(this, type, list.filter((p) => !p.small)) ? [] : list.filter((p) => !p.small);
            for (const [items, geoFn] of [[normal, () => propGeometry(type)], [small, smallLampGeometry]]) {
                if (!items.length) continue;
                const mesh = makeInstanced(geoFn(), this.propMat, Math.min(items.length, q.propCap), type === PROP.UMBRELLA);
                mesh.castShadow = (type === PROP.LAMP || type === PROP.BUSSTOP || type === PROP.BILLBOARD || type === PROP.LIFEGUARD);
                mesh.receiveShadow = true;
                const nf = new NearField(mesh, items, {
                    radiusFn: (q) => type === PROP.BILLBOARD ? Math.min(600, q.drawDistance) : type === PROP.LAMP ? Math.min(420, q.drawDistance * 0.45) : q.propRadius, quality: q,
                    matrixOf: (b, m) => m.compose(_p.set(b.x, b.y, b.z), _q.setFromAxisAngle(UP, b.rot || 0), _s.set(1, 1, 1)),
                    colorOf: type === PROP.UMBRELLA ? (b, c) => c.setHex(b.color || 0xffffff) : undefined,
                });
                this.fields.push(nf);
                scene.add(mesh);
                items.forEach((p, i) => { p.field = nf; p.index = i; p.geoFn = geoFn; });
            }
        }
        // breakable colliders for props
        for (const p of C.props) {
            const ph = PROP_PHYS[p.type];
            if (!ph) continue;
            const c = this.colliders.addCircle(p.x, p.z, ph.r, p.y, p.y + ph.h, { breakable: ph.breakSpeed < 50, prop: p, phys: ph });
            p.col = c;
        }
        // scattered props, decals and grass (before the glows: park lamps bring lights)
        pbrDress(this);
        // traffic light posts and their lamps
        this.buildTrafficLights();
        // lamp glows and light pools
        this.buildGlows();
        progress && progress('streets');
        for (const f of this.fields) f.update(0, 0, true);
    }

    buildTrees() {
        const q = this.quality, C = this.C, scene = this.scene;
        const types = [TREE.BROAD, TREE.PINE, TREE.PALM, TREE.CYPRESS, TREE.CACTUS];
        const leafMat = (tex, tint) => {
            const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.38, alphaToCoverage: !!q.antialias, side: THREE.DoubleSide, vertexColors: true, color: tint, roughness: 0.85, metalness: 0 });
            m.userData.uTime = { value: 0 };
            m.onBeforeCompile = (sh) => {
                sh.uniforms.uTime = m.userData.uTime;
                sh.vertexShader = sh.vertexShader
                    .replace('#include <common>', '#include <common>\nuniform float uTime;')
                    .replace('#include <begin_vertex>', `#include <begin_vertex>
                        {
                            vec3 ip = vec3(instanceMatrix[3].x, 0.0, instanceMatrix[3].z);
                            float w = sin(uTime * 1.3 + ip.x * 0.11 + ip.z * 0.07) * 0.5 + sin(uTime * 2.7 + ip.z * 0.13) * 0.25;
                            float k = max(transformed.y - 2.5, 0.0) * 0.022;
                            transformed.x += w * k; transformed.z += w * k * 0.6;
                        }`);
            };
            this.leafMats = this.leafMats || [];
            this.leafMats.push(m);
            return m;
        };
        const trunkMat = pbrTrunk(this) || hintedMaterial();
        const farMat = hintedMaterial();
        const crownTex = { [TREE.BROAD]: this.tex.leafBroad, [TREE.CYPRESS]: this.tex.leafBroad, [TREE.PINE]: this.tex.leafPine, [TREE.PALM]: this.tex.leafPalm };
        this.crownFields = [];
        const crownTint = { [TREE.BROAD]: 0xffffff, [TREE.CYPRESS]: 0x9fbf8f, [TREE.PINE]: 0xffffff, [TREE.PALM]: 0xffffff };
        const matrixOf = (t, m) => m.compose(_p.set(t.x, t.y - 0.1, t.z), _q.setFromAxisAngle(UP, t.rot), _s.setScalar(t.s));
        for (const type of types) {
            const items = C.trees.filter((t) => t.type === type);
            if (!items.length) continue;
            // near: trunk + leaf cards
            const nearR = q.treeNear;
            const trunk = makeInstanced(treeTrunk(type), trunkMat, Math.min(items.length, q.treeNearCap));
            trunk.castShadow = true; trunk.receiveShadow = true;
            this.fields.push(new NearField(trunk, items, { radiusFn: (qq) => qq.treeNear, quality: q, matrixOf }));
            scene.add(trunk);
            const crownGeo = treeCrownNear(type);
            if (crownGeo) {
                const crown = makeInstanced(crownGeo, leafMat(crownTex[type], crownTint[type]), Math.min(items.length, q.treeNearCap));
                crown.castShadow = true; crown.receiveShadow = true;
                const cf = new NearField(crown, items, { radiusFn: (qq) => qq.treeNear, quality: q, matrixOf });
                this.fields.push(cf);
                crownGeo.computeBoundingBox();
                this.crownFields.push({ field: cf, box: crownGeo.boundingBox.clone() });
                scene.add(crown);
            }
            // far: a ring beyond the near radius
            const farGeo = type === TREE.PALM || type === TREE.CACTUS ? treeTrunk(type, true) : mergeFar(treeTrunk(type, true), treeCrownFar(type));
            const far = makeInstanced(farGeo, farMat, Math.min(items.length, q.treeFarCap));
            far.castShadow = false; far.receiveShadow = false;
            const ring = new RingField(far, items, { radiusFn: (qq) => qq.drawDistance * 0.85, innerFn: (qq) => qq.treeNear, quality: q, matrixOf });
            this.fields.push(ring);
            scene.add(far);
        }
    }

    buildTrafficLights() {
        const C = this.C, scene = this.scene;
        const items = C.tlights;
        const mesh = makeInstanced(propGeometry(PROP.TLIGHT), this.propMat, items.length);
        mesh.castShadow = true;
        this.fields.push(new NearField(mesh, items, {
            radius: 500,
            matrixOf: (b, m) => m.compose(_p.set(b.x, b.y, b.z), _q.setFromAxisAngle(UP, b.yaw), _s.set(1, 1, 1)),
        }));
        scene.add(mesh);
        // lamps: two per post (over the road and on the post), coloured by the phase
        const bulbGeo = new THREE.SphereGeometry(0.13, 10, 6);
        const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
        this.bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, Math.max(1, items.length * 2));
        this.bulbs.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, items.length * 2) * 3), 3);
        this.bulbs.frustumCulled = false;
        this.bulbs.count = 0;
        scene.add(this.bulbs);
        this.tlState = new Int8Array(items.length).fill(-1);
    }

    // states: per item 0 red, 1 amber, 2 green. Refreshed a few times a second, only
    // for the posts near the camera.
    updateTrafficLights(stateOf, camPos) {
        const now = this.time;
        if (this.tlNext !== undefined && now < this.tlNext && camPos.distanceToSquared(this.tlCam) < 400) return;
        this.tlNext = now + 0.25;
        (this.tlCam || (this.tlCam = new THREE.Vector3())).copy(camPos);
        const items = this.C.tlights;
        if (!this.tlPos) {
            this.tlPos = new Float32Array(items.length * 6);
            items.forEach((t, i) => {
                const fx = Math.sin(t.yaw), fz = Math.cos(t.yaw);
                this.tlPos.set([t.x + fx * 4.17, t.y + 5.4, t.z + fz * 4.17, t.x + fx * 0.39, t.y + 2.9, t.z + fz * 0.39], i * 6);
            });
            this.tlCols = [new THREE.Color(0xff2a1a).multiplyScalar(3), new THREE.Color(0xffb21a).multiplyScalar(3), new THREE.Color(0x2aff6a).multiplyScalar(3)];
        }
        let n = 0;
        const arr = this.bulbs.instanceMatrix.array, carr = this.bulbs.instanceColor.array, P = this.tlPos;
        const cx = camPos.x, cz = camPos.z;
        for (let i = 0; i < items.length; i++) {
            const t = items[i];
            const dx = t.x - cx, dz = t.z - cz;
            if (dx * dx + dz * dz > 122500) continue;
            const s = stateOf(t);
            const slotY = s === 0 ? 0.3 : s === 1 ? 0 : -0.3;
            const col = this.tlCols[s];
            for (let k = 0; k < 2; k++) {
                const o = n * 16, b = i * 6 + k * 3;
                arr[o] = 1; arr[o + 1] = 0; arr[o + 2] = 0; arr[o + 3] = 0;
                arr[o + 4] = 0; arr[o + 5] = 1; arr[o + 6] = 0; arr[o + 7] = 0;
                arr[o + 8] = 0; arr[o + 9] = 0; arr[o + 10] = 1; arr[o + 11] = 0;
                arr[o + 12] = P[b]; arr[o + 13] = P[b + 1] + slotY; arr[o + 14] = P[b + 2]; arr[o + 15] = 1;
                carr[n * 3] = col.r; carr[n * 3 + 1] = col.g; carr[n * 3 + 2] = col.b;
                n++;
            }
        }
        this.bulbs.count = n;
        this.bulbs.instanceMatrix.needsUpdate = true;
        this.bulbs.instanceColor.needsUpdate = true;
    }

    buildGlows() {
        const C = this.C, scene = this.scene;
        // Halo sprites round lamp heads and ground pools beneath, both additive.
        const lamps = C.lights.filter((l) => l.kind === 'lamp');
        const beacons = C.lights.filter((l) => l.kind === 'beacon');
        const runway = C.lights.filter((l) => l.kind === 'runway');
        this.glowMat = glowMaterial(this.tex.glow);
        const geo = new THREE.InstancedBufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
        const glowItems = [];
        for (const l of lamps) glowItems.push({ x: l.x, y: l.y - 0.15, z: l.z, size: l.small ? 1.6 : 2.6, r: 1.0, g: 0.82, b: 0.55, mode: 0 });
        for (const l of beacons) glowItems.push({ x: l.x, y: l.y, z: l.z, size: 3.5, r: 1.0, g: 0.1, b: 0.05, mode: 1 });
        for (const l of runway) glowItems.push({ x: l.x, y: l.y, z: l.z, size: 1.2, r: 0.7, g: 0.85, b: 1.0, mode: 0 });
        this.glowItems = glowItems;
        const cap = Math.min(glowItems.length, 4000);
        geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
        geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
        geo.instanceCount = 0;
        this.glowGeo = geo;
        this.glowCap = cap;
        const mesh = new THREE.Mesh(geo, this.glowMat);
        mesh.frustumCulled = false;
        mesh.renderOrder = 5;
        scene.add(mesh);
        this.glowMesh = mesh;
        // ground pools
        const poolMat = poolMaterial(this.tex.glow);
        this.poolMat = poolMat;
        const pgeo = new THREE.InstancedBufferGeometry();
        pgeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, 1, 1, 0, -1, -1, 0, -1, -1, 0, 1, 1, 0, 1], 3));
        const poolItems = lamps.map((l) => ({ x: l.x, y: (l.gy ?? 0) + 0.22, z: l.z, size: l.small ? 5 : 9 }));
        this.poolItems = poolItems;
        const pcap = Math.min(poolItems.length, 3000);
        pgeo.setAttribute('aOff', new THREE.InstancedBufferAttribute(new Float32Array(pcap * 4), 4));
        pgeo.instanceCount = 0;
        this.poolGeo = pgeo; this.poolCap = pcap;
        const pmesh = new THREE.Mesh(pgeo, poolMat);
        pmesh.frustumCulled = false;
        pmesh.renderOrder = 4;
        scene.add(pmesh);
        this.lastGlow = new THREE.Vector3(1e9, 0, 0);
    }

    refreshGlows(cam) {
        if (cam.distanceTo(this.lastGlow) < 15) return;
        this.lastGlow.copy(cam);
        const off = this.glowGeo.attributes.aOff.array, col = this.glowGeo.attributes.aCol.array;
        let n = 0;
        const R2 = 650 * 650;
        for (const g of this.glowItems) {
            if (n >= this.glowCap) break;
            const dx = g.x - cam.x, dz = g.z - cam.z;
            if (dx * dx + dz * dz > R2) continue;
            off[n * 4] = g.x; off[n * 4 + 1] = g.y; off[n * 4 + 2] = g.z; off[n * 4 + 3] = g.size;
            col[n * 4] = g.r; col[n * 4 + 1] = g.g; col[n * 4 + 2] = g.b; col[n * 4 + 3] = g.mode;
            n++;
        }
        this.glowGeo.instanceCount = n;
        this.glowGeo.attributes.aOff.needsUpdate = true;
        this.glowGeo.attributes.aCol.needsUpdate = true;
        const poff = this.poolGeo.attributes.aOff.array;
        let m = 0;
        for (const p of this.poolItems) {
            if (m >= this.poolCap) break;
            const dx = p.x - cam.x, dz = p.z - cam.z;
            if (dx * dx + dz * dz > 300 * 300) continue;
            poff[m * 4] = p.x; poff[m * 4 + 1] = p.y; poff[m * 4 + 2] = p.z; poff[m * 4 + 3] = p.size;
            m++;
        }
        this.poolGeo.instanceCount = m;
        this.poolGeo.attributes.aOff.needsUpdate = true;
    }

    // Quality changed during play: how far each kind of thing is drawn. A field whose
    // mesh was built with fewer slots than items keeps at most its built radius (more
    // would fill the slots from one side of the circle only).
    setQuality(q) {
        for (const f of this.fields) {
            if (!f.radiusFn) continue;
            let r = f.radiusFn(q);
            if (f.capacity < f.n) r = Math.min(r, f.builtRadius);
            f.radius = r;
            if (f.innerFn) f.inner = f.innerFn(q);
            f.dirty = true;
        }
    }

    // Tree crowns the camera is inside (a chase camera beside the kerb, the eyes on foot)
    // are hidden for as long as it is there, instead of filling the screen with leaves.
    fadeNear(cam) {
        const hiddenNow = this._fadeList || (this._fadeList = []);
        const keep = this._fadeKeep || (this._fadeKeep = []);
        keep.length = 0;
        if (this.crownFields) {
            for (const cf of this.crownFields) {
                const f = cf.field, box = cf.box;
                const rx = Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z);
                const bi = Math.floor((cam.x - f.x0) / 64), bj = Math.floor((cam.z - f.z0) / 64);
                for (let j = bj - 1; j <= bj + 1; j++) {
                    if (j < 0 || j >= f.nz) continue;
                    for (let i = bi - 1; i <= bi + 1; i++) {
                        if (i < 0 || i >= f.nx) continue;
                        const b = f.buckets[j * f.nx + i];
                        for (let k = 0; k < b.length; k++) {
                            const t = f.items[b[k]];
                            const s = t.s || 1;
                            const dx = cam.x - t.x, dz = cam.z - t.z, R = rx * s + 1.2;
                            if (dx * dx + dz * dz > R * R) continue;
                            const y0 = t.y + box.min.y * s - 0.8, y1 = t.y + box.max.y * s + 0.8;
                            if (cam.y < y0 || cam.y > y1) continue;
                            keep.push(f, b[k]);
                        }
                    }
                }
            }
        }
        // show the ones the camera has left, hide the ones it is in
        for (let k = 0; k < hiddenNow.length; k += 2) {
            let still = false;
            for (let m = 0; m < keep.length; m += 2) if (keep[m] === hiddenNow[k] && keep[m + 1] === hiddenNow[k + 1]) { still = true; break; }
            if (!still) hiddenNow[k].restoreSlot(hiddenNow[k + 1]);
        }
        hiddenNow.length = 0;
        for (let k = 0; k < keep.length; k += 2) { keep[k].blankSlot(keep[k + 1]); hiddenNow.push(keep[k], keep[k + 1]); }
    }

    update(dt, camPos, sky, weather) {
        this.time += dt;
        for (const f of this.fields) f.update(camPos.x, camPos.z);
        this.terrain.update(camPos, this.quality.drawDistance);
        const night = sky.dusk;
        for (const m of this.materials.night) m.userData.uNight.value = night;
        // share of windows lit: most in the evening, few before dawn
        const h = sky.hour;
        const lit = h >= 17 && h < 22 ? 0.42 : h >= 22 || h < 1 ? 0.32 : h < 5 ? 0.14 : h < 8 ? 0.28 : 0.25;
        this.facadeMat.userData.uLit.value = lit;
        for (const m of this.materials.wet) m.userData.uWet.value = weather.wet;
        if (this.leafMats) for (const m of this.leafMats) m.userData.uTime.value = this.time * (0.6 + weather.wind);
        this.glowMat.uniforms.uNight.value = night;
        this.glowMat.uniforms.uTime.value = this.time;
        this.poolMat.uniforms.uNight.value = night;
        this.glowMesh.visible = night > 0.02;
        this.refreshGlows(camPos);
        pbrUpdate(this, dt, camPos, weather);
    }
}

// A near field that shows only items between an inner and an outer radius.
class RingField extends NearField {
    constructor(mesh, items, opts) {
        super(mesh, items, opts);
        this.innerFn = opts.innerFn || null;
        this.inner = this.innerFn ? this.innerFn(opts.quality) : opts.inner;
    }
    update(cx, cz, force = false) {
        const moved = Math.hypot(cx - this.lastX, cz - this.lastZ);
        if (!force && !this.dirty && moved < 12) return false;
        const r = this.radius, r2 = r * r, ri2 = (this.inner - 6) * (this.inner - 6);
        this.lastX = cx; this.lastZ = cz; this.dirty = false;
        this.mesh.boundingSphere.center.set(cx, 40, cz);
        this.mesh.boundingSphere.radius = r + 100;
        const BUCKET = 64;
        const i0 = Math.max(0, Math.floor((cx - r - this.x0) / BUCKET)), i1 = Math.min(this.nx - 1, Math.floor((cx + r - this.x0) / BUCKET));
        const j0 = Math.max(0, Math.floor((cz - r - this.z0) / BUCKET)), j1 = Math.min(this.nz - 1, Math.floor((cz + r - this.z0) / BUCKET));
        const dst = this.mesh.instanceMatrix.array;
        let count = 0;
        const cap = this.capacity;
        for (let j = j0; j <= j1 && count < cap; j++) for (let i = i0; i <= i1 && count < cap; i++) {
            const b = this.buckets[j * this.nx + i];
            for (let k = 0; k < b.length && count < cap; k++) {
                const id = b[k];
                const it = this.items[id];
                const dx = it.x - cx, dz = it.z - cz, d2 = dx * dx + dz * dz;
                if (d2 > r2 || d2 < ri2) continue;
                dst.set(this.mats.subarray(id * 16, id * 16 + 16), count * 16);
                count++;
            }
        }
        this.mesh.count = count;
        this.mesh.instanceMatrix.needsUpdate = true;
        return true;
    }
}

function mergeFar(a, b) {
    if (!b) return a;
    const out = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'color', 'aMat', 'uv']) {
        const A = a.attributes[name], B = b.attributes[name];
        const arr = new Float32Array(A.array.length + B.array.length);
        arr.set(A.array); arr.set(B.array, A.array.length);
        out.setAttribute(name, new THREE.BufferAttribute(arr, A.itemSize));
    }
    out.computeBoundingSphere();
    return out;
}

function gableGeometry() {
    // A prism: ridge along z, eaves at x = +-0.5, ridge height 1, gable ends at z = +-0.5.
    const v = [
        // sloped sides
        -0.5, 0, -0.5, 0, 1, -0.5, 0, 1, 0.5, -0.5, 0, -0.5, 0, 1, 0.5, -0.5, 0, 0.5,
        0.5, 0, -0.5, 0.5, 0, 0.5, 0, 1, 0.5, 0.5, 0, -0.5, 0, 1, 0.5, 0, 1, -0.5,
        // gable ends
        -0.5, 0, 0.5, 0, 1, 0.5, 0.5, 0, 0.5,
        0.5, 0, -0.5, 0, 1, -0.5, -0.5, 0, -0.5,
    ];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    return g;
}

function roofMaterial() {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, metalness: 0.05 });
    mat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec2 vRoof; varying float vEnd;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                {
                    vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
                    float slope = length(vec2(position.x * sc.x, position.y * sc.y));
                    vRoof = vec2(position.z * sc.z, (1.0 - position.y) * length(vec2(0.5 * sc.x, sc.y)));
                    vEnd = step(0.9, abs(normal.z));
                }`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec2 vRoof; varying float vEnd;')
            .replace('#include <map_fragment>', `
                {
                    float row = floor(vRoof.y / 0.32);
                    float tx = fract(vRoof.x / 0.42 + row * 0.5);
                    float ty = fract(vRoof.y / 0.32);
                    float tile = (0.82 + 0.18 * smoothstep(0.0, 0.25, ty)) * (0.9 + 0.1 * step(0.06, tx));
                    float hsh = fract(sin(dot(vec2(floor(vRoof.x / 0.42 + row * 0.5), row), vec2(12.98, 78.23))) * 43758.5);
                    tile *= 0.92 + 0.12 * hsh;
                    diffuseColor.rgb *= mix(vec3(tile), vec3(0.85, 0.82, 0.76), vEnd);
                }`);
    };
    return mat;
}

function containerMaterial() {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.4 });
    mat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vLP;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP = position;');
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vLP;')
            .replace('#include <map_fragment>', `
                {
                    float rib = abs(fract(vLP.x * 3.2) - 0.5) * 2.0;
                    float ribZ = abs(fract(vLP.z * 3.2) - 0.5) * 2.0;
                    float r = abs(vLP.z) > 1.2 ? ribZ : rib;
                    float frame = step(5.95, abs(vLP.x)) + step(2.5, vLP.y) + step(vLP.y, 0.1);
                    diffuseColor.rgb *= mix(0.8 + 0.25 * r, 0.55, clamp(frame, 0.0, 1.0));
                }`);
    };
    return mat;
}

function signMaterial(atlas) {
    const mat = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.5, metalness: 0.0, alphaTest: 0.5, side: THREE.DoubleSide });
    mat.userData.uNight = { value: 0 };
    mat.onBeforeCompile = (sh) => {
        sh.uniforms.uNight = mat.userData.uNight;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec4 aUvRect;')
            .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = aUvRect.xy + uv * aUvRect.zw;');
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform float uNight;')
            .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * uNight * 1.6;');
    };
    return mat;
}

function glowMaterial(tex) {
    return new THREE.ShaderMaterial({
        uniforms: { uTex: { value: tex }, uNight: { value: 0 }, uTime: { value: 0 } },
        vertexShader: /* glsl */`
            attribute vec4 aOff; attribute vec4 aCol;
            varying vec2 vUv; varying vec3 vCol; varying float vA;
            uniform float uTime;
            void main() {
                vec4 mv = modelViewMatrix * vec4(aOff.xyz, 1.0);
                float s = aOff.w;
                float blink = aCol.w > 0.5 ? step(0.5, fract(uTime * 0.7 + aOff.x * 0.01)) : 1.0;
                mv.xy += position.xy * s;
                vUv = position.xy * 0.5 + 0.5;
                vCol = aCol.rgb;
                float d = -mv.z;
                vA = blink * smoothstep(700.0, 300.0, d);
                gl_Position = projectionMatrix * mv;
            }`,
        fragmentShader: /* glsl */`
            uniform sampler2D uTex; uniform float uNight;
            varying vec2 vUv; varying vec3 vCol; varying float vA;
            void main() {
                float a = texture2D(uTex, vUv).a;
                gl_FragColor = vec4(vCol * a * uNight * vA * 1.3, 1.0);
            }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
    });
}

function poolMaterial(tex) {
    return new THREE.ShaderMaterial({
        uniforms: { uTex: { value: tex }, uNight: { value: 0 } },
        vertexShader: /* glsl */`
            attribute vec4 aOff;
            varying vec2 vUv; varying float vFade;
            void main() {
                vec3 p = aOff.xyz + vec3(position.x, 0.0, position.z) * aOff.w;
                vUv = position.xz * 0.5 + 0.5;
                vec4 mv = modelViewMatrix * vec4(p, 1.0);
                vFade = smoothstep(320.0, 150.0, -mv.z);
                gl_Position = projectionMatrix * mv;
            }`,
        fragmentShader: /* glsl */`
            uniform sampler2D uTex; uniform float uNight;
            varying vec2 vUv; varying float vFade;
            void main() {
                float a = texture2D(uTex, vUv).a;
                gl_FragColor = vec4(vec3(1.0, 0.78, 0.5) * a * uNight * vFade * 0.55, 1.0);
            }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -8,
    });
}
