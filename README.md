# Spurenleser

[Project website](https://spurenleser-tracker.github.io/spurenleser/) · [Русский](https://spurenleser-tracker.github.io/spurenleser/ru/) · [Українська](https://spurenleser-tracker.github.io/spurenleser/uk/) · [Deutsch](https://spurenleser-tracker.github.io/spurenleser/de/)

Spurenleser is a self-hosted GPS tracking system. A LILYGO tracker records its
position and sends events over cellular HTTPS. The Android app shows the latest
reported location and route history, commissions trackers over Bluetooth, and
manages settings. The backend stores accounts, telemetry, received SMS and
confirmed device settings.

## Documentation

| Guide | What it covers |
| --- | --- |
| [Website maintenance](website/README.md) | Build, preview and publish the English, Russian, Ukrainian and German project pages |
| [Getting started](docs/getting-started.md) | Set up the backend, provision a tracker, connect Android and verify the first upload |
| [Architecture](docs/architecture.md) | Component boundaries, ownership, telemetry, commands and configuration |
| [Hardware](docs/hardware.md) | Supported board, pin assignments, storage, battery sensing and tracking schedule |
| [Printable enclosures](hardware/enclosures/) | 3MF, STL and STEP files for the T-SIM7000G and T-Call A7670E |
| [Operations and troubleshooting](docs/operations.md) | Diagnose missing data, Bluetooth failures and pending commands, and handle updates and backups |
| [Development and releases](docs/development.md) | Component toolchains, contract changes, checks and release coordination |

## Component repositories

| Repository | Purpose |
| --- | --- |
| [Android client](https://github.com/Spurenleser-Tracker/android) | App build, user guide, account access, maps and Bluetooth onboarding |
| [Backend](https://github.com/Spurenleser-Tracker/backend) | Spring Boot API, MongoDB, deployment and firmware publication |
| [Tracker firmware](https://github.com/Spurenleser-Tracker/firmware) | ESP-IDF firmware for PCB 20200415, USB provisioning, commands and signed OTA |
| [Issues](https://github.com/Spurenleser-Tracker/spurenleser/issues) | Report documentation and hardware issues |

This repository contains the shared guides. The original board-diagnostics
sources are available in its Git history. No project-wide open-source license
has been selected. Third-party files retain their license notices.
