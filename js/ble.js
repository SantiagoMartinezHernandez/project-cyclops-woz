/**
 * Project Cyclops — Web Bluetooth Haptics Controller (DFRobot Beetle ESP32-C3)
 * Protocol matches firmware/cyclops_haptics/cyclops_haptics.ino identically.
 */
(function (global) {
  'use strict';

  const DEVICE_NAME = 'Cyclops-Glasses';
  const SERVICE_UUID = '19b10000-e8f2-537e-4f6c-d104768a1214';
  const CMD_CHAR_UUID = '19b10001-e8f2-537e-4f6c-d104768a1214';
  const STATUS_CHAR_UUID = '19b10002-e8f2-537e-4f6c-d104768a1214';

  const CMD_STOP = 0x00;
  const CMD_PULSE = 0x01;
  const CMD_CONTINUOUS = 0x02;
  const CMD_CONFIG_TAP_HAPTIC = 0x03;

  let device = null;
  let server = null;
  let cmdChar = null;
  let statusChar = null;
  let connected = false;
  let batteryPct = null;
  let lastTapCounter = null;
  let visualTimer = null;

  const callbacks = {
    onStatusChange: null,
    onPulseVisual: null,
    onTempleTap: null,
    onLog: null
  };

  function isSupported() {
    return Boolean(global.navigator && global.navigator.bluetooth);
  }

  function isSecureContextOk() {
    return global.isSecureContext && global.location.protocol !== 'file:';
  }

  function setCallbacks(cbs) {
    Object.assign(callbacks, cbs || {});
  }

  function emitStatus() {
    if (typeof callbacks.onStatusChange === 'function') {
      callbacks.onStatusChange({
        connected,
        demoMode: !connected,
        deviceName: device ? device.name : DEVICE_NAME,
        batteryPct,
        supported: isSupported(),
        secureContext: isSecureContextOk()
      });
    }
  }

  function emitVisual(left, right, durationMs, patternId) {
    if (visualTimer) {
      clearTimeout(visualTimer);
      visualTimer = null;
    }
    if (typeof callbacks.onPulseVisual === 'function') {
      callbacks.onPulseVisual(left, right, durationMs, patternId);
    }
    if (durationMs > 0 && (left > 0 || right > 0)) {
      visualTimer = setTimeout(() => {
        if (typeof callbacks.onPulseVisual === 'function') {
          callbacks.onPulseVisual(0, 0, 0, 0);
        }
      }, durationMs);
    }
  }

  function handleStatusNotification(event) {
    const dv = event.target.value;
    if (!dv || dv.byteLength < 4) return;
    const bat = dv.getUint8(0);
    const leftPwm = dv.getUint8(1);
    const rightPwm = dv.getUint8(2);
    const tapCounter = dv.getUint8(3);

    batteryPct = bat <= 100 ? bat : null;
    if (lastTapCounter !== null && tapCounter !== lastTapCounter) {
      if (typeof callbacks.onTempleTap === 'function') {
        callbacks.onTempleTap(tapCounter);
      }
    }
    lastTapCounter = tapCounter;

    if (leftPwm > 0 || rightPwm > 0) {
      if (typeof callbacks.onPulseVisual === 'function') {
        callbacks.onPulseVisual(leftPwm, rightPwm, 0, 0);
      }
    }
    emitStatus();
  }

  async function connect() {
    if (!isSecureContextOk()) {
      throw new Error('Web Bluetooth requires http://localhost:8080 (run start_platform.bat).');
    }
    if (!isSupported()) {
      throw new Error('Web Bluetooth is not supported in this browser. Use Chrome or Edge.');
    }

    device = await global.navigator.bluetooth.requestDevice({
      filters: [{ name: DEVICE_NAME }],
      optionalServices: [SERVICE_UUID]
    });

    device.addEventListener('gattserverdisconnected', onDisconnected);
    server = await device.gatt.connect();
    const service = await server.getPrimaryService(SERVICE_UUID);
    cmdChar = await service.getCharacteristic(CMD_CHAR_UUID);

    try {
      statusChar = await service.getCharacteristic(STATUS_CHAR_UUID);
      const initial = await statusChar.readValue();
      if (initial && initial.byteLength >= 4) {
        const bat = initial.getUint8(0);
        batteryPct = bat <= 100 ? bat : null;
        lastTapCounter = initial.getUint8(3);
      }
      await statusChar.startNotifications();
      statusChar.addEventListener('characteristicvaluechanged', handleStatusNotification);
    } catch (_) {
      statusChar = null;
    }

    connected = true;
    emitStatus();
    return { deviceName: device.name, batteryPct };
  }

  function onDisconnected() {
    connected = false;
    cmdChar = null;
    statusChar = null;
    batteryPct = null;
    lastTapCounter = null;
    emitVisual(0, 0, 0, 0);
    emitStatus();
  }

  async function disconnect() {
    try {
      await stopAll();
    } catch (_) {}
    if (device && device.gatt && device.gatt.connected) {
      device.gatt.disconnect();
    }
    onDisconnected();
  }

  function clampByte(n) {
    return Math.max(0, Math.min(255, Math.round(Number(n) || 0)));
  }

  async function sendPacket(cmdType, leftIntensity, rightIntensity, durationMs, patternId) {
    const left = clampByte(leftIntensity);
    const right = clampByte(rightIntensity);
    const durUnits = cmdType === CMD_STOP
      ? 0
      : Math.max(1, Math.min(255, Math.round((Number(durationMs) || 250) / 10)));
    const pattern = clampByte(patternId);

    const packet = new Uint8Array([cmdType, left, right, durUnits, pattern]);
    if (cmdType !== CMD_CONFIG_TAP_HAPTIC) {
      const effectiveDur = cmdType === CMD_CONTINUOUS ? 5000 : durUnits * 10;
      emitVisual(cmdType === CMD_STOP ? 0 : left, cmdType === CMD_STOP ? 0 : right, effectiveDur, pattern);
    }

    if (connected && cmdChar) {
      try {
        if (typeof cmdChar.writeValueWithoutResponse === 'function') {
          await cmdChar.writeValueWithoutResponse(packet);
        } else {
          await cmdChar.writeValue(packet);
        }
      } catch (err) {
        if (typeof callbacks.onLog === 'function') {
          callbacks.onLog('BLE write warning: ' + err.message);
        }
      }
    }

    return {
      sentToHardware: connected && Boolean(cmdChar),
      packet: Array.from(packet)
    };
  }

  function pulse(leftIntensity, rightIntensity, durationMs = 280, patternId = 0) {
    return sendPacket(CMD_PULSE, leftIntensity, rightIntensity, durationMs, patternId);
  }

  function continuous(leftIntensity, rightIntensity) {
    return sendPacket(CMD_CONTINUOUS, leftIntensity, rightIntensity, 5000, 0);
  }

  function stopAll() {
    return sendPacket(CMD_STOP, 0, 0, 0, 0);
  }

  function setTapHaptic(enabled, intensity = 155, durationMs = 80, side = 0) {
    return sendPacket(
      CMD_CONFIG_TAP_HAPTIC,
      enabled ? 1 : 0,
      clampByte(intensity),
      durationMs,
      clampByte(side)
    );
  }

  function getStatus() {
    return {
      connected,
      demoMode: !connected,
      deviceName: device ? device.name : DEVICE_NAME,
      batteryPct,
      supported: isSupported(),
      secureContext: isSecureContextOk()
    };
  }

  global.CyclopsBLE = {
    DEVICE_NAME,
    SERVICE_UUID,
    CMD_CHAR_UUID,
    STATUS_CHAR_UUID,
    setCallbacks,
    connect,
    disconnect,
    pulse,
    continuous,
    stopAll,
    setTapHaptic,
    getStatus
  };
})(window);
