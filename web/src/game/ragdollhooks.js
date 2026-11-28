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
                const imp = R.impulse(W.stats);
                const l = Math.hypot(dx, dz) || 1;
                R.lastShot = { fig: e.fig, h: H.y - (H.ref.y || 0), dx: dx / l, dz: dz / l, imp, t: game.realTime || 0 };
                // already a falling or lying body: the bullet pushes the point it struck
                if (e.rag) { const r = R.wake(e); if (r) r.hit(H.x, H.y, H.z, dx, dy, dz, imp); }
            }
            return out;
        };
    }
    if (D && D.blast) {
        const bl = D.blast.bind(D);
        D.blast = (x, y, z, energy = 500, radius = 7, opts = {}) => {
            const out = bl(x, y, z, energy, radius, opts);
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
