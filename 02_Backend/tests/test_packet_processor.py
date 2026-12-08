import sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from database.store import MockStore
from processors.packet_processor import PacketProcessor

class PacketProcessorTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.store = MockStore(str(Path(self.tmp.name) / "db.json"))
        self.store.set("devices/W1", {"assignment":{"assigned_user_id":"USER_001"}, "telemetry":{}})
        self.processor = PacketProcessor(self.store, {"W1","W2"}, {"G1","G2","G3"})
        self.packet = {"packet_id":"TEST-001", "source_device_id":"W1", "sender_gateway_id":"G2", "gateway_id":"G1", "packet_type":"TELEMETRY", "sequence_number":1, "timestamp":"2026-12-06T10:00:00Z", "battery_percent":90, "safety_status":"SAFE", "zone_id":"ZONE_A"}
    def tearDown(self): self.tmp.cleanup()
    def test_telemetry_updates_device_and_ingest(self):
        result, status = self.processor.process(self.packet)
        self.assertEqual(status, 200)
        self.assertTrue(result["accepted"])
        self.assertEqual(self.store.get("devices/W1/telemetry/connection_status"), "ONLINE")
        self.assertEqual(self.store.get("gateway_ingest/G1/total_valid_packets"), 1)
    def test_emergency_creates_alert(self):
        self.packet.update({"packet_id":"TEST-002", "packet_type":"EMERGENCY", "safety_status":"HELP"})
        result, status = self.processor.process(self.packet)
        self.assertEqual(status, 200)
        self.assertIn("alert_id", result)
        self.assertEqual(self.store.get("alerts/" + result["alert_id"] + "/user_id"), "USER_001")
    def test_duplicate_packet_rejected(self):
        self.processor.process(self.packet)
        result, status = self.processor.process(self.packet)
        self.assertEqual(status, 409)
        self.assertTrue(result["duplicate"])

    def test_emergency_category_is_preserved(self):
        self.packet.update({
            "packet_id": "TEST-MEDICAL",
            "packet_type": "EMERGENCY",
            "safety_status": "HELP",
            "emergency_type": "MEDICAL_EMERGENCY"
        })
        result, status = self.processor.process(self.packet, source="SIMULATION", simulated=True)
        self.assertEqual(status, 200)
        self.assertEqual(
            self.store.get("alerts/" + result["alert_id"] + "/alert_type"),
            "MEDICAL_EMERGENCY"
        )

if __name__ == "__main__": unittest.main()
