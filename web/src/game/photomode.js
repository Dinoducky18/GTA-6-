// Photo mode (round 12): the game stops, the camera is free, the picture is dressed and
// saved as a PNG (and, if wanted, posted to the phone's Instagram).
//
// In: F2 in play, or the phone's "Photo Mode" app. Out: F2, Esc, or the panel's Exit.
// While it is on, game.state is 'photo': the world is not updated (dt 0: cars, people,
// rain, the clock all stand still), the HUD is hidden, the sound is muted, and the frame
// is drawn every frame from this module's camera, then dressed by one full-screen pass of
// its own (afterDraw): depth of field from the scene's depth, exposure, a look (filter),
// vignette, grain, letterbox and frame. That pass and its one shader exist only in photo
// mode (compiled the first time photo mode opens, never in play).
//
// Keyboard and mouse
//   W A S D move, E / Space up, Q / Ctrl down, Shift faster, Alt slower
//   drag with the mouse (left button) or the arrow keys: look round; Z / C roll, R level
//   mouse wheel or + / -: zoom (field of view 10..100 degrees)
//   Enter: take the picture (PNG download), H: hide the panel, F2 / Esc: back to the game
// The camera stays within RANGE metres of the player and above the ground.
//
// For a controller (another piece adds it): call every frame while photo mode is on
//   game.photo.control({ moveX, moveY, up, lookX, lookY, roll, zoom })   (each -1..1, a frame's worth)
// and the actions game.photo.shutter(), game.photo.toggle(), game.photo.exit(),
// game.photo.cycle('look' | 'frame', +1 | -1), game.photo.panelHidden = true / false.
// game.photo.on tells whether it is open. Nothing here reads the gamepad itself.

import * as THREE from 'three';

import { keyLine } from '../ui/padui.js';
export const RANGE = 40;                 // metres from the player the camera may go
export const LOOKS = [
    // name, warm/cool gain (rgb), saturation, contrast, lift (blacks), split tone: shadows rgb, highlights rgb, mono
    { name: 'Natural', gain: [1, 1, 1], sat: 1, con: 1, lift: 0, sh: [0, 0, 0], hi: [0, 0, 0], mono: 0 },
    { name: 'Golden Hour', gain: [1.06, 1.0, 0.88], sat: 1.05, con: 1.05, lift: 0.03, sh: [0.03, 0.0, -0.02], hi: [0.04, 0.02, -0.03], mono: 0 },
    { name: 'Neon Noir', gain: [0.96, 0.98, 1.06], sat: 0.92, con: 1.28, lift: 0.0, sh: [-0.04, 0.02, 0.06], hi: [0.06, -0.02, 0.05], mono: 0 },
    { name: 'Faded Print', gain: [1.02, 1.03, 0.98], sat: 0.78, con: 0.86, lift: 0.08, sh: [0.0, 0.02, 0.03], hi: [0.03, 0.02, -0.01], mono: 0 },
    { name: 'Silver', gain: [1, 1, 1], sat: 0, con: 1.22, lift: 0.02, sh: [0, 0, 0], hi: [0, 0, 0], mono: 1 },
    { name: 'Pastel Coast', gain: [1.04, 1.0, 1.04], sat: 0.85, con: 0.9, lift: 0.06, sh: [0.03, -0.01, 0.05], hi: [0.05, 0.02, 0.0], mono: 0 },
];
export const FRAMES = [
    { name: 'None', aspect: 0, border: 0 },
    { name: 'Cinema 2.39:1', aspect: 2.39, border: 0 },
    { name: 'Wide 1.85:1', aspect: 1.85, border: 0 },
    { name: 'Classic 4:3', aspect: 4 / 3, border: 0 },
    { name: 'Square', aspect: 1, border: 0 },
    { name: 'Instant print', aspect: 1, border: 1 },
    { name: 'Film border', aspect: 1.5, border: 2 },
];
const WEATHER = ['clear', 'cloudy', 'rain', 'storm', 'fog'];

