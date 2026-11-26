# DFRobot Beetle ESP32-C3 (DFR0868) — MicroPython Wiring & Flash Guide

This guide covers wiring two 3 V ERM coin vibration motors and a single-cell 3.7 V LiPo battery to the **DFRobot Beetle ESP32-C3**, flashing **MicroPython**, and uploading `firmware/micropython/main.py`.

---

## 1. Electrical Safety Warning (Do NOT Drive Coin Motors Directly From GPIOs!)

Coin micro-vibration motors typically draw **60–90 mA** at 3.3 V (with startup spikes over 100 mA), whereas ESP32-C3 GPIO pins are rated for **20–40 mA** max. Connecting a motor directly to GPIO 6 or GPIO 7 can brown out the MCU, cause BLE disconnects, or permanently damage the GPIO driver.

Use a simple **low-side transistor/MOSFET switch + flyback diode** for each motor:
- **Transistor / MOSFET (x2):** `2N2222` / `S8050` NPN (with a `1 kΩ` base resistor) **OR** a logic-level N-MOSFET (`2N7002` or `AO3400`, with a `100 Ω` gate resistor + `10 kΩ` pull-down).
- **Flyback Diode (x2):** `1N4148` or `1N5819` across each motor (cathode/stripe to `+3.3V` or `BAT+`, anode to collector/drain) to clamp inductive kickback spikes.

---

## 2. Wiring Diagram

```text
   Beetle ESP32-C3 (DFR0868)
  +-------------------------+
  | USB-C (Charges LiPo)    |
  |                         |
  | BAT+  o-----------------+---> (+) 3.7V LiPo Battery (150-350 mAh)
  | GND   o-----------------+---> (-) 3.7V LiPo Battery + Common GND
  |                         |
  | 3V3   o---+-------------+---> Motor Power Rail (+)
  |           |             |
  |           +-[1N4148 K]--+     (Stripe/cathode toward 3V3)
  |           |             |
  |         ( + ) Left Coin |
  |         ( - ) Motor     |
  |           |             |
  |           +-[1N4148 A]--+
  |           |             |
  |           C (Collector / Drain)
  | GPIO 6 o--[1kΩ]--B (Base / Gate)   [NPN 2N2222 or AO3400]
  |           E (Emitter / Source) ---> GND
  |                         |
  | GPIO 7 o--[1kΩ]--B ---> Same driver circuit for Right Coin Motor
  |                         |
  | GPIO 3 o---------------> Optional Temple Tap Tactile Switch -> GND
  | GPIO 10 (Onboard LED) -> Status: 1 Hz Blink = Advertising, Solid = BLE Connected
  +-------------------------+
```

### Battery & Charging Notes
- Solder the 3.7 V LiPo battery (`+` to `BAT+`, `-` to `GND`).
- The Beetle ESP32-C3 includes an onboard **TP4057** Li-ion charger (~400 mA). Plugging in USB-C powers the board and automatically charges the battery.
- When unplugged from USB-C, the board seamlessly runs off the LiPo battery.

---

## 3. Flashing MicroPython & Uploading `main.py`

### Option A: Thonny IDE (Easiest)
1. Download the official **`ESP32_GENERIC_C3`** `.bin` firmware from [micropython.org/download/ESP32_GENERIC_C3/](https://micropython.org/download/ESP32_GENERIC_C3/).
2. Open **Thonny** → **Run** → **Configure interpreter…** → choose **MicroPython (ESP32)** → click **Install or update MicroPython (esptool)** and flash the `.bin` to your Beetle's COM port.
3. Open `firmware/micropython/main.py` in Thonny and click **File → Save copy… → MicroPython device**, saving it as **`/main.py`** on the Beetle.
4. Press the **RST** button on the Beetle.

### Option B: CLI (`esptool` + `mpremote`)
```bash
# 1. Flash MicroPython firmware (replace COM5 and firmware .bin filename)
python -m esptool --chip esp32c3 --port COM5 erase_flash
python -m esptool --chip esp32c3 --port COM5 --baud 460800 write_flash -z 0x0 ESP32_GENERIC_C3-*.bin

# 2. Copy main.py to the Beetle and reset
python -m mpremote connect COM5 fs cp firmware/micropython/main.py :main.py + reset
```

### Troubleshooting Boot / Flash Mode (GPIO 9)
If the Beetle ESP32-C3 does not show up or fails to flash:
1. Hold **BOOT (GPIO 9)** low (or connect `GPIO 9` to `GND` with a jumper).
2. Momentarily press **RST** (or bridge `RST` to `GND`).
3. Release `GPIO 9` and run the flash command.
4. Press **RST** after flashing finishes.

*(An optional legacy Arduino sketch is also kept in `firmware/cyclops_haptics/cyclops_haptics.ino`, though MicroPython is the recommended firmware.)*

---

## 4. Verifying BLE Connection
1. Power the Beetle (USB-C or LiPo). You should feel a brief Left-then-Right startup self-test pulse (`BOOT_HAPTIC_TEST = True`), and the onboard blue LED (`GPIO 10`) will blink at 1 Hz.
2. Launch `start_platform.bat` and open `http://127.0.0.1:8080` in **Google Chrome** or **Microsoft Edge**.
3. Click **`BLE: Demo Mode`** in the top bar and select **`Cyclops-Glasses`**.
4. Once paired, the onboard LED turns solid and the top bar shows `BLE: Connected`.
