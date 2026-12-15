// Round 31 collector: the Multiplayer pack (EXAMPLE, re-uses existing data only; the "multiplayer" worker replaces it).
//   export async function collect({ edition, cap }) -> [{ path, file } | { path, bytes }], best value first
// The preset messages the game already has (src/net/protocol.js QUICK: preset messages only, never free text), so the
// pipeline can be tested end to end. The real pack holds multiplayer data (maps, modes, sounds).
export const TITLE = 'Multiplayer pack (example)';
export async function collect() {
    const { PROTO, QUICK } = await import('../../src/net/protocol.js');
    return [{ path: 'mp/quick-messages.json', bytes: Buffer.from(JSON.stringify({ proto: PROTO, quick: QUICK })) }];
}