const VERT = /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = /* glsl */`
    uniform sampler2D tColor; uniform sampler2D tDepth; uniform vec2 uDepthSt; uniform float uHasDepth;
    uniform vec2 uRes; uniform float uNear; uniform float uFar;
    uniform float uFocus; uniform float uAuto; uniform float uBlur;
    uniform float uExposure; uniform vec3 uGain; uniform float uSat; uniform float uCon; uniform float uLift; uniform vec3 uSh; uniform vec3 uHi; uniform float uMono;
    uniform float uVig; uniform float uGrain; uniform float uTime; uniform float uAspect; uniform float uBorder;
    varying vec2 vUv;
    float lin(float d) { float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
    float depthAt(vec2 uv) { return lin(texture2D(tDepth, uv * uDepthSt).r); }
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
        vec2 uv = vUv;
        vec3 c = texture2D(tColor, uv).rgb;
        // ---- depth of field: a gather over a golden-angle disc, each tap weighed by its own blur
        if (uHasDepth > 0.5 && uBlur > 0.001) {
            float f = uAuto > 0.5 ? depthAt(vec2(0.5)) : uFocus;
            float z = depthAt(uv);
            float maxR = 18.0 * uBlur;
            float coc = clamp(abs(1.0 / max(f, 0.3) - 1.0 / z) * max(f, 0.3), 0.0, 1.0) * maxR;
            if (coc > 0.6) {
                vec3 acc = c; float wsum = 1.0;
                for (int i = 1; i < 32; i++) {
                    float r = sqrt(float(i) / 31.0) * coc;
                    float a = float(i) * 2.39996;
                    vec2 o = vec2(cos(a), sin(a)) * r / uRes;
                    vec2 su = clamp(uv + o, vec2(0.001), vec2(0.999));
                    float zs = depthAt(su);
                    float cs = clamp(abs(1.0 / max(f, 0.3) - 1.0 / zs) * max(f, 0.3), 0.0, 1.0) * maxR;
                    // a sharp thing in front does not smear over what is behind it; a blurred one does
                    float w = zs < z - 0.5 ? smoothstep(r - 1.0, r + 1.0, cs) : 1.0;
                    acc += texture2D(tColor, su).rgb * w; wsum += w;
                }
                c = acc / wsum;
            }
        }
        // ---- exposure and the look (in linear light)
        vec3 l = pow(max(c, 0.0), vec3(2.2)) * exp2(uExposure);
        l *= uGain;
        float y = dot(l, vec3(0.2126, 0.7152, 0.0722));
        l = mix(vec3(y), l, uSat);
        l += uSh * (1.0 - smoothstep(0.0, 0.35, y)) + uHi * smoothstep(0.35, 1.0, y);
        c = pow(max(l, 0.0), vec3(1.0 / 2.2));
        c = (c - 0.5) * uCon + 0.5;
        c = uLift + c * (1.0 - uLift);
        if (uMono > 0.5) c = vec3(dot(c, vec3(0.3, 0.59, 0.11)));
        // ---- vignette and grain
        vec2 q = uv - 0.5;
        c *= 1.0 - uVig * smoothstep(0.25, 0.85, length(q * vec2(uRes.x / uRes.y, 1.0)) * 0.9);
        c += (hash(uv * uRes + uTime) - 0.5) * uGrain * 0.12;
        c = clamp(c, 0.0, 1.0);
        // ---- frame: letterbox / pillarbox to the aspect, then a border
        vec2 px = uv * uRes;
        if (uAspect > 0.0) {
            float ra = uRes.x / uRes.y;
            vec2 sz = ra > uAspect ? vec2(uRes.y * uAspect, uRes.y) : vec2(uRes.x, uRes.x / uAspect);
            vec2 lo = (uRes - sz) * 0.5;
            if (uBorder > 0.5) {
                // an instant print (white, deeper at the foot) or a film border (black, round corners): inside the box
                float m = uBorder < 1.5 ? 0.06 * sz.y : 0.035 * sz.y;
                vec2 a = lo + vec2(m, uBorder < 1.5 ? m * 3.2 : m), b = lo + sz - vec2(m);
                vec2 d = max(a - px, px - b);
                float inside = step(max(d.x, d.y), 0.0);
                if (uBorder > 1.5) { vec2 cc = clamp(px, a + 8.0, b - 8.0); inside *= step(length(px - cc), 8.0); }
                vec3 bc = uBorder < 1.5 ? vec3(0.95, 0.94, 0.9) : vec3(0.03);
                if (inside < 0.5) c = bc;
            }
            if (px.x < lo.x || px.y < lo.y || px.x > lo.x + sz.x || px.y > lo.y + sz.y) c = vec3(0.0);
        }
        gl_FragColor = vec4(c, 1.0);
    }`;

