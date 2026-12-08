"""
Project Cyclops — BLE Haptic Glasses Firmware (MicroPython)
Target Board: DFRobot Beetle ESP32-C3 (DFR0868)
University of Fribourg · User Centered Design (HS26) · VCNL

Hardware Pinout:
  - LEFT_MOTOR_PIN  = GPIO 6  (via NPN/MOSFET low-side switch + flyback diode)
  - RIGHT_MOTOR_PIN = GPIO 7  (via NPN/MOSFET low-side switch + flyback diode)
  - STATUS_LED_PIN  = GPIO 10 (Beetle onboard LED: 1 Hz blink = advertising, solid = connected)
  - TAP_SENSOR_PIN  = GPIO 3  (optional tactile temple tap switch -> GND, PULL_UP)
  - BATTERY_ADC_PIN = GPIO 0  (optional 100k/100k divider; set ENABLE_BATTERY_ADC = True)

BLE Protocol (matches js/ble.js identically):
  - Device Name : "Cyclops-Glasses"
  - Service     : 19b10000-e8f2-537e-4f6c-d104768a1214
  - CMD Char    : 19b10001-e8f2-537e-4f6c-d104768a1214 (WRITE | WRITE_NO_RESPONSE)
  - STATUS Char : 19b10002-e8f2-537e-4f6c-d104768a1214 (READ | NOTIFY)
    
  CMD Packet (5 bytes):
    [0] cmd_type        : 0x00 = STOP, 0x01 = Timed Pattern Pulse, 0x02 = Continuous (5s watchdog)
    [1] left_intensity  : 0..255 PWM
    [2] right_intensity : 0..255 PWM
    [3] duration_x10ms  : 1..255 -> 10ms..2550ms
    [4] pattern_id      : 0=Solid, 1=DoubleTap, 2=TripleWarn, 3=RampUp, 4=Heartbeat, 5=SweepLR, 6=SweepRL

  STATUS Packet (4 bytes):
    [0] battery_pct       : 0..100, or 255 if battery ADC disabled
    [1] left_pwm          : current applied left PWM (0..255)
    [2] right_pwm         : current applied right PWM (0..255)
    [3] tap_event_counter : wraps 0..255 on physical temple tap
"""

import bluetooth
import machine
import struct
import time
from micropython import const

# ==================== USER CONFIGURATION ====================
LEFT_MOTOR_PIN = 6
RIGHT_MOTOR_PIN = 7
STATUS_LED_PIN = 10
TAP_SENSOR_PIN = 3
TAP_ACTIVE_HIGH = True      # True = Capacitive touch sensor (TTP223 active HIGH); False = Mechanical switch to GND
TAP_COOLDOWN_MS = 220       # Cooldown between consecutive tap detections
BATTERY_ADC_PIN = 0

ENABLE_BATTERY_ADC = False  # Set True if a 1:1 100k/100k divider is wired from BAT+ to GPIO 0
BOOT_HAPTIC_TEST = True     # Brief Left-then-Right startup pulse to verify battery & wiring

PWM_FREQ_HZ = 300
KICKSTART_MS = 25           # Brief 100% pulse when starting ERM motor below threshold
KICKSTART_THRESHOLD = 180
WATCHDOG_TIMEOUT_MS = 5000  # Safety auto-shutoff for continuous mode (0x02)

DEVICE_NAME = "Cyclops-Glasses"
SERVICE_UUID = bluetooth.UUID("19b10000-e8f2-537e-4f6c-d104768a1214")
CMD_CHAR_UUID = bluetooth.UUID("19b10001-e8f2-537e-4f6c-d104768a1214")
STATUS_CHAR_UUID = bluetooth.UUID("19b10002-e8f2-537e-4f6c-d104768a1214")

_IRQ_CENTRAL_CONNECT = const(1)
_IRQ_CENTRAL_DISCONNECT = const(2)
_IRQ_GATTS_WRITE = const(3)

_FLAG_READ = const(0x0002)
_FLAG_WRITE_NO_RESPONSE = const(0x0004)
_FLAG_WRITE = const(0x0008)
_FLAG_NOTIFY = const(0x0010)


