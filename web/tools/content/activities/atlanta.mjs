// Atlanta's things to find and see for the Content pack (round 31): the source of activities/atlanta.json.
// Plain data (web/src/game/content/validate.js checkActivities). A sight is a landmark of data/cities/atlanta.js by id;
// a set of collectables is spread over the map by the game's own rule.
export default {
    format: 1,
    city: 'atlanta',
    activities: [
        { id: 'cp_at_vinyl', kind: 'collect', name: 'Lost Forty-Fives', reward: { tier: 'medium' }, blurb: 'Old Auburn Avenue singles a record collector left in porch boxes, bus shelters and tree roots all over the city before he moved to the coast.', spread: { count: 18, gap: 260 } },
        { id: 'cp_at_peachpits', kind: 'collect', name: 'Painted Peach Pits', reward: { tier: 'small' }, blurb: 'Somebody paints peach pits gold and leaves them on walls under the trees. Pollen season makes them hard to spot.', spread: { count: 14, gap: 300 } },
        {
            id: 'cp_at_sights', kind: 'sight', name: 'Under the Trees', reward: { tier: 'small' },
            blurb: 'The city in the forest, from the gold dome to the lake in the park.',
            points: [{ landmark: 'city_atl_capitol' }, { landmark: 'city_atl_fountain' }, { landmark: 'city_atl_wheel' }, { landmark: 'city_atl_aquarium' }, { landmark: 'city_atl_fox' }, { landmark: 'city_atl_pcm' }, { landmark: 'city_atl_beltline' }, { landmark: 'city_atl_lake' }, { landmark: 'city_atl_o4wpond' }, { landmark: 'city_atl_marietta' }],
            pointNames: ['Georgia State Capitol', 'Centennial Olympic Park', 'The Big Wheel', 'Georgia Aquarium', 'Fox Theatre', 'Ponce City Market', 'BeltLine Eastside Trail', 'Lake Clara Meer', 'Historic Fourth Ward Park', 'Marietta Square'],
        },
    ],
};
