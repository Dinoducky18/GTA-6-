// A small map for the phone's apps (Maps, Uber, Uber Eats, Find My): a piece of the island's
// picture that the maps already made at start-up (ui.maps.mapCanvas), the route of game.nav
// as a line, the player as an arrow, and marks. Drawn when an app's screen opens and again
// at most twice a second while it shows (one drawImage and a few lines: well under a
// millisecond); never while the phone is put away.
//
//   miniMap(parent, game, o) -> { cv, draw(o) }   o: { cx, cz (the middle; the player's if not given),
//       span (metres across, 600), route (true: game.nav's path), marks: [{ x, z, color, r, ring }], fit: [{x, z}] }

const TAU = Math.PI * 2;

export function miniMap(parent, game, o = {}) {
    const cv = document.createElement('canvas');
    cv.className = 'ph-map';
    cv.width = 480; cv.height = 394;
    parent.appendChild(cv);
    const m = { cv, draw: (x) => draw(cv, game, { ...o, ...(x || {}) }) };
    m.draw();
    return m;
}

function draw(cv, game, o) {
    const c = cv.getContext('2d'), W = cv.width, H = cv.height;
    const maps = game.ui && game.ui.maps, img = maps && maps.mapCanvas;
    let p;
    try { p = game.playerPos(); } catch (e) { p = { x: 0, z: 0 }; }
    let cx = o.cx ?? p.x, cz = o.cz ?? p.z, span = o.span || 600;
    // (fit: the middle and the size that show all of these points, the player among them)
    if (o.fit && o.fit.length) {
        let x0 = p.x, x1 = p.x, z0 = p.z, z1 = p.z;
        for (const q of o.fit) { if (!q || !Number.isFinite(q.x)) continue; x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }
        cx = (x0 + x1) / 2; cz = (z0 + z1) / 2;
        span = Math.max(span, (x1 - x0) * 1.35, (z1 - z0) * 1.35 * W / H);
    }
    c.fillStyle = '#123247'; c.fillRect(0, 0, W, H);
    const k = W / span;                      // canvas pixels a metre
    const sx = (x) => W / 2 + (x - cx) * k, sz = (z) => H / 2 + (z - cz) * k;
    if (img && maps.mapScale) {
        const ms = maps.mapScale, [mx, my] = maps.toMap(cx, cz), pw = span / ms.sx, ph = (span * H / W) / ms.sz;
        c.imageSmoothingEnabled = true;
        // (round 22: a city's land beyond the world's edge, as on the other maps; nothing in Miami)
        if (maps.rim) { const q = W / pw; try { maps.paintRim(c, -(mx - pw / 2) * q, -(my - ph / 2) * q, ms.W * q, ms.H * q, W + H, 1); } catch (e) { /* the picture is not ready */ } }
        try { c.drawImage(img, mx - pw / 2, my - ph / 2, pw, ph, 0, 0, W, H); } catch (e) { /* the picture is not ready */ }
    }
    // the route
    const nav = game.nav;
    if (o.route !== false && nav && nav.path && nav.path.length > 1) {
        c.lineWidth = 7; c.lineCap = 'round'; c.lineJoin = 'round';
        c.strokeStyle = 'rgba(10,132,255,0.95)';
        c.beginPath();
        const pts = nav.path;
        for (let i = Math.max(0, (nav.index | 0) - 1); i < pts.length; i++) { const q = pts[i]; if (i === Math.max(0, (nav.index | 0) - 1)) c.moveTo(sx(q.x), sz(q.z)); else c.lineTo(sx(q.x), sz(q.z)); }
        c.stroke();
        const t = nav.target;
        if (t) mark(c, sx(t.x), sz(t.z), '#ff3b30', 11, true);
    }
    for (const q of o.marks || []) if (q && Number.isFinite(q.x)) mark(c, sx(q.x), sz(q.z), q.color || '#ffcc00', q.r || 9, q.ring);
    // the player: an arrow the way the camera looks
    let yaw = 0;
    try { yaw = game.mode === 'drive' && game.vehicle ? game.vehicle.yaw : game.player.yaw; } catch (e) { yaw = 0; }
    const px = sx(p.x), pz = sz(p.z);
    c.save(); c.translate(px, pz); c.rotate(-yaw + Math.PI);
    c.fillStyle = 'rgba(10,132,255,0.25)'; c.beginPath(); c.arc(0, 0, 22, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 10, 0, TAU); c.fill();
    c.fillStyle = '#0a84ff'; c.beginPath(); c.moveTo(0, -8); c.lineTo(6.5, 6); c.lineTo(0, 3); c.lineTo(-6.5, 6); c.closePath(); c.fill();
    c.restore();
    // a scale bar
    const bar = span > 1500 ? 500 : span > 700 ? 200 : 100;
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(12, H - 30, bar * k + 16, 20);
    c.fillStyle = '#fff'; c.fillRect(20, H - 18, bar * k, 3);
    c.font = '600 13px sans-serif'; c.fillText(`${bar} m`, 22, H - 22);
}

function mark(c, x, y, color, r, ring) {
    c.fillStyle = color; c.strokeStyle = '#fff'; c.lineWidth = 3;
    if (ring) { c.beginPath(); c.arc(x, y - r, r, Math.PI * 0.8, Math.PI * 2.2); c.lineTo(x, y + r * 0.4); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y - r, r * 0.38, 0, TAU); c.fill(); }
    else { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.stroke(); }
}
