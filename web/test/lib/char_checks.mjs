// Checks for the four playable characters (see crime_checks.mjs, which calls this): who
// they are, the wheel, when switching is refused, the switch itself with its flight, the
// others' routine as plain data, meeting one of them, and saving and loading.

export async function charChecks({ page, ev, pic, check, log, waitFrames, shots }) {
    // ---------------------------------------------------------------- who they are
    const cast = await ev(() => {
        const g = window.__NH, R = g.roster, T = window.__T;
        g.startGame(false);            // a new game: everyone where a new game puts them
        T.calm();
        g.hour = 13;
        T.ff(0.5);
        return {
            n: R.chars.length, who: g.who,
            chars: R.chars.map((c) => ({ name: c.name, story: c.def.story.length, face: c.def.face.length, skin: c.def.look.skin, shirt: c.def.look.shirt, money: c.money, car: c.car.kind, home: c.anchors.home ? [Math.round(c.anchors.home.x), Math.round(c.anchors.home.z)] : null, marker: !!c.homeMarker,
                kit: Object.keys(g.loadouts[c.i].inv), cur: g.loadouts[c.i].current, skills: c.def.skills, away: c.away ? { pose: c.away.pose, doing: c.away.doing, x: Math.round(c.away.x), z: Math.round(c.away.z) } : null })),
            fig: { skin: g.people.playerFig.look.skin, female: g.people.playerFig.look.female },
        };
    });
    log(`cast: ${JSON.stringify(cast)}`);
    check(cast.n === 4 && cast.who === 0 && cast.chars[0].name === 'Mara Vance' && cast.chars.every((c) => c.story > 40 && c.face > 40), `there are not four characters with a story each (${JSON.stringify(cast.chars.map((c) => c.name))})`);
    check(new Set(cast.chars.map((c) => c.skin)).size === 4 && new Set(cast.chars.map((c) => c.car)).size === 4 && new Set(cast.chars.map((c) => c.money)).size === 4 && new Set(cast.chars.map((c) => String(c.home))).size === 4 && cast.chars.every((c) => c.home && c.marker), `the four do not differ in looks, car, money and home (${JSON.stringify(cast.chars)})`);
    check(cast.chars[0].kit.includes('glock17') && cast.chars[1].cur === 'crowbar' && cast.chars[2].kit.includes('r700') && cast.chars[3].kit.includes('lockpick') && cast.chars[2].skills.shooting > cast.chars[0].skills.shooting, `the four do not carry and know different things (${JSON.stringify(cast.chars.map((c) => c.kit))})`);
    check(cast.chars[0].away === null && cast.chars.slice(1).every((c) => c.away && c.away.doing), `the three who are not played are not somewhere doing something (${JSON.stringify(cast.chars.map((c) => c.away))})`);

    // ---------------------------------------------------------------- when the game will not switch
    const refuse = await ev(() => {
        const g = window.__NH, R = g.roster, T = window.__T, out = {};
        T.foot(g.player.pos.x + 3, g.player.pos.z, 0);
        out.ok = R.refusal(1);
        out.self = R.refusal(0);
        g.police.wanted = 3; out.chase = R.refusal(1); out.sw = g.switchCharacter(1); out.msg = document.getElementById('msg').textContent; g.police.wanted = 0;
        g.police.wanted = 2; out.two = R.refusal(1); g.police.wanted = 0;
        g.player.onGround = false; out.air = R.refusal(1); g.player.onGround = true;
        g.activities.current = { kind: 'race' }; out.race = R.refusal(1); g.activities.current = null;
        g.noSwitch = 'Not until the job is done'; out.mission = R.refusal(1); out.allowed = R.allowed(1); g.noSwitch = null;
        out.who = g.who;
        return out;
    });
    log(`refusals: ${JSON.stringify(refuse)}`);
    check(refuse.ok === null && refuse.two === null && /You are/.test(refuse.self) && /police chase/.test(refuse.chase) && refuse.sw === false && /police chase/.test(refuse.msg) && /in the air/.test(refuse.air) && /race/.test(refuse.race) && refuse.mission === 'Not until the job is done' && refuse.allowed === false && refuse.who === 0, `switching is not refused, with the reason, in the air, in a chase and in a mission (${JSON.stringify(refuse)})`);

    // ---------------------------------------------------------------- the wheel, the flight, the switch
    const before = await ev(() => {
        const g = window.__NH, T = window.__T, C = g.crimes;
        T.calm();
        T.stand(T.quiet(0));
        // something on Mara's sheet, so that it can be seen to stay hers
        C.report('graffiti', g.player.pos, { detail: 'for the test' });
        g.money = 777;
        g.weapons.equip('glock17', true);
        T.ff(0.2);
        const p = g.player.pos;
        return { x: p.x, z: p.z, record: C.record.length, car: g.ownCar.kind };
    });
    const vp = page.viewportSize() || { width: 960, height: 540 }, cx = vp.width / 2, cy = vp.height / 2;
    // (the mouse let go first: a test browser's moves with the pointer captured come in pairs
    // that cancel out, which a real mouse does not do; the plain mouse points the wheel too;
    // let go the way the game does it, so that it is not taken for Esc and a pause)
    await ev(() => { if (document.pointerLockElement) { window.__NH.input.releasing = true; document.exitPointerLock(); } });
    await page.waitForFunction(() => !document.pointerLockElement, null, { timeout: 10000 }).catch(() => {});
    await page.mouse.move(cx, cy);
    await page.keyboard.down('KeyZ');
    await waitFrames(3);
    await page.mouse.move(cx + 130, cy, { steps: 4 });        // to the right: the second of the four
    await waitFrames(2);
    const wheel = await ev(() => { const g = window.__NH, w = g.roster.wheel; return { open: w.open, shown: !document.getElementById('charwheel').classList.contains('hidden'), hot: w.hot, slow: w.k }; });
    if (shots) await pic('char_wheel', null);
    await page.keyboard.up('KeyZ');
    await page.waitForFunction(() => window.__NH.state === 'switch' || window.__NH.who === 1, null, { timeout: 120000 }).catch(() => {});
    // (a little way into the climb, however fast or slow the frames come)
    await page.waitForFunction(() => { const g = window.__NH, f = g.roster.wheel.fly; return g.state !== 'switch' || !f || f.t > 0.35; }, null, { timeout: 120000 }).catch(() => {});
    const flight = await ev(() => { const g = window.__NH, f = g.roster.wheel.fly; return { state: g.state, flying: !!f, t: f ? +f.t.toFixed(2) : -1, up: Math.round(g.camera.position.y - g.playerPos().y), hud: !document.getElementById('hud').classList.contains('hidden') }; });
    if (shots) await pic('char_flight', null);
    // (a key skips the rest of the flight)
    await page.keyboard.press('Space');
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 }).catch(() => {});
    await waitFrames(6);       // (a few frames to settle on ground that may still be arriving)
    const after = await ev((b) => {
        const g = window.__NH, R = g.roster, C = g.crimes, p = g.playerPos(), mara = R.chars[0];
        return {
            who: g.who, state: g.state, far: Math.round(Math.hypot(p.x - b.x, p.z - b.z)), money: g.money, cur: g.weapons.current, guns: Object.keys(g.weapons.L.inv), skin: g.people.playerFig.look.skin, car: g.ownCar.kind, owned: g.ownCar.owned,
            record: C.record.length, wanted: g.police.wanted, flown: R.wheel.flown, switches: R.switches,
            ground: +(g.mode === 'foot' ? p.y - g.world.groundAt(p.x, p.z, 500) : 0).toFixed(2), inWall: !!C.places.wallNear(p.x, p.z, 0.05), msg: document.getElementById('bigmsg').textContent,
            mara: { money: mara.money, away: mara.away && { x: Math.round(mara.away.x), z: Math.round(mara.away.z), doing: mara.away.doing, drove: mara.away.drove }, d: mara.away ? Math.round(Math.hypot(mara.away.x - b.x, mara.away.z - b.z)) : -1 },
        };
    }, before);
    log(`wheel: ${JSON.stringify(wheel)}, in flight: ${JSON.stringify(flight)}`);
    log(`switched: ${JSON.stringify(after)}`);
    check(wheel.open && wheel.shown && wheel.hot === 1, `Z does not open the character wheel on the one pointed at (${JSON.stringify(wheel)})`);
    check(flight.state === 'switch' && flight.flying && flight.up > 15 && !flight.hud, `letting go does not start the camera's flight (${JSON.stringify(flight)})`);
    check(after.who === 1 && after.state === 'playing' && after.flown >= 1 && after.far > 80 && after.money === 1200 && after.cur === 'crowbar' && !after.guns.includes('lockpick') && after.skin === 0x4a3022 && after.car === 'pickup' && after.owned, `the switch does not make the player Dez: his place, money, kit, looks and car (${JSON.stringify(after)})`);
    check(after.record === 0 && after.wanted === 0 && Math.abs(after.ground) < 0.3 && !after.inWall && /DEZ OKAFOR/.test(after.msg), `Dez does not arrive on the ground with a clean sheet (${JSON.stringify(after)})`);
    check(after.mara.money === 777 && after.mara.away && after.mara.d < 40, `Mara is not left where she was, with her money (${JSON.stringify(after.mara)})`);

    // ---------------------------------------------------------------- the others' day is plain data
    const routine = await ev(() => {
        const g = window.__NH, R = g.roster, mara = R.chars[0], out = {};
        // (the world may not be there for someone who is not played: nothing of it is asked)
        const plan = g.world.plan, nearestRoad = plan.nearestRoad, groundAt = g.world.groundAt;
        let asked = 0;
        plan.nearestRoad = () => { asked++; return null; };
        g.world.groundAt = () => { asked++; return 0; };
        try {
            g.hour = 13;
            const a = mara.away, x0 = a.x, z0 = a.z;
            g.playTime += 20; R.tick(mara);
            out.moved = +Math.hypot(a.x - x0, a.z - z0).toFixed(1);
            out.onWay = { onWay: a.onWay, doing: a.doing, pose: a.pose };
            g.playTime += 4000; R.tick(mara);
            const h = mara.anchors.haunt;
            out.there = { d: +Math.hypot(a.x - h.x, a.z - h.z).toFixed(1), pose: a.pose, doing: a.doing, veh: a.veh && +Math.hypot(a.veh.x - h.x, a.veh.z - h.z).toFixed(1) };
            g.hour = 23; g.playTime += 4000; R.tick(mara);
            out.night = { d: +Math.hypot(a.x - mara.anchors.home.x, a.z - mara.anchors.home.z).toFixed(1), pose: a.pose, doing: a.doing };
            g.hour = 10; g.playTime += 4000; R.tick(mara);
            out.morning = { pose: a.pose, doing: a.doing, bench: !!mara.anchors.bench };
            g.hour = 13; g.playTime += 4000; R.tick(mara);
        } finally { plan.nearestRoad = nearestRoad; g.world.groundAt = groundAt; }
        out.asked = asked;
        return out;
    });
    log(`routine: ${JSON.stringify(routine)}`);
    check(routine.asked === 0 && routine.moved > 20 && routine.onWay.onWay && routine.there.d < 2 && /taxi rank/.test(routine.there.doing) && routine.night.d < 2 && routine.night.pose === 'inside' && /asleep|night/.test(routine.night.doing), `a character who is not played does not go about her day as plain data (${JSON.stringify(routine)})`);

    // ---------------------------------------------------------------- meeting one of the others
    const meet = await ev(() => {
        const g = window.__NH, R = g.roster, T = window.__T, mara = R.chars[0], out = {};
        T.calm();
        const w = R.present(mara);
        T.foot(w.x + 2.2, w.z + 0.5, Math.atan2(-2.2, -0.5));
        R.nearT = 0;
        T.ff(0.6);
        out.there = { actor: !!mara.actor, shown: !!mara.shown, car: !!mara.carObj, carD: mara.carObj ? Math.round(mara.carObj.group.position.distanceTo(g.player.pos)) : -1, kind: mara.carObj && mara.carObj.kind };
        const o = T.offer();
        out.offer = o.text;
        const m0 = g.money, mm = mara.money;
        if (o.o && o.o.e) o.o.e();
        out.greeted = R.greeted || 0;
        out.msg = document.getElementById('msg').textContent;
        if (o.o && o.o.g) o.o.g();
        out.gift = { mine: m0 - g.money, hers: mara.money - mm };
        T.ff(0.3);
        out.wave = mara.actor && mara.actor.anim.upper ? mara.actor.anim.upper.name : null;
        return out;
    });
    await pic('char_meeting', { dx: 3.5, dy: 1.7, dz: 3, pitch: -0.1 });
    log(`meeting: ${JSON.stringify(meet)}`);
    check(meet.there.actor && meet.there.car && meet.there.kind === 'muscle' && /say hello to Mara/.test(meet.offer) && meet.greeted === 1 && /Mara:/.test(meet.msg) && meet.gift.mine === 500 && meet.gift.hers === 500 && meet.wave === 'wave', `another character is not there as a figure to be greeted, with her car (${JSON.stringify(meet)})`);

    // ---------------------------------------------------------------- each of them, played
    const each = [];
    for (const i of [2, 3, 0]) {
        const r = await ev((i) => {
            const g = window.__NH, R = g.roster, T = window.__T, C = g.crimes;
            T.calm();
            g.hour = 13;
            const ok = g.switchCharacter(i);
            T.ff(0.4);
            const dbg = { mode: g.mode, at: [Math.round(g.playerPos().x), Math.round(g.playerPos().z)], away: R.cur.def.short };
            if (g.mode === 'drive') T.foot(g.playerPos().x + Math.cos(g.vehicle.yaw) * 2.4, g.playerPos().z - Math.sin(g.vehicle.yaw) * 2.4, g.vehicle.yaw);
            g.weapons.equip(R.cur.def.kit[0][0] || null, true);     // (what each carries in hand: every gun is everyone's)
            T.ff(0.3);
            const p = g.player.pos, c = R.cur;
            return { ok, who: g.who, name: c.name, cur: g.weapons.current, skin: g.people.playerFig.look.skin, car: g.ownCar.kind, carD: Math.round(g.ownCar.group.position.distanceTo(p)), money: g.money, ground: +(p.y - g.world.groundAt(p.x, p.z, 500)).toFixed(2), inWall: !!C.places.wallNear(p.x, p.z, 0.05), road: Math.round((g.world.plan.nearestRoad(p.x, p.z, 400) || { dist: 999 }).dist), dbg: { ...dbg, end: [Math.round(p.x), Math.round(p.z)] } };
        }, i);
        each.push(r);
        await pic(`char_${['mara', 'dez', 'lena', 'tomas'][i]}`, { dx: 1.2, dy: 1.6, dz: 3.2, pitch: -0.08 });
    }
    log(`each: ${JSON.stringify(each)}`);
    check(each.every((r) => r.ok && Math.abs(r.ground) < 0.3 && !r.inWall && r.road < 40 && r.carD < 80) && each[0].who === 2 && each[0].car === 'hatch' && each[1].who === 3 && each[1].car === 'van' && each[2].who === 0 && each[2].car === 'muscle' && each[2].money === 777 + 500, `switching without the flight does not put each character properly in their place (${JSON.stringify(each)})`);

    // ---------------------------------------------------------------- saved and loaded; old saves
    const saved = await ev(() => {
        const g = window.__NH, R = g.roster, T = window.__T, C = g.crimes, out = {};
        T.calm();
        g.switchCharacter(2);
        T.ff(0.3);
        g.money = 4321;
        R.cur.wardrobe.push('parka'); R.wear('parka');
        C.report('graffiti', g.playerPos(), { detail: 'for the test' });
        g.save();
        const p = g.playerPos();
        let raw = null;
        try { raw = JSON.parse(localStorage.getItem('sbs.save.v1')); } catch (e) { raw = null; }
        out.ok = g.saveOk;
        out.file = raw && { character: raw.character, chars: raw.characters.length, roster: raw.roster && raw.roster.chars.length, crimes: raw.crimes && raw.crimes.records.map((r) => r.length), away0: raw.roster && raw.roster.chars[0].away, anchors: raw.roster && Object.keys(raw.roster.chars[1].anchors) };
        const mara = R.chars[0], m0 = { x: mara.away.x, z: mara.away.z, money: mara.money };
        window.__raw = raw;
        // load it again
        g.startGame(true);
        T.ff(0.3);
        const q = g.playerPos(), mara2 = R.chars[0];
        out.loaded = { who: g.who, money: g.money, d: Math.round(Math.hypot(q.x - p.x, q.z - p.z)), outfit: R.cur.outfit, shirt: g.people.playerFig.look.shirt, cur: g.weapons.current, car: g.ownCar.kind, record: C.record.length, maraRecord: C.records[0].length,
            mara: { d: Math.round(Math.hypot(mara2.away.x - m0.x, mara2.away.z - m0.z)), money: mara2.money === m0.money, kit: Object.keys(g.loadouts[0].inv).length }, dez: { money: R.chars[1].money, cur: g.loadouts[1].current } };
        return out;
    });
    const old = await ev(() => {
        const g = window.__NH, R = g.roster, T = window.__T, C = g.crimes, out = {};
        // a save from before there were four: one character, no roster, no crimes
        const raw = window.__raw;
        const o = { version: 1, money: 2222, hour: 12, pos: null, progress: raw.progress, car: { kind: 'muscle', paint: 0xc8102e, finish: 'metallic', rim: 'five', rimColor: 0x2a2a2a, tint: 0.35, tune: {} }, playTime: 100, characters: [raw.characters[0]], character: 0 };
        // (the only save there is: New game keeps an earlier game in a free slot, and Continue loads the newest)
        try { for (const k of Object.keys(localStorage)) if (k.startsWith('sbs.save.v1.')) localStorage.removeItem(k); localStorage.setItem('sbs.save.v1', JSON.stringify(o)); } catch (e) { out.blocked = true; }
        g.startGame(true);
        T.ff(0.3);
        out.loaded = { who: g.who, money: g.money, n: g.loadouts.length, record: C.record.length, others: R.chars.slice(1).map((c) => ({ money: c.money, cur: g.loadouts[c.i].current, away: !!c.away, pose: c.away && c.away.pose, home: c.away && c.anchors.home ? Math.round(Math.hypot(c.away.x - c.anchors.home.x, c.away.z - c.anchors.home.z)) : -1 })) };
        out.sw = g.switchCharacter(3);
        T.ff(0.3);
        out.tomas = { who: g.who, cur: g.weapons.current, money: g.money };
        g.switchCharacter(0);
        T.ff(0.2);
        T.calm();
        return out;
    });
    log(`saved and loaded: ${JSON.stringify(saved)}`);
    log(`an old save: ${JSON.stringify(old)}`);
    check(saved.ok && saved.file && saved.file.character === 2 && saved.file.chars === 4 && saved.file.roster === 4 && saved.file.crimes.length >= 3 && saved.file.away0 && saved.file.anchors.includes('home'), `the save does not hold the four characters, where they are and their records (${JSON.stringify(saved.file)})`);
    check(saved.loaded.who === 2 && saved.loaded.money === 4321 && saved.loaded.d < 100 && saved.loaded.outfit === 'parka' && saved.loaded.shirt === 0x2a7a4a && saved.loaded.car === 'hatch' && saved.loaded.record >= 1 && saved.loaded.maraRecord >= 1 && saved.loaded.mara.d < 5 && saved.loaded.mara.money && saved.loaded.dez.cur === 'crowbar', `loading does not bring back who was played and where the others were (${JSON.stringify(saved.loaded)})`);
    check(old.loaded.who === 0 && old.loaded.money === 2222 && old.loaded.n === 4 && old.loaded.record === 0 && old.loaded.others.length === 3 && old.loaded.others[0].money === 1200 && old.loaded.others[0].cur === 'crowbar' && old.loaded.others.every((c) => c.away) && old.sw && old.tomas.who === 3 && old.tomas.cur === 'knife' && old.tomas.money === 900, `an old save does not load with the other three at their defaults (${JSON.stringify(old)})`);
}
