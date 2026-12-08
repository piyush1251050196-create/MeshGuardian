# MeshGuardian five-device firmware package

Contains exactly five Arduino sketches:
- W1_Wearable/W1_Wearable.ino — ESP32-C3 wristband W1
- W2_Wearable/W2_Wearable.ino — ESP32-C3 wristband W2
- G1_MainGateway/G1_MainGateway.ino — ESP32-S3 main gateway
- G2_RemoteGateway/G2_RemoteGateway.ino — ESP32 DevKit remote gateway G2
- G3_RemoteGateway/G3_RemoteGateway.ino — ESP32 DevKit remote gateway G3

## Libraries
Install in Arduino IDE:
- LoRa by Sandeep Mistry
- ArduinoJson (v6 or v7)
- Adafruit MPU6050
- Adafruit Unified Sensor

Select the correct ESP32 board target for each sketch:
- W1/W2: ESP32C3 Dev Module (or exact C3 board)
- G1: ESP32S3 Dev Module (or exact S3 board)
- G2/G3: ESP32 Dev Module

## Pin maps used
W1/W2 (from supplied images):
- XL1278: SCK 4, MISO 5, MOSI 6, NSS 7, RST 10, DIO0 3
- MPU6050: SDA 0, SCL 1
- SOS button: GPIO20 to GND (INPUT_PULLUP)
- Active 3.3V buzzer driver control: GPIO21

G2/G3 (from supplied image):
- LoRa: SCK 18, MISO 19, MOSI 23, NSS 5, RST 14, DIO0 26

G1 (from supplied image):
- LoRa: SCK 12, MISO 13, MOSI 11, NSS 10, RST 9, DIO0 14

## Buzzer wiring
For each 3.3V active buzzer, recommended low-side transistor driver:
- GPIO21 -> 1 kΩ resistor -> NPN base (2N2222/BC547)
- 10 kΩ resistor from base to GND
- NPN emitter -> GND
- NPN collector -> buzzer negative
- buzzer positive -> 3.3V
- all grounds common
Verify transistor pinout. GPIO21 must be free on the exact ESP32-C3 board. GPIO20/21 can be UART pins on some C3 variants. If your board uses GPIO21 for USB/UART, choose another free GPIO and change BUZZER_PIN in both wristband sketches. Do not connect a buzzer of unknown current directly to a GPIO.

## Radio and Wi-Fi configuration
All LoRa radios are configured for 433 MHz, SF7, 125 kHz bandwidth, coding rate 4/5, sync word 0x12, CRC enabled. Confirm the XL1278 module is actually the 433 MHz version and use suitable antennas. All nodes must have identical radio settings.

G1 creates a Wi-Fi AP:
- SSID: MeshGuardian-G1
- Password: MGateway123
- TCP server: 192.168.4.1:5001

G2/G3 connect to this AP as Wi-Fi primary backhaul. If Wi-Fi is unavailable, they queue received packets and attempt LoRa fallback. Change the AP password before any real deployment and update it in both remote gateway sketches.

## Backend interface
G1 sends newline-delimited JSON records to USB Serial at 115200 baud. The laptop backend must read the G1 COM port at 115200. Close Arduino Serial Monitor before starting the backend because the serial port is normally exclusive.

The records include packet_id, source_device_id, sender_gateway_id, gateway_id, packet_type, sequence_number, timestamp_ms, safety_status, trigger/emergency fields, RSSI/SNR and MPU6050 readings where present.

For the existing project backend, verify its validator accepts `sender_gateway_id: G1`, `G2`, or `G3`, and accepts `timestamp_ms` / `server_receive_ms` as receive-time fields. The current backend package may require a compatibility update. The five sketches do not install or modify the Python backend.

## Critical limitations — prototype firmware, not field-certified
1. The single LoRa radio at G2/G3 is half-duplex. It cannot receive wristband packets while transmitting a fallback packet to G1.
2. The fallback slots are nominal offsets from each gateway's own boot-time millis counter. They are NOT synchronized to a shared clock. For dependable scheduled fallback, add a G1 beacon/time-sync protocol and test collision behavior. Until then, treat fallback as experimental; Wi-Fi is the intended normal backhaul.
3. G1 deduplicates recent packet IDs in a 64-entry RAM cache only. This cache clears on reboot.
4. Direct LoRa reception by G1 and forwarding by G2/G3 can produce duplicate observations; G1 filters recent duplicates by packet_id.
5. The firmware does not derive true nearest physical gateway from RSSI alone. It reports the receiving gateway and radio metrics. A validated zone/localization algorithm needs calibrated multi-gateway observations and known gateway positions.
6. No battery voltage pin/divider was provided, so battery percentage is not measured.
7. Fall detection is a basic experimental heuristic, not a certified medical/safety detector.
8. No hardware build, compile against your exact board revisions, or over-the-air field test has been performed. Compile and bench-test one device at a time before deployment.
9. The XL1278/SX1278 module frequency must be verified from its actual marking. Do not transmit without a suitable antenna. Follow local radio regulations.

## Recommended upload/test order
1. Upload G1; confirm `G1 READY` and its AP.
2. Upload G2 and G3; confirm they connect to G1 AP.
3. Upload W1, then W2.
4. Verify W1/W2 telemetry reaches G1 USB serial and backend.
5. Test SOS from each wristband.
6. Test each local buzzer and remote buzzer command.
7. Disable G1 Wi-Fi AP or move G2/G3 out of Wi-Fi range only in a controlled bench test to examine LoRa fallback.
8. Do not use this prototype as a life-safety system until reliability, security, power, range, collision, and failover testing is complete.

## Laptop -> G1 remote buzzer command
Send one newline-terminated JSON line to G1 USB serial:
{"kind":"BUZZER_COMMAND","target_device_id":"W1","command_id":1001}
Use W2 or ALL as target. Each new command_id is processed once during a wristband boot session.
