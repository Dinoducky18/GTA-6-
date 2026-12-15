// Red Mesa's things to find and see for the Content pack (round 31): the source of activities/redmesa.json.
// Plain data (web/src/game/content/validate.js checkActivities). A sight is a landmark of the region by id; a set of
// collectables is spread over the map by the game's own rule (game/content/activities.js spreadOut).
export default {
    format: 1,
    city: 'redmesa',
    activities: [
        { id: 'cp_rm_turquoise', kind: 'collect', name: 'Blue Vein Turquoise', reward: { tier: 'medium' }, blurb: 'The miners pocketed the best blue stones they found in the copper and hid them all over the county. Some are still out there.', spread: { count: 18, gap: 260 } },
        {
            id: 'cp_rm_sights', kind: 'sight', name: 'Red Mesa Sights', reward: { tier: 'small' },
            blurb: 'The places every traveller on the old highway should stop for.',
            points: [{ landmark: 'city_rm_arch' }, { landmark: 'city_rm_church' }, { landmark: 'city_rm_depot' }, { landmark: 'city_rm_diner' }, { landmark: 'city_rm_mine' }, { landmark: 'city_rm_dam' }, { landmark: 'city_rm_radio' }, { landmark: 'city_rm_rodeo' }, { landmark: 'city_rm_chimney' }, { landmark: 'city_rm_anvil' }],
            pointNames: ['The Red Mesa Arch', 'Mission Santa Brigida', 'Red Mesa Depot', 'The Hubcap Diner', 'Blue Vein Mine', 'Paloma Dam', 'KRMS Radio Mast', 'Red Mesa Rodeo Ground', 'Chimney Rock', 'Anvil Butte'],
        },
        {
            id: 'cp_rm_windmills', kind: 'sight', name: 'Windmill Country', reward: { tier: 'small' },
            blurb: 'The ranch windmills that still pump water for the stock tanks, and the rock that every rancher steers by.',
            points: [{ landmark: 'city_rm_windmill1' }, { landmark: 'city_rm_windmill2' }, { landmark: 'city_rm_windmill3' }, { landmark: 'city_rm_barn' }, { landmark: 'city_rm_saddle' }],
            pointNames: ['Coyote Ranch Windmill', 'Sentinel Windmill', 'Mesquite Flats Windmill', 'Lazy J Ranch', 'Saddle Rock'],
        },
    ],
};
