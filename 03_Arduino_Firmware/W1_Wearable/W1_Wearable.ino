
// MeshGuardian wristband W1 | ESP32-C3 + XL1278-SMT + MPU6500
#define DEVICE_ID "MG-001"

#include <Arduino.h>
#include <SPI.h>
#include <LoRa.h>
#include <Wire.h>
#include <ArduinoJson.h>
#include <math.h>

// LoRa pins
constexpr int LORA_SCK=4, LORA_MISO=5, LORA_MOSI=6;
constexpr int LORA_SS=7, LORA_RST=10, LORA_DIO0=3;

// Other pins
constexpr int I2C_SDA=0, I2C_SCL=1;
constexpr int SOS_PIN=20, BUZZER_PIN=21;

constexpr long RF_HZ=433E6;
constexpr uint32_t TELEMETRY_MS=5000;
constexpr uint32_t BUZZER_MS=10000;

// MPU6500
constexpr uint8_t MPU_ADDR=0x68;
bool mpuOK=false;

// State
bool buzzerOn=false;
bool fallCandidate=false;

uint32_t seqNo=0, lastTx=0;
uint32_t buzzerOff=0, lastFall=0, impactAt=0, lastCmd=0;

bool prevButton=HIGH, stableButton=HIGH;
uint32_t debounceAt=0;

float filteredA=9.81f;

// ---------------- MPU6500 FUNCTIONS ----------------

void mpuWrite(uint8_t reg, uint8_t value) {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(reg);
  Wire.write(value);
  Wire.endTransmission();
}

uint8_t mpuReadRegister(uint8_t reg) {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(reg);

  if (Wire.endTransmission(false) != 0) return 0xFF;

  if (Wire.requestFrom(MPU_ADDR, (uint8_t)1) != 1)
    return 0xFF;

  return Wire.read();
}

bool mpuReadRaw(int16_t &ax, int16_t &ay, int16_t &az,
                int16_t &gx, int16_t &gy, int16_t &gz) {

  Wire.beginTransmission(MPU_ADDR);
  Wire.write(0x3B);

  if (Wire.endTransmission(false) != 0) return false;

  if (Wire.requestFrom(MPU_ADDR, (uint8_t)14) != 14)
    return false;

  ax = (int16_t)((Wire.read() << 8) | Wire.read());
  ay = (int16_t)((Wire.read() << 8) | Wire.read());
  az = (int16_t)((Wire.read() << 8) | Wire.read());

  Wire.read(); Wire.read(); // Skip temperature

  gx = (int16_t)((Wire.read() << 8) | Wire.read());
  gy = (int16_t)((Wire.read() << 8) | Wire.read());
  gz = (int16_t)((Wire.read() << 8) | Wire.read());

  return true;
}

bool mpuInitialize() {
  Wire.begin(I2C_SDA, I2C_SCL);
  Wire.setClock(100000);

  delay(100);

  uint8_t id = mpuReadRegister(0x75);

  Serial.print("MPU WHO_AM_I: 0x");
  Serial.println(id, HEX);

  if (id != 0x70) {
    Serial.println("MPU6500 not detected!");
    return false;
  }

  // Wake up sensor and select PLL clock
  mpuWrite(0x6B, 0x01);
  delay(100);

  // Gyroscope: +/- 500 degrees/second
  mpuWrite(0x1B, 0x08);

  // Accelerometer: +/- 8g
  mpuWrite(0x1C, 0x10);

  // Digital low-pass filter
  mpuWrite(0x1A, 0x04);

  delay(100);

  Serial.println("MPU6500 initialized successfully");
  return true;
}

