/* =====================================================================
   Heavy Systems & Edge-Case Stress Test Suite
   Verifies MNA stability, BDV physics, Weibull math, and all 6 logic gates
   ===================================================================== */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const solver = require("../js/solver.js");
const { COMPONENTS, COMPONENT_MAP, formatSI, resistorColorBands } = require("../js/components-db.js");
const { EXPERIMENTS } = require("../js/experiments-db.js");

function getPinCount(t) {
  if (t === "gnd" || t === "logic_in" || t === "logic_out") return 1;
  if (["and", "or", "nand", "nor", "xor"].includes(t)) return 3;
  return 2;
}

function buildNetlist(exp) {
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
    for (let i = 0; i < getPinCount(c.type); i++) find(key(c.id, i));
  });
  wires.forEach(([a, ap, b, bp]) => union(key(a, ap), key(b, bp)));
  const map = {};
  let idx = 1;
  components.forEach((c) => {
    if (c.type === "gnd") map[find(key(c.id, 0))] = "GND";
  });
  return components.map((c) => ({
    id: c.id,
    type: c.type,
    value: c.value,
    extra: c.extra || {},
    blown: Boolean(c.blown),
    nodes: Array.from({ length: getPinCount(c.type) }, (_, i) => {
      const r = find(key(c.id, i));
      return map[r] || (map[r] = `N${idx++}`);
    })
  }));
}

function assertAllFinite(res, label) {
  assert.ok(res && res.ok, `${label}: solver returned not ok`);
  for (const [k, v] of Object.entries(res.nodeVoltages || {})) {
    assert.ok(Number.isFinite(v), `${label}: node ${k} voltage is non-finite (${v})`);
  }
  for (const [k, cr] of Object.entries(res.compResults || {})) {
    assert.ok(Number.isFinite(cr.v), `${label}: ${k}.v non-finite (${cr.v})`);
    assert.ok(Number.isFinite(cr.i), `${label}: ${k}.i non-finite (${cr.i})`);
    assert.ok(Number.isFinite(cr.p), `${label}: ${k}.p non-finite (${cr.p})`);
  }
}

test("Stress: Every single one of the 21 live experiments solves cleanly over 250 steps with zero NaN/Infinity", () => {
  for (const exp of EXPERIMENTS) {
    if (exp.linkToBdv) continue;
    const nl = buildNetlist(exp);
    let st = null;
    for (let step = 0; step < 250; step++) {
      const r = solver.solveCircuit(nl, { time: step * 0.002, dt: 0.002, prevState: st });
      assertAllFinite(r, `${exp.id} step ${step}`);
      st = r.state;
    }
  }
});

test("Stress: Degenerate edge-case circuits never crash or emit NaN", () => {
  // Empty circuit
  assertAllFinite(solver.solveCircuit([]), "Empty circuit");
  // Single floating resistor
  assertAllFinite(solver.solveCircuit([{ id: "R1", type: "resistor", value: 100, nodes: ["N1", "N2"] }]), "Floating resistor");
  // Missing GND symbol
  assertAllFinite(solver.solveCircuit([
    { id: "V1", type: "vdc", value: 9, nodes: ["A", "B"] },
    { id: "R1", type: "resistor", value: 300, nodes: ["A", "B"] }
  ]), "No GND");
  // Open switch circuit
  const openSw = solver.solveCircuit([
    { id: "V1", type: "vdc", value: 12, nodes: ["N1", "GND"] },
    { id: "S1", type: "switch", value: 0, extra: { closed: false }, nodes: ["N1", "N2"] },
    { id: "R1", type: "resistor", value: 100, nodes: ["N2", "GND"] }
  ]);
  assertAllFinite(openSw, "Open switch");
  assert.ok(Math.abs(openSw.compResults.R1.i) < 1e-6, "Open switch current must be near 0");
  // Blown fuse circuit
  const blownFuse = solver.solveCircuit([
    { id: "V1", type: "vdc", value: 12, nodes: ["N1", "GND"] },
    { id: "F1", type: "fuse", value: 0.5, blown: true, nodes: ["N1", "N2"] },
    { id: "R1", type: "resistor", value: 10, nodes: ["N2", "GND"] }
  ]);
  assertAllFinite(blownFuse, "Blown fuse");
  assert.ok(Math.abs(blownFuse.compResults.R1.i) < 1e-6, "Blown fuse current must be near 0");
  // Zero-ohm short (voltage source directly across tiny wire)
  const shorted = solver.solveCircuit([
    { id: "V1", type: "vdc", value: 12, nodes: ["N1", "GND"] },
    { id: "A1", type: "ammeter", value: 0, nodes: ["N1", "GND"] }
  ]);
  assertAllFinite(shorted, "Shorted ammeter");
  assert.ok(shorted.warnings.length > 0, "Should emit short-circuit high-current warning");
});

