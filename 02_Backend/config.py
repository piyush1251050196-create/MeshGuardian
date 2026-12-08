import os
from dotenv import load_dotenv

load_dotenv()

class Config:
    STORAGE_MODE = os.getenv("MG_STORAGE_MODE", "mock").lower()
    FIREBASE_SERVICE_ACCOUNT = os.getenv("FIREBASE_SERVICE_ACCOUNT", "./secrets/meshguardian-service-account.json")
    FIREBASE_DATABASE_URL = os.getenv("FIREBASE_DATABASE_URL", "")
    HOST = os.getenv("MG_HOST", "127.0.0.1")
    PORT = int(os.getenv("MG_PORT", "5000"))
    API_TOKEN = os.getenv("MG_API_TOKEN", "")
    SERIAL_PORT = os.getenv("MG_SERIAL_PORT", "COM3")
    SERIAL_BAUD = int(os.getenv("MG_SERIAL_BAUD", "115200"))
    SERIAL_ENABLED = os.getenv("MG_SERIAL_ENABLED", "false").lower() == "true"
    ALLOWED_DEVICES = {x.strip() for x in os.getenv("MG_ALLOWED_DEVICES", "W1,W2").split(",") if x.strip()}
    ALLOWED_GATEWAYS = {x.strip() for x in os.getenv("MG_ALLOWED_GATEWAYS", "G1,G2,G3").split(",") if x.strip()}
