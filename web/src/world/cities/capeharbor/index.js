// The world's own pieces of Cape Harbor (round 31, Content pack): the shared region builders and looks (../regions/).
import { REGION_BUILDERS } from '../regions/builders.js';
import { regionStyle, regionChunk } from '../regions/common.js';

export default { landmarks: REGION_BUILDERS, style: regionStyle('farm'), chunk: regionChunk('farm') };