export class PhotoMode {
    constructor(game) {
        this.game = game;
        this.on = false;
        this.panelHidden = false;
        this.opts = { look: 0, frame: 0, exposure: 0, blur: 0, focus: 10, auto: true, vignette: 0.25, grain: 0, fov: 0, hud: false };
        this.pos = new THREE.Vector3(); this.yaw = 0; this.pitch = 0; this.roll = 0; this.fov = 60;
        this.pad = null;               // a controller's frame of input (control())
        this.saved = null;             // what to put back on the way out
        this.shots = 0;
        this.stats = { entered: 0, frames: 0, passMs: 0, lastPng: 0 };
        this.lastPhoto = null;
        this.pass = null;
        window.addEventListener('keydown', (e) => {
            if (e.repeat) return;
            if (e.code === 'F2') { e.preventDefault(); this.wantToggle = true; }
            else if (this.on && (e.code === 'Enter' || e.code === 'NumpadEnter')) this.wantShot = true;
        });
    }

    // ---------------------------------------------------------------- in and out
    refusal() {
        const g = this.game;
        if (g.state !== 'playing') return 'Photo mode is only available in play';
        if (g.player && (g.player.dead || g.player.health <= 0)) return 'Not now';
        if (g.slowmo && g.slowmo.on) return null;
        return null;
    }
    toggle() { if (this.on) this.exit(); else this.enter(); }
    enter(from = 'key') {
        const g = this.game, why = this.refusal();
        if (why) { if (g.ui && g.ui.message) g.ui.message(why, 2.5); return false; }
        if (g.phone && g.phone.isOpen) g.phone.hide();
        if (g.weapons && g.weapons.wheel) g.weapons.wheel.hide(false);
        const cam = g.camera;
        const e = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ');
        this.saved = { hour: g.hour, weather: g.world.weather.applied, setting: g.world.weather.setting, fov: cam.fov, up: cam.up.clone(), wantLock: g.input.wantLock, hud: true };
        this.pos.copy(cam.position);
        // (three.js cameras look down -z: yaw 0 looks at -z; this module's yaw is the debug camera's: 0 looks at +z)
        this.yaw = e.y + Math.PI; this.pitch = e.x; this.roll = 0; this.fov = cam.fov;
        this.opts.fov = cam.fov;
        this.changedWorld = false;
        this.on = true; this.from = from;
        g.state = 'photo';
        g.ui.showHud(false);
        g.input.clearButtons();
        g.input.releaseLock();
        g.input.wantLock = false;            // the mouse is for the panel; dragging on the picture looks round
        if (g.audio && g.audio.setMuted) g.audio.setMuted(true);
        this.stats.entered++;
        this.showPanel();
        return true;
    }
    exit() {
        const g = this.game;
        if (!this.on) return;
        this.on = false;
        const cam = g.camera, s = this.saved || {};
        cam.fov = s.fov || cam.fov; cam.up.copy(s.up || new THREE.Vector3(0, 1, 0)); cam.updateProjectionMatrix();
        // time and weather are a preview: what the game had is put back
        if (this.changedWorld) {
            g.hour = s.hour;
            try { const w = g.world.weather; w.setting = s.setting ?? w.setting; w.set(s.weather || 'auto', true); } catch (e) { /* the weather keeps what it has */ }
        }
        g.input.wantLock = s.wantLock !== false;
        g.state = 'playing';
        g.ui.showHud(true);
        if (this.panel) this.panel.classList.add('hidden');
        g.input.clearButtons();
        g.input.edges.clear();
        g.input.capture();
        if (g.audio && g.audio.setMuted) g.audio.setMuted(false);
        this.pad = null;
    }

