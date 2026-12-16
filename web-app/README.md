# Spurenleser web

A React and TypeScript SPA for the existing Spurenleser API. The map is the main
workspace, following the Android application's model: select a tracker, inspect
its last position, open a journey, and use device actions without leaving the map.
PaNasMs Home provides the visual direction: Manrope, warm yellow accents, rounded
floating panels and light/dark solid or translucent themes. English, Russian,
Ukrainian and German are available at sign-in and in Profile.

## Run locally

Requires Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:15173. Vite proxies `/v1` to
`http://127.0.0.1:18088`, the existing backend's development port. Set
`API_PROXY_TARGET` in `.env.local` if the backend runs elsewhere. The browser only
uses the same-origin API; no CORS relaxation or device credentials are needed.
Do not put secrets in Vite environment variables. An unavailable backend produces
an explicit error. Demo mode is a separate, read-only view with synthetic data;
it is never substituted for a failed real request.

## Features

- Google ID-token sign-in, email/password login and registration, session expiry,
  explicit server logout and password changes.
- Paginated device list, one-time-code claim, rename and confirmed deletion.
- Open the tracker selector on the map and choose Add tracker. An empty
  account shows the same action on the map. Send each command from your phone
  and enter the reply in the wizard. Reply parsing runs in the browser.
  Spurenleser uses the ID and one-time code returned by GET CLAIM. Third-party
  models use IMEI enrollment and the assigned TCP destination. The wizard reads
  setup_steps from the backend and verifies the returned address, port and mode.
  Closing the wizard clears its local progress. Clipboard contents may persist.
- Last position, speed, battery/source and timestamp; unknown readings remain
  unknown. Old coordinates are labelled as last known rather than live tracking.
- Date/time range history with last-24-hours, last-2-days and last-week presets,
  a 31-day limit, URL restoration, automatic loading of all history pages, route polyline and
  playback through recorded points. The API groups stops within 30 m of the first visit under
  a parking marker. Select the marker to find its visits in the history panel,
  then choose a visit to move playback to that point.
- Read commands, confirmed settings and queued APN/Bluetooth/roaming changes.
  Pending commands are not presented as applied settings.
- Received SMS pagination and device diagnostics. SMS text is rendered as text.
- URL-restored device, panel and date, plus responsive side panels/bottom sheets.

Bluetooth provisioning remains in Android. The web client uses the one-time
claim code. The frontend shares the existing API and account database.

## Google sign-in

The SPA uses Google Identity Services' official button and the same API as Android:

1. `POST /v1/auth/google/challenge` returns the Web client ID, nonce and expiry.
2. The browser passes that nonce to Google Identity Services.
3. The Google `credential` is sent as `id_token`, together with the original nonce,
   to `POST /v1/auth/google`.
4. The returned Spurenleser session is stored in this tab's `sessionStorage`.
   Google credentials are not persisted, placed in URLs or logged.

The existing backend `GOOGLE_CLIENT_ID` must be a **Web application** OAuth client.
In Google Cloud, add the exact SPA origin under its **Authorized JavaScript
origins**, including the port for development, e.g. `http://localhost:15173`.
Use an accepted localhost origin for development and HTTPS for deployment.
Open the SPA at the same origin that you configured. The popup/callback flow
has no custom redirect endpoint and needs no Google client secret in the SPA.
The backend keeps responsibility for signature, audience, issuer and nonce checks.
If Google is blocked, unavailable or unconfigured, email sign-in remains available.
The nonce refreshes before expiry; old callbacks are discarded.

Official reference: https://developers.google.com/identity/gsi/web/reference/js-reference

## Build and serve

```sh
npm run build
```

The homelab serves https://tracker.pmat.pp.ua from a separate nginx container in
CT106. Caddy in CT103 sends `/v1`, `/v1/*`, `/healthz` and `/readyz` directly to the
existing API on port 18088, retaining its trusted client-IP handling. Other paths
go to the SPA on port 18888. MongoDB remains private. The Compose service and
Caddy routes are in `../backend/deploy/compose.homelab.yaml` and `tracker.caddy`.
The nginx image serves only static files; API routing belongs to Caddy.
Google popup compatibility uses `Cross-Origin-Opener-Policy: same-origin-allow-popups`.
Do not cache API responses. Sessions and map positions must not enter access logs.

