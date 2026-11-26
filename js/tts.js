/**
 * Project Cyclops — Native Browser Voice Engine (Google UK / Natural Voices) + Spatial Web Audio Pings
 */
(function (global) {
  'use strict';

  const SETTINGS_KEY = 'cyclops_voice_settings_v2';

  const DEFAULT_SETTINGS = {
    voiceURI: '',
    rate: 1.0,
    pitch: 1.0,
    volume: 1.0
  };

  let settings = loadSettings();
  let voices = [];
  let activeUtterance = null;
  let audioCtx = null;
  let onStateChangeCb = null;
  let currentLang = 'en';

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) return Object.assign({}, DEFAULT_SETTINGS, JSON.parse(raw));
    } catch (_) {}
    return Object.assign({}, DEFAULT_SETTINGS);
  }

  function saveSettings(patch) {
    settings = Object.assign({}, settings, patch);
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (_) {}
    notifyState();
    return Object.assign({}, settings);
  }

  function getSettings() {
    return Object.assign({}, settings);
  }

  function refreshVoices() {
    if (!('speechSynthesis' in global)) {
      voices = [];
      notifyState();
      return voices;
    }
    const list = global.speechSynthesis.getVoices() || [];
    if (list.length > 0) {
      voices = list.slice();
    }
    notifyState();
    return voices;
  }

  function getVoices() {
    if (voices.length === 0 && 'speechSynthesis' in global) {
      const list = global.speechSynthesis.getVoices() || [];
      if (list.length > 0) voices = list.slice();
    }
    return voices.slice();
  }

  function scoreVoiceForLang(v, lang) {
    const name = (v.name || '').toLowerCase();
    const vLang = (v.lang || '').toLowerCase();

    if (lang === 'fr') {
      if (name.includes('google') && vLang.startsWith('fr')) return 100;
      if ((name.includes('natural') || name.includes('neural') || name.includes('online')) && vLang.startsWith('fr')) return 85;
      if (vLang.startsWith('fr')) return 60;
      return 0;
    }

    if (lang === 'de') {
      if (name.includes('google') && vLang.startsWith('de')) return 100;
      if ((name.includes('natural') || name.includes('neural') || name.includes('online')) && vLang.startsWith('de')) return 85;
      if (vLang.startsWith('de')) return 60;
      return 0;
    }

    // Default: English — prioritize Google UK English Female / Male
    if (name.includes('google uk english female')) return 100;
    if (name.includes('google uk english male')) return 95;
    if (name.includes('google') && (vLang === 'en-gb' || name.includes('uk'))) return 90;
    if ((name.includes('natural') || name.includes('neural') || name.includes('online')) && vLang === 'en-gb') return 85;
    if (name.includes('google') && vLang.startsWith('en')) return 80;
    if (vLang === 'en-gb') return 70;
    if ((name.includes('natural') || name.includes('neural') || name.includes('online')) && vLang.startsWith('en')) return 65;
    if (vLang.startsWith('en')) return 50;
    return 0;
  }

  function selectBestVoice(lang) {
    const list = getVoices();
    if (list.length === 0) return null;

    if (settings.voiceURI) {
      const pinned = list.find((v) => v.voiceURI === settings.voiceURI);
      if (pinned) return pinned;
    }

    const targetLang = lang || currentLang || 'en';
    let best = null;
    let bestScore = -1;
    for (let i = 0; i < list.length; i++) {
      const sc = scoreVoiceForLang(list[i], targetLang);
      if (sc > bestScore) {
        bestScore = sc;
        best = list[i];
      }
    }
    return bestScore > 0 ? best : list[0];
  }

  function getActiveVoice(lang) {
    return selectBestVoice(lang || currentLang);
  }

  function notifyState(extra) {
    if (typeof onStateChangeCb !== 'function') return;
    const active = getActiveVoice(currentLang);
    onStateChangeCb(Object.assign({
      ready: Boolean(active),
      voiceCount: voices.length,
      activeVoiceName: active ? active.name : 'No Voices Loaded',
      activeVoiceLang: active ? active.lang : '',
      isGoogleUk: Boolean(active && /google uk/i.test(active.name || ''))
    }, extra || {}));
  }

  function setLanguage(lang) {
    currentLang = lang || 'en';
    notifyState();
  }

  async function init(onStateChange) {
    onStateChangeCb = onStateChange || null;
    if ('speechSynthesis' in global) {
      global.speechSynthesis.addEventListener('voiceschanged', refreshVoices);
      refreshVoices();
      setTimeout(refreshVoices, 150);
      setTimeout(refreshVoices, 500);
      setTimeout(refreshVoices, 1200);
    } else {
      notifyState();
    }
  }

  function stopPlayback() {
    activeUtterance = null;
    if ('speechSynthesis' in global) {
      try {
        global.speechSynthesis.cancel();
      } catch (_) {}
    }
  }

  function speak(text, opts = {}) {
    const cleanText = (text || '').trim();
    if (!cleanText) return Promise.resolve({ engine: 'none', latencyMs: 0 });
    if (!('speechSynthesis' in global)) {
      return Promise.reject(new Error('Web Speech API is not supported in this browser.'));
    }

    const t0 = performance.now();
    const lang = opts.lang || currentLang || 'en';
    currentLang = lang;
    const voice = selectBestVoice(lang);

    let rate = Math.max(0.5, Math.min(2.0, Number(settings.rate) || 1.0));
    let pitch = Math.max(0.5, Math.min(2.0, Number(settings.pitch) || 1.0));
    const volume = Math.max(0, Math.min(1, Number(settings.volume) || 1.0));

    // Subtle delivery modifiers matching Ad-Hoc style selector
    const styleId = opts.styleId || 'calm_assistive';
    if (styleId === 'urgent_alert') {
      rate = Math.min(2.0, rate * 1.08);
      pitch = Math.min(2.0, pitch * 1.05);
    } else if (styleId === 'crisp_direct') {
      rate = Math.min(2.0, rate * 1.04);
    } else if (styleId === 'warm_reassuring') {
      rate = Math.max(0.5, rate * 0.96);
    }

    const startSpeech = () => new Promise((resolve) => {
      const utter = new SpeechSynthesisUtterance(cleanText);
      activeUtterance = utter; // Prevent Chrome GC before onend
      if (voice) {
        utter.voice = voice;
        utter.lang = voice.lang;
      } else {
        utter.lang = lang === 'fr' ? 'fr-CH' : lang === 'de' ? 'de-CH' : 'en-GB';
      }
      utter.rate = rate;
      utter.pitch = pitch;
      utter.volume = volume;

      notifyState({ speaking: true, lastUtterance: cleanText });

      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        if (activeUtterance === utter) activeUtterance = null;
        notifyState({ speaking: false });
        resolve({
          engine: voice ? voice.name : 'Browser Default',
          latencyMs: Math.round(performance.now() - t0)
        });
      };

      utter.onend = finish;
      utter.onerror = finish;

      try {
        global.speechSynthesis.speak(utter);
      } catch (_) {
        finish();
      }
    });

    if (global.speechSynthesis.speaking || global.speechSynthesis.pending) {
      global.speechSynthesis.cancel();
      return new Promise((resolve) => {
        setTimeout(() => startSpeech().then(resolve), 25);
      });
    }

    return startSpeech();
  }

  // ==================== SPATIAL WEB AUDIO PINGS ====================
  function ensureAudioCtx() {
    if (!audioCtx) {
      const Ctx = global.AudioContext || global.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playSpatialTone({ freq = 660, freqEnd = null, pan = 0, duration = 0.18, type = 'sine', gain = 0.25, delay = 0 }) {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
    }

    const masterVol = Math.max(0, Math.min(1, Number(settings.volume) || 1));
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(Math.max(0.01, gain * masterVol), now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(g);
    if (panner) {
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);
      g.connect(panner);
      panner.connect(ctx.destination);
    } else {
      g.connect(ctx.destination);
    }

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function pingLeft() {
    playSpatialTone({ freq: 587, freqEnd: 740, pan: -0.95, duration: 0.16, type: 'sine', gain: 0.28 });
    playSpatialTone({ freq: 587, freqEnd: 740, pan: -0.95, duration: 0.16, type: 'sine', gain: 0.22, delay: 0.2 });
  }

  function pingCenter() {
    playSpatialTone({ freq: 660, freqEnd: 880, pan: 0, duration: 0.18, type: 'sine', gain: 0.26 });
  }

  function pingRight() {
    playSpatialTone({ freq: 587, freqEnd: 740, pan: 0.95, duration: 0.16, type: 'sine', gain: 0.28 });
    playSpatialTone({ freq: 587, freqEnd: 740, pan: 0.95, duration: 0.16, type: 'sine', gain: 0.22, delay: 0.2 });
  }

  function chimeSuccess() {
    playSpatialTone({ freq: 523.25, pan: 0, duration: 0.12, type: 'triangle', gain: 0.22, delay: 0 });
    playSpatialTone({ freq: 659.25, pan: 0, duration: 0.14, type: 'triangle', gain: 0.22, delay: 0.11 });
    playSpatialTone({ freq: 783.99, pan: 0, duration: 0.24, type: 'triangle', gain: 0.24, delay: 0.22 });
  }

  function toneWarning() {
    playSpatialTone({ freq: 440, freqEnd: 330, pan: 0, duration: 0.14, type: 'sawtooth', gain: 0.18, delay: 0 });
    playSpatialTone({ freq: 440, freqEnd: 330, pan: 0, duration: 0.16, type: 'sawtooth', gain: 0.2, delay: 0.18 });
  }

  function stopAll() {
    stopPlayback();
    notifyState({ speaking: false });
  }

  global.CyclopsTTS = {
    init,
    refreshVoices,
    getVoices,
    getActiveVoice,
    setLanguage,
    getSettings,
    saveSettings,
    speak,
    pingLeft,
    pingCenter,
    pingRight,
    chimeSuccess,
    toneWarning,
    stopAll
  };
})(window);
