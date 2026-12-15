// Paparazzi Chase: five photographs of a film star's car on its way from Hollywood Boulevard to its hotel.
//
// The star's car (one of the missions' cars: missions/actors.js, driven along a route) pulls out a little way
// up the street from the marker and makes for its hotel: the nearest district of offices and towers that is
// more than a kilometre and a half away. A picture is taken whenever the player has been within 25 m of the
// car for 2 s, then the camera needs 4 s before the next. Every picture is sold as it is taken; five of them
// before the car is at the hotel wins, and a quick set earns a bonus. Out of sight (150 m) for 15 s: lost.
import { clock, cash, way } from './util.js';
import { usd } from '../../prices.js';

const SHOTS = 5, NEAR = 25, HOLD = 2, COOL = 4;
const FAR = 150, LOSE = 15;
const FEE = usd('reward', 250);                // dollars a picture (round 31: 2026 dollars, prices.js)
const MARKS = [60, 100, 160];                  // seconds to the fifth picture
const PAY = { GOLD: usd('reward', 1500), SILVER: usd('reward', 900), BRONZE: usd('reward', 400) };
const HOTELS = { district: ['midtown', 'towers'] };

export function paparazzi(CG, game) {
    const cars = () => game.missions.cars;
    // where the star's car is going: the lane in the nearest district of offices and towers some way off
    const hotel = (from) => {
        let best = null, bd = Infinity;
        for (const d of CG.where.districts(HOTELS)) {
            const far = Math.hypot(d.seed[0] - from.x, d.seed[1] - from.z);
            if (far < 1500 || far > bd) continue;
            best = d; bd = far;
        }
        const k = best ? CG.kerb(best.seed[0], best.seed[1], 'lane') : null;
        if (k) k.name = best.name;
        return k;
    };
    const STATE = ['get within 25 m', 'hold it there', 'camera winding on', 'out of sight'];
    const words = (s) => `Pictures ${s.shots}/${SHOTS} · ${STATE[s.state]}${s.state === 3 ? `: ${s.left} s` : ''}`;

    const def = {
        id: 'la_paparazzi', name: 'Paparazzi Chase', blurb: 'photograph a film star\'s car before it reaches its hotel',
        kind: 'drive', at: { landmark: 'city_la_boulevard' }, color: 0xff4fa0, r: 4, unit: 's',
        start(run) {
            const p = def.p, yaw = p.yaw || 0;
            // 80 m up the street from the marker, in the lane
            const from = CG.kerb(p.x + Math.sin(yaw) * 80, p.z + Math.cos(yaw) * 80, 'lane', 120);
            const to = from ? hotel(from) : null;
            if (!from || !to) { game.ui.message('No star on the Boulevard today', 3); return false; }
            // the car stands in the lane that leads to the hotel, facing that way: if the way there sets off
            // against this lane, in the lane across the street
            const pts = way(game, from, to), nr = game.world.plan.nearestRoad(from.x, from.z, 30);
            if (pts && nr && (pts[1].x - pts[0].x) * Math.sin(from.yaw) + (pts[1].z - pts[0].z) * Math.cos(from.yaw) < 0) {
                from.x = 2 * nr.x - from.x; from.z = 2 * nr.z - from.z; from.yaw += Math.PI;
            }
            const s = run.s = { from, to, req: null, car: null, shots: 0, hold: 0, cool: 0, lost: 0, state: 0, left: LOSE, said: 0, sold: 0, note: '', tmp: { x: 0, z: 0, yaw: 0 } };
            s.req = cars().spawn({ kind: 'saloon', paint: 0xf4f1ea, finish: 'metallic', tint: 0.85, mode: 'route', to, speed: 14 }, from.x, from.z, from.yaw || 0, (car) => { s.car = car; });
            s.note = words(s);
            game.ui.message(`A film star is leaving for her hotel in ${to.name}. ${SHOTS} pictures of the car: stay within ${NEAR} m. ${cash(FEE)} a picture.`, 6);
            return true;
        },
        update(run, dt, CG) {
            const s = run.s, car = s.car;
            run.note = s.note;
            if (!car) { CG.route(s.from, 'The star\'s car'); return undefined; }
            if (!game.vehicles.includes(car)) return 'fail:The car is gone';
            if (car.wreck) return 'fail:The car is wrecked: nobody buys those pictures';
            const c = car.group.position, P = game.playerPos();
            const d = Math.hypot(P.x - c.x, P.z - c.z);
            CG.route(c, 'The star\'s car');
            if (car.ai.arrived || Math.hypot(c.x - s.to.x, c.z - s.to.z) < 20) return 'fail:She is inside the hotel';
            let state = 0, left = s.left;
            if (s.cool > 0) s.cool -= dt;
            if (d > FAR && run.t > 5) {
                s.lost += dt; state = 3; left = Math.ceil(LOSE - s.lost);
                if (s.lost > LOSE) return 'fail:You lost the car';
            } else {
                s.lost = 0;
                if (s.cool > 0) state = 2;
                else if (d < NEAR) { state = 1; s.hold += dt; } else s.hold = Math.max(0, s.hold - dt);
            }
            if (s.hold >= HOLD) {
                s.hold = 0; s.cool = COOL; s.shots++; s.sold += FEE; state = 2;
                game.money += FEE;
                game.ui.big(`PICTURE ${s.shots}/${SHOTS}`, 1.2);
                if (game.audio) { game.audio.click(); game.audio.cash(); }
                if (s.shots >= SHOTS) {
                    const t = Math.round(run.t * 100) / 100, medal = CG.medal(t, MARKS, true), pay = usd('reward', 500) + (PAY[medal] || 0);
                    run.result = { score: t, unit: 's', low: true, pay, medal, text: `${SHOTS} pictures in ${clock(t)}, sold for ${cash(s.sold)}; bonus` };
                    return 'done';
                }
            }
            // (the words are made again only when they change)
            if (state !== s.state || left !== s.left || s.shots !== s.said) { s.state = state; s.left = left; s.said = s.shots; s.note = words(s); }
            return undefined;
        },
        // the star's car goes (or is never made, if it had not come yet)
        end(run) {
            const s = run.s, C = cars();
            if (!s) return;
            if (s.req) { const i = C.pending.indexOf(s.req); if (i >= 0) C.pending.splice(i, 1); }
            const car = s.car || (s.req && s.req.car);
            if (car) C.remove(car);
            s.car = null; s.req = null;
        },
        // for the tests: sit a dozen metres behind the car
        auto(run, CG) {
            const s = run.s, car = s && s.car, v = game.vehicle;
            if (!car) return;
            const c = car.group.position;
            s.tmp.x = c.x - Math.sin(car.yaw) * 12; s.tmp.z = c.z - Math.cos(car.yaw) * 12; s.tmp.yaw = car.yaw;
            CG.tp(s.tmp);
            if (v) v.vel.set(0, 0, 0);
        },
    };
    return def;
}
