
from datetime import datetime, timezone
from uuid import uuid4


def utc_now():
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


class PacketProcessor:

    def __init__(self, store, allowed_devices, allowed_gateways):
        self.store = store
        self.allowed_devices = allowed_devices
        self.allowed_gateways = allowed_gateways

    def process(self, packet, source="HARDWARE", simulated=False):

        from processors.packet_validator import validate_packet

        # 1. Validate incoming packet
        ok, reason = validate_packet(
            packet,
            self.allowed_devices,
            self.allowed_gateways
        )

        if not ok:
            return {"accepted": False, "reason": reason}, 400

        packet_id = packet["packet_id"]

        # 2. Prevent duplicate packet processing
        if self.store.exists(f"packet_logs/{packet_id}"):
            return {
                "accepted": False,
                "duplicate": True,
                "reason": "Packet already processed"
            }, 409

        now = utc_now()

        device_id = packet["source_device_id"]
        sender_gateway = packet["sender_gateway_id"]
        zone_id = packet.get("zone_id")

        # 3. Update wristband device telemetry
        device = self.store.get(f"devices/{device_id}") or {}
        telemetry = device.get("telemetry", {})

        telemetry.update({
            "battery_percent": packet.get(
                "battery_percent",
                telemetry.get("battery_percent")
            ),
            "safety_status": packet.get("safety_status", "UNKNOWN"),
            "last_known_zone_id": (
                zone_id or telemetry.get("last_known_zone_id")
            ),
            "connection_status": "ONLINE",
            "last_seen": now,
            "last_gateway_id": sender_gateway,
            "rssi_dbm": packet.get("rssi_dbm"),
            "snr_db": packet.get("snr_db")
        })

        device["telemetry"] = telemetry

        self.store.set(f"devices/{device_id}", device)

        # 4. Update main gateway and receiving gateway separately
        for gid in {"G1", sender_gateway}:

            gateway = self.store.get(f"gateways/{gid}") or {}

            gateway["connection_status"] = "ONLINE"
            gateway["last_seen"] = now
            gateway["last_packet_id"] = packet_id
            gateway["last_device_id"] = device_id

            # Count packets received by the actual receiving gateway
            if gid == sender_gateway:

                gateway["packets_received"] = (
                    int(gateway.get("packets_received", 0)) + 1
                )

                # Record signal metrics when available
                rssi = packet.get("gateway_rssi_dbm")

                if rssi is None:
                    rssi = packet.get("rssi_dbm")

                snr = packet.get("gateway_snr_db")

                if snr is None:
                    snr = packet.get("snr_db")

                if rssi is not None:
                    gateway["last_rssi_dbm"] = rssi

                if snr is not None:
                    gateway["last_snr_db"] = snr

                # Remote gateway forwarded packet to G1
                if gid != "G1":

                    gateway["packets_forwarded"] = (
                        int(gateway.get("packets_forwarded", 0)) + 1
                    )

            # G1 delivers accepted packet to laptop backend
            if gid == "G1":

                gateway["packets_delivered_to_backend"] = (
                    int(
                        gateway.get(
                            "packets_delivered_to_backend", 0
                        )
                    ) + 1
                )

            self.store.set(f"gateways/{gid}", gateway)

        # 5. Store packet history
        log = {
            **packet,
            "received_at": now,
            "source": source,
            "is_simulated": bool(simulated)
        }

        self.store.set(f"packet_logs/{packet_id}", log)

        # 6. Update main gateway ingestion statistics
        ingest = self.store.get("gateway_ingest/G1") or {}

        ingest.update({
            "last_packet": log,
            "last_received_at": now,
            "total_packets_received": (
                int(ingest.get("total_packets_received", 0)) + 1
            ),
            "total_valid_packets": (
                int(ingest.get("total_valid_packets", 0)) + 1
            ),
            "status": "RECEIVING"
        })

        self.store.set("gateway_ingest/G1", ingest)

        # 7. Update backend health
        self.store.set(
            "system_health/backend",
            {
                "status": "RUNNING",
                "last_update": now
            }
        )

        self.store.set(
            "system_health/last_packet_received",
            now
        )

        # 8. Prepare successful response
        result = {
            "accepted": True,
            "packet_id": packet_id,
            "device_id": device_id,
            "packet_type": packet["packet_type"],
            "received_at": now
        }

        # 9. Handle emergency and SOS packets
        if (
            packet["packet_type"] == "EMERGENCY"
            or packet.get("safety_status") == "HELP"
        ):

            alert_id = "ALERT_" + uuid4().hex[:12].upper()

            user_id = self.store.get(
                f"devices/{device_id}/assignment/assigned_user_id"
            )

            allowed_alert_types = {
                "MEDICAL_EMERGENCY", "LOST_PERSON", "MISSING_CHILD",
                "GENERAL_SOS", "POSSIBLE_FALL", "CROWD_SAFETY"
            }
            requested_alert_type = packet.get("emergency_type", "GENERAL_SOS")
            alert_type = requested_alert_type if requested_alert_type in allowed_alert_types else "GENERAL_SOS"

            alert = {
                "alert_type": alert_type,
                "trigger_type": packet.get("trigger_type", "WRISTBAND_OR_SIMULATOR"),
                "alert_status": "NEW",
                "user_id": user_id,
                "wristband_id": device_id,
                "zone_id": zone_id,
                "received_at": now,
                "description": packet.get(
                    "description",
                    "Emergency packet received from wristband hardware."
                ),
                "source": source,
                "is_simulated": bool(simulated),
                "gateway_id": sender_gateway,
                "main_gateway_id": "G1",
                "sequence_number": packet["sequence_number"],
                "packet_id": packet_id
            }

            self.store.set(f"alerts/{alert_id}", alert)

            event_id = "EVT_" + uuid4().hex[:12].upper()

            event = {
                "event_type": "EMERGENCY_RECEIVED",
                "description": (
                    f"SOS received from {device_id} "
                    f"in {zone_id or 'unknown zone'}"
                ),
                "timestamp": now,
                "source": source,
                "is_simulated": bool(simulated),
                "related_alert_id": alert_id
            }

            self.store.set(f"events/{event_id}", event)

            result["alert_id"] = alert_id

        return result, 200
