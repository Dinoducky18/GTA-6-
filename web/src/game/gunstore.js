// Harbor Arms as a shop you walk round. The building by each of the map's gun shop spots
// is fitted out as a gun store (world/interiors/floorplan.js: racks on the walls, glass
// cases, the counter with the shop keeper, the gunsmith's bench, the door to the range)
// and each of those things opens the page of the old shop that belongs to it: a rack
// its class of guns, a case the pistols, revolvers or submachine guns, the shelves the
// ammunition, the locker the body armour, the bench the gunsmith, the yellow door the
// range. Buying, fitting parts and the range are the shop's own code (gunshop.js),
// unchanged.

import { CLASSES } from '../data/guns.js';

export class GunStore {
    constructor(game, places) {
        this.game = game;
        const I = game.interiors, H = I.handlers, shop = game.gunshop;
        Object.defineProperty(this, 'stores', { get: () => places.of('gunstore') });
        this.places = places;
        // the old markers stay as the dots on the maps; each moves to its shop's door when the shop is found
        for (const m of shop.markers) { m.hint = `${m.name}: the shop is in the building beside you, walk in`; m.use = () => game.ui.message('Walk in: the racks, the counter, the gunsmith and the range are inside', 3); }
        places.onPlace.push((st) => {
            if (st.kind !== 'gunstore') return;
            const m = shop.markers.find((x) => x.name === st.name && !x.store) || shop.markers.find((x) => !x.store);
            if (!m) return;
            m.x = st.x; m.z = st.z; m.y = game.world.groundAt(st.x, st.z) + 0.1;
            // (no ring on the pavement any more: the shop has a door)
            if (m.ring.parent) m.ring.parent.remove(m.ring);
            if (m.beam.parent) m.beam.parent.remove(m.beam);
            m.ring.visible = false; m.beam.visible = false;
            m.store = st;
            m.r = 1.6;
            m.hint = `${st.name}: the door is open, walk in (guns, ammunition, gunsmith, shooting range)`;
            m.hintDrive = `${st.name}: get out and walk in`;
        });
        const cname = (id) => (CLASSES.find((c) => c.id === id) || { name: id }).name.toLowerCase();
        const open = (it, o, tab, cls) => this.open(it, o, tab, cls);
        H.gunrack = { label: (it) => `E: the ${cname(it.cls)} on this rack`, use: (it, o) => open(it, o, 'guns', it.cls) };
        H.guncase = { label: (it) => `E: the ${cname(['pistol', 'revolver', 'smg'][it.n || 0])} in this case`, use: (it, o) => open(it, o, 'guns', ['pistol', 'revolver', 'smg'][it.n || 0]) };
        H.guncounter = { label: (it, o) => `E: the counter of ${o.B.special ? o.B.special.name : 'Harbor Arms'} (every gun, ammunition, grenades)`, use: (it, o) => open(it, o, 'guns') };
        H.ammo = { label: () => 'E: ammunition, body armour, grenades', use: (it, o) => open(it, o, 'ammo') };
        H.armour = { label: () => 'E: body armour and first aid', use: (it, o) => open(it, o, 'ammo') };
        H.gunsmith = { label: () => 'E: the gunsmith\'s bench (sights, stocks, magazines, muzzles)', use: (it, o) => open(it, o, 'smith') };
        H.range = { label: () => 'E: through to the shooting range ($50 a round)', use: (it, o) => open(it, o, 'range') };
    }

    // Classes the shop has a rack or a case for (the others are sold at the counter).
    open(it, o, tab, cls) {
        const g = this.game, shop = g.gunshop;
        if (g.state !== 'playing' || g.mode !== 'foot') return;
        const name = o.B.special ? o.B.special.name : 'Harbor Arms';
        shop.walkIn = { x: it.x, y: it.y + 1.25, z: it.z };
        shop.open({ name, x: g.player.pos.x, z: g.player.pos.z });
        if (g.state !== 'gunshop') { shop.walkIn = null; return; }
        shop.tab = tab;
        if (cls && CLASSES.some((c) => c.id === cls)) shop.act({ do: 'cls', v: cls });
        else shop.render();
    }
}
