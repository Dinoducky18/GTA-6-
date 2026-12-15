// The world's own pieces of Cape Harbor (round 31, Content pack; docs/ADDING-A-CITY.md): the landmark builders the regions
// share (../regions/builders.js) and the town's own two (./builders.js: the cannery, the surf shacks), the look of a coast
// town's buildings and its spruce, cypress and alder (../regions/common.js).
import { REGION_BUILDERS } from '../regions/builders.js';
import { regionStyle, regionChunk } from '../regions/common.js';
import { CAPE_BUILDERS } from './builders.js';

export default { landmarks: { ...REGION_BUILDERS, ...CAPE_BUILDERS }, style: regionStyle('coast'), chunk: regionChunk('coast', ['PINE', 'CYPRESS', 'PINE', 'BROAD']) };
