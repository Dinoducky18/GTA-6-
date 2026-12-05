// Round 20 (AI): every number the AI is tuned by, in one place. The traffic, the people on the street, the police and
// the officers on foot read these each frame, so a value changed while the game runs (game.aiTune.traffic.honkAfter = 2
// in the console, or from a test) takes effect at once. Nothing here is saved with the game.
//
// Distances in metres, times in seconds, speeds in metres a second.

export const AI = {
    // ---- how often things think, by distance from the player (the camera's car or feet) ------------------------------
    tiers: {
        // cars: within `near` they look round every frame; within `mid` every 2nd; beyond every 4th. Between looks a car
        // keeps the acceleration it chose and its place is moved every frame, so nothing is seen to jump.
        carNear: 70, carMid: 150, carMidEvery: 2, carFarEvery: 4,
        // people: within `near` every frame; within `mid` every 2nd; beyond every 4th (with the time of the frames missed)
        pedNear: 45, pedMid: 95, pedMidEvery: 2, pedFarEvery: 4,
        // a traffic car further than this behind the camera is not drawn at all (0: every car always is)
        drawBehind: 60,
        // the traffic's decisions (who is in front, who may enter a junction, lane changes) are asked this often (seconds):
        // of the worker; and of the main thread when there is no worker. Everything else for the worker (sight lines, the
        // police's plan) travels with them in the same message: waking a worker costs more than what is sent
        brainSecs: 0.064, brainSecsMain: 0.1, flushFrames: 4,
        // the worker is used when it pays: a message to it costs the main thread a fixed price (measured as the game
        // runs: link.postMs; from a few hundredths of a millisecond to half a millisecond on a slow machine), so
        //   - with fewer cars than this and no chase on, the decisions are made on the main thread (a few microseconds);
        //   - messages are spaced so that sending them takes at most this share of the main thread's time
        //   - and the worker is only used while the work handed over is worth more than the message (workerGain times
        //     its price); every `probeSecs` seconds one message is sent anyway, to know the price
        workerMinCars: 24, postBudget: 0.003, brainSecsMax: 0.16, workerGain: 1.3, probeSecs: 3,
        // patrol cars: sight lines and the walls ahead are looked at this often (frames), each car in its own frame
        policeSightEvery: 4, policeProbeEvery: 3,
    },
    // ---- the traffic ------------------------------------------------------------------------------------------------
    traffic: {
        comfortBrake: 3.2,        // the braking a driver plans with (m/s2): the distance kept grows with the speed squared
        hardBrake: 9,             // the most a car can brake
        stopGap: 2.0,             // metres left to the bumper in front when stopped
        amberStop: 4.5,           // a driver stops at amber when this braking is enough
        // lane changes on a road of two lanes a way: round a car going slower than `slowBy` under what this driver wants,
        // when the other lane is clear `clearAhead` in front and `clearBehind` behind; not within `nearJunction` of a turn
        laneSlowBy: 3.0, laneClearAhead: 14, laneClearBehind: 9, laneNearJunction: 45, laneAgain: 6, laneShiftSpeed: 1.6,
        // the player's car: a driver brakes for it as for any car; when it stands in the way he honks after `honkAfter`,
        // and when it comes at him head on or cuts in close he swerves towards the kerb (at most `swerveMax` metres)
        honkAfter: 2.2, honkAgain: 3.5, swerveMax: 1.1, swerveTime: 1.4, swerveSpeed: 2.4, cutInGap: 9,
        // a siren behind: slow down and keep to the kerb
        sirenRange: 70, sirenSlow: 0.45, sirenShift: 0.9,
        // after a crash: seconds standing before the driver drives on (the car must be in a lane and hardly damaged)
        rejoinAfter: 3,
    },
    // ---- people on the street ---------------------------------------------------------------------------------------
    peds: {
        avoidRange: 2.2,          // two walkers this near (and coming at each other) step aside
        avoidShift: 0.55,         // by this much, each to his right
        avoidSpeed: 1.2,          // how fast the sidestep is taken and given up
        kerbCar: 5.5,             // a moving car this near on the pavement side: stand back from the kerb
        // danger: a shot, a blast, a car on the pavement. Within `panicR` of it people run; further out (to the scare's
        // radius) a share of them duck where they are instead. Fear wears off: `calm` seconds of quiet per unit of fear.
        panicR: 14, duckShare: 0.4, duckMin: 2.5, duckMax: 6, fleeSpeed: 5.5, calm: 6,
        fleeLook: 9,              // a runner looks this far ahead for a wall and turns along it
        carOnWalk: 12,            // a car this near, off the road and coming this way at over `carOnWalkSpeed`: dive away
        carOnWalkSpeed: 3,
    },
    // ---- the police ---------------------------------------------------------------------------------------------------
    police: {
        planEvery: 0.5,           // seconds between plans (who chases, who cuts off, who searches where): made in the worker
        // the public: a wanted car driven fast past people is phoned in. Every `publicEvery` seconds, when he drives at
        // over `publicSpeed` with at least `publicMin` people or drivers within `publicRange`, the cars are told where he
        // is and which way he is going (the stars still only hold while an officer sees him)
        publicEvery: 3, publicSpeed: 10, publicRange: 35, publicMin: 2,
        // (round 23) drivers count from further off than people on foot (Los Angeles and Las Vegas have few walkers: whole chases went
        // unreported there); a wanted car that has stopped, out of the cars' sight, is phoned in too, less often (people take a moment
        // to notice it), while the chase is fresh and near: within `publicStillFor` seconds and `publicStillReach` metres of the last
        // sight or report (where the sirens were). Getting well away first, or hiding long enough in a quiet place, still loses them.
        publicCarRange: 1.6, publicStillEvery: 5, publicStillFor: 40, publicStillReach: 300,
        hotFor: 12,               // out of sight for less than this, a fast player is chased along the road he was on (a hot pursuit);
                                  // after it the search begins
        aheadShare: 0.7,          // of the cars sent after a fast player, this share come from ahead of him (out of view)
        leadTime: 4.5,            // the cut-off cars aim for where the player will be in this many seconds, along his road
        leadMax: 220,             // ... at most this far ahead
        boxRange: 26,             // within this of a slow player the cars take a side each: ahead, behind, beside
        boxSpeed: 9,              // ... when the player goes slower than this
        chasers: 2,               // cars that follow the player directly; the others cut off, flank and block
        searchRing: [45, 90, 150],// lost him: the cars spread over the junctions this far from where he was last seen
        searchSpeed: 15,          // and drive at this speed, lights on
        searchHold: 5,            // seconds at a search point before taking the next one
        ramSpeed: 6,              // closing speed kept when right behind the player
        // traffic in a patrol car's way: it steers round a car within `passLook` seconds ahead and slows behind one it
        // cannot get round, instead of ramming it
        passLook: 0.9, passSteer: 0.42, passGap: 5,
        stuckRetire: 3,           // stuck this many times in half a minute out of sight: the car gives up, another is sent
        sightRange: 170,
    },
    // ---- officers (and anyone else who fights on foot) -------------------------------------------------------------------
    combat: {
        magazine: 12,             // shots before a reload
        reloadTime: 2.4,
        burst: [2, 4],            // shots in a burst, then back down behind cover for `duck` seconds
        duck: [1.0, 2.2],
        shotGap: [0.28, 0.5],     // between the shots of a burst
        coverDist: 0.9,           // how far from the car's side an officer crouches
        flankAfter: 4,            // no clear shot for this long: one of a pair works round to the side
        flankDist: 9, flankSpeed: 3.6, flankMax: 14,
        suppressed: 1.6,          // a bullet close by keeps a head down this long
        maxRange: 85,
    },
};

// (for the tests and the console: game.aiTune)
export function installTuning(game) { game.aiTune = AI; return AI; }
