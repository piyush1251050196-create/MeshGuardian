
"""Send demo telemetry and emergency packets to MeshGuardian."""

import os
import requests
from dotenv import load_dotenv

# Load the project's .env file
load_dotenv()

BASE = os.getenv("MG_API_URL", "http://127.0.0.1:5000")
TOKEN = os.getenv("MG_API_TOKEN")

if not TOKEN:
    raise RuntimeError("MG_API_TOKEN not found. Check the backend .env file.")

HEADERS = {
    "X-MG-Token": TOKEN,
    "Content-Type": "application/json"
}

tests = [
    (
        "/api/simulate/telemetry",
        {
            "device_id": "W1",
            "gateway_id": "G2",
            "zone_id": "ZONE_A",
            "battery_percent": 91
        }
    ),
    (
        "/api/simulate/emergency",
        {
            "device_id": "W1",
            "gateway_id": "G2",
            "zone_id": "ZONE_A",
            "battery_percent": 89
        }
    )
]

for path, body in tests:
    try:
        response = requests.post(
            BASE + path,
            json=body,
            headers=HEADERS,
            timeout=10
        )

        print(path, response.status_code, response.json())

    except requests.RequestException as error:
        print(path, "REQUEST FAILED:", error)
