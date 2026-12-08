# MeshGuardian User Portal

The integrated website includes `user.html` and `js/user-portal.js`.

Current source includes:
- User profile and contact information
- Assigned wristband and zone information
- Device telemetry and connection status
- Emergency history and SOS workflow elements

Location is based on the assigned/reported zone in the supplied data. It is not GPS positioning. Emergency-contact SMS delivery and the complete backend-to-wristband command acknowledgement path require additional integration; see `05_Documentation/IMPLEMENTATION_STATUS.md`.

Run the integrated website using `06_Windows_Tools/START_FRONTEND.bat`.
