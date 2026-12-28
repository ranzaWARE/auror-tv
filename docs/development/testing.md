# Testing and CI

This runs the checks GitHub runs on a pull request, apart from Home Assistant's and the package build:

```bash
scripts/check-all.sh
```

Commit first: one check reads the committed files. `--quick` leaves out the two slowest.

## Running part of it

| To run | Command |
| :-- | :-- |
| **All the unit tests** | `node test/run-all.js` |
| **Some of them**, by words in their file names | `node test/run-all.js home luna` |
| **Live IPTV pause**, with curl and loopback sockets | `node test/run-all.js home-iptv test-iptv.js iptv-timeshift backup-parts` |
| **Dreambox and OpenWebif reads**, with curl and loopback sockets | `node test/run-all.js iptv-dmm iptv-enigma2` |
| **Tools** screenshot navigation and downloads | `node test/test-screenshots-ui.js` |
| **Audio path**, including TVs that report only the selected output | `node test/test-audio-detection-ui.js` |
| **Metrics Overview** graphs and missing samples | `node test/test-metrics-overview.js` |
| **[Home benchmark](performance.md#measure-from-a-computer) tests, without a TV** | `python3 -B test/test_benchmark_home.py` |
| **The slowest ones, listed** | `node test/run-all.js --times` |
| **The dashboards in a browser** | `node scripts/check-dashboards.js` |
| **One group of those** | `CHECK_JOB=home node scripts/check-dashboards.js` (or `tabs`, `motion`) |
| **As if on a slow computer** | `CPU_SLOWDOWN=4 node scripts/check-dashboards.js` |

The remote view check tests taps between the arrows, the centre OK button and holding a button to repeat it.

The `home` group includes preloading Home and waking it after the screen saver. These checks advance the browser clock to cover several minutes of inactivity.

The dashboard checks cover the Settings panel preview, including the order of visible controls and the highlight when a control has keyboard focus.

The Picture tests cover comparisons with LG’s defaults and the saved levels shown on profile cards. Run `node test/test-picture-reset-ui.js` and `node test/test-saved-pictures.js` to check them separately.

??? note "What some of them need installed"

    The browser checks cover opening Connections and choosing a No Signal screen under Inputs. To install the browser:

    ```bash
    npm install --no-save playwright && npx playwright install chromium
    ```

    The Home Assistant check, with Python 3.13:

    ```bash
    pip install homeassistant
    ./scripts/check-ha-discovery.py
    ```

    The documentation build is in [Contributing](../CONTRIBUTING.md#previewing-documentation-locally).

## What GitHub runs

| Workflow | What it checks | When |
| :-- | :-- | :-- |
| [`checks.yml`](https://github.com/rorygallagher2024/glasshouse/blob/main/.github/workflows/checks.yml) | Code rules, types, translations, the unit tests, the package, and that older versions can update to this one | Every pull request |
| [`dashboards.yml`](https://github.com/rorygallagher2024/glasshouse/blob/main/.github/workflows/dashboards.yml) | Every tab and Glasshouse Home, in a real browser against a pretend TV | When the server or its pages change |
| [`home-assistant.yml`](https://github.com/rorygallagher2024/glasshouse/blob/main/.github/workflows/home-assistant.yml) | Every entity, with Home Assistant's own code | When the server changes, and weekly |
| [`docs.yml`](https://github.com/rorygallagher2024/glasshouse/blob/main/.github/workflows/docs.yml) | This site and its links | When the docs change |

The IPTV test serves a local radio title and checks that repeated reads of the playing station make no further stream requests.

The TV & Radio browser check searches for a different channel and checks that the current programme stays visible above the results. It also filters Settings to Radio and checks that All brings the sources back. In Manage channels it checks that quality filters carry over between TV groups, clear when switching between TV and radio, and that a pending search cannot replace a newly opened group.

The unit tests run on Node 0.10, 0.12, 8, 16, 20 and 24, as TVs come with very different versions.

The browser checks include the [Privacy overview](details/testing.md#privacy-overview) and its shortcuts with voice recognition left on, plus the ad blocker comparison under Advanced.

The Server tab browser check also exercises both states of the optional fullscreen transition on a simulated TV.

The [Remote diagram check](details/testing.md#remote-diagram) checks the handset shapes and generic fallback, changes a mapping and checks the same button in the list.

## Writing a test

* [Contributing](../CONTRIBUTING.md#tests) has the rules, such as waiting for a thing and not a time.
* Tests run on Node 0.10 too, which has no `execSync`, `spawnSync` or `fs.mkdtempSync`.
* A browser check goes in the group it shares state with, or the shortest one.
* [The tests in detail](details/testing.md) says what each one covers. Add yours there.

## A pretend TV on your computer {#local-tv-emulation}

This runs the web dashboard, the TV app and Glasshouse Home without a TV:

```bash
npm run emulate
```

To choose the model and more:

```bash
node scripts/emulate-tv.js --model b8 --home on --open
```

| Option | Choices |
| :-- | :-- |
| `--model` | `c2` (webOS 9.2), `b8` (4.4), `c3` (10.3), `cx` (5.6), `c1` (6.5) |
| `--webos` | Another version, such as `6.5.3` |
| `--home` | `on` or `off` |
| `--port` | `8080` unless you change it |

Switching Glasshouse Home on or off inside it does nothing.

## Measuring Glasshouse Home on a TV

This presses keys on the TV and reports how smoothly Home drew each frame:

```bash
scripts/tv.sh 192.168.1.131 frames scroll
```

| Scenario | What it does |
| :-- | :-- |
| `scroll` | Goes along the Apps row and back |
| `steps` | Moves one tile a second |
| `rows` | Moves down and up between rows |
| `recents` | Opens, scrolls and closes Recent apps |
| `scenarios` | Runs those four in turn |
| `return` | Opens the web browser, then comes back to Home |
| `cold` | Loads Home from nothing |
| `snow` | Times each part of Home's snow |

In the results, `over33` is how many frames took too long, and `worst` is the longest in milliseconds. [Measuring Home in detail](details/testing.md#measuring-glasshouse-home-on-a-tv) explains the rest.

The [Home performance baseline](performance.md) has results to compare with, and the longer benchmarks.

If Home doesn't open, look in `tvweb.log` for `home: wake skipped` or `home: open timeout`.

### IPTV pause on a TV

On webOS 4 and a newer TV, check both pause modes with a supported MPEG-TS
channel and a writable USB stick. Compare the paused picture with the first
picture after Play, including Play during on-demand startup. Check tap and
hold seeks, the position shown in the banner, and the Back and Stop actions.
For **On demand**, verify that the provider sees one connection, a jump to
live keeps the buffer, and ending the recording, confirming a channel change
or closing the player clears it. For **Always**, start another channel from
the dashboard while the first is recording and check that the new recording
survives the old player's exit. With two sound tracks, use **Green** while
paused, rewound and at live inside the recording. Check that the selected
sound plays from the same picture and that a paused switch stays paused.
Verify that both tracks remain in the list and the retained buffer survives
each switch. For **On demand**, check that **Stop** returns to the live relay
with the selected track. For Tvheadend pass, check that Pause starts with the
first track and **Green** offers the choice in the recording.

With teletext and DVB pages, check **Blue** after Pause, rewind, a sound switch
and return to live. On Linux, `node scripts/benchmark-timeshift-subs.js` uses
loopback and curl to report RSS and CPU ticks with the tap off, listing tracks
and forwarding subtitles.

## Releases

AUROR's releases come from [`auror.yml`](https://github.com/ranzaWARE/auror-tv/blob/main/.github/workflows/auror.yml). Each morning it merges Glasshouse's latest release into main; when that merges clean and every check above passes, it pushes main and publishes an AUROR release with the `.ipk` and its manifest attached in the same call, so no release is out without them, which TVs install on their own. Conflicts in AUROR's own README are settled with AUROR's, in the translations key by key, and in `tvweb.js`'s version line with Glasshouse's. When others are left, it opens a pull request from a branch `sync/glasshouse-<tag>` at Glasshouse's tag, to merge it by hand on that branch; a branch of that name already there is left as it is, so a later run does not undo that merge, and a pull request closed unmerged is not opened again. A merge that is clean but fails the checks goes up the same way, from a branch at the merge. A newer Glasshouse release closes an older one's sync pull request and deletes its branch. Before publishing, the tests run again on node 0.10, 0.12 and 8.12, webOS 2's, 4's and 6's, and the release carries the server alone as `auror-server.tar.gz`, which an install without the Homebrew Channel downloads in place of the whole repository. A push to main that changes the server, `hbc/` or `native/` is released the same way; one that changes only the tests or `auror.yml` releases what a failed check had held back, if anything. The checks and the package run code from npm and PyPI, so they have a job of their own with no token that can write to the repository; the merge reaches it, and the job that publishes, as a git bundle. AUROR versions keep Glasshouse's major and minor and count AUROR's builds in the patch from 101 (0.122.101, 0.122.102, then 0.123.101), so they stay valid webOS package versions and never meet a Glasshouse one; [`scripts/auror-release.py`](https://github.com/ranzaWARE/auror-tv/blob/main/scripts/auror-release.py) has the rules. GitHub's own token cannot push a merge that changes a workflow, so the repository needs an `AUROR_TOKEN` secret: a token with Contents, Pull requests and Workflows write access on it. AUROR's fork carries none of Glasshouse's tags, so the entity stability step fetches them from Glasshouse first.

[`scripts/auror-demo.py`](https://github.com/ranzaWARE/auror-tv/blob/main/scripts/auror-demo.py) builds AUROR's demo, the real view with `scripts/auror-demo/api.js` answering for the TV in the browser. `docs-publish.yml` builds it into the site at `/demo/` whenever the view, the demo or the docs change on main. `./scripts/auror-demo.py site/demo` builds it locally; any static server then serves it. The same job writes `site/hbc.json` with [`scripts/auror-hbc-repo.py`](https://github.com/ranzaWARE/auror-tv/blob/main/scripts/auror-hbc-repo.py): AUROR's repository for the Homebrew Channel, one package with the latest release's manifest in it. [`scripts/auror-mimus-music.py`](https://github.com/ranzaWARE/auror-tv/blob/main/scripts/auror-mimus-music.py) draws every Mimus GIF into `server/assets/screensavers/auror`: the AUROR screen saver's music scenes, Mimus with an instrument or a DJ console, a frame a half-beat with the odd frames on the beat, him asleep, him running for Home, and each again in the season's hat. Each lit cell is a square with a dark line round it and the rest is transparent; the saver draws them at 8 px a cell, Home at 4. Run it again after changing a scene or a hat.

Install `ziglang==0.14.1` with pip and run `npm ci` before `python3 scripts/build-ipk.py`. The package build uses `native/tvbuild.py` to cross-compile the static ARM helpers `bin/homerelay` and `bin/cecvolume`. To build either separately, run `python3 native/homerelay/build.py` or `python3 native/cecvolume/build.py`. The output goes to `dist/`.

Terser removes comments
and extra spaces from the package's `server/lib/*.js` and escapes non-ASCII
characters so the TV can keep the source in less memory. The build checks
that the result is ES5. It keeps function names and leaves the version line
in `tvweb.js` intact. To look up a stack trace from a TV, use the source maps
for its version: `server-maps-v<version>.tar.gz` on the release, or
`dist/server-maps/` after building the same revision. They stay off the TV.
To try the same formatting over SSH, run
`GLASSHOUSE_COMPACT=1 server/deploy.sh <tv-ip>` after `npm ci`. A normal
deployment or source update puts the original files back.

Publishing a release runs [`homebrew-channel.yml`](https://github.com/rorygallagher2024/glasshouse/blob/main/.github/workflows/homebrew-channel.yml), which checks
that the tag matches `TVWEB_VERSION`, verifies the release notes have a plain
summary above `## Details`, builds the `.ipk` in a read-only job, and then in a
separate publish job generates GitHub build provenance attestations, attaches
the package, its source maps and the Homebrew Channel manifest to the release,
and records the package's sha256 in the manifest. A release that already has
its manifest, as `auror.yml`'s do, is left as it is. It then runs
`docs-publish.yml` again, so `hbc.json` lists the release just attached.

A release's notes open with a short summary for people using Glasshouse, one
to three plain lines, then a `## Details` heading with the full notes and their
pull requests. The Server tab, the TV app and Home Assistant's update entity
show only the summary, so it leaves out changes to the docs and the code
that people using it would not notice. Releases before 0.91 have no summary,
and show none.
