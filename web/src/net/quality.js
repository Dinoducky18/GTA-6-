// Round 31 (multiplayer): the connection-quality indicator. From the round trip, how unevenly the updates come and the
// share lost, a level the player can read at a glance: four bars (good), three, two, one (poor), and a plain line of
// what it means. Thresholds are for a driving game where friends are drawn a little in the past anyway.

export const LEVELS = [
    { bars: 1, name: 'poor', text: 'Poor connection: friends may jump about' },
    { bars: 2, name: 'fair', text: 'Fair connection: a little delay' },
    { bars: 3, name: 'good', text: 'Good connection' },
    { bars: 4, name: 'great', text: 'Great connection' },
];

// { rtt, jitter, loss (0..1), stale (ms since the host was last heard) } -> { level 0..3, bars, name, text, ms, lossPct }
export function quality({ rtt = 0, jitter = 0, loss = 0, stale = 0 } = {}) {
    let level;
    if (stale > 2500 || rtt > 600 || loss > 0.15) level = 0;
    else if (rtt > 300 || jitter > 80 || loss > 0.06) level = 1;
    else if (rtt > 120 || jitter > 30 || loss > 0.015) level = 2;
    else level = 3;
    const L = LEVELS[level];
    return { level, bars: L.bars, name: L.name, text: stale > 2500 ? 'Connection lost... waiting' : L.text, ms: Math.round(rtt), lossPct: Math.round(loss * 100) };
}
