# Getting started

You need a supported [LILYGO board](hardware.md), GNSS and cellular antennas,
a SIM with 2G SMS and packet data service, an Android 8.0 or newer device, and a
host for the backend. Disable the SIM PIN before installing the SIM in the
tracker. Check APN settings and carrier coverage for your deployment area.

## Start the backend

Follow the backend's development or deployment guide to run the API with a
MongoDB replica set. For an actual tracker use an HTTPS address that both the
phone and the SIM's mobile network can reach. Check that the backend's
`/readyz` endpoint succeeds. The app can sign in with email and password.
Google sign-in requires separate OAuth configuration. [Backend repository](https://github.com/matviienkop/spurenleser-backend#readme)

## Prepare the tracker

Install the firmware on a supported board with the [USB installer](https://matviienkop.github.io/spurenleser/install/).
On a clean board, choose first installation with firmware 0.12.0 or later.
The board generates its keys automatically. Configure the owner and mobile
network in Android 0.15.0+ or follow the website’s numbered SMS cards. Send
`UPLOAD NOW`, wait for `GET CLOUD` to show `registered=1`, then retrieve the
ID and code with owner-only `GET CLAIM` and enter them on the website.
For an existing tracker with the `tracker_ota_v1` layout, choose the installer's
update mode to preserve its credentials, settings and journal. Follow the firmware
board setup guide if the installer rejects the partition table. [Firmware repository](https://github.com/matviienkop/spurenleser-firmware#readme)

## Connect Android

1. Install the Android app and select the HTTPS backend address in app settings.
2. Sign in, open Devices and add a nearby tracker. Grant Bluetooth
   access and accept the system pairing prompt. Android 8–11 also requires
   location permission for discovery.
3. Set the owner's international phone number and a 6–8 digit SMS command PIN.
   Enter or confirm the tracker SIM number and configure the carrier APN and
   roaming setting.
4. Wait for the app to read back settings and confirm the device claim with
   the backend. [Android user guide](https://github.com/matviienkop/spurenleser-android-client#readme)

## Verify the first report

Give the tracker an outdoor view of the sky on external power. Confirm that
the device registers on the cellular network, obtains a fix and uploads
a position. Open the device in the app and check its coordinate age and
reported power source. If the device appears but its map is empty, check
the [troubleshooting guide](operations.md). Commissioning and the first
location upload are separate operations.
