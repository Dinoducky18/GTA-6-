// Puts the land on screen: ground, roads, buildings, roofs, trees, street furniture,
// signs, water features, lamp glows and the traffic-light heads, each category as one
// mesh (instanced where it repeats), refreshed around the camera as it moves.
//
// What stands on the land arrives chunk by chunk (world/stream.js), at two levels:
// attachSil() puts a chunk's silhouette on screen (buildings, roofs, tanks, far trees,
// roads, lamp glows), attachFull() the rest (colliders, props, signs, near trees, clutter,
// parked cars), each in a few small steps; detachFull() and detachSil() take them out
// again and dispose of the chunk's own geometry. The static content (landmarks, the park,
// the airfield) is one chunk that is always there.

import * as THREE from 'three';
import { NearField, RingField, makeInstanced, chunkData } from './nearfield.js';
import { buildBuildings, facadeMaterial } from './buildings.js';
import { bakeFacadeTiles, plainFacadeMaterial, TILES, IMPOSTOR } from './facadeplain.js';     // (round 16)
import { POTATO, MINI } from '../core/edition.js';
import { CITY as CITY_ID } from '../core/city.js';
import { PAINTED_STYLES } from './kit/r30.js';     // (round 30: the painted windows and the kit's new pieces; Light and Full only)
// (round 30, sbs-r30-graphics) Light and Full at night: the street lamps' pools on the ground 1.7 times as bright, and a warm
// pool of shop-window light on the pavement in front of every shop sign (the same additive decals, no new draw call).
// The Mini edition keeps its own.
const POOL_K = MINI ? 1 : 1.7, SHOP_POOL = !MINI, SHOP_COL = [1.0, 0.72, 0.42];
import { MINI_MODERN } from '../core/mini26.js';
import { bakeChunk, BAKE_EXTRA, BAKE } from './bakelight.js';
import { FB } from '../core/spread.js';     // (round 31: the frame budget)
import { OPT, optBakeTable, applyBake } from './optdata.js';     // (round 31: the Optimization pack)     // (round 12)
import { frontFace } from './interiors/layout.js';
import { SignAtlas, miamiSignMaterial } from './miami/signs.js';
import { FAR } from './pbr/far.js';
import { regionGround, groundMaterial, GroundSlab } from './roads.js';
import { Nature } from './nature.js';
import { StreetDetail } from './streetdetail.js';
import { Terrain, paintAlbedo, terrainMaterial, plainTerrainMaterial } from './terrain.js';
import { makeFacadeArray, makeSignAtlas, makeRoadArray, makeDetailTexture, makeLeafTexture, makeGlowTexture, SIGN_COLS, SIGN_ROWS } from './textures.js';
import { setWorldLod } from './worldmodels.js';
import { bakeImpostors, impostorGeometry, impostorMaterial } from './impostor.js';
import { propGeometry, smallLampGeometry, treeCrownNear, treeCrownFar, treeTrunk, containerGeometry, PROP_PHYS } from './props.js';
import { hintedMaterial } from '../core/geom.js';
import { PROP, TREE } from './lots.js';
import { FAC } from './styles.js';
import { Colliders } from './collision.js';
import { WORLD } from './plan.js';
import { Stream, FULL_CHUNKS, SIL_CHUNKS } from './stream.js';
import { FarRing } from './farring.js';
import { Occlusion, viewWedge } from './visibility.js';
import { BuildingKit } from './kit/kit.js';
import { KIT } from './kit/pieces.js';
import { FADE } from './pbr/inject.js';
import { lampColour } from '../render/nightlights.js';
import { makeNeonAtlas, neonMaterial, neonSigns } from '../render/neon.js';
import { PBR, pbrTerrain, pbrGround, pbrFacade, pbrPlain, pbrCyl, pbrContainer, pbrGable, pbrTrunk, pbrLeaf, pbrSwapField, pbrDress, pbrUpdate, pbrChunk, pbrUnchunk } from './pbr/hooks.js';
import { signAniso } from './pbr/surfq.js';     // (round 19: sharper signs by quality)
import { LEAF_SEASON, LEAF_SEASON2, markDeciduous, FOLIAGE_ON, TREE_TINT_DECL, TREE_TINT_VERT, LEAF_FLUTTER_VERT, TREE_TINT_FRAG_DECL, TREE_TINT_FRAG } from './foliage.js';     // (round 19)

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);
const _geos = [];
const TREE_TYPES = [TREE.BROAD, TREE.PINE, TREE.PALM, TREE.CYPRESS, TREE.CACTUS, TREE.MANGROVE, TREE.BALDCYPRESS, TREE.SABAL, TREE.LIVEOAK];
const POOL_GLOW = [0.25, 0.85, 1.0];
// the pools' water lit from below at night (a uniform: nothing is compiled)
const F_POOL_GLOW = (m, night) => { m.emissiveIntensity = 0.6 + 3.4 * night; };        // the light of a lit swimming pool on what is round it
const INDUSTRIAL = new Set([FAC.METAL_SHED, FAC.FACTORY, FAC.HANGAR, FAC.BARN, FAC.SILO, FAC.FARM_SHED]);
// How far out a chunk is in full detail, and how far its silhouette stands (metres from
// the camera to the chunk's middle); beyond that the far ring stands in (world/farring.js).
export const fullRadius = (q) => Math.min((FULL_CHUNKS + 0.5) * 200, q.drawDistance + 100);
// [r9 view] In front of the camera, on High and Ultra, full detail reaches a chunk further (world/stream.js);
// the fields that only chunks in full detail fill (small boxes, signs, neon) reach as far. What is behind
// the camera of these is not drawn (render/instcull.js) and not raised to full detail.
export const fullFrontRadius = (q) => (q.name === 'high' || q.name === 'ultra' ? Math.min(fullRadius(q) + 200, q.drawDistance) : fullRadius(q));
export const silRadius = (q) => Math.min((SIL_CHUNKS + 0.5) * 200, Math.max(fullRadius(q), q.drawDistance + 150));
const contentRadius = (q) => silRadius(q) + 100;
// Vertices of the roads' shared buffer for a quality (about 2600 a chunk kept on screen).
const slabSize = (q) => Math.round(Math.PI * (silRadius(q) + 380) ** 2 / (200 * 200) * 2600);
// The steps of attaching a chunk at each level, in order (each is a small piece of work).
// Items an instanced field looks at in one refresh, all fields together, a frame (see
// refreshFields; a copy of 16 numbers per item in range).
const REFRESH_ITEMS = 24000;
const SIL_STEPS = ['boxes', 'tall', 'treesFar', 'ground', 'ground2', 'on'];
// ('plain' on its own: the counties' denser lots have thousands of small boxes a chunk)
const FULL_STEPS = ['colliders', 'plain', 'small', 'trees', 'props', 'pbr', 'pbr2', 'pbr3', 'on'];
const SIL_KINDS = SIL_STEPS.map((s) => 'silhouette: ' + s), FULL_KINDS = FULL_STEPS.map((s) => 'full: ' + s);

