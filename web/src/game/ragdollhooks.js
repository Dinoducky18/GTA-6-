// Hooks from the rest of the game into the falling bodies (game/ragdolls.js):
//   weapons.personHit   a bullet in someone lying or falling pushes the point of the body it struck, by
//                       the bullet's momentum for that kind of gun; a bullet that kills is remembered
//                       so the body, when the ragdoll takes it over, starts with that push where it was hit
//   destruction.blast   every body within reach is thrown by the blast, by distance, less behind a wall
// Installed by game.js after deaths.js (so its own personHit wrapper is inside this one).

export function installRagdolls(game) {
    const pp = game.people, W = game.weapons, D = game.destruction;
    if (!pp || !pp.rags) return;
    const R = pp.rags;
    // the record (people.js) that draws this person, if any
    const recordOf = (ref) => (pp.pedFigs && pp.pedFigs.get(ref)) || (pp.officerFigs && pp.officerFigs.get(ref)) || null;
    if (W && W.personHit) {
        const ph = W.personHit.bind(W);
        W.personHit = (H, dx, dy, dz, ...rest) => {
            const out = ph(H, dx, dy, dz, ...rest);
            const e = recordOf(H.ref);
            if (e && e.fig) {
                // (a minigun's stream is felt as a hard shove, not as a hundred rounds' worth: at most
                // 120 N s a tenth of a second into one body)
                const now = game.realTime || 0;
                if (!(now - (e.impT || -1) < 0.1)) { e.impT = now; e.impSum = 0; }
                const imp = Math.min(R.impulse(W.stats), Math.max(0, 120 - e.impSum));
                e.impSum += imp;
                const l = Math.hypot(dx, dz) || 1;
                R.lastShot = { fig: e.fig, h: H.y - (H.ref.y || 0), dx: dx / l, dz: dz / l, imp: R.impulse(W.stats), t: now };
                // already a falling or lying body: the bullet pushes the point it struck
                if (e.rag && imp > 0) { const r = R.wake(e); if (r) r.hit(H.x, H.y, H.z, dx, dy, dz, imp); }
            }
            return out;
        };
    }
    if (D && D.blast) {
        const bl = D.blast.bind(D);
        D.blast = (x, y, z, energy = 500, radius = 7, opts = {}) => {
            // (those the blast kills die of it: the death by blast, and the ragdoll thrown by it)
            const was = [];
            if (game.peds) for (const p of game.peds.list) if (p.mode !== 'dead' && (p.x - x) ** 2 + (p.z - z) ** 2 < radius * radius) was.push(p);
            const out = bl(x, y, z, energy, radius, opts);
            for (const p of was) if (p.mode === 'dead' && p.death) p.death.cause = 'explosion';
            const list = [];
            if (pp.pedFigs) for (const e of pp.pedFigs.values()) list.push(e);
            if (pp.officerFigs) for (const e of pp.officerFigs.values()) list.push(e);
            if (pp.actors) for (const a of pp.actors) list.push(a);
            list.push(pp.playerRag);
            R.blast(x, y, z, energy, radius, list);
            return out;
        };
    }
}
