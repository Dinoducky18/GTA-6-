// The world's own pieces of Red Mesa (round 31, Content pack; docs/ADDING-A-CITY.md): the landmark builders the regions
// share (../regions/builders.js: the mesas, the mine head, the depot and its wagons, the motels, the diner ...) and the
// region's own ranch windmill (./ranch.js), the look of a desert town's buildings (stucco and adobe) and the saguaro,
// prickly pear and the odd palm or cottonwood planted in each chunk (../regions/common.js).
import { REGION_BUILDERS } from '../regions/builders.js';
import { RANCH_BUILDERS } from './ranch.js';
import { regionStyle, regionChunk } from '../regions/common.js';

export default { landmarks: { ...REGION_BUILDERS, ...RANCH_BUILDERS }, style: regionStyle('desert'), chunk: regionChunk('desert', ['CACTUS', 'CACTUS', 'PALM', 'BROAD']) };
