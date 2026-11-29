// The people held down during a bank job (customers and tellers when it is loud, the night
// staff when it is quiet), and what they try: now and then one makes a run for the street,
// or a teller reaches for the alarm. Whoever has crowd control (the gunman: the player or
// the AI) has a few seconds to notice and stop it. The AI notices what is in front of it or
// close by and in sight (a cached ray), a little less surely while it is fighting; another
// of the crew close by may notice too. The player stops one by aiming at them or being
// within four metres. A run that gets away or an alarm that is pressed sends the job loud
// (and adds a star when it already is).
//
// The figures are people.js actors made when the room is taken (as many as the job has,
// eight at most) and released at the end of the job.

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Crowd {
    constructor(game, squad) {
        this.game = game; this.squad = squad;
        this.list = [];
        this.active = false;
        this.stats = { events: 0, stopped: 0, escaped: 0, alarms: 0, byAI: 0, byPlayer: 0 };
        this.nextT = 12;
        this.forced = null;          // tests: { kind: 'run' | 'alarm' }
    }
    // n people round the lobby centre L (n facing the floor), `tellers` of them at the counter line.
    begin(L, n, tellers, o = {}) {
        this.end();
        const g = this.game, pe = g.people;
        this.L = L; this.active = true; this.tier = o.tier || 1;
        this.nextT = o.first || 14 + Math.random() * 6;
        for (let k = 0; k < n; k++) {
            const teller = k < tellers;
            const a = (k / Math.max(1, n)) * Math.PI * 2 + 0.3, r = teller ? 4.2 : 2.4 + (k % 2) * 1.2;
            const x = teller && L.counter ? L.counter.x + (k - (tellers - 1) / 2) * 1.6 * L.tx : L.x + Math.cos(a) * r;
            const z = teller && L.counter ? L.counter.z + (k - (tellers - 1) / 2) * 1.6 * L.tz : L.z + Math.sin(a) * r;
            const h = { k, teller, x, y: g.world.groundAt(x, z, L.y + 3), z, yaw: Math.atan2(L.x - x, L.z - z), state: 'down', t: 0, hx: x, hz: z, actor: null };
            if (pe) { h.actor = pe.actor(pe.lookAt ? pe.lookAt(x, z) : {}); h.actor.update = (dt) => this.pose(h, dt); }
            this.list.push(h);
        }
        return this.list;
    }
    end() {
        const pe = this.game.people;
        for (const h of this.list) if (h.actor && pe) pe.release(h.actor);
        this.list.length = 0; this.active = false; this.ev = null;
    }
    // The one with crowd control watches this way (for the AI's stance).
    watchYaw(from) { return Math.atan2(this.L.x - from.x, this.L.z - from.z); }

    update(dt) {
        if (!this.active || !this.list.length) return;
        const g = this.game, S = this.squad;
        // a new attempt now and then (sooner on bigger jobs), one at a time
        if (!this.ev) {
            this.nextT -= dt;
            if (this.nextT <= 0 || this.forced) {
                const wantAlarm = this.forced ? this.forced.kind === 'alarm' : Math.random() < 0.4;
                const pool = this.list.filter((h) => h.state === 'down' && (wantAlarm ? h.teller : !h.teller));
                const h = pool[Math.floor(Math.random() * pool.length)] || this.list.find((x) => x.state === 'down');
                this.forced = null;
                this.nextT = Math.max(8, 22 - this.tier * 3) + Math.random() * 10;
                if (h) {
                    const kind = h.teller && wantAlarm ? 'alarm' : 'run';
                    h.state = kind === 'alarm' ? 'reach' : 'run'; h.t = 0;
                    // a run: away from the lobby towards the street
                    const a = Math.atan2(h.x - this.L.x, h.z - this.L.z) + (Math.random() - 0.5) * 0.8;
                    h.dir = { x: Math.sin(a), z: Math.cos(a) };
                    this.ev = { h, kind, t: 0, noticed: false };
                    this.stats.events++;
                }
            }
            return;
        }
        const ev = this.ev, h = ev.h;
        ev.t += dt; h.t += dt;
        if (h.state === 'run') { h.x += h.dir.x * 3.4 * dt; h.z += h.dir.z * 3.4 * dt; h.y = g.world.groundAt(h.x, h.z, h.y + 1); h.yaw = Math.atan2(h.dir.x, h.dir.z); }
        // noticed?
        this.checkT = (this.checkT || 0) - dt;
        if (this.checkT <= 0) {
            this.checkT = 0.3;
            const by = this.notice(h);
            if (by) {
                ev.noticed = true;
                this.stats.stopped++;
                if (by === 'player') this.stats.byPlayer++; else { this.stats.byAI++; S.say(by, ev.kind === 'alarm' ? 'teller' : 'hostageRun', 3); if (by.task) by.faceYaw = Math.atan2(h.x - by.x, h.z - by.z); }
                h.state = 'back'; h.t = 0;
                this.ev = null;
                return;
            }
        }
        if (this.squad.holder('gunman') === 'player' && this.game.missions) this.game.missions.note(ev.kind === 'alarm' ? 'A teller is reaching for the alarm: aim at them!' : 'A hostage is making a run for it: aim at them!');
        // got away, or pressed the alarm
        const far = Math.hypot(h.x - this.L.x, h.z - this.L.z) > 13;
        if ((h.state === 'run' && (far || h.t > 4.5)) || (h.state === 'reach' && h.t > 3.2)) {
            h.state = h.state === 'run' ? 'gone' : 'down';
            if (ev.kind === 'run') this.stats.escaped++; else this.stats.alarms++;
            this.ev = null;
            if (this.onFail) this.onFail(ev.kind);
        }
    }
    // Who notices h now: the one with crowd control, another of the crew near, or the player.
    notice(h) {
        const g = this.game, S = this.squad, P = g.playerPos();
        const gm = S.holder('gunman');
        // the player: aiming at them, or close
        const meGuard = gm === 'player';
        {
            const d = Math.hypot(h.x - P.x, h.z - P.z);
            g.camera.getWorldDirection(this.v || (this.v = g.camera.position.clone()));
            const c = g.camera.position, v = this.v;
            const dx = h.x - c.x, dy = h.y + 1 - c.y, dz = h.z - c.z, l = Math.hypot(dx, dy, dz) || 1;
            const aimed = (v.x * dx + v.y * dy + v.z * dz) / l > 0.985 && g.mode === 'foot';
            if ((aimed && d < 30) || (d < 4 && g.mode === 'foot')) return 'player';
        }
        void meGuard;
        for (const m of S.mates) {
            if (m.down || m.out || m.car) continue;
            const guard = m === gm;
            const d = Math.hypot(h.x - m.x, h.z - m.z);
            if (d > (guard ? 20 : 10)) continue;
            const ahead = Math.abs(wrap(Math.atan2(h.x - m.x, h.z - m.z) - m.yaw)) < 1.0;
            const close = d < 7;
            if (!ahead && !close) { if (guard && m.task) m.faceYaw = Math.atan2(h.x - m.x, h.z - m.z); continue; }
            const seen = S.sight.see(`${m.id}>h${h.k}`, m.x, m.y + 1.5, m.z, h.x, h.y + 0.8, h.z, 0.3, true);
            if (!seen) continue;
            const busy = S.known.size > 0 && g.realTime - m.shotAtT < 1.5;
            const p = (guard ? 0.85 : 0.3) * (busy ? 0.6 : 1);
            if (Math.random() < p) return m;
        }
        return null;
    }
    pose(h, dt) {
        const fig = h.actor.fig, an = h.actor.anim;
        if (h.state === 'gone') { fig.visible = false; return; }
        // SBS round 12b: shot or knocked down (world/interiors/banks.js hurtHostage): the fall, then cowering again
        const B = this.game.banks;
        if (B && B.hurtPose && B.hurtPose(h, dt)) return;
        fig.visible = true; fig.detail = 1; fig.parent = null;
        if (h.state === 'back') {
            // back to their place, then down
            const dx = h.hx - h.x, dz = h.hz - h.z, d = Math.hypot(dx, dz);
            if (d > 0.3) { h.x += dx / d * 2.5 * dt; h.z += dz / d * 2.5 * dt; h.yaw = Math.atan2(dx, dz); an.move(2.5, dt); an.playUpperBody('handsup'); }
            else { h.state = 'down'; }
        }
        fig.pos.set(h.x, h.y, h.z); fig.yaw = h.yaw;
        if (h.state === 'down') { an.play('cower', {}, 0.3); an.playUpperBody(null); }
        else if (h.state === 'run') { an.move(3.4, dt, true); an.playUpperBody('panic'); }
        else if (h.state === 'reach') { an.play('stand', {}, 0.3); an.playUpperBody('reach'); }
    }
}
