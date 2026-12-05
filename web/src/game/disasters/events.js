// Round 22 (graphics): the weather events a city's own table can switch on (data/cities/<id>.js `weather`):
//   dust: true        a dust storm                     (Las Vegas)        DustStorm
//   cloudburst: true  a cloudburst and a flash flood   (Las Vegas)        Cloudburst
//   hotWind: true     hot dry wind, hill wildfire      (Los Angeles)      HotWind
//   quake: true       earthquakes are likelier         (Los Angeles)      game/disasters/quake.js
//   snow: true        a winter snowstorm               (New York)         Snowstorm
//   tornado: true     a tornado watch, then a tornado  (Atlanta)          game/disasters/tornado.js
// Each is a disaster like the others (game/disasters/disasters.js: a warning, the event, an aftermath, an end) and is
// made of what the game already has: the simulated sky held to a kind of weather (sim.hold), the one particle pool,
// the flood sheet, the wildfire grid, the debris and destruction systems. Nothing is built or compiled when one
// starts. Each is forecast some game hours ahead on the weather radio, the forecast beside the map and the phone
// (Disasters.schedule).

import { Flood } from './flood.js';
import { Blizzard } from './storms.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// sheets of dust along the ground (the weather's particle pool: game/weather/particles.js)
const SHEET = { life: 2.2, size0: 3, size1: 10, r: 0.62, g: 0.5, b: 0.34, alpha: 0.2, drag: 1.6, rise: 0.15 };
const GRIT = { life: 1.1, size0: 0.25, size1: 0.4, r: 0.5, g: 0.4, b: 0.28, alpha: 0.5, drag: 0.6, grav: 2 };
const EMBER = { life: 1.6, size0: 0.14, size1: 0.05, r: 1, g: 0.5, b: 0.12, alpha: 0.95, drag: 0.5, grav: -0.6 };

// ------------------------------------------------------------------ a dust storm
// A wall of dust comes in on a gale out of the dry country: the sky goes tan, then brown; visibility falls to a few
// car lengths; grit drives along the streets, light street furniture is blown over, people get indoors, a film of
// dust is left when it has passed.
export class DustStorm {
    constructor(game, mgr, o) {
        this.game = game; this.mgr = mgr;
        this.warn = 20;
        this.len = o.len ?? 110;
        this.k = 0; this.propT = 3; this.emit = 0; this.saidLow = false;
    }
    announce() {
        const f = this.mgr.wx.forecast;
        f.warn('DUST STORM WARNING: a wall of dust is moving in. Visibility will drop to a few car lengths. Pull off the road.', 12);
        f.say('Dust storm warning. Strong wind and blowing dust, near-zero visibility on open roads. If you are driving, pull over and wait.', 10);
        if (this.game.audio) this.game.audio.alert();
    }
    line() { return this.phase === 'warning' ? 'DUST STORM WARNING' : this.phase === 'aftermath' ? 'Dust settling, visibility improving' : `DUST STORM: visibility ${Math.round(Math.max(40, this.game.world.weather.visibility) / 10) * 10} m`; }
    // the wall on its way: the sky turns before it arrives
    warnStep() { this.game.world.weather.sim.hold('dust', false, 0.3 * clamp(this.t / this.warn, 0, 1)); }
    begin() { this.game.world.weather.sim.hold('dust', this.mgr.rate > 4, 1); }
    dangerAt() { return this.phase === 'active' ? 0.3 + 0.4 * this.k : 0; }
    step(h, game) {
        const mgr = this.mgr, w = game.world.weather;
        this.k = clamp(Math.min(this.t / 14, (this.len - this.t) / 18), 0, 1);
        this.harm.dust = Math.max(this.harm.dust || 0, w.dust);
        if (this.k < 0.4) return this.t < this.len;
        if (!this.saidLow && w.visibility < 400) { this.saidLow = true; mgr.wx.forecast.warn('Visibility near zero. Slow right down.', 5, 1); }
        // the gale takes what is light: cones, bins, umbrellas, signs
        this.propT -= h;
        if (this.propT <= 0) {
            this.propT = 3 + Math.random() * 3;
            const P = game.playerPos(), a = Math.random() * 6.283, r = 10 + Math.random() * 30;
            mgr.breakProps(P.x + Math.cos(a) * r, P.z + Math.sin(a) * r, 28, 260, 2, (dx, dz, out) => out.set(w.windX * (5 + Math.random() * 4), 1 + Math.random(), w.windZ * (5 + Math.random() * 4)), this);
            mgr.people(P.x, P.z, 70, false);
        }
        return this.t < this.len;
    }
    frame(dt, game) {
        if (this.phase !== 'active' || this.k < 0.15) return;
        const w = game.world.weather, fx = this.mgr.fx, cam = game.camera.position, wind = Math.max(8, w.windSpeed);
        this.emit += fx.cap * 0.12 * dt * this.k;
        const n = Math.floor(this.emit);
        this.emit -= n;
        for (let i = 0; i < n; i++) {
            const up = -35 - Math.random() * 25, side = (Math.random() - 0.5) * 90;
            const x = cam.x + w.windX * up - w.windZ * side, z = cam.z + w.windZ * up + w.windX * side;
            fx.spawn(x, game.world.groundAt(x, z) + 0.3 + Math.random() * 3, z, w.windX * wind * 0.9, 0.2, w.windZ * wind * 0.9, Math.random() < 0.8 ? SHEET : GRIT);
        }
    }
    settle() {
        const w = this.game.world.weather;
        w.set(w.setting, this.mgr.rate > 4);
        this.mgr.wx.forecast.say('The dust storm has passed. Visibility is improving. Expect sand on the roads and signs down.', 9);
    }
    after() { return this.t < 25; }
    end() { const w = this.game.world.weather; w.set(w.setting, false); }
}