// (round 16) where far buildings take the baked squares (world/facadeplain.js FAR_GLSL), metres: the dither starts at the
// first, all of them past the second. Only the full facade has it (Medium and above in Full and Light).
function impostorRange(q) {
    // (HD edition: the real facades reach further before the baked squares take over)
    const f = q.level === 'hd' ? 560 : q.level === 'ultra' ? 380 : q.level === 'high' ? 280 : 200;
    return [f, f + 60];
}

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
        this.live = new Map();          // key -> chunk, for everything in full detail
        this.sil = new Map();           // key -> chunk, for everything at least at the silhouette level
        this.benches = []; this.benchVer = 0;
        this.listeners = [];            // { add(chunk), remove(chunk) }: parked cars and others
    }

    build(progress) {
        const q = this.quality;
        const C = this.C, scene = this.scene;
        const texSize = q.textureSize;
        setWorldLod(q);         // which level of the Blender models the street furniture and trees are built with
        // ------------------------------------------------ textures
        this.tex = {
            facade: PBR.ready && !MINI_MODERN ? null : makeFacadeArray(texSize, this.renderer),
            road: PBR.ready ? null : makeRoadArray(texSize, this.renderer),
            signs: makeSignAtlas(texSize >= 512 ? 1 : 0.5, signAniso(q.name, this.renderer)),
            detail: makeDetailTexture(256),
            leafBroad: pbrLeaf('broad') || makeLeafTexture('broad', 256),
            leafPine: pbrLeaf('pine') || makeLeafTexture('pine', 256),
            leafPalm: makeLeafTexture('palm', 256),
            glow: makeGlowTexture(128, 2.0),
        };
        progress && progress('textures');
        this.colliders = new Colliders(WORLD.x0, WORLD.z0, WORLD.x1, WORLD.z1);
        // ------------------------------------------------ terrain
        const albedo = paintAlbedo(this.plan, C, q.textureSize >= 512 ? 1 : 0.6);
        this.albedo = albedo;
        // (round 16) the full ground (Medium and above) and the plain one (Mini; Low and Very low), both compiled at the start
        const tfull = POTATO ? null : (pbrTerrain(this, albedo) || terrainMaterial(albedo, this.tex.detail));
        const tplain = PBR.ready ? pbrTerrain(this, albedo, { plain: true, wet: tfull ? tfull.userData.uWet : null }) : plainTerrainMaterial(albedo, tfull ? tfull.userData.uWet : null);
        this.terrainFull = tfull; this.terrainPlain = tplain;
        const tmat = tplain && (!tfull || q.plain) ? tplain : tfull;
        this.materials.wet.push(tfull || tplain);
        this.terrain = new Terrain(this.plan, tmat);
        scene.add(this.terrain.group);
        if (tfull && tplain) {
            const warm = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), tmat === tfull ? tplain : tfull);
            warm.visible = false; warm.frustumCulled = false; warm.name = 'terrain:warm'; warm.userData.warmOnly = true;
            scene.add(warm);
            this.terrainWarm = warm;
        }
        this.far = new FarRing(this.plan, C, albedo, scene, q);
        progress && progress('ground');
        // ------------------------------------------------ roads, pavements, runway (a mesh per region)
        const gmat = pbrGround(this) || groundMaterial(this.tex.road);
        gmat.userData.uDetail.value = this.tex.detail;
        this.materials.wet.push(gmat);
        this.groundMat = gmat;
        this.groundGroup = new THREE.Group();
        scene.add(this.groundGroup);
        // every chunk's roads in one mesh, sized for the chunks the draw distance keeps on
        // screen (those within the silhouette radius and 240 m more, see stream.js)
        this.slab = new GroundSlab(gmat, slabSize(q));
        this.slab.mesh.userData.drawRank = 1;       // (round 16: after the buildings, render/drawsort.js)
        this.groundGroup.add(this.slab.mesh);
        this.groundMesh = new THREE.Mesh(new THREE.BufferGeometry(), gmat);     // kept for tools that ask for the material
        // ------------------------------------------------ the fields: one instanced mesh per kind of thing
        // (meshes cast shadows whatever the quality the land is built with: the sun's
        // castShadow and the renderer decide whether a shadow pass runs, and Shadows can be
        // turned on in play)
        const field = (name, mesh, opts, shadow = true) => {
            mesh.castShadow = shadow; mesh.receiveShadow = true;
            const f = new NearField(mesh, { quality: q, ...opts });
            f.name = name;
            this.fields.push(f);
            scene.add(mesh);
            return f;
        };
        const F = this.F = {};
        {
            const built = buildBuildings({ boxes: { length: q.name === 'low' ? 9000 : 20000 } }, this.tex.facade);
            const mesh = built.mesh;
            // (round 16) the full facade (Medium and above), the plain one (Mini; Low and Very low), and the squares both
            // read for far and plain walls, baked once now by the full one (world/facadeplain.js)
            // (round 26: the Mini edition's Modern look keeps the painted window facades: from a distance they read cleaner than the
            // photographic facade over painted texture sets, and they cost less)
            let full = POTATO ? null : MINI_MODERN ? built.mat : (pbrFacade(this) || built.mat);
            const ref = PBR.ready && !MINI_MODERN ? (full || pbrFacade(this, { bake: true })) : null;
            const styleTable = ref ? ref.userData.styleTable : null;
            try {
                bakeFacadeTiles(this.renderer, () => {
                    const m = PBR.ready && !MINI_MODERN ? pbrFacade(this, { bake: true }) : facadeMaterial(this.tex.facade, { bake: true });
                    if (m.userData.uDetail) m.userData.uDetail.value = 3;
                    return m;
                }, styleTable, 128);
            } catch (e) { console.warn('world/facadeplain.js: the facade squares could not be baked', e); }
            const plain = TILES.tex.value ? plainFacadeMaterial(styleTable, full ? { uNight: full.userData.uNight, uLit: full.userData.uLit } : null, ref ? ref.userData.pal : null) : null;
            if (!full && !plain) full = pbrFacade(this) || built.mat;      // (no squares: the full facade everywhere)
            this.fullFacade = full; this.plainFacade = plain;
            const mat = plain && (!full || q.plain) ? plain : full;
            const facadeMat = full || plain;
            mesh.material = mat;
            // the one not in use is compiled at the warm-up too (game.warmShaders shows hidden things): nothing compiles when the level changes in play
            if (full && plain) {
                const warm = new THREE.InstancedMesh(mesh.geometry, mat === full ? plain : full, 1);
                warm.visible = false; warm.frustumCulled = false; warm.name = 'facade:warm';
                warm.userData.warmOnly = true;
                scene.add(warm);
                this.facadeWarm = warm;
            }
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            mesh.userData.drawRank = -2;        // (round 16: drawn first, render/drawsort.js)
            this.buildings = mesh;
            this.materials.night.push(facadeMat);
            this.facadeMat = facadeMat;
            if (facadeMat.userData.uDetail) facadeMat.userData.uDetail.value = q.detail ?? 2;
            IMPOSTOR.value.set(...impostorRange(q));
            FAR.win.value = (q.detail ?? 2) > 0 ? 1 : 0;
            F.boxes = field('boxes', mesh, {
                radiusFn: (qq) => Math.min(contentRadius(qq), qq.drawDistance + 150),
                extra: [
                    { name: 'aBox', size: 4, fill: (b, a, o) => { a[o] = b.style; a[o + 1] = b.seed; a[o + 2] = (b.flags & 1) | (INDUSTRIAL.has(b.style) ? 2 : 0) | ((frontFace(this.plan, b) + 1) << 2); a[o + 3] = b.bury; } },
                    { name: 'aTint', size: 1, fill: (b, a, o) => { a[o] = b.tint; } },
                    ...BAKE_EXTRA,      // (round 12: baked building light, world/bakelight.js)
                ],
            });
            this.buildingField = F.boxes;         // (world/interiors takes single buildings out of it)
        }
        progress && progress('buildings');
        {
            const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
            const mat = pbrPlain(this) || new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.05 });
            F.plain = field('plain', makeInstanced(geo, mat, Math.min(q.plainCap, 24000), true), { radiusFn: (qq) => Math.min(fullFrontRadius(qq) + 60, qq.drawDistance) });
        }
        {
            const mat = pbrGable(this) || roofMaterial();
            F.gables = field('gables', makeInstanced(gableGeometry(), mat, q.name === 'low' ? 6000 : 14000, true), { radiusFn: (qq) => Math.min(contentRadius(qq), qq.drawDistance) });
            F.gables.capField = F.plain;      // (round 12: a roof on plain walls goes no further than they do: nearfield.js onPlain)
        }
        {
            const geo = new THREE.CylinderGeometry(1, 1, 1, 20, 1); geo.translate(0, 0.5, 0);
            const mat = pbrCyl(this) || new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.3 });
            F.cyl = field('cyl', makeInstanced(geo, mat, 5000, true), { radiusFn: (qq) => Math.min(contentRadius(qq), qq.drawDistance) });
        }
        {
            const mat = pbrContainer(this) || containerMaterial();
            F.containers = field('containers', makeInstanced(containerGeometry(), mat, 6000, true), { radiusFn: (qq) => Math.min(contentRadius(qq), qq.drawDistance) });
        }
        {
            const mat = signMaterial(this.tex.signs);
            this.materials.night.push(mat);
            const rows = SIGN_ROWS, cols = SIGN_COLS;
            F.signs = field('signs', makeInstanced(new THREE.PlaneGeometry(1, 1), mat, 5000, false, [{ name: 'aUvRect', size: 4 }]), {
                radiusFn: (qq) => Math.min(fullFrontRadius(qq) + 60, qq.drawDistance),
                extra: [{ name: 'aUvRect', size: 4, fill: (b, a, o) => { const i = b.idx % (rows * cols); a[o] = (i % cols) / cols; a[o + 1] = 1 - (Math.floor(i / cols) + 1) / rows; a[o + 2] = 1 / cols; a[o + 3] = 1 / rows; } }],
            }, false);
        }
        if (this.plan.miami) {
            // the real names of the Miami quarter's places and streets (world/miami/signs.js): a shared atlas of slots
            this.mAtlas = new SignAtlas();
            if (this.mAtlas.tex) this.mAtlas.tex.anisotropy = signAniso(q.name, this.renderer);      // (round 19)
            const mat = miamiSignMaterial(this.mAtlas.tex);
            this.materials.night.push(mat);
            const A = this.mAtlas;
            F.msigns = field('msigns', makeInstanced(new THREE.PlaneGeometry(1, 1), mat, 1500, false, [{ name: 'aUvRect', size: 4 }]), {
                radiusFn: (qq) => Math.min(fullFrontRadius(qq) + 60, qq.drawDistance),
                extra: [{ name: 'aUvRect', size: 4, fill: (b, a, o) => A.uv(b.slot, b.aspect, a, o) }],
            }, false);
        }
        {
            // neon signs on the nightlife buildings and some shop fronts (render/neon.js)
            this.tex.neon = makeNeonAtlas();
            this.neonMat = neonMaterial(this.tex.neon);
            F.neon = field('neon', makeInstanced(new THREE.PlaneGeometry(1, 1), this.neonMat, 1500, false, [{ name: 'aNeon', size: 4 }]), {
                radiusFn: (qq) => Math.min(fullFrontRadius(qq) + 60, qq.drawDistance),
                extra: [{ name: 'aNeon', size: 4, fill: (b, a, o) => { a[o] = b.cell; a[o + 1] = b.col; a[o + 2] = b.flick; a[o + 3] = b.seed; } }],
            }, false);
            F.neon.mesh.receiveShadow = false;
            F.neon.mesh.renderOrder = 6;
        }
        if (!KIT.pieces) {
            // (the garden pools' water: with the building kit there, its pieces (world/kit/kit.js), in the kit's one mesh)
            const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
            const mat = new THREE.MeshStandardMaterial({ color: 0x3fb8d8, roughness: 0.04, metalness: 0.2, emissive: 0x0a3a4a, emissiveIntensity: 0.6 });
            F.pools = field('pools', makeInstanced(geo, mat, 1200, false), { radiusFn: (qq) => Math.min(fullFrontRadius(qq) + 60, qq.drawDistance) }, false);
        }
        progress && progress('details');
        this.buildTrees();
        // ------------------------------------------------ props: a field per kind, made when the first one turns up
        this.propMat = hintedMaterial();
        this.materials.night.push(this.propMat);
        this.propFields = new Map();
        // every kind made now, not when the first one turns up on the road (a new mesh, a
        // new upload, perhaps a new shader during play); empty fields draw nothing
        for (const t of Object.values(PROP)) if (t !== PROP.TLIGHT && !(MINI && (t === PROP.TREEPIT || t === PROP.METER))) this.propField(t, false);      // (round 30: the two new kinds are never used in Mini)
        this.propField(PROP.LAMP, true);
        this.buildTrafficLights();
        this.buildGlows();
        // scattered props, decals and grass (the photographic build)
        pbrDress(this);
        // the building kit near the player: sills, cornices, balconies, fire escapes, shop fronts, rooftop plant ... as one mesh (world/kit/)
        // (round 30, not in Mini: with the painted facade (no photographic pack) the kit fits its window pieces to the painted
        // windows (kit/r30.js PAINTED_STYLES), and adds its round-30 pieces on every facade)
        const r30 = !MINI, ptd = r30 && !this.facadeMat.userData.styleTable;
        this.kit = new BuildingKit(this, { styles: this.facadeMat.userData.styleTable || (ptd ? PAINTED_STYLES : null), windows: !!(PBR.ready && this.facadeMat.userData.styleTable) || ptd, winPhoto: !!(PBR.ready && this.facadeMat.userData.styleTable), ptd, r30, city: CITY_ID, frontOf: (b) => frontFace(this.plan, b), farRadius: (qq) => Math.min(fullRadius(qq) + 60, qq.drawDistance) });
        this.kit.setQuality(q);
        progress && progress('streets');
        // ------------------------------------------------ the land itself, region by region
        this.stream = new Stream(this);
        // what the nearest big buildings hide (world/visibility.js; used by render/instcull.js in the camera's pass)
        this.vis = new Occlusion(this);
        C.key = 'static'; C.cx = 0; C.cz = 0; C.rad = 1e6;
        while (!this.attachSil(C));
        while (!this.attachFull(C));
        // (round 30, nature: ground cover, shrubs, desert plants, blowing litter, flags, the park fountain's water; world/nature.js.
        // Not in the Mini edition)
        if (!MINI) { try { this.nature = new Nature(this, this.plan, scene, C); this.nature.addChunk(C); } catch (e) { console.warn('nature not made:', e); this.nature = null; } }
        // (round 30, the street's painted and posted detail: lane arrows, bike and bus markings, name and speed signs, cones; world/streetdetail.js)
        if (!MINI) { try { this.street = new StreetDetail(this, this.plan, scene); this.street.addChunk(C); } catch (e) { console.warn('street detail not made:', e); this.street = null; } }
    }

    matrixOfTree(t, m) { return m.compose(_p.set(t.x, t.y - 0.1, t.z), _q.setFromAxisAngle(UP, t.rot), _s.setScalar(t.s)); }

    buildTrees() {
        const q = this.quality, scene = this.scene;
        const leafMat = (tex, tint) => {
            const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.38, alphaToCoverage: !!q.antialias, side: THREE.DoubleSide, vertexColors: true, color: tint, roughness: 0.85, metalness: 0 });
            m.userData.uTime = { value: 0 };
            // the wind (world/weather/weather.js sets it): x, z the way it blows, y its strength (0 calm, 1 a gale)
            m.userData.uWindL = { value: new THREE.Vector3(1, 0.2, 0) };
            // (round 22) the motion pass draws these with the same sway, now and a frame ago (render/motionsway.js reads the block
            // put after begin_vertex below: it must stay a function of uTime and uWindL)
            m.userData.motionSway = { kind: 'leaf' };
            m.onBeforeCompile = (sh) => {
                sh.uniforms.uTime = m.userData.uTime;
                sh.uniforms.uWindL = m.userData.uWindL;
                sh.uniforms.uLeafSeason = LEAF_SEASON; sh.uniforms.uLeafSeason2 = LEAF_SEASON2;
                sh.vertexShader = sh.vertexShader
                    .replace('#include <common>', `#include <common>\nuniform float uTime; uniform vec3 uWindL;${FOLIAGE_ON ? TREE_TINT_DECL : ''}`)
                    .replace('#include <begin_vertex>', `#include <begin_vertex>
                        {
                            vec3 ip = vec3(instanceMatrix[3].x, 0.0, instanceMatrix[3].z);
                            float s = uWindL.y;
                            // sway that grows with the wind, and a lean away from it in a strong one
                            ${MINI ? 'float w = (sin(uTime * 1.3 + ip.x * 0.11 + ip.z * 0.07) * 0.5 + sin(uTime * 2.7 + ip.z * 0.13) * 0.25) * (0.5 + 0.9 * s);' : `// (round 30, nature: by size: a big tree sways slower and further, a young one quicker and less)
                            float isz = length(instanceMatrix[0].xyz); float fq = clamp(inversesqrt(max(isz, 0.3)), 0.7, 1.5), ka = clamp(0.6 + 0.4 * isz, 0.7, 1.35);
                            float w = (sin(uTime * 1.3 * fq + ip.x * 0.11 + ip.z * 0.07) * 0.5 + sin(uTime * 2.7 * fq + ip.z * 0.13) * 0.25) * (0.5 + 0.9 * s) * ka;`}
                            float k = max(transformed.y - 2.5, 0.0) * 0.022;
                            vec3 ld = normalize(vec3(uWindL.x, 0.0, uWindL.z) * mat3(instanceMatrix) + vec3(1e-4, 0.0, 0.0));
                            float lean = s * s * 1.5;
                            transformed.x += (w + lean * ld.x) * k; transformed.z += (w * 0.6 + lean * ld.z) * k;
                            // (hurricane, sbs-r11-storm: above a gale the whole tree bends hard downwind in the gusts, the
                            // trunk with it (bendTrunk below); a uniform branch: nothing when the wind is under that)
                            if (s > 1.2) { float storm = smoothstep(1.2, 2.0, s) * (0.72 + 0.28 * sin(uTime * 0.8 + ip.x * 0.05) * sin(uTime * 2.1 + ip.z * 0.04)); float hb = max(transformed.y, 0.0); float bb = storm * 0.024 * hb * hb; transformed.x += ld.x * bb; transformed.z += ld.z * bb; transformed.y -= 0.35 * bb * bb / max(hb, 1.0); }
                            ${FOLIAGE_ON ? TREE_TINT_VERT + LEAF_FLUTTER_VERT : ''}
                        }`);
                // (round 19: every tree its own green, the season's tint: world/foliage.js)
                if (FOLIAGE_ON) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${TREE_TINT_FRAG_DECL}`).replace('#include <color_fragment>', `#include <color_fragment>\n${TREE_TINT_FRAG}`);
            };
            this.leafMats = this.leafMats || [];
            this.leafMats.push(m);
            return m;
        };
        const trunkMat = pbrTrunk(this) || hintedMaterial();
        // (hurricane, sbs-r11-storm: the trunks bend with the crowns in a storm; the same lines as the leaves')
        const bendTrunk = (m) => {
            const prev = m.onBeforeCompile, own = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey');
            const key0 = own ? m.customProgramCacheKey.bind(m) : () => prev.toString();
            m.userData.uTime = { value: 0 }; m.userData.uWindL = { value: new THREE.Vector3(1, 0.2, 0) };
            m.customProgramCacheKey = () => key0() + '|bend';
            m.onBeforeCompile = (sh, r) => {
                prev.call(m, sh, r);
                if (!sh.vertexShader.includes('#include <begin_vertex>')) return;
                sh.uniforms.uTime = m.userData.uTime; sh.uniforms.uWindL = m.userData.uWindL;
                sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uWindL;')
                    .replace('#include <begin_vertex>', `#include <begin_vertex>
                        #ifdef USE_INSTANCING
                        {
                            float s = uWindL.y;
                            vec3 ip = vec3(instanceMatrix[3].x, 0.0, instanceMatrix[3].z);
                            vec3 ld = normalize(vec3(uWindL.x, 0.0, uWindL.z) * mat3(instanceMatrix) + vec3(1e-4, 0.0, 0.0));
                            // (hurricane, sbs-r11-storm: above a gale the whole tree bends hard downwind in the gusts, the
                            // trunk with it (bendTrunk below); a uniform branch: nothing when the wind is under that)
                            if (s > 1.2) { float storm = smoothstep(1.2, 2.0, s) * (0.72 + 0.28 * sin(uTime * 0.8 + ip.x * 0.05) * sin(uTime * 2.1 + ip.z * 0.04)); float hb = max(transformed.y, 0.0); float bb = storm * 0.024 * hb * hb; transformed.x += ld.x * bb; transformed.z += ld.z * bb; transformed.y -= 0.35 * bb * bb / max(hb, 1.0); }
                        }
                        #endif`);
            };
            m.needsUpdate = true;
            (this.leafMats = this.leafMats || []).push(m);
        };
        bendTrunk(trunkMat);
        const farMat = hintedMaterial();
        const crownTex = { [TREE.BROAD]: this.tex.leafBroad, [TREE.CYPRESS]: this.tex.leafBroad, [TREE.PINE]: this.tex.leafPine, [TREE.PALM]: this.tex.leafPalm,
            [TREE.MANGROVE]: this.tex.leafBroad, [TREE.BALDCYPRESS]: this.tex.leafPine, [TREE.SABAL]: this.tex.leafPalm, [TREE.LIVEOAK]: this.tex.leafBroad };
        const crownTint = { [TREE.BROAD]: 0xffffff, [TREE.CYPRESS]: 0x9fbf8f, [TREE.PINE]: 0xffffff, [TREE.PALM]: 0xffffff,
            [TREE.MANGROVE]: 0x8fb07a, [TREE.BALDCYPRESS]: 0xc8d890, [TREE.SABAL]: 0xd8e0b0, [TREE.LIVEOAK]: 0x93a878 };
        this.crownFields = [];
        this.treeFields = {};
        for (const type of TREE_TYPES) {
            const tf = this.treeFields[type] = [];
            // near: trunk + leaf cards
            const trunk = makeInstanced(treeTrunk(type), trunkMat, q.treeNearCap);
            trunk.castShadow = true; trunk.receiveShadow = true;
            const f = new NearField(trunk, { radiusFn: (qq) => qq.treeNear, quality: q });
            this.fields.push(f); tf.push(f);
            scene.add(trunk);
            const crownGeo = treeCrownNear(type);
            if (crownGeo) {
                markDeciduous(crownGeo, type === TREE.BROAD);       // (round 22: broadleaf trees follow a city's season, world/season.js)
                const crown = makeInstanced(crownGeo, leafMat(crownTex[type], crownTint[type]), q.treeNearCap);
                crown.castShadow = true; crown.receiveShadow = true;
                const cf = new NearField(crown, { radiusFn: (qq) => qq.treeNear, quality: q });
                this.fields.push(cf); tf.push(cf);
                crownGeo.computeBoundingBox();
                this.crownFields.push({ field: cf, box: crownGeo.boundingBox.clone() });
                if (type === TREE.BROAD) this.decidCrown = crown;      // (round 22: a bare crown throws no shadow: world/weather/weather.js)
                scene.add(crown);
            }
            tf.parts = [{ geometry: trunk.geometry }];
            if (crownGeo) tf.parts.push({ geometry: crownGeo, map: crownTex[type], tint: crownTint[type] });
        }
        // far: pictures of the near trees on crossed cards (world/impostor.js), baked now;
        // the cactus keeps its few solid shapes. Without a renderer that can draw (the node
        // tests) or if the bake fails, the old lumpy shapes stand in.
        let imp = null;
        const IMPOSTOR = [TREE.BROAD, TREE.PINE, TREE.CYPRESS, TREE.PALM];
        if (this.renderer && this.renderer.readRenderTargetPixels && typeof document !== 'undefined') {
            try {
                imp = bakeImpostors(this.renderer, IMPOSTOR.map((type) => ({ type, parts: this.treeFields[type].parts })), q.level === 'verylow' || q.name === 'low' ? 64 : 128);
                this.impostorMat = impostorMaterial(imp.texture, q, { uTime: { value: 0 }, uWindL: { value: new THREE.Vector3(1, 0.2, 0) } });
                this.leafMats.push(this.impostorMat);
            } catch (e) { console.warn('tree impostors:', e && e.message); imp = null; }
        }
        for (const type of TREE_TYPES) {
            const tf = this.treeFields[type];
            delete tf.parts;
            const useImp = imp && imp.rects[type];
            const farGeo = useImp ? impostorGeometry(imp.rects[type]) : type === TREE.PALM || type === TREE.CACTUS || type === TREE.SABAL ? treeTrunk(type, true) : mergeFar(treeTrunk(type, true), treeCrownFar(type));
            if (useImp) markDeciduous(farGeo, type === TREE.BROAD, Math.max(2, 1 / Math.max(0.02, imp.rects[type].side[0][2] - imp.rects[type].side[0][0])));      // (round 22: the far cards follow the season too)
            const far = makeInstanced(farGeo, useImp ? this.impostorMat : farMat, q.treeFarCap);
            far.castShadow = false; far.receiveShadow = false;
            const ring = new RingField(far, { radiusFn: (qq) => Math.min(qq.drawDistance * 0.85, silRadius(qq)), innerFn: (qq) => qq.treeNear, quality: q });
            this.fields.push(ring); tf.ring = ring;
            scene.add(far);
        }
    }

    // The field of one kind of prop (and of the small lamps), made when first needed.
    propField(type, small) {
        const key = type * 2 + (small ? 1 : 0);
        let f = this.propFields.get(key);
        if (f) return f;
        const q = this.quality;
        const geoFn = small ? smallLampGeometry : () => propGeometry(type);
        const mesh = makeInstanced(geoFn(), this.propMat, q.propCap, type === PROP.UMBRELLA);
        mesh.castShadow = (type === PROP.UPOLE || type === PROP.LAMP || type === PROP.WINDSOCK || type === PROP.BUSSTOP || type === PROP.BILLBOARD || type === PROP.LIFEGUARD || type === PROP.TURBINE);
        mesh.receiveShadow = true;
        f = new NearField(mesh, { radiusFn: (qq) => (type === PROP.BILLBOARD || type === PROP.HSIGN ? Math.min(600, qq.drawDistance) : type === PROP.UPOLE || type === PROP.WIRE ? Math.min(420, qq.drawDistance * 0.45) : type === PROP.TURBINE ? Math.min(fullFrontRadius(qq) + 60, qq.drawDistance) : type === PROP.LAMP ? Math.min(420, qq.drawDistance * 0.45) : type === PROP.TREEPIT || type === PROP.METER ? qq.propRadius * 0.6 : qq.propRadius), quality: q });      // (round 30: the small new kinds, nearer only)
        f.geoFn = geoFn;
        f.swap = !small && pbrSwapField(this, type);       // the photographic model of a hydrant, a bin, a bench
        this.fields.push(f);
        this.scene.add(mesh);
        this.propFields.set(key, f);
        return f;
    }

    buildTrafficLights() {
        const scene = this.scene;
        const mesh = makeInstanced(propGeometry(PROP.TLIGHT), this.propMat, 1200);
        mesh.castShadow = true;
        // the model near the camera; further off each post stands as four of the plain boxes
        // (tlightBoxes below: inside the model where both are drawn, no draw call of its own)
        this.F.tlights = new NearField(mesh, { radiusFn: (qq) => TLIGHT_NEAR[qq.name] || 90, quality: this.quality });
        this.fields.push(this.F.tlights);
        scene.add(mesh);
        // lamps: two per post (over the road and on the post), coloured by the phase
        const bulbGeo = new THREE.SphereGeometry(0.13, 10, 6);
        const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
        this.bulbCap = 1400;
        this.bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, this.bulbCap);
        this.bulbs.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.bulbCap * 3), 3);
        this.bulbs.frustumCulled = false;
        this.bulbs.count = 0;
        scene.add(this.bulbs);
        this.tlCols = [new THREE.Color(0xff2a1a).multiplyScalar(3), new THREE.Color(0xffb21a).multiplyScalar(3), new THREE.Color(0x2aff6a).multiplyScalar(3)];
    }

    // states: per post 0 red, 1 amber, 2 green. Refreshed a few times a second, only
    // for the posts near the camera.
    updateTrafficLights(stateOf, camPos) {
        const now = this.time;
        if (this.tlNext !== undefined && now < this.tlNext && camPos.distanceToSquared(this.tlCam) < 400) return;
        this.tlNext = now + 0.25;
        (this.tlCam || (this.tlCam = new THREE.Vector3())).copy(camPos);
        let n = 0;
        const arr = this.bulbs.instanceMatrix.array, carr = this.bulbs.instanceColor.array;
        const cx = camPos.x, cz = camPos.z, cap = this.bulbCap - 2;
        for (const ch of this.live.values()) {
            const items = ch.tlights;
            if (!items.length || (ch.cx - cx) ** 2 + (ch.cz - cz) ** 2 > (350 + ch.rad) ** 2) continue;
            for (let i = 0; i < items.length && n < cap; i++) {
                const t = items[i];
                const dx = t.x - cx, dz = t.z - cz;
                if (dx * dx + dz * dz > 122500) continue;
                const s = stateOf(t);
                const slotY = s === 0 ? 0.3 : s === 1 ? 0 : -0.3;
                const col = this.tlCols[s];
                const fx = Math.sin(t.yaw), fz = Math.cos(t.yaw);
                for (let k = 0; k < 2; k++) {
                    const o = n * 16, reach = k === 0 ? 4.17 : 0.39;
                    arr[o] = 1; arr[o + 1] = 0; arr[o + 2] = 0; arr[o + 3] = 0;
                    arr[o + 4] = 0; arr[o + 5] = 1; arr[o + 6] = 0; arr[o + 7] = 0;
                    arr[o + 8] = 0; arr[o + 9] = 0; arr[o + 10] = 1; arr[o + 11] = 0;
                    arr[o + 12] = t.x + fx * reach; arr[o + 13] = t.y + (k === 0 ? 5.4 : 2.9) + slotY; arr[o + 14] = t.z + fz * reach; arr[o + 15] = 1;
                    carr[n * 3] = col.r; carr[n * 3 + 1] = col.g; carr[n * 3 + 2] = col.b;
                    n++;
                }
            }
        }
        this.bulbs.count = n;
        this.bulbs.instanceMatrix.needsUpdate = true;
        this.bulbs.instanceColor.needsUpdate = true;
    }

    buildGlows() {
        const scene = this.scene;
        // Halo sprites round lamp heads and ground pools beneath, both additive.
        this.glowMat = glowMaterial(this.tex.glow);
        const geo = new THREE.InstancedBufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
        const cap = 4000;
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
        const pcap = 3000;
        pgeo.setAttribute('aOff', new THREE.InstancedBufferAttribute(new Float32Array(pcap * 4), 4));
        pgeo.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(pcap * 3), 3));
        pgeo.instanceCount = 0;
        this.poolGeo = pgeo; this.poolCap = pcap;
        const pmesh = new THREE.Mesh(pgeo, poolMat);
        pmesh.frustumCulled = false;
        pmesh.renderOrder = 4;
        scene.add(pmesh);
        this.poolMesh = pmesh;
        this.lastGlow = new THREE.Vector3(1e9, 0, 0);
    }

    refreshGlows(cam) {
        if (!this.glowDirty && cam.distanceTo(this.lastGlow) < 15) return;
        this.glowDirty = false;
        this.lastGlow.copy(cam);
        const off = this.glowGeo.attributes.aOff.array, col = this.glowGeo.attributes.aCol.array;
        const poff = this.poolGeo.attributes.aOff.array, pcol = this.poolGeo.attributes.aCol.array;
        let n = 0, m = 0;
        const R2 = 650 * 650;
        for (const ch of this.sil.values()) {
            const L = ch.lights;
            if (!L.length || (ch.cx - cam.x) ** 2 + (ch.cz - cam.z) ** 2 > (650 + ch.rad) ** 2) continue;
            for (let i = 0; i < L.length; i++) {
                const l = L[i];
                const dx = l.x - cam.x, dz = l.z - cam.z, d2 = dx * dx + dz * dz;
                if (d2 > R2) continue;
                // kinds: lamp (street lamps: sodium or LED by district), beacon (red, blinking),
                // runway (blue-white edge lights), flood (stadium and car-park masts), crane
                // (red on the jibs), canopy (petrol stations), pool (a villa's pool at night)
                const k = l.kind, lamp = k === 'lamp' || k === 'flood' || k === 'canopy';
                if (k === 'neon') {
                    // a sign's coloured spill on the pavement (render/neon.js): a decal, no sprite
                    if (d2 < 62500 && m < this.poolCap) {
                        poff[m * 4] = l.x; poff[m * 4 + 1] = (l.gy ?? 0) + 0.24; poff[m * 4 + 2] = l.z; poff[m * 4 + 3] = l.r || 4;
                        pcol[m * 3] = l.col[0] * 1.3; pcol[m * 3 + 1] = l.col[1] * 1.3; pcol[m * 3 + 2] = l.col[2] * 1.3;
                        m++;
                    }
                    continue;
                }
                if (n < this.glowCap && k !== 'pool') {
                    const c = lamp ? lampColour(this.plan, l) : null;
                    off[n * 4] = l.x; off[n * 4 + 1] = k === 'lamp' ? l.y - 0.15 : l.y; off[n * 4 + 2] = l.z;
                    off[n * 4 + 3] = k === 'flood' ? 5 : k === 'canopy' ? 2.2 : k === 'lamp' ? (l.small ? 1.3 : 2.0) : k === 'beacon' || k === 'crane' ? 3.0 : 1.2;
                    if (c) { col[n * 4] = c[0]; col[n * 4 + 1] = c[1]; col[n * 4 + 2] = c[2]; }
                    else if (k === 'beacon' || k === 'crane') { col[n * 4] = 1.0; col[n * 4 + 1] = 0.1; col[n * 4 + 2] = 0.05; }
                    else { col[n * 4] = 0.7; col[n * 4 + 1] = 0.85; col[n * 4 + 2] = 1.0; }
                    col[n * 4 + 3] = k === 'beacon' || k === 'crane' ? 1 : 0;
                    n++;
                }
                if ((lamp || k === 'pool') && d2 < 90000 && m < this.poolCap) {
                    const c = k === 'pool' ? POOL_GLOW : lampColour(this.plan, l);
                    poff[m * 4] = l.x; poff[m * 4 + 1] = (l.gy ?? 0) + 0.22; poff[m * 4 + 2] = l.z; poff[m * 4 + 3] = k === 'flood' ? 26 : k === 'pool' ? (l.r || 5) : k === 'canopy' ? 8 : l.small ? 5 : 9;
                    pcol[m * 3] = c[0]; pcol[m * 3 + 1] = c[1]; pcol[m * 3 + 2] = c[2];
                    m++;
                }
            }
        }
        this.glowGeo.instanceCount = n;
        this.glowGeo.attributes.aOff.needsUpdate = true;
        this.glowGeo.attributes.aCol.needsUpdate = true;
        // (round 30) the shop windows' light on the pavement: under each shop sign (lots.js signs; the Miami quarter's names
        // over the doors, msigns look 0), 1.8 m out from the wall
        if (SHOP_POOL) {
            const R2s = 160 * 160;
            for (const ch of this.sil.values()) {
                if ((ch.cx - cam.x) ** 2 + (ch.cz - cam.z) ** 2 > (160 + ch.rad) ** 2) continue;
                for (let pass = 0; pass < 2; pass++) {
                    const Ss = pass ? ch.msigns : ch.signs;
                    if (!Ss) continue;
                    for (let i = 0; i < Ss.length && m < this.poolCap; i++) {
                        const sg = Ss[i];
                        if (pass && sg.look !== 0) continue;
                        if ((sg.x - cam.x) ** 2 + (sg.z - cam.z) ** 2 > R2s) continue;
                        const ox = Math.sin(sg.rot), oz = Math.cos(sg.rot);
                        poff[m * 4] = sg.x + ox * 1.9; poff[m * 4 + 1] = sg.y - (pass ? 3.95 : 3.85) + 0.23; poff[m * 4 + 2] = sg.z + oz * 1.9;
                        poff[m * 4 + 3] = Math.max(3.2, Math.min(5.5, (sg.w || 4) * 0.75));
                        pcol[m * 3] = SHOP_COL[0]; pcol[m * 3 + 1] = SHOP_COL[1]; pcol[m * 3 + 2] = SHOP_COL[2];
                        m++;
                    }
                }
            }
        }
        this.poolGeo.instanceCount = m;
        this.poolGeo.attributes.aOff.needsUpdate = true;
        this.poolGeo.attributes.aCol.needsUpdate = true;
    }

    // ------------------------------------------------------------ chunks coming and going
    // The name of the next step of attaching a chunk (for the streaming statistics).
    stepKind(ch, full) { return full ? FULL_KINDS[ch.fullStep || 0] || 'full' : SIL_KINDS[ch.silStep || 0] || 'silhouette'; }

    // Round 20 (ground not drawn): a chunk's roads and paved ground on their own, ahead of everything else of it
    // (world/stream.js groundPass: the road under and ahead of the player before any building or prop). One piece
    // of it a call; true when it is all there. attachSil() then leaves its two ground steps out.
    attachGround(ch) {
        if (ch.groundDone) return true;
        const part = ch.groundPart || 0;
        _geos.length = 0;
        if (!regionGround(this.plan, this.C, ch, part, _geos)) return false;
        for (const gb of _geos) { (ch.groundRanges || (ch.groundRanges = [])).push(this.slab.add(gb)); gb.release(); }
        ch.groundPart = part + 1;
        if (ch.groundPart >= 2) ch.groundDone = true;
        return !!ch.groundDone;
    }

    // One step of putting a chunk's silhouette on screen; true when it is all there.
    attachSil(ch) {
        const key = ch.key, C = ch, cx = ch.cx, cz = ch.cz, rad = ch.rad, F = this.F;
        // (round 20: the ground went on ahead: world/stream.js groundPass)
        while (ch.groundDone && (SIL_STEPS[ch.silStep || 0] === 'ground' || SIL_STEPS[ch.silStep || 0] === 'ground2')) ch.silStep = (ch.silStep || 0) + 1;
        const step = SIL_STEPS[ch.silStep || 0];
        ch.silStep = (ch.silStep || 0) + 1;
        if (step === 'boxes') {
            // (round 12) bake the buildings' light once per chunk (street canyon, corners, ground, nearest lamp): world/bakelight.js
            // (round 31: from the Optimization pack when it has this chunk, the same numbers: world/optdata.js)
            if (!C._baked) { C._baked = true; const T = optBakeTable(this.plan); if (T && applyBake(T, C)) OPT.stats.bakeHits++; else { const ms = bakeChunk(this.plan, C, lampColour); if (T) OPT.stats.bakeMiss++; OPT.stats.bakeMs = (OPT.stats.bakeMs || 0) + (ms || 0); OPT.stats.baked = (OPT.stats.baked || 0) + 1; } }
            F.boxes.add(key, chunkData(C.boxes, (b, m) => m.compose(_p.set(b.x, b.y0, b.z), b.rot ? _q.setFromAxisAngle(UP, b.rot) : _q.identity(), _s.set(b.w, b.h, b.d)), null, cx, cz, rad));
            F.gables.add(key, chunkData(C.gables, (b, m) => m.compose(_p.set(b.x, b.y, b.z), _q.setFromAxisAngle(UP, b.rot || 0), _s.set(b.w, b.h, b.d)), (b, c) => c.setHex(b.color), cx, cz, rad));
        } else if (step === 'tall') {
            F.cyl.add(key, chunkData(C.cyl, (b, m) => m.compose(_p.set(b.x, b.y, b.z), _q.identity(), _s.set(b.r, b.h, b.r)), (b, c) => c.setHex(b.color), cx, cz, rad));
            F.containers.add(key, chunkData(C.containers, (b, m) => m.compose(_p.set(b.x, b.y, b.z), _q.setFromAxisAngle(UP, b.rot), _s.set(1, 1, 1)), (b, c) => c.setHex(b.color), cx, cz, rad));
        } else if (step === 'treesFar') {
            ch.treeData = {};
            if (C.trees.length) {
                for (const type of TREE_TYPES) {
                    const items = C.trees.filter((t) => t.type === type);
                    if (!items.length) continue;
                    const data = ch.treeData[type] = chunkData(items, this.matrixOfTree, null, cx, cz, rad);
                    this.treeFields[type].ring.add(key, data);
                }
            }
        } else if (step === 'ground' || step === 'ground2') {
            _geos.length = 0;
            // (round 20: a ground that attachGround() began is finished by it)
            if (ch.groundPart > (step === 'ground' ? 0 : 1)) return false;
            if (!regionGround(this.plan, this.C, ch, step === 'ground' ? 0 : 1, _geos)) { ch.silStep--; return false; }      // (more of it next time)
            for (const gb of _geos) { (ch.groundRanges || (ch.groundRanges = [])).push(this.slab.add(gb)); gb.release(); }
            ch.groundPart = (step === 'ground' ? 1 : 2); if (ch.groundPart >= 2) ch.groundDone = true;
        } else {
            this.sil.set(key, ch);
            this.glowDirty = true;
            return true;
        }
        return false;
    }

    // One step of bringing a chunk to full detail; true when it is all there.
    attachFull(ch) {
        const key = ch.key, C = ch, cx = ch.cx, cz = ch.cz, rad = ch.rad, F = this.F;
        const step = FULL_STEPS[ch.fullStep || 0];
        ch.fullStep = (ch.fullStep || 0) + 1;
        if (step === 'colliders') {
            const refs = ch.colRefs = [];
            for (const c of C.cols) {
                if (c.t === 'box') refs.push(this.colliders.addBox(c.x, c.z, c.hx, c.hz, c.y0, c.y1, { tree: false }));
                else if (c.t === 'obb') refs.push(this.colliders.addOBB(c.x, c.z, c.hx, c.hz, c.a, c.y0, c.y1, {}));
                else refs.push(this.colliders.addCircle(c.x, c.z, c.r, c.y0, c.y1, { tree: !!c.tree }));
            }
        } else if (step === 'plain') {
            F.plain.add(key, chunkData(C.plain, (b, m) => m.compose(_p.set(b.x, b.y, b.z), _q.setFromAxisAngle(UP, b.rot || 0), _s.set(b.w, b.h, b.d)), (b, c) => c.setHex(b.color), cx, cz, rad));
            F.gables.dirty = true;        // (round 12: its roofs on plain walls may show now: nearfield.js onPlain)
        } else if (step === 'small') {
            F.signs.add(key, chunkData(C.signs, (b, m) => m.compose(_p.set(b.x, b.y, b.z), _q.setFromAxisAngle(UP, b.rot), _s.set(b.w, b.h, 1)), null, cx, cz, rad));
            if (C.msigns && C.msigns.length && F.msigns) {
                const A = this.mAtlas, items = [];
                for (const s of C.msigns) { s.slot = A.ref(s.text, s.look); if (s.slot >= 0) { s.aspect = A.slots.get(A.key(s.text, s.look)).aspect; items.push(s); } }
                ch.msignItems = items;
                F.msigns.add(key, chunkData(items, (b, m) => m.compose(_p.set(b.x, b.y, b.z), _q.setFromAxisAngle(UP, b.rot), _s.set(b.w, b.h, 1)), null, cx, cz, rad));
            }
            if (F.pools) F.pools.add(key, chunkData(C.pools, (b, m) => m.compose(_p.set(b.x, b.y, b.z), _q.identity(), _s.set(b.round ? b.w * 0.9 : b.w, 1, b.round ? b.d * 0.9 : b.d)), null, cx, cz, rad));
            F.tlights.add(key, chunkData(C.tlights, (b, m) => m.compose(_p.set(b.x, b.y, b.z), _q.setFromAxisAngle(UP, b.yaw), _s.set(1, 1, 1)), null, cx, cz, rad));
            if (C.tlights.length) F.plain.add(`${key}:tl`, chunkData(tlightBoxes(C.tlights), (b, m) => m.compose(_p.set(b.x, b.y, b.z), _q.setFromAxisAngle(UP, b.rot), _s.set(b.w, b.h, b.d)), (b, c) => c.setHex(b.color), cx, cz, rad));
            const neon = neonSigns(ch, this.plan);
            if (neon.length) { F.neon.add(key, chunkData(neon, (b, m) => m.compose(_p.set(b.x, b.y, b.z), _q.setFromAxisAngle(UP, b.rot), _s.set(b.w, b.h, 1)), null, cx, cz, rad)); this.glowDirty = true; }
        } else if (step === 'trees') {
            for (const type of TREE_TYPES) { const data = ch.treeData[type]; if (data) for (const f of this.treeFields[type]) f.add(key, data); }
        } else if (step === 'props') {
            const refs = ch.colRefs;
            // (round 30: the fuller streets' pieces (lots.js dress30, marked r30) from Medium up only, like the building kit's)
            if (this.quality.name === 'low' || this.quality.name === 'verylow') { let w = 0; for (const p of C.props) if (!p.r30) C.props[w++] = p; C.props.length = w; }
            const groups = new Map();
            for (const p of C.props) {
                const k = p.type * 2 + (p.small ? 1 : 0);
                let g = groups.get(k);
                if (!g) groups.set(k, g = []);
                g.push(p);
                // breakable colliders
                const ph = PROP_PHYS[p.type];
                if (ph && !p._hid) { p.col = this.colliders.addCircle(p.x, p.z, ph.r, p.y, p.y + ph.h, { breakable: ph.breakSpeed < 50, prop: p, phys: ph }); refs.push(p.col); }
                if (p.type === PROP.BENCH) this.benches.push(p);
            }
            for (const [k, items] of groups) {
                const type = k >> 1, f = this.propField(type, !!(k & 1));
                if (f.swap) f.swap.attach(key, items, cx, cz, rad);
                else {
                    // (round 20: a wire span is scaled to its length and sheared up or down to the next pole: world/roadside.js)
                    f.add(key, chunkData(items, (b, m) => { m.compose(_p.set(b.x, b.y, b.z), _q.setFromAxisAngle(UP, b.rot || 0), _s.set(1, 1, b.len || 1)); if (b.rise) m.elements[9] = b.rise; }, type === PROP.UMBRELLA ? (b, c) => c.setHex(b.color || 0xffffff) : null, cx, cz, rad));
                    for (const p of items) { p.field = f; p.index = p; p.geoFn = f.geoFn; }
                }
            }
            ch.propKeys = [...groups.keys()];
            this.benchVer++;
        } else if (step === 'pbr' || step === 'pbr2' || step === 'pbr3') {
            pbrChunk(this, ch, step === 'pbr' ? 0 : step === 'pbr2' ? 1 : 2);
        } else {
            this.live.set(key, ch);
            for (const l of this.listeners) l.add(ch);
            return true;
        }
        return false;
    }

    // (round 31) A chunk already on screen whose trees were taken off a place given a new use (a garage's way in, world/keepoff.js):
    // its tree instances again from its list, and the colliders of the trees that went switched off. keep(t): stays.
    retree(ch, keep) {
        if (!ch || !ch.trees || !ch.trees.length) return 0;
        const gone = ch.trees.filter((t) => !keep(t));
        if (!gone.length) return 0;
        ch.trees = ch.trees.filter((t) => keep(t));
        for (const c of this.colliders.query ? gone.flatMap((t) => this.colliders.query(t.x, t.z, 0.6)) : []) if (c.tree || (c.type !== undefined && c.r < 1 && !c.prop && !c.parked)) { for (const t of gone) if (Math.abs(c.x - t.x) < 0.05 && Math.abs(c.z - t.z) < 0.05) c.alive = false; }
        if (!ch.treeData) return gone.length;
        const key = ch.key;
        for (const type of TREE_TYPES) {
            const fs = this.treeFields[type], near = fs.some((f) => f.chunks && f.chunks.has(key));
            fs.ring.remove(key); for (const f of fs) f.remove(key);
            const items = ch.trees.filter((t) => t.type === type);
            if (!items.length) { delete ch.treeData[type]; continue; }
            const data = ch.treeData[type] = chunkData(items, this.matrixOfTree, null, ch.cx, ch.cz, ch.rad);
            fs.ring.add(key, data);
            if (near) for (const f of fs) f.add(key, data);
        }
        return gone.length;
    }

    // Out of full detail again (also when it was only part of the way there).
    detachFull(ch) {
        const key = ch.key, F = this.F;
        if (this.live.delete(key)) for (const l of this.listeners) l.remove(ch);
        F.plain.remove(key); F.plain.remove(`${key}:tl`); F.gables.dirty = true; F.signs.remove(key); if (F.pools) F.pools.remove(key); F.tlights.remove(key); F.neon.remove(key);
        if (ch.msignItems) { F.msigns.remove(key); for (const s of ch.msignItems) this.mAtlas.unref(s.text, s.look); ch.msignItems = null; }
        for (const type of TREE_TYPES) for (const f of this.treeFields[type]) f.remove(key);
        for (const k of ch.propKeys || []) { const f = this.propFields.get(k); if (f.swap) f.swap.detach(key); else f.remove(key); }
        ch.propKeys = null;
        if (ch.colRefs) { this.colliders.removeList(ch.colRefs); ch.colRefs = null; }
        pbrUnchunk(this, ch);
        if (ch.props.length) { const gone = new Set(ch.props); this.benches = this.benches.filter((p) => !gone.has(p)); this.benchVer++; }
        ch.fullStep = 0;
    }

    // Off the screen altogether: the chunk's own geometry is disposed of.
    detachSil(ch) {
        const key = ch.key, F = this.F;
        this.sil.delete(key);
        F.boxes.remove(key); F.gables.remove(key); F.cyl.remove(key); F.containers.remove(key);
        for (const type of TREE_TYPES) this.treeFields[type].ring.remove(key);
        ch.treeData = null;
        // the chunk's roads give their part of the shared mesh back (it owns no geometry,
        // textures or materials of its own: everything else was instances in the fields)
        for (const r of ch.groundRanges || []) this.slab.remove(r);
        ch.groundRanges = null; ch.groundWork = null; ch.groundPart = 0; ch.groundDone = false;
        ch.silStep = 0;
        this.glowDirty = true;
    }

    // (round 16) whether the buildings, trees, props and the kit cast real-time shadows
    staticShadows(on) {
        const set = (m) => { if (!m) return; if (m.userData.cast0 === undefined) m.userData.cast0 = m.castShadow; m.castShadow = on && m.userData.cast0; };
        for (const f of this.fields) set(f.mesh);
        if (this.kit && this.kit.mesh) set(this.kit.mesh);
    }

    // Quality changed during play: how far each kind of thing is drawn.
    setQuality(q) {
        this.quality = q;
        // how much the walls and roofs work out (pbr/facade.js uDetail; a uniform, nothing is compiled): 0 when the frame floor has taken it away
        if (this.facadeMat && this.facadeMat.userData.uDetail) this.facadeMat.userData.uDetail.value = q.detail ?? 2;
        // (round 16) plain facades at Low and Very low, the full ones above (both compiled at the start); far buildings from the baked squares
        if (this.fullFacade && this.plainFacade && this.buildings) {
            const want = q.plain ? this.plainFacade : this.fullFacade;
            if (this.buildings.material !== want) { this.buildings.material = want; if (this.facadeWarm) this.facadeWarm.material = want === this.plainFacade ? this.fullFacade : this.plainFacade; }
        }
        if (this.terrainFull && this.terrainPlain && this.terrain) {
            const want = q.plain ? this.terrainPlain : this.terrainFull;
            if (this.terrain.material !== want) { this.terrain.setMaterial(want); if (this.terrainWarm) this.terrainWarm.material = want === this.terrainPlain ? this.terrainFull : this.terrainPlain; }
        }
        // (round 16, owner) Low and Very low: the static world casts no real-time shadow (its shade is baked, and baked
        // a little deeper: world/bakelight.js uBkK); cars and people keep theirs where Shadows is on, blobs otherwise (game/blobs.js)
        this.staticShadows(!q.plain);
        BAKE.uBkK.value = q.plain ? 1.45 : 1;
        IMPOSTOR.value.set(...impostorRange(q));
        FAR.win.value = (q.detail ?? 2) > 0 ? 1 : 0;
        if (this.kit) this.kit.setQuality(q);
        // (a longer draw distance: the roads' buffer grows now, in the menu, not on the road)
        if (this.slab && slabSize(q) > this.slab.cap) { this.slab.grown++; this.slab.alloc(Math.ceil(slabSize(q) / 3) * 3, this.slab.mesh.geometry); }
        for (const f of this.fields) {
            if (!f.radiusFn) continue;
            f.radius = f.radiusFn(q);
            if (f.innerFn) f.inner = f.innerFn(q);
            f.dirty = true;
        }
    }

    // Tree crowns the camera is inside (a chase camera beside the kerb, the eyes on foot)
    // are hidden for as long as it is there, instead of filling the screen with leaves.
    fadeNear(cam) {
        const now = this._fadeNow || (this._fadeNow = []), was = this._fadeWas || (this._fadeWas = []);
        now.length = 0;
        for (const cf of this.crownFields) {
            const f = cf.field, box = cf.box;
            const rx = Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z);
            for (const d of f.chunks.values()) {
                if ((d.cx - cam.x) ** 2 + (d.cz - cam.z) ** 2 > (d.rad + 12) ** 2) continue;
                const items = d.items;
                for (let k = 0; k < items.length; k++) {
                    const t = items[k];
                    const s = t.s || 1;
                    const dx = cam.x - t.x, dz = cam.z - t.z, R = rx * s + 1.2;
                    if (dx * dx + dz * dz > R * R) continue;
                    const y0 = t.y + box.min.y * s - 0.8, y1 = t.y + box.max.y * s + 0.8;
                    if (cam.y < y0 || cam.y > y1) continue;
                    now.push(f, t);
                }
            }
        }
        // show the ones the camera has left, hide the ones it is in
        for (let k = 0; k < was.length; k += 2) {
            let still = false;
            for (let m = 0; m < now.length; m += 2) if (now[m] === was[k] && now[m + 1] === was[k + 1]) { still = true; break; }
            if (!still) was[k].restoreItem(was[k + 1]);
        }
        was.length = 0;
        for (let k = 0; k < now.length; k += 2) { now[k].blankItem(now[k + 1]); was.push(now[k], now[k + 1]); }
    }

    // The instanced fields due a refresh, a few a frame: each frame they are taken in turn
    // from where the last frame stopped, until about REFRESH_ITEMS items have been looked
    // at (at least one field a frame, all of them after a jump of the camera). Without
    // this, moving a few metres made every field copy its instances in the same frame.
    refreshFields(cx, cz) {
        const fs = this.fields, n = fs.length;
        const jumped = (cx - this.fieldX) ** 2 + (cz - this.fieldZ) ** 2 > 90000;
        this.fieldX = cx; this.fieldZ = cz;
        let budget = jumped ? 1e12 : REFRESH_ITEMS, k = 0;
        const start = (this.fieldAt || 0) % Math.max(1, n);
        // (and a time budget: on a slow processor 24,000 items were 17 to 32 ms in one frame;
        // after the first field the rest wait for the next frame once 2 ms are spent)
        const t0 = performance.now();
        let done = 0;
        for (; k < n; k++) {
            const f = fs[(start + k) % n];
            if (!f.wants(cx, cz)) continue;
            if (budget <= 0 || (!jumped && done > 0 && performance.now() - t0 > 2)) break;
            budget -= f.refresh(cx, cz);
            done++;
        }
        this.fieldAt = start + k;
    }

    update(dt, camPos, sky, weather) {
        const P = this.perf;
        let pt = P ? P.now() : 0;
        this.time += dt;
        // the land round the camera: a few milliseconds of building a frame, no more (on the
        // title screen round where the game will begin, game.js focus: built and drawn once at
        // load, so pressing Play finds it there and nothing new goes to the graphics card)
        const fp = this.focus || camPos;
        // (the way the camera looks, from its last frame: world/visibility.js; none on the title screen)
        const view = this.focus ? null : (this.vis && this.vis.wedge) || null;
        // (round 20: the player put down somewhere else, this.anchor, set by the game: the road there at once, and for
        // the second and a half it may take the camera to arrive; see Stream.ensureGround)
        const an = this.anchor;
        if (an && !this.focus) {
            const jumped = (an.x - this.ancX) ** 2 + (an.z - this.ancZ) ** 2 > 90000;
            this.ancX = an.x; this.ancZ = an.z;
            if (jumped) this.ancHold = 90;
            if (this.ancHold > 0) { this.ancHold--; this.stream.ensureGround(an.x, an.z); if (!this.ancHold) this.stream.keepOn = false; }
        }
        // (round 31: the building work's time follows the frame, core/spread.js: less on a heavy frame, more on a light one)
        this.stream.update(fp.x, fp.z, fullRadius(this.quality), silRadius(this.quality), this.focus ? undefined : FB.streamBudget(this.stream.budget, performance.now()), view, fullFrontRadius(this.quality));
        FB.streamDone(performance.now());
        if (P) pt = P.lap('streaming', pt);
        FADE.value[0] = silRadius(this.quality) - 60; FADE.value[1] = silRadius(this.quality) + 60;
        this.refreshFields(fp.x, fp.z);
        if (this.mAtlas) this.mAtlas.flush(this.renderer, 6);
        if (P) pt = P.lap('instances', pt);
        if (this.kit) { this.kit.update(fp.x, fp.z); if (P) pt = P.lap('building kit', pt); }
        this.terrain.update(camPos, this.quality.drawDistance);
        if (P) pt = P.lap('terrain', pt);
        this.far.update(camPos, silRadius(this.quality), sky);
        const night = sky.dusk;
        for (const m of this.materials.night) m.userData.uNight.value = night;
        // share of windows lit: most in the evening, few before dawn
        const h = sky.hour;
        const lit = h >= 17 && h < 22 ? 0.42 : h >= 22 || h < 1 ? 0.32 : h < 5 ? 0.14 : h < 8 ? 0.28 : 0.25;
        this.facadeMat.userData.uLit.value = lit;
        for (const m of this.materials.wet) m.userData.uWet.value = weather.wet;
        // (round 30, nature: the rings of the rain on the wet road, world/roads.js; not in the Mini edition)
        if (this.groundMat.userData.uRain) { this.groundMat.userData.uRain.value = weather.rain || 0; this.groundMat.userData.uTime.value = this.time; }
        if (this.nature) this.nature.update(camPos, this.time, weather, dt, sky);
        if (this.street) this.street.update(camPos);
        if (this.leafMats) for (const m of this.leafMats) m.userData.uTime.value = this.time * (0.6 + weather.wind);
        this.glowMat.uniforms.uNight.value = night;
        this.glowMat.uniforms.uTime.value = this.time;
        this.poolMat.uniforms.uNight.value = night * POOL_K;
        this.glowMesh.visible = night > 0.02;
        this.poolMesh.visible = night > 0.02;
        this.neonMat.uniforms.uNight.value = night;
        if (this.F.pools) F_POOL_GLOW(this.F.pools.mesh.material, night);
        this.neonMat.uniforms.uTime.value = this.time;
        this.refreshGlows(camPos);
        pbrUpdate(this, dt, camPos, weather);
        if (P) P.lap('city other', pt);
    }
}

