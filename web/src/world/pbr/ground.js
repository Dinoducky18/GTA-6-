// Road markings for the photographic ground material (world/pbr/roadmat.js): lane
// lines, parking bays, zebras, stop lines and runway paint on a clear background, with
// the dark of the wheel tracks, the oil line of each lane and the dirt of the gutters.
// The material lays them over real asphalt and wears them where the surface is rough.

import * as THREE from 'three';
import { RL, RL_LAYERS } from '../textures.js';
import { Rng } from '../../core/rng.js';
import { noteTexture } from '../../assets/textures.js';

// Road markings only (transparent elsewhere), premultiplied, one layer per road layer.
export function makeMarkArray(size, renderer) {
    const S = size, k = S / 512;
    const data = new Uint8Array(S * S * 4 * RL_LAYERS);
    const rng = new Rng(778);
    const white = 'rgba(232,232,224,0.95)', yellow = 'rgba(236,184,40,0.96)';
    for (let l = 0; l < RL_LAYERS; l++) {
        const c = document.createElement('canvas');
        c.width = S; c.height = S;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.clearRect(0, 0, S, S);
        const across = (m, width) => (m / width) * S;
        const along = (m) => (m / 12) * S;
        if (l <= RL.RURAL || l === RL.HIGHWAY) {
            const cls = l === RL.HIGHWAY ? { w: 17, lanes: 2, laneW: 3.6, park: 0 } : [{ w: 18.4, lanes: 2, laneW: 3.4, park: 2.4 }, { w: 11.6, lanes: 1, laneW: 3.4, park: 2.4 }, { w: 6, lanes: 1, laneW: 3.0, park: 0 }, { w: 8, lanes: 1, laneW: 3.5, park: 0 }][l];
            // tyres polish and darken the wheel tracks
            for (let s = -cls.lanes; s < cls.lanes; s++) {
                const lc = cls.w / 2 + (s + 0.5) * cls.laneW;
                for (const o of [-0.8, 0.8]) {
                    const x = across(lc + o, cls.w);
                    const g = ctx.createLinearGradient(x - 14 * k, 0, x + 14 * k, 0);
                    g.addColorStop(0, 'rgba(12,12,14,0)'); g.addColorStop(0.5, 'rgba(12,12,14,0.26)'); g.addColorStop(1, 'rgba(12,12,14,0)');
                    ctx.fillStyle = g; ctx.fillRect(x - 14 * k, 0, 28 * k, S);
                }
            }
            // an oil line down the middle of each lane
            for (let s = -cls.lanes; s < cls.lanes; s++) {
                const x = across(cls.w / 2 + (s + 0.5) * cls.laneW, cls.w);
                const g = ctx.createLinearGradient(x - 8 * k, 0, x + 8 * k, 0);
                g.addColorStop(0, 'rgba(6,6,8,0)'); g.addColorStop(0.5, 'rgba(6,6,8,0.16)'); g.addColorStop(1, 'rgba(6,6,8,0)');
                ctx.fillStyle = g; ctx.fillRect(x - 8 * k, 0, 16 * k, S);
            }
            const cxp = S / 2;
            if (l === RL.LANE) {
                ctx.fillStyle = white;
                for (let v = 0; v < S; v += along(6)) ctx.fillRect(cxp - 3 * k, v, 6 * k, along(2.5));
            } else {
                ctx.fillStyle = yellow;
                ctx.fillRect(cxp - 9 * k, 0, 5 * k, S); ctx.fillRect(cxp + 4 * k, 0, 5 * k, S);
            }
            if (cls.lanes === 2) {
                ctx.fillStyle = white;
                for (const sgn of [-1, 1]) {
                    const x = across(cls.w / 2 + sgn * cls.laneW, cls.w);
                    for (let v = 0; v < S; v += along(12)) ctx.fillRect(x - 3 * k, v, 6 * k, along(3));
                }
            }
            ctx.fillStyle = white;
            const edge = cls.w / 2 - cls.lanes * cls.laneW;
            if (l === RL.RURAL) {
                ctx.fillRect(across(0.35, cls.w), 0, 5 * k, S); ctx.fillRect(across(cls.w - 0.35, cls.w) - 5 * k, 0, 5 * k, S);
            } else if (l === RL.HIGHWAY) {
                // a solid line between the lanes and the hard shoulder
                ctx.fillRect(across(edge, cls.w) - 3 * k, 0, 6 * k, S); ctx.fillRect(across(cls.w - edge, cls.w) - 3 * k, 0, 6 * k, S);
            } else if (cls.park > 0) {
                ctx.fillRect(across(edge, cls.w) - 2 * k, 0, 4 * k, S); ctx.fillRect(across(cls.w - edge, cls.w) - 2 * k, 0, 4 * k, S);
                for (let v = 0; v < S; v += along(6.4)) { ctx.fillRect(0, v, across(edge, cls.w), 3 * k); ctx.fillRect(across(cls.w - edge, cls.w), v, across(edge, cls.w), 3 * k); }
            }
            // dirt gathers in the gutters
            for (const [x0, x1] of [[0, 14 * k], [S, S - 14 * k]]) {
                const g = ctx.createLinearGradient(x0, 0, x1, 0);
                g.addColorStop(0, 'rgba(18,16,12,0.5)'); g.addColorStop(1, 'rgba(18,16,12,0)');
                ctx.fillStyle = g; ctx.fillRect(Math.min(x0, x1), 0, 14 * k, S);
            }
        } else if (l === RL.DIRT) {
            // wheel ruts worn into the track, grass creeping in at the edges
            for (const u of [0.3, 0.7]) {
                const g = ctx.createLinearGradient((u - 0.1) * S, 0, (u + 0.1) * S, 0);
                g.addColorStop(0, 'rgba(40,30,18,0)'); g.addColorStop(0.5, 'rgba(40,30,18,0.42)'); g.addColorStop(1, 'rgba(40,30,18,0)');
                ctx.fillStyle = g; ctx.fillRect((u - 0.1) * S, 0, 0.2 * S, S);
            }
            for (const [x0, x1] of [[0, 0.12 * S], [S, 0.88 * S]]) {
                const g = ctx.createLinearGradient(x0, 0, x1, 0);
                g.addColorStop(0, 'rgba(70,96,44,0.9)'); g.addColorStop(1, 'rgba(70,96,44,0)');
                ctx.fillStyle = g; ctx.fillRect(Math.min(x0, x1), 0, 0.12 * S, S);
            }
        } else if (l === RL.PARKING) {
            ctx.fillStyle = white;
            for (let x = 0; x < S; x += S / 4) ctx.fillRect(x, 0, 4 * k, S * 0.42);
            for (let x = 0; x < S; x += S / 4) ctx.fillRect(x, S * 0.58, 4 * k, S * 0.42);
        } else if (l === RL.CROSS) {
            ctx.fillStyle = white;
            for (let x = 0; x < S; x += S / 8) ctx.fillRect(x + S / 32, S * 0.08, S / 16, S * 0.62);
            ctx.fillRect(0, S * 0.82, S, S * 0.07);
        } else if (l === RL.RUNWAY) {
            ctx.fillStyle = white;
            ctx.fillRect(S / 2 - 4 * k, 0, 8 * k, S * 0.5);
            ctx.fillRect(across(1.5, 46), 0, 6 * k, S); ctx.fillRect(across(44.5, 46) - 6 * k, 0, 6 * k, S);
            // rubber where the wheels touch down
            ctx.fillStyle = 'rgba(8,8,8,0.3)';
            for (let i = 0; i < 40; i++) ctx.fillRect(rng.float(S * 0.34, S * 0.66), rng.float(0, S), rng.float(3, 7) * k, rng.float(30, 110) * k);
        }
        const d = ctx.getImageData(0, 0, S, S).data;
        const o = l * S * S * 4;
        for (let i = 0; i < d.length; i += 4) {
            const a = d[i + 3] / 255;
            data[o + i] = d[i] * a; data[o + i + 1] = d[i + 1] * a; data[o + i + 2] = d[i + 2] * a; data[o + i + 3] = d[i + 3];
        }
    }
    const tex = new THREE.DataArrayTexture(data, S, S, RL_LAYERS);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    tex.needsUpdate = true;
    tex.onUpdate = () => { tex.image.data = null; };
    noteTexture(S, S, RL_LAYERS);
    return tex;
}

