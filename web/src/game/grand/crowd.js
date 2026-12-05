// The grand heists' crew on screen (round 23f): the twenty who came from the other cities, drawn and moved by script.
// (This city's own four are the roster's characters: game/roster.js draws them, missions.js placeChar puts them.)
//
// Twenty people in one place must not cost the frame rate, so the crowd is drawn by distance from the camera:
//   - within 18 m: the full figure (face, hands), animated every frame
//   - 18 to 150 m: the simple figure (fig.detail 0), animated on the people's own distance schedule (core/animlod.js:
//     the farther, the less often; between turns the last pose only moves with them)
//   - beyond 150 m, or hidden (in a car, in a helicopter): not drawn at all
// One of the twenty is the crowd's "lead" figure: the people's update calls its update, which moves and draws all the
// others in one pass (each other figure is marked skip, so the people's own loop leaves it alone). Nothing is allocated
// per frame: the members, their goals and their figures are made when the crowd is put out.
//
//   crowd.put(list)      [{ person, x, z, yaw, team, role, act }] -> members (the old ones are let go)
//   crowd.goTo(mb, x, z, yaw, run)    crowd.hide(mb, on)    crowd.say(mb, text)    crowd.clear()
//   crowd.stats          { drawnFull, drawnSimple, hidden, animated } of the last frame (the tests read it)

import { animLod, REACH } from '../../core/animlod.js';

const EMPTY = {};
const NEAR2 = 18 * 18, FAR2 = 150 * 150;

export class GrandCrowd {
    constructor(game) {
        this.game = game;
        this.list = [];
        this.lead = null;
        this.stats = { drawnFull: 0, drawnSimple: 0, hidden: 0, animated: 0, n: 0 };
    }
    put(list) {
        this.clear();
        const P = this.game.people;
        if (!P) return [];
        for (const it of list) {
            const a = P.actor(it.person.look);
            const mb = { a, person: it.person, x: it.x, z: it.z, y: 0, yaw: it.yaw || 0, team: it.team || '', role: it.role || '', act: it.act || 'listen',
                goal: false, gx: 0, gz: 0, gyaw: 0, speed: 1.5, hidden: !!it.hidden, talking: 0, lodDue: 0, lodLag: 0, lodI: undefined, v: 0 };
            a.skip = true;
            a.update = null;
            this.list.push(mb);
        }
        if (this.list.length) {
            this.lead = this.list[0];
            this.lead.a.skip = false;
            this.lead.a.update = (dt) => this.tick(dt);
        }
        return this.list;
    }
    goTo(mb, x, z, yaw, run = false) { mb.goal = true; mb.gx = x; mb.gz = z; mb.gyaw = yaw ?? mb.yaw; mb.speed = run ? 4.2 : 1.6; }
    place(mb, x, z, yaw) { mb.goal = false; mb.x = x; mb.z = z; if (yaw !== undefined) mb.yaw = yaw; }
    hide(mb, on) { mb.hidden = !!on; }
    say(mb, text, secs = 2.6) { mb.talking = secs; const M = this.game.missions; if (M) M.say(mb.person.name, text, secs); }
    settle() { for (const mb of this.list) if (mb.goal) { mb.x = mb.gx; mb.z = mb.gz; mb.yaw = mb.gyaw; mb.goal = false; } }
    clear() {
        const P = this.game.people;
        for (const mb of this.list) if (P) P.release(mb.a);
        this.list.length = 0;
        this.lead = null;
    }
    // every frame, from the lead figure's update (inside the people's own update, between its begin and end)
    tick(dt) {
        const g = this.game, cam = g.camera.position, P = g.playerPos(), w = g.world;
        const st = this.stats;
        st.drawnFull = 0; st.drawnSimple = 0; st.hidden = 0; st.animated = 0; st.n = this.list.length;
        for (let i = 0; i < this.list.length; i++) {
            const mb = this.list[i], a = mb.a, fig = a.fig, an = a.anim;
            // the walk
            mb.v = 0;
            if (mb.goal) {
                const dx = mb.gx - mb.x, dz = mb.gz - mb.z, l = Math.sqrt(dx * dx + dz * dz);
                if (l < 0.3) { mb.goal = false; mb.yaw = mb.gyaw; }
                else { const v = l < mb.speed ? l : mb.speed; mb.x += dx / l * v * dt; mb.z += dz / l * v * dt; mb.yaw = Math.atan2(dx, dz); mb.v = v; }
            }
            if (mb.talking > 0) mb.talking -= dt;
            const dx = mb.x - cam.x, dz = mb.z - cam.z, d2 = dx * dx + dz * dz;
            if (mb.hidden || d2 > FAR2) { fig.visible = false; st.hidden++; continue; }
            fig.visible = true; fig.parent = null;
            fig.detail = d2 < NEAR2 ? 1 : 0;
            if (fig.detail) st.drawnFull++; else st.drawnSimple++;
            mb.y = w.groundAt(mb.x, mb.z, 500);
            fig.pos.set(mb.x, mb.y, mb.z);
            const pd2 = (P.x - mb.x) * (P.x - mb.x) + (P.z - mb.z) * (P.z - mb.z);
            fig.yaw = !mb.goal && (mb.talking > 0 || pd2 < 16) ? Math.atan2(P.x - mb.x, P.z - mb.z) : mb.yaw;
            // the lead's own pose is drawn by the people's loop after this
            if (mb === this.lead) { this.pose(mb, an, dt); continue; }
            const adt = d2 < NEAR2 ? dt : animLod.step(mb, mb.x, mb.z, dt, REACH.people);
            if (adt < 0) { fig.drawKept(); continue; }
            this.pose(mb, an, adt);
            an.update(adt);
            fig.solve(); fig.draw();
            st.animated++;
        }
    }
    pose(mb, an, dt) {
        if (mb.v > 0) { an.move(mb.v, dt); an.playUpperBody(null); return; }
        an.play('stand', EMPTY, 0.3);
        an.playUpperBody(mb.talking > 0 ? 'talk' : mb.act);
    }
}