The Leaflet map uses standard OpenStreetMap raster tiles with visible attribution.
Tile requests disclose the visible map area to that provider. Before a high-traffic
rollout, choose an appropriate tile service and follow its usage policy; this
client does not bulk-download or prefetch maps. Basemap availability is independent
of device data. No offline basemap or routing/geocoding service is implied.

## Validation

```sh
npm test
npm run build
# With the dev server running:
npm run test:e2e
```

Browser tests default to `/opt/google/chrome/chrome`; override `CHROME_PATH` if
needed. They use synthetic API and Google SDK responses and never send commands
to a real tracker. They cover Google nonce exchange, protected-session expiry,
history and URL restoration, command feedback, failed edits, missing telemetry,
localization and viewport widths 320, 390, 768, 1024 and 1440.

Live Google account login, the deployed reverse proxy, real account/device writes,
optical device behavior, a screen reader and full WCAG conformance require separate
validation. UI inspiration is not a claim of full PaNasMs conformance: the tracker
uses a map instead of the NAS desktop, adapts section navigation to map panels,
and keeps a map-focused mobile toolbar. The copied token stylesheet retains its
source attribution; see NOTICE and PANASMS-LICENSE.


## Shared catalog and connectivity

The mobile data section loads `/v1/operators`, with country/operator selectors and
editable APN credentials. Generated SMS lines contain the selected values;
blank username/password generate explicit clears. Roaming stays independent,
defaults on for new devices and is unaffected by switching operator. Existing
trackers should use their saved roaming choice. If the catalog is unavailable,
manual entry and retry remain available; no bundled operator list is used.

The tracker list and map summary show backend connectivity and last contact.
Offline takes precedence over stale movement labels. The API uses three missed
upload intervals (one hour if unknown), not GPS point age. No-contact devices
and failed API requests remain distinct from known offline devices.

## New board setup and the local USB installer

Firmware 0.12.0+ generates its own credentials and registers over mobile data.
The SMS wizard groups SET parameters into 160-unit GSM messages and keeps each
read/upload command in a separate numbered card. GET CLAIM is owner-only and
provides the ID and one-time code after registration. Legacy prepared boards
continue to use their existing code or Android Bluetooth onboarding.

To include the tested local USB build in the homelab web image:

```sh
python3 tracker-firmware/tools/package_firmware.py --output /tmp/tracker-usb-bundle
python3 website/build.py --app-installer /tmp/tracker-usb-bundle
docker build --build-arg VITE_USB_INSTALLER_URL=/setup/install/ -t tracker-web:local web-app
```

Run these commands from the workspace root with a built firmware checkout.
The generated `web-app/public/setup/` directory is ignored by Git and must be
empty before generating a new bundle. It contains public images only. The
installer verifies image hashes, board type, flash size and the existing layout
before updating; it does not erase NVS. Without this build argument, the app
links to the existing GitHub Pages installer.


## Live map

The signed-in dashboard connects to `/v1/live` and refreshes active REST queries
when the server reports a change. It reconnects after network loss and fetches
current state on every connection. Position and battery polling remains a
fallback when the socket is unavailable. Device presence still refreshes every
30 seconds because an offline state can change without an upload.

Each tracker keeps one line from its previous distinct position to its current
position. The next movement replaces that line. Repeated and older events do
not move the marker backwards. The trail is local to the open dashboard and
starts after its first observed movement. History displays its own route.

### Optional Google Maps

Set VITE_GOOGLE_MAPS_KEY in the ignored web-app/.env.local for a local Vite
build. For Docker, export the variable and pass --build-arg VITE_GOOGLE_MAPS_KEY.
The browser receives this key. Restrict it to Maps JavaScript API and the
website origin. Keep Android credentials separate. The profile preference
is saved per account in browser storage. Google Maps loads only when selected.
Without a key, OpenStreetMap remains available.
