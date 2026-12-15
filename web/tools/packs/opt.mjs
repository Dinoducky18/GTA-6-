// Round 31 collector: the Optimization pack (EXAMPLE, re-uses existing data only; the "optimize" worker replaces it).
//   export async function collect({ edition, cap }) -> [{ path, file } | { path, bytes }], best value first
// One small table the game already has (the texture sizes each quality tier asks for, web/tools/lookpack.mjs
// TIER_SIZES), so the pipeline can be tested end to end. The real pack holds baked tables that make the game faster.
export const TITLE = 'Optimization pack (example)';
export async function collect({ edition }) {
    const { TIER_SIZES } = await import('../lookpack.mjs');
    return [{ path: 'opt/texture-tiers.json', bytes: Buffer.from(JSON.stringify({ edition, tiers: TIER_SIZES })) }];
}