    // A controller's input for this frame (see the top of the file).
    control(o) { this.pad = o || null; }
    cycle(which, d = 1) {
        if (which === 'look') this.opts.look = (this.opts.look + d + LOOKS.length) % LOOKS.length;
        else if (which === 'frame') this.opts.frame = (this.opts.frame + d + FRAMES.length) % FRAMES.length;
        this.syncPanel();
    }

    // ---------------------------------------------------------------- every frame (game.js run)
    // Called every frame whatever the state; returns true while photo mode has the frame.
    frame(dt, input) {
        if (this.wantToggle) {
            this.wantToggle = false;
            if (this.on) this.exit(); else if (this.game.state === 'playing') this.enter('key');
        }
        if (!this.on) return false;
        if (this.game.state !== 'photo') { this.on = false; if (this.panel) this.panel.classList.add('hidden'); return false; }
        this.update(Math.min(0.1, dt), input);
        return true;
    }
    update(dt, input) {
        const g = this.game, k = (c) => (input.keys.has(c) ? 1 : 0), P = this.pad || {};
        if (input.consume('pause')) { this.exit(); return; }
        input.consume('enter');                       // (F is 'enter' too: only the Enter key itself takes the picture)
        if (this.wantShot) { this.wantShot = false; this.shutter(); }
        if (k('KeyH') && !this._h) this.togglePanel();
        this._h = k('KeyH');
        const fast = k('ShiftLeft') || k('ShiftRight') ? 3 : k('AltLeft') ? 0.3 : 1;
        // look: the mouse dragged on the picture, the arrows, the controller
        const sens = 0.0028 * (this.fov / 60);
        this.yaw -= (input.state.lookX || 0) * 0.9 * sens * 60 + ((k('ArrowRight') - k('ArrowLeft')) * 1.2 + (P.lookX || 0) * 1.6) * dt * (this.fov / 60);
        this.pitch -= (input.state.lookY || 0) * 0.9 * sens * 60 * (input.invertY ? -1 : 1) - ((k('ArrowUp') - k('ArrowDown')) * 1.0 + (P.lookY || 0) * 1.4) * dt * (this.fov / 60);
        this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch));
        this.roll += ((k('KeyC') - k('KeyZ')) * 0.8 + (P.roll || 0)) * dt;
        if (k('KeyR')) this.roll = 0;
        this.roll = Math.max(-0.8, Math.min(0.8, this.roll));
        // zoom
        let z = (k('Equal') || k('NumpadAdd') ? -1 : 0) + (k('Minus') || k('NumpadSubtract') ? 1 : 0) + (P.zoom || 0);
        while (input.consume('weaponNext')) z += 3;
        while (input.consume('weaponPrev')) z -= 3;
        if (z) { this.fov = Math.max(10, Math.min(100, this.fov * Math.pow(1.02, z * (dt * 60 > 2 ? 2 : 1)))); this.opts.fov = this.fov; this.syncPanel(['fov']); }
        // move, relative to the view
        const sp = 6 * fast * dt, fw = k('KeyW') - k('KeyS') + (P.moveY || 0), st = k('KeyD') - k('KeyA') + (P.moveX || 0);
        const up = k('KeyE') + k('Space') - k('KeyQ') - k('ControlLeft') + (P.up || 0);
        const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
        this.pos.x += (sy * fw - cy * st) * sp; this.pos.z += (cy * fw + sy * st) * sp; this.pos.y += up * sp;
        this.clampPos();
        this.apply(g.camera);
        this.pad = null;
    }
    // within RANGE of the player and above the ground
    clampPos() {
        const g = this.game, pp = g.playerPos ? g.playerPos() : null;
        if (pp) {
            const dx = this.pos.x - pp.x, dy = this.pos.y - (pp.y || 0), dz = this.pos.z - pp.z, d = Math.hypot(dx, dy, dz);
            if (d > RANGE) { const s = RANGE / d; this.pos.set(pp.x + dx * s, (pp.y || 0) + dy * s, pp.z + dz * s); }
        }
        try { const gy = g.world.groundAt(this.pos.x, this.pos.z); if (this.pos.y < gy + 0.25) this.pos.y = gy + 0.25; } catch (e) { /* no ground here */ }
    }
    apply(cam) {
        cam.position.copy(this.pos);
        const d = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
        // roll: the up vector turned round the view direction
        const up = new THREE.Vector3(0, 1, 0).applyAxisAngle(d, -this.roll);
        cam.up.copy(up);
        cam.lookAt(this.pos.x + d.x, this.pos.y + d.y, this.pos.z + d.z);
        if (Math.abs(cam.fov - this.fov) > 1e-3) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    }

    // ---------------------------------------------------------------- the pass (after the frame is drawn)
    makePass() {
        const r = this.game.renderer;
        const mat = new THREE.ShaderMaterial({
            vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false,
            uniforms: {
                tColor: { value: null }, tDepth: { value: null }, uDepthSt: { value: new THREE.Vector2(1, 1) }, uHasDepth: { value: 0 },
                uRes: { value: new THREE.Vector2(1, 1) }, uNear: { value: 0.1 }, uFar: { value: 1000 },
                uFocus: { value: 10 }, uAuto: { value: 1 }, uBlur: { value: 0 },
                uExposure: { value: 0 }, uGain: { value: new THREE.Vector3(1, 1, 1) }, uSat: { value: 1 }, uCon: { value: 1 }, uLift: { value: 0 }, uSh: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3() }, uMono: { value: 0 },
                uVig: { value: 0 }, uGrain: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 0 }, uBorder: { value: 0 },
            },
        });
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
        mesh.frustumCulled = false;
        const scene = new THREE.Scene(); scene.add(mesh);
        this.pass = { mat, scene, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), tex: null, size: new THREE.Vector2(), r };
    }
    // Is anything to be done to the frame? (Nothing: the game's own picture, no pass.)
    plain() { const o = this.opts; return o.look === 0 && o.frame === 0 && Math.abs(o.exposure) < 1e-3 && o.blur < 1e-3 && o.vignette < 1e-3 && o.grain < 1e-3; }
    afterDraw() {
        if (!this.on) return;
        this.stats.frames++;
        if (this.plain()) return;
        const t0 = performance.now();
        const g = this.game, r = g.renderer;
        if (!this.pass) this.makePass();
        const P = this.pass, u = P.mat.uniforms, sz = r.getDrawingBufferSize(P.size);
        if (!P.tex || P.tex.image.width !== sz.x || P.tex.image.height !== sz.y) {
            if (P.tex) P.tex.dispose();
            P.tex = new THREE.FramebufferTexture(sz.x, sz.y);
            P.tex.colorSpace = THREE.NoColorSpace;
            P.tex.minFilter = P.tex.magFilter = THREE.LinearFilter;
        }
        r.setRenderTarget(null);
        r.copyFramebufferToTexture(P.tex, _origin);
        const pl = g.post && g.post.pipeline, S = pl && pl.scene;
        u.tColor.value = P.tex;
        u.uHasDepth.value = S && S.depth ? 1 : 0;
        if (S && S.depth) { u.tDepth.value = S.depth; u.uDepthSt.value.set(S.st.x, S.st.y); } else u.tDepth.value = P.tex;
        u.uRes.value.set(sz.x, sz.y);
        u.uNear.value = g.camera.near; u.uFar.value = g.camera.far;
        const o = this.opts, L = LOOKS[o.look] || LOOKS[0], F = FRAMES[o.frame] || FRAMES[0];
        u.uFocus.value = o.focus; u.uAuto.value = o.auto ? 1 : 0; u.uBlur.value = o.blur;
        u.uExposure.value = o.exposure; u.uGain.value.set(...L.gain); u.uSat.value = L.sat; u.uCon.value = L.con; u.uLift.value = L.lift; u.uSh.value.set(...L.sh); u.uHi.value.set(...L.hi); u.uMono.value = L.mono;
        u.uVig.value = o.vignette; u.uGrain.value = o.grain + (L.mono ? 0.25 : 0); u.uTime.value = (u.uTime.value + 1.37) % 100;
        u.uAspect.value = F.aspect; u.uBorder.value = F.border;
        const ac = r.autoClear; r.autoClear = false;
        r.render(P.scene, P.cam);
        r.autoClear = ac;
        this.stats.passMs = this.stats.passMs * 0.9 + (performance.now() - t0) * 0.1;
    }

    // ---------------------------------------------------------------- the picture
    // Draws the frame once more (the canvas keeps nothing between frames) with the pass,
    // and returns it as a canvas the size of the picture. Then: a PNG download, and a copy
    // in the phone's gallery.
    capture() {
        const g = this.game, cv = g.canvas || g.renderer.domElement;
        if (g.post && !g.post.failed) g.post.render(g.scene, g.camera, g.world.sky.night); else g.renderer.render(g.scene, g.camera);
        this.afterDraw();
        // cut to the frame's aspect (no black bars in the file)
        const F = FRAMES[this.opts.frame] || FRAMES[0];
        let sw = cv.width, sh = cv.height;
        if (F.aspect) { if (sw / sh > F.aspect) sw = Math.round(sh * F.aspect); else sh = Math.round(sw / F.aspect); }
        const c = document.createElement('canvas'); c.width = sw; c.height = sh;
        c.getContext('2d').drawImage(cv, (cv.width - sw) / 2, (cv.height - sh) / 2, sw, sh, 0, 0, sw, sh);
        return c;
    }
    shutter(opts = {}) {
        const g = this.game;
        let c;
        try { c = this.capture(); } catch (e) { console.warn('photo mode', e); g.ui.message('The picture could not be taken', 2.5); return null; }
        this.shots++;
        const name = `SBS-photo-${new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19)}.png`;
        const url = c.toDataURL('image/png');
        this.stats.lastPng = url.length;
        if (opts.download !== false) {
            try { const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); } catch (e) { /* the browser refused the download */ }
        }
        // a copy in the phone's gallery (the Photos app can then share or download it again)
        const ph = g.phone;
        const small = (w, q) => { const s = document.createElement('canvas'); s.width = w; s.height = Math.max(1, Math.round(w * c.height / c.width)); s.getContext('2d').drawImage(c, 0, 0, s.width, s.height); return s.toDataURL('image/jpeg', q); };
        this.lastPhoto = { big: small(Math.min(960, c.width), 0.82), small: small(256, 0.55), name };
        if (ph && Array.isArray(ph.photos)) { ph.photos.unshift(this.lastPhoto); if (ph.photos.length > 12) ph.photos.length = 12; }
        if (opts.post) this.post();
        this.flash();
        if (g.ui && g.ui.toast) g.ui.toast(`Photo saved: ${name}`, { kind: 'good', key: 'photo', secs: 2.5 });
        return { name, url, width: c.width, height: c.height };
    }
    // To the in-game Instagram (phone.insta), if the phone has it.
    post() {
        const g = this.game, I = g.phone && g.phone.insta;
        if (!this.lastPhoto) this.shutter({ download: false });
        if (!I || !this.lastPhoto) { if (g.ui) g.ui.message('No social app to post to', 2); return false; }
        const where = (() => { try { const p = g.playerPos(); return g.world.districtName(p.x, p.z); } catch (e) { return ''; } })();
        I.post(this.lastPhoto, where ? `Photo mode, ${where}` : 'Photo mode');
        if (g.social && g.social.gain) { try { g.social.gain(3); } catch (e) { /* fame is optional */ } }
        if (g.ui && g.ui.toast) g.ui.toast('Instagram: posted', { kind: 'good', key: 'insta', secs: 2.5 });
        return true;
    }
    flash() {
        const f = document.getElementById('mflash');
        if (f) { f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
        const a = this.game.audio;
        if (a && a.ok && a.tone) { try { a.tone(1900, 0.05, 0.03, 'square'); } catch (e) { /* no sound */ } }
    }

    // ---------------------------------------------------------------- the panel
    togglePanel() { this.panelHidden = !this.panelHidden; if (this.panel) this.panel.classList.toggle('pm-hide', this.panelHidden); }
    showPanel() {
        if (!this.panel) this.buildPanel();
        this.panel.classList.remove('hidden');
        this.panel.classList.toggle('pm-hide', this.panelHidden);
        this.syncPanel();
    }
    buildPanel() {
        if (!document.getElementById('pm-style')) {
            const st = document.createElement('style'); st.id = 'pm-style';
            st.textContent = `
#photomode{position:fixed;right:16px;top:16px;width:290px;max-height:calc(100vh - 32px);overflow:auto;z-index:60;background:rgba(5,12,28,.82);color:#eef3ff;border:1px solid rgba(255,255,255,.14);border-radius:12px;padding:12px 14px;font:13px/1.35 system-ui,sans-serif;backdrop-filter:blur(6px)}
#photomode.hidden{display:none}#photomode.pm-hide{opacity:0;pointer-events:none}
#photomode h3{margin:0 0 6px;font-size:15px;letter-spacing:.04em;text-transform:uppercase;color:#7fd8ff}
#photomode label{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:6px 0}
#photomode label span{flex:0 0 96px;color:#c6d2ea}#photomode input[type=range]{flex:1;min-width:0}
#photomode select{flex:1;background:#0e1a33;color:#eef3ff;border:1px solid #2a3c64;border-radius:6px;padding:3px}
#photomode .pm-b{display:flex;gap:6px;margin-top:10px;flex-wrap:wrap}
#photomode button{flex:1;background:#00abeb;color:#051a53;border:0;border-radius:7px;padding:7px 8px;font-weight:700;cursor:pointer}
#photomode button.pm-2{background:#22325a;color:#eef3ff}#photomode .pm-keys{margin-top:8px;color:#93a3c4;font-size:11.5px}
#photomode .pm-off{opacity:.45}
@media (max-width:640px){#photomode{left:8px;right:8px;width:auto;top:auto;bottom:8px;max-height:45vh}}`;
            document.head.appendChild(st);
        }
        const p = document.createElement('div');
        p.id = 'photomode'; p.className = 'hidden';
        const opt = (arr) => arr.map((x, i) => `<option value="${i}">${x.name || x}</option>`).join('');
        p.innerHTML = `<h3>Photo mode</h3>
<label><span>Look</span><select data-k="look">${opt(LOOKS)}</select></label>
<label><span>Frame</span><select data-k="frame">${opt(FRAMES)}</select></label>
<label><span>Exposure</span><input type="range" data-k="exposure" min="-2" max="2" step="0.05"></label>
<label><span>Field of view</span><input type="range" data-k="fov" min="10" max="100" step="1"></label>
<label><span>Depth of field</span><input type="range" data-k="blur" min="0" max="1" step="0.02"></label>
<label><span>Auto focus</span><input type="checkbox" data-k="auto"></label>
<label><span>Focus (m)</span><input type="range" data-k="focus" min="0.5" max="120" step="0.5"></label>
<label><span>Vignette</span><input type="range" data-k="vignette" min="0" max="1" step="0.02"></label>
<label><span>Grain</span><input type="range" data-k="grain" min="0" max="1" step="0.02"></label>
<label class="pm-world"><span>Time of day</span><input type="range" data-k="hour" min="0" max="23.9" step="0.1"></label>
<label class="pm-world"><span>Weather</span><select data-k="weather">${opt(WEATHER.map((w) => w[0].toUpperCase() + w.slice(1)))}</select></label>
<label><span>Game HUD</span><input type="checkbox" data-k="hud"></label>
<div class="pm-b"><button data-act="shot">Take picture</button><button data-act="post" class="pm-2">Post</button><button data-act="exit" class="pm-2">Exit</button></div>
<div class="pm-keys">${keyLine(this.game, 'WASD move · E/Q up/down · drag or arrows look · Z/C roll, R level · wheel or +/- zoom · Shift fast · Enter take · H hide panel · F2/Esc exit', '{ls} move · {rt}/{lt} up/down · {rs} look · {b4}/{b5} roll, {b2} level · {b12}/{b13} zoom · {b14}/{b15} look of the picture · {b10} fast · {b0} take · {b3} hide panel · {b1} exit')}</div>`;
        document.body.appendChild(p);
        this.panel = p;
        p.addEventListener('input', (e) => this.onInput(e.target));
        p.addEventListener('change', (e) => this.onInput(e.target));
        p.addEventListener('click', (e) => {
            const a = e.target && e.target.dataset ? e.target.dataset.act : null;
            if (a === 'shot') this.shutter(); else if (a === 'post') { this.shutter({ download: false, post: true }); } else if (a === 'exit') this.exit();
        });
        // (keys typed while a slider has the focus still move the camera; the panel never keeps the keyboard)
        p.addEventListener('keydown', (e) => { if (e.target && e.target.tagName !== 'SELECT') e.target.blur(); });
    }
    worldSafe() {
        // the time and the weather are a preview, put back on the way out; refused where the game times something
        const g = this.game;
        return !(g.noSwitch || (g.missions && g.missions.active) || (g.activities && g.activities.active));
    }
    onInput(t) {
        const k = t && t.dataset ? t.dataset.k : null, g = this.game;
        if (!k) return;
        const v = t.type === 'checkbox' ? t.checked : Number(t.value);
        if (k === 'hour') { if (!this.worldSafe()) return; g.hour = v; this.changedWorld = true; return; }
        if (k === 'weather') { if (!this.worldSafe()) return; try { const w = g.world.weather; w.setting = WEATHER[v] || 'clear'; w.set(w.setting, true); this.changedWorld = true; } catch (e) { /* not this weather */ } return; }
        if (k === 'hud') { this.opts.hud = v; g.ui.showHud(!!v); return; }
        if (k === 'fov') { this.fov = v; }
        this.opts[k] = v;
    }
    syncPanel(only = null) {
        const p = this.panel, g = this.game;
        if (!p) return;
        for (const el of p.querySelectorAll('[data-k]')) {
            const k = el.dataset.k;
            if (only && !only.includes(k)) continue;
            let v = k === 'hour' ? g.hour : k === 'weather' ? Math.max(0, WEATHER.indexOf(g.world.weather.applied === 'overcast' ? 'cloudy' : g.world.weather.applied)) : k === 'fov' ? this.fov : this.opts[k];
            if (el.type === 'checkbox') el.checked = !!v; else el.value = String(typeof v === 'number' ? +v.toFixed(2) : v);
        }
        const safe = this.worldSafe();
        for (const el of p.querySelectorAll('.pm-world')) { el.classList.toggle('pm-off', !safe); const i = el.querySelector('input,select'); if (i) i.disabled = !safe; }
    }
}
const _origin = new THREE.Vector2(0, 0);

// The phone's entry (game/phone.js addApp): opens photo mode.
export function photoApp(game) {
    return {
        id: 'photomode', name: 'Photo Mode', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="6" width="18" height="13" rx="2"/><circle cx="12" cy="12.5" r="3.6"/><path d="M8 6l1.5-2h5L16 6"/><path d="M17.5 9h1"/></svg>',
        open(s) {
            if (s) s.textContent = 'Opening photo mode...';
            setTimeout(() => { if (game.phone) game.phone.hide(); if (game.photo) game.photo.enter('phone'); }, 0);
        },
    };
}

export function installPhotoMode(game) {
    game.photo = new PhotoMode(game);
    if (game.phone && game.phone.addApp) game.phone.addApp(photoApp(game));
    return game.photo;
}
