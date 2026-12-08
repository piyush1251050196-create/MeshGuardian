"""Storage adapter: mock JSON file for development or Firebase Realtime Database."""
import json
import os
import threading
from pathlib import Path
from datetime import datetime, timezone

class MockStore:
    def __init__(self, path="data/mock_firebase.json"):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.lock = threading.RLock()
        if not self.path.exists():
            self.path.write_text(json.dumps({"devices": {}, "gateways": {}, "alerts": {}, "packet_logs": {}, "events": {}, "gateway_ingest": {"G1": {}}, "system_health": {}}, indent=2))

    def _load(self):
        return json.loads(self.path.read_text())

    def _save(self, data):
        tmp = self.path.with_suffix(".tmp")
        tmp.write_text(json.dumps(data, indent=2))
        tmp.replace(self.path)

    def get(self, path):
        with self.lock:
            node = self._load()
            for part in filter(None, path.split("/")):
                if not isinstance(node, dict): return None
                node = node.get(part)
            return node

    def set(self, path, value):
        with self.lock:
            data = self._load(); parts = [p for p in path.split("/") if p]
            node = data
            for part in parts[:-1]: node = node.setdefault(part, {})
            if parts: node[parts[-1]] = value
            self._save(data)

    def update(self, path, values):
        with self.lock:
            data = self._load(); parts = [p for p in path.split("/") if p]
            node = data
            for part in parts: node = node.setdefault(part, {})
            node.update(values); self._save(data)

    def push(self, path, value):
        key = "MG_" + datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S%f")
        self.set(f"{path}/{key}", value)
        return key

    def exists(self, path): return self.get(path) is not None

class FirebaseStore:
    def __init__(self, service_account, database_url):
        import firebase_admin
        from firebase_admin import credentials, db
        if not firebase_admin._apps:
            cred = credentials.Certificate(service_account)
            firebase_admin.initialize_app(cred, {"databaseURL": database_url})
        self.db = db

    def _ref(self, path): return self.db.reference(path.strip("/"))
    def get(self, path): return self._ref(path).get()
    def set(self, path, value): self._ref(path).set(value)
    def update(self, path, values): self._ref(path).update(values)
    def push(self, path, value):
        ref = self._ref(path).push(value)
        return ref.key
    def exists(self, path): return self._ref(path).get() is not None
