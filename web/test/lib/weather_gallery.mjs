// Screenshots for looking at: every kind of weather by day, a thunderstorm at night with
// a strike on screen, and each disaster at its peak and in its aftermath. Used by
// `node web/test/weather.mjs --gallery` (add --only=tornado, --only=kinds ... for a part).
// Nothing is checked here; the pictures are for eyes. The game is not drawn while time is
// being passed (run), only for the pictures themselves (shot).

import { KIND_IDS } from '../../src/world/weather/sim.js';

export async function weatherGallery(page, t) {
    const { log, run, shot, hold, camAt } = t;
    const only = t.only ? t.only.replace('--only=', '') : '';
    const want = (name) => !only || only.split(',').includes(name);
    const state = (kind) => page.evaluate((kind) => { const g = window.__NH, d = g.disasters.find(kind); return d ? { phase: d.phase, t: d.t, x: d.x, z: d.z, speed: g.vehicle ? Math.round(g.vehicle.speed * 3.6) : -1, harm: d.harm, burning: g.disasters.fire.burning.length, site: d.site ? { x: d.site.x, z: d.site.z } : null } : { phase: 'gone', t: 0, burning: 0 }; }, kind);
    const rate = (r) => page.evaluate((r) => { window.__NH.disasters.rate = r; }, r);
    // run a disaster until `done(state)`, stepping fast; then nearly stop it
    const until = async (kind, done, fast = 12, max = 400) => {
        await rate(fast);
        let s = await state(kind);
        for (let i = 0; i < max && !done(s) && s.phase !== 'gone'; i++) { await run(0.25); s = await state(kind); }
        await rate(0.02);
        return s;
    };
    const tidy = async () => { await page.evaluate(() => { const g = window.__NH; g.disasters.endAll(); g.disasters.rate = 1; for (const v of g.vehicles.slice()) if (v.npc && v !== g.vehicle) g.removeVehicle(v); if (g.weapons) g.weapons.health = 100; }); await run(0.4); };
    // put the player's car somewhere chosen by rule: 'open' country with plenty to burn, the 'coast', or back where it 'start'ed
    const go = async (where) => { const r = await goNow(where); await run(0.5); return r; };       // (the car is where it was put a frame or two later)
    const goNow = (where) => page.evaluate((where) => {
        const g = window.__NH, plan = g.world.plan, w = g.world.weather, fire = g.disasters.fire;
        if (!g.wxHome) { const p = g.playerPos(); g.wxHome = { x: p.x, z: p.z }; }
        let best = null, bs = -1e9;
        if (where === 'start') best = { x: g.wxHome.x, z: g.wxHome.z, yaw: 0 };
        else for (const e of plan.edges) {
            const A = plan.nodes[e.a], B = plan.nodes[e.b], x = (A.x + B.x) / 2, z = (A.z + B.z) / 2, h = plan.heightAt(x, z);
            const s = where === 'open' ? fire.fuelAt(x + 30, z + 30) + fire.fuelAt(x - 30, z - 30) + (w.zones.classAt(x, z) === 0 ? 1 : 0) - Math.abs(h - 30) / 200 : (h > 1.6 && h < 3.2 ? 5 : 0) - Math.abs(h - 2.4) + (w.zones.classAt(x, z) !== 0 ? 1 : 0);
            if (s > bs) { bs = s; best = { x, z, yaw: Math.atan2(B.x - A.x, B.z - A.z) }; }
        }
        const v = g.vehicle || g.ownCar;
        if (g.parked) g.parked.clearAround(best.x, best.z, 6);
        v.place(best.x, g.world.groundAt(best.x, best.z), best.z, best.yaw);
        if (g.weapons) g.weapons.health = 100;
        g.disasters.testNoHurt = true;
        return { x: Math.round(best.x), z: Math.round(best.z), h: +plan.heightAt(best.x, best.z).toFixed(1), zone: w.zones.classAt(best.x, best.z) };
    }, where);
    const lookAt = (kind, dy, back, pitch) => page.evaluate(([kind, dy, back, pitch]) => {
        const g = window.__NH, d = g.disasters.find(kind), p = g.playerPos(), n = kind === 'wildfire' ? g.disasters.fire.near : d;
        const yaw = n ? Math.atan2(n.x - p.x, n.z - p.z) : 0;
        g.debugCam = { x: p.x - Math.sin(yaw) * back, y: p.y + dy, z: p.z - Math.cos(yaw) * back, yaw, pitch };
    }, [kind, dy, back, pitch]);
    await page.evaluate(() => { const g = window.__NH; g.settings.dayMinutes = 48; g.disasters.testNoHurt = true; });

    if (want('kinds')) {
        await camAt(3.2, 12, -0.12, -0.2);
        for (const k of KIND_IDS) {
            await page.evaluate((k) => { window.__NH.world.weather.season = k === 'snow' || k === 'sleet' ? 'winter' : 'summer'; }, k);
            await hold(k, k === 'fog' || k === 'mist' ? 7 : 13);
            if (k === 'snow' || k === 'sleet') await page.evaluate(() => { window.__NH.world.weather.sim.advance(1.5, 13); });
            await run(1.0);
            await shot(`wxk_${k}`);
        }
        await page.evaluate(() => { window.__NH.world.weather.season = 'summer'; });
    }
    if (want('effects')) {
        // umbrellas and spray in rain, the wiper in the bonnet view, coats in the cold, flags in a wind, headlamp beams in fog
        const near = (pick) => page.evaluate((pick) => {
            const g = window.__NH, cam = g.playerPos();
            let best = null, bd = 1e9;
            for (const p of g.peds.list) { if (pick === 'umbrella' ? !p.umbrella : !(p.wx && p.wx.coatOn)) continue; const d = Math.hypot(p.x - cam.x, p.z - cam.z); if (d < bd) { bd = d; best = p; } }
            if (!best) return null;
            g.debugCam = { x: best.x + Math.sin(best.yaw) * 3.6 + 0.8, y: best.y + 1.7, z: best.z + Math.cos(best.yaw) * 3.6, yaw: best.yaw + Math.PI, pitch: -0.05 };
            return { d: Math.round(bd), ups: g.wx.people.umbrellas, coats: g.wx.people.coats, peds: g.peds.list.length };
        }, pick);
        await page.evaluate(() => { window.__NH.debugCam = null; window.__NH.world.weather.season = 'summer'; });
        await hold('rain', 13);
        await run(3.0);
        for (let i = 0; i < 3; i++) { log(`  umbrella: ${JSON.stringify(await near('umbrella'))}`); await run(0.2); }
        await shot('wxe_umbrella');
        await page.evaluate(() => { window.__NH.debugCam = null; });
        await page.keyboard.down('KeyW');
        await run(3.6);
        await shot('wxe_spray');
        await page.keyboard.press('KeyC');
        await run(1.0);
        await shot('wxe_wiper');
        log(`  spray particles ${await page.evaluate(() => window.__NH.wx.fx.alive)}, wipers ${await page.evaluate(() => window.__NH.wx.wipers)}`);
        await page.keyboard.press('KeyC');
        await page.keyboard.up('KeyW');
        await page.evaluate(() => { const g = window.__NH; g.world.weather.season = 'winter'; if (g.vehicle) { g.vehicle.vel.set(0, 0, 0); } });
        await hold('snow', 13);
        await run(3.0);
        for (let i = 0; i < 3; i++) { log(`  coats: ${JSON.stringify(await near('coat'))}`); await run(0.2); }
        await shot('wxe_coats');
        await page.evaluate(() => { window.__NH.world.weather.season = 'summer'; });
        await hold('windy', 13);
        const fl = await page.evaluate(() => { const g = window.__NH, s = g.wx.flagSpots && g.wx.flagSpots[0]; if (!s) return 0; g.debugCam = { x: s.x - 9, y: s.y + 5, z: s.z - 12, yaw: 0.65, pitch: 0.05 }; return g.wx.flagCount; });
        await run(1.2);
        if (fl) await shot('wxe_flags');
        log(`  ${fl} flags`);
        await page.evaluate(() => { window.__NH.debugCam = null; });
        await hold('fog', 22);
        await run(1.4);
        await shot('wxe_fog_headlamps');
        log(`  beams ${await page.evaluate(() => window.__NH.wx.beamsOn)}`);
    }
    if (want('night')) {
        // a thunderstorm at night, with a strike close by held on screen
        await camAt(3.2, 12, -0.02, -0.2);
        await hold('storm', 23);
        await run(0.7);
        await shot('wxk_storm_night');
        await page.evaluate(() => { const g = window.__NH, w = g.world.weather, c = g.camera.position; g.timeScale = 0.01; w.strike(c.x + Math.sin(-0.2) * 300, c.z + Math.cos(-0.2) * 300); });
        await run(0.2);
        await shot('wxk_storm_night_flash');
        await page.evaluate(() => { window.__NH.timeScale = 0; });
    }
    if (want('tornado')) {
        log(`tornado in open country: ${JSON.stringify(await go('open'))}`);
        await hold('overcast', 15);
        await page.evaluate(() => { const g = window.__NH, p = g.playerPos(); g.disasters.trigger('tornado', { warn: 1, x: p.x, z: p.z, dist: 190, speed: 3, life: 80, miss: 30 }); });
        await until('tornado', (s) => s.phase === 'active' && s.t > 9, 1.5);
        await lookAt('tornado', 14, 40, 0.16);
        await run(1.7);
        await shot('wxd_tornado_peak');
        log(`  ${JSON.stringify(await state('tornado'))}`);
        const s = await until('tornado', (q) => q.phase === 'aftermath' && q.t > 3, 6);
        if (s.site) await page.evaluate((c) => { const g = window.__NH; g.debugCam = { x: c.x, y: g.world.groundAt(c.x, c.z) + 45, z: c.z - 70, yaw: 0, pitch: -0.6 }; }, s.site);
        await run(1.0);
        await shot('wxd_tornado_after');
        await tidy();
    }
    if (want('hurricane')) {
        log(`hurricane on the coast: ${JSON.stringify(await go('coast'))}`);
        await hold('overcast', 15);
        await page.evaluate(() => { window.__NH.disasters.trigger('hurricane', { warn: 1 }); });
        await until('hurricane', (s) => s.phase === 'active' && s.t > 60, 12);
        await camAt(4, 14, -0.1, 0.4);
        await run(3.6);
        await shot('wxd_hurricane_peak');
        log(`  ${JSON.stringify(await state('hurricane'))}`);
        await until('hurricane', (q) => q.phase === 'aftermath' && q.t > 8, 12);
        await run(1.4);
        await shot('wxd_hurricane_after');
        await tidy();
    }
    if (want('earthquake')) {
        await go('start');
        await hold('clear', 15);
        await page.evaluate(() => { window.__NH.disasters.trigger('earthquake', { warn: 1, mag: 1 }); });
        await camAt(9, 16, -0.5, -0.2);
        await until('earthquake', (s) => s.phase === 'active' && s.t > 8, 1.5);
        await run(0.7);
        await shot('wxd_earthquake_peak');
        log(`  ${JSON.stringify(await state('earthquake'))}`);
        const s = await until('earthquake', (q) => q.phase === 'aftermath' && q.t > 6, 4);
        if (s.site) await page.evaluate((c) => { const g = window.__NH; g.debugCam = { x: c.x, y: g.world.groundAt(c.x, c.z) + 30, z: c.z - 42, yaw: 0, pitch: -0.65 }; }, s.site);
        await run(1.0);
        await shot('wxd_earthquake_after');
        await tidy();
    }
    if (want('flood')) {
        await go('start');
        await hold('rain', 15);
        await page.evaluate(() => { window.__NH.disasters.trigger('flood', { warn: 1 }); });
        await camAt(9, 16, -0.4, -0.2);
        await until('flood', (s) => s.phase === 'active' && s.t > 55, 6);
        await run(2.4);
        await shot('wxd_flood_peak');
        log(`  ${JSON.stringify(await state('flood'))}`);
        await until('flood', (q) => q.phase === 'aftermath' && q.t > 75, 12);
        await run(1.2);
        await shot('wxd_flood_after');
        await tidy();
    }
    if (want('wildfire')) {
        log(`wildfire in open country: ${JSON.stringify(await go('open'))}`);
        await page.evaluate(() => { const w = window.__NH.world.weather; w.sim.dry.fill(0.9); });
        await hold('hazy', 16);
        await page.evaluate(() => { window.__NH.disasters.trigger('wildfire', { warn: 1 }); });
        await until('wildfire', (s) => s.phase === 'active' && (s.burning > 30 || s.t > 50), 4);
        await lookAt('wildfire', 10, 30, -0.1);
        await run(3.6);
        await shot('wxd_wildfire_peak');
        const at = await state('wildfire');
        log(`  ${JSON.stringify(at)}`);
        await until('wildfire', (q) => q.phase === 'aftermath' && q.t > 5, 12, 900);
        await page.evaluate(() => { const g = window.__NH; g.disasters.fire.smoke = 0; });
        await hold('clear', 16);
        // (over the burnt ground, wherever the player has got to: a car the fire reached may have burnt out under them)
        await page.evaluate(([x, z]) => { const g = window.__NH; g.debugCam = { x, y: g.world.groundAt(x, z) + 26, z: z - 40, yaw: 0, pitch: -0.55 }; }, [at.x, at.z]);
        await run(1.2);
        await shot('wxd_wildfire_after');
        await tidy();
    }
    if (want('blizzard')) {
        await go('start');
        await page.evaluate(() => { window.__NH.world.weather.season = 'winter'; });
        await hold('snow', 14);
        await page.evaluate(() => { window.__NH.disasters.trigger('blizzard', { warn: 1 }); });
        await camAt(3.2, 12, -0.12, -0.2);
        await until('blizzard', (s) => s.phase === 'active' && s.t > 70, 12);
        await run(3.0);
        await shot('wxd_blizzard_peak');
        log(`  ${JSON.stringify(await state('blizzard'))}`);
        await until('blizzard', (q) => q.phase === 'aftermath' && q.t > 6, 12);
        await run(1.2);
        await shot('wxd_blizzard_after');
        await tidy();
        await page.evaluate(() => { window.__NH.world.weather.season = 'summer'; });
    }
}
