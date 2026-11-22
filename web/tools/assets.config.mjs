// The assets the full build embeds. Everything here is CC0 (public domain):
//   ph  = Poly Haven    https://polyhaven.com/a/<id>      (textures, models, the sky panorama)
//   acg = ambientCG     https://ambientcg.com/a/<id>      (materials and cut-out sheets)
// web/tools/fetch_assets.mjs downloads and converts them; web/assets/MANIFEST.json
// records every file with its hash and its size in the page.
//
// A texture set becomes three WebP images: <id>_col (colour), <id>_nor (OpenGL normal
// map) and <id>_ar (red: ambient occlusion, green: roughness). How large they are
// stored depends on the set's class and on the size profile being built:
//   hero    the two or three surfaces seen most and closest: asphalt, pavement, the main brick
//   hero2   the next most seen: old asphalt, cobbles, the lawn
//   std     most surfaces
//   minor   surfaces seen little or from far: rust, roofing, cladding, ...
// The game refers to a set by `use` (a surface type), never by position in this list
// or by where on the map it lies. `gray: true` stores the colour with its average
// shifted to mid grey, for surfaces the game tints (plaster in any colour, painted
// metal, roof tiles, bark). tile: metres covered by one repeat. q: WebP quality.

// Size profiles: `node web/build.mjs --size <name>` (the default is standard). Per
// class the edges in pixels of [colour, normal, occlusion + roughness]; WebP qualities;
// scales for the cut-out sheets and for the models' textures and triangle budgets.
export const PROFILES = {
    small: {
        sets: { hero: [1024, 512, 512], hero2: [1024, 512, 512], std: [512, 512, 256], minor: [256, 256, 128] },
        q: { col: 72, nor: 66, ar: 62, atlas: 72, model: 72, modelNor: 64, modelArm: 60 }, atlas: 0.5, modelTex: 0.5, modelTris: 0.6, pano: 1024,
    },
    standard: {
        sets: { hero: [2048, 1024, 1024], hero2: [1024, 1024, 512], std: [1024, 1024, 512], minor: [512, 512, 256] },
        q: { col: 78, nor: 74, ar: 70, atlas: 78, model: 78, modelNor: 72, modelArm: 68 }, atlas: 1, modelTex: 1, modelTris: 1, pano: 2048,
    },
    large: {
        sets: { hero: [2048, 1024, 1024], hero2: [2048, 1024, 1024], std: [1024, 1024, 512], minor: [1024, 1024, 512] },
        q: { col: 82, nor: 78, ar: 74, atlas: 82, model: 82, modelNor: 76, modelArm: 72 }, atlas: 1, modelTex: 1, modelTris: 1, pano: 2048,
    },
};

