# Decoders embedded in the game file

These are the official builds of three decoders, taken unchanged from the npm registry
(`registry.npmjs.org`). `web/build.mjs` embeds them in the HTML when a build contains
assets that need them, and the game runs them in a Web Worker (`web/src/assets/codecs.js`).
Nothing is downloaded when the game runs.

| Folder | What | Taken from | File in that package | SHA-256 | Licence |
| --- | --- | --- | --- | --- | --- |
| `basis/` | Basis Universal transcoder (KTX2 / .basis to BC7, BC3, BC1, ASTC, ETC2, RGBA) by Binomial LLC | `three@0.170.0` (tarball SHA-1 `6087f97aab79e9e9312f9c89fcef6808642dfbb7`), which redistributes the build from `github.com/BinomialLLC/basis_universal`, `webgl/transcoder/build` | `examples/jsm/libs/basis/basis_transcoder.js` | `8478b5b6d6b74e7d3082b89f6417321d8d1dc0307f2b30d4484bb11b441696a1` | Apache 2.0 (`basis/LICENSE`, `basis/NOTICE`) |
| | | | `examples/jsm/libs/basis/basis_transcoder.wasm` | `6cf17dc889352c42e9acf8897107978d127005fe3386c36a0e3845e27967630a` | |
| `draco/` | Draco mesh decoder by Google, the build for glTF's `KHR_draco_mesh_compression` | `three@0.170.0` (as above), which redistributes the build from `github.com/google/draco`, branch `gltf_2.0_draco_extension` | `examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js` | `8bb2952d2ba7d67e1414f8df819410cb0434a666be53f671fff75f68843d76f6` | Apache 2.0 (`draco/LICENSE`) |
| | | | `examples/jsm/libs/draco/gltf/draco_decoder.wasm` | `a680d927bed9cb864ddbd63521868891af2bfbe755092761b4837487618df8ac` | |
| `meshopt/` | meshoptimizer decoder (`EXT_meshopt_compression`) by Arseny Kapoulkine | `meshoptimizer@0.22.0` (tarball SHA-1 `1ec36b075543e7d661f5ebc21339ae3dab4bc18c`), the author's own package | `meshopt_decoder.module.js` (the WebAssembly is inside the file) | `784315b6959c85459eab77f51776158cc381d7e7d77b919ff7c4935f088a7c5c` | MIT (`meshopt/LICENSE.md`) |
| `basis/` (round 20) | Basis Universal **encoder** v2_50 (`basis_encoder.js`, `basis_encoder.wasm`) by Binomial LLC, Binomial's build redistributed unmodified; embedded only in the Full and HD editions, for the AI texture enhancer's KTX2 copies (`src/assets/aiupscale`) | `@babylonjs/ktx2encoder@9.37.1`, folder `wasm/` (tarball SHA-1 `bcbba5bbac20ad878cb615eedacf099ff93e22f7`) | `basis_encoder.js` | `d225ce1e7012609bcfbe338351c8778d95eb1c19d404314d513b2b2df94a6ffb` | Apache 2.0 (`basis/LICENSE`, `basis/NOTICE`); its bundled parts' licences in `basis/encoder-licenses/` (Apache 2.0, BSD-3-Clause, MIT) |
| | | | `basis_encoder.wasm` | `48d4e39ccaa1e290a17d00c13b353a728227bb439108d5e6c944fe6ab80552db` | |

`basis/README.three.md` and `draco/README.three.md` are the notes three.js ships beside
the files. The licence text in `basis/LICENSE` and the notice in `basis/NOTICE` are
Binomial's own files (as packaged with the encoder, see below); `draco/LICENSE` is the
Apache License 2.0 text.

## Encoders used when building (not in the game file, not in this repository)

`web/tools/make_ktx2.mjs` downloads the Basis encoder once from the npm registry into
`web/tools/.cache/` and checks it against the checksum written in the tool. No tool in
this repository writes Draco-compressed models yet (the game's models are plain .glb);
the Draco encoder below is listed for whoever adds one:

| What | Package | Licence |
| --- | --- | --- |
| Basis Universal encoder v2_50 (`basis_encoder.js`, `basis_encoder.wasm`), Binomial's build, redistributed unmodified by Microsoft | `@babylonjs/ktx2encoder@9.37.1`, folder `wasm/` (tarball SHA-1 `bcbba5bbac20ad878cb615eedacf099ff93e22f7`) | Apache 2.0 |
| Draco encoder 1.5.7 (`draco_encoder_nodejs.js`, `draco_encoder.wasm`), Google's own package | `draco3d@1.5.7` (tarball SHA-1 `94f9bce293eb8920c159dc91a4ce9124a9e899e0`) | Apache 2.0 |
