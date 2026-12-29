/* =====================================================================
   EEE Virtual Lab Suite v4.0 — Real Modified Nodal Analysis (MNA) Solver
   Supports:
     • DC Linear Networks (R, Pot, LDR, Thermistor, Lamp, Motor, Buzzer, Switch, Fuse, Vdc, Idc, Voltmeter, Ammeter)
     • Nonlinear Devices via damped Newton-Raphson (Diode, Schottky, LED, Zener)
     • Dynamic Transient Stepping (Capacitor / Inductor Backward Euler companion models)
     • AC Sinusoidal Sources & Series RLC Phasor Analysis
     • Digital Logic Gate Propagation (AND, OR, NOT, NAND, NOR, XOR, Input/Output)
   Runs identically in Browser (window.EEELab.solver) and Node.js (tests!)
   ===================================================================== */
(function (root) {
  "use strict";

  const GMIN = 1e-12;
  const AMMETER_R = 0.01;
  const VOLTMETER_R = 1e8;
  const SWITCH_CLOSED_R = 0.01;
  const SWITCH_OPEN_R = 1e10;

  /**
   * Convert interactive component parameters into effective resistance (Ω).
   */
  function effectiveResistance(c) {
    const val = Number(c.value);
    switch (c.type) {
      case "resistor":
        return Math.max(0.1, Number.isFinite(val) ? val : 330);
      case "pot": {
        const wiper = Math.max(1, Math.min(100, Number(c.extra?.wiper ?? 50))) / 100;
        return Math.max(1, (Number.isFinite(val) ? val : 1000) * wiper);
      }
      case "ldr": {
        // Approximate inverse power-law photoresistor: ~100k dark (10 lux) → ~150Ω bright (2000 lux)
        const lux = Math.max(1, Number.isFinite(val) ? val : 500);
        return Math.max(80, Math.min(200000, 1.2e6 / Math.pow(lux, 1.15)));
      }
      case "thermistor": {
        // NTC 10k @ 25 °C, B = 3950 K
        const tempC = Number.isFinite(val) ? val : 25;
        const T = tempC + 273.15;
        const T0 = 298.15;
        return Math.max(10, 10000 * Math.exp(3950 * (1 / T - 1 / T0)));
      }
      case "lamp":
      case "motor":
      case "buzzer":
        return Math.max(1, Number.isFinite(val) ? val : 100);
      case "switch":
      case "pushbutton":
        return c.extra?.closed ? SWITCH_CLOSED_R : SWITCH_OPEN_R;
      case "fuse":
        return c.blown ? SWITCH_OPEN_R : 0.05;
      case "ammeter":
      case "wattmeter":
        return AMMETER_R;
      case "voltmeter":
      case "ohmmeter":
      case "scope":
        return VOLTMETER_R;
      default:
        return 1e9;
    }
  }

  /**
   * Solve dense linear system A·x = b via Gaussian elimination with partial pivoting.
   */
  function solveLinear(A, b) {
    const n = b.length;
    if (n === 0) return [];
    const M = A.map((row, i) => [...row, b[i]]);

    for (let col = 0; col < n; col++) {
      let pivotRow = col;
      let maxAbs = Math.abs(M[col][col]);
      for (let r = col + 1; r < n; r++) {
        const v = Math.abs(M[r][col]);
        if (v > maxAbs) { maxAbs = v; pivotRow = r; }
      }
      if (maxAbs < 1e-18) {
        M[col][col] = 1e-18;
      } else if (pivotRow !== col) {
        const tmp = M[col];
        M[col] = M[pivotRow];
        M[pivotRow] = tmp;
      }
      const pivot = M[col][col];
      for (let r = col + 1; r < n; r++) {
        const f = M[r][col] / pivot;
        if (f === 0) continue;
        for (let c = col; c <= n; c++) {
          M[r][c] -= f * M[col][c];
        }
      }
    }

    const x = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      let sum = M[i][n];
      for (let j = i + 1; j < n; j++) sum -= M[i][j] * x[j];
      x[i] = Math.abs(M[i][i]) < 1e-18 ? 0 : sum / M[i][i];
      if (!Number.isFinite(x[i])) x[i] = 0;
    }
    return x;
  }

  /**
   * Propagate digital logic gates across node names (0 = LOW, 1 = HIGH).
   */
  function solveLogic(components) {
    const nodeLogic = {};
    const out = {};
    const hasLogic = components.some((c) => ["logic_in", "logic_out", "and", "or", "not", "nand", "nor", "xor"].includes(c.type));
    if (!hasLogic) return { nodeLogic, compLogic: out };

    for (const c of components) {
      if (c.type === "logic_in") {
        const bit = c.extra?.closed ? 1 : 0;
        if (c.nodes && c.nodes[0]) nodeLogic[c.nodes[0]] = bit;
        out[c.id] = { bit };
      }
    }

    for (let pass = 0; pass < 8; pass++) {
      for (const c of components) {
        if (c.type === "not" && c.nodes && c.nodes.length >= 2) {
          const a = nodeLogic[c.nodes[0]] ? 1 : 0;
          const y = a ? 0 : 1;
          nodeLogic[c.nodes[1]] = y;
          out[c.id] = { a, y, bit: y };
        } else if (["and", "or", "nand", "nor", "xor"].includes(c.type) && c.nodes && c.nodes.length >= 3) {
          const a = nodeLogic[c.nodes[0]] ? 1 : 0;
          const b = nodeLogic[c.nodes[1]] ? 1 : 0;
          let y = 0;
          if (c.type === "and") y = a & b;
          else if (c.type === "or") y = a | b;
          else if (c.type === "nand") y = (a & b) ? 0 : 1;
          else if (c.type === "nor") y = (a | b) ? 0 : 1;
          else if (c.type === "xor") y = a ^ b;
          nodeLogic[c.nodes[2]] = y;
          out[c.id] = { a, b, y, bit: y };
        } else if (c.type === "logic_out" && c.nodes && c.nodes[0]) {
          const bit = nodeLogic[c.nodes[0]] ? 1 : 0;
          out[c.id] = { bit };
        }
      }
    }
    return { nodeLogic, compLogic: out };
  }

  /**
   * Solve a circuit frame using Modified Nodal Analysis (MNA).
   *
   * @param {Array} components - [{ id, type, value, nodes: [n1, n2], extra?, blown? }]
   * @param {Object} opts - { time: 0, dt: 0, prevState: null, groundNode: "GND" }
   * @returns {Object} { ok, error, nodeVoltages, compResults, state, logic, warnings }
   */
  function solveCircuit(components, opts = {}) {
    const time = Number(opts.time) || 0;
    const dt = Number(opts.dt) || 0;
    const prev = opts.prevState || { capV: {}, indI: {} };
    const warnings = [];

    // 1. Digital logic pass (runs seamlessly alongside or independently of analog)
    const logic = solveLogic(components);

    // 2. Collect analog components & nodes
    const analogTypes = new Set([
      "vdc", "vac", "funcgen", "solar", "idc",
      "resistor", "pot", "ldr", "thermistor", "lamp", "motor", "buzzer",
      "switch", "pushbutton", "fuse",
      "capacitor", "ecap", "inductor",
      "diode", "schottky", "zener", "led_red", "led_green", "led_blue", "led_yellow",
      "voltmeter", "ammeter", "ohmmeter", "wattmeter", "scope"
    ]);
    const analog = components.filter((c) => analogTypes.has(c.type) && Array.isArray(c.nodes) && c.nodes.length >= 2);
    const hasGndComponent = components.some((c) => c.type === "gnd" && c.nodes && c.nodes[0]);
    const gndCandidates = components.filter((c) => c.type === "gnd" && c.nodes && c.nodes[0]).map((c) => c.nodes[0]);

    // If pure logic circuit, return cleanly
    if (analog.length === 0) {
      const nv = {};
      Object.entries(logic.nodeLogic).forEach(([k, bit]) => { nv[k] = bit ? 5.0 : 0.0; });
      return { ok: true, nodeVoltages: nv, compResults: {}, state: { capV: {}, indI: {} }, logic, warnings };
    }

    // Determine ground node
    let gndNode = opts.groundNode || gndCandidates[0] || null;
    const nodeSet = new Set();
    analog.forEach((c) => {
      nodeSet.add(c.nodes[0]);
      nodeSet.add(c.nodes[1]);
    });
    if (!gndNode || !nodeSet.has(gndNode)) {
      // Fallback: pick negative pin of first voltage source, or first node
      const firstSrc = analog.find((c) => ["vdc", "vac", "funcgen", "solar"].includes(c.type));
      gndNode = firstSrc ? firstSrc.nodes[1] : [...nodeSet][0];
      if (!hasGndComponent) warnings.push("No GND symbol placed — auto-referenced to " + gndNode + ".");
    }

    const nonGndNodes = [...nodeSet].filter((n) => n !== gndNode);
    const nodeIndex = {};
    nonGndNodes.forEach((n, i) => { nodeIndex[n] = i; });
    const N = nonGndNodes.length;

    // Identify voltage sources (MNA extra rows)
    const vSources = analog.filter((c) => ["vdc", "vac", "funcgen", "solar"].includes(c.type));
    const M = vSources.length;
    const size = N + M;

    // Identify nonlinear diodes/LEDs/Zeners
    const isDiodeLike = (t) => ["diode", "schottky", "zener", "led_red", "led_green", "led_blue", "led_yellow"].includes(t);
    const diodes = analog.filter((c) => isDiodeLike(c.type));
    const hasNonlinear = diodes.length > 0;

    // Diode piecewise-linear / conductive state guess (clean, ultra-stable convergence!)
    const diodeOn = {};
    const zenerOn = {};
    diodes.forEach((d) => { diodeOn[d.id] = false; zenerOn[d.id] = false; });

    function sourceVoltage(s) {
      if (s.type === "vac" || s.type === "funcgen") {
        const vrms = Number(s.value) || 0;
        const freq = Number(s.extra?.freq) || (s.type === "funcgen" ? 1000 : 50);
        // For visual simulation of 50/60 Hz waveforms use instant value at `time`
        return vrms * Math.SQRT2 * Math.sin(2 * Math.PI * freq * time);
      }
      return Number(s.value) || 0;
    }

    let x = new Array(size).fill(0);
    const maxIter = hasNonlinear ? 12 : 1;
    const nextCapV = {};
    const nextIndI = {};

    for (let iter = 0; iter < maxIter; iter++) {
      const A = Array.from({ length: size }, () => new Array(size).fill(0));
      const b = new Array(size).fill(0);

      // Tiny shunt conductance for numerical stability on floating nodes
      for (let i = 0; i < N; i++) A[i][i] += GMIN;

      const stampG = (n1, n2, g) => {
        const i = nodeIndex[n1];
        const j = nodeIndex[n2];
        if (i !== undefined) A[i][i] += g;
        if (j !== undefined) A[j][j] += g;
        if (i !== undefined && j !== undefined) {
          A[i][j] -= g;
          A[j][i] -= g;
        }
      };

      const stampI = (n1, n2, currentFromN1ToN2) => {
        const i = nodeIndex[n1];
        const j = nodeIndex[n2];
        if (i !== undefined) b[i] -= currentFromN1ToN2;
        if (j !== undefined) b[j] += currentFromN1ToN2;
      };

      // Stamp passive, switch, fuse, meter, capacitor, inductor, diode models
      for (const c of analog) {
        const [n1, n2] = c.nodes;
        if (["vdc", "vac", "funcgen", "solar"].includes(c.type)) continue;

        if (c.type === "idc") {
          stampI(n1, n2, Number(c.value) || 0);
        } else if (c.type === "capacitor" || c.type === "ecap") {
          const C = Math.max(1e-12, (Number(c.value) || 10) * 1e-6);
          if (dt > 0) {
            // Backward Euler companion: G = C/dt, Ieq = G * V_prev
            const g = C / dt;
            const vPrev = Number(prev.capV[c.id]) || 0;
            stampG(n1, n2, g);
            stampI(n2, n1, g * vPrev);
          } else {
            // DC steady state: open circuit
            stampG(n1, n2, 1e-10);
          }
        } else if (c.type === "inductor") {
          const L = Math.max(1e-9, (Number(c.value) || 100) * 1e-3);
          if (dt > 0) {
            // Backward Euler companion: G = dt/L, Ieq = I_prev
            const g = dt / L;
            const iPrev = Number(prev.indI[c.id]) || 0;
            stampG(n1, n2, g);
            stampI(n1, n2, iPrev);
          } else {
            // DC steady state: tiny coil resistance
            stampG(n1, n2, 1 / 0.25);
          }
        } else if (isDiodeLike(c.type)) {
          const vf = Number(c.value) || (c.type === "schottky" ? 0.3 : c.type === "led_red" ? 1.9 : c.type === "led_green" ? 2.1 : c.type === "led_blue" ? 3.0 : c.type === "led_yellow" ? 2.0 : 0.7);
          const ron = c.type.startsWith("led") ? 12 : 4;
          if (c.type === "zener" && zenerOn[c.id]) {
            const vz = Math.max(1.8, Number(c.value) || 5.1);
            // Conducting reverse breakdown: V(n2) - V(n1) ≈ vz => model as voltage clamp with r_z
            const rz = 5;
            const g = 1 / rz;
            stampG(n1, n2, g);
            stampI(n1, n2, g * vz);
          } else if (diodeOn[c.id]) {
            const g = 1 / ron;
            stampG(n1, n2, g);
            stampI(n2, n1, g * vf);
          } else {
            stampG(n1, n2, 1e-9);
          }
        } else {
          const r = effectiveResistance(c);
          stampG(n1, n2, 1 / Math.max(1e-4, r));
        }
      }

      // Stamp voltage sources
      vSources.forEach((s, idx) => {
        const row = N + idx;
        const [np, nn] = s.nodes;
        const ip = nodeIndex[np];
        const inn = nodeIndex[nn];
        if (ip !== undefined) { A[ip][row] += 1; A[row][ip] += 1; }
        if (inn !== undefined) { A[inn][row] -= 1; A[row][inn] -= 1; }
        b[row] = sourceVoltage(s);
      });

      x = solveLinear(A, b);

      // Update diode/zener conducting states
      if (hasNonlinear) {
        let changed = false;
        const getV = (n) => (n === gndNode ? 0 : (x[nodeIndex[n]] || 0));
        for (const d of diodes) {
          const v1 = getV(d.nodes[0]);
          const v2 = getV(d.nodes[1]);
          const vd = v1 - v2;
          const vf = d.type === "zener" ? 0.7 : (Number(d.value) || 0.7);
          const ron = d.type.startsWith("led") ? 12 : 4;

          if (d.type === "zener") {
            const vz = Math.max(1.8, Number(d.value) || 5.1);
            const nextF = diodeOn[d.id] ? ((vd - vf) / ron > -1e-6) : (vd > vf + 1e-3);
            const nextZ = zenerOn[d.id] ? ((-vd - vz) / 5 > -1e-6) : (-vd > vz + 1e-3);
            if (nextF !== diodeOn[d.id] || nextZ !== zenerOn[d.id]) {
              diodeOn[d.id] = nextF && !nextZ;
              zenerOn[d.id] = nextZ;
              changed = true;
            }
          } else {
            const nextF = diodeOn[d.id] ? ((vd - vf) / ron > -1e-6) : (vd > vf + 1e-3);
            if (nextF !== diodeOn[d.id]) {
              diodeOn[d.id] = nextF;
              changed = true;
            }
          }
        }
        if (!changed) break;
      }
    }

    // Build node voltages
    const nodeVoltages = { [gndNode]: 0 };
    nonGndNodes.forEach((n, i) => { nodeVoltages[n] = x[i]; });
    const vOf = (n) => nodeVoltages[n] ?? 0;

    // Compute per-component branch voltage, current, and power
    const compResults = {};
    vSources.forEach((s, idx) => {
      const v = vOf(s.nodes[0]) - vOf(s.nodes[1]);
      // Current leaving positive terminal (x[N+idx] is current into +, so flip for delivered)
      const i = -x[N + idx];
      if (Math.abs(i) > 25) warnings.push(`High current (${i.toFixed(1)} A) on ${s.id} — check for short circuit!`);
      compResults[s.id] = { v, i, p: v * i };
    });

    for (const c of analog) {
      if (compResults[c.id]) continue;
      const v = vOf(c.nodes[0]) - vOf(c.nodes[1]);
      let i = 0;

      if (c.type === "idc") {
        i = Number(c.value) || 0;
      } else if (c.type === "capacitor" || c.type === "ecap") {
        const C = Math.max(1e-12, (Number(c.value) || 10) * 1e-6);
        const vPrev = Number(prev.capV[c.id]) || 0;
        i = dt > 0 ? C * (v - vPrev) / dt : 0;
        nextCapV[c.id] = v;
      } else if (c.type === "inductor") {
        const L = Math.max(1e-9, (Number(c.value) || 100) * 1e-3);
        const iPrev = Number(prev.indI[c.id]) || 0;
        i = dt > 0 ? iPrev + (dt / L) * v : v / 0.25;
        nextIndI[c.id] = i;
      } else if (isDiodeLike(c.type)) {
        const vf = c.type === "zener" ? 0.7 : (Number(c.value) || 0.7);
        const ron = c.type.startsWith("led") ? 12 : 4;
        if (c.type === "zener" && zenerOn[c.id]) {
          const vz = Math.max(1.8, Number(c.value) || 5.1);
          i = (v + vz) / 5;
        } else if (diodeOn[c.id]) {
          i = (v - vf) / ron;
        } else {
          i = v * 1e-9;
        }
      } else {
        const r = effectiveResistance(c);
        i = v / Math.max(1e-4, r);
      }

      const p = v * i;
      const extraOut = {};
      if (c.type === "fuse" && !c.blown && Math.abs(i) > (Number(c.value) || 0.5)) {
        extraOut.overcurrent = true;
        warnings.push(`Fuse ${c.id} blown (${Math.abs(i).toFixed(2)} A > ${c.value} A)!`);
      }
      if (c.type.startsWith("led")) {
        extraOut.brightness = Math.max(0, Math.min(1, i / 0.018));
      }
      if (c.type === "lamp" || c.type === "motor") {
        extraOut.brightness = Math.max(0, Math.min(1, Math.abs(p) / 0.8));
      }
      compResults[c.id] = { v, i, p, ...extraOut };
    }

    return {
      ok: true,
      nodeVoltages,
      compResults,
      state: { capV: nextCapV, indI: nextIndI },
      logic,
      warnings
    };
  }

  /**
   * Closed-form Series RLC AC impedance & resonance calculator.
   */
  function analyzeSeriesRLC(R, LmH, CuF, Vrms, freqHz) {
    const L = Math.max(1e-9, LmH * 1e-3);
    const C = Math.max(1e-12, CuF * 1e-6);
    const w = 2 * Math.PI * Math.max(0.1, freqHz);
    const XL = w * L;
    const XC = 1 / (w * C);
    const X = XL - XC;
    const Z = Math.sqrt(R * R + X * X);
    const phiDeg = Math.atan2(X, R) * (180 / Math.PI);
    const Irms = Vrms / Math.max(1e-9, Z);
    const f0 = 1 / (2 * Math.PI * Math.sqrt(L * C));
    const Q = (1 / Math.max(1e-9, R)) * Math.sqrt(L / C);
    const pf = Math.cos((phiDeg * Math.PI) / 180);
    return { R, XL, XC, Z, phiDeg, Irms, f0, Q, pf, Vr: Irms * R, Vl: Irms * XL, Vc: Irms * XC, P: Vrms * Irms * pf };
  }

  const exported = { solveCircuit, solveLogic, effectiveResistance, analyzeSeriesRLC };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  if (root) {
    root.EEELab = root.EEELab || {};
    root.EEELab.solver = exported;
  }
})(typeof window !== "undefined" ? window : globalThis);
