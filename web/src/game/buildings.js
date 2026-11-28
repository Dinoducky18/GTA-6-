// Everything about buildings in one place for the game to switch on: interiors that can
// be walked into (world/interiors), the things to do in them, the destruction of
// buildings (destruction.js), explosives (explosives.js), the special places and their
// dots on the maps (places.js), the car dealers (dealer.js) and the walk-in gun store
// (gunstore.js).
//
// What other code can reach afterwards:
//   game.interiors     open buildings, floors, tills and safes (world/interiors/interiors.js)
//   game.destruction   damageAt, ignite, stateOf, blast, onDamage (destruction.js)
//   game.explosives    throwGrenade(), pumps (explosives.js)
//   game.ordnance      thrown and placed explosives, launchers, smoke (ordnance.js)
//   game.places        list of { kind, name, id, x, z }; home() (places.js)
//   game.dealers       list, buy, sell, owned (dealer.js)
//   game.gunstore      stores (gunstore.js)
//   game.panel         the small window used indoors (panel.js)

import { Interiors } from '../world/interiors/interiors.js';
import { Interact } from '../world/interiors/interact.js';
import { Destruction } from './destruction.js';
import { Explosives } from './explosives.js';
import { Ordnance } from './ordnance.js';
import { Places } from './places.js';
import { Dealers } from './dealer.js';
import { GunStore } from './gunstore.js';
import { Panel } from './panel.js';
import * as THREE from 'three';
import { GeoBuf } from '../world/interiors/shell.js';
import { makeInstanced } from '../world/nearfield.js';

export function installBuildings(game) {
    game.panel = new Panel(game);
    const I = game.interiors = new Interiors(game);
    game.destruction = new Destruction(game);
    I.interact = new Interact(I);
    game.places = new Places(game);
    game.dealers = new Dealers(game, game.places);
    game.gunstore = new GunStore(game, game.places);
    game.explosives = new Explosives(game);
    game.ordnance = new Ordnance(game);       // grenades, charges, mines, launchers
    // fire, a blast or a room's lamp borrows the idle headlight lamp (destructfx.js lend())
    game.lendLamp = (l) => game.destruction.fx.lend(l);
    // (the showroom's cars go on arriving while a car's page is open)
    game.dealers.modal = true;
    // after everything else has moved: the player's place decides what is open
    game.systems.push(
        { perfName: 'buildings', update: (dt, g) => { I.update(dt, g); g.destruction.update(dt); }, modal: true },
        game.explosives, game.ordnance, game.dealers, game.places,
    );
    game.scene.add(warmGroup(game));
    // the building kit (world/kit/) draws only what still stands of a damaged building
    const kit = game.world.city && game.world.city.kit, D = game.destruction;
    if (kit) {
        kit.stateOf = (b) => {
            if (!D.states.size) return null;
            const id = I.reg.at(b.x, b.z, 0);
            if (id < 0 || !D.states.has(id)) return null;
            const st = D.stateOf(id);
            if (st.ruin) return { ruin: true };
            if (st.standing >= st.storeys) return null;
            const B = I.reg.cache.get(id), fl = B && B.storeys[st.standing];
            if (!fl) return null;
            const height = fl.floor - (b.y0 + b.bury);
            return height < 2.5 ? { ruin: true } : { height };
        };
        D.onDamage.push((ev) => {
            if (!ev.collapsed && !ev.ruin) return;
            const B = I.reg.cache.get(ev.id);
            if (B && B.parts) for (const p of B.parts) kit.invalidate(p.b); else kit.invalidate(ev.id);
        });
    }
    return I;
}

// One small hidden mesh for every kind of material the buildings draw with that is not
// in the scene from the start (rooms, glass, cracks and soot, showroom cars, signs over
// doors). game.warmShaders() shows hidden things while it compiles, so their programs
// are made behind the loading screen and none is compiled during play. Hidden, they cost
// nothing to draw.
function warmGroup(game) {
    const I = game.interiors, grp = new THREE.Group();
    grp.name = 'buildings:warm';
    grp.visible = false;
    const G = new GeoBuf();
    G.box(0, 0, 0, 0.01, 0.01, 0.01, 0xffffff);
    const geo = G.geometry();
    const add = (m) => { m.frustumCulled = false; m.castShadow = false; grp.add(m); };
    add(new THREE.Mesh(geo, I.matStruct));
    add(new THREE.Mesh(geo, I.matGlass));
    add(makeInstanced(geo.clone(), I.matProp, 1, true, [{ name: 'aLamp', size: 1 }]));
    if (game.destruction.overlayMat) add(new THREE.Mesh(geo, game.destruction.overlayMat));
    const D = game.dealers;
    if (D) { add(new THREE.Mesh(geo, D.glassMat)); add(new THREE.Mesh(geo, D.wheelMat)); }
    // the lettering over a door (places.js): a texture, not lit
    const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    tex.needsUpdate = true;
    add(new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })));
    return grp;
}
