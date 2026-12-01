// (round 19) Texture filtering at a slant (anisotropic filtering) by quality level, up to 16x where the graphics chip
// offers it (Settings, Picture, Texture filtering: By quality, or 1x to 16x).
//
// Roads, pavements and walls seen at a glancing angle blur into a smear with plain mipmapping; anisotropic filtering
// takes more samples along the slant and keeps them sharp. The textures' own loaders (assets/, world/textures.js) set
// a modest amount when they make each texture; this raises (or lowers) it afterwards for every texture the scene's
// materials use, straight on the graphics chip's sampler state (no texture is uploaded again: the large array
// textures keep no copy in memory to upload from). three.js's own record of the setting is kept in step, so a
// texture that three.js does upload again later gets the same amount. Run once after loading, after a change of
// level, and every few seconds over what was streamed in since (a short walk over the scene).

const KEYS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'bumpMap', 'alphaMap'];

export class Anisotropy {
    constructor(renderer) {
        this.renderer = renderer;
        const gl = renderer.getContext();
        this.ext = gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic') || gl.getExtension('MOZ_EXT_texture_filter_anisotropic');
        this.maxChip = this.ext ? gl.getParameter(this.ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 1;
        this.level = 0;                  // 0: leave every texture as its loader made it
        this.done = new WeakMap();       // texture -> the amount set
        this.count = 0;
    }

    set(level) {
        const l = Math.max(0, Math.min(this.maxChip, level | 0));
        if (l === this.level) return false;
        this.level = l;
        this.done = new WeakMap();
        return true;
    }

    // Every texture the scene's materials use (uniforms included: the world's array textures)
    apply(scene) {
        if (!this.ext || this.level < 1) return 0;
        const seen = new Set();
        scene.traverse((o) => {
            const m = o.material;
            if (!m) return;
            for (const mm of Array.isArray(m) ? m : [m]) {
                for (const k of KEYS) if (mm[k] && mm[k].isTexture) seen.add(mm[k]);
                const u = mm.uniforms || (mm.userData && mm.userData.pbr);
                if (u) for (const k in u) { const v = u[k] && u[k].value; if (v && v.isTexture) seen.add(v); }
            }
        });
        let n = 0;
        for (const t of seen) if (this.one(t)) n++;
        this.count += n;
        return n;
    }

    one(tex) {
        if (this.done.get(tex) === this.level) return false;
        // only mipmapped textures sampled with a mipmap filter gain anything (render targets, data tables: no)
        if (tex.isRenderTargetTexture || tex.isData3DTexture || tex.minFilter === 1003 || tex.minFilter === 1006) { this.done.set(tex, this.level); return false; }
        const p = this.renderer.properties.get(tex);
        const glt = p && p.__webglTexture;
        if (!glt) return false;              // (not on the graphics chip yet: the next walk finds it)
        const gl = this.renderer.getContext();
        const target = tex.isDataArrayTexture || tex.isCompressedArrayTexture ? gl.TEXTURE_2D_ARRAY : tex.isCubeTexture ? gl.TEXTURE_CUBE_MAP : gl.TEXTURE_2D;
        const a = Math.min(this.level, this.maxChip);
        this.renderer.state.bindTexture(target, glt);
        gl.texParameterf(target, this.ext.TEXTURE_MAX_ANISOTROPY_EXT, a);
        tex.anisotropy = a;
        p.__currentAnisotropy = a;
        this.done.set(tex, this.level);
        return true;
    }
}
