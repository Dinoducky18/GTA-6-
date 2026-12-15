// The HD edition's asset pack (desktop app only, window.__NH_EDITION === 'hd'). Everything here
// is CC0 1.0 (public domain), from the same two sources as the full build:
//   Poly Haven  https://polyhaven.com/a/<id>   (texture sets and models)
//   ambientCG   https://ambientcg.com/a/<id>   (texture sets)
// web/tools/fetch_hd_assets.mjs downloads and converts them into web/assets/hd/ (not committed)
// and writes web/assets/MANIFEST-HD.json (committed) with every file's source, author, licence
// and SHA-256. The HD build (node web/build.mjs --hd) does not embed them: they ship as separate
// files next to the app and the game streams them in by distance and need, within a memory
// budget (src/assets/hdstream.js).
//
// 1. Texture sets: every set of web/tools/assets.config.mjs again, from larger originals, with all
//    three maps stored as KTX2 UASTC (near-lossless; transcoded to BC7 / BC5 / ASTC on the card).
//    Per class of the set, the edge in pixels of [colour, normal map, occlusion + roughness]:
export const HD_SETS = {
    // (the roads, the pavements, the main brick. 4096 px colour was planned; the WebAssembly Basis encoder
    // used here returns nothing at 4096 px, so they are 2048 px with every map at 2048: Needs Discussion)
    hero: [2048, 2048, 2048],
    hero2: [2048, 2048, 1024],
    std: [2048, 2048, 1024],
    minor: [2048, 0, 512],          // (0: no HD normal map; the full build's own is used)
    x: [2048, 0, 512],
};
// Uses whose sets are seen big and close enough for an HD normal map although their class has none
export const HD_NOR_USES = ['stuccoRough', 'renderPainted', 'asphaltWorn', 'pavementOld'];

