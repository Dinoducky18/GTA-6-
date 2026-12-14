# Online engine designer: proxy server (not deployed)

The game's garage has an engine designer that works offline (a word reader, a library of 10,000 pre-answered prompts and the game's own engine physics). This folder is the optional online part: a small server the owner would host, which holds the API key of a language-model service and turns free wording into a design. The game then computes every number itself; it never trusts the model's numbers.

## 1.0 How it fits together

| # | Step | Where |
|---|---|---|
| 1.1 | Player types a prompt in the garage | `web/src/game/workshop.js` |
| 1.2 | Offline answer at once (parser + library) | `web/src/vehicles/enginelib.js`, `enginedesign.js` |
| 1.3 | If online mode is set up and the computer is online: the prompt goes to this server | `web/src/vehicles/onlinedesigner.js` |
| 1.4 | This server asks the model for a design (JSON, `schema.json`), checks it, returns it | `server.mjs` |
| 1.5 | The game cleans the design again and computes power, speed, mpg, reliability | `enginedesign.js` |
| 1.6 | Off, offline, over 5 s or a bad answer: the offline answer stays; no error shown | `onlinedesigner.js` |

## 2.0 Setting it up

| # | Step |
|---|---|
| 2.1 | Run `node server.mjs` with `UPSTREAM_URL`, `UPSTREAM_KEY`, `UPSTREAM_MODEL`, `ALLOW_ORIGIN` set (see the top of `server.mjs`), behind HTTPS. |
| 2.2 | Desktop app: add the server's host (only that host) to `connect-src` of its Content-Security-Policy in `desktop/main.js`. A page opened from a file has no such policy. |
| 2.3 | In the game's settings: `engineDesignerOnline = true`, `engineDesignerEndpoint = "https://your-host/design"`. |
| 2.4 | `node server.mjs --selftest` checks the answer checking without calling anything. |

## 3.0 Open questions

| # | Question |
|---|---|
| 3.1 | (Needs Discussion) Hosting: where, who maintains it, HTTPS certificate. |
| 3.2 | (Needs Discussion) Cost: one model call per "Design it" press; needs a monthly budget and the rate limit (20 a minute per address by default). |
| 3.3 | (Needs Discussion) School networks often block unknown hosts and AI services: the offline designer must stay the main path. |
| 3.4 | (Needs Discussion) Privacy: prompts are sent to a third party; a notice and an opt-in are needed, especially for under-13 players. |