test("Stress: All 6 digital logic gates satisfy full truth tables", () => {
  const ops = {
    and: (a, b) => a & b,
    or: (a, b) => a | b,
    nand: (a, b) => (a & b) ? 0 : 1,
    nor: (a, b) => (a | b) ? 0 : 1,
    xor: (a, b) => a ^ b
  };
  for (const [gate, fn] of Object.entries(ops)) {
    for (const a of [0, 1]) {
      for (const b of [0, 1]) {
        const res = solver.solveCircuit([
          { id: "IA", type: "logic_in", extra: { closed: Boolean(a) }, nodes: ["A"] },
          { id: "IB", type: "logic_in", extra: { closed: Boolean(b) }, nodes: ["B"] },
          { id: "G", type: gate, nodes: ["A", "B", "Y"] },
          { id: "Q", type: "logic_out", nodes: ["Y"] }
        ]);
        assert.equal(res.logic.compLogic.Q.bit, fn(a, b), `${gate.toUpperCase()}(${a},${b})`);
      }
    }
  }
  for (const a of [0, 1]) {
    const res = solver.solveCircuit([
      { id: "IA", type: "logic_in", extra: { closed: Boolean(a) }, nodes: ["A"] },
      { id: "G", type: "not", nodes: ["A", "Y"] },
      { id: "Q", type: "logic_out", nodes: ["Y"] }
    ]);
    assert.equal(res.logic.compLogic.Q.bit, a ? 0 : 1, `NOT(${a})`);
  }
});

test("Stress: Utility helpers formatSI and resistorColorBands handle boundaries", () => {
  assert.equal(formatSI(0, "A"), "0.00 mA");
  assert.equal(formatSI(0.00025, "A"), "250.0 µA");
  assert.equal(formatSI(0.045, "A"), "45.00 mA");
  assert.equal(formatSI(1.5, "A"), "1.500 A");
  assert.equal(formatSI(4700, "Ω"), "4.70 kΩ");
  assert.equal(formatSI(2200000, "Ω"), "2.20 MΩ");
  assert.equal(formatSI(NaN, "V"), "—");
  assert.equal(resistorColorBands(330).length, 4);
  assert.equal(resistorColorBands(10000).length, 4);
  assert.equal(resistorColorBands(0).length, 4);
});

test("Stress: BDV Lab data.js + physics.js Weibull, stats & target model bounds", () => {
  const ctx = { window: {} };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  const root = path.resolve(__dirname, "..");
  vm.runInContext(fs.readFileSync(path.join(root, "js/data.js"), "utf8"), ctx);
  vm.runInContext(fs.readFileSync(path.join(root, "js/physics.js"), "utf8"), ctx);

  const { physics, data } = ctx.BDVLab;
  assert.equal(data.QUIZ_QUESTIONS.length, 8);
  assert.equal(data.DEMO_BENCHMARK.length, 4);

  // Sweep all combinations of oils × electrodes × moisture × particles × aging × finish
  for (const oil of Object.keys(data.OILS)) {
    for (const elec of Object.keys(data.ELECTRODES)) {
      for (const gap of [1.0, 2.5, 4.0]) {
        for (const moist of Object.keys(data.MOISTURE_LEVELS)) {
          const kv = physics.computeTargetKV({ gapMm: gap, sampleId: oil, electrodeId: elec, moistureId: moist, randomScatter: false });
          assert.ok(kv >= 6.0 && kv <= 96.0, `BDV out of bounds (${kv}) for ${oil}/${elec}/${gap}/${moist}`);
        }
      }
    }
  }

  // Weibull fit checks
  assert.equal(physics.fitWeibull([50, 55]), null, "Need >=3 points for Weibull");
  const wb = physics.fitWeibull([56.8, 58.9, 60.2, 62.6, 64.4, 66.1]);
  assert.ok(wb && wb.beta > 5 && wb.eta > 58 && wb.eta < 68 && wb.r2 > 0.85, `Unexpected Weibull fit: ${JSON.stringify(wb)}`);
  assert.ok(wb.b10 < wb.b50 && wb.b50 < wb.b63, "Quantiles must be strictly increasing");
  assert.equal(physics.calcStats([]), null);
  const f = physics.estimateFields(60, 2.5, "mushroom");
  assert.ok(Math.abs(f.eAvg - 24) < 0.01 && f.ePeak > f.eAvg, "Peak field must exceed average field");
});

test("Stress: Every live-simulatable component instantiates cleanly in solver", () => {
  for (const c of COMPONENTS) {
    if (!c.simulatable) continue;
    const nodes = Array.from({ length: getPinCount(c.type || c.id) }, (_, i) => i === 0 ? "N1" : i === 1 ? "GND" : "N2");
    const r = solver.solveCircuit([{ id: "T1", type: c.id, value: c.defaultValue, extra: c.extra || {}, nodes }]);
    assertAllFinite(r, `Standalone component ${c.id}`);
  }
});
