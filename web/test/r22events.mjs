// Round 22 (graphics): the weather events a city's table switches on (game/disasters/events.js) and the city
// earthquake, each from its warning to its end.
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html NH_CITY=lasvegas node web/test/r22events.mjs [--only duststorm,cloudburst] [--shots 1]
// For each event: it starts with a warning banner and a line on the weather radio; the forecast lists it; it does what
// it is for (dust and low visibility, a held storm and water in the low street, a hot gale and a hill fire, deep snow,
// shaking with car alarms and falling glass and no building down); it ends and leaves nothing behind (no held sky, no
// water, no closed roads); and no shader program is compiled from the first warning to the last end. Then the
// forecast: an event scheduled three hours ahead is on the radio line, in the forecast's alerts and on the phone's
// weather page, and begins at its hour. Which events the city has by itself is printed (cityEvents()).
// Exit code 1 on a failure.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CITY } from './lib/city.mjs';
import { openAt } from './lib/r22.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const ONLY = arg('only', '').split(',').filter(Boolean), SHOTS = !!arg('shots', '');
let fails = 0, o = null;
const check = (ok, msg) => { if (!ok) { fails++; console.log(`[r22events] FAIL ${msg}`); } };
const log = (s) => console.log(`[r22events] ${s}`);
try {
    o = await openAt(CITY, { quality: 'high' });
    const page = o.page;
    await page.waitForTimeout(3000);
    const stage = await page.evaluate(() => {
        const g = window.__NH, D = g.disasters;
        D.testNoHurt = true; D.freq = 'off';
        if (g.police) g.police.wanted = 0;
        const w = g.world.weather; w.setting = 'clear'; w.set('clear', true); g.hour = 14;
        return { kinds: D.kinds(), events: D.eventKinds(), own: D.cityEvents(), buttons: document.querySelectorAll('.wxevents button').length, six: document.querySelectorAll('.wxtriggers button').length, programs: g.renderer.info.programs.length, quake: g.world.weather.cityWx && g.world.weather.cityWx.quake };
    });
    log(`${CITY}: events ${stage.events.join(', ')}; the city's own: ${stage.own.join(', ') || 'none'}; ${stage.programs} shader programs`);
    check(stage.kinds.length === 6 && stage.six === 7, `the six disasters and their seven buttons changed (${JSON.stringify(stage)})`);
    check(stage.events.length === 4 && stage.buttons === 5, `the four city events and their five buttons are not in the settings (${JSON.stringify(stage)})`);
    const EXPECT = { lasvegas: ['duststorm', 'cloudburst'], losangeles: ['hotwind', 'earthquake'], newyork: ['snowstorm'], atlanta: ['tornado'], houston: ['cloudburst'], miami: [] }[CITY] || [];
    check(EXPECT.every((k) => stage.own.includes(k)), `${CITY} should have ${EXPECT.join(', ')} by itself, has ${stage.own.join(', ')}`);

    const list = [...stage.events, 'earthquake'].filter((k) => !ONLY.length || ONLY.includes(k));
    for (const kind of list) {
        const start = await page.evaluate((kind) => {
            const g = window.__NH, D = g.disasters, w = g.world.weather;
            if (g.weapons) { g.weapons.health = 100; g.weapons.down = false; }
            w.setting = 'clear'; w.set('clear', true); g.hour = 14;
            const said0 = g.wx.forecast.said.length;
            const d = D.trigger(kind, { warn: 2 });
            D.rate = 30;
            return { ok: !!d, phase: d && d.phase, alert: document.getElementById('wxalert').textContent, opacity: document.getElementById('wxalert').style.opacity, said: g.wx.forecast.said.length - said0, radio: g.wx.forecast.said[g.wx.forecast.said.length - 1] || '' };
        }, kind);
        check(start.ok && start.phase === 'warning' && start.alert.length > 10 && start.opacity === '1', `${kind}: it does not start with a warning banner (${JSON.stringify(start)})`);
        check(start.said > 0 && start.radio.length > 20, `${kind}: nothing on the weather radio (${JSON.stringify(start)})`);
        const peak = { dust: 0, vis: 1e9, fix: '', depth: 0, wind: 0, temp: -99, snow: 0, burning: 0, wildfire: 0, shake: 0, alerts: 0, props: 0, alarms: 0, glass: 0, outlook: 0, shot: false };
        let ended = null;
        for (let i = 0; i < 260 && !ended; i++) {
            await page.waitForTimeout(300);
            const s = await page.evaluate((kind) => {
                const g = window.__NH, D = g.disasters, w = g.world.weather, d = D.find(kind);
                const h = D.history.find((x) => x.kind === kind);
                return { phase: d ? d.phase : 'gone', t: d ? d.t : 0, harm: d ? d.harm : h ? h.harm : null, dust: w.dust, vis: w.visibility, fix: w.sim.fix || '', depth: w.flood ? w.flood.depth : 0, wind: w.windSpeed, temp: w.temp, snow: w.snowDepth,
                    burning: D.fire.burning.length, wildfire: D.find('wildfire') ? 1 : 0, alerts: g.wx.forecast.alerts.length, outlook: D.outlook().filter((q) => q.kind === kind).length, ended: !d && !!h };
            }, kind);
            peak.dust = Math.max(peak.dust, s.dust); peak.vis = Math.min(peak.vis, s.vis); peak.depth = Math.max(peak.depth, s.depth); peak.wind = Math.max(peak.wind, s.wind); peak.temp = Math.max(peak.temp, s.temp); peak.snow = Math.max(peak.snow, s.snow);
            peak.burning = Math.max(peak.burning, s.burning); peak.wildfire = Math.max(peak.wildfire, s.wildfire); peak.alerts = Math.max(peak.alerts, s.alerts); peak.outlook = Math.max(peak.outlook, s.outlook);
            if (s.harm) { peak.props = Math.max(peak.props, s.harm.props || 0); peak.shake = Math.max(peak.shake, s.harm.shake || 0); peak.alarms = Math.max(peak.alarms, s.harm.alarms || 0); peak.glass = Math.max(peak.glass, s.harm.glass || 0); }
            if (s.fix && !peak.fix.includes(s.fix)) peak.fix += s.fix + ' ';
            if (SHOTS && s.phase === 'active' && !peak.shot && s.t > (kind === 'earthquake' ? 4 : 30)) {
                peak.shot = true;
                await page.evaluate(() => { window.__NH.disasters.rate = 0.001; });
                await page.waitForTimeout(2500);
                await page.screenshot({ path: path.join(here, 'shots', 'r22', 'gfx', `event_${CITY}_${kind}.jpg`), type: 'jpeg', quality: 82 });
                await page.evaluate(() => { window.__NH.disasters.rate = 30; });
            }
            if (s.ended) ended = s;
        }
        // (a wildfire the hot wind lit is a disaster of its own: it is ended here)
        const end = await page.evaluate(() => {
            const g = window.__NH, D = g.disasters, w = g.world.weather;
            const wf = D.find('wildfire'); if (wf) { D.finish(wf); D.fire.burning.length = 0; }
            D.rate = 1;
            for (const v of g.vehicles.slice()) if (v.npc && v !== g.vehicle) g.removeVehicle(v);
            let collapsed = 0; const X = g.destruction;
            if (X && X.states) for (const st of X.states.values()) if (st && st.ruin) collapsed++;
            return { active: D.active.length, flood: !!w.flood, sea: w.seaRise, fix: w.sim.fix, fixT: w.sim.fixTarget, sites: D.response.sites.length, barriers: D.response.mesh.count, collapsed, programs: g.renderer.info.programs.length };
        });
        log(`${kind}: ${JSON.stringify({ ...peak, vis: Math.round(peak.vis), dust: +peak.dust.toFixed(2), depth: +peak.depth.toFixed(2), wind: +peak.wind.toFixed(1), temp: +peak.temp.toFixed(1), snow: +peak.snow.toFixed(1), shake: +peak.shake.toFixed(2) })}; after: ${JSON.stringify(end)}`);
        check(!!ended, `${kind}: it did not end`);
        check(peak.alerts > 0 && peak.outlook > 0, `${kind}: the forecast and the phone's outlook did not list it`);
        check(end.active === 0 && !end.flood && end.sea < 0.01 && end.sites === 0 && end.barriers === 0 && !['dust', 'storm', 'hotwind', 'blizzard'].includes(end.fix), `${kind}: it left something behind (${JSON.stringify(end)})`);
        check(end.programs === stage.programs, `${kind}: ${end.programs - stage.programs} shader program(s) were compiled while it ran`);
        if (kind === 'duststorm') check(peak.fix.includes('dust') && peak.dust > 0.5 && peak.vis < 1500, `duststorm: no dust in the air or the view stays long (${JSON.stringify(peak)})`);
        if (kind === 'cloudburst') check(peak.fix.includes('storm') && peak.depth > 1, `cloudburst: no held storm or no water in the low street (${JSON.stringify(peak)})`);
        if (kind === 'hotwind') check(peak.fix.includes('hotwind') && peak.wind > 12 && peak.temp > 28, `hotwind: no hot gale (${JSON.stringify(peak)})`);
        if (kind === 'hotwind' && CITY === 'losangeles') check(peak.wildfire > 0 || peak.burning > 0, `hotwind: no fire in the hills of Los Angeles (${JSON.stringify(peak)})`);
        if (kind === 'snowstorm') check(peak.fix.includes('blizzard') && peak.snow > 10, `snowstorm: no deep snow (${JSON.stringify(peak)})`);
        if (kind === 'earthquake') {
            check(peak.shake > 0.3, `earthquake: the ground did not shake (${JSON.stringify(peak)})`);
            if (CITY !== 'miami') check(end.collapsed === 0, `earthquake: ${end.collapsed} building(s) came down in a city`);
            check(peak.alarms + peak.glass + peak.props > 0, `earthquake: no car alarm, no falling glass, nothing knocked loose (${JSON.stringify(peak)})`);
        }
    }

    // ---------------------------------------------------------------- the forecast ahead
    if (!ONLY.length || ONLY.includes('forecast')) {
        const kind = stage.own.find((k) => stage.events.includes(k)) || 'duststorm';
        const f = await page.evaluate((kind) => {
            const g = window.__NH, D = g.disasters, w = g.world.weather;
            w.setting = 'clear'; w.set('clear', true);
            const q = D.schedule(kind, 3);
            D.update(0.016, g);        // (the alerts are written in the manager's own step)
            const alerts = g.wx.forecast.alerts.map((a) => a.text), look = D.outlook();
            // the phone's weather page
            let phone = '';
            try { const ph = g.phone; if (ph.isOpen) ph.openApp('weather'); else ph.show('weather'); phone = [...document.querySelectorAll('.ph-wxevent')].map((e) => e.textContent).join(' | '); } catch (e) { phone = 'ERR ' + e.message; }
            return { ok: !!q, text: q && q.text, radio: g.wx.forecast.said[g.wx.forecast.said.length - 1] || '', alerts, look, phone, bulletin: g.wx.forecast.bulletin(), active: D.active.length };
        }, kind);
        log(`forecast: "${f.text}"; phone: "${String(f.phone).slice(0, 160)}"`);
        check(f.ok && f.active === 0 && f.radio.includes(f.text) && f.alerts.includes(f.text) && f.bulletin.includes(f.text), `the forecast of a ${kind} is not on the radio line, in the alerts and in the bulletin (${JSON.stringify(f)})`);
        check(f.look.some((q) => q.kind === kind && q.level === 1 && q.advice.length > 10), `the outlook does not list the forecast ${kind} (${JSON.stringify(f.look)})`);
        check(typeof f.phone === 'string' && f.phone.includes(f.text), `the phone's weather page does not show the forecast (${JSON.stringify(f.phone)})`);
        // its hour comes
        const began = await page.evaluate((kind) => { const g = window.__NH, D = g.disasters; try { if (g.phone && g.phone.isOpen && g.phone.hide) g.phone.hide(); } catch (e) { /* stays open */ } for (const q of D.pending) q.at = g.world.weather.sim.t - 0.01; D.update(0.016, g); const d = D.find(kind); return { on: !!d, phase: d && d.phase, pending: D.pending.length }; }, kind);
        check(began.on && began.phase === 'warning' && began.pending === 0, `the forecast ${kind} did not begin at its hour (${JSON.stringify(began)})`);
        await page.evaluate(() => { const D = window.__NH.disasters; for (const d of D.active.slice()) D.finish(d); });
    }
} catch (e) { fails++; log(String(e.stack || e.message).split('\n').slice(0, 4).join(' ')); }
if (o) { if (o.errors.length) { fails++; log(`page errors (${o.errors.length}): ${o.errors.slice(0, 6).join(' | ')}`); } await o.browser.close(); }
console.log(fails ? `[r22events] FAILED (${fails})` : '[r22events] passed');
process.exit(fails ? 1 : 0);
