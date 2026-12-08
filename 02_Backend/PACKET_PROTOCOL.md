# MeshGuardian application packet protocol (proposed v1)

The existing database's `packet_format` describes these required fields: `packet_id`, `source_device_id`, `sender_gateway_id`, `packet_type`, `sequence_number`, `timestamp`. This backend validates that contract and additionally expects the main gateway identity to be `G1` if `gateway_id` is included.

## Telemetry

```json
{"packet_id":"W1-000042","source_device_id":"W1","sender_gateway_id":"G2","gateway_id":"G1","packet_type":"TELEMETRY","sequence_number":42,"timestamp":"2026-12-06T10:00:00Z","battery_percent":87,"safety_status":"SAFE","zone_id":"ZONE_A","rssi_dbm":-86,"snr_db":7.5}
```

## Emergency

```json
{"packet_id":"W2-000018","source_device_id":"W2","sender_gateway_id":"G3","gateway_id":"G1","packet_type":"EMERGENCY","sequence_number":18,"timestamp":"2026-12-06T10:01:00Z","battery_percent":79,"safety_status":"HELP","zone_id":"ZONE_B","rssi_dbm":-90,"snr_db":6.2}
```

## Meaning

- `source_device_id`: original wristband ID, not the forwarding gateway.
- `sender_gateway_id`: remote gateway that received the wristband packet (G2 or G3).
- `gateway_id`: main gateway that delivered the packet to the laptop (G1).
- `packet_id`: unique for every transmission attempt accepted by the backend. A retransmission should retain the same ID so the backend can deduplicate it.
- `sequence_number`: increasing counter per wristband; retained for diagnostics and later replay protection.
- `timestamp`: UTC ISO-8601 time. The wristband clock must be set or this field should be clearly documented as gateway receive time instead.
- `zone_id`: last known assigned/estimated zone; it is not GPS.
- `rssi_dbm` and `snr_db`: measurements reported by the receiving LoRa gateway.

This is an application-layer JSON contract over the serial connection. LoRa framing and binary/compact encoding are firmware decisions to finalise after confirming the exact SX1278 module, frequency, spreading factor, bandwidth and coding rate. The JSON text is sent over USB serial by G1, not necessarily over the LoRa air interface as raw JSON.
