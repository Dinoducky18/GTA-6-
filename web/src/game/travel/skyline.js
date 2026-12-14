// The loading card of a flight (round 22): the destination's skyline as a drawing and a line about the city,
// shown from the end of the departure scene, over the loading screen of the page that loads next, until the
// arrival scene begins. Drawn here as an SVG from a few shapes per city: original drawings, no pictures.
// No imports (it is shown before the game stands).

export const CITY_LINES = {
    miami: ['Miami', 'Warm water on three sides, and the lights of the beach across the bay.'],
    newyork: ['New York', 'Two rivers, three bridges, and an avenue that is always moving.'],
    atlanta: ['Atlanta', 'A city in a forest, with the counties rolling out beyond the perimeter.'],
    losangeles: ['Los Angeles', 'The basin, the dry river, and the sign up on the hill.'],
    lasvegas: ['Las Vegas', 'A mile of light, and the desert standing right behind it.'],
    houston: ['Houston', 'Towers on a bayou, freeways in loops, and a thunderstorm every afternoon.'],
    chicago: ['Chicago', 'Towers on the river, a railway in the air, and the lake as far as the eye can see.'],
    sanfrancisco: ['San Francisco', 'Steep hills, two great bridges, painted houses, and the fog pouring in through the strait.'],
    neworleans: ['New Orleans', 'Iron balconies, streetcars under the oaks, a brass band round every corner, and the great river bending past it all.'],
    seattle: ['Seattle', 'Towers climbing up from the bay, ferries on the water, the needle in its park, and the mountain out on a clear day.'],
};

