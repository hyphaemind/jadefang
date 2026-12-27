# Jadefang 0.6.0 | Build and verification

The public page is a recorded game with virtual gold. The Engine client is a different build. A local SDK or browser pass is not Studio approval. No real session is required for any test here.

## Frontend

From the repository root, use Python 3.12 and Node 22 or later. `build.py` uses the standard library and reads the checked-in fixtures and verification report. The demo requires a browser with native dialogs, Web Audio and gzip `DecompressionStream` support.

```sh
npm ci --ignore-scripts
python build.py
python check_packages.py
npm test
node deck-stats.cjs
npx playwright-core install chromium
npm run test:browser
```

Alternatively, set `EDGE` to an absolute Chrome or Edge executable path instead of installing Chromium. Tests exercise the actual HTML, not a second copy of the player.

| File | Use |
| --- | --- |
| `index.html` | Self-contained recorded demo. Open directly or serve from GitHub Pages. No wallet code. |
| `dist/engine/index.html` | Static Engine client. No local rounds, wallet simulation or offline fallback. Without a launch it reports an invalid link. |
| `docs/math-0.6.0.json` | Full weighted table, independent model, recording subset, SDK checks and file hashes. |
| [`docs/ASSETS.md`](ASSETS.md) | Origin record of every visual asset and what the legal review still needs. |
| [`docs/MATH-0.7.0.md`](MATH-0.7.0.md) | Unreleased study of higher maximums. Not used by any build. |
| `operator/` | [Operator images and reproduction notes](MEDIA.md). |

`test-hd.cjs` exercises live control hit targets, the cell bitmap layers, reduced motion, strip trails and the first fire canvas on a high-density viewport. The `responsive-design` and `motion` guides from Modern Web Guidance informed the dock breakpoints and the use of transform and opacity for moving layers. The SVG backgrounds and symbols also work without the bitmap animation cache.

Tap the play amount to open the level grid, or use the adjacent arrows to move one level at a time. Neither action starts a round. Escape cancels the picker. Where enabled, the Space shortcut starts a round only on Spin or the page background. Focused controls keep their own keyboard actions. The previous result and receipt retain the original cost. Amount controls are locked during playback and absent from read-only replay. The return, maximum and demo notice are on page five of Game rules, not on the entrance screen.

The default demo samples with replacement from 4,096 recordings using its own calibrated weights. Both the RTP and maximum in the help panel describe the loaded build. The public subset reaches **117.8×**, not the full table's **1,164.2×**. Its vault records contain only 6× and 15× gifts. Reloading resets the virtual balance. Add `?hunt=2` (zero), `?hunt=8` (0.9×), `?hunt=65` (24× single spin), `?hunt=66` (line and fire), `?hunt=46` (free spins), `?hunt=930` (vault) or `?hunt=2774` (demo peak) to force the first recording only. This is not server replay.

Tap **Win** after a round to see its original play amount, total and signed net. The opening spin, free spins and vault gift are separate contributions to that total. Select a spin number to inspect its recorded board and awards. Arrow keys turn pages; Escape closes the journal. Changing the next play amount never changes a past receipt.

## Public math reproduction

No private template, credentials, Node process or Studio connection is needed. These commands use a fresh SDK directory outside the repository and a new output directory. The generator verifies the exact commit and refuses tracked changes under `src` or `utils` in that checkout.

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements-math.txt
export MATH_SDK_DIR="$PWD/../jadefang-math-sdk"
git init "$MATH_SDK_DIR"
git -C "$MATH_SDK_DIR" fetch --depth=1 https://github.com/engineio/math-sdk.git 141b4e89065ac4400769709a919259a923430c4d
git -C "$MATH_SDK_DIR" checkout --detach FETCH_HEAD
python -m unittest discover -s games/giltmaw/tests
python games/giltmaw/math/stage_fixtures.py --check
python games/giltmaw/math/stage_fixtures.py --package ../jadefang-books --workers 4
python games/giltmaw/math/verify.py ../jadefang-books > ../verification.json
python -c "import json; a=json.load(open('../verification.json')); b=json.load(open('docs/math-0.6.0.json')); assert a['artifact']['hashes']==b['artifact']['hashes']; print(a['sdk'])"
```

On Windows use `py -3.12` and activate `.venv/Scripts/activate` in Git Bash. Do not run the SDK checks with `-O`. `stage_fixtures.py` without options regenerates the demo and rule metadata. Run `audit.py <directory>` for the independent, streaming board, event, payout and weight check alone. `verify.py` includes this check, the natural expectation, prefix hash, and official SDK format, risk and submission checks. The raw table is not the distribution served by Engine. See the [design specification](../games/giltmaw/design/DESIGN_SPEC.md) for the distinction.

## Acceptance

- `test.cjs` reconciles each award and the end of all 4,096 demo recordings. `test-demo.cjs` checks both edges of every weighted interval and a single debit/credit cycle.
- `test-rgs.cjs` checks the [wallet and replay adapter](RGS.md). `test-engine.cjs` intercepts every network request, including an interrupted free-spin feature, resume, two viewings of one replay and a full-table maximum outside the demo.
- `test-browser.cjs` measures 17 emulated viewports, plus a 400 × 225 social round with fallback fonts. It checks label overflow and keeps the digits of each amount on one line. `test-motion.cjs` rotates the viewport during a hunt, checks the sound graph and mute persistence, and switches to reduced motion in flight. No test initiates a transaction on a remote wallet.
- `test-motion.cjs` also checks the ambience states, silence when muted or hidden, and that a tap shortens the reels without changing the result.
- `test-endurance.cjs` is a manual run, not part of CI. It plays 50 rounds under 4× CPU throttling and fails on leaked nodes, overlays, voices or more than 6 MB of heap growth. `ROUNDS` and `CPU` change the load. Frame times are printed, not asserted, because they depend on the host.
- `test-journal.cjs` checks recorded boards, winning cells, jump targets, navigation and signed totals. `test-crest.cjs` checks the free-spin announcement, awards, locked controls and absence of celebration on net losses or break-even.
- `check_packages.py` compares the three ZIPs to `SHA256SUMS`, then checks each member against the freshly built Engine client, math report or operator art. Run it after building. A valid checksum alone does not rule out a stale client.
- `motion`: the crest uses the presentation clock, respects the OS motion setting and releases the overlay on interruption. Its amount is the same gross total as **Win**, not a second credit.
- `css-layout`: the compact dock uses its own grid proportions so wider labels fit without moving the reels.
- `dialog` and `responsive-design` guide choices: native modal focus and Escape handling, buttons kept reachable in compact layouts, and multi-page information rather than scrolling the game frame.
- `.github/workflows/verify.yml` rebuilds the clients and full package without publishing. The public demo is still served from `main` at the repository root.

Not established by this suite: Studio behavior, real-device audio or touch, player comprehension, asset clearance or legal approval. The archived art and legacy boards are excluded from both builds.