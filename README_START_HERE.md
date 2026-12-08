# MeshGuardian — Consolidated Project Package

This package gathers the latest supplied integrated website, Flask backend, Firebase Realtime Database export, five Arduino sketches, the final architecture PDF, Windows launch scripts and a command-line data simulator.

## 1. Folder map

- `01_Frontend/` — existing integrated Home, Admin, Volunteer and User pages, CSS, JavaScript and image assets. The supplied UI/UX files are carried forward without a visual redesign.
- `02_Backend/` — Flask API, packet validator/processor, Firebase/mock storage adapters, serial reader, tests and simulator.
- `03_Arduino_Firmware/` — W1, W2, G1, G2 and G3 Arduino sketches.
- `04_Firebase_Database/` — the exact Firebase Realtime Database JSON export supplied for this package, plus a deny-by-default rules template.
- `05_Documentation/` — final system architecture and two-way SOS specification PDF.
- `06_Windows_Tools/` — setup, start, simulator and test batch files.

## 2. First-time setup on Windows

1. Install Python 3.11 or newer.
2. Extract the complete ZIP.
3. Open `06_Windows_Tools`.
4. Double-click `SETUP_BACKEND.bat`.
5. This creates `02_Backend\.venv`, installs dependencies and creates `.env` from `.env.example`.

## 3. Start the backend

Double-click `06_Windows_Tools\START_BACKEND.bat`.

The default configuration uses local mock storage. Health check:
`http://127.0.0.1:5000/health`

## Firebase demo configuration (already added)

This demo package includes the Firebase Admin SDK service-account JSON under `02_Backend\secrets\meshguardian-service-account.json` and a configured `02_Backend\.env`. The backend is set to `MG_STORAGE_MODE=firebase` and targets the MeshGuardian Realtime Database. Run `06_Windows_Tools\SETUP_BACKEND.bat`, then `START_BACKEND.bat`; setup preserves the existing `.env`.

**Security warning:** the ZIP contains a private Firebase service-account key and a backend API token. Share it only with trusted demo teammates through a private channel; do not upload it to GitHub, public drives, or the frontend. Anyone with the key may be able to access Firebase with its IAM permissions. Because the key was uploaded into this chat and is being bundled for a team demo, rotate/revoke this key in Google Cloud IAM after the demo (or use a dedicated demo Firebase project/key with restricted permissions). The API token in `.env` should also be changed after sharing.

## 4. Start the frontend

Double-click `06_Windows_Tools\START_FRONTEND.bat`, then open:
`http://127.0.0.1:8080`

The frontend uses the Firebase web configuration already present in `01_Frontend/js/firebase-config.js`. Firebase client access also depends on your Realtime Database rules and authentication setup. Do not use public read/write rules for deployment.

## 5. Import the supplied database export

The file `04_Firebase_Database/meshguardian-d1571-default-rtdb-export.json` is the database export supplied by the project team. In Firebase Console → Realtime Database → Data, use the import option to import the JSON at the root only if you intend to replace/restore the database contents. Export/backup the current database first. Importing root JSON can overwrite existing branches.

The export includes user contact and emergency-contact phone numbers. Treat it as private project data. Share it only with authorized team members.

`database.rules.template.json` denies all client reads/writes by default. It is a safe starting point, not a finished role-based ruleset. Configure authenticated role-based rules before enabling dashboard access.

## 6. Run the CMD / PowerShell simulator

The simulator generates software-created test data and sends it through the same Flask simulation endpoints. It does not create LoRa radio packets and must not be represented as readings received from physical hardware.

Open a second terminal after the backend is running:

```powershell
cd .\02_Backend
.\.venv\Scripts\python.exe .\simulator\run_simulation.py --mode once
```

Continuous W1/W2 telemetry every 5 seconds:

```powershell
.\.venv\Scripts\python.exe .\simulator\run_simulation.py --mode live --interval 5
```

Generate one event category:

```powershell
.\.venv\Scripts\python.exe .\simulator\run_simulation.py --event medical --device W1
.\.venv\Scripts\python.exe .\simulator\run_simulation.py --event lost-person --device W1
.\.venv\Scripts\python.exe .\simulator\run_simulation.py --event missing-child --device W2
.\.venv\Scripts\python.exe .\simulator\run_simulation.py --event general-sos --device W1
.\.venv\Scripts\python.exe .\simulator\run_simulation.py --event possible-fall --device W2
.\.venv\Scripts\python.exe .\simulator\run_simulation.py --event crowd-safety --device W1
```

Stop live simulation with `Ctrl+C`. Simulator-generated records are labelled as simulation by the backend (`source=SIMULATION`, `is_simulated=true`). They are not actual hardware observations.

## 7. Run backend tests

Double-click `06_Windows_Tools\TEST_BACKEND.bat`, or run:

```powershell
cd .\02_Backend
.\.venv\Scripts\python.exe -m pytest -q
```

The package build test run completed with **7 passing backend tests**.

## 8. Hardware serial setup

When G1 is physically connected:

1. Confirm the actual COM port in Windows Device Manager / Arduino IDE.
2. Close Arduino Serial Monitor.
3. Edit `.env`: `MG_SERIAL_ENABLED=true`, `MG_SERIAL_PORT=COMx`, `MG_SERIAL_BAUD=115200`.
4. Restart the backend.
5. G1 must output one complete JSON object per line (newline-delimited JSON).

The uploaded firmware sketches are source files, not compiled binaries. They have not been compiled against your friend's exact board revisions or hardware. Confirm pin mapping, module frequency marking, power, antenna and library versions before upload/transmission.

## 9. Implementation status and important boundaries

This is a consolidated source package, not a claim of production readiness or a completed hardware integration.

Verified in this package:
- Existing supplied frontend source and assets are included.
- Backend Python tests: 7 passed in the package build environment.
- CLI simulator code is included and targets the Flask simulation endpoints.
- G1 source had two stray literal `\\n` sequences outside C++ strings; these were corrected in the packaged sketch.

Still requiring implementation/integration and end-to-end verification:
- The approved new dashboard features (emergency categories UI, zone population comparison, Admin volunteer task creation, Volunteer task progress, nearest-gateway estimate presentation and SMS status) are not all implemented in the supplied frontend source.
- Full dashboard-originated SOS → backend command queue → G1 → G2/G3 → wristband → ACK return path is not complete in the supplied code.
- SMS provider integration is not configured.
- Remote-gateway downlink command routing and ACK forwarding need implementation.
- G1/G2/G3 and W1/W2 sketches require compile and staged hardware tests. The current sketches configure 433 MHz; verify the actual module band and applicable radio rules before use.
- Current user/admin/volunteer browser login flows must not be treated as production-grade authentication without Firebase Authentication and server-side authorization.
- The supplied Firebase export contains seeded/simulated records; inspect `is_simulated` and `source` before interpreting readings.

## 10. Security notes

- No Firebase Admin service-account private key or active backend `.env` is included.
- Rotate credentials previously shared in archives/chats.
- Keep backend bound to `127.0.0.1` for local development.
- Do not enable public Firebase read/write rules.
- Validate and authorize all emergency and command actions before any real deployment.