// ------------------------------------------------------------------ hot dry wind, hill wildfire
// A gale of hot, very dry air off the high desert (southern California's autumn wind): the temperature jumps, the
// air hazes, the brush dries out within hours, and a fire starts in the hills (the game's own wildfire, where the
// city allows one: game/disasters/wildfire.js). Embers blow over the streets while it burns.
export class HotWind {
    constructor(game, mgr, o) {
        this.game = game; this.mgr = mgr;
        this.warn = 18;
        this.len = o.len ?? 140;
        this.k = 0; this.fireAt = o.fireAt ?? 22 + Math.random() * 16; this.fired = false; this.fireOk = o.fire !== false; this.emit = 0;
    }
    announce() {
        const f = this.mgr.wx.forecast;
        f.warn('RED FLAG WARNING: hot, dry wind from the desert. Extreme fire danger in the hills.', 12, 1);
        f.say('Red flag warning. Gusts over 70 km/h in the passes and canyons, humidity in single figures. Any fire will spread fast.', 10);
        if (this.game.audio) this.game.audio.alert();
    }
    line() { return this.phase === 'warning' ? 'RED FLAG WARNING: hot dry wind' : this.phase === 'aftermath' ? 'Wind easing, fire danger still high' : `HOT DRY WIND: ${Math.round(this.game.world.weather.windSpeed * 3.6 / 5) * 5} km/h, fire danger extreme`; }
    begin() { this.game.world.weather.sim.hold('hotwind', this.mgr.rate > 4, 1); }
    dangerAt() { return this.phase === 'active' ? 0.25 * this.k : 0; }
    step(h, game) {
        const mgr = this.mgr, w = game.world.weather, sim = w.sim;
        this.k = clamp(Math.min(this.t / 12, (this.len - this.t) / 20), 0, 1);
        this.harm.wind = Math.max(this.harm.wind || 0, w.windSpeed);
        // the country dries out as it blows
        if (sim.dry) { const d = sim.dry, add = h * 0.012 * this.k; for (let i = 0; i < d.length; i++) { const v = d[i] + add; d[i] = v > 1 ? 1 : v; } this.harm.dry = w.dry; }
        // a fire in the hills, once: where there is brush to burn, a few hundred metres off
        if (!this.fired && this.fireOk && this.t > this.fireAt && this.k > 0.5) {
            this.fired = true;
            const P = game.playerPos();
            // (the nearest brush: in the middle of town the hills are some kilometres off)
            let spot = null;
            for (const [r0, r1] of [[220, 900], [900, 2200], [2200, 4500], [4500, 8000]]) { for (let k = 0; k < 3 && !spot; k++) spot = mgr.fire.fuelSpot(P.x, P.z, r0, r1); if (spot) break; }
            if (spot) {
                const wf = mgr.find('wildfire');
                if (wf) mgr.fire.ignite(spot.x, spot.z); else mgr.trigger('wildfire', { x: spot.x, z: spot.z, warn: 6, natural: this.natural, cause: 'wind' });
                this.harm.fire = 1;
                mgr.wx.forecast.say('A brush fire has broken out in the hills and is running before the wind.', 8);
            } else mgr.wx.forecast.say('Fire crews are standing by. No fire reported so far.', 6);
        }
        return this.t < this.len;
    }
    frame(dt, game) {
        if (this.phase !== 'active' || this.k < 0.2) return;
        // grit and, once it burns, embers on the wind
        const w = game.world.weather, fx = this.mgr.fx, cam = game.camera.position, wind = Math.max(10, w.windSpeed);
        this.emit += fx.cap * 0.03 * dt * this.k;
        const n = Math.floor(this.emit);
        this.emit -= n;
        const burning = this.mgr.fire.burning.length > 0;
        for (let i = 0; i < n; i++) {
            const up = -30 - Math.random() * 25, side = (Math.random() - 0.5) * 80;
            const x = cam.x + w.windX * up - w.windZ * side, z = cam.z + w.windZ * up + w.windX * side;
            fx.spawn(x, game.world.groundAt(x, z) + 0.3 + Math.random() * (burning ? 9 : 2), z, w.windX * wind * 0.9, burning ? 0.8 : 0.2, w.windZ * wind * 0.9, burning && Math.random() < 0.5 ? EMBER : GRIT);
        }
    }
    settle() {
        const w = this.game.world.weather;
        w.set(w.setting, this.mgr.rate > 4);
        this.mgr.wx.forecast.say('The wind is easing. The hills stay tinder-dry: fire danger remains very high.', 9);
    }
    after() { return this.t < 20; }
    end() { const w = this.game.world.weather; w.set(w.setting, false); }
}