// a small seeded generator, so a city's skyline is the same every time
const rnd = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const rect = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}z`;
// the windows of a block: a few lit ones
function lights(r, x, top, w, h) {
    let s = '';
    for (let yy = top + 6; yy < top + h - 6; yy += 9) for (let xx = x + 4; xx < x + w - 5; xx += 8) if (r() < 0.34) s += rect(xx, yy, 3, 4);
    return s;
}
// the filler: ordinary blocks along the horizon (base y = 300), heights by the city's scale
function blocks(r, n, lo, hi, x0 = 0, x1 = 1000) {
    let solid = '', lit = '';
    for (let i = 0; i < n; i++) {
        const w = 26 + r() * 46, x = x0 + r() * (x1 - x0 - w), h = lo + r() * (hi - lo);
        solid += rect(x, 300 - h, w, h);
        if (r() < 0.3) solid += rect(x + w * 0.3, 300 - h - 8, w * 0.4, 8);
        lit += lights(r, x, 300 - h, w, h);
    }
    return [solid, lit];
}
const SHAPES = {
    // a stepped tower with a mast, a tapering tower with a spire, a bridge on two stone towers
    newyork(r) {
        let [s, l] = blocks(r, 30, 60, 170);
        s += rect(455, 110, 60, 190) + rect(465, 80, 40, 30) + rect(476, 58, 18, 22) + rect(484, 12, 2.5, 46);
        s += 'M300 300V120l14-34 6-46 6 46 14 34V300z';
        s += 'M690 300l10-250h10l10 250z';
        s += rect(60, 180, 14, 120) + rect(190, 180, 14, 120) + 'M0 262h260v6H0z' + 'M67 182Q130 262 197 182l0 3Q130 266 67 185zM0 230Q30 200 67 182l0 3Q30 204 0 234zM197 182Q230 200 260 230v4Q230 204 197 185z';
        l += lights(r, 455, 110, 60, 190) + lights(r, 303, 130, 34, 160);
        return [s, l, '#0b1030'];
    },
    // a pointed tower, a round one, a big wheel, and a rim of trees
    atlanta(r) {
        let [s, l] = blocks(r, 22, 50, 130, 120, 880);
        s += 'M470 300V90l22-30 3-40 3 40 22 30V300z';
        s += 'M600 300V120a26 26 0 0 1 52 0V300z';
        s += rect(350, 120, 44, 180) + 'M350 120l22-22 22 22z';
        s += 'M770 232a48 48 0 1 0 0.1 0zm0 8a40 40 0 1 1-0.1 0z' + rect(766, 184, 8, 116) + 'M736 300l34-70 34 70h-8l-26-54-26 54z';
        for (let i = 0; i < 40; i++) { const x = r() * 1000, rr = 14 + r() * 16; s += `M${x} ${300 - rr * 0.6}a${rr} ${rr} 0 1 0 0.1 0z`; }
        l += lights(r, 473, 100, 44, 190) + lights(r, 602, 130, 48, 160) + lights(r, 352, 126, 40, 170);
        return [s, l, '#0c1a2c'];
    },
    // hills with a row of letters, a domed observatory, a round-topped tower
    losangeles(r) {
        let [s, l] = blocks(r, 22, 40, 120, 250, 760);
        s += 'M0 300V210Q120 130 260 170T520 150T780 120T1000 190V300z';
        for (let i = 0; i < 9; i++) s += rect(96 + i * 17, 150 - (i % 2) * 2, 11, 16);
        s += rect(800, 112, 70, 14) + 'M822 112a13 13 0 0 1 26 0z' + 'M804 112a6 6 0 0 1 12 0zM854 112a6 6 0 0 1 12 0z';
        s += 'M520 300V70a22 22 0 0 1 44 0V300z' + rect(538, 24, 8, 26);
        s += rect(610, 110, 46, 190) + 'M610 110l46-18v18z';
        for (let i = 0; i < 9; i++) { const x = 260 + r() * 600; s += rect(x, 258, 2.5, 42) + `M${x + 1} 258l-12-10 12 4-2-14 4 14 12-6-10 10z`; }
        l += lights(r, 522, 80, 40, 210) + lights(r, 612, 116, 42, 180);
        return [s, l, '#1a1230'];
    },
    // a pyramid with its beam, a needle tower, a wheel, a dome, and the mountains behind
    lasvegas(r) {
        let [s, l] = blocks(r, 24, 40, 110, 150, 900);
        s += 'M0 300V236l90-40 80 30 110-56 120 60 130-44 150 52 120-58 110 40 90-30V300z';
        s += 'M120 300l70-104 70 104z';
        s += 'M846 300l8-216h-10l4-10h20l4 10h-10l8 216z' + 'M836 84h48l-6-16h-36z';
        s += 'M560 236a50 50 0 1 0 0.1 0zm0 8a42 42 0 1 1-0.1 0z' + rect(556, 186, 8, 114);
        s += 'M690 300a56 56 0 0 1 112 0z';
        s += rect(380, 150, 52, 150) + rect(440, 170, 46, 130);
        l += lights(r, 382, 156, 48, 140) + lights(r, 442, 176, 42, 120) + 'M189 196l2-190h-4z';
        return [s, l, '#1c0f2e'];
    },
    // a five-sided tower, a tower of gables, a slim tower far off with its beacon, a dome, cranes on the channel
    houston(r) {
        let [s, l] = blocks(r, 26, 40, 120, 140, 860);
        s += 'M430 300V60l30-10 30 10V300z';
        s += rect(520, 120, 52, 180) + 'M520 120l9-14 9 14 8-14 9 14 9-14 8 14z' + rect(530, 90, 32, 16) + 'M530 90l8-12 8 12 8-12 8 12z';
        s += 'M610 300V80a24 18 0 0 1 48 0V300z';
        s += rect(160, 70, 26, 230) + 'M160 70l13-22 13 22z' + rect(171.5, 30, 3, 18);
        s += 'M250 300a60 26 0 0 1 120 0z';
        for (let i = 0; i < 3; i++) { const x = 880 + i * 40; s += rect(x, 200, 4, 100) + rect(x + 16, 200, 4, 100) + rect(x - 30, 196, 70, 6); }
        l += lights(r, 433, 70, 54, 220) + lights(r, 522, 126, 48, 170) + lights(r, 612, 90, 44, 200) + 'M172 30l-40-24h4l38 22z';
        return [s, l, '#0d1830'];
    },
    // the black tower of nine tubes with its two antennas, the tapering X-braced tower, two round cob towers, a clock
    // tower, the elevated railway on its columns along the front, a big wheel on the pier and the flat lake
    chicago(r) {
        let [s, l] = blocks(r, 30, 50, 140, 60, 900);
        s += rect(300, 100, 24, 200) + rect(324, 40, 24, 260) + rect(348, 70, 24, 230) + rect(330, 8, 2.5, 32) + rect(342, 2, 2.5, 38);
        s += 'M600 300l12-214h30l12 214z' + rect(616, 40, 2.5, 46) + rect(634, 40, 2.5, 46);
        s += 'M470 300V150a14 14 0 0 1 28 0V300zM508 300V150a14 14 0 0 1 28 0V300z';
        s += rect(206, 150, 34, 150) + rect(214, 110, 18, 40) + 'M214 110l9-26 9 26z';
        s += 'M0 262h1000v7H0z';
        for (let i = 0; i < 25; i++) s += rect(i * 42 + 4, 269, 4, 31);
        s += 'M880 214a44 44 0 1 0 0.1 0zm0 7a37 37 0 1 1-0.1 0z' + 'M846 300l34-86 34 86h-7l-27-70-27 70z';
        l += lights(r, 302, 106, 68, 190) + lights(r, 604, 96, 44, 200) + lights(r, 472, 156, 62, 140) + lights(r, 208, 156, 30, 140) + 'M330 8h3v3h-3zM342 2h3v3h-3z';
        return [s, l, '#0b1430'];
    },
    // slabs with rounded corners, a causeway on low arches, and palms
    // the red bridge on its two towers on the left, the needle pyramid, a fluted tower on a hill, painted gables
    sanfrancisco(r) {
        let [s, l] = blocks(r, 22, 30, 110, 330, 900);
        s += 'M300 300V250Q420 200 520 232T720 220T900 246L1000 236V300z';
        s += rect(70, 60, 9, 240) + rect(230, 60, 9, 240) + 'M0 250h330v6H0z' + 'M0 150Q40 120 74 62l1 3Q40 124 0 154zM79 62Q155 240 230 62l1 3Q155 246 79 65zM239 62Q280 120 330 200v4Q280 124 239 65z';
        for (const y of [96, 150, 210]) s += rect(66, y, 17, 5) + rect(226, y, 17, 5);
        s += 'M560 300L590 40l2-36 2 36 30 260z' + 'M568 210h-8v-60h6zM616 210h8v-60h-6z';
        s += 'M740 228v-70h14v70z' + rect(737, 150, 20, 8);
        for (let i = 0; i < 6; i++) { const x = 820 + i * 26; s += `M${x} 300V262l13-14 13 14V300z`; }
        l += lights(r, 574, 120, 36, 170) + 'M590 6l-1 -6h6l-1 6z';
        return [s, l, '#141a2e'];
    },
    // the cathedral's three spires, the dome, the towers of the business district, the cantilever bridge over the river,
    // a riverboat with its twin stacks, and the old quarter's balconied rows
    neworleans(r) {
        let [s, l] = blocks(r, 20, 30, 120, 300, 700);
        s += rect(380, 120, 40, 180) + rect(430, 90, 34, 210) + rect(472, 140, 30, 160);
        s += 'M150 300V236a90 42 0 0 1 180 0V300z' + rect(150, 230, 180, 8);
        s += rect(560, 200, 70, 100) + 'M560 200l35-12 35 12z' + rect(586, 120, 18, 80) + 'M586 120l9-70 9 70z' + rect(564, 160, 12, 40) + 'M564 160l6-40 6 40z' + rect(614, 160, 12, 40) + 'M614 160l6-40 6 40z';
        s += 'M680 300V262h320v38z' + 'M690 262L760 170L830 262zM850 262L920 170L990 262z' + 'M680 268h320v-4H680z';
        for (let i = 0; i < 8; i++) s += rect(700 + i * 36, 262, 4, 38);
        s += 'M40 300V270h96v-10h-80v-8h70v-14h8v14h4v18h12v30z' + rect(62, 222, 5, 30) + rect(76, 222, 5, 30);
        for (let i = 0; i < 6; i++) { const x = 0 + i * 24; s += rect(x, 276 - (i % 2) * 6, 22, 30) + rect(x, 286 - (i % 2) * 6, 22, 2); }
        l += lights(r, 382, 128, 36, 160) + lights(r, 432, 98, 30, 190) + lights(r, 474, 148, 26, 140) + 'M150 230h180v2H150z';
        return [s, l, '#1a1230'];
    },
    // the volcano far off behind everything, the needle tower with its saucer, the black tower, the stepped towers, the big
    // wheel on the pier, a ferry on the water and the cranes of the island
    seattle(r) {
        let [s, l] = blocks(r, 24, 40, 130, 250, 780);
        s += 'M520 300L700 150Q740 128 780 150L960 300z';
        s += rect(150, 120, 3, 180) + 'M142 300l7-90h2l-7 90zM161 300l-7-90h-2l7 90z' + 'M130 124h46l-8-10h-30z' + rect(146, 104, 14, 10) + rect(152, 60, 2, 44);
        s += rect(470, 70, 46, 230) + 'M470 70l23-14 23 14z';
        s += rect(400, 130, 40, 170) + rect(408, 112, 24, 18) + rect(540, 150, 36, 150);
        s += 'M640 236a40 40 0 1 0 0.1 0zm0 7a33 33 0 1 1-0.1 0z' + rect(636, 196, 8, 104);
        s += 'M250 296h90l-6 8h-78z' + rect(262, 284, 64, 12) + rect(276, 274, 36, 10) + rect(290, 266, 8, 8);
        for (let i = 0; i < 3; i++) { const x = 820 + i * 50; s += rect(x, 210, 4, 90) + rect(x + 18, 210, 4, 90) + rect(x - 30, 206, 80, 6); }
        l += lights(r, 472, 80, 42, 210) + lights(r, 402, 136, 36, 160) + lights(r, 542, 156, 32, 140) + rect(266, 287, 56, 3) + 'M153 60l-34-20h4l32 18z';
        return [s, l, '#0c1c26'];
    },
    miami(r) {
        let [s, l] = blocks(r, 26, 50, 150, 180, 1000);
        s += 'M0 276h1000v6H0z';
        for (let i = 0; i < 12; i++) s += `M${i * 40} 300v-18a14 14 0 0 1 28 0v18z`.replace(/z$/, 'h-28z');
        s += rect(560, 96, 50, 204) + 'M560 96a25 14 0 0 1 50 0z' + rect(640, 120, 40, 180) + rect(700, 80, 34, 220) + rect(714, 50, 6, 30);
        for (let i = 0; i < 12; i++) { const x = r() * 420; s += rect(x, 246, 3, 54) + `M${x + 1.500} 246l-16-12 16 5-3-18 6 17 16-8-13 13z`; }
        l += lights(r, 562, 104, 46, 190) + lights(r, 702, 88, 30, 206);
        return [s, l, '#06203c'];
    },
};
const SEEDS = { miami: 11, newyork: 23, atlanta: 37, losangeles: 41, lasvegas: 53, houston: 59, chicago: 61, sanfrancisco: 67, neworleans: 71, seattle: 73 };

export function skylineSvg(city) {
    const fn = SHAPES[city] || SHAPES.miami;
    const [solid, lit, dark] = fn(rnd(SEEDS[city] || 7));
    return `<svg viewBox="0 0 1000 300" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="${solid}" fill="${dark}"/><path d="${lit}" fill="#ffc837" opacity="0.85"/></svg>`;
}

const ID = 'flightcard';
// Show the card (once; a second call changes its words). opts: { from, sub, note }
export function showFlightCard(city, opts = {}) {
    if (typeof document === 'undefined' || !document.body) return null;
    const [name, text] = CITY_LINES[city] || [city, ''];
    let el = document.getElementById(ID);
    if (!el) {
        el = document.createElement('div');
        el.id = ID;
        el.style.cssText = 'position:fixed;inset:0;z-index:9000;overflow:hidden;background:linear-gradient(#051a53 0%,#16326e 38%,#c26a4a 70%,#ffc837 100%);color:#fff;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;opacity:1;transition:opacity 0.6s;';
        el.innerHTML = '<div class="fc-sky" style="position:absolute;left:0;right:0;bottom:0;height:62%"></div>'
            + '<div style="position:absolute;left:0;right:0;top:9%;text-align:center;padding:0 1rem;text-shadow:0 2px 10px rgba(5,26,83,0.8)">'
            + '<div class="fc-from" style="font-size:0.95rem;letter-spacing:0.14em;text-transform:uppercase;color:#00abeb"></div>'
            + '<div class="fc-name" style="font-size:clamp(2rem,6vw,3.6rem);font-weight:800;margin:0.2rem 0"></div>'
            + '<div class="fc-text" style="font-size:clamp(0.95rem,2.2vw,1.25rem);max-width:40rem;margin:0 auto;opacity:0.95"></div>'
            + '<div class="fc-note" style="font-size:0.85rem;margin-top:0.9rem;color:#ffc837"></div></div>';
        document.body.appendChild(el);
    }
    el.dataset.city = city;
    el.querySelector('.fc-sky').innerHTML = skylineSvg(city);
    const svg = el.querySelector('svg'); if (svg) svg.style.cssText = 'width:100%;height:100%;display:block';
    el.querySelector('.fc-from').textContent = opts.from || 'Now arriving';
    el.querySelector('.fc-name').textContent = name;
    el.querySelector('.fc-text').textContent = text;
    el.querySelector('.fc-note').textContent = opts.note || '';
    return el;
}
export function hideFlightCard(now = false) {
    if (typeof document === 'undefined') return;
    const el = document.getElementById(ID);
    if (!el) return;
    if (now) { el.remove(); return; }
    el.style.opacity = '0'; el.style.pointerEvents = 'none';
    setTimeout(() => { if (el.parentNode) el.remove(); }, 700);
}
