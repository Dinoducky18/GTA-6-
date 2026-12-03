# AI texture enhancement: the network's weights

`sr2x-tex.srw` is the small super-resolution network the game runs to make its photographed surfaces 2x sharper on the
player's computer (`web/src/assets/aiupscale/`, round 20 "NPU"; see `REPORT-sbs-r20-npu.md`).

| Item | Value |
| --- | --- |
| Architecture | SRVGGNetCompact (Real-ESRGAN's compact network): conv 3x3 3->64, PReLU, 32 x (conv 3x3 64->64, PReLU), conv 3x3 64->12, pixel shuffle 2, plus the input repeated 2x2. About 1.19 million weights |
| Starting weights | `realesr-general-wdn-x4v3.pth` from Real-ESRGAN release v0.2.5.0, https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesr-general-wdn-x4v3.pth (SHA-256 `1641f8c4464b9f097c9fdda5589273713f67cf59f3d909e0bd688f0cee269dca`) |
| Licence of the starting weights and code | BSD 3-Clause, Copyright (c) 2021 Xintao Wang (`LICENSE-Real-ESRGAN.txt`) |
| Changes | The 4x head folded to an exact 2x head (the 16 sub-pixels of each colour averaged in 2x2 groups: the same as running 4x and box-filtering down), then fine-tuned for 2x on CC0 surface photographs (Poly Haven and ambientCG, the texture sets of the game; the 8 sets used for the quality figures were held out) with `web/tools/aiupscale/finetune.py`, stored as float16 by `web/tools/aiupscale/makeweights.py` |
| Training data licence | CC0 1.0 (public domain), listed in `web/assets/MANIFEST-HD.json` |
| Format | `SRW1`, u32 length, JSON (layers, licence, source), padding, float16 data; ends with a 16 px test picture and its expected output so the game can check each engine before using it |
