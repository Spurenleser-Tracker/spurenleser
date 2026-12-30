# Spurenleser tracker enclosures

Choose the enclosure for your board. Each 3MF contains both halves in print orientation. Use your own slicer profile and print at 100% scale in millimetres. The STL files contain the same parts individually. Use STEP for CAD edits.

| Board | Print both halves | Individual parts | Fit check |
| --- | --- | --- | --- |
| LILYGO T-SIM7000G, PCB 20200415 | [3MF](t-sim7000g/t-sim7000g.3mf) | [STL and STEP](t-sim7000g/) | Printed and assembled with an 18650 cell |
| LILYGO T-Call A7670E V1.0, H700 | [3MF](t-call-a7670e/t-call-a7670e.3mf) | [STL and STEP](t-call-a7670e/) | V6 checked in CAD. Physical fit still needs testing. |

## T-SIM7000G

Print one shallow half and one deep half. The original build used PETG at a 0.16 mm layer height. The 3MF preserves the part positions and orientations from that build. The STEP files use the original part coordinates.

## T-Call A7670E

Print one tray and one lid. The assembled enclosure measures 121.8 × 36.2 × 24 mm. Use four M2.5 × 14 mm screws with heads up to 5 mm in diameter and 1.8 mm high.

- Print the tray flat. Check that the slicer bridges across the 21 mm antenna channel. Keep supports out of the closed end.
- Before fitting the board, slide the plain end of the 111 × 20 mm cellular antenna into the extension. Keep the feed at the SIM end. Route the cable under the board and around the ESP32 end. Check cable reach before attaching the antenna.
- The GPS antenna mounts on the modem shield. The design allows 10.5 mm from the PCB surface to the top of the antenna, with 1 mm clearance above it.
- Test the USB-C plug and SIM access before fastening the lid. Check the printed pilot holes before tapping them for M2.5 screws.
