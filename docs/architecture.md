# Architecture

The Android app signs into the Spring Boot API with a user session. Each
tracker uses its own device token to upload telemetry, fetch commands and
check for compatible firmware. MongoDB stores account data and telemetry.
A user can own multiple trackers. Each tracker has one owner.

```mermaid
flowchart LR
    A[Android app] -->|User session over HTTPS| B[Spring Boot API]
    A -->|Authenticated Bluetooth| T[ESP32 tracker]
    T -->|Device token over cellular HTTPS| B
    B --> M[(MongoDB replica set)]
    T --> J[(Local event journal)]
```

## Claim and ownership

A newly provisioned board has a unique device token and a derived claim key
stored in factory NVS. During Bluetooth setup, the app requests a short-lived
challenge from the backend. The board proves it holds the claim key, and the
app submits that proof to bind the device to the current account. A Bluetooth
bond alone cannot establish ownership. After local commissioning, BLE
commands and replies use a separate application key.

The backend account and the tracker owner phone number serve different
purposes. The account controls cloud access. The phone number controls
local SMS authorization. Removing the device through the backend revokes
its cloud credential and purges the associated server data, including
telemetry, SMS, pending commands and settings. Adding that board again
requires fresh provisioning.

## Telemetry and commands

The firmware journals GNSS fixes, battery reports, non-command SMS fragments,
settings and diagnostics. Each event has a device, boot and sequence
identity. The API acknowledges accepted identities, and the device only
advances its stored upload cursor after acknowledgement. Replays use the same
identities. The app reads history from the backend and shows the age of the
last reported fix.

Owners queue remote commands through the API. The tracker polls the queue
during a successful cellular exchange, checks the command against the
firmware's allowed operations, and stores the result before sending it back.
An interrupted execution reports an uncertain outcome. Read settings back
before repeating a sensitive change.

## Configuration boundaries

The app and tracker have separate backend addresses. Changing the app's
address only redirects the app. Tracker network settings take effect on the
board after an authorized write.

The app distinguishes unsaved edits, queued commands, and confirmed settings.
Firmware 0.9.0 saves a settings snapshot with each applied configuration
revision. The backend can confirm settings from either a command response or
an assembled telemetry snapshot. Presence flags indicate whether secrets
are set. Snapshots exclude PIN values, BLE keys and APN passwords.

For interfaces and request formats see the [backend documentation](https://github.com/Spurenleser-Tracker/backend#readme)
and the [firmware BLE protocol](https://github.com/Spurenleser-Tracker/firmware/blob/main/docs/ble-protocol.md).
