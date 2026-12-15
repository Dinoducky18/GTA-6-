// The Content pack in play (round 31): what the game does with the pack's data. All of it is code of the game; the
// pack only brings data (assets/content.js reads it, ./validate.js checks it):
//   - the regions: the pack's index lists the regions it carries (their map data is city/<id>.bin.gz, read by
//     world/miami/data.js when one is played); the list is kept in this browser so the title screen's chooser and the
//     Flights app offer them, and the choice of city can be made before the game's code runs (core/city.js)
//   - missions/<city>.json: story chains, side jobs, races, odd jobs and set-ups for this city (./missions.js)
//   - activities/<city>.json: collectables and sights to see (./activities.js)
// Without the pack nothing here does anything, and the game is exactly as it was.
//
//   game.content = { ready, loading (a promise), regions, missions, activities, errors }
import { contentJSON, contentThere, rememberRegions, contentRegions } from '../../assets/content.js';
import { CITY, REGION_IDS } from '../../core/city.js';
import { installContentSteps } from './steps.js';
import { checkMissions, checkActivities } from './validate.js';
import { ContentMissions } from './missions.js';
import { ContentActivities } from './activities.js';

export function installContent(game) {
    const C = game.content = { ready: false, regions: [], missions: null, activities: null, errors: [] };
    const steps = installContentSteps();
    C.loading = (async () => {
        try {
            const idx = await contentJSON('meta/index.json');
            const had = contentRegions().join(',');
            C.regions = idx && Array.isArray(idx.regions) ? idx.regions.filter((id) => REGION_IDS.includes(id)) : [];
            if (idx || !contentThere()) rememberRegions(C.regions);
            if (C.regions.join(',') !== had && game.cities && game.cities.refresh) game.cities.refresh();
            const mis = await contentJSON(`missions/${CITY}.json`);
            if (mis && game.missions) {
                const r = checkMissions(mis, { steps });
                if (r.ok) { C.missions = game.contentMissions = new ContentMissions(game, r.data); }
                else { C.errors.push(...r.errors.slice(0, 20)); console.warn(`content pack: missions/${CITY}.json refused: ${r.errors.slice(0, 3).join('; ')}`); }
            }
            const act = await contentJSON(`activities/${CITY}.json`);
            if (act) {
                const r = checkActivities(act);
                if (r.ok) { const A = C.activities = game.contentActivities = new ContentActivities(game, r.data); game.systems.push(A); }
                else { C.errors.push(...r.errors.slice(0, 20)); console.warn(`content pack: activities/${CITY}.json refused: ${r.errors.slice(0, 3).join('; ')}`); }
            }
        } catch (e) { C.errors.push(String(e && e.message)); console.warn('content pack:', e && e.message); }
        C.ready = true;
    })();
    return C;
}