def _build_adv_payload(name):
    """Flags + Complete Local Name (<= 31 bytes)."""
    name_bytes = name.encode("utf-8")
    payload = bytearray()
    payload.extend(struct.pack("BB", 2, 0x01))
    payload.append(0x06)  # General Discoverable + BR/EDR Not Supported
    payload.extend(struct.pack("BB", len(name_bytes) + 1, 0x09))
    payload.extend(name_bytes)
    return bytes(payload)


def _build_scan_resp_payload(service_uuid):
    """128-bit Complete Service UUID in scan response (18 bytes <= 31)."""
    uuid_bytes = bytes(service_uuid)
    return struct.pack("BB", len(uuid_bytes) + 1, 0x07) + uuid_bytes


def _pwm_u16(val_255):
    if val_255 <= 0:
        return 0
    if val_255 >= 255:
        return 65535
    return (val_255 * 65535) // 255


class CyclopsHapticsController:
    def __init__(self):
        self.led = machine.Pin(STATUS_LED_PIN, machine.Pin.OUT, value=0)
        tap_pull = machine.Pin.PULL_DOWN if TAP_ACTIVE_HIGH else machine.Pin.PULL_UP
        self.tap_pin = machine.Pin(TAP_SENSOR_PIN, machine.Pin.IN, tap_pull)

        self.pwm_left = machine.PWM(machine.Pin(LEFT_MOTOR_PIN), freq=PWM_FREQ_HZ, duty_u16=0)
        self.pwm_right = machine.PWM(machine.Pin(RIGHT_MOTOR_PIN), freq=PWM_FREQ_HZ, duty_u16=0)

        self.adc = machine.ADC(machine.Pin(BATTERY_ADC_PIN)) if ENABLE_BATTERY_ADC else None
        if self.adc is not None:
            self.adc.atten(machine.ADC.ATTN_11DB)

        # Haptic state
        self.active = False
        self.cmd_type = 0
        self.target_left = 0
        self.target_right = 0
        self.start_ms = 0
        self.duration_ms = 0
        self.pattern_id = 0
        self.current_left = 0
        self.current_right = 0
        self.left_kick_until = 0
        self.right_kick_until = 0

        # Tap & telemetry state
        self.tap_counter = 0
        self.last_tap_val = 0 if TAP_ACTIVE_HIGH else 1
        self.last_tap_ms = 0
        self.last_tap_trigger_ms = 0
        self.tap_haptic_enabled = False
        self.tap_haptic_intensity = 155
        self.tap_haptic_duration_ms = 80
        self.tap_haptic_side = 0  # 0=Right, 1=Left, 2=Both
        self.last_notify_ms = 0
        self.last_led_ms = 0
        self.led_state = 0

        # BLE state (IRQ-safe flags consumed in main loop)
        self.conn_handle = None
        self.restart_adv = False
        self.pending_cmd = None
        self.need_notify = False

        self.ble = bluetooth.BLE()
        self.ble.active(True)
        self.ble.irq(self._irq)

        services = (
            (
                SERVICE_UUID,
                (
                    (CMD_CHAR_UUID, _FLAG_WRITE | _FLAG_WRITE_NO_RESPONSE),
                    (STATUS_CHAR_UUID, _FLAG_READ | _FLAG_NOTIFY),
                ),
            ),
        )
        ((self.cmd_handle, self.status_handle),) = self.ble.gatts_register_services(services)

        self.adv_payload = _build_adv_payload(DEVICE_NAME)
        self.resp_payload = _build_scan_resp_payload(SERVICE_UUID)
        self._write_status_char()

        if BOOT_HAPTIC_TEST:
            self._run_boot_test()

        self._start_advertising()
        print("Cyclops-Glasses MicroPython BLE Haptics Ready.")

    def _run_boot_test(self):
        self.pwm_left.duty_u16(_pwm_u16(150))
        time.sleep_ms(90)
        self.pwm_left.duty_u16(0)
        time.sleep_ms(60)
        self.pwm_right.duty_u16(_pwm_u16(150))
        time.sleep_ms(90)
        self.pwm_right.duty_u16(0)

    def _start_advertising(self):
        self.ble.gap_advertise(100_000, adv_data=self.adv_payload, resp_data=self.resp_payload)

    def _irq(self, event, data):
        if event == _IRQ_CENTRAL_CONNECT:
            conn_handle, _, _ = data
            self.conn_handle = conn_handle
            self.need_notify = True
        elif event == _IRQ_CENTRAL_DISCONNECT:
            self.conn_handle = None
            self.pending_cmd = (0x00, 0, 0, 0, 0)
            self.restart_adv = True
        elif event == _IRQ_GATTS_WRITE:
            conn_handle, value_handle = data
            if value_handle == self.cmd_handle:
                raw = self.ble.gatts_read(self.cmd_handle)
                if raw and len(raw) >= 1:
                    b0 = raw[0]
                    b1 = raw[1] if len(raw) >= 2 else 0
                    b2 = raw[2] if len(raw) >= 3 else 0
                    b3 = raw[3] if len(raw) >= 4 else 25
                    b4 = raw[4] if len(raw) >= 5 else 0
                    self.pending_cmd = (b0, b1, b2, b3, b4)

    def _read_battery_pct(self):
        if self.adc is None:
            return 255
        mv = (self.adc.read_uv() // 1000) * 2
        if mv <= 3300:
            return 0
        if mv >= 4180:
            return 100
        return ((mv - 3300) * 100) // (4180 - 3300)

    def _write_status_char(self):
        pkt = struct.pack(
            "BBBB",
            self._read_battery_pct(),
            self.current_left,
            self.current_right,
            self.tap_counter & 0xFF,
        )
        self.ble.gatts_write(self.status_handle, pkt)
        return pkt

    def _notify_status(self, now_ms):
        pkt = self._write_status_char()
        if self.conn_handle is not None:
            try:
                self.ble.gatts_notify(self.conn_handle, self.status_handle, pkt)
            except OSError:
                pass
            self.last_notify_ms = now_ms

    def stop_motors(self):
        self.active = False
        self.cmd_type = 0
        self.target_left = 0
        self.target_right = 0
        self.current_left = 0
        self.current_right = 0
        self.left_kick_until = 0
        self.right_kick_until = 0
        self.pwm_left.duty_u16(0)
        self.pwm_right.duty_u16(0)

    def _apply_motors(self, desired_left, desired_right, now_ms):
        if desired_left > 0 and self.current_left == 0 and desired_left < KICKSTART_THRESHOLD:
            self.left_kick_until = time.ticks_add(now_ms, KICKSTART_MS)
        if desired_right > 0 and self.current_right == 0 and desired_right < KICKSTART_THRESHOLD:
            self.right_kick_until = time.ticks_add(now_ms, KICKSTART_MS)

        out_left = (
            255
            if desired_left > 0 and time.ticks_diff(self.left_kick_until, now_ms) > 0
            else desired_left
        )
        out_right = (
            255
            if desired_right > 0 and time.ticks_diff(self.right_kick_until, now_ms) > 0
            else desired_right
        )

        if desired_left == 0:
            self.left_kick_until = 0
        if desired_right == 0:
            self.right_kick_until = 0

        self.current_left = desired_left
        self.current_right = desired_right
        self.pwm_left.duty_u16(_pwm_u16(out_left))
        self.pwm_right.duty_u16(_pwm_u16(out_right))

    def _evaluate_pattern(self, now_ms):
        if not self.active:
            return

        elapsed = time.ticks_diff(now_ms, self.start_ms)

        if self.cmd_type == 0x02:
            if elapsed >= WATCHDOG_TIMEOUT_MS:
                self.stop_motors()
                return
            self._apply_motors(self.target_left, self.target_right, now_ms)
            return

        if self.duration_ms <= 0 or elapsed >= self.duration_ms:
            self.stop_motors()
            return

        progress = elapsed / self.duration_ms
        out_l = 0
        out_r = 0
        pat = self.pattern_id

        if pat == 1:
            # Double Tap
            on = (progress < 0.32) or (progress >= 0.52)
            out_l = self.target_left if on else 0
            out_r = self.target_right if on else 0
        elif pat == 2:
            # Triple Warning
            on = (
                (progress < 0.24)
                or (0.38 <= progress < 0.62)
                or (progress >= 0.76)
            )
            out_l = self.target_left if on else 0
            out_r = self.target_right if on else 0
        elif pat == 3:
            # Ramp Up
            scale = 0.35 + 0.65 * progress
            out_l = int(self.target_left * scale)
            out_r = int(self.target_right * scale)
        elif pat == 4:
            # Heartbeat
            on = (progress < 0.18) or (0.28 <= progress < 0.50)
            scale = 0.80 if progress < 0.18 else 1.0
            out_l = int(self.target_left * scale) if on else 0
            out_r = int(self.target_right * scale) if on else 0
        elif pat == 5:
            # Sweep Left -> Right
            base = max(self.target_left, self.target_right)
            w_l = max(0.0, 1.0 - (progress * 1.45))
            w_r = min(1.0, max(0.0, (progress - 0.30) * 1.45))
            out_l = int(base * w_l)
            out_r = int(base * w_r)
        elif pat == 6:
            # Sweep Right -> Left
            base = max(self.target_left, self.target_right)
            w_r = max(0.0, 1.0 - (progress * 1.45))
            w_l = min(1.0, max(0.0, (progress - 0.30) * 1.45))
            out_l = int(base * w_l)
            out_r = int(base * w_r)
        else:
            # 0 = Solid Pulse
            out_l = self.target_left
            out_r = self.target_right

        self._apply_motors(out_l, out_r, now_ms)

    def run(self):
        while True:
            now_ms = time.ticks_ms()

            if self.restart_adv:
                self.restart_adv = False
                self.stop_motors()
                self._start_advertising()
                print("BLE disconnected -> advertising restarted.")

            if self.need_notify:
                self.need_notify = False
                self._notify_status(now_ms)
                print("BLE client connected.")

            cmd_pkt = self.pending_cmd
            if cmd_pkt is not None:
                self.pending_cmd = None
                cmd, left, right, dur_units, pat = cmd_pkt
                if cmd == 0x00:
                    self.stop_motors()
                elif cmd in (0x01, 0x02):
                    self.active = True
                    self.cmd_type = cmd
                    self.target_left = left
                    self.target_right = right
                    self.duration_ms = dur_units * 10
                    self.pattern_id = pat
                    self.start_ms = now_ms
                    self._evaluate_pattern(now_ms)
                elif cmd == 0x03:
                    self.tap_haptic_enabled = (left != 0)
                    if right > 0:
                        self.tap_haptic_intensity = right
                    if dur_units > 0:
                        self.tap_haptic_duration_ms = dur_units * 10
                    self.tap_haptic_side = pat
                self._notify_status(now_ms)

            self._evaluate_pattern(now_ms)

            # Capacitive temple tap sensor on GPIO 3
            tap_val = self.tap_pin.value()
            if tap_val != self.last_tap_val and time.ticks_diff(now_ms, self.last_tap_ms) > 40:
                self.last_tap_ms = now_ms
                self.last_tap_val = tap_val
                pressed = (tap_val == 1) if TAP_ACTIVE_HIGH else (tap_val == 0)
                if pressed and time.ticks_diff(now_ms, self.last_tap_trigger_ms) >= TAP_COOLDOWN_MS:
                    self.last_tap_trigger_ms = now_ms
                    self.tap_counter = (self.tap_counter + 1) & 0xFF
                    if self.tap_haptic_enabled and not self.active:
                        self.active = True
                        self.cmd_type = 0x01
                        self.target_left = self.tap_haptic_intensity if self.tap_haptic_side in (1, 2) else 0
                        self.target_right = self.tap_haptic_intensity if self.tap_haptic_side in (0, 2) else 0
                        self.duration_ms = self.tap_haptic_duration_ms
                        self.pattern_id = 0
                        self.start_ms = now_ms
                        self._evaluate_pattern(now_ms)
                    self._notify_status(now_ms)

            # Periodic telemetry (every 1000 ms)
            if self.conn_handle is not None and time.ticks_diff(now_ms, self.last_notify_ms) >= 1000:
                self._notify_status(now_ms)

            # Status LED: solid when connected, 1 Hz blink when advertising
            if self.conn_handle is not None:
                self.led.value(1)
            elif time.ticks_diff(now_ms, self.last_led_ms) >= 500:
                self.last_led_ms = now_ms
                self.led_state = 1 - self.led_state
                self.led.value(self.led_state)

            time.sleep_ms(5)


def main():
    ctrl = CyclopsHapticsController()
    try:
        ctrl.run()
    finally:
        ctrl.stop_motors()


if __name__ == "__main__":
    main()
