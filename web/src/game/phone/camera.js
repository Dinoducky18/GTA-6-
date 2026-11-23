// Camera: frame a photograph and take it. The phone's own screen gives way to a
// viewfinder: the HUD hides, the mouse (or the right stick) looks round, the wheel or
// W and S zoom, F turns the lens to the character's face for a selfie, Enter or a click
// takes the picture. The last twelve are kept in the gallery (in memory at 960 pixels
// wide, each with a Download button; small copies go into the saved game while all of
// them together stay under about 200 KB: phone.js serialize()).

import * as THREE from 'three';
import { row, line, head, el, ICON } from './kit.js';

const MAX = 12;
const _h = new THREE.Vector3();
let scratch = null;
function jpeg(src, w, q) {
    const c = scratch || (scratch = document.createElement('canvas'));
    c.width = w; c.height = Math.max(1, Math.round(w * src.height / Math.max(1, src.width)));
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', q);
}

export function cameraApp(game, phone) {
    const $ = (id) => document.getElementById(id);

    // The picture on the game's canvas now, as two JPEGs. The frame is drawn once more
    // first: the canvas keeps nothing between frames.
    const capture = () => {
        const cv = game.canvas || game.renderer.domElement;
        try {
            if (game.post && !game.post.failed) game.post.render(game.scene, game.camera, game.world.sky.night); else game.renderer.render(game.scene, game.camera);
            const p = { big: jpeg(cv, Math.min(960, cv.width), 0.82), small: jpeg(cv, 256, 0.55) };
            phone.photos.unshift(p);
            if (phone.photos.length > MAX) phone.photos.length = MAX;
            phone.shots = (phone.shots || 0) + 1;
        } catch (e) { console.warn('phone camera', e); game.ui.message('The photograph could not be taken', 2.5); return; }
        const fl = $('mflash');
        if (fl) { fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go'); }
        if (game.audio && game.audio.ok) { game.audio.tone(1900, 0.05, 0.03, 'square'); game.audio.tone(1250, 0.05, 0.05, 'square', 0, null, 0.05); }
        const n = $('phonecam-n');
        if (n) n.textContent = `${phone.photos.length} of ${MAX} in the gallery`;
    };

    // The viewfinder (a screen of its own on top of the camera's menu).
    const finder = (selfie) => phone.push('Camera', () => {
        const g = game, rig = g.rig, root = phone.e.root, over = $('phonecam');
        const st = phone.cam = { selfie: !!selfie, zoom: 1, yaw: 0, pitch: 0, shoot: false, lens: null };
        // a click on the game takes the picture (heard as it happens: a quick click can begin and end between two frames)
        const cv = g.canvas || g.renderer.domElement;
        const click = (e) => { if (e.button === 0) st.shoot = true; };
        cv.addEventListener('mousedown', click);
        const mode0 = rig.mode;
        const setMode = () => { if (g.mode === 'foot') rig.mode = st.selfie ? 0 : 1; $('phonecam-mode').textContent = st.selfie ? 'Selfie' : 'Photo'; };
        root.classList.add('cam');
        over.classList.remove('hidden');
        $('phonecam-n').textContent = `${phone.photos.length} of ${MAX} in the gallery`;
        g.ui.showHud(false);
        g.input.holdLock = false;            // the mouse looks round (a click on the game captures it, as in play)
        setMode();
        st.lens = (camera) => {
            if (st.selfie) {
                // in front of the face, looking back at it; the mouse moves the lens round a little
                const fig = g.people && g.people.playerFig, inCar = g.mode === 'drive' && g.vehicle;
                if (fig && fig.visible) fig.headPos(_h); else { _h.copy(g.playerPos()); _h.y += inCar ? 0.6 : 1.6; }
                const a = (inCar ? g.vehicle.yaw : g.player.yaw) + st.yaw, r = 0.85, cp = Math.cos(st.pitch);
                camera.up.set(0, 1, 0);
                camera.position.set(_h.x + Math.sin(a) * r * cp, _h.y + 0.04 + Math.sin(st.pitch) * r, _h.z + Math.cos(a) * r * cp);
                camera.lookAt(_h.x, _h.y - 0.03, _h.z);
            }
            const fov = (st.selfie ? 68 : 62) / st.zoom;
            if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
            if (st.shoot) { st.shoot = false; capture(); }
        };
        const zoom = (d) => { st.zoom = Math.max(1, Math.min(5, st.zoom * (d > 0 ? 1.25 : 0.8))); $('phonecam-zoom').textContent = `${st.zoom.toFixed(1)}x`; };
        zoom(0); st.zoom = 1; $('phonecam-zoom').textContent = '1.0x';
        return {
            keys: '',
            close: () => {
                phone.cam = null;
                cv.removeEventListener('mousedown', click);
                root.classList.remove('cam');
                over.classList.add('hidden');
                if (g.state === 'playing') g.ui.showHud(true);
                if (g.mode === 'foot') rig.mode = mode0 === 1 ? 1 : 0;
                if (phone.isOpen) { g.input.holdLock = true; g.input.releaseLock(); }
            },
            key: (code) => {
                switch (code) {
                    case 'Enter': case 'NumpadEnter': st.shoot = true; return true;
                    case 'KeyF': case 'ArrowLeft': case 'ArrowRight': case 'KeyA': case 'KeyD': st.selfie = !st.selfie; st.yaw = 0; st.pitch = 0; setMode(); return true;
                    case 'ArrowUp': case 'KeyW': case 'WheelUp': zoom(1); return true;
                    case 'ArrowDown': case 'KeyS': case 'WheelDown': zoom(-1); return true;
                    default: return false;
                }
            },
            // every frame while framing: in a selfie the look moves the lens, not the character
            frame: (dt, input) => {
                const s = input.state;
                if (st.selfie) {
                    st.yaw = Math.max(-0.9, Math.min(0.9, st.yaw - s.lookX));
                    st.pitch = Math.max(-0.35, Math.min(0.6, st.pitch + s.lookY));
                    s.lookX = 0; s.lookY = 0;
                } else { s.lookX /= st.zoom; s.lookY /= st.zoom; }
            },
        };
    }, { app: 'camera' });

    const look = (p, n) => phone.push(`Photo ${n}`, (s) => {
        const img = el('img', 'ph-photo', null, s);
        img.src = p.big; img.alt = `Photo ${n}`;
        row(s, { title: 'Download', sub: 'Save it as a file', pick: () => {
            const a = document.createElement('a');
            a.href = p.big; a.download = `SBS-photo-${n}.jpg`;
            document.body.appendChild(a); a.click(); a.remove();
            phone.downloads = (phone.downloads || 0) + 1;
        } }).dataset.act = 'download';
        row(s, { title: 'Delete', sub: 'Remove it from the gallery', pick: () => { const i = phone.photos.indexOf(p); if (i >= 0) phone.photos.splice(i, 1); phone.back(); } }).dataset.act = 'delete';
        return null;
    });

    const open = (s) => {
        row(s, { title: 'Take a photo', sub: 'Frame it, then Enter or a click', icon: ICON.camera, pick: () => finder(false) }).dataset.act = 'photo';
        row(s, { title: 'Take a selfie', sub: 'The lens turns to your face', icon: ICON.contacts, pick: () => finder(true) }).dataset.act = 'selfie';
        head(s, `Gallery (${phone.photos.length} of ${MAX})`);
        if (!phone.photos.length) line(s, 'No photographs yet.');
        phone.photos.forEach((p, i) => {
            const r = row(s, { title: `Photo ${i + 1}`, sub: 'Look at it, download it', pick: () => look(p, i + 1), cls: 'ph-shot' });
            const img = el('img', null, null, null);
            img.src = p.small; img.alt = '';
            r.insertBefore(img, r.firstChild);
        });
        return null;
    };
    return { id: 'camera', name: 'Camera', icon: ICON.camera, open };
}
