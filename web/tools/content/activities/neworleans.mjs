// New Orleans' things to find and see for the Content pack (round 31): the source of activities/neworleans.json.
// Plain data (web/src/game/content/validate.js checkActivities). A sight is a landmark of the city by id; a set of
// collectables is spread over the map by the game's own rule (game/content/activities.js spreadOut).
export default {
    format: 1,
    city: 'neworleans',
    activities: [
        { id: 'cp_no_doubloons', kind: 'collect', name: 'Lost Parade Doubloons', reward: { tier: 'medium' }, blurb: 'Aluminium coins thrown from the floats, stamped with a krewe\'s crest, still lying in gutters and under oaks long after the parades have gone.', spread: { count: 18, gap: 240 } },
        {
            id: 'cp_no_sights', kind: 'sight', name: 'Crescent City Sights', reward: { tier: 'small' },
            blurb: 'The places every visitor to New Orleans should see, rain or shine.',
            points: [{ landmark: 'city_nola_cathedral' }, { landmark: 'city_nola_market' }, { landmark: 'city_nola_congo' }, { landmark: 'city_nola_stlouis' }, { landmark: 'city_nola_lafayette' }, { landmark: 'city_nola_oakalley' }, { landmark: 'city_nola_riverboat' }, { landmark: 'city_nola_jazzhall' }, { landmark: 'city_nola_snoball' }],
            pointNames: ['Cathedral of the Three Spires', 'The Old Market Arcades', 'Congo Square', 'Saint Louis Cemetery', 'Lafayette Cemetery', 'City Park Oak Alley', 'The Magnolia Belle', 'Old Rampart Jazz Hall', 'Corner Sno-Ball Stand'],
        },
    ],
};
