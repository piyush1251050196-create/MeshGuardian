MESHG UARDIAN FIVE-DEVICE ARDUINO SOURCE

Sketches:
- W1_Wearable/W1_Wearable.ino
- W2_Wearable/W2_Wearable.ino
- G1_MainGateway/G1_MainGateway.ino
- G2_RemoteGateway/G2_RemoteGateway.ino
- G3_RemoteGateway/G3_RemoteGateway.ino

The sketches are source code. They have not been compiled or tested against the physical boards in this package build.

Before upload:
1. Confirm the exact ESP32 board variant and selected Arduino board package.
2. Install the required LoRa, ArduinoJson and board libraries referenced by the sketches.
3. Verify the SX1278/XL1278 frequency marking and local radio rules. The current source uses RF_HZ=433E6 / 433 MHz. Do not upload/transmit until this matches the actual modules and legal band.
4. Verify every SPI/I2C/GPIO pin against the actual board revision and connected modules.
5. Use a suitable transistor/driver for the active buzzer; do not exceed ESP32 GPIO current limits.
6. Bench-test one wristband with one gateway before testing all five devices.

Known integration limitation:
The current sketches contain wristband command reception/ACK logic, but the complete dashboard -> backend -> G1 -> selected G2/G3 -> wristband -> ACK -> dashboard path is not fully implemented. The remote gateway downlink/ACK relay and backend serial command writer remain integration work.
