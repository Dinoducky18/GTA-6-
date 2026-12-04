# SBS - Sandbox Simulator

An open-world driving and crime sandbox that runs in the browser, set in Port Meridian, an invented coastal city. It is one HTML file, needs no install, and plays offline.

## Play

Pick the edition that suits your computer, download the file, and double-click it to open it in Chrome or Edge. No install, works offline.

| Edition | File | Size | Best for |
| --- | --- | --- | --- |
| Full | [Releases page](../../releases/latest) (`SBS-SandboxSimulator.html`) | 109 MB | Laptops and desktops with 16 GB of memory or more |
| Light | [`play/SBS-SandboxSimulator-Light.html`](play/SBS-SandboxSimulator-Light.html) | 26 MB | 8 GB machines, e.g. MacBook Neo or most office laptops |
| Mini | [`play/SBS-SandboxSimulator-Mini.html`](play/SBS-SandboxSimulator-Mini.html) | 14 MB | Chromebooks and 4 GB laptops (Intel UHD 6xx): 1 km of Downtown, the story, one gun of each kind, simple drawing; Settings has Sound off and Minimal HUD |

The Full file is over GitHub's 100 MB limit for files in a repository, so it is on the Releases page. The game detects your device on first start, picks settings for it, and suggests a lighter edition if your machine needs one.

| Input | Action |
| --- | --- |
| W A S D | Drive or walk |
| F | Get in or out, or take a car |
| Right / left mouse | Aim / fire |
| R | Reload (on foot) |
| Tab or Q (hold) | Weapon wheel |
| 1 to 9 | Weapon class |
| E | Enter a shop or garage |
| M | Full-screen map: icons, click to set a waypoint |
| F2 | Photo mode |
| Esc | Pause: map, save slots, settings, achievements and stats, performance report |
| Gamepad | Supported (see the Controls screen) |

The full list is on the Controls screen in the game.

## Cities

The Full and HD editions carry more than one city. Miami is the default and is the whole original game. The title screen has a **City** button, and in play the phone's **Flights** app (and every airport, heliport or flight point on the map) flies to another city: the game is saved and loads again there. Each city has its own saved games; settings are shared.

| City | State | What it is |
| --- | --- | --- |
| Miami | playable | The whole original map, the story "Last Light" and its four characters |
| New York | playable | Manhattan below 79th Street, the Brooklyn and Queens waterfront, Jersey City and Hoboken, from OpenStreetMap at 1:1 (11.8 km x 10 km), with its own four characters |
| Atlanta, Los Angeles, Houston, Las Vegas | coming | Registered; each is added by its own round (see [`docs/ADDING-A-CITY.md`](docs/ADDING-A-CITY.md)) |

Map data of every city is (c) OpenStreetMap contributors, ODbL (openstreetmap.org/copyright). Ground heights of the cities: AWS Terrain Tiles (Mapzen terrain tiles, open elevation data).

## Build from source

The game is plain JavaScript modules with three.js as its drawing layer and no other dependencies.

```bash
node web/build.mjs --lite
```

That writes `web/dist/SBS-SandboxSimulator-lite.html` without photographic textures. The full build embeds CC0 textures and models from Poly Haven and ambientCG, which are downloaded first:

```bash
node web/tools/fetch_assets.mjs
```

```bash
node web/build.mjs
```

Development reports for each round are in `docs/reports/`. `web/README.md` describes everything in detail: the systems, the tests, the asset list with sources and licences, and measured costs.

## Notes

- The game contains gun violence and blood (blood can be switched off in Settings).
- This is an original game and is not affiliated with any other game or publisher.
