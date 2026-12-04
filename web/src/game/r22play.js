// Round 22, "gameplay": everything the round adds is put in from here, so that the game's own start-up
// (game.js) has one line for it. Each piece is in its own folder and says in its first lines what it does:
//   story/city/   a five-mission story in each new city
//   travel/       the wallet carried between cities, the traveller record, the flight scenes
//   citygames/    each city's own collectables ("sights") and activities
// A piece that fails to start is left out with a warning: the game still runs.
import { installCityStory } from './story/city/index.js';
import { installTravel } from './travel/index.js';
import { installCityGames } from './citygames/index.js';

export function installPlay22(game) {
    const each = [['city story', installCityStory], ['travel', installTravel], ['city activities and sights', installCityGames]];
    for (const [name, fn] of each) { try { fn(game); } catch (e) { console.warn(`round 22: ${name}:`, e && (e.stack || e.message)); } }
}
