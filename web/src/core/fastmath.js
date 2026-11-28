// Math.hypot without the garbage.
//
// The browser's own Math.hypot is a builtin the optimising compiler does not inline: every
// call hands it its arguments as numbers on the heap and gets one back, 16 bytes each. The
// game calls it 416 times in its code, many of them inside loops over vertices, hair
// points, cars and people: on the full build that was half of all the garbage of a frame
// (the hair's simulation alone 320 KB a frame, a collection every second or so, each a
// pause inside a frame). A plain function of the same name is inlined where it is hot and
// allocates nothing.
//
// It gives what Math.hypot gives for the lengths a game has (no scaling against overflow
// near 1e154, which nothing here reaches). Imported first by main.js, for its effect.

const sqrt = Math.sqrt, abs = Math.abs, builtin = Math.hypot;

function hypot(x, y, z, w) {
    if (z === undefined) return y === undefined ? (x === undefined ? 0 : abs(+x)) : sqrt(x * x + y * y);
    if (w === undefined) return sqrt(x * x + y * y + z * z);
    if (arguments.length > 4) return builtin.apply(Math, arguments);
    return sqrt(x * x + y * y + z * z + w * w);
}

if (!Math.hypot.sbsFast) {
    hypot.sbsFast = true;
    try { Math.hypot = hypot; } catch (e) { /* a frozen Math: the builtin stays */ }
}
