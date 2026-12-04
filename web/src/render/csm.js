// Cascaded shadow maps: three shadow maps from the sun (the moon at night), each fitted
// to a slice of what the camera sees, sharp near the camera and wide far away.
//
// How it sits on three.js. The sun is the game's DirectionalLight (sky.sun) and stays
// the first cascade. Two more DirectionalLights carry the second and third shadow maps;
// three.js draws all three maps with the materials the scene already has (instancing,
// skinning, alpha test, custom vertex shaders all work as they do for any shadow) and
// hands maps and matrices to every lit shader as directionalShadowMap[0..2] and
// vDirectionalShadowCoord[0..2]. The two carriers give no light: their colour is
// (-cascades, 0, 0), which no real light has, and installCsm() changes the two shader
// chunks every lit material includes, once, before anything is compiled:
//   shadowmap_pars_fragment   + nhCsmShadow(): picks the cascade a pixel lies in by its
//                               shadow coordinates, filters it (3 x 3 texels weighed as
//                               a tent: soft, no noise), blends into the next cascade
//                               in a band at its border, fades out after the last
//   lights_fragment_begin     the directional loop skips the carriers and shades the
//                               sun with nhCsmShadow()
// The three maps are ONE texture (this.atlas): three squares side by side, each light drawing into its own square
// (its shadow's viewport and frame extents say where; the scissor keeps its clear and its drawing inside). Three
// separate maps were three of the 16 textures Direct3D lets a shader read, and the ground, the roads and the walls
// went over 16 with them: on Windows they were not drawn at all. The shaders read directionalShadowMap[ 0 ] alone and
// work out each square from the three lights' map sizes.
// So every material is shadowed by the cascades without knowing about them, and a scene
// that has no carriers (the studio) is lit exactly as before. The number of lights never
// changes in play, so no shader is rebuilt when a cascade is switched off: the count
// travels in the carrier's colour and an unused cascade is simply not drawn.
//
// Per frame (update): split the view distance (practical split scheme), bound each slice
// by a sphere (its size does not change when the camera turns), move the sphere's centre
// in whole texels of the map as seen from the light (no shimmer when the camera moves),
// and aim the light's shadow camera at it. The far cascade is drawn every other frame.

import * as THREE from 'three';

let installed = false;

