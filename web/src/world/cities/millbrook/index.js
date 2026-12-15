// The world's own pieces of Millbrook (round 31, Content pack; docs/ADDING-A-CITY.md): the landmark builders the regions
// share (../regions/builders.js) and Millbrook's own two (./builders.js: the courthouse and the grain elevator), the look
// of farm-country buildings and the broadleaf woods with a few pines (../regions/common.js).
import { REGION_BUILDERS } from '../regions/builders.js';
import { MILLBROOK_BUILDERS } from './builders.js';
import { regionStyle, regionChunk } from '../regions/common.js';

export default { landmarks: { ...REGION_BUILDERS, ...MILLBROOK_BUILDERS }, style: regionStyle('farm'), chunk: regionChunk('farm', ['BROAD', 'BROAD', 'PINE']) };
