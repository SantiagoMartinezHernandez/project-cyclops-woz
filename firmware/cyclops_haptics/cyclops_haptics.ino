/*
 * Project Cyclops — BLE Haptic Glasses Firmware
 * Target Board: DFRobot Beetle ESP32-C3 (DFR0868)
 * University of Fribourg · User Centered Design (HS26) · VCNL
 *
 * Hardware:
 *   - Left coin ERM motor driver  -> GPIO 6 (via NPN/MOSFET low-side switch + flyback diode)
 *   - Right coin ERM motor driver -> GPIO 7 (via NPN/MOSFET low-side switch + flyback diode)
 *   - Onboard status LED          -> GPIO 10
 *   - Temple tap capacitive sensor -> GPIO 3 (TTP223 active HIGH by default; see TAP_ACTIVE_HIGH)
 *   - Optional battery divider    -> GPIO 0 (set ENABLE_BATTERY_ADC 1 if 100k/100k divider fitted)
 *
 * BLE Protocol (matches js/ble.js identically):
 *   Device Name : "Cyclops-Glasses"
 *   Service     : 19b10000-e8f2-537e-4f6c-d104768a1214
 *   CMD Char    : 19b10001-e8f2-537e-4f6c-d104768a1214 (WRITE | WRITE_NR)
 *   STATUS Char : 19b10002-e8f2-537e-4f6c-d104768a1214 (READ | NOTIFY)
 *
 *   CMD Packet (5 bytes):
 *     [0] cmdType         : 0x00 = STOP, 0x01 = Timed Pattern Pulse, 0x02 = Continuous (5s watchdog),
 *                           0x03 = Configure Tap Haptic Tick [0x03, enabled(0|1), intensity(0..255), dur_x10ms, side(0=R,1=L,2=Both)]
 *     [1] leftIntensity   : 0..255 PWM
 *     [2] rightIntensity  : 0..255 PWM
 *     [3] duration_x10ms  : 1..255 -> 10ms..2550ms
 *     [4] patternId       : 0=Solid, 1=DoubleTap, 2=TripleWarn, 3=RampUp, 4=Heartbeat, 5=SweepLR, 6=SweepRL
 *
 *   STATUS Packet (4 bytes):
 *     [0] batteryPct      : 0..100, or 255 if battery ADC disabled
 *     [1] leftPwm         : current applied left PWM (0..255)
 *     [2] rightPwm        : current applied right PWM (0..255)
 *     [3] tapEventCounter : increments on optional physical temple tap
 */

#include <Arduino.h>
// Include RTOS.h before BLEDevice.h so Arduino Cloud / IDE selects Espressif's built-in
// ESP32 BLE library instead of the legacy standalone ESP32_BLE_Arduino_1.0.1 library.
#include <RTOS.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>

// ==================== USER CONFIGURATION ====================
#define LEFT_MOTOR_PIN      6
#define RIGHT_MOTOR_PIN     7
#define STATUS_LED_PIN      10
#define TAP_SENSOR_PIN      3
#define TAP_ACTIVE_HIGH     1     // 1 = Capacitive touch sensor (e.g., TTP223 active HIGH); 0 = Mechanical button to GND
#define TAP_COOLDOWN_MS     220   // Cooldown between consecutive tap detections
#define BATTERY_ADC_PIN     0

#define ENABLE_BATTERY_ADC  0     // Set to 1 if a 100k/100k voltage divider is wired from BAT+ to GPIO 0
#define BOOT_HAPTIC_TEST    1     // Set to 0 to disable startup double-pulse check

#define PWM_FREQ_HZ         300
#define PWM_RES_BITS        8
#define LEFT_PWM_CH         0
#define RIGHT_PWM_CH        1

#define KICKSTART_MS        25    // Brief 100% pulse when starting ERM coin motor at low duty (<180)
#define KICKSTART_THRESHOLD 180
#define WATCHDOG_TIMEOUT_MS 5000  // Safety auto-cut for continuous mode