// How far the traffic lights are drawn with their model, by quality; beyond, out to where
// the plain boxes go, as boxes: the post, the arm, the head over the road with its
// backplate and the head on the post, each a little smaller than the model's part so that
// it stays hidden inside it near the camera (the box shapes before: 88 triangles out to
// 500 m; now the model near, 48 triangles further off).
const TLIGHT_NEAR = { low: 70, medium: 90, high: 120, ultra: 160 };
const TL_BOXES = [
    // x, y (foot), z, w, h, d, colour
    [0, 0.05, 0, 0.11, 6.2, 0.11, 0x56606a],
    [0, 5.87, 2.1, 0.06, 0.06, 4.0, 0x56606a],
    [0, 4.91, 4.0, 0.32, 0.98, 0.27, 0x1c1d1f],
    [0, 4.82, 3.83, 0.53, 1.15, 0.016, 0xffc837],
    [0, 2.46, 0.22, 0.29, 0.88, 0.24, 0x1c1d1f],
];
function tlightBoxes(list) {
    const out = [];
    for (const t of list) {
        const c = Math.cos(t.yaw), s = Math.sin(t.yaw);
        for (const [x, y, z, w, h, d, color] of TL_BOXES) out.push({ x: t.x + x * c + z * s, y: t.y + y, z: t.z - x * s + z * c, w, h, d, rot: t.yaw, color });
    }
    return out;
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

// The glow round a light: a small bright core and a soft halo (the texture's falloff
// raised to two powers), sized in metres close by and never under a fixed angle far away
// (so distant lamps stay points of light), shrunk and faded right next to the camera (the
// lamp's own head is there to see; a sprite filling the screen was the white blob that
// blew out under the night exposure), and at most ~1.1 in brightness before the bloom.
function glowMaterial(tex) {
    return new THREE.ShaderMaterial({
        uniforms: { uTex: { value: tex }, uNight: { value: 0 }, uTime: { value: 0 } },
        vertexShader: /* glsl */`
            attribute vec4 aOff; attribute vec4 aCol;
            varying vec2 vUv; varying vec3 vCol; varying float vA;
            uniform float uTime;
            void main() {
                vec4 mv = modelViewMatrix * vec4(aOff.xyz, 1.0);
                float d = -mv.z;
                float blink = aCol.w > 0.5 ? step(0.5, fract(uTime * 0.7 + aOff.x * 0.01)) : 1.0;
                float s = aOff.w * (0.45 + 0.55 * smoothstep(8.0, 70.0, d));
                s = max(s, d * 0.0055);
                mv.xy += position.xy * s;
                vUv = position.xy * 0.5 + 0.5;
                vCol = aCol.rgb;
                vA = blink * smoothstep(900.0, 350.0, d) * smoothstep(2.5, 10.0, d);
                gl_Position = projectionMatrix * mv;
            }`,
        fragmentShader: /* glsl */`
            uniform sampler2D uTex; uniform float uNight;
            varying vec2 vUv; varying vec3 vCol; varying float vA;
            void main() {
                float a = texture2D(uTex, vUv).a;
                float core = a * a * a;
                gl_FragColor = vec4(vCol * (core * 0.85 + a * 0.22) * uNight * vA, 1.0);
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
            attribute vec4 aOff; attribute vec3 aCol;
            varying vec2 vUv; varying float vFade; varying vec3 vCol;
            void main() {
                vec3 p = aOff.xyz + vec3(position.x, 0.0, position.z) * aOff.w;
                vUv = position.xz * 0.5 + 0.5;
                vCol = aCol;
                vec4 mv = modelViewMatrix * vec4(p, 1.0);
                vFade = smoothstep(320.0, 150.0, -mv.z);
                gl_Position = projectionMatrix * mv;
            }`,
        fragmentShader: /* glsl */`
            uniform sampler2D uTex; uniform float uNight;
            varying vec2 vUv; varying float vFade; varying vec3 vCol;
            void main() {
                // a pool of light: bright under the lamp, a long soft edge (not the glow
                // sprite's tight core, which was lost under the night's ambient light)
                vec2 q = vUv * 2.0 - 1.0;
                float r2 = dot(q, q);
                float a = max(0.0, 1.0 - r2); a *= a * a * (0.55 + 0.45 * texture2D(uTex, vUv).a);
                gl_FragColor = vec4(vCol * a * uNight * vFade * 0.75, 1.0);
            }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -8,
    });
}