// ------------------------------------------------------------------ a cloudburst and a flash flood
// A desert thunderstorm empties itself on the city in a quarter of an hour. The ground takes none of it: the water
// runs to the lowest street round the player (a wash, an underpass) and stands there deep enough to float a car, then
// drains in a fraction of the time a river flood takes. It is the game's flood (game/disasters/flood.js: the sheet,
// cars adrift, stalled engines, people making for higher ground), found and timed differently, under a held storm.
export class Cloudburst extends Flood {
    constructor(game, mgr, o) {
        const world = game.world, plan = world.plan;
        // the lowest point of a street within reach: the wash or the underpass
        let bx = o.x, bz = o.z, bh = 1e9;
        const R = o.reach ?? 520;
        for (const n of plan.nodes) {
            if (!n) continue;
            const dx = n.x - o.x, dz = n.z - o.z, d2 = dx * dx + dz * dz;
            if (d2 > R * R || d2 < 30 * 30) continue;
            const hgt = plan.heightAt(n.x, n.z);
            if (hgt < bh && hgt > world.baseWaterLevelAt(n.x, n.z) + 0.6) { bh = hgt; bx = n.x; bz = n.z; }
        }
        super(game, mgr, { ...o, x: bx, z: bz, mode: 'local', radius: o.radius ?? 170, rise: o.rise ?? 22, hold: o.hold ?? 38, drain: o.drain ?? 55, level: o.level ?? 1.5 });
        this.warn = 16;
        this.spot = { x: bx, z: bz };
    }
    announce() {
        const f = this.mgr.wx.forecast;
        f.warn('FLASH FLOOD WARNING: a cloudburst over the city. Washes and underpasses will fill in minutes. Turn around.', 12);
        f.say('Flash flood warning. Torrential rain on hard ground: low streets, washes and underpasses flood within minutes and drain within the hour.', 10);
        if (this.game.audio) this.game.audio.alert();
    }
    line() { return this.phase === 'warning' ? 'FLASH FLOOD WARNING' : this.phase === 'aftermath' ? 'Flash flood draining' : `FLASH FLOOD: ${this.depth.toFixed(1)} m of water in the low streets`; }
    warnStep() { this.game.world.weather.sim.hold('storm', false, 0.5 * clamp(this.t / this.warn, 0, 1)); }
    begin() { super.begin(); this.game.world.weather.sim.hold('storm', this.mgr.rate > 4, 1); }
    step(h, game) { this.harm.depth = Math.max(this.harm.depth || 0, this.depth); return super.step(h, game); }
    settle() {
        const w = this.game.world.weather;
        w.set(w.setting, this.mgr.rate > 4);
        const P = this.spot;
        this.sirenOn = false;
        this.site = this.mgr.response.open(P.x, P.z, 70, this.drainT, { max: 5, vehicles: ['firetruck', 'police'] });
        this.mgr.wx.forecast.say('The cloudburst is over. The water is running off: the low streets stay closed until it has.', 9);
    }
    end() { const w = this.game.world.weather; w.set(w.setting, false); super.end(); }
}

