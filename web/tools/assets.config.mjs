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
//
// "full" is the default of `node web/build.mjs` (round 10): every set and model below,
// the extra ones marked x: 1 included, with the colour of every texture set stored as
// KTX2 (Basis Universal ETC1S, all mip levels) so that the graphics card holds it
// compressed (BC7 / ASTC / BC1 / ETC2: a quarter of the memory of plain RGBA or less).
// Normal maps and occlusion + roughness stay WebP (small to carry) and are packed to BC5
// by the game itself when they are put on the card (src/assets/bc5.js). ktx2.col and
// ktx2.hero: the edge of every colour layer (every layer of an array has one size).
// "standard" and "small" are the earlier builds without the extra assets, all WebP.
export const PROFILES = {
    small: {
        sets: { hero: [1024, 512, 512], hero2: [1024, 512, 512], std: [512, 512, 256], minor: [256, 256, 128], x: [256, 256, 128] },
        q: { col: 72, nor: 66, ar: 62, atlas: 72, model: 72, modelNor: 64, modelArm: 60 }, atlas: 0.5, modelTex: 0.5, modelTris: 0.6, pano: 1024,
    },
    standard: {
        sets: { hero: [2048, 1024, 1024], hero2: [1024, 1024, 512], std: [1024, 1024, 512], minor: [512, 512, 256], x: [512, 512, 256] },
        q: { col: 78, nor: 74, ar: 70, atlas: 78, model: 78, modelNor: 72, modelArm: 68 }, atlas: 1, modelTex: 1, modelTris: 1, pano: 2048,
    },
    full: {
        sets: { hero: [2048, 1024, 1024], hero2: [1024, 1024, 512], std: [1024, 1024, 512], minor: [1024, 512, 256], x: [1024, 512, 256] },
        q: { col: 78, nor: 74, ar: 70, atlas: 78, model: 78, modelNor: 72, modelArm: 68 }, atlas: 1, modelTex: 1, modelTris: 1, pano: 2048,
        extra: true, ktx2: { hero: 2048, col: 1024, q: 170 },
        // (round 12, the owner's "sharper main surfaces": the most-seen sets, the roads, the pavements, the main
        // brick and the tinted facades, are stored as UASTC instead of ETC1S: they keep their detail when the
        // game transcodes them for the card (BC7 / ASTC). The same memory on the card, a larger file.)
        uastc: { cls: ['hero', 'hero2'], uses: ['plaster', 'concrete', 'brickPainted'], q: 1.5 },
    },
    // (round 24, the Look pack for Light and Mini: web/tools/lookpack.mjs) "look" is small's sizes and qualities with the
    // extra sets and props of round 10 (x: 1) and the detail masks, all WebP (Light and Mini carry no KTX2 decoder);
    // "lookstd" is standard's sizes with the same extras. Neither is ever embedded by web/build.mjs itself.
    look: {
        sets: { hero: [1024, 512, 512], hero2: [1024, 512, 512], std: [512, 512, 256], minor: [256, 256, 128], x: [256, 256, 128] },
        q: { col: 72, nor: 66, ar: 62, atlas: 72, model: 72, modelNor: 64, modelArm: 60 }, atlas: 0.5, modelTex: 0.5, modelTris: 0.6, pano: 1024,
        extra: true,
    },
    lookstd: {
        sets: { hero: [2048, 1024, 1024], hero2: [1024, 1024, 512], std: [1024, 1024, 512], minor: [512, 512, 256], x: [512, 512, 256] },
        q: { col: 78, nor: 74, ar: 70, atlas: 78, model: 78, modelNor: 72, modelArm: 68 }, atlas: 1, modelTex: 1, modelTris: 1, pano: 2048,
        extra: true,
    },
    // (the HD edition, desktop only: the models of web/tools/assets_hd.config.mjs, converted the same way into
    // web/assets/hdmodels/; web/tools/fetch_hd_assets.mjs runs this profile and makes its own texture sets)
    hdmodels: {
        sets: { hero: [0, 0, 0], hero2: [0, 0, 0], std: [0, 0, 0], minor: [0, 0, 0], x: [0, 0, 0] },
        q: { col: 82, nor: 78, ar: 74, atlas: 82, model: 84, modelNor: 80, modelArm: 74 }, atlas: 1, modelTex: 1, modelTris: 1, pano: 2048,
        hdModels: true,
    },
    // (round 31: the HD pack's furniture, web/tools/assets_hd.config.mjs PACK_MODELS, into web/assets/packmodels/; models only)
    packmodels: {
        sets: { hero: [0, 0, 0], hero2: [0, 0, 0], std: [0, 0, 0], minor: [0, 0, 0], x: [0, 0, 0] },
        q: { col: 82, nor: 78, ar: 74, atlas: 82, model: 84, modelNor: 80, modelArm: 74 }, atlas: 1, modelTex: 1, modelTris: 1, pano: 2048,
        hdModels: true, packModels: true,
    },
    large: {
        sets: { hero: [2048, 1024, 1024], hero2: [2048, 1024, 1024], std: [1024, 1024, 512], minor: [1024, 1024, 512], x: [1024, 1024, 512] },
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

    // ---- round 10 (x: 1: only in the full build; the shaders fall back to the sets above
    // when a build lacks one). Roads and pavements: worn and broken tar, older slabs, kerbs
    { use: 'asphaltWorn', id: 'worn_asphalt', src: 'ph', cls: 'x', tile: 4, x: 1 },
    { use: 'roadDamaged', id: 'road_damaged', src: 'ph', cls: 'x', tile: 4, x: 1 },
    { use: 'pavementOld', id: 'concrete_pavement_02', src: 'ph', cls: 'x', tile: 3, x: 1 },
    { use: 'kerb', id: 'rough_concrete', src: 'ph', cls: 'x', tile: 2, x: 1 },
    { use: 'brickPavers', id: 'brick_pavement_02', src: 'ph', cls: 'x', tile: 2.2, x: 1 },
    { use: 'hexPaving', id: 'hexagonal_concrete_paving', src: 'ph', cls: 'x', tile: 2.4, x: 1 },
    // walls: Miami's stucco and painted render, block, whitewashed brick, the Keys' coral stone
    { use: 'stuccoRough', id: 'white_rough_plaster', src: 'ph', cls: 'x', tile: 2.4, gray: true, x: 1 },
    { use: 'renderPainted', id: 'painted_plaster_wall', src: 'ph', cls: 'x', tile: 3, gray: true, x: 1 },
    { use: 'plasterYellow', id: 'yellow_plaster', src: 'ph', cls: 'x', tile: 3, gray: true, x: 1 },
    { use: 'plasterWeathered', id: 'blue_plaster_weathered', src: 'ph', cls: 'x', tile: 3, gray: true, x: 1 },
    { use: 'plasterCracked', id: 'worn_cracked_plaster', src: 'ph', cls: 'x', tile: 3, gray: true, x: 1 },
    { use: 'concreteBlock', id: 'concrete_block_wall', src: 'ph', cls: 'x', tile: 2.4, gray: true, x: 1 },
    { use: 'brickWhite', id: 'whitewashed_brick', src: 'ph', cls: 'x', tile: 2.2, x: 1 },
    { use: 'brickFactory', id: 'factory_brick', src: 'ph', cls: 'x', tile: 2.2, x: 1 },
    { use: 'coralStone', id: 'coral_stone_wall', src: 'ph', cls: 'x', tile: 2.4, x: 1 },
    { use: 'sidingWeathered', id: 'weathered_plank_siding', src: 'ph', cls: 'x', tile: 2.4, gray: true, x: 1 },
    { use: 'corrugatedRust', id: 'rusty_corrugated_iron', src: 'ph', cls: 'x', tile: 2, x: 1 },
    { use: 'metalPlate', id: 'metal_plate', src: 'ph', cls: 'x', tile: 2, gray: true, x: 1 },
    // roofs: barrel tiles, profiled metal, slate
    { use: 'roofSpanish', id: 'clay_roof_tiles_03', src: 'ph', cls: 'x', tile: 2.2, gray: true, x: 1 },
    { use: 'roofMetal', id: 'box_profile_metal_sheet', src: 'ph', cls: 'x', tile: 2, gray: true, x: 1 },
    { use: 'roofSlate2', id: 'roof_slates_02', src: 'ph', cls: 'x', tile: 2.2, gray: true, x: 1 },
    // timber: marina decks, dark planks
    { use: 'deck', id: 'wood_floor_deck', src: 'ph', cls: 'x', tile: 2.4, gray: true, x: 1 },
    { use: 'planksDark', id: 'dark_wooden_planks', src: 'ph', cls: 'x', tile: 2.4, x: 1 },
    // natural ground: wet and coastal sand, mud, swamp floor (the Everglades), leafy grass,
    // forest floor, coral ground and gravel (the Keys), coastal and dark rock
    { use: 'sandWet', id: 'damp_beach_sand', src: 'ph', cls: 'x', tile: 2.5, x: 1 },
    { use: 'sandCoast', id: 'coast_sand_01', src: 'ph', cls: 'x', tile: 3, x: 1 },
    { use: 'mud', id: 'brown_mud_02', src: 'ph', cls: 'x', tile: 3, x: 1 },
    { use: 'swampMud', id: 'mud_forest', src: 'ph', cls: 'x', tile: 3, x: 1 },
    { use: 'swampLeaves', id: 'brown_mud_leaves_01', src: 'ph', cls: 'x', tile: 3, x: 1 },
    { use: 'grassLeafy', id: 'leafy_grass', src: 'ph', cls: 'x', tile: 2.6, x: 1 },
    { use: 'forestFloor', id: 'forest_floor', src: 'ph', cls: 'x', tile: 3, x: 1 },
    { use: 'coralGround', id: 'coral_ground_02', src: 'ph', cls: 'x', tile: 3, x: 1 },
    { use: 'coralGravel', id: 'coral_gravel', src: 'ph', cls: 'x', tile: 2.5, x: 1 },
    { use: 'rockCoast', id: 'coast_land_rocks_01', src: 'ph', cls: 'x', tile: 4, x: 1 },
    { use: 'rockDark', id: 'dark_rock', src: 'ph', cls: 'x', tile: 5, x: 1 },
    // indoors: terrazzo, polished concrete, large tiles, old boards, mosaic, square wall tiles
    { use: 'floorTerrazzo', id: 'terrazzo_tiles', src: 'ph', cls: 'x', tile: 2, x: 1 },
    { use: 'floorConcrete2', id: 'smooth_concrete_floor', src: 'ph', cls: 'x', tile: 3, x: 1 },
    { use: 'floorTilesLarge', id: 'large_floor_tiles_02', src: 'ph', cls: 'x', tile: 3, x: 1 },
    { use: 'floorWoodOld', id: 'old_wood_floor', src: 'ph', cls: 'x', tile: 2.4, x: 1 },
    { use: 'floorMosaic', id: 'marble_mosaic_tiles', src: 'ph', cls: 'x', tile: 1.5, x: 1 },
    { use: 'wallTilesSq', id: 'square_tiled_wall', src: 'ph', cls: 'x', tile: 1.6, x: 1 },
];

// Detail and variation masks (round 10, full build): one RGB picture the near-detail
// shaders sample on top of any set: red, streaks where water ran down a wall (the
// height map of an ambientCG leak decal); green, grime and smudges (an ambientCG
// surface-imperfection map); blue, cracks (the height map of a Poly Haven cracked
// concrete, its deep lines). res: edge in pixels.
export const DETAIL = { use: 'detail', id: 'detail_masks', res: 1024, x: 1, parts: [
    { ch: 'r', src: 'acg', id: 'Leaking012A', map: 'Displacement' },
    { ch: 'g', src: 'acg', id: 'SurfaceImperfections003', map: 'Roughness', alt: 'Color' },
    { ch: 'b', src: 'ph', id: 'cracked_concrete', map: 'Displacement', invert: true },
] };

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

    // ---- round 10 (x: 1, full build only). They are decoded after the game has started,
    // a few a frame (lazy), and the scatter rules place them as they arrive.
    // street furniture and shop fronts
    { id: 'modular_street_seating', tris: 1600, tex: 512, x: 1 },
    { id: 'street_lamp_02', tris: 2000, tex: 512, x: 1 },
    { id: 'concrete_road_barrier_02', tris: 800, tex: 512, x: 1 },
    { id: 'CoffeeCart_01', tris: 3000, tex: 512, x: 1 },
    { id: 'security_camera_01', tris: 600, tex: 256, x: 1 },
    // beaches and marinas
    { id: 'life_jacket', tris: 600, tex: 256, x: 1 },
    { id: 'lateral_sea_marker', tris: 1400, tex: 512, x: 1 },
    { id: 'wooden_barrels_01', tris: 1400, tex: 512, x: 1 },
    { id: 'barrel_03', tris: 800, tex: 512, x: 1 },
    { id: 'plastic_crate_02', tris: 700, tex: 256, x: 1 },
    // shops and rooms (world/interiors/props.js draws its sofas, shelves and tills with these)
    { id: 'Sofa_01', tris: 2400, tex: 512, x: 1 },
    { id: 'ArmChair_01', tris: 1800, tex: 512, x: 1 },
    { id: 'CoffeeTable_01', tris: 1000, tex: 512, x: 1 },
    { id: 'steel_frame_shelves_01', tris: 1400, tex: 512, x: 1 },
    { id: 'wooden_display_shelves_01', tris: 1800, tex: 512, x: 1 },
    { id: 'CashRegister_01', tris: 1200, tex: 256, x: 1 },
    { id: 'wooden_bookshelf_worn', tris: 1400, tex: 512, x: 1 },
    { id: 'bar_chair_round_01', tris: 1000, tex: 256, x: 1 },
    { id: 'potted_plant_02', tris: 3000, tex: 512, x: 1 },
    { id: 'potted_plant_04', tris: 2400, tex: 512, x: 1 },
    { id: 'planter_box_03', tris: 1200, tex: 512, x: 1 },
    { id: 'planter_pot_clay', tris: 800, tex: 256, x: 1 },
    // tropical trees, shrubs and weeds
    { id: 'island_tree_01', tris: 6000, tex: 1024, x: 1 },
    { id: 'island_tree_02', tris: 6000, tex: 1024, x: 1 },
    { id: 'shrub_01', tris: 2800, tex: 512, x: 1 },
    { id: 'shrub_04', tris: 2800, tex: 512, x: 1 },
    { id: 'weed_plant_02', tris: 1400, tex: 512, x: 1 },
    { id: 'grass_medium_01', tris: 1400, tex: 512, x: 1 },
    // the swamp's floor: roots, fallen trunks, stumps, bark
    { id: 'root_cluster_01', tris: 2000, tex: 512, x: 1 },
    { id: 'dead_tree_trunk_02', tris: 1800, tex: 512, x: 1 },
    { id: 'tree_stump_02', tris: 1600, tex: 512, x: 1 },
    { id: 'bark_debris_01', tris: 700, tex: 512, x: 1 },
    // rocks: the Keys' shore, verges
    { id: 'namaqualand_boulder_04', tris: 1600, tex: 1024, x: 1 },
    { id: 'rock_09', tris: 1600, tex: 1024, x: 1 },
    { id: 'rock_07', tris: 1600, tex: 1024, x: 1 },
    { id: 'stone_01', tris: 700, tex: 512, x: 1 },
];
