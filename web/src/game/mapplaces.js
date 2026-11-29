// Round 14: the places the maps did not show yet.
//
// The world plan already knows where the hospitals and the police stations are
// (world/lots.js, world/districts/: content.spots.hospitals and content.spots.police;
// jobs.js parks the ambulances and patrol cars there), but nothing put them on the maps.
// This adds them as two kinds of place ("Hospitals", "Police stations") in the legend's
// "Hospitals and police" group (ui/maps.js GROUPS). The list is made once; each call of
// blips() only pushes the same objects again (nothing is made on a frame).

const HOSPITAL = { name: 'Hospitals', kind: 'hospital', color: '#ff6b7a', icon: 'cross' };
const STATION = { name: 'Police stations', kind: 'police station', color: '#5b9bff', icon: 'shield' };

export function installMapPlaces(game) {
    const ui = game.ui;
    if (ui && ui.mapCategory) {
        ui.mapCategory('hospital', HOSPITAL);
        ui.mapCategory('station', STATION);
    }
    let list = null;
    const build = () => {
        const spots = game.world && game.world.content && game.world.content.spots;
        if (!spots) return null;
        const out = [];
        for (const s of spots.hospitals || []) out.push({ x: s.x, z: s.z, cat: 'hospital', icon: 'cross', color: HOSPITAL.color, size: 4.4, label: s.name || 'Hospital', kind: HOSPITAL.kind });
        for (const s of spots.police || []) out.push({ x: s.x, z: s.z, cat: 'station', icon: 'shield', color: STATION.color, size: 4.4, label: s.name || 'Police station', kind: STATION.kind });
        return out;
    };
    const sys = {
        perfName: 'map places',
        blips(out) {
            if (!list) list = build();
            if (!list) return;
            for (let i = 0; i < list.length; i++) out.push(list[i]);
        },
        // (for the tests: what is on the maps)
        places() { if (!list) list = build(); return list || []; },
    };
    game.systems.push(sys);
    game.mapPlaces = sys;
    return sys;
}
