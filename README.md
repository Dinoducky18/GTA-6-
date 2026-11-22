# SBS - Sandbox Simulator

An open-world driving and crime sandbox that runs in the browser, set in Port Meridian, an invented coastal city. It is one HTML file, needs no install, and plays offline.

## Play

1. Download [`play/SBS-SandboxSimulator.html`](play/SBS-SandboxSimulator.html) (about 47 MB).
2. Double-click it to open it in Chrome or Edge.
3. The game detects your device on first start and picks settings for it; Settings can change them.

| Input | Action |
| --- | --- |
| W A S D | Drive or walk |
| F | Get in or out, or take a car |
| Right / left mouse | Aim / fire |
| R | Reload (on foot) |
| Tab or Q (hold) | Weapon wheel: scroll (or point) to a class, click, scroll to the model, click or let go of Tab to take it |
| 1 to 9 | Weapon class |
| E | Enter a shop or garage |
| Esc | Pause: map (click to set a waypoint), save slots, settings, performance report |

The full list is on the Controls screen in the game.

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

`web/README.md` describes everything in detail: the systems, the tests, the asset list with sources and licences, and measured costs.

## Notes

- Real car and gun makers appear as plain lettering only; there are no logos.
- The game contains gun violence and blood (blood can be switched off in Settings).
- This is an original game and is not affiliated with any other game or publisher.