#define DEVICE_NAME         "Cyclops-Glasses"
#define SERVICE_UUID        "19b10000-e8f2-537e-4f6c-d104768a1214"
#define CMD_CHAR_UUID       "19b10001-e8f2-537e-4f6c-d104768a1214"
#define STATUS_CHAR_UUID    "19b10002-e8f2-537e-4f6c-d104768a1214"

// ==================== COMPATIBLE PWM HELPERS ====================
void setupPwmPin(uint8_t pin, uint8_t channel) {
#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
  ledcAttach(pin, PWM_FREQ_HZ, PWM_RES_BITS);
  ledcWrite(pin, 0);
#else
  ledcSetup(channel, PWM_FREQ_HZ, PWM_RES_BITS);
  ledcAttachPin(pin, channel);
  ledcWrite(channel, 0);
#endif
}

void writePwmPin(uint8_t pin, uint8_t channel, uint8_t duty) {
#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
  ledcWrite(pin, duty);
#else
  ledcWrite(channel, duty);
#endif
}

// ==================== SHARED STATE ====================
BLEServer* pServer = nullptr;
BLECharacteristic* pStatusChar = nullptr;

volatile bool deviceConnected = false;
volatile bool prevDeviceConnected = false;

// Incoming command staging (written by BLE callback, consumed safely in loop)
volatile bool newCmdPending = false;
volatile uint8_t pendingCmd[5] = {0, 0, 0, 0, 0};

// Active haptic engine state
struct HapticState {
  bool active = false;
  uint8_t cmdType = 0;
  uint8_t targetLeft = 0;
  uint8_t targetRight = 0;
  uint32_t startMs = 0;
  uint32_t durationMs = 0;
  uint8_t patternId = 0;

  uint8_t currentLeft = 0;
  uint8_t currentRight = 0;
  uint32_t leftKickUntil = 0;
  uint32_t rightKickUntil = 0;
} haptic;

// Tap switch & status state
uint8_t tapCounter = 0;
int lastTapReading = TAP_ACTIVE_HIGH ? LOW : HIGH;
uint32_t lastTapDebounceMs = 0;
uint32_t lastTapTriggerMs = 0;
bool tapHapticEnabled = false;
uint8_t tapHapticIntensity = 155;
uint32_t tapHapticDurationMs = 80;
uint8_t tapHapticSide = 0; // 0 = Right, 1 = Left, 2 = Both
uint32_t lastStatusNotifyMs = 0;
uint32_t lastLedToggleMs = 0;
bool ledState = false;

// ==================== MOTOR OUTPUT WITH ERM KICKSTART ====================
void applyMotorOutputs(uint8_t desiredLeft, uint8_t desiredRight, uint32_t nowMs) {
  if (desiredLeft > 0 && haptic.currentLeft == 0 && desiredLeft < KICKSTART_THRESHOLD) {
    haptic.leftKickUntil = nowMs + KICKSTART_MS;
  }
  if (desiredRight > 0 && haptic.currentRight == 0 && desiredRight < KICKSTART_THRESHOLD) {
    haptic.rightKickUntil = nowMs + KICKSTART_MS;
  }

  uint8_t outLeft = (desiredLeft > 0 && nowMs < haptic.leftKickUntil) ? 255 : desiredLeft;
  uint8_t outRight = (desiredRight > 0 && nowMs < haptic.rightKickUntil) ? 255 : desiredRight;

  if (desiredLeft == 0) haptic.leftKickUntil = 0;
  if (desiredRight == 0) haptic.rightKickUntil = 0;

  haptic.currentLeft = desiredLeft;
  haptic.currentRight = desiredRight;

  writePwmPin(LEFT_MOTOR_PIN, LEFT_PWM_CH, outLeft);
  writePwmPin(RIGHT_MOTOR_PIN, RIGHT_PWM_CH, outRight);
}

