// Los Angeles' things to find and see for the Content pack (round 31): the source of activities/losangeles.json.
// Plain data (web/src/game/content/validate.js checkActivities). A sight is a landmark of data/cities/losangeles.js by
// id; a set of collectables is spread over the map by the game's own rule.
export default {
    format: 1,
    city: 'losangeles',
    activities: [
        { id: 'cp_la_reels', kind: 'collect', name: 'Lost Film Cans', reward: { tier: 'medium' }, blurb: 'Rusty cans of film from studios that closed long ago, turning up on rooftops, in alleys and under palm trees across town.', spread: { count: 18, gap: 260 } },
        { id: 'cp_la_headshots', kind: 'collect', name: 'Pinned Headshots', reward: { tier: 'small' }, blurb: 'Hopeful actors pin their headshots everywhere. These ones are signed, and one day they might be worth something.', spread: { count: 14, gap: 280 } },
        {
            id: 'cp_la_sights', kind: 'sight', name: 'Hills to Downtown', reward: { tier: 'small' },
            blurb: 'From the Sign on its hill to the towers downtown: the town every film has shown you.',
            points: [{ landmark: 'city_la_sign' }, { landmark: 'city_la_observatory' }, { landmark: 'city_la_chinese' }, { landmark: 'city_la_egyptian' }, { landmark: 'city_la_capitol' }, { landmark: 'city_la_pantages' }, { landmark: 'city_la_cityhall' }, { landmark: 'city_la_concert' }, { landmark: 'city_la_union' }, { landmark: 'city_la_stadium' }, { landmark: 'city_la_beach' }],
            pointNames: ['Hollywood Sign', 'Griffith Observatory', 'Chinese Theatre', 'Egyptian Theatre', 'Capitol Records Tower', 'Pantages Theatre', 'City Hall', 'Walt Disney Concert Hall', 'Union Station', 'Dodger Stadium', 'Sunset Shores and Starlight Pier'],
        },
    ],
};
