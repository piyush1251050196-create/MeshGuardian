// MeshGuardian G2 Remote Gateway | ESP32 DevKit + one XL1278 LoRa
// Pin map from supplied image: SCK18 MISO19 MOSI23 NSS5 RST14 DIO0 26.
// Wi-Fi primary: connects to G1 SoftAP. LoRa scheduled fallback when Wi-Fi is down.
// One LoRa radio is half-duplex: it cannot receive wristbands while forwarding.
#include <Arduino.h>
#include <SPI.h>
#include <LoRa.h>
#include <WiFi.h>
#include <ArduinoJson.h>
#define GATEWAY_ID "G2"
constexpr int SCK_PIN=18, MISO_PIN=19, MOSI_PIN=23, SS_PIN=5, RST_PIN=14, DIO0_PIN=26;
constexpr long RF_HZ=433E6;
const char *WIFI_SSID="MeshGuardian-G1";
const char *WIFI_PASS="MGateway123";
IPAddress G1_IP(192,168,4,1);
constexpr uint16_t G1_PORT=5001;
constexpr uint32_t WIFI_RETRY_MS=10000, RELAY_PERIOD_MS=10000;
constexpr uint32_t SLOT_START_MS=1000;
String queueData[12];
uint8_t qHead=0,qTail=0,qCount=0;
uint32_t lastWifiTry=0,lastRelay=0,seqNo=0;
bool enqueue(const String &s) {
  if(qCount>=12) return false;
  queueData[qTail]=s; qTail=(qTail+1)%12; qCount++; return true;
}
bool sendWifi(const String &raw) {
  if(WiFi.status()!=WL_CONNECTED) return false;
  WiFiClient c; if(!c.connect(G1_IP,G1_PORT,500)) return false;
  StaticJsonDocument<700> e;
  e["sender_gateway_id"]=GATEWAY_ID; e["data"]=raw;
  serializeJson(e,c); c.print('\n');
  uint32_t t=millis(); while(c.connected() && !c.available() && millis()-t<500) delay(2);
  bool ok=c.available(); if(ok) { String ack=c.readStringUntil('\n'); ok=(ack=="OK"); }
  c.stop(); return ok;
}
bool sendLoRaFallback(const String &raw) {
  // Compact envelope: "G2|" or "G3|" followed by the original JSON.
  // This avoids nesting/escaping JSON and minimizes LoRa overhead.
  String b=String(GATEWAY_ID)+"|"+raw;
  if(b.length()>250) { Serial.println("Relay packet too large; retained for retry"); return false; }
  LoRa.idle(); LoRa.beginPacket(); LoRa.print(b);
  bool ok=(LoRa.endPacket()==1); LoRa.receive(); return ok;
}
void acceptWristbandPacket() {
  int n=LoRa.parsePacket(); if(!n) return;
  String raw; while(LoRa.available()) raw+=(char)LoRa.read();
  int rssi=LoRa.packetRssi(); float snr=LoRa.packetSnr();
  StaticJsonDocument<600> d;
  if(deserializeJson(d,raw)) { LoRa.receive(); return; }
  // Attach receiving gateway metrics without overwriting wristband identity.
  d["received_by_gateway"]=GATEWAY_ID; d["gateway_rssi_dbm"]=rssi; d["gateway_snr_db"]=snr;
  String enriched; serializeJson(d,enriched);
  if(!sendWifi(enriched)) {
    if(!enqueue(enriched)) Serial.println("WARNING: relay queue full; packet dropped");
  }
  LoRa.receive();
}

void maintainWifi() {
  if (WiFi.status() == WL_CONNECTED) {
    static bool shown = false;

    if (!shown) {
      Serial.println("G1 Wi-Fi connected!");
      Serial.print("G2 IP: ");
      Serial.println(WiFi.localIP());
      Serial.print("G1 Gateway IP: ");
      Serial.println(WiFi.gatewayIP());
      shown = true;
    }
    return;
  }

  if (millis() - lastWifiTry >= WIFI_RETRY_MS) {
    lastWifiTry = millis();

    Serial.print("Wi-Fi connection failed. Status: ");
    Serial.println(WiFi.status());

    WiFi.disconnect();
    WiFi.begin(WIFI_SSID, WIFI_PASS);

    Serial.println("Attempting connection to MeshGuardian-G1...");
  }
}

void relayFallback() {
  if(WiFi.status()==WL_CONNECTED || !qCount) return;
  uint32_t phase=millis()%RELAY_PERIOD_MS;
  // Each gateway has a distinct nominal slot. Boot/synchronization is required for collision avoidance.
  if(phase<SLOT_START_MS || phase>SLOT_START_MS+900) return;
  if(millis()-lastRelay<RELAY_PERIOD_MS) return;
  lastRelay=millis();
  String raw=queueData[qHead];
  if(sendLoRaFallback(raw)) { qHead=(qHead+1)%12; qCount--; }
}
void setup() {
  Serial.begin(115200); delay(500);
  WiFi.mode(WIFI_STA); WiFi.begin(WIFI_SSID,WIFI_PASS); lastWifiTry=millis();
  SPI.begin(SCK_PIN,MISO_PIN,MOSI_PIN,SS_PIN); LoRa.setPins(SS_PIN,RST_PIN,DIO0_PIN);
  if(!LoRa.begin(RF_HZ)) { Serial.printf("%s LoRa init failed\n",GATEWAY_ID); while(true) delay(1000); }
  LoRa.setSpreadingFactor(7); LoRa.setSignalBandwidth(125E3); LoRa.setCodingRate4(5);
  LoRa.setSyncWord(0x12); LoRa.enableCrc(); LoRa.receive();
  Serial.printf("%s ready; Wi-Fi primary, LoRa fallback\n",GATEWAY_ID);
}
void loop() {
  maintainWifi();
  acceptWristbandPacket();
  relayFallback();
  delay(3);
}