void stopMotorsImmediately() {
  haptic.active = false;
  haptic.cmdType = 0;
  haptic.targetLeft = 0;
  haptic.targetRight = 0;
  haptic.leftKickUntil = 0;
  haptic.rightKickUntil = 0;
  haptic.currentLeft = 0;
  haptic.currentRight = 0;
  writePwmPin(LEFT_MOTOR_PIN, LEFT_PWM_CH, 0);
  writePwmPin(RIGHT_MOTOR_PIN, RIGHT_PWM_CH, 0);
}

// ==================== NON-BLOCKING PATTERN ENGINE ====================
void evaluatePattern(uint32_t nowMs) {
  if (!haptic.active) return;

  uint32_t elapsed = nowMs - haptic.startMs;

  if (haptic.cmdType == 0x02) {
    // Continuous mode with 5s safety watchdog
    if (elapsed >= WATCHDOG_TIMEOUT_MS) {
      stopMotorsImmediately();
      return;
    }
    applyMotorOutputs(haptic.targetLeft, haptic.targetRight, nowMs);
    return;
  }

  // Timed pulse mode (0x01)
  if (elapsed >= haptic.durationMs || haptic.durationMs == 0) {
    stopMotorsImmediately();
    return;
  }

  float progress = (float)elapsed / (float)haptic.durationMs; // 0.0 -> 1.0
  uint8_t outL = 0;
  uint8_t outR = 0;

  switch (haptic.patternId) {
    case 1: {
      // Double Tap: ON (0..0.32), OFF (0.32..0.52), ON (0.52..1.0)
      bool on = (progress < 0.32f) || (progress >= 0.52f);
      outL = on ? haptic.targetLeft : 0;
      outR = on ? haptic.targetRight : 0;
      break;
    }
    case 2: {
      // Triple Warning: 3 crisp bursts
      bool on = (progress < 0.24f) ||
                (progress >= 0.38f && progress < 0.62f) ||
                (progress >= 0.76f);
      outL = on ? haptic.targetLeft : 0;
      outR = on ? haptic.targetRight : 0;
      break;
    }
    case 3: {
      // Ramp Up: 35% -> 100% of target intensity
      float scale = 0.35f + 0.65f * progress;
      outL = (uint8_t)(haptic.targetLeft * scale);
      outR = (uint8_t)(haptic.targetRight * scale);
      break;
    }
    case 4: {
      // Heartbeat: lub-dub
      bool on = (progress < 0.18f) || (progress >= 0.28f && progress < 0.50f);
      float scale = (progress < 0.18f) ? 0.80f : 1.0f;
      outL = on ? (uint8_t)(haptic.targetLeft * scale) : 0;
      outR = on ? (uint8_t)(haptic.targetRight * scale) : 0;
      break;
    }
    case 5: {
      // Sweep Left -> Right
      float wL = max(0.0f, 1.0f - (progress * 1.45f));
      float wR = min(1.0f, max(0.0f, (progress - 0.30f) * 1.45f));
      uint8_t base = max(haptic.targetLeft, haptic.targetRight);
      outL = (uint8_t)(base * wL);
      outR = (uint8_t)(base * wR);
      break;
    }
    case 6: {
      // Sweep Right -> Left
      float wR = max(0.0f, 1.0f - (progress * 1.45f));
      float wL = min(1.0f, max(0.0f, (progress - 0.30f) * 1.45f));
      uint8_t base = max(haptic.targetLeft, haptic.targetRight);
      outL = (uint8_t)(base * wL);
      outR = (uint8_t)(base * wR);
      break;
    }
    case 0:
    default: {
      // Solid Pulse
      outL = haptic.targetLeft;
      outR = haptic.targetRight;
      break;
    }
  }

  applyMotorOutputs(outL, outR, nowMs);
}