const CSM_PARS = /* glsl */`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS >= 3 && NUM_DIR_LIGHTS >= 3
	#define NH_CSM
	// The three cascades are three squares side by side in ONE map, directionalShadowMap[ 0 ] (render/csm.js: Direct3D
	// lets a material read 16 textures and no more, and three shadow maps were three of them). r: where a cascade's
	// square starts (x, in texels) and how wide it is (y); inv: one texel of the whole map. px: texels inside the
	// square; a read is held half a texel inside it, so it never takes the next cascade's depth.
	float nhCsmDepth( vec2 px, vec2 r, vec2 inv ) {
		return unpackRGBAToDepth( texture2D( directionalShadowMap[ 0 ], vec2( r.x + clamp( px.x, 0.5, r.y - 0.5 ), clamp( px.y, 0.5, r.y - 0.5 ) ) * inv ) );
	}
	// 3 x 3 texels weighed by where the point lies between them: the same as averaging
	// four bilinear lookups, a smooth edge about two texels wide
	float nhShadowTent( vec2 r, vec2 inv, vec3 c ) {
		vec2 p = c.xy * r.y - 0.5;
		vec2 b = floor( p ), f = p - b;
		vec3 wx = vec3( 1.0 - f.x, 1.0, f.x ), wy = vec3( 1.0 - f.y, 1.0, f.y );
		float s = 0.0;
		for ( int j = 0; j < 3; j ++ ) for ( int i = 0; i < 3; i ++ )
			s += wx[ i ] * wy[ j ] * step( c.z, nhCsmDepth( b + 0.5 + vec2( float( i - 1 ), float( j - 1 ) ), r, inv ) );
		return s * 0.25;
	}
	// (round 19) softer edges at High and Ultra (the light's shadow radius above 0, in texels): a PCSS-style filter. A
	// blocker search in a small disc says how far the caster is above the receiver; the edge is then filtered over a
	// disc that grows with that distance (a post's shadow sharp at its foot and soft at its top), 12 taps turned per pixel
	float nhShadowSoft( vec2 r, vec2 inv, vec3 c, float radius ) {
		vec2 px = c.xy * r.y;
		float a0 = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.2831853;
		float bsum = 0.0, bn = 0.0;
		for ( int i = 0; i < 6; i ++ ) {
			float fi = float( i ) + 0.5, rr = sqrt( fi / 6.0 ) * radius * 2.0, a = fi * 2.399963 + a0;
			float d = nhCsmDepth( px + vec2( cos( a ), sin( a ) ) * rr, r, inv );
			if ( d < c.z ) { bsum += d; bn += 1.0; }
		}
		if ( bn < 0.5 ) return 1.0;
		float pen = clamp( ( c.z - bsum / bn ) * 220.0, 0.0, 1.0 );
		float rad = mix( 1.0, radius, pen );
		if ( rad < 1.3 ) return nhShadowTent( r, inv, c );
		float s = 0.0;
		for ( int i = 0; i < 12; i ++ ) {
			float fi = float( i ) + 0.5, rr = sqrt( fi / 12.0 ) * rad, a = fi * 2.399963 + a0 + 1.3;
			s += step( c.z, nhCsmDepth( px + vec2( cos( a ), sin( a ) ) * rr, r, inv ) );
		}
		return s / 12.0;
	}
	// 1 well inside the cascade, 0 at its border
	float nhCascadeWeight( vec3 c ) {
		vec2 e = 1.0 - abs( c.xy * 2.0 - 1.0 );
		return ( c.z > 1.0 || c.z < 0.0 ) ? 0.0 : smoothstep( 0.0, 0.14, min( e.x, e.y ) );
	}
	float nhCsmShadow() {
		float n = - directionalLights[ 1 ].color.r;
		if ( n < 0.5 ) return 1.0;
		// the squares' widths, and from them where each starts and the size of the whole map
		float s0 = directionalLightShadows[ 0 ].shadowMapSize.x, s1 = directionalLightShadows[ 1 ].shadowMapSize.x, s2 = directionalLightShadows[ 2 ].shadowMapSize.x;
		vec2 inv = 1.0 / vec2( s0 + s1 + s2, max( s0, max( s1, s2 ) ) );
		vec3 c0 = vDirectionalShadowCoord[ 0 ].xyz; c0.z += directionalLightShadows[ 0 ].shadowBias;
		float w0 = nhCascadeWeight( c0 );
		float rest = 1.0;
		if ( w0 < 1.0 && n > 1.5 ) {
			vec3 c1 = vDirectionalShadowCoord[ 1 ].xyz; c1.z += directionalLightShadows[ 1 ].shadowBias;
			float w1 = nhCascadeWeight( c1 );
			if ( w1 < 1.0 && n > 2.5 ) {
				vec3 c2 = vDirectionalShadowCoord[ 2 ].xyz; c2.z += directionalLightShadows[ 2 ].shadowBias;
				float w2 = nhCascadeWeight( c2 );
				if ( w2 > 0.0 ) rest = mix( 1.0, nhShadowTent( vec2( s0 + s1, s2 ), inv, c2 ), w2 );
			}
			if ( w1 > 0.0 ) rest = mix( rest, nhShadowTent( vec2( s0, s1 ), inv, c1 ), w1 );
		}
		if ( w0 > 0.0 ) rest = mix( rest, directionalLightShadows[ 0 ].shadowRadius > 0.5 ? nhShadowSoft( vec2( 0.0, s0 ), inv, c0, directionalLightShadows[ 0 ].shadowRadius ) : nhShadowTent( vec2( 0.0, s0 ), inv, c0 ), w0 );
		return mix( 1.0, rest, directionalLightShadows[ 0 ].shadowIntensity );
	}
#endif
`;

