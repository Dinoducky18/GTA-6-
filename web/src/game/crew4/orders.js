// Orders for the AI crew: a small radial menu while a job of "The Four" runs.
//
//   keyboard   hold ` (the back-tick key, left of 1): the menu opens; point the mouse at an
//              order (or press 1 to 7) and let go
//   gamepad    hold the right stick pressed in (R3) on foot: the right stick points
//
//   1 Follow me      the crew forms up behind the player and follows (round corners too)
//   2 Hold here      each stays near where they are, in the best cover there
//   3 Go loud        weapons free; a quiet job goes loud
//   4 Stay quiet     weapons tight: they fire only when fired on
//   5 Take cover     everyone into the best cover near them, now
//   6 Regroup at the car   everyone to the getaway car
//   7 Attack my target     the enemy under the crosshair: everyone on it, the free ones go round
//
// Each order is answered aloud by one of the crew. The key ` and R3 were free (README key table).

export const ORDERS = [
    { id: 'follow', name: 'Follow me' },
    { id: 'hold', name: 'Hold here' },
    { id: 'loud', name: 'Go loud' },
    { id: 'quiet', name: 'Stay quiet' },
    { id: 'cover', name: 'Take cover' },
    { id: 'regroup', name: 'Regroup at the car' },
    { id: 'attack', name: 'Attack my target' },
];

export class Orders {
    constructor(game, squad) {
        this.game = game; this.squad = squad;
        this.open = false; this.pick = -1;
        this.el = null; this.gpAt = 0;
        this.last = null;
    }
    make() {
        if (this.el || typeof document === 'undefined') return;
        const el = document.createElement('div');
        el.id = 'c4orders';
        el.setAttribute('role', 'menu');
        el.style.cssText = 'position:fixed;left:50%;top:50%;width:300px;height:300px;margin:-150px 0 0 -150px;border-radius:50%;background:radial-gradient(circle,rgba(5,26,83,.35) 0 30%,rgba(5,26,83,.78) 31% 100%);border:2px solid rgba(0,171,235,.6);z-index:40;display:none;pointer-events:none;font:600 13px/1.15 system-ui,sans-serif;color:#fff';
        let html = '<div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);text-align:center;font-size:12px;color:#ffc837;width:90px">CREW<br>ORDERS</div>';
        ORDERS.forEach((o, k) => {
            const a = k / ORDERS.length * Math.PI * 2;
            const x = 150 + Math.sin(a) * 108, y = 150 - Math.cos(a) * 108;
            html += `<div data-k="${k}" style="position:absolute;left:${x}px;top:${y}px;transform:translate(-50%,-50%);width:92px;text-align:center;padding:5px 3px;border-radius:8px;background:rgba(0,0,0,.25)"><b style="color:#00abeb">${k + 1}</b> ${o.name}</div>`;
        });
        el.innerHTML = html;
        document.body.appendChild(el);
        this.el = el;
        this.items = [...el.querySelectorAll('[data-k]')];
    }
    show(on) {
        this.make();
        if (!this.el) return;
        this.open = on;
        this.el.style.display = on ? 'block' : 'none';
        if (on) { this.pick = -1; this.ax = 0; this.ay = 0; this.mark(); }
    }
    mark() { if (this.items) this.items.forEach((d, k) => { d.style.background = k === this.pick ? 'rgba(255,200,55,.9)' : 'rgba(0,0,0,.25)'; d.style.color = k === this.pick ? '#051a53' : '#fff'; }); }

    update(dt) {
        const g = this.game, I = g.input, S = this.squad;
        if (!S.active || g.state !== 'playing') { if (this.open) this.show(false); return; }
        const kb = I.keys && I.keys.has('Backquote');
        let gp = false;
        const pad = I.gp;
        if (pad && pad.buttons && g.mode === 'foot') {
            // (as the input read them: a button the player has moved in Settings is where it now is)
            const R = I.padRaw, r3 = R ? R.buttons[11] > 0.5 : pad.buttons[11] && pad.buttons[11].pressed, l3 = R ? R.buttons[10] > 0.5 : pad.buttons[10] && pad.buttons[10].pressed;
            if (r3 && !l3) { if (!this.gpAt) this.gpAt = performance.now(); gp = performance.now() - this.gpAt > 250; } else this.gpAt = 0;
        }
        const held = kb || gp;
        if (held && !this.open) { this.show(true); I.rawDX = 0; I.rawDY = 0; }
        if (!this.open) return;
        // pointing: the mouse (its raw movement) or the right stick
        this.ax += I.rawDX || 0; this.ay += I.rawDY || 0; I.rawDX = 0; I.rawDY = 0;
        I.mouseDX = 0; I.mouseDY = 0;
        const st = I.state;
        if (st && st.stick) { this.ax = st.pickX * 100; this.ay = st.pickY * 100; }
        if (Math.hypot(this.ax, this.ay) > 25) {
            const a = Math.atan2(this.ax, -this.ay);
            this.pick = ((Math.round(a / (Math.PI * 2 / ORDERS.length)) % ORDERS.length) + ORDERS.length) % ORDERS.length;
            this.mark();
        }
        for (let k = 0; k < ORDERS.length; k++) if (I.consume(`slot${k + 1}`)) { this.pick = k; this.mark(); this.show(false); this.give(ORDERS[k].id); return; }
        if (!held) { const k = this.pick; this.show(false); if (k >= 0) this.give(ORDERS[k].id); }
    }

