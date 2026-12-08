MESHG UARDIAN — INTEGRATED PORTALS

Included:
- Admin Portal
- Volunteer Portal
- User Portal
- Shared Firebase web configuration
- Existing CSS, JavaScript and image assets

RUN
1. Start the backend if backend API functionality is required.
2. Start the frontend using 06_Windows_Tools/START_FRONTEND.bat.
3. Open http://127.0.0.1:8080 and use the portal entry points.

DATA FLOW
The browser portals use the Firebase web SDK configuration in js/firebase-config.js. Backend-generated telemetry and alerts are written by the Flask service when configured for Firebase storage. The CMD simulator sends software-generated packets through the Flask simulation endpoints.

IMPORTANT
Software-generated readings are marked as simulated in backend records. They are not radio packets from physical wristbands. Physical hardware data requires the firmware, gateway routing and USB Serial path to be compiled, connected and tested.

SECURITY
The supplied browser sign-in gates are inherited client-side flows and must not be treated as production authentication. Use Firebase Authentication and restrictive role-based Realtime Database rules before public deployment.
