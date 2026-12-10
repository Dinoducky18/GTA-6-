// The world expanse (round 26): the land each city gains with the HD texture pack (web/src/world/expanse/). Plain data:
// web/tools/expanse_data.mjs writes it as map/expanse.json into the pack (web/build.mjs --hd-pack-file); the game file
// itself does not carry it.
//
// Per city, the side that grows: 's', south (the old belt's streets are numbered row by row from the world's north-west
// corner, so only new rows in the south leave every one of them as it was; web/src/world/expanse/index.js):
//   add     metres added beyond the old belt on that side (600 to 4000)
//   rim     what ends the new land and is seen beyond it (optional; else the belt's own): hills, mountains, desert,
//           forest, plain, sea
//   parts   the new districts: { name, kind, color, landmark, at: [along, out], dens?, county? }. `along`: 0..1 along the
//           side (south: from the world's west edge to its east edge; east: from its north edge to its south edge);
//           `out`: 0..1 across the added band (0 where the old belt ends, 1 at the new edge). A spot of the band belongs
//           to the nearest part. Kinds: the belt's own (suburb, village, town, blocks, farm, woods, forest, civic,
//           industry, port, golf, villas, quarry, midtown, towers, old, marina).
// Names are of real neighbourhoods and places round each city (no real buildings are modelled): the land, its streets,
// lots and buildings are the game's own rules. Where a city's edge is water on that side, the water goes on there and no
// land is added (the belt's own rule).
export const EXPANSE = {
    format: 'sbs-expanse',
    version: 1,
    cities: {
        newyork: {
            s: {
                add: 2600,
                parts: [
                    { name: 'Sunset Park', kind: 'blocks', color: '#a89070', landmark: 'the industry city piers and the hilltop park', at: [0.5, 0.15] },
                    { name: 'Borough Park', kind: 'blocks', color: '#b09878', landmark: 'the long shopping avenue', at: [0.62, 0.45] },
                    { name: 'Kensington', kind: 'blocks', color: '#b4a07e', landmark: 'the row houses on the parkway', at: [0.78, 0.2] },
                    { name: 'Flatbush', kind: 'suburb', color: '#a4a07c', landmark: 'the Victorian houses', at: [0.9, 0.5] },
                    { name: 'Crown Heights', kind: 'blocks', color: '#a8a07a', landmark: 'the brownstones on the parkway', at: [0.98, 0.15] },
                    { name: 'Green-Wood', kind: 'woods', color: '#5f8a50', landmark: 'the old cemetery hills', at: [0.66, 0.08], county: 2 },
                    { name: 'Dyker Heights', kind: 'suburb', color: '#a89c78', landmark: 'the big houses and the bay view', at: [0.45, 0.85] },
                    { name: 'Midwood', kind: 'suburb', color: '#a09878', landmark: 'the quiet streets of detached houses', at: [0.82, 0.85] },
                ],
            },
        },
        atlanta: {
            s: {
                add: 2400,
                parts: [
                    { name: 'Forest Park', kind: 'suburb', color: '#a8b07c', landmark: 'the old army post', at: [0.75, 0.25], county: 1, countyName: 'Clayton County' },
                    { name: 'Riverdale', kind: 'suburb', color: '#a4c48c', landmark: 'the strip centres on the highway', at: [0.45, 0.35], county: 1, countyName: 'Clayton County' },
                    { name: 'Jonesboro', kind: 'town', color: '#b88a6a', landmark: 'the old depot and the courthouse', at: [0.62, 0.7], county: 1, countyName: 'Clayton County' },
                    { name: 'Fayetteville Farms', kind: 'farm', color: '#b8b070', landmark: 'the pastures and the red clay roads', at: [0.2, 0.75], county: 2, countyName: 'Fayette County' },
                    { name: 'Panola Woods', kind: 'forest', color: '#4f7a48', landmark: 'the rock outcrops in the pines', at: [0.95, 0.7], county: 2, countyName: 'Henry County' },
                    { name: 'Flint River Woods', kind: 'woods', color: '#5f8a50', landmark: 'the river bottoms', at: [0.05, 0.3], county: 2, countyName: 'Fayette County' },
                ],
            },
        },
        losangeles: {
            s: {
                add: 2400,
                parts: [
                    { name: 'Hawthorne', kind: 'suburb', color: '#b0a880', landmark: 'the plant by the airport and the bungalows', at: [0.3, 0.25] },
                    { name: 'Gardena', kind: 'suburb', color: '#b4a87e', landmark: 'the card rooms and the small houses', at: [0.55, 0.45] },
                    { name: 'Willowbrook', kind: 'blocks', color: '#a89878', landmark: 'the long boulevard south', at: [0.82, 0.25] },
                    { name: 'Compton', kind: 'suburb', color: '#ac9c7a', landmark: 'the ranch houses and the horse lots', at: [0.92, 0.65] },
                    { name: 'Torrance Yards', kind: 'industry', color: '#8a8070', landmark: 'the refinery and the rail yards', at: [0.3, 0.8] },
                    { name: 'Dominguez Hills', kind: 'woods', color: '#b0a060', landmark: 'the dry hills and the oil pumps', at: [0.65, 0.9], county: 2 },
                ],
            },
        },
        lasvegas: {
            s: {
                add: 3200,
                rim: 'mountains',
                parts: [
                    { name: 'Silverado Ranch', kind: 'suburb', color: '#c8b088', landmark: 'the new streets at the edge of the desert', at: [0.45, 0.15] },
                    { name: 'Henderson', kind: 'town', color: '#c0a07a', landmark: 'the water street and the old plant', at: [0.8, 0.3] },
                    { name: 'Green Valley', kind: 'suburb', color: '#b8b08a', landmark: 'the parks among the stucco houses', at: [0.62, 0.5] },
                    { name: 'Enterprise', kind: 'suburb', color: '#c4ac84', landmark: 'the stucco streets by the beltway', at: [0.22, 0.25] },
                    { name: 'Sloan', kind: 'quarry', color: '#b89870', landmark: 'the limestone quarry', at: [0.35, 0.72], county: 2 },
                    { name: 'South Desert', kind: 'forest', color: '#cca870', landmark: 'the open desert', at: [0.06, 0.6], county: 2 },
                    { name: 'McCullough Range', kind: 'forest', color: '#c4a070', landmark: 'the foothills', at: [0.85, 0.85], county: 2 },
                ],
            },
        },
        houston: {
            s: {
                add: 2600,
                parts: [
                    { name: 'Sunnyside', kind: 'suburb', color: '#a89878', landmark: 'the small houses and the big lots', at: [0.5, 0.15] },
                    { name: 'South Park', kind: 'blocks', color: '#b0a070', landmark: 'the shops on the boulevard', at: [0.25, 0.25] },
                    { name: 'Pearland', kind: 'suburb', color: '#9cc083', landmark: 'the new streets and the water tower', at: [0.62, 0.6], county: 1 },
                    { name: 'Hobby Yards', kind: 'industry', color: '#8c8a88', landmark: 'the hangars by the old airfield', at: [0.88, 0.3] },
                    { name: 'Brazoria Prairie', kind: 'farm', color: '#b8b070', landmark: 'the rice fields and the cattle', at: [0.25, 0.8], county: 2 },
                    { name: 'Clear Creek Woods', kind: 'woods', color: '#5f8a50', landmark: 'the oaks along the creek', at: [0.85, 0.85], county: 2 },
                ],
            },
        },
    },
};
