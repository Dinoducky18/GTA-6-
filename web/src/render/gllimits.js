// What the graphics chip allows, and what the game does when a shader is refused.
//
// Round 21. On Windows the browser draws through Direct3D 11, where the pixel stage of a shader may read 16 textures;
// the software renderer the tests run on allows 32. The ground, the roads and the buildings' walls had grown to 21, 20
// and 18 in the HD edition (18 and 17 for the ground and the roads in the full edition), so on every Windows PC their
// shaders failed to link and they were simply not drawn (bare land, roofs with no walls under them) while every test
// passed. The fix is in the materials (one map for the three shadow cascades, render/csm.js; one array for the noise,
// the detail masks and the detail normals, world/pbr/inject.js; one array for the ground's three blend maps,
// world/pbr/terrain.js; one texture for the snow map and the burn map, world/weather/cover.js). Here:
//   D3D11            the limits the game is written for; web/test/gl_limits.mjs holds every shader to them on any machine
//   installGlLimits  reads this chip's limits, and makes a refused shader visible: the reason on the console and, once,
//                    a line on the screen, instead of a part of the world quietly missing

export const D3D11 = { fragment: 16, vertex: 16, combined: 32, varyings: 30, fragmentUniforms: 1024, vertexUniforms: 4096 };
export const GL_LIMITS = { fragment: 16, vertex: 16, combined: 32, renderer: '', failed: [] };

export function installGlLimits(renderer) {
    const gl = renderer.getContext();
    GL_LIMITS.fragment = gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS);
    GL_LIMITS.vertex = gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS);
    GL_LIMITS.combined = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS);
    try { const ext = gl.getExtension('WEBGL_debug_renderer_info'); GL_LIMITS.renderer = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || ''); } catch (e) { /* not told */ }
    // (three.js warns when a texture goes to a unit numbered past the pixel stage's count. What bounds a unit's number
    // is the count of all stages together; the pixel stage's count bounds how many a shader reads, which is what
    // web/test/gl_limits.mjs holds. The cascades' one shadow map is bound to three units, render/csm.js)
    renderer.capabilities.maxTextures = GL_LIMITS.combined;
    let told = false;
    renderer.debug.onShaderError = (g, program, vs, fs) => {
        const part = (sh, name) => { const l = (g.getShaderInfoLog(sh) || '').trim(); return l ? `${name}: ${l.split('\n')[0]}` : ''; };
        const log = [(g.getProgramInfoLog(program) || '').trim().split('\n')[0], part(vs, 'vertex'), part(fs, 'fragment')].filter(Boolean).join(' | ') || 'no reason given';
        if (GL_LIMITS.failed.length < 40) GL_LIMITS.failed.push(log);
        // (round 22: this line goes through boot.js's log of warnings and errors, so the support report carries it; where the
        // console was replaced by something else the line is put there directly)
        const line = `A shader was refused by the graphics chip (${GL_LIMITS.renderer || 'unknown'}): ${log}`;
        const L = typeof window !== 'undefined' ? window.__NH_LOG : null, before = L ? L.total : 0;
        console.error(line);
        if (L && L.total === before) L.add('error', line);
        if (told) return;
        told = true;
        // (a few seconds on: the title screen or the game is up by then)
        setTimeout(() => {
            try {
                const g2 = window.__NH;
                if (g2 && g2.ui && g2.ui.message) g2.ui.message(`Part of the picture cannot be drawn on this graphics chip. Please send a screenshot of this line: ${log.slice(0, 160)}`, 30);
            } catch (e) { /* only a message */ }
        }, 4000);
    };
    if (typeof window !== 'undefined') window.__NH_GL = GL_LIMITS;
    return GL_LIMITS;
}
