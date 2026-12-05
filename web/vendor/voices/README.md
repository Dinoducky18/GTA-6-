# Neural voices: what is shipped, where it came from, its licence

Round 22 ("people": voices). The game's people can speak with a small neural speech model
(`web/src/audio/neuralvoice/`). Its files are not in this repository (they are about 40 MB): they are downloaded,
checked (SHA-256) and converted by `node web/tools/voices/fetch_voices.mjs` into `web/assets/voices/`, and
`web/build.mjs` puts them beside the page (`web/dist/voices/`); the desktop app ships them as `resources/voices/`.

Nothing here is under a copyleft licence (no GPL, LGPL, AGPL or MPL; no eSpeak, no phonemizer), and nothing is
non-commercial, share-alike, OpenRAIL or research-only.

| # | What | Version | Source | Licence | Shipped as |
| --- | --- | --- | --- | --- | --- |
| 1 | KittenTTS 2 Nano, English model (int8 weights) | repository revision `0843ae614780b04e4260c91b601e374c4b81250d` (18 Nov 2026) | https://huggingface.co/KittenML/kitten-tts-2-nano (`kitten_tts_2_nano_en.onnx`) | Apache-2.0 (the model card: "the models, voice packs and the bundled G2P files") | `nv-model.onnx`, 17.4 MB, unchanged |
| 2 | Its ten English voice packs | same revision | same repository (`voices_en.npz`) | Apache-2.0 | `nv-voices.bin`, 2.6 MB (the same numbers as 16-bit floats) |
| 3 | Its symbol table and voice list | same revision | same repository (`vocab.json`, `config.json`) | Apache-2.0 | inside `nv.json` |
| 4 | CMUdict in the model's phoneme alphabet | same revision | same repository (`g2p/cmu_misaki_us.json`), made by KittenML from CMUdict | Apache-2.0; CMUdict itself: BSD-2-Clause, Carnegie Mellon University (`LICENSE-CMUdict.txt`) | part of `nv-lexicon.json` |
| 5 | misaki US English dictionaries (`us_gold.json`, `us_silver.json`) | misaki 0.9.4 | https://pypi.org/project/misaki/0.9.4/ (https://github.com/hexgrad/misaki) | Apache-2.0 | part of `nv-lexicon.json` (6.6 MB in the voices folder; the game's own words, 0.26 MB, committed here as `nv-lexicon.json`) |
| 6 | The rules around the dictionary ("the" before a vowel, endings, stress of capitals) | misaki 0.9.4 `en.py`, written again in JavaScript | https://github.com/hexgrad/misaki | Apache-2.0 | `web/src/audio/neuralvoice/front.js` (changed: a port, with this game's own letter-to-sound rules and accents added) |
| 7 | ONNX Runtime Web (WebAssembly build) | 1.31.1 | https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.31.1.tgz (https://github.com/microsoft/onnxruntime) | MIT (`LICENSE-onnxruntime.txt`) | `ort.wasm.min.js`, `ort-wasm-simd-threaded.mjs`, `ort-wasm-simd-threaded.wasm`, 14.9 MB, unchanged |

Notes

- The voices are the model's own made voices ("Eleanor", "Otis" and so on are the model card's names for them, not
  people); the game does not show these names.
- The model was trained by its makers with misaki for English text; this game reads text with the same dictionaries
  and never with eSpeak (the model's own Python package can use eSpeak for other languages: that code is not used
  or shipped here).
- The SHA-256 of every downloaded file is in `web/tools/voices/fetch_voices.mjs` (NV_SOURCES); a file that does
  not match is not used.
- Licence texts: `LICENSE-Apache-2.0.txt` (items 1 to 6), `LICENSE-CMUdict.txt` (item 4), `LICENSE-onnxruntime.txt`
  (item 7). The fetch tool writes them all into `LICENSES.md` in the voices folder, so they ship with the files.
- (round 23) The voices' data files (`nv.json`, `nv-model.onnx`, `nv-voices.bin`, `nv-lexicon.json`) may instead come in
  the optional HD pack (`node web/build.mjs --hd ... --hd-pack-file --hd-pack-voices`), so that a desktop build can
  leave them out (`node desktop/build-app.mjs --voices-in-pack`). A pack that carries them must carry `LICENSES.md`
  with them (the pack's reader refuses it otherwise, `desktop/hdpack.js`), and the build keeps its own `LICENSES.md`
  beside the runtime in either case, so the licence records always ship with whatever is shipped.
