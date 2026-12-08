
"""USB serial reader for G1 newline-delimited JSON."""
import json
import threading


class SerialReader:
    def __init__(self, port, baud, processor, on_error=print):
        self.port = port
        self.baud = baud
        self.processor = processor
        self.on_error = on_error
        self._stop = threading.Event()
        self._thread = None
        self._serial = None

    def start(self):
        if self._thread and self._thread.is_alive():
            return

        self._stop.clear()
        self._thread = threading.Thread(
            target=self._run,
            daemon=True
        )
        self._thread.start()

    def stop(self):
        self._stop.set()
        try:
            if self._serial:
                self._serial.close()
        except Exception:
            pass

    def _run(self):
        try:
            import serial

            self._serial = serial.Serial(
                self.port,
                self.baud,
                timeout=1
            )

            print(
                f"[SERIAL] Connected to {self.port} "
                f"at {self.baud} baud"
            )

            while not self._stop.is_set():
                raw = self._serial.readline()

                if not raw:
                    continue

                line = raw.decode(
                    "utf-8", errors="replace"
                ).strip()

                if not line:
                    continue

                print("[SERIAL RX]", line)

                try:
                    packet = json.loads(line)

                    result, status = self.processor.process(
                        packet,
                        source="HARDWARE",
                        simulated=False
                    )

                    print(
                        f"[PACKET RESULT] HTTP={status} "
                        f"RESULT={result}"
                    )

                except Exception as exc:
                    self.on_error(
                        f"Serial packet processing error: {exc}"
                    )

        except Exception as exc:
            self.on_error(
                f"Serial reader stopped: {exc}"
            )

        finally:
            try:
                if self._serial:
                    self._serial.close()
            except Exception:
                pass
