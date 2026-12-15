// Chicago's things to find and see for the Content pack (round 31): the source of activities/chicago.json.
// Plain data (web/src/game/content/validate.js checkActivities). A sight is a landmark of the city by id; a set of
// collectables is spread over the map by the game's own rule (game/content/activities.js spreadOut).
export default {
    format: 1,
    city: 'chicago',
    activities: [
        { id: 'cp_chi_tokens', kind: 'collect', name: 'Old Elevated Tokens', reward: { tier: 'medium' }, blurb: 'Brass fare tokens from the days before the cards, still turning up in gutters, gratings and pavement cracks all over the city.', spread: { count: 18, gap: 250 } },
        {
            id: 'cp_chi_sights', kind: 'sight', name: 'Windy City Sights', reward: { tier: 'small' },
            blurb: 'The places every visitor to Chicago should see, wind or no wind.',
            points: [{ landmark: 'city_chi_bean' }, { landmark: 'city_chi_fountain' }, { landmark: 'city_chi_watertower' }, { landmark: 'city_chi_pier' }, { landmark: 'city_chi_clocktower' }, { landmark: 'city_chi_gate' }, { landmark: 'city_chi_aquarium' }, { landmark: 'city_chi_bridge1' }],
            pointNames: ['The Mirror Bean', 'The Great Tiered Fountain', 'The Old Water Tower', 'Festival Pier', 'The Terracotta Clock', 'Chinatown Gate', 'The Inland Sea Aquarium', 'The Jefferson Street Bridge Houses'],
        },
    ],
};