const DIR_LOOP = /* glsl */`
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		// (a light with a negative colour only carries a shadow cascade: see render/csm.js)
		if ( directionalLight.color.r >= 0.0 ) {
			getDirectionalLightInfo( directionalLight, directLight );
			#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
				#if defined( NH_CSM )
					// (three shadow-casting directional lights are the sun and its two carriers: the one map is read
					// by nhCsmShadow() and by nothing else, so that it is ONE of the shader's 16 textures and not three)
					#if UNROLLED_LOOP_INDEX == 0
						if ( directionalLights[ 1 ].color.r < 0.0 ) directLight.color *= ( directLight.visible && receiveShadow ) ? nhCsmShadow() : 1.0;
					#endif
				#else
					directionalLightShadow = directionalLightShadows[ i ];
					directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
				#endif
			#endif
			RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
		}
	}
	#pragma unroll_loop_end
`;

// Changes three.js's two shader chunks. Call once, before any material is compiled.
export function installCsm() {
    if (installed) return true;
    const C = THREE.ShaderChunk;
    const begin = C.lights_fragment_begin;
    const a = begin.indexOf('#pragma unroll_loop_start', begin.indexOf('NUM_DIR_LIGHTS > 0'));
    const b = begin.indexOf('#pragma unroll_loop_end', a);
    if (a < 0 || b < 0 || !C.shadowmap_pars_fragment) { console.warn('render/csm.js: three.js is not laid out as expected, one shadow map is used'); return false; }
    // (with the cascades the shaders read ONE shadow map, the first: declared as one, it is one of the 16 textures
    // Direct3D lets a shader read; declared as three it was three, whether read or not)
    const DECL = 'uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];';
    const pars = C.shadowmap_pars_fragment;
    if (!pars.includes(DECL)) { console.warn('render/csm.js: three.js is not laid out as expected, one shadow map is used'); return false; }
    C.lights_fragment_begin = begin.slice(0, a) + DIR_LOOP.trim() + begin.slice(b + '#pragma unroll_loop_end'.length);
    C.shadowmap_pars_fragment = pars.replace(DECL, `#if NUM_DIR_LIGHT_SHADOWS >= 3 && NUM_DIR_LIGHTS >= 3\n\t\tuniform sampler2D directionalShadowMap[ 1 ];\n\t#else\n\t\t${DECL}\n\t#endif`) + CSM_PARS;
    // (the shadow mask of the simpler materials, Lambert and the like, went through the three lights' maps one by one)
    const mask = C.shadowmask_pars_fragment;
    if (mask) {
        const m0 = mask.indexOf('#if NUM_DIR_LIGHT_SHADOWS > 0'), m1 = mask.indexOf('#endif', m0);
        if (m0 >= 0 && m1 > m0) C.shadowmask_pars_fragment = mask.slice(0, m0) + '#ifdef NH_CSM\n\tshadow *= receiveShadow ? nhCsmShadow() : 1.0;\n\t#else\n\t' + mask.slice(m0, m1 + 6) + '\n\t#endif' + mask.slice(m1 + 6);
    }
    installed = true;
    return true;
}

