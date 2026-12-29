(function (global) {
  "use strict";

  const { data, physics, audio, charts } = global.BDVLab;
  const {
    OILS,
    STANDARDS,
    ELECTRODES,
    MOISTURE_LEVELS,
    PARTICLE_LEVELS,
    AGING_LEVELS,
    ELECTRODE_FINISH,
    DEMO_BENCHMARK,
    QUIZ_QUESTIONS,
    RUBRIC
  } = data;

  const $ = (id) => document.getElementById(id);
  const STORAGE_THEME = "bdv_lab_theme_v3";
  const STORAGE_SESSION = "bdv_lab_session_v3";
  const STORAGE_HISTORY = "bdv_lab_history_v3";

  // Application state
  const state = {
    oilFilled: false,
    lidClosed: false,
    ltOn: false,
    htOn: false,
    running: false,
    autoRamping: false,
    manualActive: false,
    stirrerOn: false,
    showFieldLines: true,
    scopePaused: false,
    freqHz: 50,
    seqActive: false,
    seqResting: false,
    seqRestRemaining: 0,
    seqRestTotal: 0,

    // Smooth interpolated display values (60 FPS)
    voltageNow: 0,
    displayVoltage: 0,
    targetGap: 2.5,
    displayGap: 2.5,
    scopePhase: 0,
    waveTime: 0,
    flashIntensity: 0,
    pourTimer: 0,
    lastFrameTime: 0,
    lastRampPlotPush: 0,

    // Active shot snapshot
    elapsedRamp: 0,
    activeTarget: 0,
    activeGap: 2.5,
    activeRamp: 5.0,
    activeSample: "mineral",
    activeElectrode: "mushroom",
    activeMoisture: "dry",
    activeParticle: "clean",
    activeAging: "fresh",
    activeFinish: "polished",
    activeTemp: 25,

    sparkTimeout: null,
    plotPoints: [],
    prevPoints: [],
    lastBreakdownKV: null,
    hoverPlotX: null,
    readings: [],
    history: [],
    particles: [],
    lastHudText: ""
  };

  /* -------------------- Helpers -------------------- */
  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[ch]);
  }

  function setStatus(id, tone, html) {
    const el = $(id);
    if (!el) return;
    el.className = "status" + (tone ? " " + tone : "");
    el.innerHTML = html;
  }

  function toast(message, tone = "") {
    const stack = $("toastStack");
    if (!stack) return;
    const node = document.createElement("div");
    node.className = "toast" + (tone ? " " + tone : "");
    node.textContent = message;
    stack.appendChild(node);
    setTimeout(() => {
      node.classList.add("out");
      setTimeout(() => node.remove(), 240);
    }, 2800);
  }

  /* -------------------- Theme & Audio -------------------- */
  function applyTheme(theme) {
    const next = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    $("themeIcon").textContent = next === "dark" ? "☀️" : "🌙";
    $("themeLabel").textContent = next === "dark" ? "Light" : "Dark";
    try { localStorage.setItem(STORAGE_THEME, next); } catch (_) {}
    redrawStaticCharts();
  }

  function refreshAudioBtn() {
    const muted = audio.isMuted();
    $("soundToggleBtn").setAttribute("aria-pressed", String(!muted));
    $("soundIcon").textContent = muted ? "🔇" : "🔊";
    $("soundLabel").textContent = muted ? "Muted" : "Sound ON";
  }

  /* -------------------- Analog Kilovoltmeter (Exact Trig) -------------------- */
  function buildMeterScale() {
    const cx = 130, cy = 140, rOuter = 88;
    const ns = "http://www.w3.org/2000/svg";
    const tickGroup = $("meterTicks");
    tickGroup.innerHTML = "";

    const pt = (kv, r) => {
      const th = Math.PI * (1 - kv / 100);
      return { x: cx + r * Math.cos(th), y: cy - r * Math.sin(th) };
    };

    const p80 = pt(80, rOuter - 2);
    const p100 = pt(100, rOuter - 2);
    $("meterDangerArc").setAttribute("d", `M ${p80.x.toFixed(2)} ${p80.y.toFixed(2)} A ${rOuter - 2} ${rOuter - 2} 0 0 1 ${p100.x.toFixed(2)} ${p100.y.toFixed(2)}`);

    for (let kv = 0; kv <= 100; kv += 5) {
      const isMajor = kv % 20 === 0;
      const isMid = kv % 10 === 0 && !isMajor;
      const innerR = isMajor ? rOuter - 12 : isMid ? rOuter - 8.5 : rOuter - 5.5;
      const a = pt(kv, rOuter);
      const b = pt(kv, innerR);

      const line = document.createElementNS(ns, "line");
      line.setAttribute("x1", a.x.toFixed(2));
      line.setAttribute("y1", a.y.toFixed(2));
      line.setAttribute("x2", b.x.toFixed(2));
      line.setAttribute("y2", b.y.toFixed(2));
      line.setAttribute("stroke", kv >= 80 ? "#b91c1c" : "#1f2937");
      line.setAttribute("stroke-width", isMajor ? "2.1" : isMid ? "1.4" : "1");
      tickGroup.appendChild(line);

      if (isMajor) {
        const lp = pt(kv, rOuter - 23);
        const text = document.createElementNS(ns, "text");
        text.setAttribute("x", lp.x.toFixed(2));
        text.setAttribute("y", (lp.y + 3.5).toFixed(2));
        text.setAttribute("text-anchor", "middle");
        text.setAttribute("font-size", "10.5");
        text.setAttribute("font-weight", "800");
        text.setAttribute("fill", kv >= 80 ? "#991b1b" : "#111827");
        text.textContent = String(kv);
        tickGroup.appendChild(text);
      }
    }
  }

  /* -------------------- Symmetric Electrode & E-Field SVG -------------------- */
  function getTipCoords(gapMm) {
    const halfGap = 14 + gapMm * 12;
    return { leftTip: 280 - halfGap, rightTip: 280 + halfGap, cy: 152, halfGap };
  }

  function renderElectrodes(gapMm) {
    const profile = $("electrodeType").value || "mushroom";
    const { leftTip, rightTip, cy } = getTipCoords(gapMm);
    $("svgGapText").textContent = gapMm.toFixed(2) + " mm";
    $("cellProfileLabel").textContent = ELECTRODES[profile].label.toUpperCase();

    const ns = "http://www.w3.org/2000/svg";
    const layer = $("electrodeLayer");
    layer.innerHTML = "";

    const makeEl = (tag, attrs) => {
      const el = document.createElementNS(ns, tag);
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
      return el;
    };

    const drawSide = (isLeft) => {
      const dir = isLeft ? 1 : -1;
      const tipX = isLeft ? leftTip : rightTip;
      const wallX = isLeft ? 64 : 496;
      const g = makeEl("g", {});

      const shaftEndX = tipX - dir * (profile === "disk" ? 12 : 18);
      g.appendChild(makeEl("rect", {
        x: Math.min(wallX, shaftEndX).toFixed(1),
        y: (cy - 10).toFixed(1),
        width: Math.max(8, Math.abs(shaftEndX - wallX)).toFixed(1),
        height: 20,
        rx: 3,
        fill: "url(#brassGrad)",
        stroke: "#78490d",
        "stroke-width": 1.6
      }));

      const collarOff = profile === "disk" ? 8 : 18;
      g.appendChild(makeEl("rect", {
        x: (isLeft ? tipX - collarOff - 10 : tipX + collarOff).toFixed(1),
        y: (cy - 15).toFixed(1),
        width: 10,
        height: 30,
        rx: 2.5,
        fill: "url(#brassGrad)",
        stroke: "#78490d",
        "stroke-width": 1.4
      }));

      if (profile === "mushroom") {
        const backX = tipX - dir * 18;
        const ctrlX = tipX + dir * 16;
        g.appendChild(makeEl("path", {
          d: `M ${backX.toFixed(1)} ${cy - 34} Q ${ctrlX.toFixed(1)} ${cy} ${backX.toFixed(1)} ${cy + 34} Q ${(backX - dir * 9).toFixed(1)} ${cy} ${backX.toFixed(1)} ${cy - 34} Z`,
          fill: "url(#brassGrad)",
          stroke: "#78490d",
          "stroke-width": 1.8,
          "stroke-linejoin": "round"
        }));
      } else if (profile === "spherical") {
        const r = 21;
        const scx = tipX - dir * r;
        g.appendChild(makeEl("circle", { cx: scx.toFixed(1), cy, r, fill: "url(#brassGrad)", stroke: "#78490d", "stroke-width": 1.8 }));
        g.appendChild(makeEl("ellipse", { cx: (scx - dir * 5).toFixed(1), cy: cy - 7, rx: 6, ry: 3.5, fill: "#fef9c3", opacity: 0.65 }));
      } else {
        g.appendChild(makeEl("rect", {
          x: (isLeft ? tipX - 11 : tipX).toFixed(1),
          y: cy - 30,
          width: 11,
          height: 60,
          rx: 3,
          fill: "url(#brassGrad)",
          stroke: "#78490d",
          "stroke-width": 1.8
        }));
      }
      return g;
    };

    layer.appendChild(drawSide(true));
    layer.appendChild(drawSide(false));
  }

  function renderFieldLines(gapMm, vRms) {
    const group = $("fieldLinesLayer");
    if (!state.showFieldLines || vRms < 0.8 || !state.oilFilled) {
      group.innerHTML = "";
      return;
    }
    const { leftTip, rightTip, cy } = getTipCoords(gapMm);
    const ns = "http://www.w3.org/2000/svg";
    const stress = state.activeTarget > 0 ? Math.min(1, vRms / state.activeTarget) : vRms / 80;
    const stroke = stress > 0.78 ? "#f59e0b" : "#0ea5e9";
    const alpha = (0.18 + stress * 0.58).toFixed(2);
    const offsets = [-34, -22, -11, 0, 11, 22, 34];

    group.innerHTML = "";
    offsets.forEach((off) => {
      const bow = off * 1.48;
      const p = document.createElementNS(ns, "path");
      const d = `M ${leftTip.toFixed(1)} ${(cy + off * 0.65).toFixed(1)} Q 280 ${(cy + bow).toFixed(1)} ${rightTip.toFixed(1)} ${(cy + off * 0.65).toFixed(1)}`;
      p.setAttribute("d", d);
      p.setAttribute("fill", "none");
      p.setAttribute("stroke", stroke);
      p.setAttribute("stroke-width", off === 0 ? "1.8" : "1.1");
      p.setAttribute("stroke-dasharray", stress > 0.68 ? "none" : "4 4");
      p.setAttribute("opacity", alpha);
      group.appendChild(p);
    });
  }

  /* -------------------- Particle Physics & Post-Breakdown Bubbles -------------------- */
  function rebuildParticles() {
    const lvl = PARTICLE_LEVELS[$("particleLevel").value] || PARTICLE_LEVELS.clean;
    const group = $("particleGroup");
    group.innerHTML = "";
    state.particles = [];
    if (!state.oilFilled || lvl.count === 0) return;

    const ns = "http://www.w3.org/2000/svg";
    for (let i = 0; i < lvl.count; i++) {
      const x = 76 + Math.random() * 408;
      const y = 96 + Math.random() * 134;
      const vx = (Math.random() - 0.5) * 14;
      const vy = (Math.random() - 0.5) * 9;
      const r = 1.1 + (i % 3) * 0.55;
      const dot = document.createElementNS(ns, "circle");
      dot.setAttribute("r", r.toFixed(1));
      dot.setAttribute("fill", i % 4 === 0 ? "#475569" : "#78350f");
      dot.setAttribute("opacity", "0.56");
      dot.setAttribute("cx", x.toFixed(1));
      dot.setAttribute("cy", y.toFixed(1));
      group.appendChild(dot);
      state.particles.push({ x, y, vx, vy, el: dot });
    }
  }

  function stepParticles(dt) {
    if (!state.oilFilled || !state.particles.length) return;
    const temp = Number($("oilTemp").value) || 25;
    const mobility = 0.6 + (temp - 15) / 55;
    const swirl = state.stirrerOn ? 3.2 : 1.0;
    const fieldPull = state.running ? (state.voltageNow / 100) * 28 : 0;

    for (const p of state.particles) {
      if (state.stirrerOn) {
        // Gentle vortex toward center-bottom and up the sides
        const dx = 280 - p.x;
        p.vx += (dx * 0.04 + (Math.random() - 0.5) * 4) * dt * 10;
        p.vy += (p.y > 195 ? -20 : 8) * dt;
      }
      if (fieldPull > 2) {
        // Dielectrophoretic pull toward electrode gap center
        p.vx += ((280 - p.x) / 140) * fieldPull * dt;
        p.vy += ((152 - p.y) / 90) * fieldPull * dt;
      }
      p.vx = Math.max(-42, Math.min(42, p.vx * (1 - 0.35 * dt)));
      p.vy = Math.max(-34, Math.min(34, p.vy * (1 - 0.35 * dt)));
      p.x += p.vx * dt * mobility * swirl * 0.45;
      p.y += p.vy * dt * mobility * swirl * 0.45;

      if (p.x < 68) { p.x = 68; p.vx = Math.abs(p.vx); }
      if (p.x > 492) { p.x = 492; p.vx = -Math.abs(p.vx); }
      if (p.y < 92) { p.y = 92; p.vy = Math.abs(p.vy); }
      if (p.y > 236) { p.y = 236; p.vy = -Math.abs(p.vy); }

      p.el.setAttribute("cx", p.x.toFixed(1));
      p.el.setAttribute("cy", p.y.toFixed(1));
    }
  }

  function spawnBreakdownBubbles() {
    const group = $("bubbleGroup");
    const ns = "http://www.w3.org/2000/svg";
    for (let i = 0; i < 10; i++) {
      const b = document.createElementNS(ns, "circle");
      b.setAttribute("cx", (255 + Math.random() * 50).toFixed(1));
      b.setAttribute("cy", (142 + Math.random() * 22).toFixed(1));
      b.setAttribute("r", (1.6 + Math.random() * 2.4).toFixed(1));
      b.setAttribute("fill", "#fef9c3");
      b.setAttribute("stroke", "#ca8a04");
      b.setAttribute("stroke-width", "0.6");
      b.setAttribute("class", "bubble-rise");
      b.style.animationDelay = `${(i * 0.06).toFixed(2)}s`;
      group.appendChild(b);
      setTimeout(() => b.remove(), 2200);
    }
  }

  function updateOilVisual(updateMessage = true) {
    const oil = OILS[$("oilType").value] || OILS.mineral;
    const moisture = MOISTURE_LEVELS[$("moistureLevel").value] || MOISTURE_LEVELS.dry;
    const aging = AGING_LEVELS[$("agingLevel").value] || AGING_LEVELS.fresh;

    if (!state.oilFilled) {
      $("oilLiquid").setAttribute("y", "247");
      $("oilLiquid").setAttribute("height", "0");
      $("oilSurface").setAttribute("opacity", "0");
      $("moistureHaze").setAttribute("opacity", "0");
      $("agingTint").setAttribute("opacity", "0");
      $("svgOilText").setAttribute("fill", "#64748b");
      $("svgOilText").textContent = "EMPTY CELL";
      rebuildParticles();
      if (updateMessage) {
        setStatus("oilInfo", "warn", `${escapeHtml(oil.note)} Click <strong>Fill oil</strong> to fill the vessel.`);
      }
      return;
    }

    $("oilStopTop").setAttribute("stop-color", oil.palette.top);
    $("oilStopBot").setAttribute("stop-color", oil.palette.bottom);
    $("oilStopTop").setAttribute("stop-opacity", String(oil.palette.opacity - 0.08));
    $("oilStopBot").setAttribute("stop-opacity", String(oil.palette.opacity));
    $("oilLiquid").setAttribute("y", "84");
    $("oilLiquid").setAttribute("height", "163");
    $("oilSurface").setAttribute("stroke", oil.palette.line);
    $("oilSurface").setAttribute("opacity", "1");
    $("moistureHaze").setAttribute("opacity", String(moisture.haze));
    $("agingTint").setAttribute("opacity", String(aging.tint));
    $("pourStream").setAttribute("fill", oil.palette.bottom);
    $("svgOilText").setAttribute("fill", oil.palette.label);
    $("svgOilText").textContent = `${oil.shortName.toUpperCase()} · ${aging.label.toUpperCase()}`;
    rebuildParticles();

    if (updateMessage) {
      setStatus(
        "oilInfo",
        "ok",
        `<strong>${escapeHtml(oil.name)}</strong> loaded (${escapeHtml(aging.label)}). Appearance: ${escapeHtml(oil.appearance)}. ${escapeHtml(oil.note)}`
      );
    }
  }

  function triggerFillAnimation() {
    state.pourTimer = 0.72;
    $("pourStream").setAttribute("opacity", "0.78");
  }

  function buildDynamicSpark(gapMm) {
    const { leftTip, rightTip, cy } = getTipCoords(gapMm);
    const segs = 8;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const x = leftTip + (rightTip - leftTip) * f;
      const jitter = (i === 0 || i === segs) ? 0 : (Math.random() - 0.5) * 28;
      pts.push([x, cy + jitter]);
    }
    const mainD = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
    const m1 = pts[3], m2 = pts[5];
    const fork1 = `M ${m1[0].toFixed(1)} ${m1[1].toFixed(1)} L ${(m1[0] + 10).toFixed(1)} ${(m1[1] - 20).toFixed(1)} L ${(m1[0] + 19).toFixed(1)} ${(m1[1] - 28).toFixed(1)}`;
    const fork2 = `M ${m2[0].toFixed(1)} ${m2[1].toFixed(1)} L ${(m2[0] + 8).toFixed(1)} ${(m2[1] + 18).toFixed(1)} L ${(m2[0] + 15).toFixed(1)} ${(m2[1] + 25).toFixed(1)}`;

    $("sparkGroup").innerHTML =
      `<ellipse cx="280" cy="${cy}" rx="${((rightTip - leftTip) * 0.58).toFixed(1)}" ry="28" fill="#fde047" opacity="0.30"/>` +
      `<path d="${mainD}" stroke="#fef9c3" stroke-width="5.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="${mainD}" stroke="#38bdf8" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="${fork1}" stroke="#fef08a" stroke-width="2.1" fill="none" stroke-linecap="round"/>` +
      `<path d="${fork2}" stroke="#bae6fd" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;
  }

  function showSpark() {
    const s = $("sparkGroup");
    buildDynamicSpark(state.activeGap);
    if (state.sparkTimeout) clearTimeout(state.sparkTimeout);
    s.classList.remove("flash");
    void s.getBoundingClientRect();
    s.classList.add("flash");

    // Expanding shockwave ring
    const ring = $("shockRing");
    ring.classList.remove("blast");
    void ring.getBoundingClientRect();
    ring.classList.add("blast");

    state.flashIntensity = 1.0;
    spawnBreakdownBubbles();
    audio.playFlashover(state.voltageNow);
    state.sparkTimeout = setTimeout(() => {
      s.classList.remove("flash");
      state.sparkTimeout = null;
    }, 1150);
  }

  /* -------------------- Voltage / Telemetry / Interlocks -------------------- */
  function setVoltage(v) {
    state.voltageNow = Math.max(0, Math.min(100, Number(v) || 0));
    $("boardKnob").style.transform = `rotate(${(-135 + (state.voltageNow / 100) * 270).toFixed(1)}deg)`;
    $("boardKnobKV").textContent = `${state.voltageNow.toFixed(1)} kV`;
    $("boardKnobPercent").textContent = `${Math.round(state.voltageNow)}%`;
    $("boardKnob").setAttribute("aria-valuenow", String(Math.round(state.voltageNow)));
    $("boardKnob").setAttribute("aria-valuetext", `${state.voltageNow.toFixed(1)} kilovolts`);
  }

  function updateHUD() {
    const gap = state.running ? state.activeGap : state.targetGap;
    const elec = state.running ? state.activeElectrode : $("electrodeType").value;
    const fields = physics.estimateFields(state.displayVoltage, gap, elec);

    $("hudVrms").textContent = `${state.displayVoltage.toFixed(1)} kV`;
    $("hudVpk").textContent = `${fields.vPeak.toFixed(1)} kV`;
    $("hudField").textContent = `${fields.eAvg.toFixed(1)} / ${fields.ePeak.toFixed(1)}`;
    $("hudTemp").textContent = `${$("oilTemp").value} °C`;
    $("hudFreq").textContent = `${state.freqHz} Hz`;
    $("svgVoltageText").textContent = `${state.displayVoltage.toFixed(1)} kV`;
    $("svgTempText").textContent = `${$("oilTemp").value} °C`;
    $("liveFieldTag").innerHTML = `E<sub>avg</sub>: ${fields.eAvg.toFixed(1)} kV/mm`;

    const dot = $("hudDot");
    const stateLabel = $("hudState");
    dot.classList.remove("live", "arc");
    if (state.flashIntensity > 0.25) {
      dot.classList.add("arc");
      stateLabel.textContent = "FLASHOVER";
    } else if (state.seqResting) {
      dot.classList.add("live");
      stateLabel.textContent = "STIR / REST";
    } else if (state.running && (state.autoRamping || state.manualActive)) {
      dot.classList.add("live");
      stateLabel.textContent = "HV RAMPING";
    } else if (state.htOn) {
      dot.classList.add("live");
      stateLabel.textContent = "HT ARMED";
    } else {
      stateLabel.textContent = "STANDBY";
    }
  }

  function refreshControlsAndInterlocks() {
    const busy = state.running || state.autoRamping || state.manualActive || state.seqActive;
    const planned = Number($("repeats").value);

    $("enclosureLid").classList.toggle("open", !state.lidClosed);
    $("lidSvgText").textContent = state.lidClosed ? "PROTECTIVE LID · CLOSED (LOCKED)" : "PROTECTIVE LID · OPEN";
    $("lidLamp").classList.toggle("on", state.lidClosed);
    $("lidState").textContent = state.lidClosed ? "CLOSED" : "OPEN";
    $("lidToggleBtn").textContent = state.lidClosed ? "OPEN LID" : "CLOSE LID";
    $("lidToggleBtn").disabled = state.htOn || busy;

    $("ltLamp").classList.toggle("on", state.ltOn);
    $("htLamp").classList.toggle("on", state.htOn);
    $("ltState").textContent = state.ltOn ? "ON" : "OFF";
    $("htState").textContent = state.htOn ? "ON" : "OFF";
    $("ltOnBtn").disabled = state.ltOn || !state.lidClosed;
    $("ltOffBtn").disabled = !state.ltOn || state.htOn;
    $("htOnBtn").disabled = state.htOn || !state.ltOn || !state.lidClosed || !state.oilFilled;
    $("htOffBtn").disabled = !state.htOn;

    $("stirrerBar").classList.toggle("spinning", state.stirrerOn);
    $("stirrerBtn").classList.toggle("active-chip", state.stirrerOn);
    $("stirrerBtn").setAttribute("aria-pressed", String(state.stirrerOn));
    $("fieldLinesBtn").classList.toggle("active-chip", state.showFieldLines);
    $("fieldLinesBtn").setAttribute("aria-pressed", String(state.showFieldLines));

    const hvTag = $("hvStateTag");
    if (state.htOn) {
      hvTag.textContent = busy ? "ENERGIZED · ACTIVE" : "HT ENERGIZED";
      hvTag.className = "tag warn";
    } else {
      hvTag.textContent = "DE-ENERGIZED";
      hvTag.className = "tag ok";
    }

    // Lock parameters while energized ramp / sequence is running
    ["standardPreset", "electrodeType", "gap", "repeats", "oilType", "moistureLevel", "particleLevel", "agingLevel", "electrodeFinish", "oilTemp", "restDelay", "drainOilBtn", "fillOilBtn", "voltageMode"].forEach((id) => {
      const el = $(id);
      if (el) el.disabled = busy;
    });

    if (!state.oilFilled) $("interlockNote").textContent = "Fill the oil test cell before energizing HT output.";
    else if (!state.lidClosed) $("interlockNote").textContent = "Close the protective safety lid to unlock LT / HT.";
    else if (!state.ltOn) $("interlockNote").textContent = "Lid closed. Switch LT ON to power control supply.";
    else if (!state.htOn) $("interlockNote").textContent = "LT ready. Switch HT ON to arm HV output.";
    else $("interlockNote").textContent = "All interlocks satisfied. Ready to raise or run Auto Sequence.";

    const steps = [
      { id: "stepFill", done: state.oilFilled },
      { id: "stepLid", done: state.lidClosed },
      { id: "stepLT", done: state.ltOn },
      { id: "stepHT", done: state.htOn },
      { id: "stepRun", done: state.readings.length > 0 || busy }
    ];
    let currSet = false;
    steps.forEach((s) => {
      const el = $(s.id);
      el.classList.remove("done", "current");
      if (s.done) el.classList.add("done");
      else if (!currSet) { el.classList.add("current"); currSet = true; }
    });

    $("startBtn").disabled = busy || state.readings.length >= planned;
    $("autoSeqBtn").disabled = busy || state.readings.length >= planned;
    $("autoRaiseBtn").disabled = busy || state.readings.length >= planned || $("voltageMode").value !== "auto";
    $("stopRaiseBtn").disabled = !busy && state.voltageNow === 0;
    $("seqBar").classList.toggle("active", state.seqActive);
  }

  /* -------------------- Shot / Sequence State Machine -------------------- */
  function dischargeAndAbort(message, tone = "warn") {
    state.running = false;
    state.autoRamping = false;
    state.manualActive = false;
    state.seqActive = false;
    state.seqResting = false;
    $("manualRaiseBtn").classList.remove("pressed");
    setVoltage(0);
    $("fieldGlow").setAttribute("opacity", "0");
    if (message) setStatus("status", tone, message);
    refreshControlsAndInterlocks();
    redrawStaticCharts();
  }

  function beginTestIfNeeded() {
    if (state.running) return true;
    const planned = Number($("repeats").value);
    if (state.readings.length >= planned) {
      setStatus("status", "warn", `All <strong>${planned}</strong> planned shots are complete. Save to history or reset.`);
      return false;
    }
    if (!state.oilFilled) { setStatus("status", "warn", "<strong>Interlock:</strong> Fill the oil test cell first."); return false; }
    if (!state.lidClosed) { setStatus("status", "warn", "<strong>Interlock:</strong> Close the protective lid first."); return false; }
    if (!state.ltOn || !state.htOn) { setStatus("status", "warn", "<strong>Interlock:</strong> Switch LT ON, then HT ON."); return false; }

    audio.unlock();
    state.running = true;
    state.activeSample = $("oilType").value;
    state.activeGap = Number($("gap").value) || 2.5;
    state.activeRamp = Number($("ramp").value) || 2.0;
    state.activeElectrode = $("electrodeType").value;
    state.activeMoisture = $("moistureLevel").value;
    state.activeParticle = $("particleLevel").value;
    state.activeAging = $("agingLevel").value;
    state.activeFinish = $("electrodeFinish").value;
    state.activeTemp = Number($("oilTemp").value) || 25;

    state.activeTarget = physics.computeTargetKV({
      gapMm: state.activeGap,
      sampleId: state.activeSample,
      electrodeId: state.activeElectrode,
      moistureId: state.activeMoisture,
      particleId: state.activeParticle,
      agingId: state.activeAging,
      finishId: state.activeFinish,
      tempC: state.activeTemp,
      shotIndex: state.readings.length,
      randomScatter: $("randomScatter").checked
    });

    if (state.plotPoints.length > 1) state.prevPoints = state.plotPoints.slice();
    state.plotPoints = [{ t: 0, v: 0 }];
    state.elapsedRamp = 0;
    state.lastRampPlotPush = 0;
    state.lastBreakdownKV = null;

    setVoltage(0);
    refreshControlsAndInterlocks();
    redrawRampOnly();
    return true;
  }

  function completeBreakdown() {
    if (!state.running) return;
    state.autoRamping = false;
    state.manualActive = false;
    $("manualRaiseBtn").classList.remove("pressed");

    setVoltage(state.activeTarget);
    const kv = Number(state.voltageNow.toFixed(1));
    state.lastBreakdownKV = kv;
    state.plotPoints.push({ t: state.elapsedRamp, v: kv });
    showSpark();

    state.readings.push({
      kv,
      gap: state.activeGap,
      ramp: state.activeRamp,
      sample: state.activeSample,
      electrode: state.activeElectrode,
      moisture: state.activeMoisture,
      particle: state.activeParticle,
      aging: state.activeAging,
      finish: state.activeFinish,
      temp: state.activeTemp
    });

    state.running = false;
    setStatus(
      "status",
      "ok",
      `<strong>BREAKDOWN #${state.readings.length}</strong> at <strong>${kv.toFixed(1)} kV</strong> (E<sub>avg</sub> = ${(kv / state.activeGap).toFixed(1)} kV/mm).`
    );

    // Handle automated sequence chaining
    const planned = Number($("repeats").value);
    if (state.seqActive) {
      if (state.readings.length < planned) {
        const restSec = Number($("restDelay").value) || 0;
        if (restSec > 0) {
          state.seqResting = true;
          state.seqRestTotal = restSec;
          state.seqRestRemaining = restSec;
          state.stirrerOn = true;
          setVoltage(0);
          $("seqLabel").textContent = `Stirring & settling before shot #${state.readings.length + 1}…`;
        } else {
          setVoltage(0);
          state.stirrerOn = false;
          setTimeout(() => {
            if (state.seqActive && !state.running) startAutoRaise();
          }, 420);
        }
      } else {
        state.seqActive = false;
        state.seqResting = false;
        state.stirrerOn = false;
        setTimeout(() => setVoltage(0), 650);
        audio.playChime([523.25, 659.25, 783.99]);
        toast(`Sequence complete (${planned} shots recorded)!`, "ok");
      }
    }

    saveSession();
    updateUI();
    refreshControlsAndInterlocks();
    redrawStaticCharts();
  }

  function startAutoRaise() {
    if (!beginTestIfNeeded()) return;
    state.manualActive = false;
    state.autoRamping = true;
    setStatus("status", "warn", `AUTOMATIC RAMP — <strong>0.0 kV</strong> (${state.activeRamp.toFixed(1)} kV/s)`);
    refreshControlsAndInterlocks();
  }

  function startManualRaise() {
    if (!beginTestIfNeeded()) return;
    state.autoRamping = false;
    state.manualActive = true;
    $("manualRaiseBtn").classList.add("pressed");
    refreshControlsAndInterlocks();
  }

  function startAutoSequence() {
    const planned = Number($("repeats").value);
    if (state.readings.length >= planned) {
      toast("All planned shots completed. Reset or increase shots.", "warn");
      return;
    }
    if (!state.oilFilled || !state.lidClosed || !state.ltOn || !state.htOn) {
      setStatus("status", "warn", "<strong>Interlock:</strong> Fill oil, close lid, and turn LT &amp; HT ON before starting Auto Sequence.");
      toast("Complete safety interlocks first!", "warn");
      return;
    }
    state.seqActive = true;
    state.seqResting = false;
    $("seqLabel").textContent = `Running shot #${state.readings.length + 1} of ${planned}…`;
    $("seqTimer").textContent = "Ramping";
    $("seqFill").style.width = `${(state.readings.length / planned) * 100}%`;
    startAutoRaise();
    toast("Auto sequence started", "ok");
  }

  /* -------------------- Silky 60 FPS Main Animation Loop -------------------- */
  function animationFrame(now) {
    if (!state.lastFrameTime) state.lastFrameTime = now;
    const dt = Math.min(0.05, Math.max(0.001, (now - state.lastFrameTime) / 1000));
    state.lastFrameTime = now;

    // 1. Advance live voltage ramp smoothly at 60 FPS
    if (state.running && (state.autoRamping || state.manualActive)) {
      if (!state.htOn || !state.lidClosed) {
        dischargeAndAbort("HT interlock opened — output safely discharged.", "bad");
      } else {
        const rate = Math.max(0.5, Number($("ramp").value) || state.activeRamp);
        state.activeRamp = rate;
        state.elapsedRamp += dt;
        const nextV = Math.min(state.activeTarget, state.voltageNow + rate * dt);
        setVoltage(nextV);

        if (state.elapsedRamp - state.lastRampPlotPush >= 0.04) {
          state.plotPoints.push({ t: state.elapsedRamp, v: state.voltageNow });
          state.lastRampPlotPush = state.elapsedRamp;
          redrawRampOnly();
        }
        setStatus("status", "warn", `${state.manualActive ? "MANUAL" : "AUTO"} RAMPING — <strong>${state.voltageNow.toFixed(1)} kV</strong> (${rate.toFixed(1)} kV/s)`);
        if (state.voltageNow >= state.activeTarget - 0.01) {
          completeBreakdown();
        }
      }
    }

    // 2. Auto-sequence rest/stir countdown
    if (state.seqActive && state.seqResting) {
      state.seqRestRemaining -= dt;
      const pct = Math.max(0, Math.min(100, (1 - state.seqRestRemaining / Math.max(0.1, state.seqRestTotal)) * 100));
      $("seqFill").style.width = `${pct.toFixed(1)}%`;
      $("seqTimer").textContent = `${Math.max(0, state.seqRestRemaining).toFixed(1)} s`;
      if (state.seqRestRemaining <= 0) {
        state.seqResting = false;
        state.stirrerOn = false;
        $("seqLabel").textContent = `Running shot #${state.readings.length + 1} of ${$("repeats").value}…`;
        refreshControlsAndInterlocks();
        startAutoRaise();
      }
    } else if (state.seqActive && state.running) {
      const planned = Number($("repeats").value);
      $("seqFill").style.width = `${Math.min(100, ((state.readings.length + (state.voltageNow / Math.max(1, state.activeTarget))) / planned) * 100).toFixed(1)}%`;
      $("seqTimer").textContent = `${state.voltageNow.toFixed(1)} kV`;
    }

    // 3. Smooth damped analog needle interpolation
    const dampRate = state.voltageNow > state.displayVoltage ? 16 : 9;
    const vDiff = state.voltageNow - state.displayVoltage;
    state.displayVoltage = Math.abs(vDiff) < 0.04 ? state.voltageNow : state.displayVoltage + vDiff * Math.min(1, dampRate * dt);
    const angle = -90 + (state.displayVoltage / 100) * 180;
    $("meterNeedle").setAttribute("transform", `rotate(${angle.toFixed(2)} 130 140)`);
    $("meterDigital").textContent = `${state.displayVoltage.toFixed(1)} kV`;

    // 4. Smooth interpolated electrode gap sliding
    const gDiff = state.targetGap - state.displayGap;
    if (Math.abs(gDiff) > 0.002) {
      state.displayGap += gDiff * Math.min(1, 14 * dt);
      renderElectrodes(state.displayGap);
    }

    // 5. E-field glow & electrostatic lines
    const glow = $("fieldGlow");
    if (state.running && state.activeTarget > 0) {
      const ratio = state.displayVoltage / state.activeTarget;
      const op = ratio > 0.52 ? Math.min(0.88, (ratio - 0.52) / 0.48) : 0;
      glow.setAttribute("opacity", op.toFixed(2));
    } else {
      glow.setAttribute("opacity", "0");
    }
    renderFieldLines(state.displayGap, state.displayVoltage);

    // 6. Animated oil surface meniscus wave & pouring stream
    if (state.oilFilled) {
      state.waveTime += dt * (state.stirrerOn ? 5.2 : 1.6);
      const amp = state.stirrerOn ? 3.8 : 1.3;
      const w = (x) => (84 + Math.sin(x * 0.03 + state.waveTime) * amp).toFixed(1);
      $("oilSurface").setAttribute(
        "d",
        `M53 ${w(0)} Q140 ${w(90)} 225 ${w(180)} T395 ${w(320)} T507 ${w(450)}`
      );
    }
    if (state.pourTimer > 0) {
      state.pourTimer -= dt;
      if (state.pourTimer <= 0) $("pourStream").setAttribute("opacity", "0");
    }

    // 7. Particle physics & flash decay
    stepParticles(dt);
    if (state.flashIntensity > 0) {
      state.flashIntensity = Math.max(0, state.flashIntensity - dt * 1.9);
    }

    // 8. Live AC Phosphor Oscilloscope (only when Experiment tab visible & unpaused)
    if (!state.scopePaused) {
      state.scopePhase += dt * (state.freqHz === 60 ? 5.4 : 4.5);
    }
    if ($("experiment").classList.contains("active")) {
      charts.drawOscilloscope($("scopeCanvas"), {
        vRms: state.displayVoltage,
        targetKV: state.activeTarget || 60,
        freqHz: state.freqHz,
        phase: state.scopePhase,
        running: state.running,
        flashIntensity: state.flashIntensity
      });
    }

    // 9. Update Telemetry HUD
    updateHUD();
    requestAnimationFrame(animationFrame);
  }

  /* -------------------- Rotary Knob (Drag + Hold + Keyboard) -------------------- */
  function setupKnobInteractions() {
    const knob = $("boardKnob");
    let mode = null;
    let lastAngle = null;

    const getAngle = (e) => {
      const r = knob.getBoundingClientRect();
      return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * (180 / Math.PI);
    };

    knob.addEventListener("pointerdown", (e) => {
      if ($("voltageMode").value !== "manual") {
        setStatus("status", "warn", "Switch raising mode to <strong>Manual</strong> to operate the knob directly.");
        return;
      }
      e.preventDefault();
      if (!beginTestIfNeeded()) return;
      try { knob.setPointerCapture(e.pointerId); } catch (_) {}
      lastAngle = getAngle(e);
      mode = "hold";
      startManualRaise();
    });

    knob.addEventListener("pointermove", (e) => {
      if (!mode) return;
      const ang = getAngle(e);
      let delta = ang - lastAngle;
      if (delta > 180) delta -= 360;
      if (delta < -180) delta += 360;
      if (Math.abs(delta) > 2.2) {
        if (mode !== "drag") {
          mode = "drag";
          state.manualActive = false;
          $("manualRaiseBtn").classList.remove("pressed");
        }
        const dv = (delta / 270) * 100;
        const nextV = Math.max(0, Math.min(state.activeTarget, state.voltageNow + dv));
        state.elapsedRamp += Math.max(0.015, Math.abs(nextV - state.voltageNow) / Math.max(0.5, state.activeRamp));
        setVoltage(nextV);
        state.plotPoints.push({ t: state.elapsedRamp, v: state.voltageNow });
        redrawRampOnly();
        if (state.voltageNow >= state.activeTarget - 0.05) {
          mode = null;
          completeBreakdown();
        }
        lastAngle = ang;
      }
    });

    const endKnob = () => {
      if (!mode) return;
      const prev = mode;
      mode = null;
      lastAngle = null;
      if (prev === "hold" && state.manualActive) {
        state.manualActive = false;
        $("manualRaiseBtn").classList.remove("pressed");
        refreshControlsAndInterlocks();
        setStatus("status", "", `Manual raising paused at <strong>${state.voltageNow.toFixed(1)} kV</strong>.`);
      }
    };
    ["pointerup", "pointercancel", "lostpointercapture"].forEach((ev) => knob.addEventListener(ev, endKnob));

    knob.addEventListener("keydown", (e) => {
      if ($("voltageMode").value !== "manual") return;
      if (e.key === "ArrowRight" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!beginTestIfNeeded()) return;
        const step = e.shiftKey ? 5 : 2;
        const nextV = Math.min(state.activeTarget, state.voltageNow + step);
        state.elapsedRamp += step / Math.max(0.5, state.activeRamp);
        setVoltage(nextV);
        state.plotPoints.push({ t: state.elapsedRamp, v: state.voltageNow });
        redrawRampOnly();
        if (state.voltageNow >= state.activeTarget - 0.05) completeBreakdown();
      } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
        e.preventDefault();
        if (state.running) setVoltage(Math.max(0, state.voltageNow - (e.shiftKey ? 5 : 2)));
      }
    });
  }

  /* -------------------- Charts -------------------- */
  function redrawRampOnly() {
    charts.drawRampPlot($("plot"), {
      points: state.plotPoints,
      prevPoints: state.prevPoints,
      rampRate: state.running ? state.activeRamp : (Number($("ramp").value) || 2),
      targetKV: state.activeTarget,
      breakdownKV: state.lastBreakdownKV,
      hoverX: state.hoverPlotX
    });
  }

  function redrawStaticCharts() {
    redrawRampOnly();
    charts.drawDistributionChart($("distChart"), state.readings, OILS);
    const weibull = physics.fitWeibull(state.readings.map((r) => r.kv));
    charts.drawWeibullPlot($("weibullChart"), weibull);
    charts.drawComparisonChart($("compareChart"), state.history);
  }

  /* -------------------- UI Sync & Analytics -------------------- */
  function updateUI() {
    const planned = Number($("repeats").value);
    const n = state.readings.length;
    const vals = state.readings.map((r) => r.kv);
    const st = physics.calcStats(vals);
    const wb = physics.fitWeibull(vals);
    const meanField = n ? state.readings.reduce((a, r) => a + r.kv / r.gap, 0) / n : 0;

    $("navShotBadge").textContent = String(n);
    $("shotCount").textContent = `${n} / ${planned}`;
    $("lastReading").textContent = n ? state.readings[n - 1].kv.toFixed(1) : "—";
    $("avgReading").textContent = st ? st.mean.toFixed(1) : "—";

    $("resN").textContent = String(n);
    $("resAvg").textContent = st ? st.mean.toFixed(1) : "—";
    $("resMedian").textContent = st ? st.median.toFixed(1) : "—";
    $("resSD").textContent = st && n > 1 ? st.sd.toFixed(2) : "—";
    $("resRange").textContent = st ? st.range.toFixed(1) : "—";
    $("resField").textContent = n ? meanField.toFixed(1) : "—";

    $("wB10").textContent = wb ? wb.b10.toFixed(1) : "—";
    $("wB50").textContent = wb ? wb.b50.toFixed(1) : "—";
    $("wEta").textContent = wb ? wb.eta.toFixed(1) : "—";
    $("wBeta").textContent = wb ? `${wb.beta.toFixed(1)} (${wb.r2.toFixed(2)})` : "—";

    Array.from($("repeats").options).forEach((opt) => {
      opt.disabled = Number(opt.value) < n;
    });

    if (!n) {
      $("readingRows").innerHTML = '<tr><td colspan="6" class="muted">No tests completed yet.</td></tr>';
      $("reportRows").innerHTML = '<tr><td colspan="8" class="muted">Run the virtual experiment to populate results.</td></tr>';
    } else {
      $("readingRows").innerHTML = state.readings.map((r, i) => {
        const oil = OILS[r.sample] || OILS.mineral;
        return `<tr>
          <td class="tabular">${i + 1}</td>
          <td><span class="color-dot" style="background:${oil.palette.bar}"></span>${escapeHtml(oil.shortName)}</td>
          <td class="tabular"><strong>${r.kv.toFixed(1)}</strong></td>
          <td class="tabular">${r.gap.toFixed(2)}</td>
          <td class="tabular">${r.ramp.toFixed(1)}</td>
          <td class="tabular">${(r.kv / r.gap).toFixed(1)}</td>
        </tr>`;
      }).join("");

      $("reportRows").innerHTML = state.readings.map((r, i) => {
        const oil = OILS[r.sample] || OILS.mineral;
        const elec = ELECTRODES[r.electrode] || ELECTRODES.mushroom;
        const cond = `${MOISTURE_LEVELS[r.moisture]?.label || "Dry"} · ${PARTICLE_LEVELS[r.particle]?.label || "Clean"} · ${AGING_LEVELS[r.aging]?.label || "Fresh"} · ${r.temp || 25}°C`;
        return `<tr>
          <td class="tabular">${i + 1}</td>
          <td><span class="color-dot" style="background:${oil.palette.bar}"></span>${escapeHtml(oil.name)}</td>
          <td class="tabular"><strong>${r.kv.toFixed(1)}</strong></td>
          <td class="tabular">${r.gap.toFixed(2)}</td>
          <td class="tabular">${r.ramp.toFixed(1)}</td>
          <td>${escapeHtml(elec.label)}</td>
          <td class="tabular">${(r.kv / r.gap).toFixed(1)}</td>
          <td class="small">${escapeHtml(cond)}</td>
        </tr>`;
      }).join("");
    }

    const uniqueSamples = [...new Set(state.readings.map((r) => r.sample))];
    $("mixedOilWarning").style.display = uniqueSamples.length > 1 ? "block" : "none";
    if (n > 0) {
      $("sampleSummaryBlock").style.display = "block";
      $("sampleSummaryRows").innerHTML = uniqueSamples.map((sid) => {
        const sub = state.readings.filter((r) => r.sample === sid);
        const s = physics.calcStats(sub.map((r) => r.kv));
        const oil = OILS[sid] || OILS.mineral;
        return `<tr>
          <td><span class="color-dot" style="background:${oil.palette.bar}"></span><strong>${escapeHtml(oil.name)}</strong></td>
          <td class="tabular">${s.n}</td>
          <td class="tabular">${s.mean.toFixed(1)}</td>
          <td class="tabular">${s.min.toFixed(1)}</td>
          <td class="tabular">${s.max.toFixed(1)}</td>
          <td class="tabular">${s.range.toFixed(1)}</td>
          <td class="tabular">${s.n > 1 ? s.sd.toFixed(2) : "—"}</td>
        </tr>`;
      }).join("");
    } else {
      $("sampleSummaryBlock").style.display = "none";
    }

    if (!state.history.length) {
      $("historyRows").innerHTML = '<tr><td colspan="7" class="muted">No saved series yet.</td></tr>';
    } else {
      $("historyRows").innerHTML = state.history.map((h) => `<tr>
        <td class="small tabular">${escapeHtml(h.savedAt)}</td>
        <td><span class="color-dot" style="background:${h.color || "#0284c7"}"></span>${escapeHtml(h.samplesLabel)}</td>
        <td class="tabular">${h.n}</td>
        <td class="tabular">${escapeHtml(h.gapLabel)}</td>
        <td class="tabular"><strong>${h.mean.toFixed(1)}</strong></td>
        <td class="tabular">${h.range.toFixed(1)}</td>
        <td class="tabular">${h.n > 1 ? h.sd.toFixed(2) : "—"}</td>
      </tr>`).join("");
    }

    const name = $("studentName").value.trim() || "—";
    const roll = $("studentRoll").value.trim() || "—";
    $("printMeta").innerHTML = `<strong>Transformer Oil BDV Virtual Lab Report (PRO v3.0)</strong> · Student: ${escapeHtml(name)} · ID: ${escapeHtml(roll)} · ${escapeHtml(new Date().toLocaleString())} · <em>Illustrative Simulation Only</em>`;
  }

  /* -------------------- Persistence & Exports -------------------- */
  function saveSession() {
    try {
      localStorage.setItem(STORAGE_SESSION, JSON.stringify({
        readings: state.readings,
        repeats: $("repeats").value,
        studentName: $("studentName").value,
        studentRoll: $("studentRoll").value
      }));
    } catch (_) {}
  }

  function loadSession() {
    try {
      const s = JSON.parse(localStorage.getItem(STORAGE_SESSION) || "null");
      if (s && Array.isArray(s.readings)) state.readings = s.readings;
      if (s && ["3", "5", "6"].includes(String(s.repeats))) $("repeats").value = String(s.repeats);
      if (s && typeof s.studentName === "string") $("studentName").value = s.studentName;
      if (s && typeof s.studentRoll === "string") $("studentRoll").value = s.studentRoll;
      const h = JSON.parse(localStorage.getItem(STORAGE_HISTORY) || "null");
      if (Array.isArray(h)) state.history = h;
    } catch (_) {}
  }

  function saveCurrentSeriesToHistory() {
    if (!state.readings.length) {
      toast("Run at least one shot before saving!", "warn");
      return;
    }
    const st = physics.calcStats(state.readings.map((r) => r.kv));
    const unique = [...new Set(state.readings.map((r) => r.sample))];
    const samplesLabel = unique.map((id) => OILS[id]?.shortName || id).join(", ");
    const color = unique.length === 1 ? (OILS[unique[0]]?.palette.bar || "#0284c7") : "#64748b";
    const gapLabel = [...new Set(state.readings.map((r) => r.gap.toFixed(2)))].join("/");
    state.history.unshift({
      savedAt: new Date().toLocaleString(),
      samplesLabel,
      color,
      n: st.n,
      gapLabel,
      mean: st.mean,
      range: st.range,
      sd: st.sd
    });
    if (state.history.length > 20) state.history.pop();
    try { localStorage.setItem(STORAGE_HISTORY, JSON.stringify(state.history)); } catch (_) {}
    updateUI();
    redrawStaticCharts();
    toast(`Saved "${samplesLabel}" (mean ${st.mean.toFixed(1)} kV) to history!`, "ok");
  }

  function downloadBlob(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }

  function exportCSV() {
    if (!state.readings.length) { toast("No readings to export yet.", "warn"); return; }
    const header = ["Student", "Roll/Batch", "Shot", "Sample", "BDV (kV)", "Gap (mm)", "Ramp (kV/s)", "Electrode", "Avg Field (kV/mm)", "Moisture", "Particles", "Aging", "Finish", "Temp (C)", "Data Type"];
    const name = $("studentName").value.trim();
    const roll = $("studentRoll").value.trim();
    const rows = state.readings.map((r, i) => [
      name, roll, i + 1, OILS[r.sample]?.name || r.sample, r.kv.toFixed(1), r.gap.toFixed(2),
      r.ramp.toFixed(1), ELECTRODES[r.electrode]?.label || r.electrode, (r.kv / r.gap).toFixed(2),
      MOISTURE_LEVELS[r.moisture]?.label || r.moisture, PARTICLE_LEVELS[r.particle]?.label || r.particle,
      AGING_LEVELS[r.aging]?.label || r.aging || "Fresh", ELECTRODE_FINISH[r.finish]?.label || r.finish || "Polished",
      r.temp || 25, "Illustrative simulation"
    ]);
    const csv = "\uFEFF" + [header, ...rows].map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    downloadBlob(csv, "BDV_virtual_lab_report.csv", "text/csv;charset=utf-8");
    toast("CSV report exported (Excel UTF-8 BOM)", "ok");
  }

  function exportJSON() {
    if (!state.readings.length) { toast("No readings to export yet.", "warn"); return; }
    const vals = state.readings.map((r) => r.kv);
    const payload = {
      application: "Transformer Oil BDV Virtual Lab PRO v3.0",
      disclaimer: "Illustrative educational simulation only.",
      generatedAt: new Date().toISOString(),
      student: { name: $("studentName").value.trim() || null, roll: $("studentRoll").value.trim() || null },
      summary: physics.calcStats(vals),
      weibull: physics.fitWeibull(vals),
      readings: state.readings
    };
    downloadBlob(JSON.stringify(payload, null, 2), "BDV_virtual_lab_report.json", "application/json");
    toast("JSON report exported", "ok");
  }

  function copyReportSummary() {
    if (!state.readings.length) { toast("No readings to copy yet.", "warn"); return; }
    const st = physics.calcStats(state.readings.map((r) => r.kv));
    const wb = physics.fitWeibull(state.readings.map((r) => r.kv));
    const text = [
      "Transformer Oil BDV Virtual Lab Summary (Illustrative Simulation)",
      `Student: ${$("studentName").value.trim() || "—"} | ID: ${$("studentRoll").value.trim() || "—"}`,
      `Shots: ${st.n} | Mean: ${st.mean.toFixed(1)} kV | Median: ${st.median.toFixed(1)} kV | SD: ${st.sd.toFixed(2)} kV | Range: ${st.range.toFixed(1)} kV`,
      wb ? `Weibull Fit: B10=${wb.b10.toFixed(1)} kV, B50=${wb.b50.toFixed(1)} kV, eta=${wb.eta.toFixed(1)} kV, beta=${wb.beta.toFixed(1)} (R^2=${wb.r2.toFixed(2)})` : "",
      "Readings (kV): " + state.readings.map((r) => r.kv.toFixed(1)).join(", ")
    ].filter(Boolean).join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast("Summary copied to clipboard!", "ok")).catch(() => toast("Copy blocked by browser.", "warn"));
    } else {
      toast("Clipboard API unavailable in this browser.", "warn");
    }
  }

  /* -------------------- Quiz & Rubric -------------------- */
  function buildQuizAndRubric() {
    $("quizContainer").innerHTML = QUIZ_QUESTIONS.map((q, idx) => `
      <fieldset class="quiz-fieldset" data-qid="${q.id}">
        <legend>${idx + 1}. ${escapeHtml(q.question)}</legend>
        ${q.options.map((opt) => `
          <label class="quiz-opt" data-qid="${q.id}" data-val="${opt.value}">
            <input type="radio" name="${q.id}" value="${opt.value}">
            <span>${escapeHtml(opt.text)}</span>
          </label>
        `).join("")}
        <div class="quiz-explain" id="exp-${q.id}" style="display:none">${escapeHtml(q.explanation)}</div>
      </fieldset>
    `).join("");

    $("rubricRows").innerHTML = RUBRIC.map((r) => `
      <tr><td><strong>${escapeHtml(r.criterion)}</strong></td><td class="tabular">${r.marks}</td><td>${escapeHtml(r.evidence)}</td></tr>
    `).join("");
  }

  /* -------------------- Events & Keyboard Shortcuts -------------------- */
  function bindEvents() {
    document.querySelectorAll(".nav button").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".nav button").forEach((b) => {
          const active = b === btn;
          b.classList.toggle("active", active);
          b.setAttribute("aria-selected", String(active));
        });
        document.querySelectorAll(".page").forEach((p) => p.classList.toggle("active", p.id === btn.dataset.page));
        redrawStaticCharts();
      });
    });

    $("themeToggleBtn").addEventListener("click", () => {
      applyTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark");
    });
    $("soundToggleBtn").addEventListener("click", () => {
      audio.setMuted(!audio.isMuted());
      if (!audio.isMuted()) audio.unlock();
      refreshAudioBtn();
      toast(audio.isMuted() ? "Audio muted" : "Audio enabled");
    });

    // Shortcuts Modal
    const modal = $("shortcutsModal");
    $("shortcutsBtn").addEventListener("click", () => modal.classList.add("open"));
    $("closeShortcutsBtn").addEventListener("click", () => modal.classList.remove("open"));
    modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.remove("open"); });

    // Oscilloscope controls
    $("freq50Btn").addEventListener("click", () => {
      state.freqHz = 50;
      $("freq50Btn").classList.add("active-chip");
      $("freq60Btn").classList.remove("active-chip");
    });
    $("freq60Btn").addEventListener("click", () => {
      state.freqHz = 60;
      $("freq60Btn").classList.add("active-chip");
      $("freq50Btn").classList.remove("active-chip");
    });
    $("scopePauseBtn").addEventListener("click", () => {
      state.scopePaused = !state.scopePaused;
      $("scopePauseBtn").textContent = state.scopePaused ? "Resume" : "Pause";
      $("scopePauseBtn").classList.toggle("active-chip", state.scopePaused);
    });

    // Cell toolbar toggles
    $("fieldLinesBtn").addEventListener("click", () => {
      state.showFieldLines = !state.showFieldLines;
      refreshControlsAndInterlocks();
    });
    $("stirrerBtn").addEventListener("click", () => {
      state.stirrerOn = !state.stirrerOn;
      audio.playRelayClick(state.stirrerOn);
      refreshControlsAndInterlocks();
      toast(state.stirrerOn ? "Magnetic stirrer ON" : "Magnetic stirrer OFF");
    });

    // Presets & inputs
    $("standardPreset").addEventListener("change", () => {
      const p = STANDARDS[$("standardPreset").value] || STANDARDS.custom;
      $("gap").value = String(p.gap);
      state.targetGap = p.gap;
      $("gapVal").textContent = p.gap.toFixed(2) + " mm";
      $("ramp").value = String(p.ramp);
      $("rampVal").textContent = p.ramp.toFixed(1) + " kV/s";
      $("electrodeType").value = p.electrode;
      if (state.readings.length <= p.repeats) $("repeats").value = String(p.repeats);
      $("presetBadge").textContent = p.badge;
      $("presetNote").textContent = p.description;
      renderElectrodes(state.displayGap);
      updateUI();
      redrawStaticCharts();
      toast(`Preset loaded: ${p.label}`, "ok");
    });

    $("gap").addEventListener("input", () => {
      const g = Number($("gap").value);
      state.targetGap = g;
      $("gapVal").textContent = g.toFixed(2) + " mm";
      $("standardPreset").value = "custom";
      $("presetBadge").textContent = "Custom";
    });
    $("ramp").addEventListener("input", () => {
      $("rampVal").textContent = Number($("ramp").value).toFixed(1) + " kV/s";
      if (!state.running) { $("standardPreset").value = "custom"; $("presetBadge").textContent = "Custom"; }
      redrawRampOnly();
    });
    $("oilTemp").addEventListener("input", () => {
      $("tempVal").textContent = `${$("oilTemp").value} °C`;
    });
    $("electrodeType").addEventListener("change", () => renderElectrodes(state.displayGap));
    $("repeats").addEventListener("change", () => { saveSession(); updateUI(); refreshControlsAndInterlocks(); });
    ["oilType", "moistureLevel", "particleLevel", "agingLevel"].forEach((id) => {
      $(id).addEventListener("change", () => updateOilVisual(true));
    });

    // Cell fill / drain
    $("fillOilBtn").addEventListener("click", () => {
      state.oilFilled = true;
      triggerFillAnimation();
      updateOilVisual(true);
      refreshControlsAndInterlocks();
      setStatus("status", "", "Oil vessel filled. Close the safety lid to enable LT/HT.");
      toast("Oil cell filled", "ok");
    });
    $("drainOilBtn").addEventListener("click", () => {
      if (state.htOn || state.running) {
        setStatus("status", "bad", "<strong>Safety interlock:</strong> Switch HT OFF before draining.");
        return;
      }
      state.oilFilled = false;
      state.stirrerOn = false;
      updateOilVisual(false);
      setStatus("oilInfo", "warn", "Cell drained. Select an oil and click <strong>Fill oil</strong> before testing.");
      setStatus("status", "", "Cell drained safely.");
      refreshControlsAndInterlocks();
    });

    // Panel interlocks
    $("lidToggleBtn").addEventListener("click", () => {
      if (state.htOn) return;
      state.lidClosed = !state.lidClosed;
      if (!state.lidClosed && state.ltOn) state.ltOn = false;
      audio.playRelayClick(state.lidClosed);
      refreshControlsAndInterlocks();
    });
    $("ltOnBtn").addEventListener("click", () => {
      if (!state.lidClosed) return;
      audio.unlock();
      state.ltOn = true;
      audio.playRelayClick(true);
      refreshControlsAndInterlocks();
    });
    $("ltOffBtn").addEventListener("click", () => {
      if (state.htOn) { $("interlockNote").textContent = "Switch HT OFF before switching LT OFF."; return; }
      state.ltOn = false;
      audio.playRelayClick(false);
      refreshControlsAndInterlocks();
    });
    $("htOnBtn").addEventListener("click", () => {
      if (!state.ltOn || !state.lidClosed || !state.oilFilled) return;
      audio.unlock();
      state.htOn = true;
      audio.playRelayClick(true);
      refreshControlsAndInterlocks();
      setStatus("status", "warn", "HT armed at 0.0 kV. Press <strong>Run next shot</strong> or <strong>Auto sequence</strong>.");
    });
    $("htOffBtn").addEventListener("click", () => {
      state.htOn = false;
      audio.playRelayClick(false);
      dischargeAndAbort("HT switched OFF — safely discharged to 0.0 kV.", "warn");
    });

    // Run buttons
    $("startBtn").addEventListener("click", () => {
      if ($("voltageMode").value === "auto") startAutoRaise();
      else if (beginTestIfNeeded()) setStatus("status", "warn", "MANUAL MODE — hold button, hold/drag knob, or press arrow keys.");
    });
    $("autoSeqBtn").addEventListener("click", startAutoSequence);
    $("autoRaiseBtn").addEventListener("click", () => {
      if ($("voltageMode").value !== "auto") { setStatus("status", "warn", "Select Automatic mode first."); return; }
      startAutoRaise();
    });

    const manualBtn = $("manualRaiseBtn");
    manualBtn.addEventListener("pointerdown", (e) => {
      if ($("voltageMode").value !== "manual") { setStatus("status", "warn", "Select Manual mode first."); return; }
      e.preventDefault();
      try { manualBtn.setPointerCapture(e.pointerId); } catch (_) {}
      startManualRaise();
    });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach((ev) => manualBtn.addEventListener(ev, () => {
      if (state.manualActive) {
        state.manualActive = false;
        manualBtn.classList.remove("pressed");
        refreshControlsAndInterlocks();
        setStatus("status", "", `Manual raising paused at <strong>${state.voltageNow.toFixed(1)} kV</strong>.`);
      }
    }));

    $("stopRaiseBtn").addEventListener("click", () => dischargeAndAbort("Stopped &amp; safely discharged to 0.0 kV.", "warn"));
    $("voltageMode").addEventListener("change", () => {
      if (state.running || state.voltageNow > 0) dischargeAndAbort("Mode changed — safely discharged to 0.0 kV.", "warn");
      refreshControlsAndInterlocks();
    });

    $("resetBtn").addEventListener("click", () => {
      dischargeAndAbort("", "");
      state.ltOn = false;
      state.htOn = false;
      state.lidClosed = false;
      state.oilFilled = false;
      state.stirrerOn = false;
      state.readings = [];
      state.plotPoints = [];
      state.prevPoints = [];
      state.lastBreakdownKV = null;
      if (state.sparkTimeout) { clearTimeout(state.sparkTimeout); state.sparkTimeout = null; }
      $("sparkGroup").classList.remove("flash");
      updateOilVisual(false);
      setStatus("oilInfo", "warn", "Cell is empty. Select an oil sample and click <strong>Fill oil</strong> before testing.");
      setStatus("status", "", "Experiment reset. Complete interlock steps to begin.");
      saveSession();
      updateUI();
      refreshControlsAndInterlocks();
      redrawStaticCharts();
      toast("Lab reset");
    });

    // Plot hover
    const plotCanvas = $("plot");
    plotCanvas.addEventListener("pointermove", (e) => {
      state.hoverPlotX = e.clientX - plotCanvas.getBoundingClientRect().left;
      redrawRampOnly();
    });
    plotCanvas.addEventListener("pointerleave", () => {
      state.hoverPlotX = null;
      redrawRampOnly();
    });

    // Results, history & exports
    $("saveSeriesBtn").addEventListener("click", saveCurrentSeriesToHistory);
    $("loadDemoBtn").addEventListener("click", () => {
      state.history = [...DEMO_BENCHMARK, ...state.history.filter((h) => !String(h.id || "").startsWith("demo-"))];
      try { localStorage.setItem(STORAGE_HISTORY, JSON.stringify(state.history)); } catch (_) {}
      updateUI();
      redrawStaticCharts();
      toast("Loaded 4-oil benchmark demo series!", "ok");
    });
    $("clearHistoryBtn").addEventListener("click", () => {
      state.history = [];
      try { localStorage.removeItem(STORAGE_HISTORY); } catch (_) {}
      updateUI();
      redrawStaticCharts();
      toast("History cleared");
    });
    $("downloadBtn").addEventListener("click", exportCSV);
    $("downloadJsonBtn").addEventListener("click", exportJSON);
    $("copyReportBtn").addEventListener("click", copyReportSummary);
    $("printBtn").addEventListener("click", () => { updateUI(); global.print(); });
    $("studentName").addEventListener("input", () => { saveSession(); updateUI(); });
    $("studentRoll").addEventListener("input", () => { saveSession(); updateUI(); });

    // Quiz
    $("quiz").addEventListener("submit", (e) => {
      e.preventDefault();
      let score = 0;
      QUIZ_QUESTIONS.forEach((q) => {
        const chosen = document.querySelector(`input[name="${q.id}"]:checked`);
        document.querySelectorAll(`.quiz-opt[data-qid="${q.id}"]`).forEach((lbl) => {
          lbl.classList.remove("correct", "wrong");
          if (lbl.dataset.val === q.answer) lbl.classList.add("correct");
          else if (chosen && lbl.dataset.val === chosen.value) lbl.classList.add("wrong");
        });
        if (chosen && chosen.value === q.answer) score++;
        $(`exp-${q.id}`).style.display = "block";
      });
      const pct = Math.round((score / QUIZ_QUESTIONS.length) * 100);
      $("quizScoreBadge").textContent = `${score}/${QUIZ_QUESTIONS.length} (${pct}%)`;
      $("quizScoreBadge").className = "tag " + (pct >= 75 ? "ok" : "warn");
      $("quizFeedback").style.display = "block";
      setStatus("quizFeedback", pct >= 75 ? "ok" : "warn", `<strong>Score: ${score}/${QUIZ_QUESTIONS.length} (${pct}%)</strong><br>${score === QUIZ_QUESTIONS.length ? "Outstanding mastery!" : "Review the highlighted explanations below."}`);
      toast(`Quiz submitted: ${score}/${QUIZ_QUESTIONS.length}`, pct >= 75 ? "ok" : "warn");
    });
    $("quizReset").addEventListener("click", () => {
      document.querySelectorAll(".quiz-opt").forEach((l) => l.classList.remove("correct", "wrong"));
      document.querySelectorAll(".quiz-explain").forEach((e) => { e.style.display = "none"; });
      $("quizFeedback").style.display = "none";
      $("quizScoreBadge").textContent = "Not submitted";
      $("quizScoreBadge").className = "tag";
    });

    // Global Keyboard Shortcuts
    document.addEventListener("keydown", (e) => {
      const tag = (e.target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "select" || tag === "textarea") return;
      if (e.key === "Escape") { modal.classList.remove("open"); return; }
      if (e.key === "?") { modal.classList.toggle("open"); return; }
      const k = e.key.toLowerCase();
      if (k === "d") $("themeToggleBtn").click();
      else if (k === "m") $("soundToggleBtn").click();
      else if (k === "e") $("fieldLinesBtn").click();
      else if (k === "f") { if (!state.oilFilled) $("fillOilBtn").click(); else $("drainOilBtn").click(); }
      else if (k === "l") { if (!$("lidToggleBtn").disabled) $("lidToggleBtn").click(); }
      else if (k === "1") { if (!state.ltOn) $("ltOnBtn").click(); else $("ltOffBtn").click(); }
      else if (k === "2") { if (!state.htOn) $("htOnBtn").click(); else $("htOffBtn").click(); }
      else if (k === "r") { if (!$("startBtn").disabled) $("startBtn").click(); }
      else if (k === "a") { if (!$("autoSeqBtn").disabled) $("autoSeqBtn").click(); }
      else if (k === "s") { if (!$("stopRaiseBtn").disabled) $("stopRaiseBtn").click(); }
    });

    let resizeTimer = null;
    global.addEventListener("resize", () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(redrawStaticCharts, 80);
    });
  }

  /* -------------------- Init -------------------- */
  function init() {
    let savedTheme = "light";
    try {
      const t = localStorage.getItem(STORAGE_THEME);
      if (t === "dark" || t === "light") savedTheme = t;
      else if (global.matchMedia && global.matchMedia("(prefers-color-scheme: dark)").matches) savedTheme = "dark";
    } catch (_) {}

    buildMeterScale();
    buildQuizAndRubric();
    loadSession();
    state.targetGap = Number($("gap").value) || 2.5;
    state.displayGap = state.targetGap;
    renderElectrodes(state.displayGap);
    updateOilVisual(false);
    setVoltage(0);
    refreshAudioBtn();
    applyTheme(savedTheme);
    setupKnobInteractions();
    bindEvents();
    updateUI();
    refreshControlsAndInterlocks();
    redrawStaticCharts();
    requestAnimationFrame(animationFrame);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})(window);
