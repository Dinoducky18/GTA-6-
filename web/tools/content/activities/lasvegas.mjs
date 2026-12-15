// Las Vegas' things to find and see for the Content pack (round 31): the source of activities/lasvegas.json.
// Plain data (web/src/game/content/validate.js checkActivities). A sight is a landmark of data/cities/lasvegas.js by id;
// a set of collectables is spread over the map by the game's own rule.
export default {
    format: 1,
    city: 'lasvegas',
    activities: [
        { id: 'cp_lv_chips', kind: 'collect', name: 'Lucky Chips', reward: { tier: 'medium' }, blurb: 'Old chips from casinos that were blown up long ago, left on ledges, sign posts and sun-baked walls by a dealer who never cashed them in.', spread: { count: 18, gap: 260 } },
        { id: 'cp_lv_bulbs', kind: 'collect', name: 'Neon Bulbs', reward: { tier: 'small' }, blurb: 'Coloured bulbs that fell out of the old signs. Merle at the sign yard wants every one back.', spread: { count: 14, gap: 280 } },
        {
            id: 'cp_lv_sights', kind: 'sight', name: 'Sign to Tower', reward: { tier: 'small' },
            blurb: 'From the welcome sign to the tall tower: the Strip as the postcards show it.',
            points: [{ landmark: 'city_lv_welcome' }, { landmark: 'city_lv_pyramid' }, { landmark: 'city_lv_castle' }, { landmark: 'city_lv_skyline' }, { landmark: 'city_lv_fountains' }, { landmark: 'city_lv_irontower' }, { landmark: 'city_lv_palace' }, { landmark: 'city_lv_volcano' }, { landmark: 'city_lv_canal' }, { landmark: 'city_lv_wheel' }, { landmark: 'city_lv_sphere' }, { landmark: 'city_lv_tower' }, { landmark: 'city_lv_fremont' }],
            pointNames: ['The Welcome Sign', 'The Pyramid', 'The Castle', 'The Little Skyline', 'The Fountain Lake', 'The Iron Tower', 'The Roman Palace', 'The Volcano', 'The Canal and the Bell Tower', 'The Big Wheel', 'The Sphere', 'The Tall Tower', 'Fremont Street'],
        },
        {
            id: 'cp_lv_chapels', kind: 'sight', name: 'Chapel Crawl', reward: { tier: 'small' },
            blurb: 'Every little wedding chapel on the north end, and the pawn shops next door for the morning after.',
            points: [{ landmark: 'city_lv_chapel1' }, { landmark: 'city_lv_chapel2' }, { landmark: 'city_lv_chapel3' }, { landmark: 'city_lv_pawn1' }, { landmark: 'city_lv_pawn2' }],
            pointNames: ['Chapel of the Bells', 'Little Vegas Chapel', 'The Little Chapel by the Sign', 'Gateway Pawn', 'Boulevard Pawn'],
        },
    ],
};