bool readMPU(float &ax, float &ay, float &az,
             float &gx, float &gy, float &gz) {

  int16_t rax, ray, raz, rgx, rgy, rgz;

  if (!mpuReadRaw(rax, ray, raz, rgx, rgy, rgz))
    return false;

  // Accelerometer: +/-8g, 4096 LSB/g
  constexpr float G_TO_MS2 = 9.80665f;
  ax = (rax / 4096.0f) * G_TO_MS2;
  ay = (ray / 4096.0f) * G_TO_MS2;
  az = (raz / 4096.0f) * G_TO_MS2;

  // Gyroscope: +/-500 dps, 65.5 LSB/(degree/second)
  // Convert to radians/second to match the previous Adafruit code.
  constexpr float RAD_PER_DEG = PI / 180.0f;

  gx = (rgx / 65.5f) * RAD_PER_DEG;
  gy = (rgy / 65.5f) * RAD_PER_DEG;
  gz = (rgz / 65.5f) * RAD_PER_DEG;

  return true;
}

// ---------------- BUZZER ----------------

void buzzerStart(uint32_t duration=BUZZER_MS) {
  digitalWrite(BUZZER_PIN, HIGH);
  buzzerOn=true;
  buzzerOff=millis()+duration;
}

void buzzerService() {
  if (buzzerOn && (int32_t)(millis()-buzzerOff)>=0) {
    digitalWrite(BUZZER_PIN, LOW);
    buzzerOn=false;
  }
}

// ---------------- LORA TRANSMISSION ----------------


bool txDoc(JsonDocument &doc) {
  char buf[256];

  size_t n = serializeJson(doc, buf, sizeof(buf));

  if (!n || n >= sizeof(buf) || n > 255) {
    Serial.print("LoRa packet rejected. Size: ");
    Serial.println(n);
    return false;
  }

  Serial.print("Sending LoRa packet. Size: ");
  Serial.print(n);
  Serial.println(" bytes");

  LoRa.idle();
  LoRa.beginPacket();
  LoRa.write((uint8_t*)buf, n);

  bool ok = (LoRa.endPacket() == 1);
  LoRa.receive();

  Serial.println(ok ? "LoRa transmission successful" :
                       "LoRa transmission failed");

  return ok;
}

void sendEmergency(const char *trigger,const char *reason) {
  StaticJsonDocument<20> d;

  d["protocol"]="MG1";
  d["packet_id"]=String("SOS-")+DEVICE_ID+"-"+String(++seqNo);
  d["source_device_id"]=DEVICE_ID;
  d["packet_type"]="EMERGENCY";
  d["sequence_number"]=seqNo;
  d["timestamp_ms"]=millis();
  d["safety_status"]="HELP";
  d["trigger_type"]=trigger;
  d["emergency_type"]=reason;

  txDoc(d);
  buzzerStart();

  Serial.print("EMERGENCY: ");
  Serial.println(reason);
}



void sendTelemetry(float ax,float ay,float az,
                   float gx,float gy,float gz) {

  StaticJsonDocument<320> d;

  d["protocol"]="MG1";
  d["packet_id"]=String("TEL-")+DEVICE_ID+"-"+String(++seqNo);
  d["source_device_id"]=DEVICE_ID;
  d["packet_type"]="TELEMETRY";
  d["sequence_number"]=seqNo;
  d["safety_status"]="SAFE";

  JsonObject s=d.createNestedObject("mpu6050");

  s["ax"]=ax;
  s["ay"]=ay;
  s["az"]=az;
  s["gx"]=gx;
  s["gy"]=gy;
  s["gz"]=gz;

  Serial.print("Telemetry JSON size: ");
  Serial.println(measureJson(d));

  txDoc(d);
}



// ---------------- COMMAND RECEIVING ----------------

void receiveCommands() {
  int n=LoRa.parsePacket();
  if (!n) return;

  String raw;
  while (LoRa.available())
    raw+=(char)LoRa.read();

  StaticJsonDocument<200> d;

  if (deserializeJson(d,raw)) {
    LoRa.receive();
    return;
  }

  const char *kind=d["kind"]|"";
  const char *target=d["target_device_id"]|"";
  uint32_t cid=d["command_id"]|0;

  if (!strcmp(kind,"BUZZER_COMMAND") &&
      (!strcmp(target,DEVICE_ID)||!strcmp(target,"ALL")) &&
      cid && cid!=lastCmd) {

    lastCmd=cid;
    buzzerStart();

    StaticJsonDocument<180> a;

    a["protocol"]="MG1";
    a["packet_id"]=String("ACK-")+DEVICE_ID+"-"+String(cid);
    a["source_device_id"]=DEVICE_ID;
    a["packet_type"]="ACK";
    a["sequence_number"]=++seqNo;
    a["timestamp_ms"]=millis();
    a["command_id"]=cid;
    a["command_status"]="EXECUTED";

    txDoc(a);
  }

  LoRa.receive();
}

