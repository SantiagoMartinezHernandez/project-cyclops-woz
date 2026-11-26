# Project Cyclops — Wizard-of-Oz & Controlled Evaluation Platform

**University of Fribourg · User Centered Design (HS26) · Vision & Cognition Lab (VCNL)**

**Live GitHub Pages App:** <https://santiagomartinezhernandez.github.io/project-cyclops-woz/>

A consolidated browser-based Wizard-of-Oz (WoZ) workstation and controlled usability evaluation suite for validating the Project Cyclops wearable smart glasses during **the PB&J test**, paired with ready-to-flash **DFRobot Beetle ESP32-C3** MicroPython BLE temple haptic firmware.

---

## Quick Start (3 Steps)

1. **Open the Platform (No Setup Needed)**
   - Open the live GitHub Pages link above in **Google Chrome** or **Microsoft Edge** (HTTPS enables both **Google UK English voices** and **Web Bluetooth** out of the box).
   - *Offline / Local Alternative:* Double-click **`start_platform.bat`** (or run `python serve.py`) and open `http://127.0.0.1:8080`.

2. **Verify Google UK Voice**
   - In **Google Chrome**, the platform automatically selects **`Google UK English Female`** (or `Google UK English Male`) with zero API keys required.
   - Click the **`Voice: ...`** pill in the top bar at any time to switch voices, adjust speed/pitch, or click **Test Voice**.

3. **Pair the Haptic Glasses (Optional / Demo Mode Included)**
   - Flash **MicroPython** (`ESP32_GENERIC_C3`) and copy `firmware/micropython/main.py` to your Beetle ESP32-C3 (see `firmware/WIRING_AND_FLASH_GUIDE.md`).
   - Click **`BLE: Demo Mode`** in the top bar and select **`Cyclops-Glasses`**. If no hardware is paired, all haptic buttons still run in Demo Mode with live visual temple animations and event logging.

*Tip:* The platform defaults to **Clear (Light) Mode** with enlarged typography for easy reading during live trials; use **`☾ Dark`** and **`A Text`** in the top bar to switch theme or text size (`Normal` / `Large` / `XL`).

---

## 2-Assistant Experimental Workflow (PB&J Test)

- **Setup & Pre-Test (Tab 1):** Enter Participant ID (`P-01`), Vision Profile, Condition (`AI Active` vs `Baseline`), Language (`EN`/`FR`/`DE`), and complete Pre-Test questions. Click **Glasses On -> Start Wear Timer & Open Live Console** (tracks the **Mission 1 >10 min wear target**).
- **Live WoZ Console (Tab 2):**
  - **Wizard 2 (Audio & Haptics):** Uses hotkeys `1`–`9` for pre-baked cues across `1. Navigate`, `2. Find`, `3. Make`, and `System & Pointing`, toggles `Terse / Balanced / Verbose` (Mission 3), types unplanned responses via `/` into the Ad-Hoc Voice Composer, and triggers Left/Right temple haptics (`Q` / `E` nudges, `Shift+Q` / `Shift+E` warnings, `Esc` Emergency Stop).
  - **Wizard 1 (Observation):** Operates Phase stopwatches (`T1 ≤ 30s`, `T2`, `T3 ≤ 180s`), logs errors (Collisions, Distractors: Chocolate Spread / Almond Butter / Mayo), tallies **Mission 4 Pointing Hypothesis** (`Head Aligned` vs `Head Off` vs `Hand/Cane Only`) and **Mission 2 Actuation** (`Tap Clean/Awkward` vs `Voice Wake`), and types timestamped Think-Aloud quotes.
- **NASA-TLX & SUS (Tab 3):** Digitized Document 1 (20-point NASA-TLX, target `< 40`) and Document 2 (10-item SUS, target `> 75`) from `Controlled Evaluation plan.pdf`.
- **4-Mission Debrief (Tab 4):** Structured ratings and quotes for Ergonomics, Actuation, Verbosity, Pointing Hypothesis, and PDF §4B debriefing.
- **Study Report & Export (Tab 5):** PDF §5 Observer Metric Log Sheet, cross-participant H1–H3 & 4-Mission summary, **CSV Export**, **JSON Backup/Import**, and **Print/PDF**.

---

## PB&J Table Setup Checklist
- **Room Entry (Phase 1):** Doorway to table (~3–4 m), with one chair slightly pulled out on the participant's left as a controlled navigation hazard.
- **Table Clock Layout (Phase 2 & 3):**
  - `6 o'clock`: Plate (butter knife resting on front/right edge)
  - `12 o'clock`: Sliced bread on board
  - `2 o'clock`: Peanut Butter jar (behind bread)
  - `10 o'clock`: Strawberry Jelly jar
  - `12 o'clock / Distractors`: Chocolate spread, Almond butter, and/or Mayonnaise jars of similar size/feel.
