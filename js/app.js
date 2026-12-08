/**
 * Project Cyclops — Main UI Controller
 */
(function (global) {
  'use strict';

  const D = global.CYCLOPS_DATA;
  const TTS = global.CyclopsTTS;
  const BLE = global.CyclopsBLE;
  const Store = global.CyclopsStore;

  let sessions = Store.loadAllSessions();
  let activeId = Store.getActiveSessionId(sessions);

  let activeTab = 'setup';
  let activeCueCat = 'navigate';
  let wearInterval = null;
  let phaseInterval = null;
  let lastTickMs = Date.now();
  let wearLastTickMs = Date.now();
  let wearRunning = false;

  const $ = (id) => document.getElementById(id);

  function getSession() {
    let s = sessions.find((x) => x.id === activeId);
    if (!s) {
      s = sessions[0];
      activeId = s.id;
    }
    return s;
  }

  function persist() {
    Store.saveAllSessions(sessions);
    Store.setActiveSessionId(activeId);
  }

  function showBanner(msg, autoHideMs = 6000) {
    const el = $('bannerAlert');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    if (autoHideMs > 0) {
      setTimeout(() => el.classList.add('hidden'), autoHideMs);
    }
  }

  function addEvent(type, summary, detail = '') {
    const s = getSession();
    const now = new Date();
    const wallTime = now.toTimeString().slice(0, 8);
    s.events.unshift({
      wallTime,
      elapsedMs: s.timers.totalMs || 0,
      phase: s.timers.activePhase || 'idle',
      type,
      summary,
      detail
    });
    persist();
    renderEventFeeds();
  }

  // ==================== TAB & SESSION SWITCHING ====================
  function switchTab(tabName) {
    activeTab = tabName;
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      const isAct = btn.dataset.tab === tabName;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
    });
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === 'tab-' + tabName);
    });
    if (tabName === 'debrief') renderDebriefStats();
    if (tabName === 'report') renderReportTab();
  }

  function renderSessionSelect() {
    const sel = $('sessionSelect');
    sel.innerHTML = '';
    sessions.forEach((s) => {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = `${s.participantId} · ${s.condition} (${s.date})`;
      if (s.id === activeId) opt.selected = true;
      sel.appendChild(opt);
    });
  }

  function nextParticipantId() {
    const num = sessions.length + 1;
    return 'P-' + String(num).padStart(2, '0');
  }

  // ==================== TIMERS (WEAR & PHASE STOPWATCHES) ====================
  function updateWearTimerUI() {
    const s = getSession();
    const ms = s.timers.wearMs || 0;
    $('wearTimerText').textContent = Store.formatDuration(ms);
    const pill = $('btnWearTimerToggle');
    pill.classList.toggle('is-active', wearRunning);
    const met = ms >= 600000;
    pill.classList.toggle('target-met', met);
    $('wearTargetBadge').textContent = met ? '≥10m Met ✓' : 'Target 10m';
  }

  function toggleWearTimer(forceStart = null) {
    const shouldRun = forceStart !== null ? forceStart : !wearRunning;
    if (shouldRun === wearRunning) return;
    wearRunning = shouldRun;
    if (wearRunning) {
      wearLastTickMs = Date.now();
      wearInterval = setInterval(() => {
        const now = Date.now();
        const dt = now - wearLastTickMs;
        wearLastTickMs = now;
        const s = getSession();
        s.timers.wearMs = (s.timers.wearMs || 0) + dt;
        updateWearTimerUI();
        if (Math.floor(s.timers.wearMs / 1000) % 5 === 0) persist();
      }, 250);
      addEvent('system', 'Glasses wear timer started');
    } else {
      clearInterval(wearInterval);
      wearInterval = null;
      persist();
      addEvent('system', 'Glasses wear timer paused at ' + Store.formatDuration(getSession().timers.wearMs));
    }
    updateWearTimerUI();
  }

  function updatePhaseTimersUI() {
    const s = getSession();
    const t = s.timers;
    $('valT1').textContent = Store.formatSeconds(t.t1Ms);
    $('valT2').textContent = Store.formatSeconds(t.t2Ms);
    $('valT3').textContent = Store.formatSeconds(t.t3Ms);
    $('valTotal').textContent = Store.formatSeconds(t.totalMs);

    document.querySelectorAll('.phase-row').forEach((row) => {
      const p = row.dataset.phase;
      const isRun = t.activePhase === p;
      row.classList.toggle('running', isRun);
      const btn = row.querySelector('[data-phase-btn]');
      if (btn) btn.textContent = isRun ? 'Pause' : 'Start';
    });
  }

  function stopPhaseTicker() {
    if (phaseInterval) {
      clearInterval(phaseInterval);
      phaseInterval = null;
    }
  }

  function togglePhase(phaseKey) {
    const s = getSession();
    const t = s.timers;
    if (t.activePhase === phaseKey) {
      t.activePhase = null;
      stopPhaseTicker();
      persist();
      addEvent('system', `Paused ${phaseKey.toUpperCase()}`, Store.formatSeconds(t[phaseKey + 'Ms']));
      updatePhaseTimersUI();
      return;
    }

    t.activePhase = phaseKey;
    lastTickMs = Date.now();
    stopPhaseTicker();
    phaseInterval = setInterval(() => {
      const now = Date.now();
      const dt = now - lastTickMs;
      lastTickMs = now;
      const cur = getSession();
      const ap = cur.timers.activePhase;
      if (!ap) return;
      cur.timers[ap + 'Ms'] = (cur.timers[ap + 'Ms'] || 0) + dt;
      cur.timers.totalMs = (cur.timers.t1Ms || 0) + (cur.timers.t2Ms || 0) + (cur.timers.t3Ms || 0);
      updatePhaseTimersUI();
    }, 100);

    addEvent('system', `Started Phase ${phaseKey.toUpperCase()}`);
    persist();
    updatePhaseTimersUI();
  }

  function getUiVerbosity(s) {
    return s && s.verbosityCondition === 'verbose' ? 'verbose' : 'terse';
  }

  // ==================== CUES & GEMINI TTS ====================
  function getVisibleCues() {
    const s = getSession();
    if (activeCueCat === 'custom') {
      return (s.customCues || []).map((c) => ({
        id: c.id,
        category: 'custom',
        tag: 'Custom',
        haptic: c.haptic || null,
        labelText: c.label,
        utterance: c.text
      }));
    }
    const lang = s.language || 'en';
    const verb = getUiVerbosity(s);
    return D.CUE_BANK.filter((c) => c.category === activeCueCat).map((c) => ({
      id: c.id,
      category: c.category,
      tag: c.tag,
      haptic: c.haptic,
      labelText: (c.label && (c.label[lang] || c.label.en)) || c.id,
      utterance: (c.text && c.text[lang] && c.text[lang][verb]) || c.text.en.terse
    }));
  }

  function renderCueGrid() {
    const grid = $('cueGrid');
    const cues = getVisibleCues();
    grid.innerHTML = '';

    if (cues.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'hint-text';
      empty.textContent = 'No custom cues saved yet. Type a phrase below and click "+ Save as Custom Cue".';
      grid.appendChild(empty);
      return;
    }

    cues.forEach((cue, idx) => {
      const btn = document.createElement('button');
      btn.className = 'cue-card';
      btn.dataset.cueIndex = String(idx);
      const hotkeyHtml = idx < 9 ? `<kbd>${idx + 1}</kbd>` : '';
      const hapTag = cue.haptic ? `<span class="badge badge-warn">${cue.haptic.side.toUpperCase()}</span>` : '';
      btn.innerHTML = `
        <div class="cue-card-top">
          <span class="cue-title">${escapeHtml(cue.labelText)}</span>
          <span class="btn-row">${hapTag}${hotkeyHtml}</span>
        </div>
        <div class="cue-preview">${escapeHtml(cue.utterance)}</div>
      `;
      btn.addEventListener('click', () => triggerCue(cue, btn));
      grid.appendChild(btn);
    });
  }

  async function triggerCue(cue, cardEl = null) {
    const s = getSession();
    const verb = getUiVerbosity(s);
    s.missionTallies.voiceCuesByVerbosity[verb] = (s.missionTallies.voiceCuesByVerbosity[verb] || 0) + 1;

    if ($('chkAutoPairHaptic').checked && cue.haptic) {
      triggerHapticPulse(
        cue.haptic.side,
        cue.haptic.intensity,
        cue.haptic.durationMs,
        cue.haptic.patternId,
        `Auto-paired with "${cue.labelText}"`
      );
    }

    if (cardEl) cardEl.classList.add('speaking');
    try {
      const res = await TTS.speak(cue.utterance, { lang: s.language || 'en' });
      addEvent('voice', `AI (${verb}): "${cue.utterance}"`, `${res.engine} · ${res.latencyMs}ms`);
    } catch (err) {
      showBanner('TTS Error: ' + err.message);
      addEvent('error', 'TTS Error', err.message);
    } finally {
      if (cardEl) cardEl.classList.remove('speaking');
      persist();
    }
  }

  async function speakAdhoc() {
    const inp = $('inpAdhocText');
    const text = inp.value.trim();
    if (!text) return;

    const s = getSession();
    const verb = getUiVerbosity(s);
    s.missionTallies.voiceCuesByVerbosity[verb] = (s.missionTallies.voiceCuesByVerbosity[verb] || 0) + 1;

    const hapChoice = $('selAdhocHaptic').value;
    if (hapChoice === 'left_nudge') triggerHapticPulse('left', 130, 260, 0, 'Ad-hoc Left');
    if (hapChoice === 'right_nudge') triggerHapticPulse('right', 130, 260, 0, 'Ad-hoc Right');
    if (hapChoice === 'both_ack') triggerHapticPulse('both', 120, 240, 1, 'Ad-hoc Ack');
    if (hapChoice === 'both_warn') triggerHapticPulse('both', 230, 450, 2, 'Ad-hoc Warn');

    const styleId = $('selAdhocStyle').value;
    try {
      const res = await TTS.speak(text, { lang: s.language || 'en', styleId });
      addEvent('voice', `AI (Ad-hoc): "${text}"`, `${res.engine} · ${res.latencyMs}ms`);
      inp.value = '';
    } catch (err) {
      showBanner('TTS Error: ' + err.message);
    }
    persist();
  }

  function renderSpatialChips() {
    const s = getSession();
    const chips = D.SPATIAL_CHIPS[s.language || 'en'] || D.SPATIAL_CHIPS.en;
    const row = $('spatialChipsRow');
    row.innerHTML = '';
    chips.forEach((txt) => {
      const b = document.createElement('button');
      b.className = 'chip-btn';
      b.type = 'button';
      b.textContent = '+ ' + txt;
      b.addEventListener('click', () => {
        const inp = $('inpAdhocText');
        const cur = inp.value.trim();
        inp.value = cur ? cur + ' ' + txt : txt;
        inp.focus();
      });
      row.appendChild(b);
    });
  }

  // ==================== HAPTICS & BLE ====================
  function triggerHapticPulse(side, intensity, durationMs, patternId, reason = '') {
    const s = getSession();
    const left = side === 'left' || side === 'both' ? intensity : 0;
    const right = side === 'right' || side === 'both' ? intensity : 0;

    if (side === 'left') s.missionTallies.hapticPulses.left++;
    else if (side === 'right') s.missionTallies.hapticPulses.right++;
    else s.missionTallies.hapticPulses.both++;

    BLE.pulse(left, right, durationMs, patternId);
    addEvent('haptic', `Haptic ${side.toUpperCase()} (${intensity}/255, ${durationMs}ms)`, reason);
    persist();
  }

  function updateGlassesVisual(left, right) {
    const lDot = $('svgLeftMotor');
    const rDot = $('svgRightMotor');
    const readout = $('hapticLiveReadout');
    lDot.classList.remove('active', 'warn');
    rDot.classList.remove('active', 'warn');

    if (left > 0) lDot.classList.add(left >= 190 ? 'warn' : 'active');
    if (right > 0) rDot.classList.add(right >= 190 ? 'warn' : 'active');

    readout.textContent = (left === 0 && right === 0)
      ? 'Idle (L: 0 | R: 0)'
      : `ACTIVE — L: ${left} | R: ${right}`;
  }

  function updateBleStatusUI(st) {
    const pill = $('btnBleConnect');
    const txt = $('bleStatusText');
    const badge = $('bleBadge');
    pill.classList.toggle('is-connected', st.connected);
    pill.classList.toggle('is-warn', !st.connected);

    if (st.connected) {
      const bat = st.batteryPct !== null ? ` · ${st.batteryPct}%` : '';
      txt.textContent = `BLE: Connected${bat}`;
      badge.textContent = `Connected${bat}`;
      badge.className = 'badge badge-good';
    } else {
      txt.textContent = 'BLE: Demo Mode';
      badge.textContent = 'Demo Mode (Connect BLE)';
      badge.className = 'badge badge-neutral';
    }
  }

  // ==================== TALLIES, INSTRUMENTS & DEBRIEF ====================
  function getByPath(obj, path) {
    return path.split('.').reduce((acc, k) => (acc ? acc[k] : undefined), obj);
  }

  function setByPath(obj, path, val) {
    const parts = path.split('.');
    const last = parts.pop();
    const target = parts.reduce((acc, k) => acc[k], obj);
    target[last] = val;
  }

  function renderTalliesUI() {
    const s = getSession();
    const e = s.errors;
    const d = e.distractors;
    const m = s.missionTallies;

    $('cntCollisions').textContent = e.collisions;
    $('cntHesitations').textContent = e.hesitations5s;
    $('cntOffCourse').textContent = e.offCourse;
    $('cntDropUtensil').textContent = e.droppedUtensil;
    $('cntKnockItem').textContent = e.knockedItem;
    $('cntSpills').textContent = e.spills;
    $('cntDistChoc').textContent = d.chocolateSpread;
    $('cntDistAlmond').textContent = d.almondButter;
    $('cntDistMayo').textContent = d.mayo;
    $('cntDistOther').textContent = d.other;

    $('btnIndepYes').classList.toggle('selected', e.completedIndependently === true);
    $('btnIndepNo').classList.toggle('selected', e.completedIndependently === false);

    $('cntHeadAligned').textContent = m.headAligned;
    $('cntHeadMisaligned').textContent = m.headMisaligned;
    $('cntHandCane').textContent = m.handCaneOnly;
    $('cntTapClean').textContent = m.tapClean;
    $('cntTapAwkward').textContent = m.tapAwkward;
    $('cntVoiceWake').textContent = m.voiceWakeWord;
    $('cntSpontSpeech').textContent = m.spontaneousSpeech;
    $('cntAdjust').textContent = m.glassesAdjustments;
    $('cntDiscomfort').textContent = m.discomfortFlags;

    const pct = Store.computeHeadAlignmentPct(m);
    $('liveAlignPctBadge').textContent = pct !== null ? `Head Align: ${pct}%` : 'Head Align: —';
  }

  function renderRatingPills(containerId, currentVal, onSelect) {
    const el = $(containerId);
    if (!el) return;
    const max = Number(el.dataset.scale || 5);
    el.innerHTML = '';
    for (let i = 1; i <= max; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rate-pill' + (Number(currentVal) === i ? ' active' : '');
      btn.textContent = String(i);
      btn.addEventListener('click', () => onSelect(i));
      el.appendChild(btn);
    }
  }

  function renderInstruments() {
    const s = getSession();

    // NASA-TLX
    const tlxWrap = $('nasaTlxContainer');
    tlxWrap.innerHTML = '';
    D.NASA_TLX_ITEMS.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'inst-row';
      const cur = s.nasaTlx[item.id];
      const scaleDiv = document.createElement('div');
      scaleDiv.className = 'tlx-scale';
      for (let v = 0; v <= 20; v++) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'tlx-tick' + (cur === v ? ' active' : '');
        b.textContent = String(v);
        b.addEventListener('click', () => {
          s.nasaTlx[item.id] = v;
          persist();
          renderInstruments();
        });
        scaleDiv.appendChild(b);
      }
      row.innerHTML = `<div class="inst-title">${item.title}</div><div class="inst-q">${item.question}</div>`;
      row.appendChild(scaleDiv);
      const anc = document.createElement('div');
      anc.className = 'tlx-anchors';
      anc.innerHTML = `<span>${item.lowLabel} (0)</span><span>${item.highLabel} (20)</span>`;
      row.appendChild(anc);
      tlxWrap.appendChild(row);
    });

    const tlxScore = Store.computeNasaTlxScore(s.nasaTlx);
    const tlxBadge = $('tlxScoreBadge');
    tlxBadge.className = 'score-pill';
    if (tlxScore === null) {
      tlxBadge.textContent = 'TLX: — / 100';
    } else {
      const pass = tlxScore < 40;
      tlxBadge.textContent = `TLX: ${tlxScore} / 100 ${pass ? '(Target <40 ✓)' : '(≥40)'}`;
      tlxBadge.classList.add(pass ? 'pass' : 'fail');
    }

    // SUS
    const susWrap = $('susContainer');
    susWrap.innerHTML = '';
    D.SUS_ITEMS.forEach((item) => {
      const key = 'q' + item.id;
      const cur = s.sus[key];
      const row = document.createElement('div');
      row.className = 'inst-row';
      row.innerHTML = `<div class="inst-title">${item.id}. ${item.text}</div>`;
      const pills = document.createElement('div');
      pills.className = 'rating-pills mt-10';
      for (let r = 1; r <= 5; r++) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'rate-pill' + (cur === r ? ' active' : '');
        b.textContent = String(r);
        b.addEventListener('click', () => {
          s.sus[key] = r;
          persist();
          renderInstruments();
        });
        pills.appendChild(b);
      }
      row.appendChild(pills);
      susWrap.appendChild(row);
    });

    const susScore = Store.computeSusScore(s.sus);
    const susBadge = $('susScoreBadge');
    susBadge.className = 'score-pill';
    if (susScore === null) {
      susBadge.textContent = 'SUS: — / 100';
    } else {
      const pass = susScore > 75;
      susBadge.textContent = `SUS: ${susScore} / 100 ${pass ? '(Target >75 ✓)' : '(≤75)'}`;
      susBadge.classList.add(pass ? 'pass' : 'fail');
    }
  }

  function renderDebriefStats() {
    const s = getSession();
    const m = s.missionTallies;
    $('m1LiveStats').textContent = `Wear: ${Store.formatDuration(s.timers.wearMs)} | Adj: ${m.glassesAdjustments}`;
    $('m2LiveStats').textContent = `Tap: ${m.tapClean + m.tapAwkward} | Voice: ${m.voiceWakeWord}`;
    $('m3LiveStats').textContent = `Cues: ${Store.computeTotalVoiceCues(m)} | Haptics: ${Store.computeTotalHaptics(m)}`;
    const pct = Store.computeHeadAlignmentPct(m);
    $('m4LiveStats').textContent = pct !== null ? `Head Align: ${pct}% (${m.headAligned}/${m.headAligned + m.headMisaligned + m.handCaneOnly})` : 'Head Align: —';
  }

  function renderDebriefForm() {
    const s = getSession();
    const db = s.debrief;

    renderRatingPills('m1ComfortRating', db.m1Comfort10MinRating, (v) => {
      db.m1Comfort10MinRating = v; persist(); renderDebriefForm();
    });
    renderRatingPills('m2TapNaturalness', db.m2TapNaturalness, (v) => {
      db.m2TapNaturalness = v; persist(); renderDebriefForm();
    });
    renderRatingPills('m2VoiceNaturalness', db.m2VoiceNaturalness, (v) => {
      db.m2VoiceNaturalness = v; persist(); renderDebriefForm();
    });
    renderRatingPills('m2SocialAwkwardness', db.m2SocialAwkwardness, (v) => {
      db.m2SocialAwkwardness = v; persist(); renderDebriefForm();
    });
    renderRatingPills('m3OverloadRating', db.m3OverloadRating, (v) => {
      db.m3OverloadRating = v; persist(); renderDebriefForm();
    });
    renderRatingPills('m3ClockClarity', db.m3ClockClarity, (v) => {
      db.m3ClockClarity = v; persist(); renderDebriefForm();
    });
    renderRatingPills('m3HapticHelpfulness', db.m3HapticHelpfulness, (v) => {
      db.m3HapticHelpfulness = v; persist(); renderDebriefForm();
    });
    renderRatingPills('m3AmbientHearing', db.m3AmbientHearingPreserved, (v) => {
      db.m3AmbientHearingPreserved = v; persist(); renderDebriefForm();
    });

    // Pressure points checkboxes
    const ppWrap = $('m1PressureContainer');
    ppWrap.innerHTML = '';
    D.ERGONOMICS_PRESSURE_POINTS.forEach((pt) => {
      const lbl = document.createElement('label');
      lbl.className = 'checkbox-inline';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = Array.isArray(db.m1PressurePoints) && db.m1PressurePoints.includes(pt.id);
      cb.addEventListener('change', () => {
        if (!Array.isArray(db.m1PressurePoints)) db.m1PressurePoints = [];
        if (cb.checked && !db.m1PressurePoints.includes(pt.id)) db.m1PressurePoints.push(pt.id);
        if (!cb.checked) db.m1PressurePoints = db.m1PressurePoints.filter((x) => x !== pt.id);
        persist();
      });
      lbl.appendChild(cb);
      lbl.appendChild(document.createTextNode(pt.label));
      ppWrap.appendChild(lbl);
    });

    document.querySelectorAll('.btn-choice').forEach((btn) => {
      const cur = getByPath(s, btn.dataset.field);
      btn.classList.toggle('selected', cur === btn.dataset.val);
    });

    $('txtM1Notes').value = db.m1Notes || '';
    $('txtM2Notes').value = db.m2Notes || '';
    $('txtM3Notes').value = db.m3Notes || '';
    $('selM4ObserverPattern').value = db.m4ObserverPattern || '';
    $('selM4SelfReport').value = db.m4UserSelfReport || '';
    $('txtM4Notes').value = db.m4CaneVsHandNotes || '';
    $('txtDebriefAudio').value = db.audioVolumeClarity || '';
    $('txtOpenQuotes').value = db.openQuotes || '';
    renderDebriefStats();
  }

  function renderEventFeeds() {
    const s = getSession();
    const renderInto = (el) => {
      if (!el) return;
      el.innerHTML = '';
      if (!s.events || s.events.length === 0) {
        el.innerHTML = '<div class="hint-text">No logged events yet. Actions &amp; quotes appear here with timestamps.</div>';
        return;
      }
      s.events.slice(0, 120).forEach((ev) => {
        const div = document.createElement('div');
        div.className = 'event-item type-' + ev.type;
        div.innerHTML = `
          <div class="event-meta">${ev.wallTime} · ${ev.phase.toUpperCase()} · ${Store.formatSeconds(ev.elapsedMs)}</div>
          <div><strong>${escapeHtml(ev.summary)}</strong> ${ev.detail ? '<span class="hint-text">(' + escapeHtml(ev.detail) + ')</span>' : ''}</div>
        `;
        el.appendChild(div);
      });
    };
    renderInto($('liveEventFeed'));
    renderInto($('reportTimeline'));
    if ($('repEventCount')) $('repEventCount').textContent = `${(s.events || []).length} events`;
  }

  function renderReportTab() {
    const s = getSession();
    const t = s.timers;
    const e = s.errors;
    const m = s.missionTallies;
    const d = e.distractors;

    $('repParticipantTitle').textContent = `${s.participantId} (${s.date})`;
    $('repConditionBadge').textContent = `${s.condition} · ${s.visionProfile}`;
    $('txtLagMisid').value = e.lagOrMisidNotes || '';

    const tlx = Store.computeNasaTlxScore(s.nasaTlx);
    const sus = Store.computeSusScore(s.sus);
    const alignPct = Store.computeHeadAlignmentPct(m);

    $('observerLogSheet').innerHTML = `
      <table class="log-table">
        <thead>
          <tr><th>Metric (PDF §5)</th><th>Measured Value</th><th>Notes / Observed Behavior</th></tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>T1: Navigation Time</strong> (Target &le; 30s)</td>
            <td class="mono-time">${Store.formatSeconds(t.t1Ms)}</td>
            <td>Collisions: <strong>${e.collisions}</strong> · Hesitations &gt;5s: <strong>${e.hesitations5s}</strong> · Off-Course: <strong>${e.offCourse}</strong></td>
          </tr>
          <tr>
            <td><strong>T2: Ingredient Selection</strong></td>
            <td class="mono-time">${Store.formatSeconds(t.t2Ms)}</td>
            <td>Distractors Touched — Choc: <strong>${d.chocolateSpread}</strong>, Almond: <strong>${d.almondButter}</strong>, Mayo: <strong>${d.mayo}</strong>, Other: <strong>${d.other}</strong></td>
          </tr>
          <tr>
            <td><strong>T3: Sandwich Assembly</strong> (Target &le; 180s)</td>
            <td class="mono-time">${Store.formatSeconds(t.t3Ms)}</td>
            <td>Dropped Utensil: <strong>${e.droppedUtensil}</strong> · Knocked: <strong>${e.knockedItem}</strong> · Spills: <strong>${e.spills}</strong></td>
          </tr>
          <tr>
            <td><strong>Total Task Duration</strong></td>
            <td class="mono-time">${Store.formatSeconds(t.totalMs)}</td>
            <td>Completed Independently? <strong>${e.completedIndependently === null ? 'Not set' : (e.completedIndependently ? 'Yes' : 'No')}</strong></td>
          </tr>
          <tr>
            <td><strong>System Cues Triggered</strong></td>
            <td>Voice: <strong>${Store.computeTotalVoiceCues(m)}</strong> | Pings: <strong>${m.audioPings}</strong> | Haptics: <strong>${Store.computeTotalHaptics(m)}</strong></td>
            <td>Terse: ${m.voiceCuesByVerbosity.terse} · Balanced: ${m.voiceCuesByVerbosity.balanced} · Verbose: ${m.voiceCuesByVerbosity.verbose}</td>
          </tr>
          <tr>
            <td><strong>4 Missions &amp; Scales</strong></td>
            <td>NASA-TLX: <strong>${tlx !== null ? tlx : '—'}</strong> | SUS: <strong>${sus !== null ? sus : '—'}</strong></td>
            <td>Wear: <strong>${Store.formatDuration(t.wearMs)}</strong> · Head Align: <strong>${alignPct !== null ? alignPct + '%' : '—'}</strong> · Tap Clean/Awk: ${m.tapClean}/${m.tapAwkward} · Voice Wake: ${m.voiceWakeWord}</td>
          </tr>
        </tbody>
      </table>
    `;

    const sum = Store.computeStudySummary(sessions);
    $('repSessionCount').textContent = `${sum.count} Session${sum.count === 1 ? '' : 's'}`;
    $('studySummaryContainer').innerHTML = `
      <div class="summary-card">
        <div class="summary-label">H1: Efficiency (Mean T1 Nav)</div>
        <div class="summary-val">${sum.aiT1 !== null ? sum.aiT1.toFixed(1) + 's' : '—'}</div>
        <div class="summary-sub">AI Active (n=${sum.aiCount}) vs Baseline: ${sum.baseT1 !== null ? sum.baseT1.toFixed(1) + 's' : '—'} (n=${sum.baselineCount})</div>
      </div>
      <div class="summary-card">
        <div class="summary-label">H2: Accuracy &amp; Safety</div>
        <div class="summary-val">${sum.totalDistractors} dist / ${sum.totalCollisions} col</div>
        <div class="summary-sub">Total distractors &amp; collisions across ${sum.count} runs</div>
      </div>
      <div class="summary-card">
        <div class="summary-label">H3: Mean Workload &amp; Usability</div>
        <div class="summary-val">TLX ${sum.meanTlx !== null ? Math.round(sum.meanTlx) : '—'} · SUS ${sum.meanSus !== null ? Math.round(sum.meanSus) : '—'}</div>
        <div class="summary-sub">Targets: TLX &lt; 40 · SUS &gt; 75</div>
      </div>
      <div class="summary-card">
        <div class="summary-label">M1 &amp; M4: Wear &amp; Pointing</div>
        <div class="summary-val">${sum.meanHeadAlignPct !== null ? Math.round(sum.meanHeadAlignPct) + '% Align' : '—'}</div>
        <div class="summary-sub">&gt;10m comfortable: ${sum.m1TenMinCount}/${sum.m1Responded} · Pref Tap/Voice/Hybrid: ${sum.actuationCounts.tap}/${sum.actuationCounts.voice}/${sum.actuationCounts.hybrid}</div>
      </div>
    `;
    renderEventFeeds();
  }

  // ==================== FULL SESSION SYNC TO UI ====================
  function syncAllFromSession() {
    const s = getSession();
    renderSessionSelect();

    // Setup tab
    $('inpParticipantId').value = s.participantId || '';
    $('inpDate').value = s.date || '';
    $('selVisionProfile').value = s.visionProfile || 'Legally Blind';
    $('selCondition').value = s.condition || 'AI Active';
    const uiVerbosity = getUiVerbosity(s);
    $('selVerbosityCondition').value = uiVerbosity;
    $('selActuationMode').value = s.actuationMode || 'Choice (Tap or Voice)';
    $('selLanguage').value = s.language || 'en';
    $('inpResearchers').value = s.researchers || '';
    $('chkAutoPairHaptic').checked = (s.condition || 'AI Active') === 'AI Active';

    $('selMobilityAid').value = s.preTest.mobilityAid || 'White Cane';
    $('txtKitchenStrategies').value = s.preTest.kitchenStrategies || '';
    $('txtPriorTech').value = s.preTest.priorTech || '';
    $('txtPreNotes').value = s.preTest.notes || '';
    renderRatingPills('preFitRating', s.preTest.initialFitRating, (v) => {
      s.preTest.initialFitRating = v;
      persist();
      syncAllFromSession();
    });

    // Live verbosity switch
    document.querySelectorAll('.v-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.verbosity === uiVerbosity);
    });

    updateWearTimerUI();
    updatePhaseTimersUI();
    renderTalliesUI();
    renderSpatialChips();
    renderCueGrid();
    renderInstruments();
    renderDebriefForm();
    renderEventFeeds();
    if (activeTab === 'report') renderReportTab();
  }

  // ==================== VOICE & AUDIO SETTINGS MODAL ====================
  function populateVoiceDropdown() {
    const sel = $('selBrowserVoice');
    if (!sel) return;
    const all = TTS.getVoices();
    const current = TTS.getSettings().voiceURI || '';
    sel.innerHTML = '';

    const autoOpt = document.createElement('option');
    autoOpt.value = '';
    const autoVoice = TTS.getActiveVoice(getSession().language);
    autoOpt.textContent = autoVoice
      ? `Auto (Recommended: ${autoVoice.name})`
      : 'Auto (Google UK English / Match Language)';
    sel.appendChild(autoOpt);

    const isNatural = (v) => /google|natural|neural|online/i.test(v.name || '');
    const naturalList = all.filter(isNatural);
    const systemList = all.filter((v) => !isNatural(v));

    const appendGroup = (label, list) => {
      if (list.length === 0) return;
      const grp = document.createElement('optgroup');
      grp.label = label;
      list.forEach((v) => {
        const opt = document.createElement('option');
        opt.value = v.voiceURI;
        opt.textContent = `${v.name} (${v.lang})`;
        grp.appendChild(opt);
      });
      sel.appendChild(grp);
    };

    appendGroup('Google & Natural Voices', naturalList);
    appendGroup('System Voices', systemList);
    sel.value = current;
  }

  function openSettingsModal() {
    TTS.refreshVoices();
    populateVoiceDropdown();
    const st = TTS.getSettings();
    const rate = Number(st.rate) || 1.0;
    const pitch = Number(st.pitch) || 1.0;
    const pct = Math.round((Number(st.volume) || 1) * 100);

    $('rngSpeechRate').value = rate.toFixed(2);
    $('lblSpeechRate').textContent = rate.toFixed(2) + 'x';
    $('rngSpeechPitch').value = pitch.toFixed(2);
    $('lblSpeechPitch').textContent = pitch.toFixed(2);
    $('rngTtsVolume').value = String(pct);
    $('lblTtsVolume').textContent = pct + '%';
    $('settingsModal').classList.remove('hidden');
  }

  function saveSettingsFromModal(closeModal = true) {
    TTS.saveSettings({
      voiceURI: $('selBrowserVoice').value,
      rate: Number($('rngSpeechRate').value),
      pitch: Number($('rngSpeechPitch').value),
      volume: Number($('rngTtsVolume').value) / 100
    });
    if (closeModal) {
      $('settingsModal').classList.add('hidden');
    }
  }

  function populateDropdowns() {
    const fill = (selId, items, textFn) => {
      const el = $(selId);
      el.innerHTML = '';
      items.forEach((it) => {
        const opt = document.createElement('option');
        opt.value = it.id;
        opt.textContent = textFn ? textFn(it) : it.label;
        el.appendChild(opt);
      });
    };
    fill('selAdhocStyle', D.DELIVERY_STYLES);
    fill('selHapPattern', D.HAPTIC_PATTERNS, (p) => p.name);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ==================== EVENT BINDINGS ====================
  function bindEvents() {
    // Tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Session CRUD
    $('sessionSelect').addEventListener('change', (e) => {
      if (wearRunning) toggleWearTimer(false);
      stopPhaseTicker();
      activeId = e.target.value;
      persist();
      syncAllFromSession();
    });

    $('btnNewSession').addEventListener('click', () => {
      if (wearRunning) toggleWearTimer(false);
      stopPhaseTicker();
      const s = Store.createSession(nextParticipantId());
      s.verbosityCondition = 'terse';
      sessions.push(s);
      activeId = s.id;
      persist();
      syncAllFromSession();
      switchTab('setup');
    });

    $('btnDeleteSession').addEventListener('click', () => {
      if (sessions.length <= 1) {
        showBanner('Cannot delete the only remaining session.');
        return;
      }
      const cur = getSession();
      if (!confirm(`Delete session ${cur.participantId}?`)) return;
      sessions = sessions.filter((s) => s.id !== cur.id);
      activeId = sessions[0].id;
      persist();
      syncAllFromSession();
    });

    // Topbar controls
    $('btnThemeToggle').addEventListener('click', toggleTheme);
    $('btnFontScale').addEventListener('click', cycleFontScale);
    $('btnWearTimerToggle').addEventListener('click', () => toggleWearTimer());

    $('btnBleConnect').addEventListener('click', async () => {
      const st = BLE.getStatus();
      if (st.connected) {
        await BLE.disconnect();
        addEvent('system', 'BLE disconnected');
        return;
      }
      try {
        const res = await BLE.connect();
        await BLE.setTapHaptic($('chkTapHaptic').checked);
        addEvent('system', 'BLE connected to ' + res.deviceName);
      } catch (err) {
        showBanner(err.message);
      }
    });

    $('btnOpenSettings').addEventListener('click', openSettingsModal);
    $('btnCloseSettings').addEventListener('click', () => $('settingsModal').classList.add('hidden'));
    $('btnSaveSettings').addEventListener('click', () => saveSettingsFromModal(true));

    $('btnRefreshVoices').addEventListener('click', () => {
      TTS.refreshVoices();
      populateVoiceDropdown();
    });

    $('rngSpeechRate').addEventListener('input', (e) => {
      $('lblSpeechRate').textContent = Number(e.target.value).toFixed(2) + 'x';
    });
    $('rngSpeechPitch').addEventListener('input', (e) => {
      $('lblSpeechPitch').textContent = Number(e.target.value).toFixed(2);
    });
    $('rngTtsVolume').addEventListener('input', (e) => {
      $('lblTtsVolume').textContent = e.target.value + '%';
    });

    $('btnTestVoice').addEventListener('click', async () => {
      saveSettingsFromModal(false);
      try {
        const res = await TTS.speak('Peanut butter is at two o\'clock, behind the bread.', { lang: getSession().language });
        showBanner(`Voice test played using ${res.engine} (${res.latencyMs} ms).`);
      } catch (err) {
        showBanner('Voice test failed: ' + err.message);
      }
    });

    $('btnEmergencyStop').addEventListener('click', emergencyStopAll);

    // Setup tab bindings
    const bindField = (elId, path, onAfter) => {
      $(elId).addEventListener('input', (e) => {
        setByPath(getSession(), path, e.target.value);
        persist();
        if (onAfter) onAfter(e.target.value);
      });
    };

    bindField('inpParticipantId', 'participantId', renderSessionSelect);
    bindField('inpDate', 'date', renderSessionSelect);
    bindField('selVisionProfile', 'visionProfile');
    bindField('selCondition', 'condition', (cond) => {
      $('chkAutoPairHaptic').checked = cond === 'AI Active';
      renderSessionSelect();
    });
    bindField('selVerbosityCondition', 'verbosityCondition', () => syncAllFromSession());
    bindField('selActuationMode', 'actuationMode');
    bindField('selLanguage', 'language', (lang) => {
      TTS.setLanguage(lang);
      renderSpatialChips();
      renderCueGrid();
    });
    bindField('inpResearchers', 'researchers');
    bindField('selMobilityAid', 'preTest.mobilityAid');
    bindField('txtKitchenStrategies', 'preTest.kitchenStrategies');
    bindField('txtPriorTech', 'preTest.priorTech');
    bindField('txtPreNotes', 'preTest.notes');

    $('btnStartTrialFromSetup').addEventListener('click', () => {
      toggleWearTimer(true);
      switchTab('live');
    });

    // Live Phase Timers
    document.querySelectorAll('[data-phase-btn]').forEach((btn) => {
      btn.addEventListener('click', () => togglePhase(btn.dataset.phaseBtn));
    });

    $('btnResetPhaseTimers').addEventListener('click', () => {
      if (!confirm('Reset T1, T2, T3 timers for this participant?')) return;
      stopPhaseTicker();
      const t = getSession().timers;
      t.t1Ms = 0; t.t2Ms = 0; t.t3Ms = 0; t.totalMs = 0; t.activePhase = null;
      persist();
      updatePhaseTimersUI();
      addEvent('system', 'Phase timers reset');
    });

    // Tallies (left click +1, right click -1)
    document.querySelectorAll('.tally-btn').forEach((btn) => {
      const path = btn.dataset.tally;
      const deltaFn = (delta) => {
        const s = getSession();
        const next = Math.max(0, (Number(getByPath(s, path)) || 0) + delta);
        setByPath(s, path, next);
        persist();
        renderTalliesUI();
        if (delta > 0) {
          const isErr = path.startsWith('errors.');
          addEvent(isErr ? 'error' : 'system', `${btn.querySelector('span').textContent} -> ${next}`);
        }
      };
      btn.addEventListener('click', () => deltaFn(1));
      btn.addEventListener('contextmenu', (e) => { e.preventDefault(); deltaFn(-1); });
    });

    $('btnIndepYes').addEventListener('click', () => {
      getSession().errors.completedIndependently = true; persist(); renderTalliesUI();
    });
    $('btnIndepNo').addEventListener('click', () => {
      getSession().errors.completedIndependently = false; persist(); renderTalliesUI();
    });

    // Cue categories & verbosity
    document.querySelectorAll('.cat-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCueCat = btn.dataset.cat;
        document.querySelectorAll('.cat-tab').forEach((b) => b.classList.toggle('active', b === btn));
        renderCueGrid();
      });
    });

    document.querySelectorAll('.v-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = getSession();
        s.verbosityCondition = btn.dataset.verbosity;
        $('selVerbosityCondition').value = s.verbosityCondition;
        document.querySelectorAll('.v-btn').forEach((b) => b.classList.toggle('active', b === btn));
        persist();
        renderCueGrid();
      });
    });

    // Adhoc TTS
    $('btnSpeakAdhoc').addEventListener('click', speakAdhoc);
    $('inpAdhocText').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); speakAdhoc(); }
    });

    $('btnSaveCustomCue').addEventListener('click', () => {
      const text = $('inpAdhocText').value.trim();
      if (!text) return;
      const label = prompt('Short button label for this custom cue:', text.slice(0, 24));
      if (!label) return;
      const s = getSession();
      s.customCues.push({ id: 'cust_' + Date.now(), label, text });
      persist();
      activeCueCat = 'custom';
      document.querySelectorAll('.cat-tab').forEach((b) => b.classList.toggle('active', b.dataset.cat === 'custom'));
      renderCueGrid();
      showBanner('Saved custom cue "' + label + '".');
    });

    // Spatial Audio Pings
    const logPing = (name) => {
      const s = getSession();
      s.missionTallies.audioPings++;
      persist();
      addEvent('voice', 'Spatial Audio: ' + name);
    };
    $('btnPingLeft').addEventListener('click', () => { TTS.pingLeft(); logPing('Ping Left'); });
    $('btnPingCenter').addEventListener('click', () => { TTS.pingCenter(); logPing('Ping Center'); });
    $('btnPingRight').addEventListener('click', () => { TTS.pingRight(); logPing('Ping Right'); });
    $('btnChimeSuccess').addEventListener('click', () => { TTS.chimeSuccess(); logPing('Success Chime'); });
    $('btnToneWarning').addEventListener('click', () => { TTS.toneWarning(); logPing('Hazard Tone'); });

    // Haptic Quick Buttons
    $('btnHapLeftNudge').addEventListener('click', () => triggerHapticPulse('left', 130, 260, 0, 'Quick Nudge'));
    $('btnHapRightNudge').addEventListener('click', () => triggerHapticPulse('right', 130, 260, 0, 'Quick Nudge'));
    $('btnHapLeftWarn').addEventListener('click', () => triggerHapticPulse('left', 235, 500, 2, 'Quick Warn'));
    $('btnHapRightWarn').addEventListener('click', () => triggerHapticPulse('right', 235, 500, 2, 'Quick Warn'));
    $('btnHapDoubleAck').addEventListener('click', () => triggerHapticPulse('both', 140, 320, 1, 'Double Ack'));
    $('btnHapTripleWarn').addEventListener('click', () => triggerHapticPulse('both', 245, 650, 2, 'Triple Stop'));
    $('btnHapSweepLR').addEventListener('click', () => triggerHapticPulse('both', 170, 500, 5, 'Sweep L->R'));
    $('btnHapSweepRL').addEventListener('click', () => triggerHapticPulse('both', 170, 500, 6, 'Sweep R->L'));

    $('rngLeftInt').addEventListener('input', (e) => { $('lblLeftInt').textContent = e.target.value; });
    $('rngRightInt').addEventListener('input', (e) => { $('lblRightInt').textContent = e.target.value; });
    $('rngHapDur').addEventListener('input', (e) => { $('lblHapDur').textContent = e.target.value; });
    $('btnHapCustomSend').addEventListener('click', () => {
      const l = Number($('rngLeftInt').value);
      const r = Number($('rngRightInt').value);
      const dur = Number($('rngHapDur').value);
      const pat = Number($('selHapPattern').value);
      const side = l > 0 && r > 0 ? 'both' : l > 0 ? 'left' : 'right';
      const s = getSession();
      s.missionTallies.hapticPulses[side]++;
      BLE.pulse(l, r, dur, pat);
      addEvent('haptic', `Custom Haptic L:${l} R:${r} (${dur}ms, pat ${pat})`);
      persist();
    });
    $('btnHapStop').addEventListener('click', () => BLE.stopAll());

    $('chkTapHaptic').addEventListener('change', async (e) => {
      uiPrefs.tapHaptic = Boolean(e.target.checked);
      saveUiPrefs();
      await BLE.setTapHaptic(uiPrefs.tapHaptic);
      addEvent('system', 'Tap haptic tick ' + (uiPrefs.tapHaptic ? 'enabled' : 'disabled'));
    });

    // Quick Qualitative Notes
    const submitNote = () => {
      const inp = $('inpQuickNote');
      const txt = inp.value.trim();
      if (!txt) return;
      const tag = $('selNoteTag').value;
      addEvent('note', `[${tag}] ${txt}`);
      inp.value = '';
    };
    $('btnAddQuickNote').addEventListener('click', submitNote);
    $('inpQuickNote').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); submitNote(); }
    });

    // Debrief choices & textareas
    document.querySelectorAll('.btn-choice').forEach((btn) => {
      btn.addEventListener('click', () => {
        setByPath(getSession(), btn.dataset.field, btn.dataset.val);
        persist();
        renderDebriefForm();
      });
    });

    bindField('txtM1Notes', 'debrief.m1Notes');
    bindField('txtM2Notes', 'debrief.m2Notes');
    bindField('txtM3Notes', 'debrief.m3Notes');
    bindField('selM4ObserverPattern', 'debrief.m4ObserverPattern');
    bindField('selM4SelfReport', 'debrief.m4UserSelfReport');
    bindField('txtM4Notes', 'debrief.m4CaneVsHandNotes');
    bindField('txtDebriefAudio', 'debrief.audioVolumeClarity');
    bindField('txtOpenQuotes', 'debrief.openQuotes');
    bindField('txtLagMisid', 'errors.lagOrMisidNotes');

    // Report exports
    $('btnExportSessionJson').addEventListener('click', () => {
      const s = getSession();
      Store.downloadFile(`cyclops_${s.participantId}_${s.date}.json`, JSON.stringify(s, null, 2), 'application/json');
    });
    $('btnExportAllJson').addEventListener('click', () => {
      Store.downloadFile(`cyclops_all_sessions_${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(sessions, null, 2), 'application/json');
    });
    $('btnExportAllCsv').addEventListener('click', () => {
      const csv = Store.exportAllCSV(sessions);
      Store.downloadFile(`cyclops_study_data_${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8');
    });
    $('inpImportJson').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const res = Store.importJSON(text, sessions);
        sessions = res.sessions;
        persist();
        syncAllFromSession();
        showBanner(`Imported ${res.importedCount} session(s).`);
      } catch (err) {
        showBanner('Import error: ' + err.message);
      }
      e.target.value = '';
    });
    $('btnPrintReport').addEventListener('click', () => global.print());

    // Keyboard shortcuts (guarded against inputs)
    global.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        emergencyStopAll();
        return;
      }
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!$('settingsModal').classList.contains('hidden')) return;

      if (e.key === '/') {
        e.preventDefault();
        if (activeTab !== 'live') switchTab('live');
        $('inpAdhocText').focus();
        return;
      }

      if (activeTab !== 'live') return;

      if (/^[1-9]$/.test(e.key)) {
        const idx = Number(e.key) - 1;
        const cues = getVisibleCues();
        if (cues[idx]) {
          e.preventDefault();
          const cardEl = document.querySelector(`.cue-card[data-cue-index="${idx}"]`);
          triggerCue(cues[idx], cardEl);
        }
      } else if (e.key === 'q') {
        e.preventDefault();
        triggerHapticPulse('left', 130, 260, 0, 'Hotkey Q');
      } else if (e.key === 'Q') {
        e.preventDefault();
        triggerHapticPulse('left', 235, 500, 2, 'Hotkey Shift+Q');
      } else if (e.key === 'e') {
        e.preventDefault();
        triggerHapticPulse('right', 130, 260, 0, 'Hotkey E');
      } else if (e.key === 'E') {
        e.preventDefault();
        triggerHapticPulse('right', 235, 500, 2, 'Hotkey Shift+E');
      }
    });
  }

  function emergencyStopAll() {
    TTS.stopAll();
    BLE.stopAll();
    addEvent('system', 'EMERGENCY STOP triggered (Audio + Haptics cut)');
  }

  // ==================== UI THEME & FONT SCALE ====================
  const UI_PREFS_KEY = 'cyclops_ui_prefs_v1';
  let uiPrefs = { theme: 'light', fontScale: 'md', tapHaptic: true };

  function loadUiPrefs() {
    try {
      const raw = localStorage.getItem(UI_PREFS_KEY);
      if (raw) uiPrefs = Object.assign({ theme: 'light', fontScale: 'md', tapHaptic: true }, JSON.parse(raw));
    } catch (_) {}
    applyUiPrefs();
  }

  function saveUiPrefs() {
    try {
      localStorage.setItem(UI_PREFS_KEY, JSON.stringify(uiPrefs));
    } catch (_) {}
  }

  function applyUiPrefs() {
    const theme = uiPrefs.theme === 'dark' ? 'dark' : 'light';
    const scale = ['md', 'lg', 'xl'].includes(uiPrefs.fontScale) ? uiPrefs.fontScale : 'md';
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.font = scale;

    const themeBtn = $('btnThemeToggle');
    if (themeBtn) {
      themeBtn.textContent = theme === 'dark' ? '☀ Clear' : '☾ Dark';
    }
    const fontBtn = $('btnFontScale');
    if (fontBtn) {
      const labels = { md: 'A Text', lg: 'A+ Large', xl: 'A++ XL' };
      fontBtn.textContent = labels[scale];
    }
    const tapChk = $('chkTapHaptic');
    if (tapChk) {
      tapChk.checked = uiPrefs.tapHaptic !== false;
    }
  }

  function toggleTheme() {
    uiPrefs.theme = uiPrefs.theme === 'dark' ? 'light' : 'dark';
    saveUiPrefs();
    applyUiPrefs();
  }

  function cycleFontScale() {
    const order = ['md', 'lg', 'xl'];
    const nextIdx = (order.indexOf(uiPrefs.fontScale) + 1) % order.length;
    uiPrefs.fontScale = order[nextIdx];
    saveUiPrefs();
    applyUiPrefs();
  }

  // ==================== INITIALIZATION ====================
  async function init() {
    loadUiPrefs();
    populateDropdowns();
    bindEvents();

    BLE.setCallbacks({
      onStatusChange: updateBleStatusUI,
      onPulseVisual: (l, r) => updateGlassesVisual(l, r),
      onTempleTap: (counter) => {
        const s = getSession();
        s.missionTallies.tapClean++;
        persist();
        renderTalliesUI();
        if ($('chkTapHaptic').checked) {
          updateGlassesVisual(0, 155);
          setTimeout(() => updateGlassesVisual(0, 0), 120);
        }
        addEvent('system', `Capacitive Temple Tap detected (#${counter})`);
        TTS.pingRight();
      },
      onLog: (msg) => showBanner(msg)
    });
    updateBleStatusUI(BLE.getStatus());

    TTS.setLanguage(getSession().language || 'en');
    await TTS.init((st) => {
      const pill = $('btnOpenSettings');
      pill.classList.toggle('is-active', st.ready);
      pill.classList.toggle('is-warn', !st.ready);
      const shortName = st.activeVoiceName.replace(/\s*\([^)]*\)/g, '');
      $('ttsStatusText').textContent = 'Voice: ' + shortName;
      if (!$('settingsModal').classList.contains('hidden')) {
        populateVoiceDropdown();
      }
    });

    if (!BLE.isSecureContextOk()) {
      showBanner('Opened via file:// — Web Bluetooth requires opening the GitHub Pages URL (HTTPS) or launching start_platform.bat (http://127.0.0.1:8080).', 0);
    }

    syncAllFromSession();
  }

  global.addEventListener('DOMContentLoaded', init);
})(window);
