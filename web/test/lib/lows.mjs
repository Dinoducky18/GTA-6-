// (round 25) Average, 1 % low and 0.1 % low of a list of frame times (ms), as players and reviewers quote them:
//   avg      the mean frame time
//   low1     the mean of the slowest 1 % of frames (at least one frame)
//   low01    the mean of the slowest 0.1 % of frames (at least one frame)
// Each also as frames a second (1000 / ms). A list of fewer than 100 frames gives a 1 % low of its single slowest frame.
export function lows(list) {
    const a = Array.from(list).filter((x) => x > 0 && isFinite(x)).sort((x, y) => y - x);
    if (!a.length) return { n: 0, avg: 0, low1: 0, low01: 0, fps: 0, fps1: 0, fps01: 0 };
    const mean = (k) => { let s = 0; for (let i = 0; i < k; i++) s += a[i]; return s / k; };
    const avg = a.reduce((x, y) => x + y, 0) / a.length;
    const low1 = mean(Math.max(1, Math.round(a.length * 0.01))), low01 = mean(Math.max(1, Math.round(a.length * 0.001)));
    const r = (x) => +x.toFixed(2), f = (x) => +(1000 / x).toFixed(1);
    return { n: a.length, avg: r(avg), low1: r(low1), low01: r(low01), fps: f(avg), fps1: f(low1), fps01: f(low01) };
}
export const lowsText = (l) => `avg ${l.avg} ms (${l.fps}/s), 1 % low ${l.low1} ms (${l.fps1}/s), 0.1 % low ${l.low01} ms (${l.fps01}/s) over ${l.n} frames`;