// ------------------------------------------------------------------ a winter snowstorm
// The blizzard of game/disasters/storms.js as a north-eastern city gets it most winters: a day's heavy snow on a
// strong wind, less of a whiteout, the same deep snow, ice and broken branches after it.
export class Snowstorm extends Blizzard {
    constructor(game, mgr, o) {
        super(game, mgr, { ...o, len: o.len ?? 130 });
        this.warn = 22;
    }
    announce() {
        const f = this.mgr.wx.forecast;
        f.warn('WINTER STORM WARNING: heavy snow and strong wind. 20 to 30 cm by the time it ends. Travel only if you must.', 12);
        f.say('Winter storm warning. Heavy snow, blowing and drifting, ice under it. Side streets will not be ploughed for hours.', 10);
        if (this.game.audio) this.game.audio.alert();
    }
    line() { return this.phase === 'warning' ? 'WINTER STORM WARNING' : this.phase === 'aftermath' ? `Snow on the ground: ${Math.round(this.game.world.weather.snowDepth)} cm, ice on the roads` : 'WINTER STORM: heavy snow'; }
    begin() { this.game.world.weather.sim.hold('blizzard', this.mgr.rate > 4, 0.82); }
    settle() { super.settle(); this.mgr.wx.forecast.say(`The snow has stopped. ${Math.round(this.game.world.weather.snowDepth)} cm on the ground. Ploughs are out on the avenues.`, 9); }
}

// What the forecast says of each kind some hours ahead (Disasters.schedule), and on the phone.
export const OUTLOOK = {
    duststorm: (at) => `Dust storm expected around ${at}`,
    cloudburst: (at) => `Flash flood watch: thunderstorms with torrential rain around ${at}`,
    hotwind: (at) => `Fire weather watch: hot, dry wind from around ${at}`,
    snowstorm: (at) => `Winter storm watch: heavy snow from around ${at}`,
    tornado: (at) => `Tornado watch until ${at}: storms able to produce tornadoes`,
    earthquake: () => 'Aftershocks possible in the next hours',
};
export const ADVICE = {
    duststorm: 'Pull off the road, lights off, and wait: it passes in under an hour.',
    cloudburst: 'Keep out of washes and underpasses. Half a metre of moving water floats a car.',
    hotwind: 'No open flames. Know your way out of the hills.',
    snowstorm: 'Stay in if you can. Deep snow holds a car fast; the avenues are ploughed first.',
    tornado: 'Be ready to get indoors, away from windows, when the warning comes.',
    earthquake: 'Keep away from glass and building fronts. Drive slowly: roads may be cracked.',
};
