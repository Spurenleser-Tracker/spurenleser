# Hardware

The supported board is LILYGO T-SIM7000G PCB 20200415 with an
ESP32-WROVER-E, SIM7000G modem and 16 MiB flash. Check the revision and flash
size before installing firmware. Other revisions can use different wiring
or power circuits.

| Function | Connection |
| --- | --- |
| Modem UART1 | ESP32 TX GPIO27, RX GPIO26 |
| Modem control | DTR GPIO25, PWRKEY GPIO4 |
| GNSS antenna enable | SIM7000G GPIO48 |
| microSD over SPI | CS GPIO13, CLK GPIO14, MOSI GPIO15, MISO GPIO2 |
| Battery sense | GPIO35, ADC1 channel 7 |
| USB console | UART0, 115200 baud |

Fit both antennas before field testing. The firmware uses GSM/2G for SMS and
PPP. Check that the selected carrier supports both on the SIM and in the area
where the tracker will operate.

The tracker prefers FAT microSD and falls back to a reserved 2 MiB flash
journal when the card is absent or fails. The firmware leaves card formatting
to the operator. When the ring fills, the oldest sector is overwritten,
including events still waiting for upload. GPIO2 also participates in the
ESP32 boot process. Remove the microSD card if it prevents USB downloader
entry. See the [firmware board setup guide](https://github.com/matviienkop/spurenleser-firmware#readme).

## Battery and external power

On PCB 20200415, the GPIO35 divider connects to VVBAT downstream of the
Q7 switch controlled by USB VBUS. When USB disconnects that branch from the
cell, charge can appear unknown. Firmware infers external power from two
successful low ADC readings below 1000 mV. An ADC error leaves the power
source unknown. Battery-only measurements use an approximate voltage curve.
Compare the reading with a multimeter before relying on it in the field.

## Tracking schedule

Firmware 0.13.0 sets the target timing from power, approximate charge and
GNSS motion. The intervals are device settings, applied from timing profiles in
the web app or with `SET`; see `docs/runtime.md` in the firmware repository.
On battery the tracker sleeps between fixes even while moving. The defaults:

| Power and motion state | Position interval | Upload | Deep sleep |
| --- | --- | --- | --- |
| External power, moving | 10 seconds, plus a point at each turn | Every 10 minutes | No |
| External power, stationary or unknown motion | 30 seconds | Every 10 minutes | No |
| Battery at least 50% | 300 seconds | After every 4th fix (20 minutes) | Between fixes |
| Battery below 50%, or unknown power or charge | 900 seconds | After every 4th fix (1 hour) | Between fixes |

Cellular exchange, SMS processing, OTA and GNSS acquisition can delay work.
Movement is inferred from GNSS fixes. The firmware does not configure an
accelerometer wake source, so a trip that starts during deep sleep may first
appear at the next timer wake. Connecting USB while asleep takes effect at
the next wake or reset.

## Board references

- [LILYGO board repository](https://github.com/Xinyuan-LilyGO/LilyGO-T-SIM7000G)
- [PCB 20200415 schematic](https://github.com/Xinyuan-LilyGO/LilyGO-T-SIM7000G/blob/master/schematic/SIM7000G_20200415.pdf)
- [ESP32-WROVER-E datasheet](https://www.espressif.com/sites/default/files/documentation/esp32-wrover-e_esp32-wrover-ie_datasheet_en.pdf)