    // Give an order (the tests call this too). Returns what was done.
    give(id) {
        const g = this.game, S = this.squad;
        if (!S.active) return null;
        S.stats.orders[id] = (S.stats.orders[id] || 0) + 1;
        const live = S.mates.filter((m) => !m.down && !m.out);
        const who = live.find((m) => !m.car) || live[0];
        let ev = id, res = id;
        if (id === 'follow') { S.order = 'follow'; for (const m of S.mates) { m.holdAt = null; if (m.task && m.task.kind === 'goto') m.task = null; } }
        else if (id === 'hold') { S.order = 'hold'; for (const m of S.mates) m.holdAt = { x: m.x, z: m.z }; }
        else if (id === 'cover') { S.order = 'cover'; for (const m of S.mates) { m.holdAt = { x: m.x, z: m.z }; m.coverPt = null; m.thinkT = 0; } }
        else if (id === 'regroup') { S.order = 'regroup'; const car = S.getaway && S.getaway.car; S.carAt = car ? { x: car.group.position.x, z: car.group.position.z } : g.playerPos(); }
        else if (id === 'loud') {
            S.quiet = false; S.wentLoud = true;
            const M = g.missions, m = M && M.current;
            if (m && m.heist && m.approach === 'quiet') { m.approach = 'loud'; m.wentLoud = true; g.ui.big('IT HAS GONE LOUD', 2); if (g.crimes) g.crimes.setWanted(Math.max(2, g.police ? g.police.wanted : 0), 'A bank robbery', { desc: true, gun: true }); }
        } else if (id === 'quiet') { S.quiet = true; S.wentLoud = false; for (const m of S.mates) { m.target = null; m.suppressing = null; } }
        else if (id === 'attack') {
            const f = this.aimed();
            if (!f) { ev = 'nothing'; res = null; }
            else { S.focus = f; S.order = 'attack'; for (const m of S.mates) { m.thinkT = 0; } const k = S.known.get(f); if (!k) S.known.set(f, { t: g.realTime, x: f.x, z: f.z }); }
        }
        for (const m of S.mates) m.thinkT = 0;
        if (who) S.say(who, ev, 3);
        this.last = { id, ok: res !== null, t: g.realTime };
        g.ui.toast(`Order: ${(ORDERS.find((o) => o.id === id) || {}).name || id}${res === null ? ' (no target under the crosshair)' : ''}`, { kind: 'mission', key: 'crew4order', secs: 2 });
        return res;
    }
    // The enemy under the crosshair (the bullets' own cast: foes through the targets hook, officers).
    aimed() {
        const g = this.game, W = g.weapons, cam = g.camera;
        if (!W) return null;
        const d = cam.getWorldDirection(this.v || (this.v = cam.position.clone()));
        const H = W.cast(cam.position.x, cam.position.y, cam.position.z, d.x, d.y, d.z, 160, this.H || (this.H = {}), g.vehicle || null);
        if (H.kind === 'target' && H.foe) return H.ref;
        if (H.kind === 'officer' && H.ref) { H.ref.id = H.ref.id || `o${H.ref.slot}`; return H.ref; }
        // nearly: the foe nearest the line within 2.5 m
        const F = this.squad.foes;
        let best = null, bd = 2.5;
        if (F) for (const f of F.list) {
            if (!f.alive) continue;
            const px = f.x - cam.position.x, py = f.y + 1.2 - cam.position.y, pz = f.z - cam.position.z;
            const along = px * d.x + py * d.y + pz * d.z;
            if (along < 2 || along > 160) continue;
            const off = Math.sqrt(Math.max(0, px * px + py * py + pz * pz - along * along));
            if (off < bd) { bd = off; best = f; }
        }
        return best;
    }
}
