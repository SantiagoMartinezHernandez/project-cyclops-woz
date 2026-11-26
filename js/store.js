/**
 * Project Cyclops — Session State, Metrics Calculators, LocalStorage & CSV/JSON Exporters
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'cyclops_sessions_v1';
  const ACTIVE_ID_KEY = 'cyclops_active_session_v1';

  function todayIso() {
    const d = new Date();
    return d.toISOString().slice(0, 10);
  }

  function createSession(participantId) {
    const id = 'sess_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    return {
      id,
      participantId: participantId || 'P-01',
      date: todayIso(),
      visionProfile: 'Legally Blind',
      condition: 'AI Active',
      verbosityCondition: 'balanced',
      actuationMode: 'Choice (Tap or Voice)',
      language: 'en',
      researchers: '',
      preTest: {
        mobilityAid: 'White Cane',
        kitchenStrategies: '',
        priorTech: '',
        initialFitRating: null,
        notes: ''
      },
      timers: {
        wearMs: 0,
        t1Ms: 0,
        t2Ms: 0,
        t3Ms: 0,
        totalMs: 0,
        activePhase: null
      },
      errors: {
        collisions: 0,
        hesitations5s: 0,
        offCourse: 0,
        distractors: {
          mayo: 0,
          almondButter: 0,
          chocolateSpread: 0,
          other: 0
        },
        droppedUtensil: 0,
        knockedItem: 0,
        spills: 0,
        completedIndependently: null,
        lagOrMisidNotes: ''
      },
      missionTallies: {
        headAligned: 0,
        headMisaligned: 0,
        handCaneOnly: 0,
        tapClean: 0,
        tapAwkward: 0,
        voiceWakeWord: 0,
        spontaneousSpeech: 0,
        glassesAdjustments: 0,
        discomfortFlags: 0,
        voiceCuesByVerbosity: { terse: 0, balanced: 0, verbose: 0 },
        audioPings: 0,
        hapticPulses: { left: 0, right: 0, both: 0 }
      },
      nasaTlx: {
        mental: null,
        physical: null,
        temporal: null,
        performance: null,
        effort: null,
        frustration: null
      },
      sus: {
        q1: null, q2: null, q3: null, q4: null, q5: null,
        q6: null, q7: null, q8: null, q9: null, q10: null
      },
      debrief: {
        // Mission 1: Ergonomics
        m1Comfort10MinRating: null,
        m1WearMoreThan10Min: null,
        m1PressurePoints: [],
        m1Notes: '',
        // Mission 2: Actuation
        m2TapNaturalness: null,
        m2VoiceNaturalness: null,
        m2SocialAwkwardness: null,
        m2PreferredMode: '',
        m2Notes: '',
        // Mission 3: Verbosity & Multimodality
        m3OverloadRating: null,
        m3PreferredVerbosity: '',
        m3ClockClarity: null,
        m3HapticHelpfulness: null,
        m3AmbientHearingPreserved: null,
        m3Notes: '',
        // Mission 4: Pointing Hypothesis
        m4ObserverPattern: '',
        m4UserSelfReport: '',
        m4CaneVsHandNotes: '',
        // General Debrief (PDF 4B)
        audioVolumeClarity: '',
        latencyAndTrust: '',
        dailyAdoptionInterest: '',
        openQuotes: ''
      },
      customCues: [],
      events: []
    };
  }

  function loadAllSessions() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (_) {}
    const initial = createSession('P-01');
    saveAllSessions([initial]);
    return [initial];
  }

  function saveAllSessions(sessions) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
    } catch (_) {}
  }

  function getActiveSessionId(sessions) {
    try {
      const saved = localStorage.getItem(ACTIVE_ID_KEY);
      if (saved && sessions.some((s) => s.id === saved)) return saved;
    } catch (_) {}
    return sessions[0].id;
  }

  function setActiveSessionId(id) {
    try {
      localStorage.setItem(ACTIVE_ID_KEY, id);
    } catch (_) {}
  }

  // ==================== METRIC CALCULATORS ====================
  function computeNasaTlxScore(nasaTlx) {
    if (!nasaTlx) return null;
    const keys = ['mental', 'physical', 'temporal', 'performance', 'effort', 'frustration'];
    const vals = keys.map((k) => nasaTlx[k]).filter((v) => v !== null && v !== undefined && !Number.isNaN(Number(v)));
    if (vals.length < 6) return null;
    const mean = vals.reduce((a, b) => a + Number(b), 0) / 6;
    // 20-point scale (0..20) mapped to 0..100
    return Math.round(mean * 5);
  }

  function computeSusScore(sus) {
    if (!sus) return null;
    let sum = 0;
    for (let i = 1; i <= 10; i++) {
      const val = sus['q' + i];
      if (val === null || val === undefined || Number.isNaN(Number(val))) return null;
      const r = Number(val);
      // PDF formula: Odd Items = Rating - 1 | Even Items = 5 - Rating | Composite = Sum * 2.5
      sum += i % 2 === 1 ? (r - 1) : (5 - r);
    }
    return Math.round(sum * 2.5 * 10) / 10;
  }

  function computeHeadAlignmentPct(tallies) {
    if (!tallies) return null;
    const aligned = Number(tallies.headAligned) || 0;
    const misaligned = Number(tallies.headMisaligned) || 0;
    const handCane = Number(tallies.handCaneOnly) || 0;
    const denom = aligned + misaligned + handCane;
    if (denom === 0) return null;
    return Math.round((aligned / denom) * 100);
  }

  function computeTotalVoiceCues(tallies) {
    if (!tallies || !tallies.voiceCuesByVerbosity) return 0;
    const v = tallies.voiceCuesByVerbosity;
    return (Number(v.terse) || 0) + (Number(v.balanced) || 0) + (Number(v.verbose) || 0);
  }

  function computeTotalHaptics(tallies) {
    if (!tallies || !tallies.hapticPulses) return 0;
    const h = tallies.hapticPulses;
    return (Number(h.left) || 0) + (Number(h.right) || 0) + (Number(h.both) || 0);
  }

  function computeDistractorCount(errors) {
    if (!errors || !errors.distractors) return 0;
    const d = errors.distractors;
    return (Number(d.mayo) || 0) + (Number(d.almondButter) || 0) +
      (Number(d.chocolateSpread) || 0) + (Number(d.other) || 0);
  }

  function formatDuration(ms) {
    const safeMs = Math.max(0, Math.floor(Number(ms) || 0));
    const totalSec = Math.floor(safeMs / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  }

  function formatSeconds(ms) {
    const s = (Number(ms) || 0) / 1000;
    return s.toFixed(1) + 's';
  }

  function computeStudySummary(sessions) {
    const list = Array.isArray(sessions) ? sessions : [];
    const aiSessions = list.filter((s) => s.condition === 'AI Active');
    const baseSessions = list.filter((s) => s.condition === 'Baseline');

    const avg = (arr) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;

    const aiT1 = avg(aiSessions.map((s) => s.timers.t1Ms / 1000).filter((v) => v > 0));
    const baseT1 = avg(baseSessions.map((s) => s.timers.t1Ms / 1000).filter((v) => v > 0));
    const aiTotal = avg(aiSessions.map((s) => s.timers.totalMs / 1000).filter((v) => v > 0));
    const baseTotal = avg(baseSessions.map((s) => s.timers.totalMs / 1000).filter((v) => v > 0));

    const tlxVals = list.map((s) => computeNasaTlxScore(s.nasaTlx)).filter((v) => v !== null);
    const susVals = list.map((s) => computeSusScore(s.sus)).filter((v) => v !== null);
    const alignVals = list.map((s) => computeHeadAlignmentPct(s.missionTallies)).filter((v) => v !== null);

    const m1TenMinCount = list.filter((s) => s.debrief && s.debrief.m1WearMoreThan10Min === 'yes').length;
    const m1Responded = list.filter((s) => s.debrief && (s.debrief.m1WearMoreThan10Min === 'yes' || s.debrief.m1WearMoreThan10Min === 'no')).length;

    const prefTap = list.filter((s) => s.debrief && s.debrief.m2PreferredMode === 'Temple Tap').length;
    const prefVoice = list.filter((s) => s.debrief && s.debrief.m2PreferredMode === 'Voice Wake-Word').length;
    const prefHybrid = list.filter((s) => s.debrief && s.debrief.m2PreferredMode === 'Hybrid').length;

    const prefTerse = list.filter((s) => s.debrief && s.debrief.m3PreferredVerbosity === 'terse').length;
    const prefBalanced = list.filter((s) => s.debrief && s.debrief.m3PreferredVerbosity === 'balanced').length;
    const prefVerbose = list.filter((s) => s.debrief && s.debrief.m3PreferredVerbosity === 'verbose').length;

    const totalDistractors = list.reduce((sum, s) => sum + computeDistractorCount(s.errors), 0);
    const totalCollisions = list.reduce((sum, s) => sum + (Number(s.errors.collisions) || 0), 0);

    return {
      count: list.length,
      aiCount: aiSessions.length,
      baselineCount: baseSessions.length,
      aiT1,
      baseT1,
      aiTotal,
      baseTotal,
      meanTlx: avg(tlxVals),
      meanSus: avg(susVals),
      meanHeadAlignPct: avg(alignVals),
      m1TenMinCount,
      m1Responded,
      actuationCounts: { tap: prefTap, voice: prefVoice, hybrid: prefHybrid },
      verbosityCounts: { terse: prefTerse, balanced: prefBalanced, verbose: prefVerbose },
      totalDistractors,
      totalCollisions
    };
  }

  // ==================== EXPORTERS & IMPORTERS ====================
  function csvCell(val) {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (/[",\r\n]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function exportAllCSV(sessions) {
    const headers = [
      'participant_id', 'date', 'vision_profile', 'condition', 'verbosity_condition',
      'actuation_mode', 'language', 'researchers',
      'wear_time_sec', 't1_nav_sec', 't2_find_sec', 't3_make_sec', 'total_task_sec',
      'completed_independently', 'collisions', 'hesitations_5s', 'off_course',
      'distractor_mayo', 'distractor_almond_butter', 'distractor_chocolate_spread', 'distractor_other',
      'dropped_utensil', 'knocked_item', 'spills',
      'voice_cues_terse', 'voice_cues_balanced', 'voice_cues_verbose', 'voice_cues_total',
      'audio_pings', 'haptic_left', 'haptic_right', 'haptic_both', 'haptic_total',
      'head_aligned', 'head_misaligned', 'hand_cane_only', 'head_alignment_pct',
      'tap_clean', 'tap_awkward', 'voice_wake_word', 'spontaneous_speech',
      'glasses_adjustments', 'discomfort_flags',
      'nasa_tlx_raw_0_100', 'sus_score_0_100',
      'm1_comfort_10min_rating', 'm1_wear_over_10min', 'm1_pressure_points',
      'm2_tap_naturalness', 'm2_voice_naturalness', 'm2_social_awkwardness', 'm2_preferred_mode',
      'm3_overload_rating', 'm3_preferred_verbosity', 'm3_clock_clarity', 'm3_haptic_helpfulness', 'm3_ambient_hearing',
      'm4_observer_pattern', 'm4_user_self_report',
      'lag_or_misid_notes', 'open_quotes'
    ];

    const rows = sessions.map((s) => {
      const t = s.timers || {};
      const e = s.errors || {};
      const d = e.distractors || {};
      const m = s.missionTallies || {};
      const v = m.voiceCuesByVerbosity || {};
      const h = m.hapticPulses || {};
      const db = s.debrief || {};

      return [
        s.participantId, s.date, s.visionProfile, s.condition, s.verbosityCondition,
        s.actuationMode, s.language, s.researchers,
        ((t.wearMs || 0) / 1000).toFixed(1),
        ((t.t1Ms || 0) / 1000).toFixed(1),
        ((t.t2Ms || 0) / 1000).toFixed(1),
        ((t.t3Ms || 0) / 1000).toFixed(1),
        ((t.totalMs || 0) / 1000).toFixed(1),
        e.completedIndependently === null ? '' : (e.completedIndependently ? 'Yes' : 'No'),
        e.collisions || 0, e.hesitations5s || 0, e.offCourse || 0,
        d.mayo || 0, d.almondButter || 0, d.chocolateSpread || 0, d.other || 0,
        e.droppedUtensil || 0, e.knockedItem || 0, e.spills || 0,
        v.terse || 0, v.balanced || 0, v.verbose || 0, computeTotalVoiceCues(m),
        m.audioPings || 0, h.left || 0, h.right || 0, h.both || 0, computeTotalHaptics(m),
        m.headAligned || 0, m.headMisaligned || 0, m.handCaneOnly || 0,
        computeHeadAlignmentPct(m) ?? '',
        m.tapClean || 0, m.tapAwkward || 0, m.voiceWakeWord || 0, m.spontaneousSpeech || 0,
        m.glassesAdjustments || 0, m.discomfortFlags || 0,
        computeNasaTlxScore(s.nasaTlx) ?? '',
        computeSusScore(s.sus) ?? '',
        db.m1Comfort10MinRating ?? '', db.m1WearMoreThan10Min ?? '',
        Array.isArray(db.m1PressurePoints) ? db.m1PressurePoints.join('; ') : '',
        db.m2TapNaturalness ?? '', db.m2VoiceNaturalness ?? '', db.m2SocialAwkwardness ?? '', db.m2PreferredMode ?? '',
        db.m3OverloadRating ?? '', db.m3PreferredVerbosity ?? '', db.m3ClockClarity ?? '', db.m3HapticHelpfulness ?? '', db.m3AmbientHearingPreserved ?? '',
        db.m4ObserverPattern ?? '', db.m4UserSelfReport ?? '',
        e.lagOrMisidNotes || '', db.openQuotes || ''
      ].map(csvCell).join(',');
    });

    return '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  }

  function importJSON(rawText, existingSessions) {
    const parsed = JSON.parse(rawText);
    const incoming = Array.isArray(parsed) ? parsed : [parsed];
    const map = new Map();
    existingSessions.forEach((s) => map.set(s.id, s));
    let importedCount = 0;
    incoming.forEach((item) => {
      if (item && item.id && item.participantId) {
        const merged = Object.assign(createSession(item.participantId), item);
        map.set(merged.id, merged);
        importedCount++;
      }
    });
    return { sessions: Array.from(map.values()), importedCount };
  }

  global.CyclopsStore = {
    createSession,
    loadAllSessions,
    saveAllSessions,
    getActiveSessionId,
    setActiveSessionId,
    computeNasaTlxScore,
    computeSusScore,
    computeHeadAlignmentPct,
    computeTotalVoiceCues,
    computeTotalHaptics,
    computeDistractorCount,
    computeStudySummary,
    formatDuration,
    formatSeconds,
    exportAllCSV,
    downloadFile,
    importJSON
  };
})(window);
