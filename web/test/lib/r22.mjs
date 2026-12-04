// Shared by the round 22 (graphics) tests: open the game in a city at a chosen quality, the way a PC with that
// setting starts it (the quality saved, the page loaded again so the textures of that level are read, the automatic
// tuning held still), on a chosen day of the year, and into play.
//   openAt(city, { quality: 'high', doy: 20, resScale: 0.6, width, height, settings: { ... } })
//     -> { browser, page, errors, warnings }
import { openCity, urlOf, waitTitle } from './city.mjs';

export async function openAt(city, opts = {}) {
    const o = await openCity(city, { width: opts.width || 1280, height: opts.height || 720 });
    const page = o.page;
    await page.evaluate(([q, rs, extra]) => {
        const s = window.__NH.settings;
        Object.assign(s, { quality: q, shadows: true, resScale: rs, autoRes: false, weather: 'clear', disasters: 'off' }, extra || {});
        s.manual = { quality: true, shadows: true, resScale: true, drawDistance: true, autoRes: true };
        localStorage.setItem('sbs.settings.v1', JSON.stringify(s));
    }, [opts.quality || 'high', opts.resScale ?? 0.6, opts.settings || null]);
    const q = [];
    if (city && city !== 'miami') q.push(`city=${city}`);
    if (opts.doy !== undefined && opts.doy !== '') q.push(`doy=${opts.doy}`);
    await page.goto(urlOf('miami') + (q.length ? '?' + q.join('&') : ''));
    await waitTitle(page, 900000);
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    await page.evaluate(() => window.__NH.startGame(false));
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    await page.waitForTimeout(opts.settle ?? 2500);
    return o;
}