export const TEXTURES = [
    // ---- roads and pavements
    { use: 'asphalt', id: 'asphalt_track', src: 'ph', cls: 'hero', tile: 4 },
    { use: 'asphaltOld', id: 'asphalt_02', src: 'ph', cls: 'hero2', tile: 3.5 },
    { use: 'pavement', id: 'concrete_pavement', src: 'ph', cls: 'hero', tile: 3 },
    { use: 'cobble', id: 'cobblestone_floor_08', src: 'ph', cls: 'hero2', tile: 2.4 },
    { use: 'pavers', id: 'square_concrete_pavers', src: 'ph', cls: 'std', tile: 2.4 },
    { use: 'paving', id: 'herringbone_pavement', src: 'ph', cls: 'minor', tile: 1.8 },
    { use: 'plazaStone', id: 'rectangular_paving', src: 'ph', cls: 'std', tile: 2.4 },
    { use: 'concreteFloor', id: 'concrete_floor_worn_001', src: 'ph', cls: 'std', tile: 4 },
    // ---- walls
    { use: 'brick', id: 'red_brick', src: 'ph', cls: 'hero', tile: 2.2 },
    { use: 'brickOld', id: 'brick_wall_001', src: 'ph', cls: 'std', tile: 2.2 },
    { use: 'brickBrown', id: 'brown_brick_02', src: 'ph', cls: 'std', tile: 2.2 },
    { use: 'brickYellow', id: 'yellow_brick', src: 'ph', cls: 'minor', tile: 2 },
    { use: 'brickPainted', id: 'painted_brick', src: 'ph', cls: 'std', tile: 2.2, gray: true },
    { use: 'plaster', id: 'plastered_wall_04', src: 'ph', cls: 'std', tile: 3, gray: true },
    { use: 'stucco', id: 'white_stucco_02', src: 'ph', cls: 'minor', tile: 2.4, gray: true },
    { use: 'concrete', id: 'concrete_wall_008', src: 'ph', cls: 'std', tile: 3.2, gray: true },
    { use: 'cladding', id: 'rectangular_facade_tiles', src: 'ph', cls: 'minor', tile: 2.4, gray: true },
    { use: 'corrugated', id: 'corrugated_iron_02', src: 'ph', cls: 'std', tile: 2, gray: true },
    { use: 'metal', id: 'blue_metal_plate', src: 'ph', cls: 'minor', tile: 2, gray: true },
    { use: 'container', id: 'container_side', src: 'ph', cls: 'minor', tile: 2.6, gray: true },
    { use: 'rust', id: 'rusty_metal_02', src: 'ph', cls: 'minor', tile: 2 },
    { use: 'wood', id: 'weathered_brown_planks', src: 'ph', cls: 'std', tile: 2.4, gray: true },
    { use: 'siding', id: 'white_planks_clean', src: 'ph', cls: 'minor', tile: 2.4, gray: true },
    // ---- roofs
    { use: 'rooftile', id: 'clay_roof_tiles_02', src: 'ph', cls: 'std', tile: 2.2, gray: true },
    { use: 'slate', id: 'grey_roof_tiles', src: 'ph', cls: 'minor', tile: 2.2, gray: true },
    { use: 'roofOld', id: 'roof_09', src: 'ph', cls: 'std', tile: 2.2, gray: true },
    { use: 'roofing', id: 'tarred_gravel', src: 'ph', cls: 'minor', tile: 3 },
    // ---- natural ground
    { use: 'grass', id: 'Grass001', src: 'acg', cls: 'hero2', tile: 2.6 },
    { use: 'dryGrass', id: 'sparse_grass', src: 'ph', cls: 'std', tile: 3 },
    { use: 'forest', id: 'forrest_ground_01', src: 'ph', cls: 'std', tile: 3 },
    { use: 'forestLeaves', id: 'forest_leaves_02', src: 'ph', cls: 'std', tile: 3 },
    { use: 'sand', id: 'sand_01', src: 'ph', cls: 'std', tile: 2.5 },
    { use: 'gravel', id: 'gravel_floor_02', src: 'ph', cls: 'minor', tile: 2.5 },
    { use: 'dirt', id: 'brown_mud_dry', src: 'ph', cls: 'std', tile: 3 },
    { use: 'desert', id: 'dry_ground_rocks', src: 'ph', cls: 'minor', tile: 3.5 },
    { use: 'rock', id: 'rock_face', src: 'ph', cls: 'std', tile: 5 },
    // ---- trees
    { use: 'bark', id: 'bark_brown_02', src: 'ph', cls: 'std', tile: 1.4, gray: true },
    // ---- indoors: floors and walls of the rooms (world/interiors)
    { use: 'floorWood', id: 'laminate_floor_02', src: 'ph', cls: 'std', tile: 2.4 },
    { use: 'floorParquet', id: 'herringbone_parquet', src: 'ph', cls: 'std', tile: 2 },
    { use: 'floorTiles', id: 'floor_tiles_06', src: 'ph', cls: 'std', tile: 2.4 },
    { use: 'floorMarble', id: 'marble_01', src: 'ph', cls: 'std', tile: 3 },
    { use: 'floorRubber', id: 'rubber_tiles', src: 'ph', cls: 'minor', tile: 2 },
    { use: 'carpet', id: 'dirty_carpet', src: 'ph', cls: 'minor', tile: 2, gray: true },
    { use: 'wallPaint', id: 'beige_wall_001', src: 'ph', cls: 'minor', tile: 3, gray: true },
    { use: 'wallTiles', id: 'long_white_tiles', src: 'ph', cls: 'minor', tile: 1.6 },
];

