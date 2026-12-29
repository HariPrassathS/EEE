/* =====================================================================
   EEE Virtual Lab Suite v4.0 — Interactive Circuit Lab Simulator
   Drag-and-drop SVG breadboard/schematic, live Union-Find netlist,
   real MNA solving, animated current flow, oscilloscope & RLC analyzer!
   ===================================================================== */
(function (global) {
  "use strict";

  const { components: CDB, solver, experiments: EDB } = global.EEELab;
  const { COMPONENTS, COMPONENT_MAP, CATEGORIES, SYMBOLS, formatSI, resistorColorBands } = CDB;
  const { EXPERIMENTS, EXP_CATEGORIES, EXP_MAP } = EDB;

  const $ = (id) => document.getElementById(id);
  const STORAGE_SAVED = "eee_saved_circuits_v1";
  const GRID = 20;

  // Circuit editor & simulation state
  const cl = {
    components: [],
    wires: [], // [compAId, pinAIdx, compBId, pinBIdx]
    selectedId: null,
    selectedWireIdx: -1,
    wiringFrom: null, // { id, pin }
    dragging: null,   // { id, ox, oy }
    running: true,
    electronFlow: false,
    showNodes: true,
    speed: 1.0,
    probeId: "auto",
    simTime: 0,
    lastFrame: 0,
    lastScopeSample: 0,
    solverState: null,
    lastResult: null,
    scopeHistory: [], // [{t, v, i, label}]
    currentExp: null,
    undoStack: [],
    redoStack: [],
    flowOffset: 0,
    libCat: "all",
    libSearch: "",
    expCat: "all",
    expSearch: "",
    palSearch: "",
    nextId: 1
  };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  }

  function snap(v) {
    return Math.round(v / GRID) * GRID;
  }

  function cloneScene() {
    return JSON.stringify({ components: cl.components, wires: cl.wires });
  }

  function pushUndo() {
    cl.undoStack.push(cloneScene());
    if (cl.undoStack.length > 40) cl.undoStack.shift();
    cl.redoStack = [];
  }

  function restoreScene(json) {
    const p = JSON.parse(json);
    cl.components = p.components || [];
    cl.wires = p.wires || [];
    cl.selectedId = null;
    cl.selectedWireIdx = -1;
    cl.solverState = null;
    cl.scopeHistory = [];
    renderBoard();
    renderInspector();
    solveStep(0);
  }

  /* -------------------- Exact Pin Geometry -------------------- */
  function getLocalPins(type) {
    if (type === "gnd") return [{ x: 0, y: -24 }];
    if (type === "logic_in") return [{ x: 40, y: 0 }];
    if (type === "logic_out") return [{ x: -40, y: 0 }];
    if (["and", "or", "nand", "nor", "xor"].includes(type)) {
      return [{ x: -40, y: -14 }, { x: -40, y: 14 }, { x: 40, y: 0 }];
    }
    return [{ x: -40, y: 0 }, { x: 40, y: 0 }];
  }

  function getPinPos(comp, pinIdx) {
    const pins = getLocalPins(comp.type);
    const p = pins[pinIdx] || pins[0];
    const rad = ((comp.rot || 0) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return {
      x: comp.x + p.x * cos - p.y * sin,
      y: comp.y + p.x * sin + p.y * cos
    };
  }

  /* -------------------- Union-Find Netlist Builder -------------------- */
  function buildNetlist() {
    const parent = {};
    const key = (id, pin) => `${id}:${pin}`;
    const find = (k) => {
      if (!(k in parent)) parent[k] = k;
      while (parent[k] !== k) {
        parent[k] = parent[parent[k]];
        k = parent[k];
      }
      return k;
    };
    const union = (a, b) => {
      const ra = find(a), rb = find(b);
      if (ra !== rb) parent[ra] = rb;
    };

    cl.components.forEach((c) => {
      getLocalPins(c.type).forEach((_, i) => find(key(c.id, i)));
    });
    cl.wires.forEach(([a, ap, b, bp]) => union(key(a, ap), key(b, bp)));

    // Map each root to a clean node label (preferring GND for ground components)
    const rootToNode = {};
    let idx = 1;
    cl.components.forEach((c) => {
      if (c.type === "gnd") {
        rootToNode[find(key(c.id, 0))] = "GND";
      }
    });

    const solverComps = cl.components.map((c) => {
      const nodes = getLocalPins(c.type).map((_, i) => {
        const r = find(key(c.id, i));
        if (!rootToNode[r]) rootToNode[r] = `N${idx++}`;
        return rootToNode[r];
      });
      return {
        id: c.id,
        type: c.type,
        value: c.value,
        extra: c.extra || {},
        blown: Boolean(c.blown),
        nodes
      };
    });

    const wireNodes = cl.wires.map(([a, ap]) => {
      const r = find(key(a, ap));
      return rootToNode[r] || "N0";
    });

    return { solverComps, wireNodes };
  }

  /* -------------------- MNA Solve Step -------------------- */
  function solveStep(dt) {
    if (!cl.components.length) {
      cl.lastResult = null;
      updateReadouts();
      return;
    }
    const { solverComps, wireNodes } = buildNetlist();
    const res = solver.solveCircuit(solverComps, {
      time: cl.simTime,
      dt,
      prevState: cl.solverState
    });
    cl.solverState = res.state;
    cl.lastResult = { ...res, wireNodes, solverComps };

    // Handle fuse blowing cleanly
    let anyBlown = false;
    cl.components.forEach((c) => {
      const r = res.compResults[c.id];
      if (c.type === "fuse" && r?.overcurrent && !c.blown) {
        c.blown = true;
        anyBlown = true;
        if (global.BDVLab?.audio) global.BDVLab.audio.playFlashover(60);
      }
    });
    if (anyBlown) {
      renderBoard();
      renderInspector();
      solveStep(0);
    }

    pushScopeSample();
    updateProbeDropdown();
    updateLiveVisuals();
    updateReadouts();
    renderWorkoutCard();
  }

  function getActiveProbe() {
    if (cl.probeId && cl.probeId !== "auto") {
      const found = cl.components.find((c) => c.id === cl.probeId);
      if (found) return found;
    }
    return cl.components.find((c) => c.type === "voltmeter" || c.type === "scope")
      || cl.components.find((c) => c.type === "ecap" || c.type === "capacitor")
      || cl.components.find((c) => c.type === "resistor" || c.type === "lamp")
      || cl.components[0];
  }

  function pushScopeSample() {
    if (!cl.lastResult) return;
    const probe = getActiveProbe();
    if (!probe) return;
    const r = cl.lastResult.compResults?.[probe.id];
    const bit = cl.lastResult.logic?.compLogic?.[probe.id]?.bit;
    if (!r && bit === undefined) return;
    const v = r ? r.v : (bit ? 5.0 : 0.0);
    const cur = r ? r.i : 0;
    cl.scopeHistory.push({ t: cl.simTime, v, i: cur, label: probe.id });
    if (cl.scopeHistory.length > 200) cl.scopeHistory.shift();
  }

  function updateProbeDropdown() {
    const sel = $("clProbeSelect");
    if (!sel) return;
    const opts = ['<option value="auto">Probe: Auto</option>']
      .concat(cl.components.filter((c) => c.type !== "gnd").map((c) => `<option value="${esc(c.id)}">Probe: ${esc(c.id)}</option>`))
      .join("");
    if (sel.dataset.sig !== opts) {
      sel.innerHTML = opts;
      sel.dataset.sig = opts;
    }
    sel.value = cl.components.some((c) => c.id === cl.probeId) ? cl.probeId : "auto";
  }

  /* -------------------- Load Experiment / Place Component -------------------- */
  function loadExperiment(expId) {
    const exp = EXP_MAP[expId];
    if (!exp) return;
    if (exp.linkToBdv) {
      switchSuiteTab("bdv");
      return;
    }
    if (!exp.schematic) return;
    pushUndo();
    cl.currentExp = exp;
    cl.components = exp.schematic.components.map((c) => ({
      ...c,
      extra: c.extra ? { ...c.extra } : {},
      blown: false
    }));
    cl.wires = exp.schematic.wires.map((w) => [...w]);
    cl.selectedId = null;
    cl.selectedWireIdx = -1;
    cl.wiringFrom = null;
    cl.simTime = 0;
    cl.solverState = null;
    cl.scopeHistory = [];
    cl.running = true;

    const banner = $("clExpBanner");
    if (banner) {
      banner.style.display = "flex";
      $("clExpTitle").textContent = `Exp ${exp.number}: ${exp.title}`;
      $("clExpFormula").textContent = exp.formula;
      $("clExpExpect").textContent = exp.expectedNote;
    }
    if ($("clQuickExp")) $("clQuickExp").value = expId;

    switchSuiteTab("circuit");
    renderBoard();
    renderInspector();
    solveStep(0.01);
  }

  function addComponent(type, x = 380, y = 220) {
    const def = COMPONENT_MAP[type];
    if (!def) return;
    pushUndo();
    const prefix = type === "resistor" ? "R" : type === "capacitor" || type === "ecap" ? "C" : type === "inductor" ? "L" : type === "vdc" || type === "vac" ? "V" : type === "ammeter" ? "A" : type === "voltmeter" ? "VM" : type === "diode" || type.startsWith("led") ? "D" : type === "switch" ? "S" : "U";
    let id = `${prefix}${cl.nextId++}`;
    while (cl.components.some((c) => c.id === id)) id = `${prefix}${cl.nextId++}`;

    const comp = {
      id,
      type,
      x: snap(Math.max(60, Math.min(720, x))),
      y: snap(Math.max(60, Math.min(380, y))),
      value: def.defaultValue,
      rot: 0,
      extra: def.extra ? { ...def.extra } : {}
    };
    cl.components.push(comp);
    cl.selectedId = comp.id;
    cl.selectedWireIdx = -1;
    switchSuiteTab("circuit");
    renderBoard();
    renderInspector();
    solveStep(0);
  }

  /* -------------------- SVG Circuit Board Renderer -------------------- */
  function drawOrthoWire(p1, p2) {
    const midX = (p1.x + p2.x) / 2;
    return `M ${p1.x} ${p1.y} L ${midX} ${p1.y} L ${midX} ${p2.y} L ${p2.x} ${p2.y}`;
  }

  function renderCompGlyph(c) {
    const def = COMPONENT_MAP[c.type] || { symbol: "resistor" };
    const sym = SYMBOLS[def.symbol] || SYMBOLS.resistor;
    let extra = "";

    // Real 4-band resistor color coding on canvas!
    if (c.type === "resistor") {
      const bands = resistorColorBands(Number(c.value) || 330);
      extra += `<rect x="-20" y="-7.5" width="40" height="15" rx="3" fill="#e9d8a6" stroke="#855825" stroke-width="1.3"/>`;
      [-12, -4, 4, 13].forEach((bx, idx) => {
        extra += `<rect x="${bx}" y="-7" width="3.5" height="14" fill="${bands[idx]}"/>`;
      });
      extra += `<line x1="-40" y1="0" x2="-20" y2="0" class="cl-comp-body"/><line x1="20" y1="0" x2="40" y2="0" class="cl-comp-body"/>`;
      return extra;
    }

    // Interactive switch blade (open vs closed!)
    if (c.type === "switch" || c.type === "pushbutton") {
      const closed = Boolean(c.extra?.closed);
      return `<line x1="-40" y1="0" x2="-16" y2="0" class="cl-comp-body"/>` +
        `<line x1="16" y1="0" x2="40" y2="0" class="cl-comp-body"/>` +
        `<circle cx="-16" cy="0" r="3.5" fill="${closed ? "#10b981" : "#ffffff"}" stroke="#0f172a" stroke-width="1.8"/>` +
        `<circle cx="16" cy="0" r="3.5" fill="${closed ? "#10b981" : "#ffffff"}" stroke="#0f172a" stroke-width="1.8"/>` +
        `<line x1="-14" y1="${closed ? 0 : -1}" x2="14" y2="${closed ? 0 : -16}" stroke="${closed ? "#059669" : "#dc2626"}" stroke-width="3" stroke-linecap="round"/>`;
    }

    // Fuse with visual BLOWN gap
    if (c.type === "fuse") {
      return `<line x1="-40" y1="0" x2="-18" y2="0" class="cl-comp-body"/><line x1="18" y1="0" x2="40" y2="0" class="cl-comp-body"/>` +
        `<rect x="-18" y="-9" width="36" height="18" rx="4" fill="${c.blown ? "rgba(239,68,68,0.2)" : "rgba(226,232,240,0.45)"}" stroke="${c.blown ? "#dc2626" : "#475569"}" stroke-width="1.8"/>` +
        (c.blown
          ? `<path d="M-14 0 L-4 -4 M5 3 L14 0" stroke="#dc2626" stroke-width="2.2"/><text x="0" y="-13" font-size="8.5" font-weight="800" fill="#dc2626" text-anchor="middle">BLOWN</text>`
          : `<path d="M-18 0 Q-9 -7 0 0 T18 0" stroke="#0f172a" stroke-width="1.8" fill="none"/>`);
    }

    // Glowing LED
    if (c.type.startsWith("led")) {
      const col = def.color || "#ef4444";
      return `<circle id="glow-${c.id}" cx="0" cy="0" r="24" fill="${col}" opacity="0" pointer-events="none"/>` +
        `<line x1="-40" y1="0" x2="-12" y2="0" class="cl-comp-body"/><line x1="12" y1="0" x2="40" y2="0" class="cl-comp-body"/>` +
        `<polygon id="lens-${c.id}" points="-12,-11 -12,11 10,0" fill="${col}" fill-opacity="0.35" stroke="${col}" stroke-width="2"/>` +
        `<line x1="10" y1="-11" x2="10" y2="11" stroke="${col}" stroke-width="2.6"/>` +
        `<path d="M2 -13 L9 -21 M6 -21 H9 V-18" stroke="${col}" stroke-width="1.5" fill="none"/>`;
    }

    // Glowing Lamp
    if (c.type === "lamp") {
      return `<circle id="glow-${c.id}" cx="0" cy="0" r="28" fill="#facc15" opacity="0" pointer-events="none"/>` +
        `<line x1="-40" y1="0" x2="-16" y2="0" class="cl-comp-body"/><line x1="16" y1="0" x2="40" y2="0" class="cl-comp-body"/>` +
        `<circle id="lens-${c.id}" cx="0" cy="0" r="16" fill="#fef9c3" fill-opacity="0.2" stroke="#b45309" stroke-width="2"/>` +
        `<path d="M-9 -9 L9 9 M9 -9 L-9 9" stroke="#b45309" stroke-width="1.9"/>`;
    }

    // Spinning DC Motor
    if (c.type === "motor") {
      return `<line x1="-40" y1="0" x2="-17" y2="0" class="cl-comp-body"/><line x1="17" y1="0" x2="40" y2="0" class="cl-comp-body"/>` +
        `<circle cx="0" cy="0" r="17" fill="rgba(2,132,199,0.08)" stroke="#0f4c81" stroke-width="2.2"/>` +
        `<g id="rotor-${c.id}"><line x1="-11" y1="0" x2="11" y2="0" stroke="#0284c7" stroke-width="2"/><line x1="0" y1="-11" x2="0" y2="11" stroke="#0284c7" stroke-width="2"/></g>` +
        `<circle cx="0" cy="0" r="4" fill="#0f4c81"/>`;
    }

    // Live Voltmeter / Ammeter (counter-rotated so digital readout is ALWAYS horizontal & upright!)
    if (c.type === "voltmeter" || c.type === "ammeter" || c.type === "ohmmeter" || c.type === "wattmeter") {
      const letter = c.type === "voltmeter" ? "V" : c.type === "ammeter" ? "A" : c.type === "ohmmeter" ? "Ω" : "W";
      const invRot = -(c.rot || 0);
      return `<line x1="-40" y1="0" x2="-18" y2="0" class="cl-comp-body"/><line x1="18" y1="0" x2="40" y2="0" class="cl-comp-body"/>` +
        `<g transform="rotate(${invRot})">` +
        `<circle cx="0" cy="0" r="19" fill="var(--surface)" stroke="#0284c7" stroke-width="2.4"/>` +
        `<text x="0" y="-3" font-size="11" font-weight="800" fill="#0284c7" text-anchor="middle">${letter}</text>` +
        `<rect x="-25" y="3" width="50" height="14" rx="3" class="cl-meter-box"/>` +
        `<text id="readout-${c.id}" x="0" y="13.5" class="cl-meter-text">—</text>` +
        `</g>`;
    }

    // Logic Input Toggle
    if (c.type === "logic_in") {
      const hi = Boolean(c.extra?.closed);
      return `<rect id="lin-${c.id}" x="-28" y="-15" width="48" height="30" rx="6" fill="${hi ? "#10b981" : "#334155"}" stroke="#0f172a" stroke-width="1.8"/>` +
        `<text id="lint-${c.id}" x="-4" y="5" font-size="13" font-weight="800" fill="#fff" text-anchor="middle">${hi ? "1" : "0"}</text>` +
        `<line x1="20" y1="0" x2="40" y2="0" class="cl-comp-body"/>`;
    }

    // Logic Output Indicator
    if (c.type === "logic_out") {
      return `<line x1="-40" y1="0" x2="-16" y2="0" class="cl-comp-body"/>` +
        `<circle id="lout-${c.id}" cx="0" cy="0" r="16" fill="#334155" stroke="#0f172a" stroke-width="2"/>` +
        `<text id="loutt-${c.id}" x="0" y="5" font-size="12" font-weight="800" fill="#fff" text-anchor="middle">0</text>`;
    }

    // Ground
    if (c.type === "gnd") {
      return `<g transform="translate(-32,-24)" class="cl-comp-body">${sym}</g>`;
    }

    // Default IEEE/IEC symbol scaled neatly inside 80x40
    return `<g transform="translate(-40,-25) scale(1.25)" class="cl-comp-body">${sym}</g>`;
  }

  function formatCompValue(c) {
    const def = COMPONENT_MAP[c.type];
    if (!def) return "";
    if (["gnd", "switch", "pushbutton", "logic_in", "logic_out", "and", "or", "not", "nand", "nor", "xor", "voltmeter", "ammeter", "ohmmeter", "wattmeter", "scope"].includes(c.type)) return "";
    if (c.type === "vac" || c.type === "funcgen") return `${c.value}V ${c.extra?.freq || 50}Hz`;
    if (c.type === "pot") return `${formatSI(c.value, "Ω")} (${c.extra?.wiper ?? 50}%)`;
    return formatSI(Number(c.value), def.unit);
  }

  function renderBoard() {
    const wireLayer = $("clWireLayer");
    const compLayer = $("clCompLayer");
    if (!wireLayer || !compLayer) return;

    // Draw wires
    wireLayer.innerHTML = cl.wires.map((w, idx) => {
      const ca = cl.components.find((c) => c.id === w[0]);
      const cb = cl.components.find((c) => c.id === w[2]);
      if (!ca || !cb) return "";
      const p1 = getPinPos(ca, w[1]);
      const p2 = getPinPos(cb, w[3]);
      const d = drawOrthoWire(p1, p2);
      const sel = idx === cl.selectedWireIdx ? " selected" : "";
      return `<path id="wire-${idx}" data-widx="${idx}" class="cl-wire${sel}" d="${d}"/>` +
        `<path id="flow-${idx}" class="cl-flow cl-flow-halo${cl.electronFlow ? " electron" : ""}" d="${d}" fill="none" stroke="${cl.electronFlow ? "#38bdf8" : "#facc15"}" stroke-width="4.4" stroke-linecap="round" stroke-dasharray="4 18" opacity="0" pointer-events="none"/>`;
    }).join("");

    // Draw components
    compLayer.innerHTML = cl.components.map((c) => {
      const sel = c.id === cl.selectedId ? " selected" : "";
      const pinsHtml = getLocalPins(c.type).map((p, idx) => {
        const isAct = cl.wiringFrom && cl.wiringFrom.id === c.id && cl.wiringFrom.pin === idx;
        return `<circle class="cl-pin${isAct ? " active" : ""}" data-cid="${c.id}" data-pin="${idx}" cx="${p.x}" cy="${p.y}" r="5.5"/>`;
      }).join("");
      const valTxt = formatCompValue(c);
      const dispLabel = c.label || c.id;

      // Keep labels upright & cleanly clear of wires/GND symbol
      const labelX = c.type === "gnd" ? 0 : ((c.rot === 90 || c.rot === 270) ? 32 : 0);
      const labelY = c.type === "gnd" ? 22 : ((c.rot === 90 || c.rot === 270) ? -22 : -26);
      const valX = (c.rot === 90 || c.rot === 270) ? 34 : 0;
      const valY = (c.rot === 90 || c.rot === 270) ? 32 : 30;
      const lblText = c.type === "gnd" ? "GND" : dispLabel;
      return `<g class="cl-comp-node${sel}" data-cid="${c.id}" transform="translate(${c.x},${c.y})">
        <g transform="rotate(${c.rot || 0})">
          <rect class="cl-sel-ring" x="-44" y="-26" width="88" height="52" rx="8"/>
          ${renderCompGlyph(c)}
          ${pinsHtml}
        </g>
        <text class="cl-comp-label" x="${labelX}" y="${labelY}">${esc(lblText)}</text>
        ${valTxt ? `<text class="cl-comp-val" x="${valX}" y="${valY}">${esc(valTxt)}</text>` : ""}
      </g>`;
    }).join("");

    updateLiveVisuals();
  }

  function updateLiveVisuals() {
    if (!cl.lastResult) return;
    const { compResults, logic, wireNodes } = cl.lastResult;

    // Meters, LEDs, Lamps, Motors, Logic
    cl.components.forEach((c) => {
      const r = compResults[c.id];
      const lr = logic?.compLogic?.[c.id];
      if (c.type === "voltmeter" && r) {
        const el = $(`readout-${c.id}`);
        if (el) el.textContent = `${r.v.toFixed(2)}V`;
      } else if (c.type === "ammeter" && r) {
        const el = $(`readout-${c.id}`);
        if (el) el.textContent = Math.abs(r.i) < 1 ? `${(r.i * 1000).toFixed(1)}mA` : `${r.i.toFixed(2)}A`;
      } else if (c.type === "wattmeter" && r) {
        const el = $(`readout-${c.id}`);
        if (el) el.textContent = formatSI(r.p, "W");
      } else if ((c.type.startsWith("led") || c.type === "lamp") && r) {
        const glow = $(`glow-${c.id}`);
        const b = r.brightness || 0;
        if (glow) glow.setAttribute("opacity", (b * 0.85).toFixed(2));
      } else if (c.type === "motor" && r) {
        const rotor = $(`rotor-${c.id}`);
        if (rotor && Math.abs(r.i) > 0.005) {
          const deg = (cl.simTime * r.i * 900) % 360;
          rotor.setAttribute("transform", `rotate(${deg.toFixed(1)})`);
        }
      } else if (c.type === "logic_in" && lr) {
        const box = $(`lin-${c.id}`);
        const txt = $(`lint-${c.id}`);
        if (box) box.setAttribute("fill", lr.bit ? "#10b981" : "#334155");
        if (txt) txt.textContent = lr.bit ? "1" : "0";
      } else if (c.type === "logic_out" && lr) {
        const dot = $(`lout-${c.id}`);
        const txt = $(`loutt-${c.id}`);
        if (dot) dot.setAttribute("fill", lr.bit ? "#10b981" : "#334155");
        if (txt) txt.textContent = lr.bit ? "1" : "0";
      }
    });

    // Animated wire current dots (strictly on REAL current-carrying branches — skip GND stub & high-Z voltmeter leads!)
    const zeroFlowTypes = new Set(["gnd", "voltmeter", "ohmmeter", "scope"]);
    cl.wires.forEach((w, idx) => {
      const flowEl = $(`flow-${idx}`);
      const wireEl = $(`wire-${idx}`);
      if (!flowEl || !wireEl) return;

      const compA = cl.components.find((c) => c.id === w[0]);
      const compB = cl.components.find((c) => c.id === w[2]);
      const isNoFlowWire = (compA && zeroFlowTypes.has(compA.type)) || (compB && zeroFlowTypes.has(compB.type));
      const ca = compResults[w[0]];
      const cb = compResults[w[2]];
      const cur = isNoFlowWire ? 0 : Math.min(Math.abs(ca?.i || 0), Math.abs(cb?.i || 0)) > 0.0001
        ? Math.max(Math.abs(ca?.i || 0), Math.abs(cb?.i || 0))
        : Math.min(Math.abs(ca?.i || 0), Math.abs(cb?.i || 0));
      const isHighLogic = logic?.nodeLogic?.[wireNodes?.[idx]] === 1;
      wireEl.classList.toggle("high", isHighLogic);

      if (cl.running && !isNoFlowWire && cur > 0.0002) {
        const speed = Math.min(34, 6 + Math.log10(1 + cur * 1000) * 11) * cl.speed;
        const dir = cl.electronFlow ? -1 : 1;
        flowEl.setAttribute("opacity", Math.min(1, 0.55 + cur * 4).toFixed(2));
        flowEl.setAttribute("stroke", cl.electronFlow ? "#38bdf8" : "#fde047");
        flowEl.classList.toggle("electron", cl.electronFlow);
        flowEl.setAttribute("stroke-dashoffset", (cl.flowOffset * speed * dir).toFixed(1));
      } else {
        flowEl.setAttribute("opacity", "0");
      }
    });

    // Live Node Voltage Badges on schematic junctions
    const nodeLayer = $("clNodeLayer");
    if (nodeLayer) {
      if (!cl.showNodes || !cl.lastResult.nodeVoltages) {
        nodeLayer.innerHTML = "";
      } else {
        const seen = new Set();
        let badges = "";
        cl.wires.forEach((w, idx) => {
          const nName = wireNodes?.[idx];
          if (!nName || seen.has(nName)) return;
          const ca = cl.components.find((c) => c.id === w[0]);
          const cb = cl.components.find((c) => c.id === w[2]);
          if (!ca || !cb) return;
          const p1 = getPinPos(ca, w[1]);
          const p2 = getPinPos(cb, w[3]);
          const mx = (p1.x + p2.x) / 2;
          const my = p1.y;
          const v = cl.lastResult.nodeVoltages[nName];
          if (v === undefined) return;
          seen.add(nName);
          badges += `<g class="cl-node-badge" transform="translate(${mx.toFixed(1)},${(my - 12).toFixed(1)})" pointer-events="none">
            <rect x="-22" y="-8" width="44" height="14" rx="7"/>
            <text y="2">${v.toFixed(1)}V</text>
          </g>`;
        });
        nodeLayer.innerHTML = badges;
      }
    }
  }

  function renderWorkoutCard() {
    const card = $("clWorkoutCard");
    const grid = $("clWorkoutGrid");
    if (!card || !grid || !cl.lastResult || !cl.components.length) {
      if (card) card.style.display = "none";
      return;
    }
    const { compResults, logic } = cl.lastResult;
    const byId = (id) => cl.components.find((c) => c.id === id);
    const resOf = (id) => compResults[id];
    const items = [];
    let title = "Live output verification & calculation";
    let badge = "✓ SIMULATION ACTIVE";
    const eid = cl.currentExp?.id;

    if (eid === "exp01_ohms_law" && resOf("V1") && resOf("R1")) {
      const V = resOf("V1").v, R = Number(byId("R1").value), I = resOf("R1").i;
      title = "Exp 01 — Ohm's Law Proof";
      items.push(
        { k: "Formula", v: "I = V / R" },
        { k: "Substitution", v: `${V.toFixed(2)} V / ${R.toFixed(1)} Ω` },
        { k: "Simulated Output", v: `<b>${formatSI(I, "A")}</b> (${(V / R * 1000).toFixed(2)} mA)` },
        { k: "Power Check", v: `P = V·I = <b>${formatSI(V * I, "W")}</b>` }
      );
      badge = "✓ OHM'S LAW VERIFIED";
    } else if (eid === "exp02_series_kvl" && resOf("V1") && resOf("R1") && resOf("R2")) {
      const V = resOf("V1").v, R1 = Number(byId("R1").value), R2 = Number(byId("R2").value);
      const V1 = resOf("R1").v, V2 = resOf("R2").v, I = resOf("A1")?.i ?? resOf("R1").i;
      title = "Exp 02 — Series Resistance & KVL Proof";
      items.push(
        { k: "Total Resistance", v: `R_eq = ${R1} + ${R2} = <b>${(R1 + R2).toFixed(1)} Ω</b>` },
        { k: "Loop Current", v: `I = ${V.toFixed(1)} / ${(R1 + R2).toFixed(1)} = <b>${formatSI(I, "A")}</b>` },
        { k: "Voltage Drops", v: `V₁ = <b>${V1.toFixed(2)} V</b>  |  V₂ = <b>${V2.toFixed(2)} V</b>` },
        { k: "KVL Sum Check", v: `${V1.toFixed(2)} + ${V2.toFixed(2)} = <b>${(V1 + V2).toFixed(2)} V</b> ✓` }
      );
      badge = "✓ KVL VERIFIED";
    } else if (eid === "exp03_parallel_kcl" && resOf("A0") && resOf("A1") && resOf("A2")) {
      const I0 = resOf("A0").i, I1 = resOf("A1").i, I2 = resOf("A2").i;
      title = "Exp 03 — Parallel Branches & KCL Proof";
      items.push(
        { k: "Branch 1 (I₁)", v: `<b>${formatSI(I1, "A")}</b>` },
        { k: "Branch 2 (I₂)", v: `<b>${formatSI(I2, "A")}</b>` },
        { k: "Total Current", v: `I_T = <b>${formatSI(I0, "A")}</b>` },
        { k: "KCL Sum Check", v: `${(I1 * 1000).toFixed(1)} + ${(I2 * 1000).toFixed(1)} = <b>${((I1 + I2) * 1000).toFixed(1)} mA</b> ✓` }
      );
      badge = "✓ KCL VERIFIED";
    } else if (eid === "exp04_voltage_divider" && resOf("V1") && resOf("R1") && resOf("R2") && resOf("VM1")) {
      const Vin = resOf("V1").v, R1 = Number(byId("R1").value), R2 = Number(byId("R2").value), Vo = resOf("VM1").v;
      title = "Exp 04 — Voltage Divider Calculation";
      items.push(
        { k: "Formula", v: "V_out = V_in · R₂ / (R₁ + R₂)" },
        { k: "Theory", v: `${Vin.toFixed(1)} × ${R2} / (${R1}+${R2}) = <b>${(Vin * R2 / (R1 + R2)).toFixed(2)} V</b>` },
        { k: "Voltmeter Output", v: `<b>${Vo.toFixed(2)} V</b>` },
        { k: "Branch Current", v: `I = <b>${formatSI(resOf("R1").i, "A")}</b>` }
      );
      badge = "✓ DIVIDER VERIFIED";
    } else if (eid === "exp05_wheatstone_bridge" && resOf("VM1")) {
      const dv = resOf("VM1").v;
      const balanced = Math.abs(dv) < 0.02;
      title = "Exp 05 — Wheatstone Bridge Balance";
      items.push(
        { k: "Bridge ΔV", v: `<b>${dv.toFixed(3)} V</b>` },
        { k: "Status", v: balanced ? "<b>BALANCED (Null Point!)</b>" : "UNBALANCED — adjust R4" },
        { k: "Arms R1 / R2", v: `${byId("R1").value} / ${byId("R2").value} Ω` },
        { k: "Arms R3 / R4", v: `${byId("R3").value} / ${byId("R4").value} Ω` }
      );
      badge = balanced ? "✓ NULL BALANCED" : "⚠ UNBALANCED";
    } else if (eid === "exp20_logic_gates" && logic?.compLogic) {
      const a = logic.compLogic.IN_A?.bit ?? 0;
      const b = logic.compLogic.IN_B?.bit ?? 0;
      title = "Exp 20 — Live Boolean Truth Table Row";
      items.push(
        { k: "Inputs", v: `A = <b>${a}</b>  |  B = <b>${b}</b>` },
        { k: "AND (A·B)", v: `Q = <b>${logic.compLogic.Q_AND?.bit ?? 0}</b>` },
        { k: "OR (A+B)", v: `Q = <b>${logic.compLogic.Q_OR?.bit ?? 0}</b>` },
        { k: "XOR (A⊕B)", v: `Q = <b>${logic.compLogic.Q_XOR?.bit ?? 0}</b>` }
      );
      badge = "✓ LOGIC LIVE";
    } else {
      const srcs = cl.components.filter((c) => ["vdc", "vac", "funcgen", "solar"].includes(c.type) && compResults[c.id]);
      const loads = cl.components.filter((c) => !["vdc", "vac", "funcgen", "solar", "gnd"].includes(c.type) && compResults[c.id]);
      const pSup = srcs.reduce((s, c) => s + Math.abs(compResults[c.id].p), 0);
      const pLoad = loads.reduce((s, c) => s + Math.max(0, compResults[c.id].p), 0);
      const probe = getActiveProbe();
      const pr = probe ? compResults[probe.id] : null;
      title = cl.currentExp ? `Exp ${cl.currentExp.number} — Live MNA Output` : "Custom Circuit — Live MNA Output";
      items.push(
        { k: "Active Sources", v: srcs.length ? srcs.map((s) => `${s.id}=${compResults[s.id].v.toFixed(1)}V`).join(", ") : "None" },
        { k: "Probe Reading", v: probe && pr ? `${probe.id}: <b>${pr.v.toFixed(2)}V</b> / <b>${formatSI(pr.i, "A")}</b>` : "—" },
        { k: "Power Delivered", v: `<b>${formatSI(pSup, "W")}</b>` },
        { k: "Power Dissipated", v: `<b>${formatSI(pLoad, "W")}</b>` }
      );
    }

    card.style.display = "block";
    $("clWorkoutTitle").textContent = title;
    $("clWorkoutBadge").textContent = badge;
    $("clWorkoutBadge").className = "tag " + (badge.startsWith("⚠") ? "warn" : "ok");
    grid.innerHTML = items.map((it) => `<div class="cl-step-calc"><div class="small">${esc(it.k)}</div><div>${it.v}</div></div>`).join("");
  }

  /* -------------------- Inspector & Readouts -------------------- */
  function renderInspector() {
    const box = $("clInspectorBody");
    if (!box) return;
    if (cl.selectedWireIdx >= 0) {
      box.innerHTML = `<p class="small">Wire #${cl.selectedWireIdx + 1} selected.</p>
        <button class="btn danger btn-sm" id="clDelWireBtn" type="button" style="width:100%">Delete wire</button>`;
      $("clDelWireBtn").addEventListener("click", () => {
        pushUndo();
        cl.wires.splice(cl.selectedWireIdx, 1);
        cl.selectedWireIdx = -1;
        renderBoard();
        renderInspector();
        solveStep(0);
      });
      return;
    }

    const c = cl.components.find((x) => x.id === cl.selectedId);
    if (!c) {
      box.innerHTML = `<p class="small muted">Click any component on the board to edit its value, rotate, toggle switches, or delete.</p>
      <p class="small muted"><strong>Tip:</strong> Click a pin circle to start drawing a wire to another pin. Click a wire to select &amp; delete it.</p>`;
      return;
    }
    const def = COMPONENT_MAP[c.type] || { name: c.type, formula: "" };
    let controls = "";

    if (["switch", "pushbutton", "logic_in"].includes(c.type)) {
      const on = Boolean(c.extra?.closed);
      controls += `<button class="btn ${on ? "green" : "secondary"} btn-sm" id="clToggleStateBtn" type="button" style="width:100%;margin-top:8px">
        ${c.type === "logic_in" ? `State: ${on ? "HIGH (1)" : "LOW (0)"}` : `Switch: ${on ? "CLOSED (ON)" : "OPEN (OFF)"}`}
      </button>`;
    } else if (c.type === "fuse" && c.blown) {
      controls += `<button class="btn amber btn-sm" id="clReplaceFuseBtn" type="button" style="width:100%;margin-top:8px">Replace blown fuse</button>`;
    } else if (def.min !== undefined) {
      controls += `<label for="clValInput">Value (${esc(def.unit)})</label>
        <input id="clValInput" type="number" step="${def.step || 1}" min="${def.min}" max="${def.max}" value="${c.value}">
        <input id="clValRange" type="range" min="${def.min}" max="${Math.min(def.max, c.type === "resistor" ? 10000 : def.max)}" step="${def.step || 1}" value="${Math.min(c.value, c.type === "resistor" ? 10000 : def.max)}">`;
    }

    if (c.type === "vac" || c.type === "funcgen") {
      controls += `<label for="clFreqInput">Frequency (Hz)</label>
        <input id="clFreqInput" type="number" min="1" max="5000" step="1" value="${c.extra?.freq || 50}">`;
    }
    if (c.type === "pot") {
      controls += `<label for="clWiperInput">Wiper position: <span id="clWiperTxt">${c.extra?.wiper ?? 50}%</span></label>
        <input id="clWiperInput" type="range" min="1" max="100" value="${c.extra?.wiper ?? 50}">`;
    }

    const r = cl.lastResult?.compResults?.[c.id];
    const liveHtml = r ? `<div class="sub-card" style="margin-top:10px">
      <div class="small"><strong>Live telemetry (${esc(c.id)})</strong></div>
      <div class="small tabular">V = <strong>${r.v.toFixed(3)} V</strong></div>
      <div class="small tabular">I = <strong>${formatSI(r.i, "A")}</strong></div>
      <div class="small tabular">P = <strong>${formatSI(r.p, "W")}</strong></div>
    </div>` : "";

    box.innerHTML = `
      <div><strong>${esc(def.name)}</strong> <span class="tag">${esc(c.id)}</span></div>
      <div class="small mono" style="margin-top:4px;color:var(--accent)">${esc(def.formula || "")}</div>
      ${controls}
      ${liveHtml}
      <div class="actions" style="margin-top:10px">
        <button class="btn secondary btn-sm" id="clRotBtn" type="button" style="flex:1">Rotate 90°</button>
        <button class="btn danger btn-sm" id="clDelBtn" type="button" style="flex:1">Delete</button>
      </div>
    `;

    $("clRotBtn").addEventListener("click", () => {
      pushUndo();
      c.rot = ((c.rot || 0) + 90) % 360;
      renderBoard();
    });
    $("clDelBtn").addEventListener("click", () => {
      pushUndo();
      cl.components = cl.components.filter((x) => x.id !== c.id);
      cl.wires = cl.wires.filter((w) => w[0] !== c.id && w[2] !== c.id);
      cl.selectedId = null;
      renderBoard();
      renderInspector();
      solveStep(0);
    });
    $("clToggleStateBtn")?.addEventListener("click", () => {
      c.extra = c.extra || {};
      c.extra.closed = !c.extra.closed;
      renderBoard();
      renderInspector();
      solveStep(0);
    });
    $("clReplaceFuseBtn")?.addEventListener("click", () => {
      c.blown = false;
      renderBoard();
      renderInspector();
      solveStep(0);
    });
    const updateVal = (v) => {
      const num = Number(v);
      if (!Number.isFinite(num) || num <= 0) return;
      c.value = num;
      if ($("clValInput")) $("clValInput").value = String(num);
      renderBoard();
      solveStep(0);
    };
    $("clValInput")?.addEventListener("input", (e) => updateVal(e.target.value));
    $("clValRange")?.addEventListener("input", (e) => updateVal(e.target.value));
    $("clFreqInput")?.addEventListener("input", (e) => {
      c.extra = c.extra || {};
      c.extra.freq = Math.max(1, Number(e.target.value) || 50);
      renderBoard();
      solveStep(0);
    });
    $("clWiperInput")?.addEventListener("input", (e) => {
      c.extra = c.extra || {};
      c.extra.wiper = Number(e.target.value);
      $("clWiperTxt").textContent = `${c.extra.wiper}%`;
      renderBoard();
      solveStep(0);
    });
  }

  function updateReadouts() {
    const body = $("clReadingsBody");
    const warnBox = $("clWarnBox");
    const rlcBox = $("clRlcBox");
    if (!body) return;

    if (!cl.lastResult) {
      body.innerHTML = '<tr><td colspan="4" class="muted">Place components and wire a closed loop.</td></tr>';
      warnBox.style.display = "none";
      return;
    }

    const { compResults, warnings } = cl.lastResult;
    const rows = cl.components
      .filter((c) => compResults[c.id])
      .map((c) => {
        const r = compResults[c.id];
        return `<tr>
          <td><strong>${esc(c.id)}</strong></td>
          <td class="tabular">${r.v.toFixed(2)} V</td>
          <td class="tabular">${formatSI(r.i, "A")}</td>
          <td class="tabular">${formatSI(r.p, "W")}</td>
        </tr>`;
      }).join("");
    body.innerHTML = rows || '<tr><td colspan="4" class="muted">Logic-only circuit — check gate LEDs on board.</td></tr>';

    if (warnings && warnings.length) {
      warnBox.style.display = "block";
      warnBox.innerHTML = warnings.map(esc).join("<br>");
    } else {
      warnBox.style.display = "none";
    }

    // Auto-show Series RLC Analyzer when R + L + C + AC source exist!
    const vac = cl.components.find((c) => c.type === "vac");
    const rComp = cl.components.find((c) => c.type === "resistor");
    const lComp = cl.components.find((c) => c.type === "inductor");
    const cComp = cl.components.find((c) => c.type === "capacitor" || c.type === "ecap");
    if (vac && rComp && lComp && cComp && rlcBox) {
      const a = solver.analyzeSeriesRLC(Number(rComp.value), Number(lComp.value), Number(cComp.value), Number(vac.value), Number(vac.extra?.freq) || 50);
      rlcBox.style.display = "block";
      rlcBox.innerHTML = `<strong>Series RLC AC Analyzer (${vac.extra?.freq || 50} Hz)</strong>
        <div class="metrics-4" style="margin-top:6px">
          <div class="metric"><b>${a.f0.toFixed(1)} Hz</b><span>Resonant f₀</span></div>
          <div class="metric"><b>${a.Z.toFixed(1)} Ω</b><span>Impedance Z</span></div>
          <div class="metric"><b>${(a.Irms * 1000).toFixed(1)} mA</b><span>Current I<sub>rms</sub></span></div>
          <div class="metric"><b>${a.pf.toFixed(2)}</b><span>Power Factor</span></div>
        </div>
        <div class="small tabular" style="margin-top:5px">X<sub>L</sub>=${a.XL.toFixed(1)} Ω · X<sub>C</sub>=${a.XC.toFixed(1)} Ω · φ=${a.phiDeg.toFixed(1)}° · Q=${a.Q.toFixed(2)} · P=${a.P.toFixed(2)} W</div>`;
    } else if (rlcBox) {
      rlcBox.style.display = "none";
    }
  }

  function drawCircuitScope() {
    const canvas = $("clScopeCanvas");
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width || 420));
    const h = Math.max(150, Math.round(rect.height || 190));
    const dpr = Math.min(2, global.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = "#03101a";
    ctx.fillRect(0, 0, w, h);

    // Grid
    ctx.strokeStyle = "rgba(56,189,248,0.12)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 8; i++) {
      ctx.beginPath(); ctx.moveTo((w / 8) * i, 0); ctx.lineTo((w / 8) * i, h); ctx.stroke();
    }
    for (let i = 1; i < 6; i++) {
      ctx.beginPath(); ctx.moveTo(0, (h / 6) * i); ctx.lineTo(w, (h / 6) * i); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(56,189,248,0.34)";
    ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();

    const pts = cl.scopeHistory;
    if (pts.length < 2) {
      ctx.fillStyle = "rgba(148,163,184,0.85)";
      ctx.font = "600 11px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillText("RUNNING… SAMPLING WAVEFORM", w / 2, h / 2 - 4);
      return;
    }

    const maxV = Math.max(5, ...pts.map((p) => Math.abs(p.v))) * 1.25;
    const maxI = Math.max(0.01, ...pts.map((p) => Math.abs(p.i || 0))) * 1.3;

    // CH2 Current Trace (Amber)
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = (i / Math.max(1, pts.length - 1)) * w;
      const y = h / 2 - ((p.i || 0) / maxI) * (h * 0.35);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // CH1 Voltage Trace (Glowing Cyan)
    ctx.strokeStyle = "#22d3ee";
    ctx.lineWidth = 2.4;
    ctx.shadowColor = "#22d3ee";
    ctx.shadowBlur = 7;
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = (i / Math.max(1, pts.length - 1)) * w;
      const y = h / 2 - (p.v / maxV) * (h * 0.40);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Glowing live beam tip on right edge
    const latest = pts[pts.length - 1];
    const tipY = h / 2 - (latest.v / maxV) * (h * 0.40);
    ctx.beginPath();
    ctx.arc(w - 2, tipY, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = "#22d3ee";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#67e8f9";
    ctx.font = "700 10.5px ui-monospace, monospace";
    ctx.textAlign = "left";
    ctx.fillText(`CH1 V(${latest.label}): ${latest.v.toFixed(2)} V`, 9, 14);
    ctx.fillStyle = "#fcd34d";
    ctx.fillText(`CH2 I(${latest.label}): ${formatSI(latest.i || 0, "A")}`, 9, h - 9);
    ctx.textAlign = "right";
    ctx.fillStyle = "#94a3b8";
    ctx.fillText(`±${maxV.toFixed(1)} V`, w - 9, 14);
    ctx.fillText(`t=${cl.simTime.toFixed(1)}s`, w - 9, h - 9);
  }

  /* -------------------- Palette, Library & Experiments Renderers -------------------- */
  function renderPalette() {
    const grid = $("clPaletteGrid");
    if (!grid) return;
    const q = cl.palSearch.trim().toLowerCase();
    const list = COMPONENTS.filter((c) => c.simulatable && (!q || c.name.toLowerCase().includes(q) || c.short.toLowerCase().includes(q)));
    grid.innerHTML = list.map((c) => `
      <button class="cl-pal-item" draggable="true" data-add="${c.id}" type="button" title="Drag onto board or click to add ${esc(c.name)}">
        <svg viewBox="0 0 64 40">${SYMBOLS[c.symbol] || SYMBOLS.resistor}</svg>
        <span>${esc(c.short)}</span>
      </button>
    `).join("");

    grid.querySelectorAll(".cl-pal-item").forEach((btn) => {
      btn.addEventListener("dragstart", (e) => {
        e.dataTransfer.setData("text/plain", btn.dataset.add);
      });
      btn.addEventListener("click", () => addComponent(btn.dataset.add, 360 + (Math.random() - 0.5) * 100, 210 + (Math.random() - 0.5) * 60));
    });
  }

  function renderComponentsLibrary() {
    const pills = $("libFilterPills");
    const grid = $("libGrid");
    if (!pills || !grid) return;

    pills.innerHTML = CATEGORIES.map((cat) =>
      `<button class="pill-btn${cl.libCat === cat.id ? " active" : ""}" data-cat="${cat.id}" type="button">${esc(cat.label)}</button>`
    ).join("");
    pills.querySelectorAll(".pill-btn").forEach((b) => {
      b.addEventListener("click", () => { cl.libCat = b.dataset.cat; renderComponentsLibrary(); });
    });

    const q = cl.libSearch.trim().toLowerCase();
    const list = COMPONENTS.filter((c) =>
      (cl.libCat === "all" || c.category === cl.libCat) &&
      (!q || c.name.toLowerCase().includes(q) || c.use.toLowerCase().includes(q) || c.formula.toLowerCase().includes(q))
    );
    $("libCountBadge").textContent = `${list.length} of ${COMPONENTS.length} components`;

    grid.innerHTML = list.map((c) => `
      <article class="comp-card">
        <div class="comp-sym-box" style="${c.color ? `color:${c.color}` : ""}">
          <svg viewBox="0 0 64 40">${SYMBOLS[c.symbol] || SYMBOLS.resistor}</svg>
        </div>
        <div class="comp-card-top">
          <h3>${esc(c.name)}</h3>
          <span class="tag ${c.simulatable ? "ok" : ""}">${c.simulatable ? "Live Sim" : "Reference"}</span>
        </div>
        <div class="comp-formula">${esc(c.formula)}</div>
        <p class="comp-meta"><strong>Typical:</strong> ${esc(c.typical)}</p>
        <p class="comp-meta"><strong>Pins:</strong> ${esc(c.pins.join(", "))} · <strong>Use:</strong> ${esc(c.use)}</p>
        <div class="comp-safety"><strong>Safety:</strong> ${esc(c.safety)}</div>
        ${c.simulatable ? `<button class="btn btn-sm" data-drop="${c.id}" type="button" style="margin-top:auto">Drop onto Circuit Board</button>` : ""}
      </article>
    `).join("");

    grid.querySelectorAll("[data-drop]").forEach((btn) => {
      btn.addEventListener("click", () => addComponent(btn.dataset.drop));
    });
  }

  function renderExperimentsCatalog() {
    const pills = $("expFilterPills");
    const grid = $("expGrid");
    if (!pills || !grid) return;

    pills.innerHTML = EXP_CATEGORIES.map((cat) =>
      `<button class="pill-btn${cl.expCat === cat.id ? " active" : ""}" data-ecat="${cat.id}" type="button">${esc(cat.label)}</button>`
    ).join("");
    pills.querySelectorAll(".pill-btn").forEach((b) => {
      b.addEventListener("click", () => { cl.expCat = b.dataset.ecat; renderExperimentsCatalog(); });
    });

    const q = cl.expSearch.trim().toLowerCase();
    const list = EXPERIMENTS.filter((e) =>
      (cl.expCat === "all" || e.category === cl.expCat) &&
      (!q || e.title.toLowerCase().includes(q) || e.aim.toLowerCase().includes(q) || e.formula.toLowerCase().includes(q))
    );

    grid.innerHTML = list.map((e) => `
      <article class="exp-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <span class="exp-num">EXP ${e.number}</span>
          <span class="tag ${e.difficulty === "Beginner" ? "ok" : e.difficulty === "Advanced" ? "warn" : ""}">${esc(e.difficulty)}</span>
        </div>
        <h3>${esc(e.title)}</h3>
        <div class="comp-formula">${esc(e.formula)}</div>
        <p class="comp-meta">${esc(e.aim)}</p>
        <ol class="exp-steps">${e.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
        <div class="exp-footer">
          <span class="small">${esc(e.expectedNote.slice(0, 44))}${e.expectedNote.length > 44 ? "…" : ""}</span>
          <button class="btn btn-sm" data-exp="${e.id}" type="button">${e.linkToBdv ? "Open HV BDV Lab" : "Load & Simulate"}</button>
        </div>
      </article>
    `).join("");

    grid.querySelectorAll("[data-exp]").forEach((btn) => {
      btn.addEventListener("click", () => loadExperiment(btn.dataset.exp));
    });
  }

  /* -------------------- Suite Navigation -------------------- */
  function switchSuiteTab(target) {
    document.querySelectorAll(".suite-tab").forEach((t) => {
      const act = t.dataset.suite === target;
      t.classList.toggle("active", act);
      t.setAttribute("aria-selected", String(act));
    });
    document.querySelectorAll(".suite-section").forEach((s) => {
      s.classList.toggle("active", s.id === `suite-${target}`);
    });
    if (target === "bdv") {
      global.dispatchEvent(new Event("resize"));
    }
  }

  /* -------------------- SVG Pointer / Drag / Wire Interactions -------------------- */
  function svgCoords(e) {
    const svg = $("clSvg");
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const local = pt.matrixTransform(ctm.inverse());
    return { x: local.x, y: local.y };
  }

  function wireCanvasEvents() {
    const svg = $("clSvg");
    const shell = $("clBoardShell");
    const preview = $("clWirePreview");

    shell.addEventListener("dragover", (e) => { e.preventDefault(); shell.classList.add("drag-over"); });
    shell.addEventListener("dragleave", () => shell.classList.remove("drag-over"));
    shell.addEventListener("drop", (e) => {
      e.preventDefault();
      shell.classList.remove("drag-over");
      const type = e.dataTransfer.getData("text/plain");
      if (type) {
        const pt = svgCoords(e);
        addComponent(type, pt.x, pt.y);
      }
    });

    svg.addEventListener("pointerdown", (e) => {
      const target = e.target;
      // Pin click → start / finish wiring
      if (target.classList.contains("cl-pin")) {
        e.stopPropagation();
        const cid = target.dataset.cid;
        const pin = Number(target.dataset.pin);
        if (!cl.wiringFrom) {
          cl.wiringFrom = { id: cid, pin };
          renderBoard();
        } else {
          if (!(cl.wiringFrom.id === cid && cl.wiringFrom.pin === pin)) {
            const exists = cl.wires.some((w) =>
              (w[0] === cl.wiringFrom.id && w[1] === cl.wiringFrom.pin && w[2] === cid && w[3] === pin) ||
              (w[2] === cl.wiringFrom.id && w[3] === cl.wiringFrom.pin && w[0] === cid && w[1] === pin)
            );
            if (!exists) {
              pushUndo();
              cl.wires.push([cl.wiringFrom.id, cl.wiringFrom.pin, cid, pin]);
            }
          }
          cl.wiringFrom = null;
          preview.setAttribute("d", "");
          renderBoard();
          solveStep(0);
        }
        return;
      }

      // Wire click → select wire
      if (target.classList.contains("cl-wire")) {
        cl.selectedWireIdx = Number(target.dataset.widx);
        cl.selectedId = null;
        cl.wiringFrom = null;
        preview.setAttribute("d", "");
        renderBoard();
        renderInspector();
        return;
      }

      // Component click / drag
      const node = target.closest(".cl-comp-node");
      if (node) {
        const cid = node.dataset.cid;
        const c = cl.components.find((x) => x.id === cid);
        if (!c) return;
        cl.selectedId = cid;
        cl.selectedWireIdx = -1;
        cl.wiringFrom = null;
        preview.setAttribute("d", "");
        const pt = svgCoords(e);
        cl.dragging = { id: cid, ox: pt.x - c.x, oy: pt.y - c.y, moved: false };
        renderBoard();
        renderInspector();
        return;
      }

      // Empty board click → clear selection & cancel wiring
      cl.selectedId = null;
      cl.selectedWireIdx = -1;
      cl.wiringFrom = null;
      preview.setAttribute("d", "");
      renderBoard();
      renderInspector();
    });

    svg.addEventListener("pointermove", (e) => {
      const pt = svgCoords(e);
      if (cl.wiringFrom) {
        const ca = cl.components.find((c) => c.id === cl.wiringFrom.id);
        if (ca) preview.setAttribute("d", drawOrthoWire(getPinPos(ca, cl.wiringFrom.pin), pt));
      }
      if (cl.dragging) {
        const c = cl.components.find((x) => x.id === cl.dragging.id);
        if (!c) return;
        if (!cl.dragging.moved) { pushUndo(); cl.dragging.moved = true; }
        c.x = snap(Math.max(50, Math.min(730, pt.x - cl.dragging.ox)));
        c.y = snap(Math.max(50, Math.min(390, pt.y - cl.dragging.oy)));
        renderBoard();
      }
    });

    ["pointerup", "pointercancel"].forEach((ev) => svg.addEventListener(ev, () => {
      cl.dragging = null;
    }));

    // Double-click switches / logic inputs to toggle instantly on canvas!
    svg.addEventListener("dblclick", (e) => {
      const node = e.target.closest(".cl-comp-node");
      if (!node) return;
      const c = cl.components.find((x) => x.id === node.dataset.cid);
      if (c && ["switch", "pushbutton", "logic_in"].includes(c.type)) {
        c.extra = c.extra || {};
        c.extra.closed = !c.extra.closed;
        renderBoard();
        renderInspector();
        solveStep(0);
      }
    });
  }

  /* -------------------- Animation Loop -------------------- */
  function tick(now) {
    if (!cl.lastFrame) cl.lastFrame = now;
    const rawDt = Math.min(0.04, Math.max(0.001, (now - cl.lastFrame) / 1000));
    cl.lastFrame = now;
    const dt = rawDt * cl.speed;

    const liveBadge = $("clLiveBadge");
    const liveTxt = $("clLiveText");
    if (liveBadge && liveTxt) {
      liveBadge.classList.toggle("paused", !cl.running);
      liveTxt.textContent = cl.running ? `LIVE · ${cl.simTime.toFixed(1)} s` : `PAUSED · ${cl.simTime.toFixed(1)} s`;
    }

    if (cl.running && $("suite-circuit")?.classList.contains("active")) {
      cl.simTime += dt;
      cl.flowOffset -= rawDt * 8;
      const hasReactive = cl.components.some((c) => ["capacitor", "ecap", "inductor", "vac", "funcgen"].includes(c.type));
      if (hasReactive) {
        solveStep(dt * 0.6);
      } else {
        // Continuously sample DC/steady-state circuits so the oscilloscope is ALWAYS alive!
        if (cl.simTime - cl.lastScopeSample >= 0.04) {
          pushScopeSample();
          cl.lastScopeSample = cl.simTime;
        }
        updateLiveVisuals();
      }
      drawCircuitScope();
    }
    requestAnimationFrame(tick);
  }

  /* -------------------- Init -------------------- */
  function initCircuitLab() {
    document.querySelectorAll(".suite-tab").forEach((t) => {
      t.addEventListener("click", () => switchSuiteTab(t.dataset.suite));
    });

    $("clPalSearch")?.addEventListener("input", (e) => { cl.palSearch = e.target.value; renderPalette(); });
    $("libSearch")?.addEventListener("input", (e) => { cl.libSearch = e.target.value; renderComponentsLibrary(); });
    $("expSearch")?.addEventListener("input", (e) => { cl.expSearch = e.target.value; renderExperimentsCatalog(); });

    $("clRunBtn")?.addEventListener("click", () => {
      cl.running = !cl.running;
      $("clRunBtn").textContent = cl.running ? "⏸ Pause" : "▶ Run";
      $("clRunBtn").classList.toggle("green", cl.running);
      solveStep(0.01);
    });
    $("clVerifyBtn")?.addEventListener("click", () => {
      cl.running = true;
      $("clRunBtn").textContent = "⏸ Pause";
      $("clRunBtn").classList.add("green");
      solveStep(0.01);
      const shell = $("clBoardShell");
      if (shell) {
        shell.classList.remove("cl-board-pulse");
        void shell.getBoundingClientRect();
        shell.classList.add("cl-board-pulse");
      }
      if (global.BDVLab?.audio) global.BDVLab.audio.playChime([523.25, 659.25, 783.99]);
      $("clWorkoutCard")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
    $("clNodesBtn")?.addEventListener("click", () => {
      cl.showNodes = !cl.showNodes;
      $("clNodesBtn").textContent = cl.showNodes ? "Node V: ON" : "Node V: OFF";
      $("clNodesBtn").classList.toggle("active-chip", cl.showNodes);
      updateLiveVisuals();
    });
    $("clSpeedRange")?.addEventListener("input", (e) => {
      cl.speed = Number(e.target.value) || 1;
      $("clSpeedVal").textContent = `${cl.speed.toFixed(1)}×`;
    });
    $("clProbeSelect")?.addEventListener("change", (e) => {
      cl.probeId = e.target.value || "auto";
      cl.scopeHistory = [];
      pushScopeSample();
    });
    $("clFlowBtn")?.addEventListener("click", () => {
      cl.electronFlow = !cl.electronFlow;
      $("clFlowBtn").textContent = cl.electronFlow ? "Flow: Electron (−→+)" : "Flow: Conv. (+→−)";
      updateLiveVisuals();
    });
    $("clUndoBtn")?.addEventListener("click", () => {
      if (!cl.undoStack.length) return;
      cl.redoStack.push(cloneScene());
      restoreScene(cl.undoStack.pop());
    });
    $("clRedoBtn")?.addEventListener("click", () => {
      if (!cl.redoStack.length) return;
      cl.undoStack.push(cloneScene());
      restoreScene(cl.redoStack.pop());
    });
    $("clClearBtn")?.addEventListener("click", () => {
      pushUndo();
      cl.components = [];
      cl.wires = [];
      cl.selectedId = null;
      cl.selectedWireIdx = -1;
      cl.solverState = null;
      cl.scopeHistory = [];
      if ($("clExpBanner")) $("clExpBanner").style.display = "none";
      renderBoard();
      renderInspector();
      solveStep(0);
    });
    $("clResetSimBtn")?.addEventListener("click", () => {
      cl.simTime = 0;
      cl.solverState = null;
      cl.scopeHistory = [];
      cl.components.forEach((c) => { c.blown = false; });
      renderBoard();
      solveStep(0.01);
    });
    $("clExportBtn")?.addEventListener("click", () => {
      const data = JSON.stringify({ components: cl.components, wires: cl.wires }, null, 2);
      const blob = new Blob([data], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = `${cl.currentExp?.id || "custom_circuit"}.json`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 500);
    });
    $("clSaveBtn")?.addEventListener("click", () => {
      try {
        localStorage.setItem(STORAGE_SAVED, cloneScene());
        alert("Circuit saved locally in your browser!");
      } catch (_) {}
    });
    $("clLoadBtn")?.addEventListener("click", () => {
      try {
        const s = localStorage.getItem(STORAGE_SAVED);
        if (s) { pushUndo(); restoreScene(s); }
      } catch (_) {}
    });
    $("clQuickExp")?.addEventListener("change", (e) => {
      if (e.target.value) loadExperiment(e.target.value);
    });

    // Populate quick dropdown
    const qSel = $("clQuickExp");
    if (qSel) {
      qSel.innerHTML = `<option value="">Load experiment…</option>` +
        EXPERIMENTS.filter((e) => !e.linkToBdv).map((e) => `<option value="${e.id}">Exp ${e.number}: ${esc(e.title)}</option>`).join("");
    }

    renderPalette();
    renderComponentsLibrary();
    renderExperimentsCatalog();
    wireCanvasEvents();

    // Load Ohm's Law by default so the Circuit Lab opens with a gorgeous working circuit!
    loadExperiment("exp01_ohms_law");
    requestAnimationFrame(tick);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initCircuitLab);
  else initCircuitLab();

  global.EEELab = global.EEELab || {};
  global.EEELab.circuitLab = { loadExperiment, addComponent, switchSuiteTab };
})(window);
