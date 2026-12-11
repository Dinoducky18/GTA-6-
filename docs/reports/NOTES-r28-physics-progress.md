# Round 28 physics: progress notes

| # | Item | State |
|---|------|-------|
| 1 | web/src/vehicles/realperf.js: published figures for 128 cars (0-60, 1/4 mile, top speed, 60-0, Cd, frontal area, weight split, layout, engine) and physFor() deriving drag, rolling resistance, grip, brakes, gearing, redline, governor, ABS/TC/ESC, LSD, tyre slip peak | done |
| 2 | Rigid car (vehicles/car.js): weight split (centre of mass off-centre, per-axle springs and anti-roll bars), Pacejka-style side force with per-car peak slip angle, load sensitivity, open/limited-slip differentials, traction control, ABS or locking brakes, friction ellipse, rolling resistance, torque curves by engine type, launch clutch slip, governor, era shift times, flooding buoyancy | done |
| 3 | Soft-body car: gets layout, front share (held at >= 0.48), LSD, top speed limit, TC from the same data; rear tyre stagger | done |
| 4 | web/test/realperf.test.mjs: game vs real table, rigid and soft | done |
| 5 | Pre-existing: the soft-body solver weaves above ~250 km/h on a straight (on main too) | open |
| 6 | Surfaces, crash restitution and damage by change of speed, crush strength, airbags, flooding cars, boat hydrostatics, rotating inertia, power curve | done |
| 7 | Tests: realperf rigid 122/130, soft 30/34; boot, softbody_game, r25crash, softbody, ragdoll pass; crumple same 50 failures as main; firstdrive Lite and Mini measured | done |
