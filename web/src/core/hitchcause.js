// The cause of a long frame, in a few words, and the frame counter's floor line.
//
// hitchCause(perf, ms): called by the frame floor (core/floor.js) when a single late frame comes
// between frames that were not (a hitch). core/perf.js has recorded the frame as a long one
// (interval over 34 ms and over 2.2 times the usual frame) with its parts sorted by time; the
// largest part names the cause. A frame whose script time is a small share of its length was
// late outside the game's own code: a garbage collection, the browser or the graphics driver
// (a shader compiled on first use shows as new programs).

const NAMES = {
    streaming: 'world chunk built', 'vehicle physics': 'car physics', 'soft body': 'soft-body car', 'car bodies': 'car body update',
    People: 'people', Traffic: 'traffic', animals: 'animals', audio: 'audio', draw: 'drawing (driver)', 'vehicle visuals': 'car visuals',
};

export function hitchCause(perf, ms) {
    if (!perf) return '';
    const h = perf.hitches && perf.hitches.length ? perf.hitches[perf.hitches.length - 1] : null;
    if (!h || h.frame !== perf.frames) return 'outside the game\'s code (garbage collection, browser or driver)';
    if (h.newPrograms > 0) return 'shader compiled';
    if (h.note && /autosave/.test(h.note)) return 'autosave';
    // (a part that names its own sub-part: traffic's note, ai/traffic.js)
    const sub = h.note && /traffic: ([^,]+?) \d+ ms/.exec(h.note);
    if (sub && h.parts && h.parts[0] && h.parts[0][0] === 'Traffic') return `traffic (${sub[1]})`;
    const top = h.parts && h.parts[0];
    if (!top || h.script < h.interval * 0.35 || top[1] < 5) return 'outside the game\'s code (garbage collection, browser or driver)';
    return NAMES[top[0]] || top[0];
}

const SHORT = { gpu: 'chip', cpu: 'processor', hitch: 'hitches only', strict: 'strict', res: 'dynamic resolution' };

// The second line of the frame counter: the floor's target and 1 % low, the steps taken on each side
// (graphics chip, processor) and why the last look took or did not take one, the hitches and their
// most common cause, the chip's time.
export function floorLine(fl, gs) {
    const sm = fl.summary(), held = fl.low > 0 ? fl.low >= sm.target - 0.5 : true;
    let t = `<br><i>floor ${sm.target}${sm.mode === 'gentle' ? '' : ` (${sm.mode})`}: ${fl.low > 0 ? Math.round(fl.low) : '-'} ${held ? 'held' : 'at risk'}`;
    if (sm.mode === 'strict' && fl.level) t += ` &middot; quality step ${fl.level}/${sm.total}`;
    else if (fl.level) t += ` &middot; steps: chip ${sm.gpu.length} (${sm.gpu.join(', ') || '-'}), processor ${sm.cpu.length} (${sm.cpu.join(', ') || '-'})`;
    if (sm.side) t += ` &middot; now: ${SHORT[sm.side] || sm.side}`;
    if (sm.hitches) t += ` &middot; hitches ${sm.hitches}${sm.topHitch ? `, mostly ${sm.topHitch}` : ''}`;
    if (gs) t += ` &middot; gpu ${gs.mean.toFixed(1)} ms`;
    return t + '</i>';
}