// 2. Models: Poly Haven glTF, converted as the full build's (three levels of detail, WebP
//    textures), with larger triangle budgets. Each one is an HD variant of a model the game
//    already places (`of`): where the full build puts that model, the HD edition puts one of
//    its variants instead, in about `share` of the places (1 - share keep the original), once
//    the variant has streamed in. Nothing new is placed by coordinate. tris: triangles of the
//    nearest level; tex: edge of its colour and normal textures.
export const HD_MODELS = [
    // ---- trees, shrubs, ground cover
    { id: 'island_tree_03', of: ['island_tree_01', 'island_tree_02'], share: 0.34, tris: 12000, tex: 1024 },
    { id: 'jacaranda_tree', of: ['quiver_tree_02'], share: 0.5, tris: 14000, tex: 1024 },
    { id: 'tree_small_02', of: ['quiver_tree_02'], share: 0.25, tris: 9000, tex: 1024 },
    { id: 'searsia_lucida', of: ['shrub_03', 'wild_rooibos_bush'], share: 0.3, tris: 6000, tex: 1024 },
    { id: 'searsia_burchellii', of: ['shrub_01', 'shrub_04'], share: 0.3, tris: 6000, tex: 1024 },
    { id: 'shrub_02', of: ['shrub_01', 'shrub_03', 'shrub_04'], share: 0.25, tris: 6000, tex: 1024 },
    { id: 'shrub_sorrel_01', of: ['shrub_04', 'fern_02'], share: 0.3, tris: 4000, tex: 1024 },
    { id: 'grass_medium_02', of: ['grass_medium_01'], share: 0.4, tris: 3000, tex: 1024 },
    { id: 'grass_bermuda_01', of: ['grass_medium_01', 'weed_plant_02'], share: 0.25, tris: 3000, tex: 1024 },
    { id: 'nettle_plant', of: ['weed_plant_02'], share: 0.3, tris: 3000, tex: 1024 },
    { id: 'dandelion_01', of: ['weed_plant_02'], share: 0.2, tris: 2400, tex: 512 },
    { id: 'periwinkle_plant', of: ['weed_plant_02', 'fern_02'], share: 0.2, tris: 3000, tex: 1024 },
    { id: 'flower_gazania', of: ['grass_medium_01'], share: 0.12, tris: 2400, tex: 512 },
    { id: 'flower_ursinia', of: ['grass_medium_01'], share: 0.12, tris: 2400, tex: 512 },
    { id: 'celandine_01', of: ['weed_plant_02'], share: 0.15, tris: 2400, tex: 512 },
    { id: 'pachira_aquatica_01', of: ['potted_plant_01', 'potted_plant_02'], share: 0.35, tris: 8000, tex: 1024 },
    { id: 'calathea_orbifolia_01', of: ['potted_plant_04', 'potted_plant_02'], share: 0.35, tris: 6000, tex: 1024 },
    { id: 'anthurium_botany_01', of: ['potted_plant_01', 'potted_plant_04'], share: 0.3, tris: 6000, tex: 1024 },
    { id: 'dead_quiver_trunk', of: ['dead_tree_trunk', 'dead_tree_trunk_02'], share: 0.35, tris: 4000, tex: 1024 },
    { id: 'root_cluster_02', of: ['root_cluster_01'], share: 0.5, tris: 4000, tex: 1024 },
    { id: 'single_root', of: ['root_cluster_01', 'bark_debris_01'], share: 0.3, tris: 2000, tex: 512 },
    { id: 'pine_roots', of: ['tree_stump_01', 'tree_stump_02'], share: 0.3, tris: 4000, tex: 1024 },
    { id: 'moss_01', of: ['bark_debris_01'], share: 0.3, tris: 2000, tex: 512 },
    // ---- rocks and stones
    { id: 'namaqualand_boulder_05', of: ['boulder_01', 'namaqualand_boulder_02', 'namaqualand_boulder_04'], share: 0.3, tris: 4000, tex: 2048 },
    { id: 'namaqualand_boulder_06', of: ['namaqualand_boulder_03', 'namaqualand_boulder_04'], share: 0.3, tris: 4000, tex: 2048 },
    { id: 'coast_rocks_01', of: ['rock_09', 'rock_07'], share: 0.3, tris: 4000, tex: 2048 },
    { id: 'coast_rocks_02', of: ['rock_07', 'boulder_01'], share: 0.25, tris: 4000, tex: 2048 },
    { id: 'coast_rocks_05', of: ['rock_09'], share: 0.3, tris: 4000, tex: 2048 },
    { id: 'coast_land_rocks_02', of: ['stone_01', 'rock_07'], share: 0.3, tris: 3000, tex: 1024 },
    { id: 'coast_land_rocks_03', of: ['stone_01'], share: 0.3, tris: 3000, tex: 1024 },
    { id: 'sand_rocks_small_01', of: ['stone_01', 'rock_moss_set_01'], share: 0.3, tris: 3000, tex: 1024 },
    { id: 'namaqualand_stones_01', of: ['stone_01'], share: 0.2, tris: 3000, tex: 1024 },
    // ---- yards, quays, industry
    { id: 'wooden_military_crate', of: ['wooden_crate_01', 'wooden_crate_02', 'old_military_crate'], share: 0.3, tris: 1600, tex: 1024 },
    { id: 'plastic_crate_03', of: ['plastic_crate_01', 'plastic_crate_02'], share: 0.35, tris: 1600, tex: 1024 },
    { id: 'wine_barrel_01', of: ['Barrel_01', 'wooden_barrels_01'], share: 0.3, tris: 1600, tex: 1024 },
    { id: 'barrel_stove', of: ['Barrel_02', 'barrel_03'], share: 0.2, tris: 1600, tex: 1024 },
    { id: 'metal_jerrycan_green', of: ['metal_jerrycan'], share: 0.4, tris: 1200, tex: 512 },
    { id: 'plastic_jerrycan', of: ['metal_jerrycan'], share: 0.3, tris: 1200, tex: 512 },
    { id: 'small_lpg_tank', of: ['propane_tank'], share: 0.4, tris: 1600, tex: 512 },
    { id: 'compost_bags', of: ['cement_bag'], share: 0.4, tris: 1600, tex: 1024 },
    { id: 'industrial_storage_cart', of: ['tool_cart', 'hand_truck'], share: 0.35, tris: 3000, tex: 1024 },
    { id: 'portable_welding_cart', of: ['tool_cart', 'portable_generator'], share: 0.25, tris: 3000, tex: 1024 },
    { id: 'rusted_wheel_rim_01', of: ['old_tyre'], share: 0.25, tris: 1600, tex: 512 },
    { id: 'worn_metal_rack', of: ['industrial_pastic_container'], share: 0.25, tris: 2400, tex: 1024 },
    { id: 'wooden_ladder', of: ['hand_truck'], share: 0.2, tris: 1200, tex: 1024 },
    { id: 'old_military_compressor', of: ['portable_generator'], share: 0.3, tris: 3000, tex: 1024 },
    { id: 'can_rusted', of: ['metal_trash_can'], share: 0.15, tris: 1200, tex: 512 },
    // ---- street furniture
    { id: 'security_camera_02', of: ['security_camera_01'], share: 0.4, tris: 2000, tex: 512 },
    { id: 'flood_lights', of: ['exterior_aircon_unit'], share: 0.15, tris: 2400, tex: 1024 },
    { id: 'security_light', of: ['security_camera_01'], share: 0.2, tris: 1200, tex: 512 },
    // ---- outdoor seating and tables (cafes, parks, yards)
    { id: 'round_wooden_table_01', of: ['wooden_picnic_table', 'outdoor_table_chair_set_01'], share: 0.25, tris: 2400, tex: 1024 },
    { id: 'WoodenChair_01', of: ['plastic_monobloc_chair_01'], share: 0.3, tris: 2000, tex: 1024 },
    { id: 'metal_stool_01', of: ['bar_chair_round_01'], share: 0.35, tris: 1600, tex: 512 },
    { id: 'metal_stool_02', of: ['bar_chair_round_01'], share: 0.25, tris: 1600, tex: 512 },
    { id: 'wooden_stool_01', of: ['bar_chair_round_01', 'plastic_monobloc_chair_01'], share: 0.2, tris: 1200, tex: 512 },
    { id: 'painted_wooden_table', of: ['wooden_display_shelves_01'], share: 0.2, tris: 2000, tex: 1024 },
    // ---- shop fronts
    { id: 'ceramic_vase_01', of: ['planter_pot_clay'], share: 0.25, tris: 1600, tex: 512 },
    { id: 'ceramic_pot', of: ['planter_pot_clay'], share: 0.25, tris: 1600, tex: 512 },
    { id: 'wicker_basket_01', of: ['cardboard_box_01'], share: 0.15, tris: 1600, tex: 512 },
];

