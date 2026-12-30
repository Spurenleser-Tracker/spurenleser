# Spurenleser website

The static website has pages in English, Russian, Ukrainian and German. GitHub Pages
serves English at the project URL and the translations at `ru/`, `uk/` and `de/`.

- [English](https://spurenleser-tracker.github.io/spurenleser/)
- [Russian](https://spurenleser-tracker.github.io/spurenleser/ru/)
- [Ukrainian](https://spurenleser-tracker.github.io/spurenleser/uk/)
- [German](https://spurenleser-tracker.github.io/spurenleser/de/)

## Printable enclosures

The [supported boards guide](https://spurenleser-tracker.github.io/spurenleser/setup/boards/)
offers one 3MF and separate STL and STEP archives per board. The build copies the
3MF and packages both halves from [hardware/enclosures](../hardware/enclosures/).
Update all three formats together and keep the fit notes in `guides.py` current.

## Experimental tracker catalog

The [third-party setup guide](https://spurenleser-tracker.github.io/spurenleser/setup/external-trackers/)
lists models from the backend tracker-setup.json catalog. Keep MODELS in
guides.py in sync with that catalog. The site builds without a backend checkout.
When a physical test passes, separate that model from the untested group and
document the firmware version and functions verified.

## USB firmware installer

The installer is available at [install/](https://spurenleser-tracker.github.io/spurenleser/install/),
[ru/install/](https://spurenleser-tracker.github.io/spurenleser/ru/install/),
[uk/install/](https://spurenleser-tracker.github.io/spurenleser/uk/install/) and
[de/install/](https://spurenleser-tracker.github.io/spurenleser/de/install/). It uses
Web Serial in desktop Chrome and Edge. The board guide preselects the matching
firmware. Check the printed revision before choosing the serial port.

| Installer | Flash | Published manifest |
| --- | --- | --- |
| [T-SIM7000G PCB 20200415](https://spurenleser-tracker.github.io/spurenleser/install/?board=tsim) | 16 MiB | [T-SIM7000G](https://spurenleser-tracker.github.io/firmware/manifest.json) |
| [T-Call A7670E V1.0 H700](https://spurenleser-tracker.github.io/spurenleser/install/?board=tcall) | 4 MiB | [T-Call](https://spurenleser-tracker.github.io/firmware/tcall/manifest.json) |

The installer verifies the image headers, embedded release and board identity,
partition table, file sizes and SHA-256 digests before opening a serial port.
Espressif's pinned esptool-js v0.7.1 bundle
performs the flash writes with full-chip erase disabled.

Both modes check the ESP32 and its flash size. Updates require a matching
partition table and write only the initial application and OTA selection.
First installation accepts a blank or matching partition table and also
writes the bootloader and partition table. Both modes leave the NVS and telemetry
partitions out of the flash write list. Firmware 0.12.0+ generates credentials and registers after owner and network
setup. Follow the board setup guide linked on the installer page.

## Web demo

The site serves a read-only build of the web app with synthetic data at
[demo/](https://spurenleser-tracker.github.io/spurenleser/demo/). It makes no API
requests. Rebuild it after web app changes and commit the result:

```sh
npm --prefix web-app run build:pages-demo
```

## Build and preview

Run from the root of the documentation repository with Python 3.10 or newer.

```sh
python3 website/build.py
python3 website/check.py
node --test website/test-installer.mjs
python3 -m http.server 4173 --bind 127.0.0.1 --directory website/public
```

Open [the local preview](http://127.0.0.1:4173/) and check all four languages.
Use images supplied with the website. Keep device identifiers, coordinates,
SMS contents and screenshots from personal devices out of published files.
The site uses no analytics or tracking scripts.

## Publish

Review the preview and the source changes before publishing. The deployment
branch contains the generated files alone. The website check workflow builds
and validates source branch changes. It has read access and leaves deployment
to an explicit publisher run.

```sh
python3 website/publish.py --publish
```

The publisher builds and checks the current source, verifies that `origin`
uses SSH for `Spurenleser-Tracker/spurenleser`, then creates or fast-forwards `gh-pages`.
It skips the push when the generated files already match the branch. Use a GitHub account authorized to push and a commit email
verified on that account. The publishing branch does not require merging the
website source into the default branch.

For the first deployment, push the generated branch, then configure the
repository's Pages publishing source once. Run this command with an
authenticated GitHub CLI account that can administer Pages.

```sh
gh api -X POST repos/Spurenleser-Tracker/spurenleser/pages \
  -f 'build_type=legacy' -f 'source[branch]=gh-pages' -f 'source[path]=/'
```

For later releases, rerun the publisher. Check the Pages build status in
GitHub and open all three public URLs after deployment.
[GitHub Pages publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
