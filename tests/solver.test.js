/* =====================================================================
   Automated Physics & Experiment Verification Suite (Node built-in test)
   Run with: npm test   OR   node --test tests/solver.test.js
   ===================================================================== */
const test = require("node:test");
const assert = require("node:assert/strict");

const solver = require("../js/solver.js");
const { COMPONENTS, COMPONENT_MAP } = require("../js/components-db.js");
const { EXPERIMENTS, EXP_MAP } = require("../js/experiments-db.js");

function getLocalPinCount(type) {
  if (type === "gnd" || type === "logic_in" || type === "logic_out") return 1;
  if (["and", "or", "nand", "nor", "xor"].includes(type)) return 3;
  return 2;
}

// Mirror of circuit-lab.js Union-Find netlist builder for exact end-to-end verification
function netlistFromExperiment(exp) {
  const { components, wires } = exp.schematic;
  const parent = {};
  const key = (id, pin) => `${id}:${pin}`;
  const find = (k) => {
    if (!(k in parent)) parent[k] = k;
    while (parent[k] !== k) { parent[k] = parent[parent[k]]; k = parent[k]; }
    return k;
  };
  const union = (a, b) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  components.forEach((c) => {
    for (let i = 0; i < getLocalPinCount(c.type); i++) find(key(c.id, i));
  });
  wires.forEach(([a, ap, b, bp]) => union(key(a, ap), key(b, bp)));

  const rootToNode = {};
  let idx = 1;
  components.forEach((c) => {
    if (c.type === "gnd") rootToNode[find(key(c.id, 0))] = "GND";
  });

  return components.map((c) => {
    const nodes = [];
    for (let i = 0; i < getLocalPinCount(c.type); i++) {
      const r = find(key(c.id, i));
      if (!rootToNode[r]) rootToNode[r] = `N${idx++}`;
      nodes.push(rootToNode[r]);
    }
    return { id: c.id, type: c.type, value: c.value, extra: c.extra || {}, blown: Boolean(c.blown), nodes };
  });
}

