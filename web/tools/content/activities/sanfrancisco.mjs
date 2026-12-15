// San Francisco's things to find and see for the Content pack (round 31): the source of activities/sanfrancisco.json.
// Plain data (web/src/game/content/validate.js checkActivities). A sight is a landmark of the city by id; a set of
// collectables is spread over the map by the game's own rule (game/content/activities.js spreadOut).
export default {
    format: 1,
    city: 'sanfrancisco',
    activities: [
        { id: 'cp_sf_bells', kind: 'collect', name: 'Brass Cable Car Bells', reward: { tier: 'medium' }, blurb: 'Every year the gripmen hold a bell-ringing contest, and every year a few old brass bells go missing. They turn up in the strangest corners of the city.', spread: { count: 18, gap: 250 } },
        {
            id: 'cp_sf_sights', kind: 'sight', name: 'City by the Bay Sights', reward: { tier: 'small' },
            blurb: 'The places every visitor to San Francisco should see, fog permitting.',
            points: [{ landmark: 'city_sf_redbridge' }, { landmark: 'city_sf_lombard' }, { landmark: 'city_sf_ladies' }, { landmark: 'city_sf_rotunda' }, { landmark: 'city_sf_conservatory' }, { landmark: 'city_sf_windmill' }, { landmark: 'city_sf_cablecar' }, { landmark: 'city_sf_wharf' }, { landmark: 'city_sf_mast' }],
            pointNames: ['The Red Bridge', 'The Crooked Street', 'The Painted Row', 'Rotunda of the Fine Arts', 'The Glass Conservatory', 'The Park Windmill', 'Cable Car Turntable', 'The Wharf and the Sea Lions', 'The Summit Mast'],
        },
    ],
};
