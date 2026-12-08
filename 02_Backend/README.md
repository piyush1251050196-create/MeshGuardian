# MeshGuardian Backend — Laptop Prototype

This backend is designed for the current MeshGuardian topology:

`W1/W2 -> LoRa -> G2/G3 -> LoRa -> G1 -> USB Serial -> Python -> Firebase Realtime Database -> Admin/User/Volunteer dashboards`

The laptop runs Flask. The same backend supports two storage modes:

- `mock`: safe local development. Writes to `data/mock_firebase.json`; does not contact Firebase.
- `firebase`: writes to the existing `meshguardian-d1571` Realtime Database using a Firebase service-account credential.

The initial default is `mock`, because no service-account private key has been supplied. Never put a service-account JSON file in the ZIP, GitHub, frontend folder, or public repository.

## 1. Install

1. Install Python 3.10 or newer (Python 3.11 is recommended).
2. Open this folder in VS Code.
3. Open Terminal in this folder.
4. Create and activate a virtual environment:

Windows PowerShell:

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
```

If PowerShell blocks activation, use:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```

5. Install packages:

```powershell
python -m pip install --upgrade pip
pip install -r requirements.txt
```

6. Copy `.env.example` to `.env`. Keep `MG_STORAGE_MODE=mock` for your first test.
7. Start the backend:

```powershell
python app.py
```

Open `http://127.0.0.1:5000/health`. Expected status: `running`, storage mode `mock`.

## 2. Test without hardware

Keep the backend running. Open a second terminal, activate `.venv`, and run:

```powershell
python simulator\send_demo_packets.py
```

This sends one simulated telemetry packet and one simulated SOS packet. Both records are marked `source=SIMULATION` and `is_simulated=true`. They are not actual LoRa messages. Inspect `data/mock_firebase.json` to see the generated device telemetry, gateway counters, packet logs, alert and event.

The same actions can be tested using PowerShell:

```powershell
$headers = @{ "X-MG-Token" = "change-this-local-token" }
$body = @{ device_id="W1"; gateway_id="G2"; zone_id="ZONE_A"; battery_percent=91 } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:5000/api/simulate/telemetry -Headers $headers -ContentType "application/json" -Body $body
```

Emergency endpoint: `POST /api/simulate/emergency` with the same JSON body.

## 3. Connect to Firebase (when ready)

1. Open Firebase Console -> Project settings -> Service accounts.
2. Generate a new private key for the Firebase Admin SDK.
3. Save it locally as `backend/secrets/meshguardian-service-account.json` (create the `secrets` folder). Do not share or upload this file.
4. In `.env`, set:

```env
MG_STORAGE_MODE=firebase
FIREBASE_SERVICE_ACCOUNT=./secrets/meshguardian-service-account.json
FIREBASE_DATABASE_URL=https://meshguardian-d1571-default-rtdb.asia-southeast1.firebasedatabase.app
```

5. Restart `python app.py`.

The backend uses the Firebase Admin SDK and writes into the existing branches: `devices`, `gateways`, `packet_logs`, `gateway_ingest`, `system_health`, `alerts`, and `events`. The existing browser dashboards can observe these Firebase changes through their database listeners. No database import is needed to run this backend.

**Security:** Firebase Admin SDK has privileged access and bypasses Realtime Database client rules. Keep the service-account key private. The current browser demo rules (`.read=true`, `.write=true`) are not suitable for deployment. Replace demo client-side logins with Firebase Authentication and restrictive rules before any public use.

## 4. Hardware serial contract

When G1 is ready, set in `.env`:

```env
MG_SERIAL_ENABLED=true
MG_SERIAL_PORT=COM3
MG_SERIAL_BAUD=115200
```

Change `COM3` to the actual port shown in Windows Device Manager / Arduino IDE. Close Arduino Serial Monitor before running the backend because only one program can normally own the serial port.

G1 must print **one complete JSON object per line**, terminated by `\n` (newline-delimited JSON). Example contract:

```json
{"packet_id":"W1-000042","source_device_id":"W1","sender_gateway_id":"G2","gateway_id":"G1","packet_type":"TELEMETRY","sequence_number":42,"timestamp":"2026-12-06T10:00:00Z","battery_percent":87,"safety_status":"SAFE","zone_id":"ZONE_A","rssi_dbm":-86,"snr_db":7.5}
```

For SOS use `packet_type: "EMERGENCY"` and `safety_status: "HELP"`. The fields must match the validator. This is the proposed application-level contract based on the current database `packet_format`; it is not yet confirmed against the final ESP32 firmware. Keep the packet compact enough for your selected LoRa data rate and payload limit. Do not send GPS fields unless actual GPS hardware provides them.

## 5. API endpoints

- `GET /health` — local service status (no token required).
- `POST /api/packets` — process a JSON packet (requires `X-MG-Token`).
- `POST /api/simulate/telemetry` — generate clearly labelled simulated telemetry.
- `POST /api/simulate/emergency` — generate clearly labelled simulated SOS.

The backend binds to `127.0.0.1` by default and should remain local for this prototype. Do not expose Flask's development server to the public internet.

## 6. Validation and current limits

- Only W1/W2 and G2/G3 are accepted by default; update `.env` when the device plan changes.
- Duplicate `packet_id` values are rejected.
- Required fields, packet type, timestamp, battery range, safety status and zone are validated.
- Emergency packets create an alert and event. Telemetry updates device and gateway status.
- This first version does not yet implement LoRa MAC scheduling, end-to-end cryptographic signatures, ACK/retry, offline queueing, GPS, multi-hop routing, volunteer push notifications, or a hardened production API.
- The local mock store is for backend logic tests only. It does not update the cloud Firebase dashboard.
- No live Firebase or hardware test has been performed in this package.

## 7. Run tests

```powershell
python -m unittest discover -s tests -v
```


DEMO NOTE: This consolidated demo package has Firebase mode configured in `.env` and the service-account file in `secrets/`. Treat both as confidential; rotate the key and API token after the demo.