function approx(actual, expected, tol, msg) {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${msg}: expected ${expected} ± ${tol}, got ${actual}`
  );
}

test("Components DB contains 48 unique components with valid metadata", () => {
  assert.equal(COMPONENTS.length, 48, "Expected 48 components");
  const ids = new Set(COMPONENTS.map((c) => c.id));
  assert.equal(ids.size, 48, "Component IDs must be unique");
  for (const c of COMPONENTS) {
    assert.ok(c.name && c.formula && c.use && c.safety, `Incomplete component ${c.id}`);
    assert.ok(Array.isArray(c.pins) && c.pins.length >= 1, `Missing pins on ${c.id}`);
  }
});

test("All 22 experiments have unique IDs and valid component/wire references", () => {
  assert.equal(EXPERIMENTS.length, 22);
  const seen = new Set();
  for (const exp of EXPERIMENTS) {
    assert.ok(!seen.has(exp.id), `Duplicate experiment id ${exp.id}`);
    seen.add(exp.id);
    if (exp.linkToBdv) continue;
    assert.ok(exp.schematic && exp.schematic.components.length >= 2, `Empty schematic in ${exp.id}`);
    const compMap = new Map(exp.schematic.components.map((c) => [c.id, c]));
    for (const c of exp.schematic.components) {
      assert.ok(COMPONENT_MAP[c.type], `Unknown component type ${c.type} in ${exp.id}`);
    }
    for (const [a, ap, b, bp] of exp.schematic.wires) {
      assert.ok(compMap.has(a), `Wire references missing component ${a} in ${exp.id}`);
      assert.ok(compMap.has(b), `Wire references missing component ${b} in ${exp.id}`);
      assert.ok(ap < getLocalPinCount(compMap.get(a).type), `Invalid pin ${ap} on ${a} in ${exp.id}`);
      assert.ok(bp < getLocalPinCount(compMap.get(b).type), `Invalid pin ${bp} on ${b} in ${exp.id}`);
    }
  }
});

test("Exp 01 — Ohm's Law (12 V / 100 Ω = 120 mA)", () => {
  const res = solver.solveCircuit(netlistFromExperiment(EXP_MAP.exp01_ohms_law));
  approx(res.compResults.A1.i, 0.12, 0.001, "Ammeter current");
  approx(res.compResults.VM1.v, 12.0, 0.02, "Voltmeter reading");
  approx(res.compResults.R1.p, 1.44, 0.01, "Resistor power");
});

test("Exp 02 — Series KVL (12 V, 100 Ω + 200 Ω → 40 mA, 4 V + 8 V)", () => {
  const res = solver.solveCircuit(netlistFromExperiment(EXP_MAP.exp02_series_kvl));
  approx(res.compResults.A1.i, 0.04, 0.001, "Series current");
  approx(res.compResults.R1.v, 4.0, 0.02, "V1");
  approx(res.compResults.R2.v, 8.0, 0.02, "V2");
  approx(res.compResults.R1.v + res.compResults.R2.v, 12.0, 0.02, "KVL sum");
});

test("Exp 03 — Parallel KCL (12 V across 200 Ω || 400 Ω → 60 mA + 30 mA = 90 mA)", () => {
  const res = solver.solveCircuit(netlistFromExperiment(EXP_MAP.exp03_parallel_kcl));
  approx(res.compResults.A1.i, 0.06, 0.001, "I1");
  approx(res.compResults.A2.i, 0.03, 0.001, "I2");
  approx(res.compResults.A0.i, 0.09, 0.001, "I_total");
});

test("Exp 04 — Voltage Divider (10 V, 1k + 1k → 5.00 V)", () => {
  const res = solver.solveCircuit(netlistFromExperiment(EXP_MAP.exp04_voltage_divider));
  approx(res.compResults.VM1.v, 5.0, 0.01, "V_out midpoint");
});

test("Exp 05 — Wheatstone Bridge balanced (ΔV = 0 V) and unbalanced", () => {
  const bal = solver.solveCircuit(netlistFromExperiment(EXP_MAP.exp05_wheatstone_bridge));
  approx(bal.compResults.VM1.v, 0.0, 0.001, "Balanced bridge ΔV");

  const comps = netlistFromExperiment(EXP_MAP.exp05_wheatstone_bridge);
  comps.find((c) => c.id === "R4").value = 1500;
  const unbal = solver.solveCircuit(comps);
  approx(unbal.compResults.VM1.v, -1.0, 0.01, "Unbalanced bridge ΔV (R4=1500)");
});

test("Exp 06 — Thevenin Theorem (Vth=6 V, Rth=50 Ω, RL=100 Ω → IL=40 mA)", () => {
  const res = solver.solveCircuit(netlistFromExperiment(EXP_MAP.exp06_thevenin));
  approx(res.compResults.A1.i, 0.04, 0.001, "Load current IL");
  approx(res.compResults.RL.v, 4.0, 0.01, "Load voltage VL");
});

test("Exp 07 — Maximum Power Transfer peaks at RL = Rs = 100 Ω", () => {
  const atMatch = solver.solveCircuit(netlistFromExperiment(EXP_MAP.exp07_max_power));
  approx(atMatch.compResults.RL.p, 0.36, 0.002, "P_max at 100 Ω");

  const low = netlistFromExperiment(EXP_MAP.exp07_max_power);
  low.find((c) => c.id === "RL").value = 50;
  const pLow = solver.solveCircuit(low).compResults.RL.p;

  const high = netlistFromExperiment(EXP_MAP.exp07_max_power);
  high.find((c) => c.id === "RL").value = 200;
  const pHigh = solver.solveCircuit(high).compResults.RL.p;

  assert.ok(atMatch.compResults.RL.p > pLow && atMatch.compResults.RL.p > pHigh, "P_max must strictly exceed mismatched loads");
});

test("Exp 08 — Superposition Theorem (V1=12 V, V2=6 V → Vmid=6 V, I_R3=60 mA)", () => {
  const both = solver.solveCircuit(netlistFromExperiment(EXP_MAP.exp08_superposition));
  approx(both.compResults.R3.v, 6.0, 0.01, "Combined Vmid");

  const only1 = netlistFromExperiment(EXP_MAP.exp08_superposition);
  only1.find((c) => c.id === "V2").value = 0;
  const v1Alone = solver.solveCircuit(only1).compResults.R3.v;

  const only2 = netlistFromExperiment(EXP_MAP.exp08_superposition);
  only2.find((c) => c.id === "V1").value = 0;
  const v2Alone = solver.solveCircuit(only2).compResults.R3.v;

  approx(v1Alone + v2Alone, both.compResults.R3.v, 0.001, "Superposition algebraic sum");
});

test("Exp 09 & 10 — LEDs conduct in safe ~13–16 mA range and glow brightly", () => {
  const led = solver.solveCircuit(netlistFromExperiment(EXP_MAP.exp09_led_limiter));
  approx(led.compResults.A1.i, 0.01336, 0.0015, "Red LED current");
  assert.ok(led.compResults.D1.brightness > 0.65, "Red LED should glow brightly");

  const multi = solver.solveCircuit(netlistFromExperiment(EXP_MAP.exp10_multi_led));
  assert.ok(multi.compResults.D1.i > 0.01 && multi.compResults.D2.i > 0.01 && multi.compResults.D3.i > 0.01, "All 3 LEDs must conduct at 9 V");
});

test("Exp 11 — PN Diode forward conducts (~0.74 V) and reverse blocks", () => {
  const fwd = solver.solveCircuit(netlistFromExperiment(EXP_MAP.exp11_diode_bias));
  approx(fwd.compResults.VM1.v, 0.74, 0.05, "Forward diode drop");
  assert.ok(fwd.compResults.A1.i > 0.008, "Forward current should flow");

  const revComps = netlistFromExperiment(EXP_MAP.exp11_diode_bias);
  const d = revComps.find((c) => c.id === "D1");
  d.nodes = [d.nodes[1], d.nodes[0]]; // Flip anode/cathode
  const rev = solver.solveCircuit(revComps);
  assert.ok(Math.abs(rev.compResults.A1.i) < 1e-6, "Reverse bias current must be ~0");
});

test("Exp 12 — Zener diode clamps output steadily near 5.1 V", () => {
  const res12 = solver.solveCircuit(netlistFromExperiment(EXP_MAP.exp12_zener_regulator));
  approx(res12.compResults.VM1.v, 5.18, 0.15, "Regulated Vout at 12 V input");

  const comps18 = netlistFromExperiment(EXP_MAP.exp12_zener_regulator);
  comps18.find((c) => c.id === "V1").value = 18;
  const res18 = solver.solveCircuit(comps18);
  approx(res18.compResults.VM1.v, 5.26, 0.2, "Regulated Vout at 18 V input");
});

test("Exp 13 — Half-wave rectifier passes positive peak & blocks negative half-cycle", () => {
  const comps = netlistFromExperiment(EXP_MAP.exp13_half_wave_rectifier);
  const pos = solver.solveCircuit(comps, { time: 0.005 }); // 90 deg @ 50 Hz = +16.97 V
  const neg = solver.solveCircuit(comps, { time: 0.015 }); // 270 deg @ 50 Hz = -16.97 V
  assert.ok(pos.compResults.RL.v > 15.0, `Expected positive half-wave > 15 V, got ${pos.compResults.RL.v}`);
  assert.ok(Math.abs(neg.compResults.RL.v) < 0.01, `Expected negative half-wave blocked, got ${neg.compResults.RL.v}`);
});

test("Exp 14 — RC transient charges exponentially (63.2% at t = 1τ = 1.0 s)", () => {
  const comps = netlistFromExperiment(EXP_MAP.exp14_rc_transient);
  let state = null;
  let lastV = 0;
  const dt = 0.01;
  for (let step = 0; step < 100; step++) {
    const res = solver.solveCircuit(comps, { time: step * dt, dt, prevState: state });
    state = res.state;
    lastV = res.compResults.C1.v;
  }
  approx(lastV, 6.32, 0.12, "Capacitor voltage at 1τ");
});

test("Exp 16 — Series RLC Resonance math exact at f₀ = 159.15 Hz", () => {
  const a = solver.analyzeSeriesRLC(50, 100, 10, 12, 159.1549);
  approx(a.f0, 159.15, 0.2, "Resonance f0");
  approx(a.Z, 50.0, 0.5, "Impedance at resonance = R");
  approx(a.pf, 1.0, 0.01, "Power factor = 1 at resonance");
});

test("Exp 19 — Fuse detects overcurrent when load drops to 10 Ω", () => {
  const safe = solver.solveCircuit(netlistFromExperiment(EXP_MAP.exp19_fuse_protection));
  assert.ok(!safe.compResults.F1.overcurrent, "Fuse must hold at 100 Ω (120 mA)");

  const fault = netlistFromExperiment(EXP_MAP.exp19_fuse_protection);
  fault.find((c) => c.id === "L1").value = 10;
  const blown = solver.solveCircuit(fault);
  assert.ok(blown.compResults.F1.overcurrent, "Fuse must trip at 10 Ω (1.2 A > 0.5 A)");
});

test("Exp 15 — RL Transient current grows toward steady-state V/R (~1 A)", () => {
  const comps = netlistFromExperiment(EXP_MAP.exp15_rl_transient);
  let state = null;
  let lastI = 0;
  const dt = 0.005;
  for (let s = 0; s < 100; s++) {
    const r = solver.solveCircuit(comps, { dt, prevState: state });
    state = r.state;
    lastI = r.compResults.A1.i;
  }
  approx(lastI, 0.99, 0.03, "RL current at 5τ = 0.5 s");
});

test("Exp 17 — LDR voltage divider shifts cleanly from dark to bright", () => {
  const dark = netlistFromExperiment(EXP_MAP.exp17_ldr_sensor);
  dark.find((c) => c.id === "LDR1").value = 50;
  const vDark = solver.solveCircuit(dark).compResults.VM1.v;

  const bright = netlistFromExperiment(EXP_MAP.exp17_ldr_sensor);
  bright.find((c) => c.id === "LDR1").value = 2000;
  const vBright = solver.solveCircuit(bright).compResults.VM1.v;

  assert.ok(vDark > 4.5, `Expected dark Vout > 4.5 V, got ${vDark}`);
  assert.ok(vBright < 1.0, `Expected bright Vout < 1.0 V, got ${vBright}`);
});

test("Exp 18 — NTC Thermistor divider reads 2.50 V at 25 °C and drops at 80 °C", () => {
  const t25 = netlistFromExperiment(EXP_MAP.exp18_thermistor);
  approx(solver.solveCircuit(t25).compResults.VM1.v, 2.50, 0.02, "Vout at 25 °C");

  const t80 = netlistFromExperiment(EXP_MAP.exp18_thermistor);
  t80.find((c) => c.id === "TH1").value = 80;
  const v80 = solver.solveCircuit(t80).compResults.VM1.v;
  assert.ok(v80 < 0.8, `Expected Vout < 0.8 V at 80 °C, got ${v80}`);
});

test("Exp 21 — Switch, Lamp & DC Motor control circuit currents sum accurately", () => {
  const res = solver.solveCircuit(netlistFromExperiment(EXP_MAP.exp21_motor_lamp));
  approx(res.compResults.L1.i, 0.12, 0.002, "Lamp current");
  approx(res.compResults.M1.i, 0.30, 0.004, "Motor current");
  approx(res.compResults.A1.i, 0.42, 0.005, "Total current");
});

test("Exp 20 — Digital Logic Gates verify all 4 truth-table rows", () => {
  const cases = [
    [0, 0, 0, 0, 0],
    [0, 1, 0, 1, 1],
    [1, 0, 0, 1, 1],
    [1, 1, 1, 1, 0]
  ];
  for (const [a, b, expAnd, expOr, expXor] of cases) {
    const comps = netlistFromExperiment(EXP_MAP.exp20_logic_gates);
    comps.find((c) => c.id === "IN_A").extra = { closed: Boolean(a) };
    comps.find((c) => c.id === "IN_B").extra = { closed: Boolean(b) };
    const res = solver.solveCircuit(comps);
    assert.equal(res.logic.compLogic.Q_AND.bit, expAnd, `AND(${a},${b})`);
    assert.equal(res.logic.compLogic.Q_OR.bit, expOr, `OR(${a},${b})`);
    assert.equal(res.logic.compLogic.Q_XOR.bit, expXor, `XOR(${a},${b})`);
  }
});
