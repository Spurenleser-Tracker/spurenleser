# Development and releases

Work in the repository that owns the component. Each has its own build files,
checks and release history.

| Repository | Toolchain and checks |
| --- | --- |
| [Android client](https://github.com/Spurenleser-Tracker/android#readme) | JDK 17, Android SDK 35 and the Gradle wrapper. Run Checkstyle, PMD, the debug build, unit tests and lint. |
| [Backend](https://github.com/Spurenleser-Tracker/backend#readme) | JDK 25, Maven and a MongoDB replica set for integration checks. Run Checkstyle, PMD and tests separately. |
| [Tracker firmware](https://github.com/Spurenleser-Tracker/firmware#readme) | ESP-IDF v6.1.1 and the host C test suite. Build for the matching board and check device-facing changes on hardware. |

This repository holds the system guides. Use component READMEs for
working build and test commands and CI status.

## Changes across components

1. Open implementation issues in the relevant component repositories and
   track related work on the [project board](https://github.com/orgs/Spurenleser-Tracker/projects/1).
2. Link pull requests that change the same API, BLE protocol, settings format
   or OTA identity. Keep both BLE specifications in sync when changing the
   wire protocol.
3. Exercise the affected components together. Check commissioning, a real
   telemetry upload, history and command confirmation when those paths change.
   Record physical checks separately from emulator, host and API tests.
4. Update the component guide that defines the contract. Update the shared
   docs if the change affects system setup, operation or hardware.

## Release coordination

The Android app, backend and firmware have independent versions. For an
interface change, document the supported versions and publish order in the
linked pull requests. Verify that staged updates preserve ownership,
credentials, journal data and confirmed settings.

The firmware has a project version and numeric release tied to the board,
chip, project name and partition layout. Sign exactly the artifact built for
that identity with the approved private key. Use the backend publisher to
check the identity and signature before adding the release to the catalog.
Keep the signing private key outside source control and off the serving host.
See the [firmware release guide](https://github.com/Spurenleser-Tracker/backend/blob/main/firmware/README.md).

Keep credentials and machine-specific settings in the component's private
configuration. Use placeholders in shared docs, issue reports and examples.
