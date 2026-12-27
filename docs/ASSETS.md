# Asset origin record

Status: **LEGAL_REVIEW_PENDING**. This page lists what the repository can prove and what the rights holder still has to supply. It grants no license and clears nothing.

## Files in the builds

| File | Content | First commit | Evidence in the repository |
| --- | --- | --- | --- |
| `art/S.svg`, `art/C.svg`, `art/E.svg`, `art/T.svg`, `art/K.svg`, `art/O.svg` | Blades, crown, emerald, torch, key and orb. 256-unit view boxes, not 256 px textures. | cinderwake | New layered SVG paths, gradients and highlights written with AI coding assistants. Prior game symbols used for silhouette and color reference, not embedded or enlarged. |
| `art/citadel.svg`, `art/spire.svg` | Eclipsed city, horizontal and portrait | cinderwake | Original SVG geometry, reusable architectural forms, mist, torches and foreground rocks, authored with AI coding assistants and Python. |
| `art/jadefang.svg` | Dragon and rig | `311f6fc` | Existing vector revised in cinderwake with SVG paths and moving groups for the eye, throat, horns, sail, smoke and idle flame. |
| `art/wordmark.svg` | Jadefang title, outlined | `311f6fc` | Vector outlines; typeface not recorded |
| `art/caldera.svg`, `art/crucible.svg` | Ember Vault, horizontal and portrait | cinderwake | Two hot variants of the city compositions. Replaces the former `2f7acf5` caldera. |
| `art/crest.svg` | Award crest | `2052e99` | Editable vector |
| `art/reliquary.svg` | Reliquary, chest, coin, flame and orb ring | `9d06603` | Editable vector, no embedded or traced image |
| `art/wing.svg` | Wing for the vault transition | `9d06603` | Editable vector, no embedded or traced image |
| `src/sound.js` | All effects and ambience | `494b7d4` | Web Audio synthesis; cinderwake adds filtered noise, stereo motion, a generated room response and layered impacts. No recorded samples |

Text uses fonts installed on the device (`Georgia`, `Segoe UI`, `Arial`). No font file is distributed. `operator/` images derive from the files above; see [MEDIA.md](MEDIA.md). `art/archive/` is excluded from every build.

`src/relics.js` decodes the embedded symbol paths and builds local Canvas 2D layers, stills and vertical trails. The other presentation tools are CSS, SVG and the existing Canvas 2D renderer. `operator/rasterize.cjs` uses Chromium via Playwright; `operator/render.py` uses Pillow and NumPy. No external art or audio was downloaded for this pass.

The old `art/archive/{S,C,E,T,K,O,hall}.webp` files came from `311f6fc`. No metadata establishes their origin. Neither client nor the new operator package reads those files. The new vectors do not settle rights to the underlying designs.

## Needed before clearance

For each file or group, the rights holder must attach:

1. Author, and contract or assignment if the author is not Hyphaemind.
2. Tool used, including any image generator with its plan and terms on the creation date.
3. Source file or working layers where they exist.
4. Typeface name and license for the wordmark.
5. A similarity search for the dragon, the symbols and the name **Jadefang**, with its date.

Priority: the wordmark typeface, the underlying character and symbol designs, and the rights record for the archived references.