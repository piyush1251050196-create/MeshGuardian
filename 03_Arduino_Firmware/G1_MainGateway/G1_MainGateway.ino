// MeshGuardian G1 Main Gateway | ESP32-S3 + XL1278-SMT
// XL1278 pin map from supplied image: SCK12 MISO13 MOSI11 NSS10 RST9 DIO0 14.
// Provides Wi-Fi AP for G2/G3, TCP ingest on 5001, USB JSON lines to laptop,
// direct wristband LoRa reception, and laptop-to-wristband buzzer commands.
#include <Arduino.h>
#include <SPI.h>
#include <LoRa.h>
#include <WiFi.h>
#include <ArduinoJson.h>
constexpr int SCK_PIN=12, MISO_PIN=13, MOSI_PIN=11, SS_PIN=10, RST_PIN=9, DIO0_PIN=14;
constexpr long RF_HZ=433E6;
const char *AP_SSID="MeshGuardian-G1";
const char *AP_PASS="MGateway123"; // Change before deployment; 8+ chars.
WiFiServer tcpServer(5001);
WiFiClient clients[4];
String serialLine;
uint32_t lastCmd=0;
String seenIds[64]; uint8_t seenPos=0;
void outputBackend(JsonDocument &d) { serializeJson(d,Serial); Serial.println(); }
void sendLoRa(JsonDocument &d) {
  char b[220]; size_t n=serializeJson(d,b,sizeof(b));
  if(!n || n>=sizeof(b) || n>210) return;
  LoRa.idle(); LoRa.beginPacket(); LoRa.write((uint8_t*)b,n); LoRa.endPacket(); LoRa.receive();
}
void normalizeAndForward(JsonDocument &in,const char *gw,int rssi,float snr) {
  StaticJsonDocument<700> out;
  out["protocol"]="MG1";
  out["packet_id"]=in["packet_id"]|"UNKNOWN";
  out["source_device_id"]=in["source_device_id"]|"UNKNOWN";
  out["sender_gateway_id"]=gw; out["gateway_id"]="G1";
  out["packet_type"]=in["packet_type"]|"UNKNOWN";
  out["sequence_number"]=in["sequence_number"]|0;
  out["timestamp_ms"]=in["timestamp_ms"]|0;
  out["server_receive_ms"]=millis();
  out["safety_status"]=in["safety_status"]|"UNKNOWN";
  out["trigger_type"]=in["trigger_type"]|"";
  out["emergency_type"]=in["emergency_type"]|"";
  out["rssi_dbm"]=rssi; out["snr_db"]=snr;
  out["gateway_rssi_dbm"]=in["gateway_rssi_dbm"]|rssi;
  out["gateway_snr_db"]=in["gateway_snr_db"]|snr;
  if(in.containsKey("mpu6050")) out["mpu6050"]=in["mpu6050"];
  if(in.containsKey("command_id")) out["command_id"]=in["command_id"];
  if(in.containsKey("command_status")) out["command_status"]=in["command_status"];
  outputBackend(out);
}
void handleLoRa() {
  int n=LoRa.parsePacket(); if(!n) return;
  String raw; while(LoRa.available()) raw+=(char)LoRa.read();
  int r=LoRa.packetRssi(); float s=LoRa.packetSnr();
  const char *gw="G1";
  if(raw.startsWith("G2|")) { gw="G2"; raw.remove(0,3); }
  else if(raw.startsWith("G3|")) { gw="G3"; raw.remove(0,3); }
  StaticJsonDocument<600> d;
  if(deserializeJson(d,raw)) { LoRa.receive(); return; }
  normalizeAndForward(d,gw,r,s);
  LoRa.receive();
}
void handleTcp() {
  WiFiClient c=tcpServer.available(); if(!c) return;
  String line; uint32_t start=millis();
  while(c.connected() && millis()-start<500) {
    while(c.available()) {
      char ch=c.read();
      if(ch=='\n') {
        StaticJsonDocument<600> d;
        if(!deserializeJson(d,line)) {
          const char *gw=d["sender_gateway_id"]|"G2";
          JsonVariantConst data=d["data"];
          StaticJsonDocument<600> payload;
          if(data.is<const char*>()) {
            if(!deserializeJson(payload,data.as<const char*>())) normalizeAndForward(payload,gw,-999,0);
          }
        }
        line=""; c.println("OK"); start=millis();
      } else if(ch!='\r' && line.length()<700) line+=ch;
    }
    delay(1);
  }
  c.stop();
}
void handleSerialCommands() {
  while(Serial.available()) {
    char ch=Serial.read();
    if(ch=='\n') {
      StaticJsonDocument<220> d;
      if(!deserializeJson(d,serialLine)) {
        const char *kind=d["kind"]|"";
        if(!strcmp(kind,"BUZZER_COMMAND")) {
          uint32_t id=d["command_id"]|0;
          if(id && id!=lastCmd) { lastCmd=id; sendLoRa(d); }
        }
      }
      serialLine="";
    } else if(ch!='\r' && serialLine.length()<300) serialLine+=ch;
  }
}
void setup() {
  Serial.begin(115200); delay(800);
  WiFi.mode(WIFI_AP); WiFi.softAP(AP_SSID,AP_PASS); tcpServer.begin();
  SPI.begin(SCK_PIN,MISO_PIN,MOSI_PIN,SS_PIN); LoRa.setPins(SS_PIN,RST_PIN,DIO0_PIN);
  if(!LoRa.begin(RF_HZ)) { Serial.println("{\"gateway\":\"G1\",\"error\":\"LORA_INIT\"}"); while(true) delay(1000); }
  LoRa.setSpreadingFactor(7); LoRa.setSignalBandwidth(125E3); LoRa.setCodingRate4(5);
  LoRa.setSyncWord(0x12); LoRa.enableCrc(); LoRa.receive();
  Serial.printf("{\"gateway\":\"G1\",\"status\":\"READY\",\"ap\":\"%s\",\"ip\":\"%s\"}\n",AP_SSID,WiFi.softAPIP().toString().c_str());
}
void loop() { handleSerialCommands(); handleTcp(); handleLoRa(); delay(2); }
