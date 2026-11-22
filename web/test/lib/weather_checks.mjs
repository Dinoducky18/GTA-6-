// The checks on the weather and the disasters, run in a browser against a game that is
// being played. Used by web/test/smoke.mjs (as one of its sections) and by
// web/test/weather.mjs (on their own, with screenshots and the draw-call numbers).
//
//   - the weather state changes over time and between places; the forecast is there and
//     the weather radio says something; the HUD shows the weather
//   - rain wets the road (the ground material's wetness) and lowers the grip the car's
//     tyres get; the ground dries again
//   - snow settles (depth on the ground grid, the snow map the materials read, a whiter
//     picture) and melts
//   - each of the six disasters can be started, warns, does harm to a parked car or to
//     street furniture, ends, and leaves the world as it was (sea level, weather setting,
//     its own meshes removed)
// Frames are slow in a software renderer, so time is hurried along: the simulation is
// stepped by hand (sim.advance), the disasters run at game.disasters.rate, and nothing
// is drawn while the checks run (game.noDraw) except the two pictures the snow check
// compares. t.parts (a list of 'state', 'rain', 'snow' and the disasters' names) runs
// only those; without it everything runs.

export async function weatherChecks(page, t) {
    const { check, log } = t;
    const shot = t.shot || (async () => {});
    const opts = t.opts || {};
    const part = (name) => !t.parts || t.parts.includes(name);
    // wait for so many seconds of game time (and a few frames): frames may be fast or slow
    const settle = async (secs, frames = 3) => {
        const at = await page.evaluate(() => [window.__NH.realTime, window.__NH.stats.frames]);
        await page.waitForFunction(([t0, f0, secs, frames]) => { const g = window.__NH; return g.stopped || (g.realTime >= t0 + secs && g.stats.frames >= f0 + frames); }, [at[0], at[1], secs, frames], { timeout: 240000 });
    };

    // ---------------------------------------------------------------- set the stage
    const stage = await page.evaluate(() => {
        const g = window.__NH, w = g.world.weather;
        g.wxTest = { hour: g.hour, setting: w.setting, day: g.settings.dayMinutes, freq: g.settings.disasters, debugCam: g.debugCam, noDraw: g.noDraw };
        g.noDraw = true;
        g.settings.dayMinutes = 48; g.settings.disasters = 'off'; g.disasters.applySettings(); g.disasters.testNoHurt = true;
        if (g.police) g.police.wanted = 0;
        if (g.weapons) { g.weapons.health = 100; }
        return { has: !!(g.wx && g.disasters && w.sim), mode: g.mode, kinds: g.disasters ? g.disasters.kinds() : [], rows: [...document.querySelectorAll('#settingsform label')].map((l) => l.textContent).filter((s) => /Weather|Season|Disasters|disaster/.test(s)), buttons: document.querySelectorAll('.wxtriggers button').length };
    });
    check(stage.has, 'the game has no weather simulation (game.wx, game.disasters, world.weather.sim)');
    if (!stage.has) return;
    check(stage.rows.length === 4 && stage.buttons === 7, `the settings do not show the weather, the season, the disasters and the six buttons that start one (${JSON.stringify(stage)})`);

    // ---------------------------------------------------------------- it changes, in time and in space
    if (part('state')) {
    const dyn = await page.evaluate(() => {
        const g = window.__NH, w = g.world.weather, sim = w.sim, b = sim.bounds, p = g.playerPos();
        w.setting = 'auto'; w.set('auto', true);
        const far = { x: p.x > (b.x0 + b.x1) / 2 ? b.x0 + 500 : b.x1 - 500, z: p.z > (b.z0 + b.z1) / 2 ? b.z0 + 500 : b.z1 - 500 };
        const kinds = {}, o = {};
        let differ = 0, rainHere = 0, rainThere = 0, onlyOne = 0, tmin = 99, tmax = -99, pmin = 9999, pmax = 0, wmax = 0, n = 0;
        for (let h = 0; h < 72; h += 0.5) {
            sim.advance(0.5, (g.hour + h) % 24);
            const a = { ...sim.sample(p.x, p.z, o) }, c = { ...sim.sample(far.x, far.z, o) };
            kinds[a.kind] = 1; kinds[c.kind] = 1;
            if (a.kind !== c.kind) differ++;
            if (a.precip > 0.1) rainHere++;
            if (c.precip > 0.1) rainThere++;
            if ((a.precip > 0.1) !== (c.precip > 0.1)) onlyOne++;
            tmin = Math.min(tmin, a.temp); tmax = Math.max(tmax, a.temp); pmin = Math.min(pmin, a.pressure); pmax = Math.max(pmax, a.pressure); wmax = Math.max(wmax, a.wind);
            n++;
        }
        sim.step(0.001, 15); const day = sim.sample(p.x, p.z, o).temp;
        sim.step(0.001, 4); const night = sim.sample(p.x, p.z, o).temp;
        const fc = sim.forecast(p.x, p.z, 24);
        return { kinds: Object.keys(kinds), differ, n, rainHere, rainThere, onlyOne, tmin, tmax, pmin, pmax, wmax, day, night, fc: fc.length, systems: sim.systems.length, cell: Math.round(sim.cell), grid: [sim.gw, sim.gh], dist: Math.round(Math.hypot(far.x - p.x, far.z - p.z)) };
    });
    log(`weather over 72 game hours: ${dyn.kinds.join(', ')}; ${dyn.tmin.toFixed(0)} to ${dyn.tmax.toFixed(0)} C, ${dyn.pmin.toFixed(0)} to ${dyn.pmax.toFixed(0)} hPa, wind up to ${(dyn.wmax * 3.6).toFixed(0)} km/h; two places ${dyn.dist} m apart differ in ${dyn.differ} of ${dyn.n} samples, rain in only one of them in ${dyn.onlyOne}; ground grid ${dyn.grid.join(' x ')} of ${dyn.cell} m`);
    check(dyn.kinds.length >= 3 && dyn.tmax - dyn.tmin > 4 && dyn.pmax - dyn.pmin > 3, `the weather does not change over three game days (${JSON.stringify(dyn)})`);
    check(dyn.differ > 4 && dyn.onlyOne > 0, `the weather is the same in two places ${dyn.dist} m apart (${JSON.stringify(dyn)})`);
    check(dyn.day - dyn.night > 3, `the afternoon is not warmer than the small hours (${dyn.day.toFixed(1)} against ${dyn.night.toFixed(1)} C)`);
    check(dyn.fc === 24, `the forecast has ${dyn.fc} hours, not 24`);

    // the HUD, the bulletin, the forecast beside the map
    await page.evaluate(() => { const g = window.__NH; g.hour = 13; g.wx.forecast.lastBulletin = -99; g.wx.forecast.forceFirst = true; });
    await settle(0.3);
    const hud = await page.evaluate(() => { const g = window.__NH; return { clock: document.getElementById('clock').textContent, radio: document.getElementById('wxradio').textContent, label: g.world.weather.label }; });
    check(/\d\d:\d\d\s+\S.*\u00b0C/.test(hud.clock), `the HUD does not show the weather with the time ("${hud.clock}")`);
    check(/^Weather radio: .{20,}/.test(hud.radio), `the weather radio says nothing ("${hud.radio}")`);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__NH.state === 'paused', null, { timeout: 60000 });
    await settle(0.2, 2);
    const fcui = await page.evaluate(() => {
        const g = window.__NH, c = document.getElementById('wxforecast'), r = c.getBoundingClientRect();
        const px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let ink = 0;
        for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] > 380) ink++;
        return { rows: (g.wx.forecast.rows || []).length, ink, bottom: Math.round(r.bottom), right: Math.round(r.right), vh: window.innerHeight, vw: window.innerWidth, w: Math.round(r.width), note: document.getElementById('wxnote').textContent };
    });
    if (t.shot) { await page.evaluate(() => { window.__NH.noDraw = false; }); await settle(0.05, 2); await shot('wx_forecast'); await page.evaluate(() => { window.__NH.noDraw = true; }); }
    check(fcui.rows === 8 && fcui.ink > 400 && fcui.w > 150 && /^Now: /.test(fcui.note), `the pause menu shows no forecast (${JSON.stringify(fcui)})`);
    // (in a window too small for the pause menu itself there is nothing to ask)
    if (fcui.vh >= 500) check(fcui.bottom <= fcui.vh + 1 && fcui.right <= fcui.vw + 1, `the forecast is off the screen (${JSON.stringify(fcui)})`);
    await page.keyboard.press('KeyM');
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 60000 });
    }

    // ---------------------------------------------------------------- rain wets the road and lowers grip
    if (part('rain')) {
    const grip = async () => page.evaluate(() => {
        const g = window.__NH, w = g.world.weather, p = g.playerPos();
        const mat = g.world.city.materials.wet;
        const car = g.vehicles.find((v) => v.type === 'car' && v.surfaceGrip);
        // a place well above the beach (sand costs grip too)
        return { wet: w.wet, sim: w.ground.wet, puddle: w.puddle, uWet: mat.length ? mat[mat.length - 1].userData.uWet.value : -1, gripK: w.gripK, tyre: car ? car.surfaceGrip(p.x, p.z) : -1, rain: w.rain, streaks: g.world.rain.geo.instanceCount, kind: w.kind, snow: w.snowDepth, ice: w.ice };
    });
    await page.evaluate(() => { const g = window.__NH, w = g.world.weather; g.hour = 13; w.season = 'summer'; g.settings.season = 'summer'; w.setting = 'clear'; w.set('clear', true); });
    await settle(0.4);
    const dry = await grip();
    // (not at once: the rain is switched on and the simulation run for an hour)
    await page.evaluate(() => { const g = window.__NH, w = g.world.weather; w.setting = 'rain'; w.set('rain', false); w.sim.advance(1.0, 13); });
    await settle(1.5);
    const wet = await grip();
    if (t.shot) { await page.evaluate(() => { window.__NH.noDraw = false; }); await settle(0.05, 2); await shot('wx_rain'); await page.evaluate(() => { window.__NH.noDraw = true; }); }
    log(`rain: road wetness ${dry.uWet.toFixed(2)} -> ${wet.uWet.toFixed(2)}, puddles ${wet.puddle.toFixed(2)}, tyre grip ${dry.tyre.toFixed(2)} -> ${wet.tyre.toFixed(2)}, ${wet.streaks} streaks`);
    check(dry.uWet < 0.05 && dry.gripK > 0.98, `the road is wet under a clear sky (${JSON.stringify(dry)})`);
    check(wet.uWet > 0.8 && wet.sim > 0.8 && wet.puddle > 0.2 && wet.streaks > 100, `an hour of rain does not wet the road (${JSON.stringify(wet)})`);
    check(wet.tyre < dry.tyre * 0.86 && wet.gripK < 0.86, `a wet road does not lower the grip (${dry.tyre.toFixed(3)} dry, ${wet.tyre.toFixed(3)} wet)`);
    await page.evaluate(() => { const g = window.__NH, w = g.world.weather; w.setting = 'clear'; w.set('clear', false); w.sim.advance(12, 9); });
    await settle(0.8);
    const dried = await grip();
    check(dried.uWet < 0.1 && dried.tyre > wet.tyre * 1.1, `the road does not dry in twelve clear hours (${JSON.stringify(dried)})`);

    }

    // ---------------------------------------------------------------- snow settles and melts
    if (part('snow')) {
    const lum = () => page.evaluate(() => {
        // mean brightness of the lower half of the picture
        const g = window.__NH, r = g.renderer, gl = r.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, hh = Math.floor(h / 2);
        const a = new Uint8Array(w * hh * 4);
        r.render(g.scene, g.camera); gl.readPixels(0, 0, w, hh, gl.RGBA, gl.UNSIGNED_BYTE, a);
        let s = 0;
        for (let i = 0; i < a.length; i += 16) s += a[i] + a[i + 1] + a[i + 2];
        return s / (a.length / 16) / 3;
    });
    await page.evaluate(() => { const g = window.__NH, p = g.playerPos(); g.hour = 13; g.debugCam = { x: p.x + 3, y: p.y + 7, z: p.z - 10, yaw: 0.3, pitch: -0.45 }; });
    await settle(0.3);
    const lumBare = await lum();
    await page.evaluate(() => { const g = window.__NH, w = g.world.weather; w.season = 'winter'; w.sim.season = 'winter'; g.settings.season = 'winter'; w.setting = 'snow'; w.set('snow', false); w.sim.advance(3, 13); });
    await settle(1.5);
    const snow = await page.evaluate(() => { const g = window.__NH, w = g.world.weather, c = w.cover; return { depth: w.snowDepth, max: c.maxSnow, on: c.uniforms.uWxOn.value, flakes: w.precip.snow.geo.instanceCount, gripK: w.gripK, kind: w.kind, temp: w.temp, patched: c.patched, map: c.map.image.data[w.sim.cellAt(g.playerPos().x, g.playerPos().z) * 4] }; });
    const lumSnow = await lum();
    if (t.shot) { await page.evaluate(() => { window.__NH.noDraw = false; }); await settle(0.05, 2); await shot('wx_snow'); await page.evaluate(() => { window.__NH.noDraw = true; }); }
    log(`snow: ${snow.depth.toFixed(1)} cm on the ground after three hours, ${snow.flakes} flakes, ${snow.patched} materials take it, picture ${lumBare.toFixed(0)} -> ${lumSnow.toFixed(0)}, grip ${snow.gripK.toFixed(2)}`);
    check(snow.kind === 'snow' && snow.depth > 4 && snow.max > 4 && snow.on === 1 && snow.map > 40 && snow.flakes > 100, `snow does not settle (${JSON.stringify(snow)})`);
    check(lumSnow > lumBare + 18, `settled snow does not whiten the picture (${lumBare.toFixed(1)} -> ${lumSnow.toFixed(1)})`);
    check(snow.gripK < 0.8, `snow on the road does not lower the grip (${snow.gripK.toFixed(2)})`);
    // (the sim takes the season from the weather once a frame: it is given here at once, before the hours are run)
    await page.evaluate(() => { const g = window.__NH, w = g.world.weather; w.season = 'summer'; w.sim.season = 'summer'; g.settings.season = 'summer'; w.setting = 'clear'; w.set('clear', false); w.sim.advance(10, 9); g.hour = 13; });
    await settle(1.2);
    // (on the mountains of a large map it may stay: the air is colder up there; below 500 m it has to go)
    const melted = await page.evaluate(() => { const w = window.__NH.world.weather, sim = w.sim; let low = 0, top = 0, topAlt = 0, tk = -1; for (let k = 0; k < sim.snowD.length; k++) { const d = sim.snowD[k]; if (sim.alt[k] < 500) low = Math.max(low, d); if (d > top) { top = d; topAlt = sim.alt[k]; tk = k; } } const o = {}; if (tk >= 0) { const b = sim.bounds; sim.sample(b.x0 + (tk % sim.gw + 0.5) * sim.cell, b.z0 + (Math.floor(tk / sim.gw) + 0.5) * sim.cell, o, sim.alt[tk]); } return { depth: w.snowDepth, max: w.cover.maxSnow, low, topAlt: Math.round(topAlt), on: w.cover.uniforms.uWxOn.value, cell: tk, rowLag: tk >= 0 ? +(sim.t - sim.rowT[Math.floor(tk / sim.gw)]).toFixed(2) : 0, temp: o.temp, kind: o.kind, gh: sim.gh, row: tk >= 0 ? Math.floor(tk / sim.gw) : -1, probe: tk >= 0 && top > 0.5 ? (() => { const b0 = sim.snowD[tk]; sim.groundRow(Math.floor(tk / sim.gw), 0.5); return { before: b0, after: sim.snowD[tk], T: sim._g.temp, snow: sim._g.snow, rain: sim._g.rain }; })() : null }; });
    log(`snow after ten summer hours: ${melted.depth.toFixed(1)} cm here, ${melted.low.toFixed(1)} cm at most below 500 m, ${melted.max.toFixed(1)} cm at most (at ${melted.topAlt} m)`);
    check(melted.depth < 0.5 && melted.low < 0.5, `the snow does not melt in ten summer hours (${JSON.stringify(melted)})`);

    }

    // ---------------------------------------------------------------- the six disasters
    const before = await page.evaluate(() => { const g = window.__NH, w = g.world.weather; g.wxTest.kids = new Set(g.scene.children); w.set('clear', true); w.setting = 'clear'; g.hour = 14; return { meshes: g.scene.children.length, sea: w.seaRise }; });
    for (const kind of stage.kinds) {
        if (!part(kind)) continue;
        const start = await page.evaluate((kind) => {
            const g = window.__NH, D = g.disasters, p = g.playerPos(), w = g.world.weather;
            if (g.weapons) { g.weapons.health = 100; g.weapons.down = false; }
            // a parked car a little way off for the tornado to go over; the others happen where the player is
            let aim = null;
            if (kind === 'tornado') {
                let bd = 1e9;
                for (const b of g.parked.buckets.values()) for (const c of b) { if (c.taken) continue; const d = Math.hypot(c.x - p.x, c.z - p.z); if (d > 150 && d < bd) { bd = d; aim = c; } }
            }
            const o = { warn: 2 };
            if (aim) Object.assign(o, { x: aim.x, z: aim.z, dist: 60, miss: 0, speed: 5, life: 40 });
            const d = D.trigger(kind, o);
            D.rate = 30;
            g.wxTest.props0 = g.debris.items.length;
            return { ok: !!d, phase: d && d.phase, alert: document.getElementById('wxalert').textContent, opacity: document.getElementById('wxalert').style.opacity, aim: aim ? Math.round(Math.hypot(aim.x - p.x, aim.z - p.z)) : 0, parkedNear: g.world.colliders.query(p.x, p.z, 60).filter((c) => c.parked && !c.parked.taken).length };
        }, kind);
        check(start.ok && start.phase === 'warning' && start.alert.length > 10 && start.opacity === '1', `${kind}: it does not start with a warning (${JSON.stringify(start)})`);
        // run it: note the worst while it lasts, stop when it is in the history
        let peak = { cars: 0, props: 0, dented: 0, sea: 0, fix: '', burning: 0, shake: 0, snow: 0, wind: 0, alerts: 0, sites: 0, shot: false };
        let ended = null;
        for (let i = 0; i < 220 && !ended; i++) {
            await settle(0.3, 2);
            const s = await page.evaluate((kind) => {
                const g = window.__NH, D = g.disasters, w = g.world.weather, d = D.find(kind);
                const dented = g.vehicles.filter((v) => v.npc && v.damage > 0.02).length;
                const h = D.history.find((x) => x.kind === kind);
                return { phase: d ? d.phase : 'gone', t: d ? d.t : 0, harm: d ? d.harm : h ? h.harm : null, dented, props: g.debris.items.length, sea: Math.max(w.seaRise, w.flood ? w.flood.depth : 0), fix: w.sim.fix || '', burning: D.fire.burning.length, shake: D.shake, snow: w.snowDepth, wind: w.windSpeed, alerts: g.wx.forecast.alerts.length, sites: D.response.sites.length, ended: !!h, mode: w.mode };
            }, kind);
            if (s.harm) { peak.cars = Math.max(peak.cars, s.harm.cars); peak.props = Math.max(peak.props, s.harm.props); }
            peak.dented = Math.max(peak.dented, s.dented); peak.sea = Math.max(peak.sea, s.sea); peak.burning = Math.max(peak.burning, s.burning); peak.shake = Math.max(peak.shake, s.shake);
            peak.snow = Math.max(peak.snow, s.snow); peak.wind = Math.max(peak.wind, s.wind); peak.alerts = Math.max(peak.alerts, s.alerts); peak.sites = Math.max(peak.sites, s.sites);
            if (s.fix && !peak.fix.includes(s.fix)) peak.fix += s.fix + ' ';
            if (s.phase === 'active' && !peak.shot && s.t > 20 && opts.shots) { peak.shot = true; await page.evaluate(() => { const g = window.__NH; g.disasters.rate = 0.001; g.noDraw = false; }); await settle(0.1, 3); await shot(`wx_${kind}`); await page.evaluate(() => { const g = window.__NH; g.disasters.rate = 30; g.noDraw = true; }); }
            if (s.ended) ended = s;
        }
        const end = await page.evaluate((kind) => {
            const g = window.__NH, D = g.disasters, w = g.world.weather;
            D.rate = 1;
            // (the cars it woke are cleared away, so that the next one may wake its own)
            for (const v of g.vehicles.slice()) if (v.npc && v !== g.vehicle) g.removeVehicle(v);
            return { active: D.active.length, sea: Math.max(w.seaRise, w.flood ? 1 : 0), fix: w.sim.fix, sites: D.response.sites.length, barriers: D.response.mesh.count, burning: D.fire.burning.length, health: g.weapons ? g.weapons.health : 100, hist: D.history.filter((x) => x.kind === kind).length };
        }, kind);
        log(`${kind}: harm ${JSON.stringify(ended ? ended.harm : null)}, ${peak.dented} woken car(s) dented, sea +${peak.sea.toFixed(1)} m, wind ${(peak.wind * 3.6).toFixed(0)} km/h, snow ${peak.snow.toFixed(0)} cm, ${peak.burning} cells burning at most, response sites ${peak.sites}`);
        check(!!ended, `${kind}: it did not end`);
        check(peak.cars + peak.props > 0, `${kind}: it did no harm to a car or to street furniture (${JSON.stringify(peak)})`);
        check(peak.alerts > 0, `${kind}: the forecast listed no warning`);
        check(end.active === 0 && end.sea < 0.01 && end.sites === 0 && end.barriers === 0, `${kind}: it left something behind (${JSON.stringify(end)})`);
        if (kind === 'tornado' || kind === 'earthquake') check(peak.dented > 0 || peak.props > 0, `${kind}: no dented car and no broken street furniture to see (${JSON.stringify(peak)})`);
        if (kind === 'hurricane') check(peak.fix.includes('hurricane') && peak.wind > 25 && peak.sea > 1, `hurricane: no gale and no surge (${JSON.stringify(peak)})`);
        if (kind === 'earthquake') check(ended && ended.harm.shake > 0.3, `earthquake: the ground did not shake (${JSON.stringify(ended && ended.harm)})`);
        if (kind === 'flood') check(peak.sea > 1.5, `flood: the water did not rise (${JSON.stringify(peak)})`);
        if (kind === 'wildfire') check(peak.burning >= 3 && end.burning === 0, `wildfire: it did not spread or did not go out (${JSON.stringify(peak)}, ${end.burning} still burning)`);
        if (kind === 'blizzard') check(peak.fix.includes('blizzard') && peak.snow > 20, `blizzard: no deep snow (${JSON.stringify(peak)})`);
    }
    if (part('wildfire')) {
        const scar = await page.evaluate(() => { const g = window.__NH; return { burnt: g.world.weather.cover.burnt, total: g.disasters.fire.total }; });
        check(scar.burnt > 0 && scar.total > 0, `the wildfire left no burnt ground (${JSON.stringify(scar)})`);
        // the crime system's fire (crime/fire.js) is the same fire: a small one on dry grass grows into a
        // wildfire, a lightning strike near the player sets a tree alight, a wildfire sets a car near the player alight
        const link = await page.evaluate(() => {
            const g = window.__NH, D = g.disasters, F = D.fire, small = F.small, w = g.world.weather, p = g.playerPos();
            if (!small) return { none: true };
            small.clear();      // (what the wildfire above left burning)
            g.settings.disasters = 'rare'; D.applySettings(); D.cooldown = 99;
            // (somewhere with plenty to burn; where the start is in town, a patch of it is made)
            let spot = F.fuelSpot(p.x, p.z, 40, 400), made = false;
            if (!spot) { spot = { x: p.x + 70, z: p.z + 70 }; made = true; }
            const kc = F.idx(spot.x, spot.z);
            if (kc >= 0) { if (F.state[kc] !== 1) F.state[kc] = 0; F.fuelOf(kc); F.fuel[kc] = Math.max(F.fuel[kc], 0.6); }
            const sim = w.sim, k0 = sim.cellAt(spot.x, spot.z);
            for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const q = k0 + j * sim.gw + i; if (q >= 0 && q < sim.dry.length) { sim.dry[q] = 0.9; sim.wet[q] = 0; sim.snowD[q] = 0; } }
            const n = small.add(spot.x, g.world.groundAt(spot.x, spot.z), spot.z, { kind: 'ground', r: 1.1, fuel: 30, by: 'test' });
            let grew = false, cause = '';
            for (let i = 0; i < 20 && !grew; i++) { n.age = 5; n.wild = false; F.fromSmall(g); const d = D.find('wildfire'); if (d) { grew = true; cause = d.o.cause; } }
            // a car in the flames near the player catches through crime/fire.js
            let carLit = false;
            const car = g.spawnCar('police', p.x + 12, p.z + 12, 0, {});
            car.npc = true;
            carLit = F.lightThing('car', car) && !!car.fire;
            // lightning at a tree near the player
            let treeLit = false;
            const t = small.treeNear(p.x, p.z, 250);
            if (t) { const f0 = D.strikeFires || 0; for (let i = 0; i < 12 && (D.strikeFires || 0) === f0; i++) D.lightning(t.x + 0.5, t.z, 60); treeLit = (D.strikeFires || 0) > f0 && small.nodes.some((m) => m.kind === 'tree' && m.by === 'lightning'); }
            // put it all out
            D.endAll(); for (const k of F.burning) F.left[k] = 0;
            small.clear(); g.removeVehicle(car);
            g.settings.disasters = 'off'; D.applySettings();
            return { made, grew, cause, carLit, tree: !!t, treeLit };
        });
        log(`fire shared with the crime system: ${JSON.stringify(link)}`);
        check(link.none || (link.grew && link.carLit && (!link.tree || link.treeLit)), `the wildfire and the crime system's fire are not one fire (${JSON.stringify(link)})`);
        await settle(1, 3);
        const out = await page.evaluate(() => { const g = window.__NH, D = g.disasters; D.endAll(); return { burning: D.fire.burning.length, small: g.crimes && g.crimes.fire ? g.crimes.fire.nodes.length : 0 }; });
        check(out.burning === 0, `the fire started from a small one did not go out (${JSON.stringify(out)})`);
    }

    // ---------------------------------------------------------------- put the game back as it was
    const after = await page.evaluate(() => {
        const g = window.__NH, w = g.world.weather, T = g.wxTest;
        g.disasters.endAll(); g.disasters.rate = 1; g.disasters.testNoHurt = false;
        g.settings.dayMinutes = T.day; g.settings.disasters = T.freq; g.disasters.applySettings(); g.disasters.cooldown = 99;
        g.settings.season = 'auto'; w.season = 'auto';
        w.sim.hold('clear', true); w.setting = T.setting; w.set(T.setting === 'auto' ? 'clear' : T.setting, true);
        g.hour = T.hour; g.debugCam = T.debugCam;
        if (g.weapons) { g.weapons.health = 100; }
        if (g.police) g.police.wanted = 0;
        for (const v of g.vehicles.slice()) if (v.npc && v !== g.vehicle) g.removeVehicle(v);
        if (g.vehicle && g.vehicle.type === 'car') g.resetVehicle(true);
        g.noDraw = T.noDraw;
        const added = {};
        for (const c of g.scene.children) if (!T.kids.has(c)) { const k = c.userData && c.userData.debris ? 'debris' : (c.type + (c.name ? ':' + c.name : '')); added[k] = (added[k] || 0) + 1; }
        return { added, sea: w.seaRise, meshes: g.scene.children.length, audio: g.wx.audio ? (g.wx.audio.failed || 'ok') : 'none' };
    });
    await settle(0.3);
    check(after.sea === 0, `the sea is still ${after.sea} m up after the disasters`);
    check(after.audio === 'ok' || after.audio === 'none', `the weather's sound could not be built (${after.audio})`);
    log(`weather checks done (scene objects ${before.meshes} -> ${after.meshes}: ${JSON.stringify(after.added)}, weather sound: ${after.audio})`);
}