// 3. (round 31) Models for the HD pack (Full): Poly Haven furniture drawn in place of the box-built pieces of the same kind
//    in every building's inside (world/interiors/props.js: a kind with a model is drawn with it, scaled to the kind's
//    footprint). `kind`: the interior kind it stands for. Converted by fetch_assets.mjs --profile packmodels into
//    web/assets/packmodels/ (three levels of detail, WebP textures), packed by web/tools/packs/hd.mjs (look/models/).
//    In value order: the pieces seen most (restaurant and office chairs and tables, shop and office fittings) first.
export const PACK_MODELS = [
    { id: 'dining_chair_02', kinds: ['chair'], tris: 6000, tex: 2048 },
    { id: 'WoodenTable_02', kinds: ['table'], tris: 3000, tex: 2048 },
    { id: 'round_wooden_table_01', kinds: ['round'], tris: 6000, tex: 2048 },
    { id: 'BarberShopChair_01', kinds: ['barberchair'], tris: 6000, tex: 2048 },
    { id: 'metal_office_desk', kinds: ['desk'], tris: 6000, tex: 2048 },
    { id: 'modern_arm_chair_01', kinds: ['officechair'], tris: 6000, tex: 2048 },
    { id: 'Television_01', kinds: ['tvoff'], tris: 3000, tex: 2048 },
    { id: 'drawer_cabinet', kinds: ['cabinet'], tris: 8000, tex: 2048 },
    { id: 'painted_wooden_cabinet', kinds: ['wardrobe'], tris: 3000, tex: 2048 },
    { id: 'electric_stove', kinds: ['stove'], tris: 6000, tex: 2048 },
    { id: 'wooden_display_shelves_01', kinds: ['shoeshelf'], tris: 4000, tex: 2048 },
    // more of each, so that a room is not one model repeated (a kind with several is drawn with one of them per piece)
    { id: 'gallinera_chair', kinds: ['chair'], tris: 6000, tex: 2048 },
    { id: 'painted_wooden_chair_02', kinds: ['chair'], tris: 2000, tex: 2048 },
    { id: 'SchoolChair_01', kinds: ['chair'], tris: 5000, tex: 2048 },
    { id: 'WoodenChair_01', kinds: ['chair'], tris: 6000, tex: 2048 },
    { id: 'gallinera_table', kinds: ['table'], tris: 5000, tex: 2048 },
    { id: 'dining_table', kinds: ['table'], tris: 2000, tex: 2048 },
    { id: 'small_wooden_table_01', kinds: ['table'], tris: 3400, tex: 2048 },
    { id: 'round_wooden_table_02', kinds: ['round'], tris: 4300, tex: 2048 },
    { id: 'sofa_02', kinds: ['sofa'], tris: 3000, tex: 2048 },
    { id: 'sofa_03', kinds: ['sofa'], tris: 6000, tex: 2048 },
    { id: 'painted_wooden_sofa', kinds: ['sofa'], tris: 5800, tex: 2048 },
    { id: 'GreenChair_01', kinds: ['armchair'], tris: 4200, tex: 2048 },
    { id: 'mid_century_lounge_chair', kinds: ['armchair'], tris: 6000, tex: 2048 },
    { id: 'chinese_armchair', kinds: ['armchair'], tris: 2700, tex: 2048 },
    { id: 'modern_coffee_table_01', kinds: ['coffee'], tris: 4500, tex: 2048 },
    { id: 'modern_coffee_table_02', kinds: ['coffee'], tris: 6000, tex: 2048 },
    { id: 'coffee_table_round_01', kinds: ['coffee'], tris: 4000, tex: 2048 },
    { id: 'painted_wooden_shelves', kinds: ['bookshelf'], tris: 600, tex: 2048 },
    { id: 'steel_frame_shelves_02', kinds: ['shelf'], tris: 4400, tex: 2048 },
    { id: 'steel_frame_shelves_03', kinds: ['shelf'], tris: 6000, tex: 2048 },
    { id: 'worn_metal_rack', kinds: ['shelf'], tris: 6000, tex: 2048 },
    { id: 'metal_stool_01', kinds: ['stool'], tris: 6000, tex: 2048 },
    { id: 'metal_stool_02', kinds: ['stool'], tris: 6000, tex: 2048 },
    { id: 'wooden_stool_02', kinds: ['stool'], tris: 6000, tex: 2048 },
    { id: 'SchoolDesk_01', kinds: ['desk'], tris: 4200, tex: 2048 },
    { id: 'television_02', kinds: ['tvoff'], tris: 2300, tex: 2048 },
    { id: 'vintage_wooden_drawer_01', kinds: ['cabinet'], tris: 5200, tex: 2048 },
    { id: 'painted_wooden_cabinet_02', kinds: ['wardrobe'], tris: 1000, tex: 2048 },
    { id: 'chinese_cabinet', kinds: ['wardrobe'], tris: 8000, tex: 2048 },
    // the beds of the homes and the hotels
    { id: 'old_bed_frame', kinds: ['bed'], tris: 9000, tex: 2048 },
    { id: 'GothicBed_01', kinds: ['bed'], tris: 9000, tex: 2048 },
    { id: 'vintage_day_bed', kinds: ['single'], tris: 2700, tex: 2048 },
];
