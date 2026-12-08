
from datetime import datetime
import re

REQUIRED = (
    "packet_id",
    "source_device_id",
    "sender_gateway_id",
    "packet_type",
    "sequence_number",
)

VALID_TYPES = {"TELEMETRY", "EMERGENCY"}
VALID_SAFETY = {"SAFE", "HELP", "UNKNOWN"}


def validate_packet(packet, allowed_devices, allowed_gateways):

    if not isinstance(packet, dict):
        return False, "Packet must be a JSON object"

    missing = [key for key in REQUIRED if key not in packet]

    if missing:
        return False, "Missing required fields: " + ", ".join(missing)

    if not isinstance(packet["packet_id"], str):
        return False, "packet_id must be a string"

    if not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", packet["packet_id"]):
        return False, "Invalid packet_id"

    if packet["source_device_id"] not in allowed_devices:
        return False, "Unknown wristband ID"

    if packet["sender_gateway_id"] not in allowed_gateways:
        return False, "Invalid sender gateway"

    if packet["packet_type"] not in VALID_TYPES:
        return False, "Invalid packet_type"

    if (
        not isinstance(packet["sequence_number"], int)
        or isinstance(packet["sequence_number"], bool)
        or packet["sequence_number"] < 0
    ):
        return False, "Invalid sequence_number"

    # Accept either ISO timestamp or the G1 timestamp_ms format.
    if "timestamp" in packet:
        try:
            datetime.fromisoformat(
                packet["timestamp"].replace("Z", "+00:00")
            )
        except (ValueError, TypeError, AttributeError):
            return False, "timestamp must be ISO-8601"

    elif "timestamp_ms" not in packet:
        return False, "timestamp or timestamp_ms is required"

    if "gateway_id" in packet and packet["gateway_id"] != "G1":
        return False, "gateway_id must identify G1"

    if "battery_percent" in packet and packet["battery_percent"] is not None:
        battery = packet["battery_percent"]

        if (
            not isinstance(battery, (int, float))
            or isinstance(battery, bool)
            or not 0 <= battery <= 100
        ):
            return False, "battery_percent must be between 0 and 100"

    if packet.get("safety_status", "UNKNOWN") not in VALID_SAFETY:
        return False, "Invalid safety_status"

    if packet.get("zone_id") not in (None, "ZONE_A", "ZONE_B"):
        return False, "Invalid zone_id"

    return True, "valid"
