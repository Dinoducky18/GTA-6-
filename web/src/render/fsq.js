// Full-screen passes: one triangle that covers the screen, the project's own GLSL ES 3.00
// shaders on it (RawShaderMaterial: three.js adds nothing but the version line), and
// render targets that are allocated once at their largest size and then used in part.
//
// Dynamic resolution without allocation: a Target has an allocated size and a used
// region (the bottom-left w x h texels). A pass draws into the used region (viewport and
// scissor) and reads its sources through `st`, a vec4 the shader multiplies and clamps
// its coordinates with:   texture(t, min(uv * st.xy, st.zw))
// so changing the resolution scale only changes numbers, never a texture.

import * as THREE from 'three';

export const FSQ_VERT = /* glsl */`
precision highp float;
in vec3 position;
out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export class Target {
    // opts: { type, format, depth (a DepthTexture is attached), samples, filter, mips }
    constructor(name, w, h, opts = {}) {
        this.name = name;
        this.opts = opts;
        w = Math.max(1, Math.floor(w)); h = Math.max(1, Math.floor(h));
        const o = {
            type: opts.type ?? THREE.HalfFloatType, format: opts.format ?? THREE.RGBAFormat,
            depthBuffer: !!(opts.depth || opts.depthBuffer), stencilBuffer: false, samples: opts.samples || 0,
            generateMipmaps: !!opts.mips,
            minFilter: opts.mips ? THREE.LinearMipmapLinearFilter : (opts.filter ?? THREE.LinearFilter),
            magFilter: opts.filter ?? THREE.LinearFilter,
        };
        if (opts.depth) {
            o.depthTexture = new THREE.DepthTexture(w, h);
            o.depthTexture.type = THREE.UnsignedIntType;
            o.depthTexture.minFilter = o.depthTexture.magFilter = THREE.NearestFilter;
        }
        this.rt = new THREE.WebGLRenderTarget(w, h, o);
        this.rt.texture.name = `nh.${name}`;
        this.rt.texture.colorSpace = THREE.NoColorSpace;
        this.rt.scissorTest = true;
        this.texture = this.rt.texture;
        this.depth = this.rt.depthTexture || null;
        this.width = w; this.height = h;
        this.w = w; this.h = h;
        this.st = new THREE.Vector4(1, 1, 1, 1);        // xy: used / allocated, zw: the last texel centre
        this.size = new THREE.Vector2(w, h);            // the used region in texels
        this.texel = new THREE.Vector2(1 / w, 1 / h);   // one texel in texture coordinates
        this.use(w, h);
    }

    // The part of the target that is drawn into and read from now on.
    use(w, h) {
        w = Math.max(1, Math.min(this.width, Math.round(w))); h = Math.max(1, Math.min(this.height, Math.round(h)));
        this.w = w; this.h = h;
        this.rt.viewport.set(0, 0, w, h);
        this.rt.scissor.set(0, 0, w, h);
        this.st.set(w / this.width, h / this.height, (w - 0.5) / this.width, (h - 0.5) / this.height);
        this.size.set(w, h);
    }

    // Bytes on the graphics card (colour, depth, multisample buffers).
    bytes() {
        const o = this.opts;
        const ch = o.format === THREE.RedFormat ? 1 : o.format === THREE.RGFormat ? 2 : 4;
        const per = (o.type ?? THREE.HalfFloatType) === THREE.UnsignedByteType ? ch : (o.type === THREE.FloatType ? ch * 4 : ch * 2);
        let b = this.width * this.height * per * (o.mips ? 4 / 3 : 1);
        const hasDepth = o.depth || o.depthBuffer;
        if (hasDepth) b += this.width * this.height * 4;
        if (o.samples) b += this.width * this.height * o.samples * (per + (hasDepth ? 4 : 0));
        return Math.round(b);
    }

    describe() {
        const o = this.opts;
        const fmt = `${o.format === THREE.RedFormat ? 'R' : o.format === THREE.RGFormat ? 'RG' : 'RGBA'}${(o.type ?? THREE.HalfFloatType) === THREE.UnsignedByteType ? '8' : o.type === THREE.FloatType ? '32F' : '16F'}`;
        return { name: this.name, width: this.width, height: this.height, usedWidth: this.w, usedHeight: this.h, format: fmt + (o.depth || o.depthBuffer ? ' + depth 24' : '') + (o.samples ? ` x${o.samples} MSAA` : '') + (o.mips ? ' + mips' : ''), bytes: this.bytes() };
    }

    dispose() {
        if (this.rt.depthTexture) this.rt.depthTexture.dispose();
        this.rt.dispose();
    }
}

export class FullScreen {
    constructor(renderer) {
        this.renderer = renderer;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
        this.geometry = g;
        this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        this.mesh = new THREE.Mesh(g, null);
        this.mesh.frustumCulled = false;
        this.mesh.matrixAutoUpdate = false;
        this.scene = new THREE.Scene();
        this.scene.matrixWorldAutoUpdate = false;
        this.scene.add(this.mesh);
        this.materials = [];
    }

    // A pass material from a fragment shader (GLSL ES 3.00, its output is `out vec4 o`).
    material(name, fragment, uniforms, opts = {}) {
        const m = new THREE.RawShaderMaterial({
            name: `nh.${name}`, glslVersion: THREE.GLSL3, vertexShader: FSQ_VERT, fragmentShader: `precision highp float;\nprecision highp int;\nin vec2 vUv;\nout vec4 o;\n${fragment}`,
            uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...opts,
        });
        this.materials.push(m);
        return m;
    }

    // Draws the material over the used region of the target (null: the screen).
    draw(material, target) {
        const r = this.renderer;
        this.mesh.material = material;
        r.setRenderTarget(target ? target.rt : null);
        r.render(this.scene, this.camera);
    }

    dispose() {
        for (const m of this.materials) m.dispose();
        this.geometry.dispose();
    }
}