// Cut-out sheets: one WebP with transparency each.
export const ATLASES = [
    { use: 'blades', id: 'Foliage001', src: 'acg', res: 1024, what: 'grass blades' },
    { use: 'leaves', id: 'LeafSet010', src: 'acg', res: 1024, what: 'leaves for tree crowns and litter' },
    { use: 'needles', id: 'PineNeedles001', src: 'acg', res: 512, what: 'pine needles for crowns' },
    { use: 'manhole', id: 'ManholeCover001', src: 'acg', res: 512, what: 'manhole cover' },
    { use: 'damage', id: 'AsphaltDamageSet001', src: 'acg', res: 1024, what: 'road damage patches' },
    { use: 'graffiti', id: 'GraffitiSet001', src: 'acg', res: 1024, what: 'tags on walls' },
];

// The sky panorama mixed into reflections: a Poly Haven HDRI, stored small and 8 bit.
export const PANORAMA = { id: 'kloofendal_48d_partly_cloudy_puresky' };

// Models (Poly Haven glTF). tris: triangles of the nearest level of detail (two
// coarser ones are made from it); tex: edge of the colour and normal textures (the
// roughness / metalness / occlusion texture is half that); split: every object of a
// set becomes its own prop.
export const MODELS = [
    // street
    { id: 'fire_hydrant', tris: 2400, tex: 512 },
    { id: 'metal_trash_can', tris: 1800, tex: 512 },
    { id: 'street_lamp_01', tris: 2600, tex: 512 },
    { id: 'concrete_road_barrier', tris: 900, tex: 512 },
    { id: 'utility_box_01', tris: 600, tex: 512 },
    { id: 'utility_box_02', tris: 900, tex: 512 },
    { id: 'power_box_01', tris: 900, tex: 512 },
    { id: 'painted_wooden_bench', tris: 630, tex: 512 },
    { id: 'wooden_picnic_table', tris: 2000, tex: 512 },
    { id: 'outdoor_table_chair_set_01', tris: 2600, tex: 512 },
    { id: 'plastic_monobloc_chair_01', tris: 1400, tex: 256 },
    { id: 'planter_box_01', tris: 1200, tex: 512 },
    { id: 'planter_box_02', tris: 1400, tex: 512 },
    { id: 'potted_plant_01', tris: 4000, tex: 512 },
    { id: 'WetFloorSign_01', tris: 228, tex: 256 },
    // rubbish and yard clutter
    { id: 'trashbag', tris: 800, tex: 256 },
    { id: 'cardboard_box_01', tris: 400, tex: 512 },
    { id: 'plastic_crate_01', tris: 800, tex: 256 },
    { id: 'wooden_crate_01', tris: 800, tex: 512 },
    { id: 'wooden_crate_02', tris: 800, tex: 512 },
    { id: 'old_military_crate', tris: 800, tex: 512 },
    { id: 'Barrel_01', tris: 800, tex: 512 },
    { id: 'Barrel_02', tris: 800, tex: 512 },
    { id: 'old_tyre', tris: 800, tex: 256 },
    { id: 'cement_bag', tris: 500, tex: 256 },
    { id: 'propane_tank', tris: 900, tex: 256 },
    { id: 'metal_jerrycan', tris: 600, tex: 256 },
    { id: 'portable_generator', tris: 2200, tex: 512 },
    { id: 'hand_truck', tris: 1500, tex: 256 },
    { id: 'tool_cart', tris: 1500, tex: 512 },
    { id: 'industrial_pastic_container', tris: 1000, tex: 512 },
    { id: 'covered_car', tris: 5000, tex: 1024 },
    { id: 'exterior_aircon_unit', tris: 1800, tex: 512 },
    { id: 'garden_gnome', tris: 800, tex: 256 },
    // waterfront
    { id: 'lifebuoy', tris: 800, tex: 256 },
    { id: 'ocean_buoy', tris: 1800, tex: 512 },
    // rocks and plants
    { id: 'boulder_01', tris: 1800, tex: 1024 },
    { id: 'namaqualand_boulder_02', tris: 1800, tex: 1024 },
    { id: 'namaqualand_boulder_03', tris: 1800, tex: 1024 },
    { id: 'rock_moss_set_01', tris: 1200, tex: 1024, split: true },
    { id: 'tree_stump_01', tris: 1800, tex: 512 },
    { id: 'dead_tree_trunk', tris: 1500, tex: 512 },
    { id: 'shrub_03', tris: 3500, tex: 512 },
    { id: 'fern_02', tris: 1800, tex: 512 },
    { id: 'wild_rooibos_bush', tris: 3500, tex: 512 },
    { id: 'quiver_tree_02', tris: 5000, tex: 1024 },
];
