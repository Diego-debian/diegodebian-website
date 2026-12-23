# BODY-01A local vendor files

The owner placed both JavaScript files in this directory before BODY-01A-RESUME. The exact upstream download/transfer receipts were not included, so local provenance is owner-supplied and the byte hashes below are the evidence chain for this audit. No request to npm or a CDN was made by the agent.

| File | Detected version | Size | SHA-256 | License / evidence |
|---|---:|---:|---|---|
| `three.min.js` | Three.js r128 (`THREE.REVISION === "128"` at runtime) | 603445 bytes | `9274bbcec8d96168626c732b5d31c775aa8cfb7eaa0599bec0c175908a2c1ce2` | MIT; file header identifies Three.js Authors, Copyright 2010–2021, SPDX MIT |
| `tailwind-3.4.17.js` | Tailwind CSS 3.4.17 (embedded version marker; browser runtime tested) | 407279 bytes | `176e894661aa9cdc9a5cba6c720044cbbf7b8bd80d1c9a142a7c24b1b6c50d15` | MIT upstream package; bundled file includes MIT markers but no standalone full license text |

Tailwind's standard MIT license is recorded here for the supplied 3.4.17 bundle; the version string, runtime behavior and supplied bytes were checked locally, but the download source could not be independently matched to an upstream copy offline.

Copyright (c) 2017 Tailwind Labs, Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## GLTFLoader (BODY-EVOLUTION-01, 2026-12-17)

`GLTFLoader-r128.js`: copia sin cambios de `examples/js/loaders/GLTFLoader.js` de Three.js r128, descargada de `https://cdn.jsdelivr.net/npm/three@0.128.0/`. Licencia MIT, Copyright 2010–2021 Three.js Authors. SHA-256 `5c15967ba830918a9caea6338712c994c354bccd4edc4569bde411c3ec06a3e6`. La aplicación la sirve localmente.

## Droid Sans Bold (`droid-sans-bold.typeface.js`)

Copyright © 2006 Google Corporation. Licencia Apache 2.0. Obtenida de `three@0.128.0/examples/fonts/droid/droid_sans_bold.typeface.json` y envuelta como script.

## Droid Sans, Droid Sans Mono y Droid Serif Bold (`droid-fonts.typeface.js`, TEXT-FIX-01, 2026-12-17)

Copyright © 2006 Google Corporation. Licencia Apache 2.0. Obtenidas de `three@0.128.0/examples/fonts/droid/` (`droid_sans_regular`, `droid_sans_mono_regular`, `droid_serif_bold`), reducidas a caracteres latinos (hasta U+024F) y envueltas como script. La aplicación las sirve localmente.
