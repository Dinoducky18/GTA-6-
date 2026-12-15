// The Gull Isles' things to find and see for the Content pack (round 31): the source of activities/gullisles.json.
// Plain data (web/src/game/content/validate.js checkActivities). A sight is a landmark of the region by id; a set of
// collectables is spread over the map by the game's own rule (game/content/activities.js spreadOut).
export default {
    format: 1,
    city: 'gullisles',
    activities: [
        { id: 'cp_gi_glass', kind: 'collect', name: 'Sea Glass', reward: { tier: 'medium' }, blurb: 'Every storm leaves green and blue sea glass up the beaches and along the sound. Collectors pay well for the rare colours.', spread: { count: 18, gap: 250 } },
        {
            id: 'cp_gi_sights', kind: 'sight', name: 'Gull Isles Sights', reward: { tier: 'small' },
            blurb: 'The places every summer visitor should see, from the point to the harbour.',
            points: [{ landmark: 'city_gi_lighthouse' }, { landmark: 'city_gi_boardwalk' }, { landmark: 'city_gi_pier' }, { landmark: 'city_gi_arch' }, { landmark: 'city_gi_dock' }, { landmark: 'city_gi_keyferry' }, { landmark: 'city_gi_plant' }, { landmark: 'city_gi_watertower' }],
            pointNames: ['Gannet Point Light', 'Kittle Beach Boardwalk', 'Kittle Beach Fishing Pier', 'The Gull Causeway Sign', 'Mullet Cove Fish Dock', 'Pelican Key Ferry Slip', 'Tarrow Seafood Company', 'Kittle Beach Water Tower'],
        },
    ],
};