// ---------------- SOS BUTTON ----------------


void buttonService() {
  bool r = digitalRead(SOS_PIN);

  if (r != prevButton)
    debounceAt = millis();

  if (millis() - debounceAt > 40 && r != stableButton) {
    stableButton = r;

    // Button pressed (INPUT_PULLUP means LOW = pressed)
    if (stableButton == LOW) {
      Serial.println("SOS BUTTON PRESSED!");

      // Turn buzzer ON immediately
      buzzerStart(BUZZER_MS);

      // Send emergency packet
      sendEmergency("WRISTBAND_BUTTON", "GENERAL_HELP");
    }
  }

  prevButton = r;
}

// ---------------- FALL DETECTION ----------------

void fallService(float ax,float ay,float az,
                 float gx,float gy,float gz) {

  float am=sqrtf(ax*ax+ay*ay+az*az);
  float gm=sqrtf(gx*gx+gy*gy+gz*gz);

  filteredA=.85f*filteredA+.15f*am;

  if (am>24.0f && gm>5.0f) {
    fallCandidate=true;
    impactAt=millis();
    Serial.println("Possible fall impact detected");
  }

  if (fallCandidate && millis()-impactAt>1800) {

    if (fabsf(filteredA-9.81f)<1.7f &&
        millis()-lastFall>30000) {

      lastFall=millis();
      sendEmergency("AUTO_HARDWARE","POSSIBLE_FALL");
    }

    fallCandidate=false;
  }
}

// ---------------- SETUP ----------------

void setup() {
  Serial.begin(115200);
  delay(1000);

  randomSeed(esp_random());

  pinMode(SOS_PIN,INPUT_PULLUP);
  pinMode(BUZZER_PIN,OUTPUT);
  digitalWrite(BUZZER_PIN,LOW);

  Serial.println();
  Serial.println("Starting MG-001...");

  mpuOK=mpuInitialize();

  SPI.begin(LORA_SCK,LORA_MISO,LORA_MOSI,LORA_SS);
  LoRa.setPins(LORA_SS,LORA_RST,LORA_DIO0);

  if (!LoRa.begin(RF_HZ)) {
    Serial.println("LoRa init failed!");
    while (true) delay(1000);
  }

  LoRa.setSpreadingFactor(7);
  LoRa.setSignalBandwidth(125E3);
  LoRa.setCodingRate4(5);
  LoRa.setSyncWord(0x12);
  LoRa.enableCrc();
  LoRa.receive();

  lastTx=millis();

  Serial.println("-------------------------");
  Serial.printf("%s ready at 433 MHz\n",DEVICE_ID);
  Serial.print("MPU6500 status: ");
  Serial.println(mpuOK ? "OK" : "NOT DETECTED");
  Serial.println("LoRa status: OK");
  Serial.println("SOS button: READY");
  Serial.println("-------------------------");
}

// ---------------- MAIN LOOP ----------------

void loop() {
  buzzerService();
  buttonService();
  receiveCommands();

  if (mpuOK) {
    float ax,ay,az,gx,gy,gz;

    if (readMPU(ax,ay,az,gx,gy,gz)) {

      fallService(ax,ay,az,gx,gy,gz);

      if (millis()-lastTx>=TELEMETRY_MS) {
        lastTx=millis();

        sendTelemetry(ax,ay,az,gx,gy,gz);

        Serial.printf(
          "ACC: %.2f, %.2f, %.2f | GYRO: %.2f, %.2f, %.2f\n",
          ax,ay,az,gx,gy,gz
        );
      }
    }
  }

  delay(4);
}