const _dir = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _c = new THREE.Vector3(), _f = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class Csm {
    // sun: the scene's DirectionalLight (it becomes the first cascade).
    constructor(scene, sun, renderer) {
        this.ok = installed;
        this.renderer = renderer;
        this.sun = sun;
        this.lights = [sun];
        for (let i = 1; i < 3; i++) {
            const l = new THREE.DirectionalLight(0xffffff, 1);
            l.name = `nh.cascade${i}`;
            l.color.setRGB(-3, 0, 0);
            l.castShadow = sun.castShadow;
            scene.add(l); scene.add(l.target);
            this.lights.push(l);
        }
        this.count = 3;             // cascades in use
        this.far = 170;
        this.lambda = 0.78;         // 1: logarithmic splits, 0: even splits
        this.sizes = [2048, 2048, 1024];
        this.every = [1, 2, 4];     // cascade i is redrawn every n-th frame
        this.frame = 0;
        this._one = [null]; this._off = [];
        this.culler = null;         // render/instcull.js, set by the game
        this.enabled = sun.castShadow;
        this.splits = [0, 0, 0, 0];
        this.radius = [0, 0, 0];
        this.cleared = [false, false, false];
        // the one map the three cascades share: each light's shadow is told it is a part of it
        this.atlas = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
        this.atlas.texture.name = 'nh.cascades.shadowMap';
        this.rect = [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()];        // each cascade's square in it, in texels
        this.drawn = [false, false, false];
        this.fresh = true;          // the whole map is to be cleared before the next draw
        for (let i = 0; i < 3; i++) {
            const s = this.lights[i].shadow;
            s.autoUpdate = false; s.needsUpdate = true;
            s.camera.near = 1;
            if (s.map && s.map !== this.atlas) s.map.dispose();
            s.map = this.atlas;
            const ext = new THREE.Vector2(1, 1), vp = new THREE.Vector4(0, 0, 1, 1);
            s.nhExt = ext; s.nhVp = vp;
            // (three.js asks these when it draws the shadow: the whole map in units of this light's square, and where the square is)
            s.getFrameExtents = () => ext;
            s.getViewport = () => vp;
        }
        this.applySizes();
    }

    // cascades 1..3 (0: none drawn), the distance shadows reach, the map sizes, how
    // often the last cascade in use is redrawn.
    configure({ cascades, shadowFar, shadowSize, shadowEvery, softShadow }) {
        // (round 19) the near cascade's soft edges (nhShadowSoft): the widest blur in texels, 0 for the tent filter
        if (softShadow !== undefined) this.sun.shadow.radius = softShadow > 0 ? 2 + 4 * softShadow : 0;
        if (cascades !== undefined) this.count = Math.max(0, Math.min(3, cascades));
        if (shadowFar) this.far = shadowFar;
        if (shadowSize) this.sizes = shadowSize.slice(0, 3);
        if (shadowEvery) this.every = shadowEvery.slice(0, 3);
        this.applySizes();
        this.frame = 0;
        this.drawn[0] = this.drawn[1] = this.drawn[2] = false;
    }

    applySizes() {
        const max = this.renderer.capabilities.maxTextureSize;
        const size = [0, 1, 2].map((i) => Math.min(max, this.sizes[i] || 1024));
        // (side by side they must fit a texture: the largest is halved until they do)
        while (size[0] + size[1] + size[2] > max) size[size.indexOf(Math.max(size[0], size[1], size[2]))] >>= 1;
        const W = size[0] + size[1] + size[2], H = Math.max(size[0], size[1], size[2]);
        let changed = this.atlas.width !== W || this.atlas.height !== H, x = 0;
        for (let i = 0; i < 3; i++) {
            const s = this.lights[i].shadow, r = this.rect[i];
            if (r.x !== x || r.z !== size[i]) changed = true;
            r.set(x, 0, size[i], size[i]);
            s.mapSize.set(size[i], size[i]);
            s.nhExt.set(W / size[i], H / size[i]);
            s.nhVp.set(x / size[i], 0, 1, 1);
            if (s.map !== this.atlas) { if (s.map) s.map.dispose(); s.map = this.atlas; }
            x += size[i];
        }
        if (changed) {
            this.atlas.setSize(W, H);
            this.fresh = true;
            this.drawn[0] = this.drawn[1] = this.drawn[2] = false;
        }
    }

    // Whether the lights cast at all. Changing it rebuilds every lit shader (three.js
    // puts the number of shadow maps into them), so in play the game switches cascades
    // off with update(camera, false) instead, which rebuilds nothing.
    setCasting(on) {
        for (const l of this.lights) l.castShadow = on;
        this.enabled = on;
    }

    update(camera, on = true) {
        const n = on && this.enabled ? this.count : 0;
        this.active = n;
        for (let i = 1; i < 3; i++) this.lights[i].color.setRGB(-Math.max(n, 0.25), 0, 0);
        if (!this.enabled) return;
        const sun = this.sun;
        // the direction to the light, as the sky left it
        _dir.copy(sun.position).sub(sun.target.position).normalize();
        _x.crossVectors(UP, _dir).normalize();
        _y.crossVectors(_dir, _x);
        // (round 9) the split's weighting eases to what the level asks (world/pbr/post.js: tighter near shadows)
        if (this.lambdaTarget !== undefined && this.lambda !== this.lambdaTarget) { this.lambda += (this.lambdaTarget - this.lambda) * 0.04; if (Math.abs(this.lambda - this.lambdaTarget) < 0.002) this.lambda = this.lambdaTarget; }
        const near = Math.max(camera.near, 0.3), far = Math.min(this.far, camera.far);
        const tanY = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) / (camera.zoom || 1), tanX = tanY * camera.aspect;
        const k2 = tanX * tanX + tanY * tanY;
        camera.getWorldDirection(_f);
        this.frame++;
        for (let i = 0; i < 3; i++) {
            const l = this.lights[i], s = l.shadow;
            if (i >= n) {
                // not in use: nothing is drawn; the map is cleared once so it holds no stale shadow
                s.needsUpdate = false;
                continue;
            }
            // the further cascades are redrawn less often, on different frames from each other
            const ev = i === 0 ? 1 : Math.max(1, this.every[i] || 1);
            if (ev > 1 && this.frame % ev !== (i === 1 ? 1 : 0) && this.drawn[i]) { s.needsUpdate = false; continue; }
            const t0 = i / n, t1 = (i + 1) / n;
            const split = (t) => this.lambda * near * Math.pow(far / near, t) + (1 - this.lambda) * (near + (far - near) * t);
            const zn = i === 0 ? near : split(t0) * 0.9, zf = split(t1);        // (slices overlap: the blend band)
            this.splits[i] = zn; this.splits[i + 1] = zf;
            // the smallest sphere round the slice of the view between zn and zf
            let cz, R;
            if (k2 >= (zf - zn) / (zf + zn)) { cz = zf; R = zf * Math.sqrt(k2); }
            else { cz = 0.5 * (zf + zn) * (1 + k2); R = 0.5 * Math.sqrt((zf - zn) * (zf - zn) + 2 * (zf * zf + zn * zn) * k2 + (zf + zn) * (zf + zn) * k2 * k2); }
            // a little room: for the filter, and for the frames a cascade is not redrawn
            R = Math.ceil(R * (ev > 1 ? 1.12 : 1.03) * 4) / 4;
            this.radius[i] = R;
            _c.copy(camera.position).addScaledVector(_f, cz);
            // whole texels, in the light's own axes
            const texel = (2 * R) / s.mapSize.x;
            const cx = _c.dot(_x), cy = _c.dot(_y);
            _c.addScaledVector(_x, Math.round(cx / texel) * texel - cx).addScaledVector(_y, Math.round(cy / texel) * texel - cy);
            const back = R + 420;       // far enough behind to catch the towers
            l.target.position.copy(_c);
            l.position.copy(_c).addScaledVector(_dir, back);
            l.updateMatrixWorld(); l.target.updateMatrixWorld();
            const cam = s.camera;
            if (cam.right !== R || cam.far !== back + R + 60) {
                cam.left = -R; cam.right = R; cam.top = R; cam.bottom = -R; cam.far = back + R + 60;
                cam.updateProjectionMatrix();
            }
            const range = cam.far - cam.near;
            s.bias = -(texel * 1.2 + 0.02) / range;
            s.normalBias = texel * 1.6 + 0.01;
            s.needsUpdate = true;
        }
    }

    // Draws the shadow maps that are due, one cascade at a time (called in place of
    // three.js's own loop over the lights, see Pipeline). The last cascade, far from the
    // camera, is drawn with the big casters only: buildings and whatever is marked
    // userData.shadowFar or is itself large; street furniture, people, cars and plants
    // would be a texel or two there and cost as much to draw as they do close by.
    draw(orig, sm, lights, scene, camera) {
        const n = this.active, one = this._one, off = this._off, A = this.atlas;
        let others = false;
        for (const l of lights) if (!this.lights.includes(l)) others = true;
        if (this.fresh && lights.includes(this.sun)) {
            // (a new map, or one of a new size: all of it "nothing in the way" before any square is drawn, as three.js
            // clears a shadow map; its own clear, below, is held to the square being drawn)
            const r = this.renderer, prev = r.getRenderTarget(), face = r.getActiveCubeFace(), mip = r.getActiveMipmapLevel();
            A.scissorTest = false; A.viewport.set(0, 0, A.width, A.height); A.scissor.set(0, 0, A.width, A.height);
            r.setRenderTarget(A);
            r.state.buffers.color.setClear(1, 1, 1, 1);
            r.clear();
            r.setRenderTarget(prev, face, mip);
            this.fresh = false;
        }
        for (let i = 0; i < 3; i++) {
            const l = this.lights[i];
            if (!l.castShadow || !l.shadow.needsUpdate || !lights.includes(l)) continue;
            // (this cascade's square: three.js clears and draws the render target it is given, within its scissor)
            A.scissorTest = true; A.scissor.copy(this.rect[i]); A.viewport.copy(this.rect[i]);
            // beyond the first cascade small things are left out (anything whose own shape is
            // under about 3 m across: street furniture, people, wheels); in the last cascade
            // everything but the big casters
            const farOnly = n > 1 && i === n - 1;
            off.length = 0;
            // (in the first cascade only the tiniest single meshes are left out: handles,
            // badges, mirrors' glass, each a draw call for a shadow of a few texels)
            scene.traverseVisible((o) => {
                if (!o.castShadow || o.userData.shadowFar || o.userData.nhCulled) return;
                const g = o.geometry, r = g && g.boundingSphere ? g.boundingSphere.radius * Math.max(o.scale.x, o.scale.y, o.scale.z) : 0;
                const keep = i === 0 ? (o.isInstancedMesh || !g || r >= 0.3) : farOnly ? (!o.isInstancedMesh && r > 9) : (r >= 1.5 || !g);
                if (keep) return;
                o.castShadow = false; off.push(o);
            });
            one[0] = l;
            // instanced kinds: only the instances inside this cascade, big enough for it (render/instcull.js)
            const culled = this.culler ? this.culler.beginShadow(i, l, n) : false;
            orig.call(sm, one, scene, camera);
            this.drawn[i] = true;
            if (culled) this.culler.endShadow();
            for (const o of off) o.castShadow = true;
        }
        off.length = 0;
        if (others) { const rest = lights.filter((l) => !this.lights.includes(l)); orig.call(sm, rest, scene, camera); }
    }

    describe() {
        const out = [];
        for (let i = 0; i < 3; i++) {
            const s = this.lights[i].shadow;
            if (!this.drawn[i]) continue;
            const size = s.mapSize.x;
            out.push({ name: `shadow cascade ${i + 1}${i < this.active ? '' : ' (not in use)'}`, width: size, height: size, usedWidth: size, usedHeight: size, format: 'RGBA8 (packed depth) + depth 24', bytes: size * size * 8, metres: +(this.radius[i] * 2).toFixed(1), from: +this.splits[i].toFixed(1), to: +this.splits[i + 1].toFixed(1) });
        }
        return out;
    }
}
