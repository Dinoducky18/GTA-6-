// Miami's things to find and see for the Content pack (round 31): the source of activities/miami.json.
// Plain data (web/src/game/content/validate.js checkActivities). A sight is one of Miami's landmarks by its name (as
// game/missions/data.js names them); a set of collectables is spread over the map by the game's own rule.
export default {
    format: 1,
    city: 'miami',
    activities: [
        { id: 'cp_mi_shells', kind: 'collect', name: 'Queen Conch Shells', reward: { tier: 'medium' }, blurb: 'Big pink conch shells, left on walls, porches and car roofs all over the three counties by somebody who thinks they are lucky.', spread: { count: 18, gap: 260 } },
        { id: 'cp_mi_shutters', kind: 'collect', name: 'Painted Storm Shutters', reward: { tier: 'small' }, blurb: 'After every storm somebody paints a flamingo on a shutter that came down. Find them before they go up again.', spread: { count: 14, gap: 280 } },
        {
            id: 'cp_mi_sights', kind: 'sight', name: 'Pier to Glades', reward: { tier: 'small' },
            blurb: 'From the fishing pier to the sawgrass: the places a visitor should see.',
            points: [{ landmark: 'pier' }, { landmark: 'swampvisitor' }, { landmark: 'swampdock' }, { landmark: 'tradingpost' }, { landmark: 'fishcamp' }],
            pointNames: ['The Fishing Pier', 'The Glades Visitor Center', 'The Airboat Dock', 'The Old Trading Post', 'The Fish Camp'],
        },
    ],
};
