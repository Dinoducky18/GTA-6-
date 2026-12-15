// Round 31: the frame budget (core/spread.js) without a browser: how much of a frame the world's building work may take.
//   node web/test/spread.test.mjs
import { FrameBudget, SPREAD } from '../src/core/spread.js';

let fails = 0;
const ok = (c, name, detail) => { console.log(`  ${c ? 'ok  ' : 'FAIL'} ${name}${detail !== undefined ? ': ' + detail : ''}`); if (!c) fails++; };
const B = new FrameBudget();
// a frame at a cap of 30 (33.3 ms): the drawing after the building work usually takes 8 ms
const frame = (used, tail = 8, interval = 33.3, base = 2.5) => { B.begin(1000, 30, interval); B.tail = tail; return B.streamBudget(base, 1000 + used); };
for (let i = 0; i < 40; i++) frame(10);
ok(frame(10) > 2.5 && frame(10) <= 3.75, 'a light frame (10 ms used): more than the base, at most 1.5 times', frame(10).toFixed(2));
ok(frame(17) === 2.5, 'a normal frame (17 ms used): the base', frame(17).toFixed(2));
const cut = frame(19.5);
ok(cut < 2.5 && cut >= SPREAD.MIN_MS, 'a fuller frame (19.5 ms): cut to what fits', cut.toFixed(2));
const s1 = frame(24), s2 = frame(24), s3 = frame(24);
ok(s1 === 0 && s2 === 0 && s3 === SPREAD.MIN_MS, 'a heavy frame (24 ms): waits, at most two frames running, then the minimum', `${s1}, ${s2}, ${s3}`);
B.begin(1000, 30, 33); const after = (B.begin(2000, 30, 120), B.streamBudget(2.5, 2005));
ok(after === SPREAD.MIN_MS, 'just after a hitch (120 ms): the minimum', after);
ok(frame(60, 20) === 2.5, 'a machine that is late anyway (60 ms used, 20 more to come): the base, the city keeps filling in');
ok(B.streamBudget(1e9, 1010) === 1e9, 'no budget (the title screen, a jump): untouched');
// the tail: measured from the end of the building work to the end of the frame
const T = new FrameBudget(); T.begin(0, 60, 16); T.streamDone(5); T.end(17);
ok(T.tail > 4 && T.tail < 12, 'the tail follows the drawing time', T.tail.toFixed(2));
console.log(fails ? `[spread] FAILED: ${fails}` : '[spread] all checks passed');
process.exit(fails ? 1 : 0);
