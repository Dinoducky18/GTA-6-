# server/cloudflare/ — the free internet option for multiplayer (Phase 2/3)

Written for the owner: tables first, plain words, decimal numbering. Open items are marked **(Needs Discussion)**.

**Not deployed.** The game works without it: players on the same Wi-Fi connect directly; players in different homes usually connect with STUN (on by default); and everyone can always play with AI players. This option adds **room codes** (type `KQ7-42M` instead of copying long codes) and, if switched on, a **relay** for strict networks such as school Wi-Fi.

## 1.0 Free forever: how it is kept free

| # | Rule | How |
| --- | --- | --- |
| 1.1 | No payment method on the Cloudflare account | Cloudflare's Workers Free plan does not need a card. On the free plan, going over a free limit makes requests **fail**; it cannot create a bill |
| 1.2 | The Worker stops well before any free limit | It counts rooms, joins and relay passes per day (UTC) and per month, and answers "resting" past its caps (table 3.0). The game then falls back by itself |
| 1.3 | Kill switch | Set the variable `KILL_SWITCH` to `on` in the dashboard: everything stops at once |
| 1.4 | The relay (TURN) is off | `TURN_ENABLED` is `off`. It is the only part measured by the gigabyte. Its first 1,000 GB a month are free (shared with Cloudflare's SFU), then $0.05/GB **on an account that can pay**. Whether TURN can be switched on at all without a payment method is **not confirmed**: if Cloudflare asks for a card, leave it off **(Needs Discussion)** |
| 1.5 | No paid-only feature | Rooms use the SQLite kind of Durable Object, the only kind on the free plan |
| 1.6 | Fallback order | The browser tries: same network, then STUN, then the relay when one is on. If the room server is down or resting: the copy-paste invite codes still work, and AI players need no network at all |
| 1.7 | Honest limit | **No company can promise its free plan forever.** If Cloudflare changes or ends it, room codes and the relay stop; the game keeps working with invite codes (same Wi-Fi or STUN) and AI players. Nothing in the game depends on a paid service |

## 2.0 Setup, step by step (about 30 minutes)

| Step | What to do | Notes |
| --- | --- | --- |
| 2.1 | Go to cloudflare.com and **Sign up** with an e-mail address and password. Do **not** add a payment method | A free account **(Needs Discussion: whose account; a shared mailbox is better than a personal one)** |
| 2.2 | Install Node.js 22 LTS from nodejs.org (Windows installer, default options) | Needed only on the computer that uploads the Worker |
| 2.3 | Open a terminal in this folder (`server/cloudflare`) and run `npx wrangler login` | A browser window asks you to allow it: press Allow |
| 2.4 | Run `npx wrangler deploy` | It prints the Worker's address, like `https://sbs-signal.<your-name>.workers.dev`. Write it down |
| 2.5 | Open that address followed by `/health` in a browser | It should show `ok` |
| 2.6 | Give the address to the developer. The game is then built with `node web/build.mjs --mini --signal-url https://sbs-signal.<your-name>.workers.dev` (and the same for Light and the Windows app) | Only builds made this way ever contact the server, and only when a player presses Host or Join |
| 2.7 | Test at one school with two laptops: host, read out the room code, join **(Needs Discussion)** | If it connects, the relay is not needed |
| 2.8 | Only if 2.7 fails and the owner agrees: in the Cloudflare dashboard, open **Realtime**, then **TURN**, create a TURN key, then in the Worker's **Settings, Variables** add the secrets `TURN_KEY_ID` and `TURN_KEY_API_TOKEN` and set `TURN_ENABLED` to `on` | If Cloudflare asks for a card here, stop: leave the relay off (rule 1.1) |
| 2.9 | To stop everything: Worker, **Settings, Variables**, `KILL_SWITCH` = `on`, Deploy | Or delete the Worker |

## 3.0 Usage estimate and caps

| Item | Free plan limit | This game's use | Worker's own cap |
| --- | --- | --- | --- |
| Worker requests | 100,000 a day | 2-3 per player joining (the room, the relay pass) | 3,000 rooms and 12,000 joins a day |
| Durable Object requests | 100,000 a day | about 5-10 per player joining (each WebSocket message counts a little) | (the same caps) |
| Durable Object storage | 5 GB | a few bytes (counters only) | |
| Relay (TURN) traffic | 1,000 GB a month free | only when direct and STUN both fail: 1-2 KB/s per player each way, about 7-15 MB per player per hour; a 4-player hour all through the relay about 0.06-0.1 GB (the host's link carries everyone's) | 400 passes a day, 3,000 a month, each valid 1 hour: at worst 3,000 x 0.06 GB = about 180 GB a month, under a fifth of the free 1,000 GB |
| What 1,000 GB means | | about 10,000 four-player hours a month, all relayed | far above what a class or a group of friends use; the caps above stop long before |

## 4.0 Privacy and safety

| # | Item | Notes |
| --- | --- | --- |
| 4.1 | What the Worker sees | Network addresses (to answer them) and room codes for the minutes a room is open. It keeps nothing: no logs are written by this code (Cloudflare's own request logs are off on the free plan's defaults; check the dashboard) **(Needs Discussion)** |
| 4.2 | No lobbies | Rooms cannot be listed or searched; a room is found only by its code; 8 players at most |
| 4.3 | Game data | Never passes the Worker. With the relay on, it passes Cloudflare's relay encrypted; Cloudflare cannot read it |
| 4.4 | Children | A privacy notice and a children's-privacy review before school use **(Needs Discussion)** |

## 5.0 Files

| File | What |
| --- | --- |
| `worker.js` | The Worker: rooms (`Room`), the usage meter (`Meter`), relay passes (`/turn`), the kill switch |
| `wrangler.toml` | Its settings (no secrets: those go in the dashboard) |
| `../signal.mjs` | The same room service as a plain Node.js script, for any small server and for the tests (`web/test/r30room.mjs`) |