// ==================== BLE CALLBACKS (NON-BLOCKING) ====================
class ServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer* server) override {
    deviceConnected = true;
  }

  void onDisconnect(BLEServer* server) override {
    deviceConnected = false;
    // Safety: immediately flag stop (cleared in loop as well)
    pendingCmd[0] = 0x00;
    pendingCmd[1] = 0;
    pendingCmd[2] = 0;
    pendingCmd[3] = 0;
    pendingCmd[4] = 0;
    newCmdPending = true;
  }
};

class CmdCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic* pCharacteristic) override {
    uint8_t* data = pCharacteristic->getData();
    size_t len = pCharacteristic->getLength();
    if (data != nullptr && len >= 1) {
      pendingCmd[0] = data[0];
      pendingCmd[1] = len >= 2 ? data[1] : 0;
      pendingCmd[2] = len >= 3 ? data[2] : 0;
      pendingCmd[3] = len >= 4 ? data[3] : 25;
      pendingCmd[4] = len >= 5 ? data[4] : 0;
      newCmdPending = true;
    }
  }
};

uint8_t readBatteryPercent() {
#if ENABLE_BATTERY_ADC
  uint32_t mv = analogReadMilliVolts(BATTERY_ADC_PIN) * 2; // assumes 1:1 divider
  if (mv <= 3300) return 0;
  if (mv >= 4180) return 100;
  return (uint8_t)map((long)mv, 3300L, 4180L, 0L, 100L);
#else
  return 255; // N/A (voltage divider not connected)
#endif
}

void sendStatusNotification(uint32_t nowMs) {
  if (!deviceConnected || pStatusChar == nullptr) return;
  uint8_t pkt[4] = {
    readBatteryPercent(),
    haptic.currentLeft,
    haptic.currentRight,
    tapCounter
  };
  pStatusChar->setValue(pkt, 4);
  pStatusChar->notify();
  lastStatusNotifyMs = nowMs;
}

// ==================== SETUP & MAIN LOOP ====================
void setup() {
  Serial.begin(115200);
  pinMode(STATUS_LED_PIN, OUTPUT);
  digitalWrite(STATUS_LED_PIN, LOW);
  pinMode(TAP_SENSOR_PIN, TAP_ACTIVE_HIGH ? INPUT_PULLDOWN : INPUT_PULLUP);

  setupPwmPin(LEFT_MOTOR_PIN, LEFT_PWM_CH);
  setupPwmPin(RIGHT_MOTOR_PIN, RIGHT_PWM_CH);

#if BOOT_HAPTIC_TEST
  // Brief non-intrusive boot check so researcher confirms wiring & battery
  writePwmPin(LEFT_MOTOR_PIN, LEFT_PWM_CH, 150);
  delay(90);
  writePwmPin(LEFT_MOTOR_PIN, LEFT_PWM_CH, 0);
  delay(60);
  writePwmPin(RIGHT_MOTOR_PIN, RIGHT_PWM_CH, 150);
  delay(90);
  writePwmPin(RIGHT_MOTOR_PIN, RIGHT_PWM_CH, 0);
#endif

  BLEDevice::init(DEVICE_NAME);
  pServer = BLEDevice::createServer();
  pServer->setCallbacks(new ServerCallbacks());

  BLEService* pService = pServer->createService(SERVICE_UUID);

  BLECharacteristic* pCmdChar = pService->createCharacteristic(
    CMD_CHAR_UUID,
    BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR
  );
  pCmdChar->setCallbacks(new CmdCallbacks());

  pStatusChar = pService->createCharacteristic(
    STATUS_CHAR_UUID,
    BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY
  );
  pStatusChar->addDescriptor(new BLE2902());
  uint8_t initPkt[4] = { readBatteryPercent(), 0, 0, 0 };
  pStatusChar->setValue(initPkt, 4);

  pService->start();

  BLEAdvertising* pAdvertising = BLEDevice::getAdvertising();
  pAdvertising->addServiceUUID(SERVICE_UUID);
  pAdvertising->setScanResponse(true);
  pAdvertising->setMinPreferred(0x06);
  pAdvertising->setMinPreferred(0x12);
  BLEDevice::startAdvertising();

  Serial.println("Cyclops-Glasses BLE Haptics Ready.");
}

