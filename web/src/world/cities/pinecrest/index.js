// The world's own pieces of Pine Crest (round 31, Content pack; docs/ADDING-A-CITY.md): the landmark builders the regions
// share (../regions/builders.js), the look of a mountain town's buildings and the pines (../regions/common.js).
import { REGION_BUILDERS } from '../regions/builders.js';
import { regionStyle, regionChunk } from '../regions/common.js';

export default { landmarks: REGION_BUILDERS, style: regionStyle('mountain'), chunk: regionChunk('mountain', ['PINE', 'PINE', 'CYPRESS', 'PINE', 'BROAD']) };
