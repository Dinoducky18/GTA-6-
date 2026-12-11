// (round 28, world) What a shop window shows: a real shop behind the glass, worked out per pixel ("interior mapping"),
// shared by the three building shaders (world/facadeplain.js: Mini and Low; world/buildings.js: the painted facade;
// world/pbr/facade.js: the photographic facade), so a shop looks the same whichever draws it.
//
// The owner (round 28): "make the stores have more detail and stuff because it is bland". Before this, a shop pane
// showed one dark back wall of coloured blocks by day and a flat warm colour at night.
//
// Every shop bay has a kind, from the same hash the facades already give the bay (its awning, its door), so it never
// changes as the camera moves and the awning above it agrees:
//   0 convenience store   rows of shelves (aisles one behind the other), a wall of lit drinks fridges at the back
//   1 clothing            mannequins in the window, a rail of clothes, garments and folded stacks on the walls
//   2 electronics         a wall of switched-on televisions, display tables with screens on them
//   3 diner               a lit menu board, a counter with stools, chequered floor
//   4 pharmacy            bright white light, pale shelves, a green cross over the back wall
//   5 barber              mirrors with bulbs, barber chairs in a row
//   6 bakery / cafe       a lit glass counter of cakes and bread, a chalk board, wooden floor
// Every shop has ceiling strip lights, a floor (tiles or boards), side walls with posters; some have an OPEN sign
// in the window (neon, lit while open) and a sale poster on the glass.
// Opening hours: by day every shop is open; at night only a share is (most convenience stores and diners, fewer of
// the rest). A shut shop is dark inside, with its window display still faintly lit.
//
// Cost: arithmetic only (no texture reads), and only on the glass of shop fronts; one ray against the room's box and
// up to three planes inside it. q < 0.5 leaves the planes out (the back wall, floor, ceiling and the glass's stickers
// only).
//
// nhShopWin(p, v, bw, h, night, q):
//   p      the pixel on the glass: x metres from the middle of the bay, y metres above the pavement
//   v      the view direction in the bay's frame: x along the wall, y up, z into the building (normalised)
//   bw     the bay's width in metres
//   h      the bay's hash (0..1)
//   night  0 by day .. 1 at night
//   q      0 cheap .. 1 everything
// Returns the light that comes out through the pane (linear rgb); the caller adds it as emission under its glass.
export const SHOPWIN_GLSL = /* glsl */`
    float nhSwR(vec2 a, float k) { return fract(sin(dot(a, vec2(12.9898, 78.233)) + k * 17.17) * 43758.5453); }
    vec3 nhSwHue(float r) { vec3 c = 0.5 + 0.5 * cos(6.2832 * (r + vec3(0.0, 0.33, 0.67))); return c * c * 1.15 + 0.03; }
    // goods on a shelf face: q metres along / up; cw, ch a pack's size; k the palette (0 bright, 1 pale, 2 bread)
    vec3 nhSwGoods(vec2 q, float cw, float ch, float k, float seed) {
        vec2 g = vec2(q.x / cw, q.y / ch);
        vec2 id = floor(g), f = fract(g);
        float r = nhSwR(id, seed);
        vec3 pc = nhSwHue(r);
        if (k > 1.5) pc = mix(vec3(0.72, 0.45, 0.2), vec3(0.95, 0.8, 0.55), r);
        else if (k > 0.5) pc = mix(pc, vec3(0.97), 0.5);
        pc = mix(pc, vec3(0.95), step(0.88, r) * 0.7);
        float pack = step(0.07, f.x) * step(f.x, 0.93) * step(f.y, 0.62 + 0.25 * fract(r * 7.0));
        vec3 c = mix(vec3(0.16, 0.16, 0.18), pc * (0.7 + 0.35 * f.y), pack);
        c = mix(c, vec3(0.82, 0.83, 0.85), step(0.9, f.y));
        return c;
    }
    vec3 nhShopWin(vec2 p, vec3 v, float bw, float h, float night, float q) {
        float T = floor(fract(h * 7.31) * 7.0);
        float a = max(bw * 0.5 - 0.3, 1.0);
        float H = 3.4, D = 6.5;
        float stays = (T < 0.5 || abs(T - 3.0) < 0.5) ? 0.85 : (T > 5.5 ? 0.35 : 0.4);
        float open = mix(1.0, step(fract(h * 91.7), stays), step(0.5, night));
        vec3 lampC = (abs(T - 2.0) < 0.5 || abs(T - 4.0) < 0.5) ? vec3(0.9, 0.97, 1.08) : ((abs(T - 3.0) < 0.5 || T > 5.5) ? vec3(1.1, 0.88, 0.66) : vec3(1.05, 0.96, 0.85));
        float L = open * mix(0.95, 1.3, night) + (1.0 - open) * 0.03;
        vec3 o = vec3(p.x, clamp(p.y, 0.02, H - 0.02), 0.0);
        vec3 d = v; d.x += 1e-4; d.y += 1e-4; d.z = max(d.z, 0.05);
        float tz = D / d.z;
        float tx = (sign(d.x) * a - o.x) / d.x;
        float ty = d.y > 0.0 ? (H - o.y) / d.y : -o.y / d.y;
        float t = min(tz, min(tx, ty));
        vec3 hp = o + d * t;
        vec3 c, e = vec3(0.0);
        vec3 wall = mix(vec3(0.62, 0.58, 0.52), vec3(0.7, 0.7, 0.68), step(0.5, fract(h * 13.3)));
        if (T > 0.5 && T < 1.5) wall = mix(vec3(0.3, 0.29, 0.3), vec3(0.78, 0.7, 0.62), step(0.5, fract(h * 13.3)));
        vec3 brand = nhSwHue(fract(h * 3.17));
        if (t == ty) {
            if (d.y > 0.0) {
                c = vec3(0.6);
                float row = abs(fract(hp.z / 1.7 + 0.3) - 0.5);
                e += lampC * step(row, 0.05) * step(abs(hp.x), a - 0.5) * 2.6 * open;
            } else {
                bool boards = (T > 0.5 && T < 1.5) || T > 5.5;
                vec2 f = hp.xz / (boards ? vec2(0.16, 1.3) : vec2(0.5));
                float ck = mod(floor(f.x) + floor(f.y), 2.0);
                if (boards) c = vec3(0.45, 0.31, 0.19) * (0.8 + 0.35 * nhSwR(floor(f), 3.0));
                else if (abs(T - 3.0) < 0.5) c = mix(vec3(0.7), vec3(0.06), ck);
                else c = mix(vec3(0.62, 0.62, 0.6), vec3(0.45, 0.47, 0.5), ck);
            }
        } else if (t == tx) {
            c = wall;
            float seg = floor(hp.z / 2.2), pz = fract(hp.z / 2.2);
            if (T < 0.5 || abs(T - 4.0) < 0.5 || T > 5.5) {
                if (hp.y < 2.0) c = nhSwGoods(vec2(hp.z, hp.y), 0.24, 0.36, T > 5.5 ? 2.0 : (T > 3.5 ? 1.0 : 0.0), 5.0 + h);
            } else if (T > 0.5 && T < 1.5) {
                if (hp.y > 0.9 && hp.y < 2.0) c = mix(nhSwHue(nhSwR(vec2(floor(hp.z / 0.13), 1.0), h)) * 0.55 + 0.1, wall, step(0.85, fract(hp.z / 0.13)));
            }
            float post = step(0.3, pz) * step(pz, 0.72) * step(2.05, hp.y) * step(hp.y, 2.9) * step(0.4, nhSwR(vec2(seg, 2.0), h));
            c = mix(c, mix(nhSwHue(nhSwR(vec2(seg, 3.0), h)), vec3(0.95), step(0.6, fract((hp.y - 2.05) / 0.85 * 3.0))), post);
        } else {
            // the back wall
            float x = hp.x, y = hp.y;
            c = wall;
            if (T < 0.5) {
                if (x > -a * 0.15) {
                    // drinks fridges: lit doors with bottles
                    float door = fract((x + a) / 0.9);
                    float bot = step(0.1, fract(x / 0.1)) * step(fract(y / 0.38), 0.7);
                    vec3 drink = nhSwHue(nhSwR(vec2(floor(x / 0.1), floor(y / 0.38)), 9.0));
                    if (y > 0.15 && y < 2.1) { c = mix(vec3(0.2), drink, bot) * 0.6; e += mix(vec3(0.55, 0.62, 0.7), drink * 0.6 + 0.2, bot) * step(0.04, door) * step(door, 0.96) * 0.9 * (open * 0.85 + 0.15); }
                    else c = vec3(0.12);
                } else if (y < 2.1) c = nhSwGoods(vec2(x, y), 0.22, 0.34, 0.0, h);
                if (y > 2.4 && y < 2.85) c = brand * 0.8;
            } else if (T < 1.5) {
                if (y > 0.9 && y < 2.0) c = mix(nhSwHue(nhSwR(vec2(floor(x / 0.12), 4.0), h)) * 0.55 + 0.1, wall * 0.6, step(0.85, fract(x / 0.12)));
                else if (y > 2.1 && y < 2.8) c = nhSwGoods(vec2(x, y - 2.1), 0.4, 0.17, 1.0, h + 4.0) * 0.85;
                c = mix(c, vec3(0.06), step(abs(y - 2.02), 0.02));
            } else if (T < 2.5) {
                // a wall of televisions
                vec2 g = vec2((x + 50.0) / 1.25, (y - 0.95) / 0.72);
                vec2 id = floor(g), f = fract(g);
                float scr = step(0.0, y - 0.95) * step(y, 3.1) * step(0.06, f.x) * step(f.x, 0.94) * step(0.08, f.y) * step(f.y, 0.92);
                c = vec3(0.05);
                if (y < 0.9) c = nhSwGoods(vec2(x, y), 0.45, 0.3, 1.0, h);
                vec3 pic = mix(nhSwHue(nhSwR(id, h) * 0.3 + fract(h * 5.0)), nhSwHue(fract(h * 5.0) + 0.5), f.y) * (0.7 + 0.3 * sin(f.x * 9.0 + id.y));
                e += pic * scr * (0.9 + 0.5 * open);
            } else if (T < 3.5) {
                // diner: back counter of steel, a lit menu board above
                if (y < 1.0) c = vec3(0.55, 0.57, 0.6);
                else if (y < 1.6) c = mix(vec3(0.9), brand * 0.7, step(0.5, fract(x / 0.3)));
                float mb = step(1.9, y) * step(y, 2.75) * step(abs(x), a - 0.5);
                vec2 mf = vec2(fract((x + 50.0) / 1.4), fract((y - 1.9) / 0.85));
                float text = step(0.15, mf.x) * step(mf.x, 0.85) * step(0.55, fract(mf.y * 6.0)) * step(0.12, mf.y) * step(mf.y, 0.75);
                e += mix(vec3(1.0, 0.92, 0.75), vec3(0.15, 0.1, 0.08), text) * mb * step(0.03, mf.x) * (open * 1.1 + 0.15);
                c = mix(c, vec3(0.1), mb);
            } else if (T < 4.5) {
                if (y < 2.2) c = nhSwGoods(vec2(x, y), 0.2, 0.3, 1.0, h);
                float cr = step(abs(x), 0.32) * step(abs(y - 2.65), 0.1) + step(abs(x), 0.1) * step(abs(y - 2.65), 0.32);
                e += vec3(0.1, 1.0, 0.35) * step(0.5, cr) * 1.8 * (open * 0.8 + 0.2);
            } else if (T < 5.5) {
                // mirrors with bulbs round them
                float m = fract((x + 50.0) / 1.6);
                float mir = step(0.12, m) * step(m, 0.88) * step(1.0, y) * step(y, 2.1);
                c = mix(c, vec3(0.55, 0.62, 0.68) + 0.25 * fract(y * 0.7 + m), mir);
                float bulb = step(abs(y - 2.18), 0.04) * step(0.45, fract(x / 0.2)) * step(0.12, m) * step(m, 0.88);
                e += vec3(1.0, 0.85, 0.6) * bulb * 3.0 * open;
                if (y < 0.85) c = vec3(0.3, 0.25, 0.22);
            } else {
                if (y < 2.0) c = nhSwGoods(vec2(x, y), 0.3, 0.4, 2.0, h);
                float cb = step(2.05, y) * step(y, 2.9) * step(abs(x - a * 0.3), 0.9);
                c = mix(c, mix(vec3(0.08, 0.14, 0.1), vec3(0.92), step(0.7, fract(y * 9.0)) * step(0.2, fract(x * 1.7 + floor(y * 9.0) * 0.37)) * 0.8), cb);
            }
        }
        float zD = hp.z;
        if (q > 0.5) {
            // inside planes, the far ones first: the nearer the plane, the later it can overwrite
            for (int i = 0; i < 2; i++) {
                float zp = i == 0 ? 3.8 : 2.1;
                float tp = zp / d.z;
                if (tp >= t) continue;
                vec3 pp = o + d * tp;
                bool aisle = T < 0.5 || abs(T - 4.0) < 0.5;
                if (aisle && pp.y < 1.5 && abs(pp.x) < a - 0.9) {
                    c = nhSwGoods(vec2(pp.x, pp.y), 0.22, 0.34, T > 3.5 ? 1.0 : 0.0, h + float(i) * 3.0);
                    c = mix(c, vec3(0.8, 0.8, 0.82), step(1.42, pp.y));
                    t = tp; zD = zp;
                } else if (T > 0.5 && T < 1.5 && i == 1 && pp.y > 0.5 && pp.y < 1.45 && abs(pp.x) < a - 0.7) {
                    c = nhSwHue(nhSwR(vec2(floor(pp.x / 0.14), 7.0), h)) * 0.55 + 0.08;
                    c = mix(c, vec3(0.75), step(1.4, pp.y));
                    t = tp; zD = zp;
                } else if (T > 1.5 && T < 2.5 && i == 1 && pp.y < 0.95 && abs(pp.x) < a - 0.6) {
                    c = vec3(0.12, 0.12, 0.14);
                    float dev = step(0.8, pp.y) * step(0.3, fract(pp.x / 0.6)) * step(fract(pp.x / 0.6), 0.7);
                    e += nhSwHue(fract(h * 2.0)) * dev * 1.2; c = mix(c, vec3(0.02), dev);
                    t = tp; zD = zp;
                } else if (abs(T - 3.0) < 0.5) {
                    if (i == 0 && pp.y < 1.05 && abs(pp.x) < a - 0.4) { c = mix(brand * 0.55, vec3(0.75), step(0.98, pp.y)); t = tp; zD = zp; }
                    else if (i == 1) {
                        float sx = fract((pp.x + 50.0) / 0.85);
                        float seat = step(0.62, pp.y) * step(pp.y, 0.76) * step(abs(sx - 0.5), 0.2);
                        float stem = step(pp.y, 0.62) * step(abs(sx - 0.5), 0.03);
                        if (seat + stem > 0.5 && abs(pp.x) < a - 0.4) { c = seat > 0.5 ? vec3(0.62, 0.06, 0.05) : vec3(0.7); t = tp; zD = zp; }
                    }
                } else if (T > 4.5 && T < 5.5 && i == 1) {
                    float sx = fract((pp.x + 50.0) / 1.6);
                    float ch = step(abs(sx - 0.5), 0.2) * step(0.45, pp.y) * step(pp.y, 1.25) + step(abs(sx - 0.5), 0.04) * step(pp.y, 0.45);
                    if (ch > 0.5) { c = pp.y < 0.45 ? vec3(0.65) : vec3(0.08, 0.08, 0.09); t = tp; zD = zp; }
                } else if (T > 5.5 && i == 1 && pp.y < 1.1 && abs(pp.x) < a - 0.5) {
                    // a lit glass counter of cakes and bread
                    c = pp.y > 0.45 ? nhSwGoods(vec2(pp.x, pp.y - 0.45), 0.2, 0.22, 2.0, h + 7.0) : vec3(0.35, 0.24, 0.16);
                    e += vec3(1.0, 0.85, 0.6) * step(0.45, pp.y) * 0.35 * open;
                    t = tp; zD = zp;
                }
            }
            // the window display, just behind the glass
            float tw = 0.75 / d.z;
            vec3 pw = o + d * tw;
            if (T > 0.5 && T < 1.5) {
                // two mannequins
                float mx = abs(abs(pw.x) - a * 0.45);
                float head = step(length(vec2(mx, pw.y - 1.68)), 0.11);
                float body = step(mx, 0.21 - 0.05 * step(pw.y, 1.05)) * step(0.95, pw.y) * step(pw.y, 1.55);
                float legs = step(abs(mx - 0.08), 0.06) * step(0.08, pw.y) * step(pw.y, 0.95);
                if (head + body + legs > 0.5) { c = head > 0.5 ? vec3(0.85, 0.82, 0.78) : (body > 0.5 ? nhSwHue(fract(h * 11.0) + step(0.0, pw.x) * 0.4) * 0.7 : vec3(0.12, 0.13, 0.2)); zD = 0.75; e += c * 0.25 * (1.0 - open) * night; }
            } else if (T < 0.5 && pw.y < 0.75 && abs(pw.x) < a - 0.5) {
                // a stack of drinks cases in the window
                c = nhSwGoods(vec2(pw.x, pw.y), 0.4, 0.25, 0.0, h + 11.0); zD = 0.75;
            } else if (T > 1.5 && T < 2.5 && pw.y > 0.9 && pw.y < 1.75 && abs(pw.x + a * 0.4) < 0.75) {
                // a big screen on a stand in the window
                float edge = step(abs(pw.x + a * 0.4), 0.7) * step(0.95, pw.y) * step(pw.y, 1.7);
                c = vec3(0.03); e += nhSwHue(fract(h * 5.0 + pw.y * 0.3)) * edge * 1.4; zD = 0.75;
            }
        }
        vec3 rad = c * lampC * L * (1.0 - 0.4 * zD / D) + e;
        // what is stuck on the glass: a sale poster, an OPEN sign
        if (fract(h * 6.1) > 0.45 && p.x > -a + 0.25 && p.x < -a + 1.05 && p.y > 0.75 && p.y < 1.85) {
            float band = step(0.62, (p.y - 0.75) / 1.1) * step((p.y - 0.75) / 1.1, 0.82);
            rad = mix(nhSwHue(fract(h * 2.3)) * 0.9, vec3(0.95), band) * mix(0.55, 0.3, night) + nhSwHue(fract(h * 2.3)) * 0.25 * night * open;
        }
        if (fract(h * 3.9) > 0.35 && p.x > a - 1.25 && p.x < a - 0.3 && p.y > 1.55 && p.y < 1.95) {
            vec2 s = vec2((p.x - (a - 1.25)) / 0.95, (p.y - 1.55) / 0.4);
            float rim = 1.0 - step(0.05, s.x) * step(s.x, 0.95) * step(0.1, s.y) * step(s.y, 0.9);
            float lt = step(0.2, s.y) * step(s.y, 0.8) * step(0.15, s.x) * step(s.x, 0.85) * step(0.3, fract(s.x * 4.0 / 0.7 - 0.15 * 4.0 / 0.7));
            vec3 nc = fract(h * 23.0) > 0.5 ? vec3(1.0, 0.12, 0.08) : vec3(0.15, 0.45, 1.0);
            rad += nc * (rim + lt) * open * mix(1.4, 3.2, night);
        }
        return rad;
    }`;