void loop() {
  uint32_t nowMs = millis();

  // 1. Handle BLE connection state transitions
  if (!deviceConnected && prevDeviceConnected) {
    stopMotorsImmediately();
    BLEDevice::startAdvertising();
    Serial.println("BLE disconnected -> advertising restarted.");
    prevDeviceConnected = false;
  }
  if (deviceConnected && !prevDeviceConnected) {
    prevDeviceConnected = true;
    sendStatusNotification(nowMs);
    Serial.println("BLE client connected.");
  }

  // 2. Consume incoming BLE command atomically
  if (newCmdPending) {
    noInterrupts();
    uint8_t cmd = pendingCmd[0];
    uint8_t left = pendingCmd[1];
    uint8_t right = pendingCmd[2];
    uint8_t durUnits = pendingCmd[3];
    uint8_t pat = pendingCmd[4];
    newCmdPending = false;
    interrupts();

    if (cmd == 0x00) {
      stopMotorsImmediately();
    } else if (cmd == 0x01 || cmd == 0x02) {
      haptic.active = true;
      haptic.cmdType = cmd;
      haptic.targetLeft = left;
      haptic.targetRight = right;
      haptic.durationMs = (uint32_t)durUnits * 10UL;
      haptic.patternId = pat;
      haptic.startMs = nowMs;
      evaluatePattern(nowMs);
    } else if (cmd == 0x03) {
      tapHapticEnabled = (left != 0);
      if (right > 0) tapHapticIntensity = right;
      if (durUnits > 0) tapHapticDurationMs = (uint32_t)durUnits * 10UL;
      tapHapticSide = pat;
    }
    sendStatusNotification(nowMs);
  }

  // 3. Update active haptic pattern
  evaluatePattern(nowMs);

  // 4. Capacitive temple tap sensor on GPIO 3
  int tapRead = digitalRead(TAP_SENSOR_PIN);
  if (tapRead != lastTapReading && (nowMs - lastTapDebounceMs) > 40) {
    lastTapDebounceMs = nowMs;
    lastTapReading = tapRead;
    bool pressed = TAP_ACTIVE_HIGH ? (tapRead == HIGH) : (tapRead == LOW);
    if (pressed && (nowMs - lastTapTriggerMs) >= TAP_COOLDOWN_MS) {
      lastTapTriggerMs = nowMs;
      tapCounter++;
      Serial.printf("Capacitive temple tap #%u (haptic=%s)\n", tapCounter, tapHapticEnabled ? "ON" : "OFF");
      if (tapHapticEnabled && !haptic.active) {
        haptic.active = true;
        haptic.cmdType = 0x01;
        haptic.targetLeft = (tapHapticSide == 1 || tapHapticSide == 2) ? tapHapticIntensity : 0;
        haptic.targetRight = (tapHapticSide == 0 || tapHapticSide == 2) ? tapHapticIntensity : 0;
        haptic.durationMs = tapHapticDurationMs;
        haptic.patternId = 0;
        haptic.startMs = nowMs;
        evaluatePattern(nowMs);
      }
      sendStatusNotification(nowMs);
    }
  }

  // 5. Periodic status telemetry (every 1000ms while connected)
  if (deviceConnected && (nowMs - lastStatusNotifyMs) >= 1000) {
    sendStatusNotification(nowMs);
  }

  // 6. Status LED heartbeat (solid when connected, slow blink when advertising)
  if (deviceConnected) {
    digitalWrite(STATUS_LED_PIN, HIGH);
  } else if ((nowMs - lastLedToggleMs) >= 500) {
    lastLedToggleMs = nowMs;
    ledState = !ledState;
    digitalWrite(STATUS_LED_PIN, ledState ? HIGH : LOW);
  }

  delay(5);
}
