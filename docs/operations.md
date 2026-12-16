# Operations and troubleshooting

## Find the point of failure

| Symptom | Check |
| --- | --- |
| Tracker appears in Devices but the map has no point | Move the GNSS antenna into open sky. Check the USB console for a fresh fix and GSM registration. After a cold boot, the tracker needs GNSS time before HTTPS can start. |
| Last coordinate is old | Check the fix age, the latest device diagnostics, and the [tracking schedule](hardware.md#tracking-schedule). Sleep and upload backoff can delay the next report. |
| App cannot connect to the backend | Check its configured HTTPS URL, certificate, `/readyz` endpoint and session. The tracker uses its own server address. |
| Tracker has a fix but events do not arrive | Check SIM packet data, APN, roaming, device provisioning and backend claim. Review the upload status and queue estimate in diagnostics. |
| Tracker is missing from Bluetooth discovery | Confirm BLE is enabled and the tracker is awake. Reset opens a setup window when BLE is enabled. Check Android Bluetooth permissions. The owner can use `BT ON` by SMS if the SIM is reachable. |
| Bluetooth pairing succeeds but settings are unavailable | Check that the app holds the tracker application key. If needed, use the owner recovery process in the Android guide. |
| A remote command stays queued | Wait for the next successful exchange. Check cellular connectivity and backoff. Read settings back after an ambiguous response before repeating the command. |
| Battery percentage disappears on USB | The [board's sensing circuit](hardware.md#battery-and-external-power) can make charge unavailable on external power. Check voltage while running on battery. |

Use the [Android user and testing guides](https://github.com/Spurenleser-Tracker/android#readme)
for screen behavior and the [firmware commands and runtime guides](https://github.com/Spurenleser-Tracker/firmware#readme)
for console and modem diagnostics.

## Updates and recovery

For ordinary tracker updates, publish a compatible signed release through the
backend's firmware publisher. Firmware 0.9.0 verifies the signature, image
digest, release number and board compatibility. OTA requires external power
or an estimated battery charge strictly above 70%. The tracker writes the
inactive slot and confirms the new application after startup. Bootloader
rollback handles startup failure.

Boards running older firmware that does not verify signatures need the trusted
USB bootstrap described in the firmware OTA guide. Preserve the device's NVS,
journal and partition layout and verify the active application after reboot.
For backend deployment or rollback, follow the backend operations guide and
check readiness and an authenticated history request afterward.
[Backend deployment and publisher guides](https://github.com/Spurenleser-Tracker/backend#readme)
· [Firmware OTA guide](https://github.com/Spurenleser-Tracker/firmware#readme)

## Data and credentials

Keep database backups, device provisioning JSON, flash backups, signing
keys and private deployment settings out of Git. Telemetry and console logs
can contain phone numbers, coordinates and SMS data. The device's signed
update check protects the updater. Physical access to the board can expose
unencrypted flash because this prototype uses neither hardware secure boot
nor flash encryption.

Back up the database, deployment secrets and firmware artifacts according to
the [backend deployment guide](https://github.com/Spurenleser-Tracker/backend#readme).
A single MongoDB replica-set member supports transactions. Recovery from
disk or host failure depends on a separate backup. Removing a device from
the app revokes its cloud credential and deletes its server history. Use the
backend provisioning workflow to add it back with fresh credentials.
