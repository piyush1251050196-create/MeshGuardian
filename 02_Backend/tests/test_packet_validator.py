import sys, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from processors.packet_validator import validate_packet

class PacketValidationTests(unittest.TestCase):
    def setUp(self):
        self.packet = {"packet_id":"P001", "source_device_id":"W1", "sender_gateway_id":"G2", "gateway_id":"G1", "packet_type":"TELEMETRY", "sequence_number":1, "timestamp":"2026-12-06T10:00:00Z", "battery_percent":90, "safety_status":"SAFE", "zone_id":"ZONE_A"}
    def test_valid_packet(self): self.assertTrue(validate_packet(self.packet, {"W1","W2"}, {"G1","G2","G3"})[0])
    def test_unknown_device_rejected(self):
        self.packet["source_device_id"] = "W9"
        self.assertFalse(validate_packet(self.packet, {"W1","W2"}, {"G1","G2","G3"})[0])
    def test_invalid_battery_rejected(self):
        self.packet["battery_percent"] = 120
        self.assertFalse(validate_packet(self.packet, {"W1","W2"}, {"G1","G2","G3"})[0])

if __name__ == "__main__": unittest.main()
