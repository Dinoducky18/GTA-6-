// The world's own pieces of the Gull Isles (round 31, Content pack; docs/ADDING-A-CITY.md): the landmark builders the
// regions share (../regions/builders.js) and the region's own (./builders.js: the boardwalk, the seafood plant, the
// hangar), the look of an island town's buildings and the palmettos, pines and live oaks (../regions/common.js).
import { REGION_BUILDERS } from '../regions/builders.js';
import { regionStyle, regionChunk } from '../regions/common.js';
import { GULL_BUILDERS } from './builders.js';

export default { landmarks: { ...REGION_BUILDERS, ...GULL_BUILDERS }, style: regionStyle('island'), chunk: regionChunk('island', ['PALM', 'SABAL', 'PINE', 'BROAD']) };
