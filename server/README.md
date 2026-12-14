# server/ — the optional signalling server for multiplayer (Phase 2)

Written for the owner: tables first, plain words. Open items are marked **(Needs Discussion)**.

**This is not deployed, and the game does not use it.** Multiplayer works today without any server: the two players copy and paste two codes (docs/reports/DESIGN-sbs-r30-multiplayer.md, option (a)). This script is ready for Phase 2 (option (b)), when the owner may want players to type a short room code instead.

## 1.0 What it does

| # | Item | Notes |
| --- | --- | --- |
| 1.1 | Purpose | Passes the same invite and answer codes the players would otherwise copy by hand, between the host's game and a joiner's game |
| 1.2 | What it never sees | The game itself: once the two games are connected (WebRTC, straight to each other) the joiner leaves the server. Positions, messages and everything else never go through it |
| 1.3 | Rooms | The host's game asks for a room and gets a code like `KQ7-42M` (no 0/O or 1/I/L). A joiner types it. At most 8 players per room |
| 1.4 | No lobbies | There is no list of rooms and no way to ask for one (business rules 5.1 and 5.2) |
| 1.5 | No chat, no accounts | It only accepts messages shaped like the game's codes |
| 1.6 | Keeps nothing | No logs of addresses or codes, nothing written to disk. A room ends when the host's game disconnects, after 30 minutes of nothing happening, or after 3 hours |
| 1.7 | Limits | 4 KB per message, 20 messages per 10 seconds per connection, 3 rooms at once per network address |
| 1.8 | Software | Node.js 18 or newer, Node's own modules only (no npm packages) |

## 2.0 Running it (when Phase 2 is approved)

| Step | What | Notes |
| --- | --- | --- |
| 2.1 | Rent the smallest cloud server, or use a free tier | About $0 to $6 a month **(Needs Discussion: who runs it)** |
| 2.2 | Install Node.js 22 (LTS) | |
| 2.3 | Copy this folder and run `node server/signal.mjs --port 8787` | Listens on 127.0.0.1 only, by default |
| 2.4 | Put a web server with HTTPS in front of it (a free certificate) that forwards `wss://<your address>/sbs` to `127.0.0.1:8787/sbs` | The games must use `wss://` (encrypted) |
| 2.5 | Check: `https://<your address>/health` answers `ok 0` | The number is how many rooms are open |
| 2.6 | Tell the developer the address: the game is then built with it, and the Windows app's security policy gets exactly that one address added (design 6.5) | Without it, the game never opens a WebSocket |
| 2.7 | Privacy notice and children's privacy review before it is used by school accounts | **(Needs Discussion)** |

## 3.0 Messages (for the developer)

| From | Message | Answer |
| --- | --- | --- |
| Host | `{op:'host'}` | `{op:'room', room}` |
| Joiner | `{op:'join', room}` | `{op:'wait'}`; the host gets `{op:'want', jid}` |
| Host | `{op:'invite', jid, code}` | the joiner gets `{op:'invite', code}` |
| Joiner | `{op:'answer', code}` | the host gets `{op:'answer', jid, code}` |
| Server | `{op:'error', why}` | `why`: `room` (no such room, or it ended), `full`, `busy`, `bad`, `rate` |

## 4.0 Test

`timeout 60 node server/signal.test.mjs` starts the server on a free port and checks a host, a joiner and a stranger against it (Node 22 or newer).
